/**
 * Shared support ticket + attachment storage helpers.
 * Tickets index lives in Cloudflare KV (SALES binding, key: support:tickets:v1).
 * Attachment bytes use R2 (MEDIA binding) when bound, with KV (SALES binding,
 * key: support:att:<id>) as an automatic fallback so uploads always work.
 */

import crypto from "node:crypto";
import { salesKv } from "./catalog.js";
import { mediaBucket, parseRange } from "./media.js";
import { readStaffSessionToken } from "./session.js";

export const SUPPORT_TICKETS_KV_KEY = "support:tickets:v1";
export const SUPPORT_ATT_KV_PREFIX = "support:att:";
export const SUPPORT_ATTMETA_KV_PREFIX = "support:attmeta:";

export const MAX_TICKETS = 1000;
export const MAX_ATTACHMENTS = 5;
export const MAX_IMAGE_DOC_BYTES = 10 * 1024 * 1024; // 10 MB
export const MAX_VIDEO_BYTES = 15 * 1024 * 1024; // 15 MB
export const MAX_TOTAL_BYTES = 25 * 1024 * 1024; // 25 MB

const TRUSTED_ORIGINS = new Set([
  "https://bizgarh.com",
  "https://www.bizgarh.com",
  "http://127.0.0.1:5510",
  "http://127.0.0.1:5500",
  "http://localhost:5510",
  "http://localhost:5500"
]);

const ALLOWED_MIME = new Map([
  // Images / screenshots
  ["image/jpeg", { kind: "image", ext: "jpg" }],
  ["image/jpg", { kind: "image", ext: "jpg" }],
  ["image/png", { kind: "image", ext: "png" }],
  ["image/webp", { kind: "image", ext: "webp" }],
  ["image/gif", { kind: "image", ext: "gif" }],
  ["image/heic", { kind: "image", ext: "heic" }],
  ["image/heif", { kind: "image", ext: "heif" }],
  ["image/avif", { kind: "image", ext: "avif" }],
  // Videos / screen recordings
  ["video/mp4", { kind: "video", ext: "mp4" }],
  ["video/webm", { kind: "video", ext: "webm" }],
  ["video/quicktime", { kind: "video", ext: "mov" }],
  ["video/3gpp", { kind: "video", ext: "3gp" }],
  ["video/x-m4v", { kind: "video", ext: "m4v" }],
  // PDF & docs
  ["application/pdf", { kind: "doc", ext: "pdf" }],
  ["application/msword", { kind: "doc", ext: "doc" }],
  ["application/vnd.openxmlformats-officedocument.wordprocessingml.document", { kind: "doc", ext: "docx" }],
  ["text/plain", { kind: "doc", ext: "txt" }],
  ["text/csv", { kind: "doc", ext: "csv" }],
  ["application/vnd.ms-excel", { kind: "doc", ext: "xls" }],
  ["application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", { kind: "doc", ext: "xlsx" }]
]);

const EXT_TO_MIME = new Map([
  ["jpg", "image/jpeg"],
  ["jpeg", "image/jpeg"],
  ["png", "image/png"],
  ["webp", "image/webp"],
  ["gif", "image/gif"],
  ["heic", "image/heic"],
  ["heif", "image/heif"],
  ["avif", "image/avif"],
  ["mp4", "video/mp4"],
  ["webm", "video/webm"],
  ["mov", "video/quicktime"],
  ["3gp", "video/3gpp"],
  ["m4v", "video/x-m4v"],
  ["pdf", "application/pdf"],
  ["doc", "application/msword"],
  ["docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"],
  ["txt", "text/plain"],
  ["csv", "text/csv"],
  ["xls", "application/vnd.ms-excel"],
  ["xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"]
]);

const BLOCKED_EXT = new Set(["html", "htm", "svg", "svgz", "js", "mjs", "cjs", "exe", "sh", "bat", "cmd", "php"]);

export function normEmail(email) {
  return String(email || "").trim().toLowerCase();
}

export function validEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normEmail(email));
}

