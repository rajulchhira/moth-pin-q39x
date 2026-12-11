/**
 * Editor CRM workflow items in SALES KV.
 * Statuses map 1:1 to Editor dashboard cards (pending editing / under review / completed)
 * plus "changes_requested" for the review loop.
 */

import { readStaffDoc, salesKv } from "./catalog.js";
import { mediaBucket } from "./media.js";
import { isLuckyYadavStaff } from "./lucky-yadav.js";
import { OWNER_EMAILS, normEmail } from "./staff-auth.js";
import { readStaffSessionToken } from "./session.js";

export const EDITOR_WORKFLOW_KV_KEY = "editor:workflow:v1";

export const EDITOR_STATUSES = Object.freeze([
  "pending_editing",
  "under_review",
  "changes_requested",
  "completed"
]);

export function emptyWorkflowDoc() {
  return {
    version: 1,
    updatedAt: "",
    updatedBy: "",
    items: []
  };
}

export function normalizeStatus(raw) {
  const s = String(raw || "").trim().toLowerCase().replace(/\s+/g, "_");
  if (s === "approved" || s === "complete" || s === "done") return "completed";
  if (s === "pending" || s === "editing" || s === "in_editing") return "pending_editing";
  if (s === "review" || s === "awaiting_approval") return "under_review";
  if (s === "revision" || s === "changes" || s === "change_requested") return "changes_requested";
  return EDITOR_STATUSES.includes(s) ? s : "";
}

