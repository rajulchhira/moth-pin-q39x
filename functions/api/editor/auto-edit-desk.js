/**
 * Edit desk side of Auto Edit (desk377). Signed requests only, no session.
 *
 * Headers: X-Desk-Timestamp (ms), X-Desk-Signature = Ed25519 over `${timestamp}.${text}`
 *   POST text = the raw JSON body
 *   PUT  text = `PUT.${key}.${uploadId}.${part}.${sha256 hex of the bytes}`
 *
 * POST { action: "sync", styles }                              → open jobs (with source links) + videos waiting for approval
 *      { action: "update", id, round, state, stage, error, summary, outputs }
 *      { action: "describe", id, name, captions }               → the video's name and captions (desk385)
 *      { action: "approve", id, round, name }                  → the whole round into the creator's Content Library (desk386)
 *      { action: "changes", id, round, note }                  → edit it again with this note (desk386)
 *      { action: "add", id, creatorEmail, title, name, caption, outputs } → a finished video, straight into the
 *                                                                creator's Content Library (desk429); upload its files
 *                                                                first: upload-start with { fresh: true } and the new id
 *      { action: "upload-start", id, name }                    → { key, uploadId }
 *      { action: "upload-finish", key, uploadId, parts }
 * PUT  ?key=&uploadId=&part=                                   → one part of an edited video
 */

import { injectEnv } from "../../_shared/adapt.js";
import { mediaBucket } from "../../_shared/media.js";
import { POSTED_ACTOR } from "../../_shared/creator-studio.js";
import { verifyIntakeSignature } from "../../_shared/script-intake.js";
import { readStaffDoc } from "../../_shared/catalog.js";
import { normEmail } from "../../_shared/staff-auth.js";
import { creatorDirectory } from "./workflow.js";
import {
  AUTO_EDIT_ID,
  AUTO_EDIT_OUTPUT_PREFIX,
  AUTO_EDIT_PUBLIC_KEY,
  addRound,
  currentRound,
  mediaUrl,
  normalizeJob,
  readAutoEditDoc,
  safeKeyUnder,
  undecidedOutputs,
  updateAutoEditDoc
} from "../../_shared/auto-edit.js";

const MAX_JSON = 256 * 1024;
const MAX_PART = 32 * 1024 * 1024;
const SEEN_EVERY_MS = 10 * 60 * 1000;

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }
  });
}

const fail = (status, code, error) => json({ ok: false, code, error }, status);

function signed(request, env, body) {
  return verifyIntakeSignature({
    timestamp: request.headers.get("X-Desk-Timestamp"),
    signature: request.headers.get("X-Desk-Signature"),
    body,
    publicKey: env.AUTO_EDIT_PUBLIC_KEY || AUTO_EDIT_PUBLIC_KEY // env only for rotating the key
  });
}

async function sync(env, body) {
  const styles = body.styles && typeof body.styles === "object" ? body.styles : null;
  let { doc } = await readAutoEditDoc(env);
  const stale = Date.now() - Date.parse(doc.deskSeenAt || 0) > SEEN_EVERY_MS || !doc.deskSeenAt;
  if (stale || (styles && JSON.stringify(styles) !== JSON.stringify(doc.styles))) {
    ({ doc } = await updateAutoEditDoc(env, (d) => {
      d.deskSeenAt = new Date().toISOString();
      if (styles) d.styles = styles;
    }));
  }
  const open = doc.jobs.filter((j) => j.state === "waiting" || j.state === "editing").reverse(); // oldest first
  return json({
    ok: true,
    review: doc.jobs.filter((j) => undecidedOutputs(j).length).map((j) => ({
      id: j.id, round: currentRound(j).n, title: j.title, creatorName: j.creatorName,
      name: j.name, caption: j.captions[0] || ""
    })),
    jobs: open.map((j) => ({
      id: j.id, creatorEmail: j.creatorEmail, creatorName: j.creatorName, title: j.title, state: j.state,
      sourceUrl: mediaUrl(j.sourceKey), sourceName: j.sourceName, sourceSize: j.sourceSize,
      round: currentRound(j).n, note: currentRound(j).note, history: j.rounds.map((r) => ({ n: r.n, note: r.note }))
    }))
  });
}