export function validateWhatsapp(raw) {
  const trimmed = String(raw || "").trim();
  if (!trimmed) {
    return { ok: false, error: "WhatsApp number is required." };
  }
  if (!/^\+?[\d\s\-()]+$/.test(trimmed)) {
    return { ok: false, error: "Enter a valid WhatsApp number (digits only, with country code)." };
  }
  const compact = trimmed.replace(/[\s\-()]/g, "");
  const digits = compact.replace(/^\+/, "");
  if (compact.startsWith("+")) {
    // E.164 from the country-code selector: +<country code><6-14 digit number>, max 15 digits total.
    if (!/^[1-9]\d{6,14}$/.test(digits)) {
      return { ok: false, error: "Enter a valid WhatsApp number (country code plus 6-14 digits)." };
    }
    if (digits.startsWith("91") && digits.length !== 12) {
      return { ok: false, error: "Enter a valid Indian WhatsApp number (10 digits after +91)." };
    }
    return { ok: true, normalized: "+" + digits, digits };
  }
  // Previously stored / legacy values without a leading +.
  if (!/^\d{10,15}$/.test(compact)) {
    return { ok: false, error: "Enter a valid WhatsApp number (digits only, with country code)." };
  }
  return { ok: true, normalized: compact, digits };
}

export function isTrustedOriginValue(origin) {
  if (!origin) return false;
  if (TRUSTED_ORIGINS.has(origin)) return true;
  try {
    const u = new URL(origin);
    const host = u.hostname.toLowerCase();
    if (host === "bizgarh.pages.dev" || host.endsWith(".bizgarh.pages.dev")) return true;
    if (host === "localhost" || host === "127.0.0.1") return true;
    return false;
  } catch {
    return false;
  }
}

export function isTrustedRequest(request) {
  const rawOrigin = String(request.headers.get("Origin") || "").trim();
  const origin = rawOrigin.toLowerCase() === "null" ? "" : rawOrigin;
  const secFetchSite = String(request.headers.get("Sec-Fetch-Site") || "").trim().toLowerCase();
  if (origin) {
    if (isTrustedOriginValue(origin)) return true;
    return false;
  }
  const referer = String(request.headers.get("Referer") || "").trim();
  if (referer) {
    try {
      if (isTrustedOriginValue(new URL(referer).origin)) return true;
    } catch { /* ignore */ }
  }
  if (secFetchSite === "cross-site") return false;
  // Same-origin fetch without Origin header or with Origin: null (iOS Safari / WKWebView / local dev).
  try {
    if (isTrustedOriginValue(new URL(request.url).origin)) {
      if (!rawOrigin || secFetchSite === "same-origin" || secFetchSite === "none" || !secFetchSite) {
        return true;
      }
    }
  } catch { /* ignore */ }
  return false;
}

export function supportCors(origin) {
  const o = String(origin || "");
  return {
    "Access-Control-Allow-Origin": isTrustedOriginValue(o) ? o : "https://www.bizgarh.com",
    "Access-Control-Allow-Methods": "GET, HEAD, POST, PUT, PATCH, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Staff-Email, X-Staff-Role, X-Staff-Creator, Range",
    "Access-Control-Expose-Headers": "Accept-Ranges, Content-Length, Content-Range, Content-Disposition",
    "Cache-Control": "no-store"
  };
}

export function supportJson(request, body, status) {
  const origin = String(request.headers.get("Origin") || "");
  return new Response(JSON.stringify(body), {
    status: status || 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      ...supportCors(origin)
    }
  });
}

export function resolveSupportStaff(request) {
  if (!isTrustedRequest(request)) return null;
  // Staff identity = server-signed bg_staff cookie only (X-Staff-* headers are forgeable).
  const s = readStaffSessionToken(request);
  if (!s || !s.email || !s.email.includes("@")) return null;
  return { email: s.email, role: s.role || "subadmin", creatorEnabled: !!s.creator };
}

export function sanitizeFilename(raw, fallbackExt) {
  const base = String(raw || "attachment")
    .replace(/[\r\n\0/\\]+/g, "_")
    .replace(/[^\w.\- ()+]/g, "_")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 120);
  if (base) return base;
  return "attachment" + (fallbackExt ? "." + fallbackExt : "");
}

