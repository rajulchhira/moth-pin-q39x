/**
 * Auto Edit for Lucky (desk377).
 *
 * GET    — { jobs, styles } newest first
 * POST   — { creatorEmail, title, mediaKey, name, size, note?, itemId? } put a trimmed video in line
 * PATCH  — { id, action: "send" }            → final cut in the editing queue (Post Review)
 *          { id, action: "changes", note }   → edit it again with this note
 *          { id, action: "retry" }           → a failed video goes back in line
 *          { id, video, action: "approve", name, caption } → Main Admin: into the creator's Content Library (desk384)
 *          { id, video, action: "unapprove" | "remove" } → Main Admin: out of it again / off the review list
 * DELETE — { id } remove a video that was never sent, with its files
 *
 * Auth: HttpOnly bg_staff cookie. Only Lucky, editors and the owner; creators get 403.
 */

import { pagesHandler } from "../../_shared/adapt.js";
import { readStaffDoc } from "../../_shared/catalog.js";
import { deleteStudioMedia } from "../../_shared/creator-studio.js";
import { resolveEditorActor } from "../../_shared/editor-workflow.js";
import { mediaBucket } from "../../_shared/media.js";
import { normEmail } from "../../_shared/staff-auth.js";
import { parseJsonBody, socialCors, socialJson } from "../../_shared/social-auth.js";
import {
  AUTO_EDIT_SOURCE_PREFIX,
  autoEditId,
  currentRound,
  mediaUrl,
  normalizeJob,
  outputId,
  publicJob,
  readAutoEditDoc,
  safeKeyUnder,
  updateAutoEditDoc
} from "../../_shared/auto-edit.js";
import { creatorDirectory, workflowHandler } from "./workflow.js";

