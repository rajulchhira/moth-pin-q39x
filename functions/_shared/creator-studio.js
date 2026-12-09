/**
 * Creator Studio scripts + recording submissions — durable index in SALES KV,
 * file bytes in MEDIA (R2) under creator-studio/* keys.
 */

import { salesKv } from "./catalog.js";
import { isLuckyYadavStaff } from "./lucky-yadav.js";
import { OWNER_EMAILS, normEmail } from "./staff-auth.js";
import { mediaBucket } from "./media.js";
import { readStaffDoc } from "./catalog.js";
import { readStaffSessionToken } from "./session.js";

export const CREATOR_STUDIO_KV_PREFIX = "creator-studio:v1:";
export const CREATOR_STUDIO_MEDIA_PREFIX = "creator-studio/";

export function emptyStudioDoc() {
  return {
    version: 1,
    updatedAt: "",
    updatedBy: "",
    scripts: [],
    recordings: []
  };
}

export function studioKvKey(email) {
  const e = normEmail(email);
  if (!e || !e.includes("@")) return "";
  return CREATOR_STUDIO_KV_PREFIX + e;
}

function uid(prefix) {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function normalizeStudioItem(raw, kind) {
  if (!raw || typeof raw !== "object") return null;
  const mediaKey = String(raw.mediaKey || "").trim().replace(/^\/+/, "");
  if (!mediaKey || !mediaKey.startsWith(CREATOR_STUDIO_MEDIA_PREFIX)) return null;
  if (mediaKey.includes("..") || mediaKey.includes("\\")) return null;
  const name = String(raw.name || "").trim().slice(0, 200);
  if (!name) return null;
  const source = String(raw.source || "").trim().toLowerCase();
  const allowedSource = kind === "scripts"
    ? (source === "control" || source === "creator" || source === "migrated" ? source : "creator")
    : (source === "migrated" ? "migrated" : "creator");
  return {
    id: String(raw.id || "").trim() || uid(kind === "scripts" ? "script" : "rec"),
    name,
    size: Math.max(0, Math.floor(Number(raw.size) || 0)),
    mime: String(raw.mime || "application/octet-stream").trim().slice(0, 120),
    mediaKey,
    uploadedAt: String(raw.uploadedAt || new Date().toISOString()),
    uploadedBy: normEmail(raw.uploadedBy),
    source: allowedSource,
    readOnly: allowedSource === "control" || !!raw.readOnly
  };
}

export function normalizeStudioDoc(body, actorEmail) {
  const src = body && typeof body === "object" ? body : {};
  const scripts = (Array.isArray(src.scripts) ? src.scripts : [])
    .map((r) => normalizeStudioItem(r, "scripts"))
    .filter(Boolean)
    .slice(0, 500);
  const recordings = (Array.isArray(src.recordings) ? src.recordings : [])
    .map((r) => normalizeStudioItem(r, "recordings"))
    .filter(Boolean)
    .slice(0, 500);
  return {
    version: 1,
    updatedAt: new Date().toISOString(),
    updatedBy: normEmail(actorEmail),
    scripts,
    recordings
  };
}

export async function readStudioDoc(env, email) {
  const kv = salesKv(env);
  const key = studioKvKey(email);
  if (!kv || !key) return { ok: false, missing: kv ? "email" : "kv", doc: emptyStudioDoc() };
  try {
    const raw = await kv.get(key);
    if (!raw) return { ok: true, missing: "empty", doc: emptyStudioDoc() };
    const parsed = JSON.parse(raw);
    const doc = normalizeStudioDoc(parsed, parsed?.updatedBy || "");
    if (parsed?.updatedAt) doc.updatedAt = parsed.updatedAt;
    return { ok: true, missing: null, doc };
  } catch (err) {
    return { ok: false, missing: "parse", error: String(err?.message || err), doc: emptyStudioDoc() };
  }
}

export async function writeStudioDoc(env, email, body, actorEmail) {
  const kv = salesKv(env);
  const key = studioKvKey(email);
  if (!kv || !key) {
    const err = new Error("SALES KV binding missing");
    err.status = 503;
    err.code = "kv_missing";
    throw err;
  }
  const doc = normalizeStudioDoc(body, actorEmail);
  await kv.put(key, JSON.stringify(doc));
  return doc;
}

export function publicStudioItem(row) {
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    size: row.size,
    mime: row.mime,
    uploadedAt: row.uploadedAt,
    uploadedBy: row.uploadedBy,
    source: row.source,
    readOnly: !!row.readOnly,
    // Authz'd download URL — not the raw R2 key.
    downloadPath: null
  };
}

export function withDownloadPaths(doc, creatorEmail) {
  const mail = encodeURIComponent(normEmail(creatorEmail));
  const map = (kind, rows) => (Array.isArray(rows) ? rows : []).map((r) => ({
    ...publicStudioItem(r),
    downloadPath: `/api/creator/studio?action=download&kind=${encodeURIComponent(kind)}&id=${encodeURIComponent(r.id)}&creatorEmail=${mail}`
  }));
  return {
    scripts: map("scripts", doc.scripts),
    recordings: map("recordings", doc.recordings),
    updatedAt: doc.updatedAt || ""
  };
}

/**
 * @returns {null | { email, role, name, creatorEnabled, isOwner, isEditor, isCreator, isLucky }}
 */
