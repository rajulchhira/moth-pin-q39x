/**
 * Creator Studio scripts + recording submissions — durable index in SALES KV,
 * file bytes in MEDIA (R2) under creator-studio/* keys.
 * When MEDIA is unbound, script bytes (PDF/Word, small) fall back to SALES KV.
 */

import { salesKv } from "./catalog.js";
import { isLuckyYadavStaff } from "./lucky-yadav.js";
import { OWNER_EMAILS, normEmail } from "./staff-auth.js";
import { mediaBucket } from "./media.js";
import { readStaffDoc } from "./catalog.js";
import { readStaffSessionToken } from "./session.js";

export const CREATOR_STUDIO_KV_PREFIX = "creator-studio:v1:";
export const CREATOR_STUDIO_MEDIA_PREFIX = "creator-studio/";
/** SALES KV object keys holding script bytes when R2 MEDIA is unbound. */
export const CREATOR_STUDIO_BLOB_KV_PREFIX = "creator-studio-blob:v1:";
/**
 * Cloudflare KV value limit is 25 MiB. Stay under that with headroom for metadata.
 * R2 path may still accept the product 25 MB script cap.
 */
export const CREATOR_STUDIO_KV_BLOB_MAX = 20 * 1024 * 1024;

export function studioBlobKvKey(mediaKey) {
  const key = String(mediaKey || "").trim().replace(/^\/+/, "");
  if (!key || !key.startsWith(CREATOR_STUDIO_MEDIA_PREFIX)) return "";
  if (key.includes("..") || key.includes("\\")) return "";
  return CREATOR_STUDIO_BLOB_KV_PREFIX + key;
}

export function studioMediaBackend(env) {
  if (mediaBucket(env)) return "r2";
  if (salesKv(env)) return "kv";
  return "";
}

function toArrayBuffer(body) {
  if (!body) return Promise.resolve(new ArrayBuffer(0));
  if (body instanceof ArrayBuffer) return Promise.resolve(body);
  if (ArrayBuffer.isView(body)) {
    const view = body;
    return Promise.resolve(view.buffer.slice(view.byteOffset, view.byteOffset + view.byteLength));
  }
  if (typeof body.arrayBuffer === "function") return body.arrayBuffer();
  return Promise.resolve(new TextEncoder().encode(String(body)).buffer);
}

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

/**
 * desk375: every script is for a short video (Reels / Shorts) or a long one (YouTube).
 * Scripts saved before the split have no format: posted_yt_* is long, anything else is
 * short until the owner moves it.
 */
export function scriptFormat(raw) {
  const f = String((raw && raw.format) || "").trim().toLowerCase();
  if (f === "short" || f === "long") return f;
  return /^posted_yt_/.test(postedItemId(raw && raw.id)) ? "long" : "short";
}

