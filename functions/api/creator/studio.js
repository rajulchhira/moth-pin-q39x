/**
 * Creator Studio scripts + recording submissions (durable).
 *
 * GET    /api/creator/studio?creatorEmail= — list scripts + recordings (scoped)
 * GET    /api/creator/studio?action=download&kind=&id=&creatorEmail= — authz'd stream
 * POST   /api/creator/studio — register an uploaded mediaKey (after /api/media PUT)
 * PATCH  /api/creator/studio — move a script between Short and Long (owner only)
 * DELETE /api/creator/studio — remove an item (Lucky never; control scripts owner-only)
 *
 * Auth: HttpOnly bg_staff cookie. Lucky/owner read any creator; creators only self.
 * Lucky cannot POST/PATCH/DELETE.
 */

import { injectEnv, toEvent, fromResult } from "../../_shared/adapt.js";
import {
  assertCreatorExists,
  canDeleteStudioItem,
  canPostRecording,
  canPostScript,
  canReadStudio,
  deleteStudioMedia,
  emptyStudioDoc,
  normalizeStudioItem,
  readStudioDoc,
  readStudioMediaObject,
  resolveStudioActor,
  resolveStudioDownloadType,
  updateStudioDoc,
  withDownloadPaths
} from "../../_shared/creator-studio.js";
import { normEmail } from "../../_shared/staff-auth.js";
import { readStaffDoc } from "../../_shared/catalog.js";
import { detachRawQueueItem, editorVisibleRecordingIds, readWorkflowDoc, upsertRawQueueItem } from "../../_shared/editor-workflow.js";
import { parseJsonBody, socialCors, socialJson } from "../../_shared/social-auth.js";

/**
 * desk342: Lucky sees a creator's raw recording only after the Main Admin moved its
 * queue item from Under Review to Editing. Owners and the creator see everything.
 */
function recordingsGated(actor) {
  return !!(actor && actor.isLucky && !actor.isOwner);
}

async function luckyRecordingIds(env, creatorEmail) {
  const wf = await readWorkflowDoc(env).catch(() => null);
  return editorVisibleRecordingIds(wf && wf.doc ? wf.doc.items : [], creatorEmail);
}

function kindList(doc, kind) {
  return kind === "scripts" ? (doc.scripts || []) : (doc.recordings || []);
}

function setKindList(doc, kind, rows) {
  if (kind === "scripts") doc.scripts = rows;
  else doc.recordings = rows;
}