export function fileExtension(name) {
  const s = String(name || "").trim();
  const dot = s.lastIndexOf(".");
  if (dot < 1 || dot === s.length - 1) return "";
  return s.slice(dot + 1).toLowerCase().replace(/[^a-z0-9]/g, "");
}

export function classifyAttachment(filename, rawMime) {
  const ext = fileExtension(filename);
  if (ext && BLOCKED_EXT.has(ext)) {
    return { ok: false, error: `${filename || "File"}: unsupported file type.` };
  }
  const cleanMime = String(rawMime || "").split(";")[0].trim().toLowerCase();
  let mime = cleanMime;
  if (!mime || mime === "application/octet-stream") {
    mime = EXT_TO_MIME.get(ext) || "";
  }
  const info = ALLOWED_MIME.get(mime);
  if (!info) {
    // Secondary fallback: trust known safe extension if browser reported an alias MIME.
    const mapped = EXT_TO_MIME.get(ext);
    if (mapped && ALLOWED_MIME.has(mapped)) {
      const alt = ALLOWED_MIME.get(mapped);
      return {
        ok: true,
        mime: mapped,
        kind: alt.kind,
        ext: alt.ext,
        maxBytes: alt.kind === "video" ? MAX_VIDEO_BYTES : MAX_IMAGE_DOC_BYTES
      };
    }
    return {
      ok: false,
      error: `${filename || "File"}: unsupported file type. Use images, videos, PDF, or docs.`
    };
  }
  const normalizedMime = mime === "image/jpg" ? "image/jpeg" : mime;
  return {
    ok: true,
    mime: normalizedMime,
    kind: info.kind,
    ext: ext || info.ext,
    maxBytes: info.kind === "video" ? MAX_VIDEO_BYTES : MAX_IMAGE_DOC_BYTES
  };
}

export function emptySupportDoc() {
  return {
    version: 1,
    updatedAt: null,
    tickets: []
  };
}

function sanitizeAttachmentMeta(row) {
  if (!row || typeof row !== "object") return null;
  const id = String(row.id || "").trim().slice(0, 90);
  const url = String(row.url || "").trim().slice(0, 240);
  if (!id && !url) return null;
  return {
    id,
    name: sanitizeFilename(row.name || "attachment"),
    type: String(row.type || "application/octet-stream").slice(0, 120),
    kind: ["image", "video", "doc"].includes(row.kind) ? row.kind : "doc",
    size: Math.max(0, Number(row.size) || 0),
    storage: row.storage === "r2" ? "r2" : "kv",
    url: url || (id ? "/api/support/attachment/" + encodeURIComponent(id) : "")
  };
}

function sanitizeReply(row) {
  if (!row || typeof row !== "object") return null;
  const body = String(row.body || "").trim().slice(0, 4000);
  if (!body) return null;
  return {
    by: String(row.by || "desk@bizgarh.com").trim().slice(0, 120),
    body,
    at: String(row.at || new Date().toISOString())
  };
}

function sanitizeEmailDelivery(row) {
  if (!row || typeof row !== "object") return null;
  const statusRaw = String(row.status || "").trim().toLowerCase();
  const status = ["sent", "failed", "pending"].includes(statusRaw) ? statusRaw : "pending";
  return {
    status,
    to: String(row.to || "desk@bizgarh.com").trim().slice(0, 160),
    provider: String(row.provider || "").trim().slice(0, 32),
    attempts: Math.max(0, Math.min(999, Number(row.attempts) || 0)),
    at: row.at ? String(row.at).slice(0, 40) : null,
    sentAt: row.sentAt ? String(row.sentAt).slice(0, 40) : null,
    error: String(row.error || "").trim().slice(0, 300),
    code: String(row.code || "").trim().slice(0, 60),
    messageId: String(row.messageId || "").trim().slice(0, 160)
  };
}