/** Ids and uploader of scripts posted by signed request; the first few were saved under older names. */
export const POSTED_ACTOR = "studio@bizgarh.in";
export function postedItemId(id) {
  return String(id || "").trim().replace(/^factory_(reel|yt)_/, "posted_$1_");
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
    id: postedItemId(raw.id) || uid(kind === "scripts" ? "script" : "rec"),
    name,
    size: Math.max(0, Math.floor(Number(raw.size) || 0)),
    mime: String(raw.mime || "application/octet-stream").trim().slice(0, 120),
    mediaKey,
    uploadedAt: String(raw.uploadedAt || new Date().toISOString()),
    uploadedBy: /^posted_/.test(postedItemId(raw.id)) ? POSTED_ACTOR : normEmail(raw.uploadedBy),
    source: allowedSource,
    readOnly: allowedSource === "control" || !!raw.readOnly,
    ...(kind === "scripts" ? { format: scriptFormat(raw) } : {})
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

/**
 * desk328: the per-creator index lives in R2 when MEDIA is bound. KV reads are eventually
 * consistent (edge-cached up to ~60s), so a read-modify-write on a stale copy could drop
 * other items — e.g. deleting one recording wiped three that were uploaded just before.
 * R2 is strongly consistent and supports etag-conditional writes, so concurrent edits retry
 * instead of overwriting each other. KV stays as the fallback (no MEDIA) and as a mirror.
 * The key starts with "_" so /api/media (keys must start alphanumeric) can never serve it.
 */
export const CREATOR_STUDIO_INDEX_R2_PREFIX = "_private/creator-studio-index/";

export function studioIndexR2Key(email) {
  const e = normEmail(email);
  if (!e || !e.includes("@")) return "";
  return CREATOR_STUDIO_INDEX_R2_PREFIX + e + ".json";
}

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

function parseStudioDoc(raw) {
  const parsed = JSON.parse(raw);
  const doc = normalizeStudioDoc(parsed, parsed?.updatedBy || "");
  if (parsed?.updatedAt) doc.updatedAt = parsed.updatedAt;
  return doc;
}

async function readStudioDocFromKv(env, email) {
  const kv = salesKv(env);
  const key = studioKvKey(email);
  if (!kv || !key) return { ok: false, missing: kv ? "email" : "kv", doc: emptyStudioDoc() };
  try {
    const raw = await kv.get(key);
    if (!raw) return { ok: true, missing: "empty", doc: emptyStudioDoc() };
    return { ok: true, missing: null, doc: parseStudioDoc(raw) };
  } catch (err) {
    return { ok: false, missing: "parse", error: String(err?.message || err), doc: emptyStudioDoc() };
  }
}

/** Returns { ok, missing, doc, etag } — etag is set when the doc came from R2. */
export async function readStudioDoc(env, email) {
  const bucket = mediaBucket(env);
  const r2Key = studioIndexR2Key(email);
  if (bucket && r2Key) {
    try {
      const obj = await bucket.get(r2Key);
      if (obj) {
        const raw = await r2ObjectText(obj);
        return { ok: true, missing: null, doc: parseStudioDoc(raw), etag: obj.etag || "" };
      }
    } catch (err) {
      return { ok: false, missing: "parse", error: String(err?.message || err), doc: emptyStudioDoc() };
    }
    // Not migrated yet: start from the legacy KV copy; the next write moves it to R2.
    const legacy = await readStudioDocFromKv(env, email);
    return { ...legacy, ok: legacy.ok || legacy.missing === "kv", etag: "" };
  }
  return readStudioDocFromKv(env, email);
}

/**
 * Write the index. With R2 and an etag, the write only lands if nobody changed the doc since
 * it was read; otherwise throws { code: "conflict" } so the caller can re-read and retry.
 */
export async function writeStudioDoc(env, email, body, actorEmail, opts) {
  const kv = salesKv(env);
  const key = studioKvKey(email);
  const bucket = mediaBucket(env);
  const r2Key = studioIndexR2Key(email);
  if (!(bucket && r2Key) && !(kv && key)) {
    const err = new Error("SALES KV binding missing");
    err.status = 503;
    err.code = "kv_missing";
    throw err;
  }
  const doc = normalizeStudioDoc(body, actorEmail);
  const json = JSON.stringify(doc);
  if (bucket && r2Key) {
    const etag = opts && opts.etag;
    const put = await bucket.put(r2Key, json, {
      httpMetadata: { contentType: "application/json" },
      ...(etag ? { onlyIf: { etagMatches: etag } } : {})
    });
    if (put === null) {
      const err = new Error("Creator Studio changed while saving — please retry");
      err.status = 409;
      err.code = "conflict";
      throw err;
    }
  }
  if (kv && key) {
    try { await kv.put(key, json); } catch (err) {
      if (!(bucket && r2Key)) throw err; // KV is the only store — surface the failure
    }
  }
  return doc;
}

/**
 * Read → change → write with retries on concurrent edits. `change(doc)` returns the next doc,
 * or { error, status, code } to stop without writing.
 */
export async function updateStudioDoc(env, email, actorEmail, change, attempts = 4) {
  let lastErr = null;
  for (let i = 0; i < attempts; i += 1) {
    const current = await readStudioDoc(env, email);
    if (!current.ok && current.missing === "parse") {
      const err = new Error(current.error || "Creator Studio index is unreadable");
      err.status = 500;
      err.code = "parse";
      throw err;
    }
    const next = await change(current.doc || emptyStudioDoc());
    if (next && next.error) return { stop: next };
    try {
      const saved = await writeStudioDoc(env, email, next, actorEmail, { etag: current.etag });
      return { saved, before: current.doc };
    } catch (err) {
      if (err.code !== "conflict") throw err;
      lastErr = err;
    }
  }
  throw lastErr || new Error("Could not save Creator Studio changes");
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
    ...(row.format ? { format: row.format } : {}),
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

/**
 * Store creator-studio media bytes. Prefers R2 MEDIA; falls back to SALES KV for
 * small script files only (PDF / Word / octet-stream) when MEDIA is unbound.
 */
export async function putStudioMedia(env, mediaKey, body, contentType) {
  const key = String(mediaKey || "").trim().replace(/^\/+/, "");
  if (!key.startsWith(CREATOR_STUDIO_MEDIA_PREFIX) || key.includes("..") || key.includes("\\")) {
    const err = new Error("Invalid media key");
    err.status = 400;
    err.code = "bad_key";
    throw err;
  }
  const type = String(contentType || "application/octet-stream").split(";")[0].trim() || "application/octet-stream";
  const bucket = mediaBucket(env);
  if (bucket) {
    await bucket.put(key, body, { httpMetadata: { contentType: type } });
    return { ok: true, backend: "r2", key };
  }

  const kv = salesKv(env);
  const blobKey = studioBlobKvKey(key);
  if (!kv || !blobKey) {
    const err = new Error("MEDIA R2 binding missing — create bucket bizgarh-media and bind as MEDIA");
    err.status = 503;
    err.code = "media_missing";
    throw err;
  }
  const buf = await toArrayBuffer(body);
  if (buf.byteLength > CREATOR_STUDIO_KV_BLOB_MAX) {
    const err = new Error(
      `File too large for temporary script storage (max ${Math.round(CREATOR_STUDIO_KV_BLOB_MAX / (1024 * 1024))} MB). Bind MEDIA R2 for larger files.`
    );
    err.status = 413;
    err.code = "kv_too_large";
    throw err;
  }
  // Scripts only on the KV path — never store videos here.
  const okType = type === "application/pdf"
    || type === "application/octet-stream"
    || type === "application/msword"
    || type === "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    || type === "text/plain";
  if (!okType || /^(video|audio)\//i.test(type)) {
    const err = new Error(
      "Video/recording uploads need MEDIA R2 storage. Bind the bizgarh-media bucket as MEDIA in Cloudflare Pages, then redeploy."
    );
    err.status = 503;
    err.code = "media_missing";
    throw err;
  }
  await kv.put(blobKey, buf, {
    metadata: { contentType: type, size: String(buf.byteLength), mediaKey: key }
  });
  return { ok: true, backend: "kv", key };
}

export async function deleteStudioMedia(env, mediaKey) {
  const key = String(mediaKey || "").trim();
  if (!key.startsWith(CREATOR_STUDIO_MEDIA_PREFIX)) return false;
  let deleted = false;
  const bucket = mediaBucket(env);
  if (bucket) {
    try {
      await bucket.delete(key);
      deleted = true;
    } catch { /* ignore */ }
  }
  const kv = salesKv(env);
  const blobKey = studioBlobKvKey(key);
  if (kv && blobKey) {
    try {
      await kv.delete(blobKey);
      deleted = true;
    } catch { /* ignore */ }
  }
  return deleted;
}

async function readStudioMediaFromKv(env, key, rangeHdr) {
  const kv = salesKv(env);
  const blobKey = studioBlobKvKey(key);
  if (!kv || !blobKey) {
    return { ok: false, status: 503, error: "MEDIA R2 binding missing", code: "media_missing" };
  }
  let meta = null;
  let buf = null;
  try {
    if (typeof kv.getWithMetadata === "function") {
      const row = await kv.getWithMetadata(blobKey, { type: "arrayBuffer" });
      buf = row && row.value;
      meta = row && row.metadata;
    } else {
      buf = await kv.get(blobKey, { type: "arrayBuffer" });
    }
  } catch {
    return { ok: false, status: 404, error: "Not found", code: "not_found" };
  }
  if (!buf) return { ok: false, status: 404, error: "Not found", code: "not_found" };
  const size = buf.byteLength || 0;
  const type = String(meta?.contentType || "application/octet-stream");
  if (!rangeHdr) {
    return {
      ok: true,
      status: 200,
      body: buf,
      size,
      totalSize: size,
      type,
      range: null,
      backend: "kv"
    };
  }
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
  const slice = buf.slice(start, end + 1);
  return {
    ok: true,
    status: 206,
    body: slice,
    size: end - start + 1,
    totalSize: size,
    type,
    range: { start, end },
    backend: "kv"
  };
}

export async function readStudioMediaObject(env, mediaKey, rangeHdr) {
  const bucket = mediaBucket(env);
  const key = String(mediaKey || "").trim();
  if (!key.startsWith(CREATOR_STUDIO_MEDIA_PREFIX)) {
    return { ok: false, status: 400, error: "Invalid media key", code: "bad_key" };
  }
  if (bucket) {
    if (rangeHdr) {
      const head = await bucket.head(key);
      if (!head) {
        // R2 miss → try KV fallback (scripts posted before MEDIA was bound).
        return readStudioMediaFromKv(env, key, rangeHdr);
      }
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
        range: { start, end },
        backend: "r2"
      };
    }
    const object = await bucket.get(key);
    if (!object) return readStudioMediaFromKv(env, key, rangeHdr);
    return {
      ok: true,
      status: 200,
      body: object.body,
      size: object.size,
      totalSize: object.size,
      type: object.httpMetadata?.contentType || "application/octet-stream",
      range: null,
      backend: "r2"
    };
  }
  return readStudioMediaFromKv(env, key, rangeHdr);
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