function safeDispositionFilename(name) {
  return String(name || "download")
    .replace(/["\\\r\n]+/g, "_")
    .slice(0, 120);
}

async function handleDownload(context, event) {
  const qs = event.queryStringParameters || {};
  const actor = await resolveStudioActor(event.env, event);
  const creatorEmail = normEmail(qs.creatorEmail || "");
  const kind = String(qs.kind || "").trim().toLowerCase() === "scripts" ? "scripts" : "recordings";
  const id = String(qs.id || "").trim();
  if (!actor) {
    return fromResult(socialJson(event, { ok: false, error: "Sign in as staff", code: "unauthorized" }, 401));
  }
  if (!canReadStudio(actor, creatorEmail)) {
    return fromResult(socialJson(event, { ok: false, error: "Forbidden", code: "forbidden" }, 403));
  }
  if (!id) {
    return fromResult(socialJson(event, { ok: false, error: "Missing id", code: "bad_input" }, 400));
  }
  const { doc } = await readStudioDoc(event.env, creatorEmail);
  const item = kindList(doc, kind).find((r) => r.id === id);
  if (!item) {
    return fromResult(socialJson(event, { ok: false, error: "Not found", code: "not_found" }, 404));
  }
  if (kind === "recordings" && recordingsGated(actor) && !(await luckyRecordingIds(event.env, creatorEmail)).has(id)) {
    return fromResult(socialJson(event, { ok: false, error: "The Main Admin hasn't moved this video to Editing yet", code: "not_ready" }, 403));
  }
  const rangeHdr = context.request.headers.get("Range") || "";
  const out = await readStudioMediaObject(event.env, item.mediaKey, rangeHdr);
  if (!out.ok) {
    if (out.status === 416) {
      return new Response("Invalid Range", {
        status: 416,
        headers: { "Content-Range": `bytes */${out.totalSize || 0}`, ...socialCors(String(context.request.headers.get("Origin") || "")) }
      });
    }
    return fromResult(socialJson(event, { ok: false, error: out.error || "Not found", code: out.code || "not_found" }, out.status || 404));
  }
  const wantDownload = String(qs.download || "1") !== "0";
  const headers = new Headers();
  headers.set("Content-Type", resolveStudioDownloadType(item, out.type));
  headers.set("Content-Disposition", `${wantDownload ? "attachment" : "inline"}; filename="${safeDispositionFilename(item.name)}"`);
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("Content-Security-Policy", "sandbox");
  headers.set("Accept-Ranges", "bytes");
  headers.set("Cache-Control", "private, max-age=3600");
  if (out.size != null) headers.set("Content-Length", String(out.size));
  if (out.status === 206 && out.range) {
    headers.set("Content-Range", `bytes ${out.range.start}-${out.range.end}/${out.totalSize}`);
  }
  const origin = String(context.request.headers.get("Origin") || "");
  const cors = socialCors(origin);
  Object.entries(cors).forEach(([k, v]) => headers.set(k, v));
  if (context.request.method === "HEAD") {
    return new Response(null, { status: out.status, headers });
  }
  return new Response(out.body, { status: out.status, headers });
}

async function handler(event) {
  const origin = String((event.headers || {}).origin || (event.headers || {}).Origin || "");
  if (event.httpMethod === "OPTIONS") {
    return { statusCode: 204, headers: socialCors(origin), body: "" };
  }

  try {
    const actor = await resolveStudioActor(event.env, event);
    if (!actor) {
      return socialJson(event, { ok: false, error: "Sign in as staff", code: "unauthorized" }, 401);
    }
    // Lucky is read-only on this API (GET/HEAD only).
    if (actor.isLucky && event.httpMethod !== "GET" && event.httpMethod !== "HEAD") {
      return socialJson(event, { ok: false, error: "Lucky Studio is read-only for scripts and recordings", code: "forbidden" }, 403);
    }

    const qs = event.queryStringParameters || {};

    if (event.httpMethod === "GET" || event.httpMethod === "HEAD") {
      // Download is handled in onRequest before pagesHandler JSON path.
      const creatorEmail = normEmail(qs.creatorEmail || actor.email);
      if (!canReadStudio(actor, creatorEmail)) {
        return socialJson(event, { ok: false, error: "Forbidden", code: "forbidden" }, 403);
      }
      const res = await readStudioDoc(event.env, creatorEmail);
      if (!res.ok && res.missing === "kv") {
        return socialJson(event, {
          ok: false,
          error: "SALES KV binding missing",
          code: "kv_missing",
          ...emptyStudioDoc(),
          creatorEmail
        }, 503);
      }
      const payload = withDownloadPaths(res.doc, creatorEmail);
      // desk373: the owner opening Lucky's CRM in Control (?view=lucky) gets the same gated list.
      if (recordingsGated(actor) || (actor.isOwner && String(qs.view || "") === "lucky")) {
        const allowed = await luckyRecordingIds(event.env, creatorEmail);
        payload.recordings = (payload.recordings || []).filter((r) => allowed.has(r.id));
      }
      return socialJson(event, {
        ok: true,
        creatorEmail,
        actor: {
          email: actor.email,
          isOwner: !!actor.isOwner,
          isLucky: !!actor.isLucky,
          isCreator: !!actor.isCreator
        },
        ...payload
      });
    }

    if (event.httpMethod === "POST") {
      const body = parseJsonBody(event) || {};
      const kind = String(body.kind || "").trim().toLowerCase() === "scripts" ? "scripts" : "recordings";
      const creatorEmail = normEmail(body.creatorEmail || actor.email);
      if (kind === "scripts") {
        if (!canPostScript(actor, creatorEmail)) {
          return socialJson(event, { ok: false, error: "Only Control owners can post scripts", code: "forbidden" }, 403);
        }
      } else if (!canPostRecording(actor, creatorEmail)) {
        return socialJson(event, { ok: false, error: "Forbidden", code: "forbidden" }, 403);
      }
      if (!(await assertCreatorExists(event.env, creatorEmail))) {
        return socialJson(event, { ok: false, error: "Creator not found", code: "not_found" }, 404);
      }

      let mediaKey = String(body.mediaKey || "").trim().replace(/^\/+/, "");
      const id = String(body.id || "").trim() || undefined;
      const name = String(body.name || "").trim();
      if (!name) return socialJson(event, { ok: false, error: "File name required", code: "bad_input" }, 400);
      if (!mediaKey) {
        // Client may upload after receiving a suggested key — require mediaKey for durable refs.
        return socialJson(event, { ok: false, error: "mediaKey required (upload via /api/media first)", code: "bad_input" }, 400);
      }
      const source = kind === "scripts"
        ? (actor.isOwner ? "control" : "creator")
        : (String(body.source || "").toLowerCase() === "migrated" ? "migrated" : "creator");
      const item = normalizeStudioItem({
        id,
        name,
        size: body.size,
        mime: body.mime,
        mediaKey,
        uploadedAt: body.uploadedAt || new Date().toISOString(),
        uploadedBy: actor.email,
        source,
        readOnly: source === "control",
        format: body.format
      }, kind);
      if (!item) {
        return socialJson(event, { ok: false, error: "Invalid studio item (mediaKey must be creator-studio/...)", code: "bad_input" }, 400);
      }

      // desk328: conditional read-modify-write so concurrent uploads never drop each other.
      const { saved } = await updateStudioDoc(event.env, creatorEmail, actor.email, (current) => {
        const doc = { ...current };
        const list = kindList(doc, kind).slice();
        const idx = list.findIndex((r) => r.id === item.id);
        if (idx >= 0) list[idx] = item;
        else list.unshift(item);
        setKindList(doc, kind, list);
        return doc;
      });
      const payload = withDownloadPaths(saved, creatorEmail);
      // desk336: every raw recording goes straight into the editing queue as "Under Review".
      let queueItemId = "";
      let queueError = "";
      if (kind === "recordings") {
        try {
          const staffRes = await readStaffDoc(event.env).catch(() => null);
          const row = ((staffRes && staffRes.doc && staffRes.doc.staff) || []).find((r) => r && normEmail(r.email) === creatorEmail);
          const queued = await upsertRawQueueItem(event.env, {
            creatorEmail,
            creatorName: row ? String(row.name || "") : "",
            recording: item,
            actorEmail: actor.email
          });
          queueItemId = queued ? queued.id : "";
        } catch (err) {
          queueError = String((err && err.message) || err || "queue error");
        }
      }
      return socialJson(event, {
        ok: true,
        creatorEmail,
        item: payload[kind].find((r) => r.id === item.id) || null,
        queueItemId,
        queueError,
        ...payload
      });
    }

    // desk375: the owner moves a script between Short and Long Video Scripts.
    if (event.httpMethod === "PATCH") {
      const body = parseJsonBody(event) || {};
      const creatorEmail = normEmail(body.creatorEmail || "");
      const id = String(body.id || "").trim();
      const format = String(body.format || "").trim().toLowerCase();
      if (!canPostScript(actor, creatorEmail)) {
        return socialJson(event, { ok: false, error: "Only Control owners can move scripts", code: "forbidden" }, 403);
      }
      if (!id || (format !== "short" && format !== "long")) {
        return socialJson(event, { ok: false, error: "Script id and format (short or long) required", code: "bad_input" }, 400);
      }
      const result = await updateStudioDoc(event.env, creatorEmail, actor.email, (current) => {
        const list = current.scripts || [];
        if (!list.some((r) => r.id === id)) return { error: "Not found", code: "not_found", status: 404 };
        return { ...current, scripts: list.map((r) => (r.id === id ? { ...r, format } : r)) };
      });
      if (result.stop) {
        return socialJson(event, { ok: false, error: result.stop.error, code: result.stop.code }, result.stop.status);
      }
      return socialJson(event, { ok: true, creatorEmail, moved: id, ...withDownloadPaths(result.saved, creatorEmail) });
    }

    if (event.httpMethod === "DELETE") {
      const body = parseJsonBody(event) || {};
      const kind = String(body.kind || qs.kind || "").trim().toLowerCase() === "scripts" ? "scripts" : "recordings";
      const creatorEmail = normEmail(body.creatorEmail || qs.creatorEmail || actor.email);
      const id = String(body.id || qs.id || "").trim();
      if (!id) return socialJson(event, { ok: false, error: "Missing id", code: "bad_input" }, 400);
      // desk328: remove exactly this id from a fresh copy (retry on concurrent edits).
      let item = null;
      const result = await updateStudioDoc(event.env, creatorEmail, actor.email, (current) => {
        const list = kindList(current, kind);
        item = list.find((r) => r.id === id) || null;
        if (!item) return { error: "Not found", code: "not_found", status: 404 };
        if (!canDeleteStudioItem(actor, creatorEmail, item)) return { error: "Forbidden", code: "forbidden", status: 403 };
        const doc = { ...current };
        setKindList(doc, kind, list.filter((r) => r.id !== id));
        return doc;
      });
      if (result.stop) {
        return socialJson(event, { ok: false, error: result.stop.error, code: result.stop.code }, result.stop.status);
      }
      const saved = result.saved;
      await deleteStudioMedia(event.env, item.mediaKey);
      // desk336: a deleted raw recording leaves the queue too (kept as a record if a cut exists).
      if (kind === "recordings") await detachRawQueueItem(event.env, creatorEmail, id, actor.email).catch(() => {});
      return socialJson(event, {
        ok: true,
        creatorEmail,
        deleted: id,
        ...withDownloadPaths(saved, creatorEmail)
      });
    }

    return socialJson(event, { ok: false, error: "Method not allowed", code: "method" }, 405);
  } catch (err) {
    return socialJson(event, {
      ok: false,
      error: err.message || "error",
      code: err.code || ""
    }, err.status || 500);
  }
}

export async function onRequest(context) {
  injectEnv(context.env);
  const event = await toEvent(context);
  const qs = event.queryStringParameters || {};
  if ((event.httpMethod === "GET" || event.httpMethod === "HEAD") && String(qs.action || "").toLowerCase() === "download") {
    return handleDownload(context, event);
  }
  const out = await handler(event);
  return fromResult(out);
}
