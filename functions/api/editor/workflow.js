/**
 * GET  /api/editor/workflow — list editor workflow items + dashboard stats
 * POST /api/editor/workflow — create or update an item (editor upload / status change)
 * PATCH /api/editor/workflow — review actions (approve / request changes)
 *
 * Auth: HttpOnly bg_staff cookie. Editors see Editor CRM data only; owners/creators
 * can review. Control catalog mutations stay owner-only elsewhere.
 */

import { pagesHandler } from "../../_shared/adapt.js";
import { readStaffDoc } from "../../_shared/catalog.js";
import {
  canAccessEditorCrm,
  canMutateEditorUpload,
  canReviewItem,
  emptyWorkflowDoc,
  normalizeItem,
  normalizeStatus,
  readWorkflowDoc,
  updateWorkflowDoc,
  resolveEditorActor,
  workflowStats
} from "../../_shared/editor-workflow.js";
import { normEmail } from "../../_shared/staff-auth.js";
import { deleteStudioMedia } from "../../_shared/creator-studio.js";
import { parseJsonBody, socialCors, socialJson } from "../../_shared/social-auth.js";

function creatorPhoto(raw) {
  const v = String(raw || "").trim();
  if (!v) return "";
  if (v.startsWith("data:")) return v.length <= 200 * 1024 && /^data:image\//i.test(v) ? v : "";
  return /^(\/|https:\/\/)/.test(v) ? v.slice(0, 2000) : "";
}

function creatorDirectory(staffRows) {
  return (Array.isArray(staffRows) ? staffRows : [])
    .filter((r) => {
      if (!r || !r.email) return false;
      const role = String(r.role || "").toLowerCase();
      if (role === "owner" || role === "superadmin" || role === "editor") return false;
      const status = String(r.status || "active").toLowerCase();
      if (status === "suspended" || status === "inactive") return false;
      return !!(r.creatorEnabled || role === "creator");
    })
    .map((r) => ({
      email: normEmail(r.email),
      name: String(r.name || ""),
      // desk334: the live DP from the staff doc, so Lucky's tiles never rely on a stale local copy.
      photo: creatorPhoto(r.photo),
      status: String(r.status || "active"),
      contentProduction: {
        scriptsPending: Math.max(0, Math.floor(Number(r.contentProduction?.scriptsPending) || 0)),
        inEditing: Math.max(0, Math.floor(Number(r.contentProduction?.inEditing) || 0)),
        awaitingApproval: Math.max(0, Math.floor(Number(r.contentProduction?.awaitingApproval) || 0)),
        videosDelivered: Math.max(0, Math.floor(Number(r.contentProduction?.videosDelivered) || 0))
      }
    }));
}

function scopedItems(actor, items) {
  const list = Array.isArray(items) ? items : [];
  if (!actor) return [];
  // Lucky's Creator Studio mirrors the Editor desk — full workflow pool, not creator-scoped.
  if (actor.isOwner || actor.isEditor || actor.isLucky) return list;
  if (actor.isCreator) return list.filter((x) => x.creatorEmail === actor.email);
  return [];
}