export function sanitizeTicket(row) {
  if (!row || typeof row !== "object" || Array.isArray(row)) return null;
  const id = String(row.id || "").trim().slice(0, 80);
  const email = normEmail(row.email);
  if (!id || !validEmail(email)) return null;
  const body = String(row.body || "").trim().slice(0, 5000);
  const title = String(row.title || body || "Support").trim().slice(0, 120);
  const statusRaw = String(row.status || "OPEN").trim().toUpperCase();
  const status = ["OPEN", "PENDING", "IN_PROGRESS", "RESOLVED", "CLOSED"].includes(statusRaw)
    ? statusRaw
    : "OPEN";
  const sourceRaw = String(row.source || "contact").trim().toLowerCase();
  const source = ["contact", "become-a-creator", "creator-crm"].includes(sourceRaw) ? sourceRaw : "contact";
  const atts = Array.isArray(row.attachments)
    ? row.attachments.map(sanitizeAttachmentMeta).filter(Boolean).slice(0, MAX_ATTACHMENTS)
    : [];
  const replies = Array.isArray(row.replies)
    ? row.replies.map(sanitizeReply).filter(Boolean).slice(0, 200)
    : [];
  const emailDelivery = sanitizeEmailDelivery(row.emailDelivery);
  return {
    id,
    title,
    body,
    name: String(row.name || "").trim().slice(0, 120),
    email,
    whatsapp: String(row.whatsapp || "").trim().slice(0, 32),
    courseId: String(row.courseId || "").trim().slice(0, 80),
    source,
    ...(source === "creator-crm" ? { category: String(row.category || "Other").trim().slice(0, 40) } : {}),
    status,
    assignee: String(row.assignee || "").trim().slice(0, 120),
    attachments: atts,
    replies,
    emailDelivery,
    at: String(row.at || new Date().toISOString()),
    updatedAt: String(row.updatedAt || row.at || new Date().toISOString())
  };
}

export async function readSupportDoc(env) {
  const kv = salesKv(env);
  if (!kv) return { ok: false, missing: "kv", doc: emptySupportDoc() };
  try {
    const raw = await kv.get(SUPPORT_TICKETS_KV_KEY);
    if (!raw) return { ok: true, missing: "empty", doc: emptySupportDoc() };
    const parsed = JSON.parse(raw);
    const tickets = Array.isArray(parsed?.tickets)
      ? parsed.tickets.map(sanitizeTicket).filter(Boolean)
      : [];
    tickets.sort((a, b) => Date.parse(b.at || 0) - Date.parse(a.at || 0));
    return {
      ok: true,
      missing: null,
      doc: {
        version: 1,
        updatedAt: parsed?.updatedAt || null,
        tickets
      }
    };
  } catch (err) {
    return { ok: false, missing: "parse", error: String(err?.message || err), doc: emptySupportDoc() };
  }
}

export async function writeSupportDoc(env, tickets) {
  const kv = salesKv(env);
  if (!kv) {
    const err = new Error("SALES KV binding missing");
    err.status = 503;
    err.code = "kv_missing";
    throw err;
  }
  const clean = (Array.isArray(tickets) ? tickets : [])
    .map(sanitizeTicket)
    .filter(Boolean)
    .sort((a, b) => Date.parse(b.at || 0) - Date.parse(a.at || 0))
    .slice(0, MAX_TICKETS);
  const doc = {
    version: 1,
    updatedAt: new Date().toISOString(),
    tickets: clean
  };
  await kv.put(SUPPORT_TICKETS_KV_KEY, JSON.stringify(doc));
  return doc;
}