async function update(env, body) {
  if (!["editing", "ready", "failed"].includes(body.state)) return fail(400, "bad_input", "Unknown state");
  const { stop } = await updateAutoEditDoc(env, (d) => {
    const job = d.jobs.find((j) => j.id === body.id);
    if (!job) return { error: "Job not found", status: 404, code: "not_found" };
    const round = currentRound(job);
    // Lucky asked for something newer, or already sent it: this result is out of date.
    if (round.n !== Number(body.round) || job.state === "sent" || job.state === "ready") {
      return { error: "Job moved on", status: 409, code: "moved_on" };
    }
    if (body.state === "ready") {
      const mine = `${AUTO_EDIT_OUTPUT_PREFIX}${job.id}/`;
      const outputs = (Array.isArray(body.outputs) ? body.outputs : []).filter((o) => o && safeKeyUnder(o.key, mine))
        .map(({ label, key, size }) => ({ label, key, size })); // an upload is never approved by itself (desk384)
      if (!outputs.length) return { error: "Edited video missing", status: 400, code: "bad_input" };
      Object.assign(round, { outputs, summary: body.summary, readyAt: new Date().toISOString() });
    }
    Object.assign(job, {
      state: body.state,
      stage: body.state === "editing" ? body.stage : "",
      error: body.state === "failed" ? body.error : "",
      updatedAt: new Date().toISOString()
    });
  });
  return stop ? fail(stop.status, stop.code, stop.error) : json({ ok: true });
}

/** desk385: only suggestions for the approval form. What the Main Admin already approved keeps its text. */
async function describe(env, body) {
  const name = typeof body.name === "string" ? body.name.trim() : "";
  if (!name) return fail(400, "bad_input", "name required");
  const { stop } = await updateAutoEditDoc(env, (d) => {
    const job = d.jobs.find((j) => j.id === body.id);
    if (!job) return { error: "Job not found", status: 404, code: "not_found" };
    Object.assign(job, { name, captions: body.captions });
  });
  return stop ? fail(stop.status, stop.code, stop.error) : json({ ok: true });
}

/**
 * desk386: the Main Admin (or someone they named) decided away from this site. Always about one round,
 * so an old message can't approve a newer edit; what was decided here in Control stays as it is.
 */
async function approve(env, body) {
  const name = String(body.name || "").trim().slice(0, 150);
  if (!name) return fail(400, "bad_input", "Write the video name");
  const { stop } = await updateAutoEditDoc(env, (d) => {
    const job = d.jobs.find((j) => j.id === body.id);
    if (!job) return { error: "Job not found", status: 404, code: "not_found" };
    const round = currentRound(job);
    if (round.n !== Number(body.round)) return { error: "Job moved on", status: 409, code: "moved_on" };
    const waiting = undecidedOutputs(job);
    if (!waiting.length) return { error: "Nothing is waiting", status: 409, code: round.outputs.some((o) => o.approvedAt) ? "already" : "bad_state" };
    const approvedAt = new Date().toISOString();
    for (const o of waiting) {
      Object.assign(o, { name, caption: o.caption || job.captions[0] || "", approvedAt, approvedBy: POSTED_ACTOR });
    }
  });
  return stop ? fail(stop.status, stop.code, stop.error) : json({ ok: true });
}

async function changes(env, body) {
  const note = String(body.note || "").trim().slice(0, 2000);
  const { stop } = await updateAutoEditDoc(env, (d) => {
    const job = d.jobs.find((j) => j.id === body.id);
    if (!job) return { error: "Job not found", status: 404, code: "not_found" };
    if (currentRound(job).n !== Number(body.round)) return { error: "Job moved on", status: 409, code: "moved_on" };
    if (currentRound(job).outputs.some((o) => o.approvedAt)) return { error: "Already approved", status: 409, code: "already" };
    return addRound(job, note, POSTED_ACTOR);
  });
  return stop ? fail(stop.status, stop.code, stop.error) : json({ ok: true });
}

/**
 * desk429: a video that was edited elsewhere and is already approved by the Main Admin. It never waits
 * in line, and the same id can't be added twice.
 */
async function add(env, body) {
  const id = String(body.id || "");
  const name = String(body.name || "").trim().slice(0, 150);
  const mine = `${AUTO_EDIT_OUTPUT_PREFIX}${id}/`;
  const files = (Array.isArray(body.outputs) ? body.outputs : []).filter((o) => o && safeKeyUnder(o.key, mine)).slice(0, 4);
  if (!AUTO_EDIT_ID.test(id) || id.length > 60 || !name || !files.length) return fail(400, "bad_input", "id, name and outputs required");
  const staff = await readStaffDoc(env).catch(() => null);
  const creator = creatorDirectory(staff && staff.doc && staff.doc.staff).find((c) => c.email === normEmail(body.creatorEmail));
  if (!creator) return fail(404, "no_creator", "Creator not found");
  const now = new Date().toISOString();
  const outputs = [];
  for (const { label, key } of files) {
    const object = await mediaBucket(env).head(key);
    if (!object) return fail(400, "bad_input", "Edited video missing");
    outputs.push({ label, key, size: object.size, name, caption: body.caption, approvedAt: now, approvedBy: POSTED_ACTOR });
  }
  const job = normalizeJob({
    id, creatorEmail: creator.email, creatorName: creator.name, title: body.title || name, name, captions: [body.caption],
    state: "sent", sentAt: now, createdAt: now, createdBy: POSTED_ACTOR, updatedAt: now,
    rounds: [{ n: 1, by: POSTED_ACTOR, at: now, readyAt: now, outputs }]
  });
  const { stop } = await updateAutoEditDoc(env, (d) => {
    if (d.jobs.some((j) => j.id === id)) return { error: "Already added", status: 409, code: "exists" };
    d.jobs.unshift(job);
  });
  return stop ? fail(stop.status, stop.code, stop.error) : json({ ok: true, id });
}