async function handler(event) {
  const origin = String((event.headers || {}).origin || "");
  if (event.httpMethod === "OPTIONS") return { statusCode: 204, headers: socialCors(origin), body: "" };
  const reply = (body, status) => socialJson(event, body, status);
  const refuse = (error, status, code) => reply({ ok: false, error, code }, status);

  try {
    const actor = await resolveEditorActor(event.env, event);
    if (!actor) return refuse("Sign in again", 401, "unauthorized");
    if (!actor.isOwner && !actor.isLucky && !actor.isEditor) return refuse("Forbidden", 403, "forbidden");
    const list = (doc) => ({ ok: true, jobs: doc.jobs.map((j) => publicJob(j, doc.styles)), styles: doc.styles, deskSeenAt: doc.deskSeenAt });
    const now = new Date().toISOString();

    if (event.httpMethod === "GET") return reply(list((await readAutoEditDoc(event.env)).doc));

    const body = parseJsonBody(event) || {};

    if (event.httpMethod === "POST") {
      const sourceKey = safeKeyUnder(body.mediaKey, AUTO_EDIT_SOURCE_PREFIX);
      const object = sourceKey ? await mediaBucket(event.env)?.head(sourceKey) : null;
      if (!object) return refuse("Upload the video first", 400, "bad_input");
      const creatorEmail = normEmail(body.creatorEmail);
      const staff = await readStaffDoc(event.env).catch(() => null);
      const creator = creatorDirectory(staff && staff.doc && staff.doc.staff).find((c) => c.email === creatorEmail);
      if (!creator) return refuse("Pick a creator first", 400, "bad_input");
      const job = normalizeJob({
        id: autoEditId(),
        creatorEmail,
        creatorName: creator.name,
        title: body.title || String(body.name || "").replace(/\.[a-z0-9]{2,5}$/i, ""),
        sourceKey,
        sourceName: body.name,
        sourceSize: object.size,
        itemId: body.itemId,
        state: "waiting",
        rounds: [{ n: 1, note: body.note, by: actor.email, at: now }],
        createdAt: now,
        createdBy: actor.email,
        updatedAt: now
      });
      const { stop, doc } = await updateAutoEditDoc(event.env, (d) => {
        if (d.jobs.some((j) => j.sourceKey === sourceKey)) return { error: "This video is already in line", status: 409, code: "exists" };
        d.jobs.unshift(job);
      });
      return stop ? refuse(stop.error, stop.status, stop.code) : reply(list(doc));
    }

    const id = String(body.id || "").trim();

    if (event.httpMethod === "PATCH" && body.action === "send") {
      const { doc } = await readAutoEditDoc(event.env);
      const job = doc.jobs.find((j) => j.id === id);
      if (!job) return refuse("Video not found", 404, "not_found");
      const round = currentRound(job);
      if (job.state !== "ready" || !round.outputs.length) return refuse("This video is not ready yet", 409, "bad_state");
      const [main, ...others] = round.outputs;
      const videoUrl = mediaUrl(main.key);
      // The same request Final Video Uploads makes, so the queue rules stay in one place.
      const cut = async (itemId) => workflowHandler({
        ...event,
        httpMethod: "POST",
        body: JSON.stringify({
          ...(itemId ? { id: itemId } : { creatorEmail: job.creatorEmail, title: job.title }),
          videoUrl,
          name: `${job.title}.mp4`,
          note: others.map((o) => `${o.label}: ${mediaUrl(o.key)}`).join("\n")
        })
      });
      let out = await cut(job.itemId);
      if (job.itemId && out.statusCode === 404) out = await cut(""); // its queue row was deleted meanwhile
      const res = JSON.parse(out.body || "{}");
      if (!res.ok) return refuse(res.error || "Could not send the video", out.statusCode || 500, res.code || "");
      const saved = await updateAutoEditDoc(event.env, (d) => {
        const j = d.jobs.find((x) => x.id === id);
        if (!j) return false;
        Object.assign(j, { state: "sent", sentAt: now, updatedAt: now, itemId: (res.item && res.item.id) || j.itemId });
      });
      return reply(list(saved.doc));
    }

    // desk384: a ready video reaches the creator only when the Main Admin approves it, with a name.
    if (event.httpMethod === "PATCH" && ["approve", "unapprove", "remove"].includes(body.action)) {
      if (!actor.isOwner) return refuse("Only the Main Admin can approve videos", 403, "forbidden");
      const name = String(body.name || "").trim().slice(0, 200);
      const caption = String(body.caption || "").trim().slice(0, 5000);
      if (body.action === "approve" && !name) return refuse("Write the video name", 400, "bad_input");
      const { stop, doc } = await updateAutoEditDoc(event.env, (d) => {
        const job = d.jobs.find((j) => j.id === id);
        const output = job && job.rounds.flatMap((r) => r.outputs.filter((o) => outputId(job, r, o) === body.video))[0];
        if (!output) return { error: "Video not found", status: 404, code: "not_found" };
        if (body.action === "approve") Object.assign(output, { name, caption, approvedAt: now, approvedBy: actor.email, removedAt: "" });
        else Object.assign(output, { approvedAt: "", approvedBy: "", removedAt: body.action === "remove" ? now : "" });
      });
      return stop ? refuse(stop.error, stop.status, stop.code) : reply(list(doc));
    }

    if (event.httpMethod === "PATCH") {
      const note = String(body.note || "").trim().slice(0, 2000);
      const { stop, doc } = await updateAutoEditDoc(event.env, (d) => {
        const job = d.jobs.find((j) => j.id === id);
        if (!job) return { error: "Video not found", status: 404, code: "not_found" };
        if (body.action === "changes") {
          if (job.state !== "ready" && job.state !== "sent") return { error: "This video is not ready yet", status: 409, code: "bad_state" };
          if (!note) return { error: "Write what needs to change", status: 400, code: "bad_input" };
          job.rounds.push({ n: currentRound(job).n + 1, note, by: actor.email, at: now, readyAt: "", summary: "", outputs: [] });
        } else if (body.action === "retry") {
          if (job.state !== "failed") return { error: "This video did not fail", status: 409, code: "bad_state" };
        } else {
          return { error: "Unknown action", status: 400, code: "bad_input" };
        }
        Object.assign(job, { state: "waiting", stage: "", error: "", updatedAt: now });
      });
      return stop ? refuse(stop.error, stop.status, stop.code) : reply(list(doc));
    }

    if (event.httpMethod === "DELETE") {
      let gone = null;
      const { stop, doc } = await updateAutoEditDoc(event.env, (d) => {
        gone = d.jobs.find((j) => j.id === id) || null;
        if (!gone) return { error: "Video not found", status: 404, code: "not_found" };
        if (gone.state === "editing") return { error: "This video is being edited right now", status: 409, code: "bad_state" };
        if (gone.sentAt) return { error: "This video was already sent to the Main Admin", status: 409, code: "bad_state" };
        if (gone.rounds.some((r) => r.outputs.some((o) => o.approvedAt))) return { error: "The Main Admin approved this video, so it stays", status: 409, code: "bad_state" };
        d.jobs = d.jobs.filter((j) => j.id !== id);
      });
      if (stop) return refuse(stop.error, stop.status, stop.code);
      for (const key of [gone.sourceKey, ...gone.rounds.flatMap((r) => r.outputs.map((o) => o.key))]) {
        await deleteStudioMedia(event.env, key).catch(() => false);
      }
      return reply(list(doc));
    }

    return refuse("Method not allowed", 405, "method");
  } catch (err) {
    return refuse(err.message || "error", err.status || 500, err.code || "");
  }
}

export const onRequest = pagesHandler(handler);