export async function resolveStudioActor(env, requestOrEvent) {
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
  if (!row) return null;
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

/** Who may list / download a creator's studio files. */
export function canReadStudio(actor, creatorEmail) {
  if (!actor) return false;
  const target = normEmail(creatorEmail);
  if (!target) return false;
  if (actor.isOwner || actor.isLucky) return true;
  if (actor.isCreator && actor.email === target) return true;
  return false;
}

/** Who may add a script (Control owner only). */
export function canPostScript(actor, creatorEmail) {
  if (!actor || !actor.isOwner) return false;
  return !!normEmail(creatorEmail);
}

/** Who may add a recording submission for a creator. */
export function canPostRecording(actor, creatorEmail) {
  if (!actor) return false;
  const target = normEmail(creatorEmail);
  if (!target) return false;
  if (actor.isOwner) return true;
  if (actor.isCreator && actor.email === target) return true;
  return false;
}

/** Who may delete an item. Lucky never. Control-posted scripts: owner only. */
export function canDeleteStudioItem(actor, creatorEmail, item) {
  if (!actor || !item) return false;
  if (actor.isLucky) return false;
  const target = normEmail(creatorEmail);
  if (!target) return false;
  if (item.source === "control" || item.readOnly) {
    return !!actor.isOwner;
  }
  if (actor.isOwner) return true;
  if (actor.isCreator && actor.email === target) return true;
  return false;
}

export function buildStudioMediaKey(itemId, filename) {
  const id = String(itemId || uid("file")).replace(/[^A-Za-z0-9._-]+/g, "-").slice(0, 80);
  const base = String(filename || "file")
    .replace(/[^A-Za-z0-9._-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^\.+/, "")
    .slice(0, 80) || "file";
  return `${CREATOR_STUDIO_MEDIA_PREFIX}${id}/${base}`;
}

/** Logical Content-Type for script downloads (PDF / Word), even when R2 stored octet-stream. */
export function resolveStudioDownloadType(item, r2Type) {
  const name = String(item?.name || item?.mediaKey || "").toLowerCase();
  const stored = String(item?.mime || "").trim().toLowerCase().split(";")[0];
  const fromR2 = String(r2Type || "").trim().toLowerCase().split(";")[0];
  const known = (t) => {
    if (t === "application/pdf") return t;
    if (t === "application/msword") return t;
    if (t === "application/vnd.openxmlformats-officedocument.wordprocessingml.document") return t;
    return "";
  };
  return known(stored)
    || known(fromR2)
    || (/\.pdf$/i.test(name) ? "application/pdf" : "")
    || (/\.docx$/i.test(name) ? "application/vnd.openxmlformats-officedocument.wordprocessingml.document" : "")
    || (/\.doc$/i.test(name) ? "application/msword" : "")
    || fromR2
    || stored
    || "application/octet-stream";
}

export async function deleteStudioMedia(env, mediaKey) {
  const bucket = mediaBucket(env);
  const key = String(mediaKey || "").trim();
  if (!bucket || !key.startsWith(CREATOR_STUDIO_MEDIA_PREFIX)) return false;
  try {
    await bucket.delete(key);
    return true;
  } catch {
    return false;
  }
}

export async function readStudioMediaObject(env, mediaKey, rangeHdr) {
  const bucket = mediaBucket(env);
  const key = String(mediaKey || "").trim();
  if (!bucket) return { ok: false, status: 503, error: "MEDIA R2 binding missing", code: "media_missing" };
  if (!key.startsWith(CREATOR_STUDIO_MEDIA_PREFIX)) {
    return { ok: false, status: 400, error: "Invalid media key", code: "bad_key" };
  }
  if (rangeHdr) {
    const head = await bucket.head(key);
    if (!head) return { ok: false, status: 404, error: "Not found", code: "not_found" };
    const size = Number(head.size) || 0;
    const m = String(rangeHdr || "").match(/^bytes=(\d*)-(\d*)$/i);
    if (!m) return { ok: false, status: 416, totalSize: size };
    let start = m[1] === "" ? NaN : Number(m[1]);
    let end = m[2] === "" ? NaN : Number(m[2]);
    if (Number.isNaN(start)) {
      const suffix = end;
      if (!suffix || suffix <= 0) return { ok: false, status: 416, totalSize: size };
      start = Math.max(0, size - suffix);
      end = size - 1;
    } else {
      if (Number.isNaN(end) || end >= size) end = size - 1;
      if (start > end || start >= size) return { ok: false, status: 416, totalSize: size };
    }
    const object = await bucket.get(key, { range: { offset: start, length: end - start + 1 } });
    if (!object) return { ok: false, status: 404, error: "Not found", code: "not_found" };
    return {
      ok: true,
      status: 206,
      body: object.body,
      size: end - start + 1,
      totalSize: size,
      type: object.httpMetadata?.contentType || "application/octet-stream",
      range: { start, end }
    };
  }
  const object = await bucket.get(key);
  if (!object) return { ok: false, status: 404, error: "Not found", code: "not_found" };
  return {
    ok: true,
    status: 200,
    body: object.body,
    size: object.size,
    totalSize: object.size,
    type: object.httpMetadata?.contentType || "application/octet-stream",
    range: null
  };
}

export async function assertCreatorExists(env, email) {
  const target = normEmail(email);
  if (!target || !target.includes("@")) return false;
  if (OWNER_EMAILS.has(target)) return true;
  const res = await readStaffDoc(env).catch(() => null);
  const rows = Array.isArray(res && res.doc && res.doc.staff) ? res.doc.staff : [];
  const row = rows.find((r) => r && normEmail(r.email) === target);
  if (!row) return false;
  const role = String(row.role || "").toLowerCase();
  if (role === "editor") return false;
  return !!(row.creatorEnabled || role === "creator" || role === "subadmin");
}