export async function saveSupportAttachment(env, { ticketId, name, type, kind, ext, bytes }) {
  const kv = salesKv(env);
  const bucket = mediaBucket(env);
  if (!kv && !bucket) {
    const err = new Error("Storage binding missing");
    err.status = 503;
    err.code = "storage_missing";
    throw err;
  }
  const id = "att_" + Date.now().toString(36) + "_" + crypto.randomBytes(10).toString("hex");
  const safeName = sanitizeFilename(name, ext);
  const size = bytes.byteLength;
  const at = new Date().toISOString();

  if (bucket) {
    const keySafe = safeName.replace(/[^A-Za-z0-9._-]/g, "_").slice(0, 80) || ("file." + (ext || "bin"));
    const r2Key = `support/${ticketId}/${id}-${keySafe}`;
    await bucket.put(r2Key, bytes, {
      httpMetadata: { contentType: type },
      customMetadata: { name: safeName, ticketId, kind }
    });
    if (kv) {
      await kv.put(
        SUPPORT_ATTMETA_KV_PREFIX + id,
        JSON.stringify({ storage: "r2", key: r2Key, name: safeName, type, kind, size, ticketId, at })
      );
    }
    return {
      id,
      name: safeName,
      type,
      kind,
      size,
      storage: "r2",
      url: "/api/support/attachment/" + id
    };
  }

  await kv.put(SUPPORT_ATT_KV_PREFIX + id, bytes, {
    metadata: { name: safeName, type, kind, size, ticketId, at }
  });
  return {
    id,
    name: safeName,
    type,
    kind,
    size,
    storage: "kv",
    url: "/api/support/attachment/" + id
  };
}

export function isValidAttachmentId(id) {
  return /^att_[A-Za-z0-9_-]{8,80}$/.test(String(id || ""));
}

export async function readSupportAttachment(env, id, rangeHeader) {
  if (!isValidAttachmentId(id)) {
    return { ok: false, status: 400, error: "Invalid attachment id" };
  }
  const kv = salesKv(env);
  const bucket = mediaBucket(env);

  if (bucket && kv) {
    const metaRaw = await kv.get(SUPPORT_ATTMETA_KV_PREFIX + id);
    if (metaRaw) {
      let meta = null;
      try { meta = JSON.parse(metaRaw); } catch { meta = null; }
      if (meta && meta.storage === "r2" && meta.key) {
        const head = await bucket.head(meta.key);
        if (!head) return { ok: false, status: 404, error: "Attachment not found" };
        const totalSize = Number(head.size) || Number(meta.size) || 0;
        if (rangeHeader) {
          const range = parseRange(rangeHeader, totalSize);
          if (!range) return { ok: false, status: 416, totalSize, error: "Invalid Range" };
          const obj = await bucket.get(meta.key, { range: { offset: range.offset, length: range.length } });
          if (!obj) return { ok: false, status: 404, error: "Attachment not found" };
          return {
            ok: true,
            status: 206,
            body: obj.body,
            size: range.length,
            totalSize,
            range,
            name: meta.name || "attachment",
            type: meta.type || obj.httpMetadata?.contentType || "application/octet-stream",
            kind: meta.kind || "doc"
          };
        }
        const obj = await bucket.get(meta.key);
        if (!obj) return { ok: false, status: 404, error: "Attachment not found" };
        return {
          ok: true,
          status: 200,
          body: obj.body,
          size: totalSize,
          totalSize,
          range: null,
          name: meta.name || "attachment",
          type: meta.type || obj.httpMetadata?.contentType || "application/octet-stream",
          kind: meta.kind || "doc"
        };
      }
    }
  }

  if (!kv) {
    return { ok: false, status: 503, error: "Storage binding missing" };
  }
  const res = await kv.getWithMetadata(SUPPORT_ATT_KV_PREFIX + id, { type: "arrayBuffer" });
  if (!res || !res.value) {
    return { ok: false, status: 404, error: "Attachment not found" };
  }
  const buf = res.value;
  const meta = res.metadata || {};
  const totalSize = buf.byteLength;
  if (rangeHeader) {
    const range = parseRange(rangeHeader, totalSize);
    if (!range) return { ok: false, status: 416, totalSize, error: "Invalid Range" };
    const slice = buf.slice(range.start, range.end + 1);
    return {
      ok: true,
      status: 206,
      body: slice,
      size: slice.byteLength,
      totalSize,
      range,
      name: meta.name || "attachment",
      type: meta.type || "application/octet-stream",
      kind: meta.kind || "doc"
    };
  }
  return {
    ok: true,
    status: 200,
    body: buf,
    size: totalSize,
    totalSize,
    range: null,
    name: meta.name || "attachment",
    type: meta.type || "application/octet-stream",
    kind: meta.kind || "doc"
  };
}
