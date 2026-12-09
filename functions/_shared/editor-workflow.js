/**
 * Editor CRM workflow items in SALES KV.
 * Statuses map 1:1 to Editor dashboard cards (pending editing / under review / completed)
 * plus "changes_requested" for the review loop.
 */

import { readStaffDoc, salesKv } from "./catalog.js";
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

export async function readWorkflowDoc(env) {
  const kv = salesKv(env);
  if (!kv) return { ok: false, missing: "kv", doc: emptyWorkflowDoc() };
  try {
    const raw = await kv.get(EDITOR_WORKFLOW_KV_KEY);
    if (!raw) return { ok: true, missing: "empty", doc: emptyWorkflowDoc() };
    const parsed = JSON.parse(raw);
    const doc = normalizeWorkflowDoc(parsed, parsed?.updatedBy || "");
    if (parsed?.updatedAt) doc.updatedAt = parsed.updatedAt;
    if (parsed?.updatedBy) doc.updatedBy = String(parsed.updatedBy);
    return { ok: true, missing: null, doc };
  } catch (err) {
    return { ok: false, missing: "parse", error: String(err?.message || err), doc: emptyWorkflowDoc() };
  }
}

export async function writeWorkflowDoc(env, body, actorEmail) {
  const kv = salesKv(env);
  if (!kv) {
    const err = new Error("SALES KV binding missing");
    err.status = 503;
    err.code = "kv_missing";
    throw err;
  }
  const doc = normalizeWorkflowDoc(body, actorEmail);
  await kv.put(EDITOR_WORKFLOW_KV_KEY, JSON.stringify(doc));
  return doc;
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