/** Only files Lucky uploaded through Final Video Uploads are removed with the item. */
function finalVideoMediaKey(videoUrl) {
  const m = /^\/api\/media\/(creator-studio\/final\/[^?#]+)/.exec(String(videoUrl || ""));
  if (!m) return "";
  try {
    return m[1].split("/").map(decodeURIComponent).join("/");
  } catch {
    return "";
  }
}

function padStat(n) {
  const v = Math.max(0, Math.floor(Number(n) || 0));
  return v < 10 ? String(v).padStart(2, "0") : String(v);
}

async function handler(event) {
  const origin = String((event.headers || {}).origin || (event.headers || {}).Origin || "");
  if (event.httpMethod === "OPTIONS") {
    return { statusCode: 204, headers: socialCors(origin), body: "" };
  }

  try {
    const actor = await resolveEditorActor(event.env, event);
    if (!actor || !canAccessEditorCrm(actor)) {
      return socialJson(event, { ok: false, error: "Sign in as an editor, creator, or owner", code: "unauthorized" }, 401);
    }

    // Editors must not use this session for Control — role is enforced here and on /control UI.
    if (actor.isEditor === false && !actor.isOwner && !actor.isCreator) {
      return socialJson(event, { ok: false, error: "Forbidden", code: "forbidden" }, 403);
    }

    if (event.httpMethod === "GET") {
      const wf = await readWorkflowDoc(event.env);
      if (!wf.ok && wf.missing === "kv") {
        return socialJson(event, {
          ok: false,
          error: "SALES KV binding missing",
          code: "kv_missing",
          ...emptyWorkflowDoc(),
          creators: [],
          stats: { totalCreators: 0, pendingEditing: 0, completed: 0, underReview: 0 }
        }, 503);
      }
      const staffRes = await readStaffDoc(event.env).catch(() => null);
      const creators = creatorDirectory(staffRes && staffRes.doc && staffRes.doc.staff);
      const items = scopedItems(actor, wf.doc.items);
      const itemStats = workflowStats(items);
      const stats = {
        totalCreators: creators.length,
        pendingEditing: itemStats.pendingEditing,
        underReview: itemStats.underReview,
        completed: itemStats.completed,
        // Display helpers (zero-padded for single digits) — still real counts, never mocks.
        display: {
          totalCreators: padStat(creators.length),
          pendingEditing: padStat(itemStats.pendingEditing),
          underReview: padStat(itemStats.underReview),
          completed: padStat(itemStats.completed)
        }
      };
      return socialJson(event, {
        ok: true,
        actor: {
          email: actor.email,
          role: actor.role,
          name: actor.name,
          isEditor: !!actor.isEditor,
          isOwner: !!actor.isOwner,
          isCreator: !!actor.isCreator,
          isLucky: !!actor.isLucky
        },
        items,
        creators,
        stats,
        updatedAt: wf.doc.updatedAt || ""
      });
    }

    if (event.httpMethod === "POST" || event.httpMethod === "PUT") {
      if (!actor.isEditor && !actor.isOwner && !actor.isLucky) {
        return socialJson(event, { ok: false, error: "Only editors can upload final videos", code: "forbidden" }, 403);
      }
      const body = parseJsonBody(event) || {};
      // desk333: { batch: [...] } saves several final videos in one write (Lucky's multi-file upload).
      const rawList = Array.isArray(body.batch) ? body.batch.slice(0, 50) : [body];
      const incomingList = [];
      for (const raw of rawList) {
        const src = raw && typeof raw === "object" ? raw : {};
        const incoming = normalizeItem({
          ...src,
          editorEmail: src.editorEmail || actor.email,
          status: src.status || "pending_editing"
        });
        if (!incoming) {
          return socialJson(event, { ok: false, error: "Need a creator email and title", code: "bad_input" }, 400);
        }
        if (!canMutateEditorUpload(actor, incoming)) {
          return socialJson(event, { ok: false, error: "Forbidden", code: "forbidden" }, 403);
        }
        // Submitting a video URL moves work into review unless the editor keeps it as draft/editing.
        if (incoming.videoUrl && (!src.status || src.submitForReview)) {
          incoming.status = "under_review";
        }
        incomingList.push(incoming);
      }
      if (!incomingList.length) {
        return socialJson(event, { ok: false, error: "Nothing to save", code: "bad_input" }, 400);
      }
      const result = await updateWorkflowDoc(event.env, actor.email, (items) => {
        const now = new Date().toISOString();
        for (const incoming of incomingList) {
          const idx = items.findIndex((x) => x.id === incoming.id);
          if (idx >= 0) {
            if (!canMutateEditorUpload(actor, items[idx])) {
              return { error: "Forbidden", status: 403, code: "forbidden" };
            }
            items[idx] = { ...items[idx], ...incoming, createdAt: items[idx].createdAt || now, updatedAt: now };
          } else {
            items.unshift({ ...incoming, createdAt: now, updatedAt: now });
          }
        }
        return items;
      });
      if (result.stop) {
        return socialJson(event, { ok: false, error: result.stop.error, code: result.stop.code }, result.stop.status || 400);
      }
      const savedItems = result.saved.items;
      const ids = new Set(incomingList.map((x) => x.id));
      const saved = savedItems.filter((x) => ids.has(x.id));
      return socialJson(event, { ok: true, item: saved[0] || incomingList[0], saved, items: scopedItems(actor, savedItems) });
    }

    if (event.httpMethod === "PATCH") {
      const body = parseJsonBody(event);
      const id = String((body && body.id) || "").trim();
      const action = String((body && body.action) || "").trim().toLowerCase();
      const nextStatus = normalizeStatus(body && body.status);
      if (!id) return socialJson(event, { ok: false, error: "Missing item id", code: "bad_input" }, 400);

      let changed = null;
      const result = await updateWorkflowDoc(event.env, actor.email, (items) => {
        const idx = items.findIndex((x) => x.id === id);
        if (idx < 0) return { error: "Item not found", status: 404, code: "not_found" };
        const item = items[idx];
        let status = item.status;
        let reviewNote = item.reviewNote || "";
        if (action === "approve" || nextStatus === "completed") {
          if (!canReviewItem(actor, item)) {
            return { error: "Only the owner or assigned creator can approve", status: 403, code: "forbidden" };
          }
          status = "completed";
          reviewNote = String((body && body.reviewNote) || reviewNote || "").trim().slice(0, 2000);
        } else if (action === "request_changes" || nextStatus === "changes_requested") {
          if (!canReviewItem(actor, item)) {
            return { error: "Only the owner or assigned creator can request changes", status: 403, code: "forbidden" };
          }
          status = "changes_requested";
          reviewNote = String((body && body.reviewNote) || "").trim().slice(0, 2000);
        } else if (action === "submit_review" || nextStatus === "under_review") {
          if (!canMutateEditorUpload(actor, item)) return { error: "Forbidden", status: 403, code: "forbidden" };
          status = "under_review";
        } else if (action === "resume_editing" || nextStatus === "pending_editing") {
          if (!canMutateEditorUpload(actor, item) && !canReviewItem(actor, item)) {
            return { error: "Forbidden", status: 403, code: "forbidden" };
          }
          status = "pending_editing";
        } else {
          return { error: "Unknown review action", status: 400, code: "bad_input" };
        }
        changed = { ...item, status, reviewNote, updatedAt: new Date().toISOString() };
        items[idx] = changed;
        return items;
      });
      if (result.stop) {
        return socialJson(event, { ok: false, error: result.stop.error, code: result.stop.code }, result.stop.status || 400);
      }
      return socialJson(event, { ok: true, item: changed, items: scopedItems(actor, result.saved.items) });
    }

    // desk333: Lucky / editors / owner can remove a final video they may edit (and its uploaded file).
    if (event.httpMethod === "DELETE") {
      const body = parseJsonBody(event) || {};
      const qs = event.queryStringParameters || {};
      const id = String(body.id || qs.id || "").trim();
      if (!id) return socialJson(event, { ok: false, error: "Missing item id", code: "bad_input" }, 400);
      let removed = null;
      const result = await updateWorkflowDoc(event.env, actor.email, (items) => {
        const idx = items.findIndex((x) => x.id === id);
        if (idx < 0) return { error: "Item not found", status: 404, code: "not_found" };
        if (!canMutateEditorUpload(actor, items[idx])) return { error: "Forbidden", status: 403, code: "forbidden" };
        removed = items[idx];
        items.splice(idx, 1);
        return items;
      });
      if (result.stop) {
        return socialJson(event, { ok: false, error: result.stop.error, code: result.stop.code }, result.stop.status || 400);
      }
      const mediaKey = finalVideoMediaKey(removed && removed.videoUrl);
      if (mediaKey) await deleteStudioMedia(event.env, mediaKey).catch(() => false);
      return socialJson(event, { ok: true, deleted: id, items: scopedItems(actor, result.saved.items) });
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

export const onRequest = pagesHandler(handler);