async function uploadStart(env, body) {
  const { doc } = await readAutoEditDoc(env);
  const fresh = body.fresh === true && AUTO_EDIT_ID.test(String(body.id || "")) && String(body.id).length <= 60;
  const job = doc.jobs.find((j) => j.id === body.id) || (fresh ? { id: body.id } : null);
  if (!job) return fail(404, "not_found", "Job not found");
  const name = String(body.name || "video").replace(/[^A-Za-z0-9._-]+/g, "-").slice(0, 80);
  const key = `${AUTO_EDIT_OUTPUT_PREFIX}${job.id}/${crypto.randomUUID()}/${name}`;
  const up = await mediaBucket(env).createMultipartUpload(key, { httpMetadata: { contentType: "video/mp4" } });
  return json({ ok: true, key, uploadId: up.uploadId });
}

async function uploadFinish(env, body) {
  const key = safeKeyUnder(body.key, AUTO_EDIT_OUTPUT_PREFIX);
  const parts = Array.isArray(body.parts) ? body.parts : [];
  if (!key || !body.uploadId || !parts.length) return fail(400, "bad_input", "key, uploadId and parts required");
  await mediaBucket(env).resumeMultipartUpload(key, String(body.uploadId))
    .complete(parts.map((p) => ({ partNumber: Number(p.partNumber), etag: String(p.etag || "") })));
  return json({ ok: true, key });
}

async function putPart(request, env) {
  const q = new URL(request.url).searchParams;
  const key = safeKeyUnder(q.get("key"), AUTO_EDIT_OUTPUT_PREFIX);
  const uploadId = String(q.get("uploadId") || "");
  const part = Number(q.get("part"));
  if (!key || !uploadId || !(part >= 1 && part <= 10000)) return fail(400, "bad_input", "key, uploadId and part required");
  if (Number(request.headers.get("Content-Length") || 0) > MAX_PART) return fail(413, "too_large", "Part too large");
  const bytes = await request.arrayBuffer();
  if (bytes.byteLength > MAX_PART) return fail(413, "too_large", "Part too large");
  const hash = [...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))].map((b) => b.toString(16).padStart(2, "0")).join("");
  if (!(await signed(request, env, `PUT.${key}.${uploadId}.${part}.${hash}`))) return fail(401, "unauthorized", "Unauthorized");
  const done = await mediaBucket(env).resumeMultipartUpload(key, uploadId).uploadPart(part, bytes);
  return json({ ok: true, partNumber: part, etag: done.etag });
}

export async function onRequest(context) {
  const { request, env } = context;
  injectEnv(env);
  try {
    if (request.method !== "POST" && request.method !== "PUT") return fail(405, "method", "Method not allowed");
    if (!request.headers.get("X-Desk-Signature")) return fail(401, "unauthorized", "Unauthorized"); // before reading any body
    if (!mediaBucket(env)) return fail(503, "media_missing", "Video storage is not available");
    if (request.method === "PUT") return await putPart(request, env);
    if (Number(request.headers.get("Content-Length") || 0) > MAX_JSON) return fail(413, "too_large", "Too large");
    const raw = await request.text();
    if (raw.length > MAX_JSON) return fail(413, "too_large", "Too large");
    if (!(await signed(request, env, raw))) return fail(401, "unauthorized", "Unauthorized");
    let body;
    try { body = JSON.parse(raw); } catch { body = null; }
    if (!body || typeof body !== "object") return fail(400, "bad_input", "Invalid JSON");
    const run = { sync, update, describe, approve, changes, add, "upload-start": uploadStart, "upload-finish": uploadFinish }[body.action];
    return run ? await run(env, body) : fail(400, "bad_action", "Unknown action");
  } catch (err) {
    console.error("auto-edit-desk", (err && err.message) || err);
    return fail(err.status || 500, err.code || "server", "Could not save, try again");
  }
}