function uid(prefix) {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function normalizeItem(raw) {
  if (!raw || typeof raw !== "object") return null;
  const status = normalizeStatus(raw.status) || "pending_editing";
  const creatorEmail = normEmail(raw.creatorEmail);
  const title = String(raw.title || "").trim().slice(0, 200);
  const videoUrl = String(raw.videoUrl || "").trim().slice(0, 2000);
  const note = String(raw.note || "").trim().slice(0, 2000);
  const reviewNote = String(raw.reviewNote || "").trim().slice(0, 2000);
  const editorEmail = normEmail(raw.editorEmail);
  const id = String(raw.id || "").trim() || uid("edv");
  if (!creatorEmail || !creatorEmail.includes("@")) return null;
  if (!title) return null;
  return {
    id,
    creatorEmail,
    creatorName: String(raw.creatorName || "").trim().slice(0, 120),
    title,
    videoUrl,
    note,
    reviewNote,
    status,
    editorEmail,
    createdAt: String(raw.createdAt || new Date().toISOString()),
    updatedAt: String(raw.updatedAt || new Date().toISOString())
  };
}

export function normalizeWorkflowDoc(body, actorEmail) {
  const src = body && typeof body === "object" ? body : {};
  const items = (Array.isArray(src.items) ? src.items : [])
    .map(normalizeItem)
    .filter(Boolean)
    .slice(0, 2000);
  return {
    version: 1,
    updatedAt: new Date().toISOString(),
    updatedBy: normEmail(actorEmail),
    items
  };
}

/**
 * desk333: like the Creator Studio index (desk328), the workflow doc lives in R2 when MEDIA
 * is bound. SALES KV is eventually consistent, so read-modify-write on a stale copy could drop
 * items (e.g. a delete right after several uploads). R2 is strongly consistent and supports
 * etag-conditional writes; KV stays as the fallback (no MEDIA) and as a mirror.
 * The key starts with "_" so /api/media can never serve it.
 */
export const EDITOR_WORKFLOW_R2_KEY = "_private/editor-workflow/v1.json";

async function r2ObjectText(obj) {
  if (!obj) return "";
  if (typeof obj.text === "function") return obj.text();
  const body = obj.body;
  if (body == null) return "";
  if (typeof body === "string") return body;
  if (ArrayBuffer.isView(body) || body instanceof ArrayBuffer) return new TextDecoder().decode(body);
  if (typeof body.arrayBuffer === "function") return new TextDecoder().decode(await body.arrayBuffer());
  return String(body);
}

function parseWorkflowDoc(raw) {
  const parsed = JSON.parse(raw);
  const doc = normalizeWorkflowDoc(parsed, parsed?.updatedBy || "");
  if (parsed?.updatedAt) doc.updatedAt = parsed.updatedAt;
  if (parsed?.updatedBy) doc.updatedBy = String(parsed.updatedBy);
  return doc;
}

async function readWorkflowDocFromKv(env) {
  const kv = salesKv(env);
  if (!kv) return { ok: false, missing: "kv", doc: emptyWorkflowDoc() };
  try {
    const raw = await kv.get(EDITOR_WORKFLOW_KV_KEY);
    if (!raw) return { ok: true, missing: "empty", doc: emptyWorkflowDoc() };
    return { ok: true, missing: null, doc: parseWorkflowDoc(raw) };
  } catch (err) {
    return { ok: false, missing: "parse", error: String(err?.message || err), doc: emptyWorkflowDoc() };
  }
}

/** Returns { ok, missing, doc, etag } — etag is set when the doc came from R2. */
export async function readWorkflowDoc(env) {
  const bucket = mediaBucket(env);
  if (bucket) {
    try {
      const obj = await bucket.get(EDITOR_WORKFLOW_R2_KEY);
      if (obj) {
        return { ok: true, missing: null, doc: parseWorkflowDoc(await r2ObjectText(obj)), etag: obj.etag || "" };
      }
    } catch (err) {
      return { ok: false, missing: "parse", error: String(err?.message || err), doc: emptyWorkflowDoc() };
    }
    // Not migrated yet: start from the KV copy; the next write moves it to R2.
    const legacy = await readWorkflowDocFromKv(env);
    return { ...legacy, ok: legacy.ok || legacy.missing === "kv", missing: legacy.missing === "kv" ? "empty" : legacy.missing, etag: "" };
  }
  return readWorkflowDocFromKv(env);
}

/** With R2 and an etag, only lands if nobody changed the doc since it was read (else 409 conflict). */
export async function writeWorkflowDoc(env, body, actorEmail, opts) {
  const kv = salesKv(env);
  const bucket = mediaBucket(env);
  if (!bucket && !kv) {
    const err = new Error("SALES KV binding missing");
    err.status = 503;
    err.code = "kv_missing";
    throw err;
  }
  const doc = normalizeWorkflowDoc(body, actorEmail);
  const json = JSON.stringify(doc);
  if (bucket) {
    const etag = opts && opts.etag;
    const put = await bucket.put(EDITOR_WORKFLOW_R2_KEY, json, {
      httpMetadata: { contentType: "application/json" },
      ...(etag ? { onlyIf: { etagMatches: etag } } : {})
    });
    if (put === null) {
      const err = new Error("Workflow changed while saving — please retry");
      err.status = 409;
      err.code = "conflict";
      throw err;
    }
  }
  if (kv) {
    try { await kv.put(EDITOR_WORKFLOW_KV_KEY, json); } catch (err) {
      if (!bucket) throw err; // KV is the only store — surface the failure
    }
  }
  return doc;
}

/**
 * Read → change → write with retries on concurrent edits. `change(items, doc)` returns the next
 * items array, or { error, status, code } to stop without writing.
 */
export async function updateWorkflowDoc(env, actorEmail, change, attempts = 6) {
  let lastErr = null;
  for (let i = 0; i < attempts; i += 1) {
    // Small random back-off after a conflict so simultaneous writers don't collide again.
    if (i > 0) await new Promise((r) => setTimeout(r, 20 + Math.floor(Math.random() * 60 * i)));
    const current = await readWorkflowDoc(env);
    if (!current.ok) {
      const err = new Error(current.missing === "kv" ? "SALES KV binding missing" : (current.error || "Workflow is unreadable"));
      err.status = current.missing === "kv" ? 503 : 500;
      err.code = current.missing === "kv" ? "kv_missing" : "parse";
      throw err;
    }
    const items = Array.isArray(current.doc.items) ? current.doc.items.slice() : [];
    const next = await change(items, current.doc);
    if (next && !Array.isArray(next) && next.error) return { stop: next };
    try {
      const saved = await writeWorkflowDoc(env, { items: next }, actorEmail, { etag: current.etag });
      return { saved };
    } catch (err) {
      if (err.code !== "conflict") throw err;
      lastErr = err;
    }
  }
  throw lastErr || new Error("Could not save workflow changes");
}

export function workflowStats(items) {
  const list = Array.isArray(items) ? items : [];
  const count = (st) => list.filter((x) => x && x.status === st).length;
  return {
    pendingEditing: count("pending_editing") + count("changes_requested"),
    underReview: count("under_review"),
    completed: count("completed"),
    changesRequested: count("changes_requested"),
    totalItems: list.length
  };
}

/**
 * Resolve who is calling the Editor CRM API from the HttpOnly staff cookie + live roster.
 * @returns {null | { email, role, name, creatorEnabled, isOwner, isEditor, isCreator, isLucky }}
 */
export async function resolveEditorActor(env, requestOrEvent) {
  const session = readStaffSessionToken(requestOrEvent);
  if (!session || !session.email) return null;
  const email = normEmail(session.email);
  if (!email) return null;

  if (OWNER_EMAILS.has(email) || session.role === "owner" || session.role === "superadmin") {
    return {
      email,
      role: session.role === "owner" ? "owner" : "superadmin",
      name: "Platform Owner",
      creatorEnabled: true,
      isOwner: true,
      isEditor: false,
      isCreator: true,
      isLucky: false
    };
  }

  const res = await readStaffDoc(env).catch(() => null);
  const rows = Array.isArray(res && res.doc && res.doc.staff) ? res.doc.staff : [];
  const row = rows.find((r) => r && normEmail(r.email) === email) || null;
  if (!row) {
    // Cookie may still be valid after a deleted roster row — treat as signed-out for this API.
    return null;
  }
  const status = String(row.status || "active").toLowerCase();
  if (status === "suspended" || status === "inactive") return null;
  const role = String(row.role || session.role || "subadmin").toLowerCase();
  const creatorEnabled = !!row.creatorEnabled || role === "creator";
  const isLucky = isLuckyYadavStaff({ email, name: row.name });
  return {
    email,
    role: role === "editor" ? "editor" : (role || "subadmin"),
    name: String(row.name || ""),
    creatorEnabled,
    isOwner: false,
    isEditor: role === "editor",
    isCreator: creatorEnabled,
    isLucky
  };
}

export function canAccessEditorCrm(actor) {
  return !!(actor && (actor.isEditor || actor.isOwner || actor.isCreator || actor.isLucky));
}

export function canMutateEditorUpload(actor, item) {
  if (!actor) return false;
  if (actor.isOwner) return true;
  // Lucky Yadav's Creator Studio reuses Final Video Uploads — same mutate rights as editors.
  if (actor.isLucky || actor.isEditor) {
    if (!item) return true;
    // Editors / Lucky may edit their own uploads, or unassigned / any editor-owned rows in v1.
    return !item.editorEmail || item.editorEmail === actor.email;
  }
  return false;
}

export function canReviewItem(actor, item) {
  if (!actor || !item) return false;
  if (actor.isOwner) return true;
  // Lucky's Approval & Review desk can approve / request changes across the pool.
  if (actor.isLucky) return true;
  if (actor.isCreator && item.creatorEmail === actor.email) return true;
  return false;
}
