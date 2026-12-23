/**
 * R2 classroom media helpers (open-play lesson files).
 * Binding name: MEDIA → bucket bizgarh-media
 */

import { readStaffSessionToken, signSession, verifySession } from "./session.js";

const ALLOW_ORIGINS = [
  "https://bizgarh.com",
  "https://www.bizgarh.com",
  "http://127.0.0.1:5510",
  "http://127.0.0.1:5500",
  "http://localhost:5510",
  "http://localhost:5500"
];

export function mediaBucket(env) {
  return env && env.MEDIA ? env.MEDIA : null;
}

export function mediaCors(origin, methods) {
  const o = String(origin || "");
  return {
    "Access-Control-Allow-Origin": ALLOW_ORIGINS.includes(o) ? o : "https://www.bizgarh.com",
    "Access-Control-Allow-Methods": methods || "GET, HEAD, PUT, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Content-Range, X-Staff-Email, X-Staff-Role, X-Staff-Creator, X-Upload-Token, X-Upload-Piece, Range",
    "Access-Control-Expose-Headers": "Accept-Ranges, Content-Length, Content-Range, Content-Disposition, ETag",
    "Access-Control-Max-Age": "86400"
  };
}

export function sanitizeDownloadFilename(raw, fallbackKey) {
  const base = String(raw || "").trim() || String(fallbackKey || "").split("/").pop() || "study-material.pdf";
  const cleaned = base
    .replace(/[\r\n\t\0-\x1f\x7f]/g, " ")
    .replace(/[\\/:*?"<>|]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned || "study-material.pdf";
}

export function buildAttachmentHeader(rawName, fallbackKey) {
  const name = sanitizeDownloadFilename(rawName, fallbackKey);
  const ascii = name.replace(/[^\x20-\x7e]/g, "_").replace(/"/g, "'") || "study-material.pdf";
  const encoded = encodeURIComponent(name).replace(/[!'()*]/g, (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase());
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encoded}`;
}

export function sanitizeMediaKey(raw) {
  const s = String(raw || "").trim().replace(/^\/+/, "");
  if (!s || s.length > 200) return "";
  if (s.includes("..") || s.includes("\\")) return "";
  if (!/^[A-Za-z0-9][A-Za-z0-9._/-]*$/.test(s)) return "";
  return s;
}

function header(eventOrReq, name) {
  if (eventOrReq && eventOrReq.headers) {
    if (typeof eventOrReq.headers.get === "function") {
      return String(eventOrReq.headers.get(name) || "");
    }
    const lower = name.toLowerCase();
    for (const [k, v] of Object.entries(eventOrReq.headers)) {
      if (String(k).toLowerCase() === lower) return String(v || "");
    }
  }
  return "";
}

export function mediaStaffEmail(request) {
  // Server-signed staff cookie only — the X-Staff-Email header is forgeable.
  const s = readStaffSessionToken(request);
  return s ? s.email : "";
}

export function assertMediaWrite(request) {
  const email = mediaStaffEmail(request);
  if (!email || !email.includes("@")) {
    const err = new Error("Sign in as staff to upload classroom media");
    err.status = 401;
    err.code = "unauthorized";
    throw err;
  }
  return email;
}

/**
 * desk381: a token that only lets its holder send parts of one multipart upload, so the browser can
 * use the pages.dev address (answered in Mumbai), where the www staff cookie is not sent.
 */
export function mediaUploadToken(email, key, uploadId) {
  return signSession({ k: "u", e: email, m: key, u: uploadId }, 12 * 3600);
}

export function uploadTokenOk(request, key, uploadId) {
  const t = verifySession(header(request, "X-Upload-Token"));
  return !!(t && t.k === "u" && uploadId && t.m === key && t.u === uploadId);
}

/**
 * desk399: recordings go up in small pieces, each its own object, until the server joins them.
 * The key starts with "_", so /api/media can never serve one.
 */
export const UPLOAD_PIECE_MAX = 5 * 1024 * 1024;
const PIECES_ROOT = "_private/upload-pieces/";
export const uploadPiecesPrefix = (key) => `${PIECES_ROOT}${key}//`;
export const uploadPieceKey = (key, n) => uploadPiecesPrefix(key) + String(n).padStart(6, "0");

/** [[number, bytes]] of the pieces stored for this file. */
export async function listUploadPieces(bucket, key) {
  const prefix = uploadPiecesPrefix(key);
  const out = [];
  let cursor;
  do {
    const page = await bucket.list({ prefix, cursor });
    page.objects.forEach((o) => out.push([Number(o.key.slice(prefix.length)), o.size]));
    cursor = page.truncated ? page.cursor : "";
  } while (cursor);
  return out;
}

export async function dropUploadPieces(bucket, key) {
  const have = await listUploadPieces(bucket, key);
  for (let i = 0; i < have.length; i += 1000) {
    await bucket.delete(have.slice(i, i + 1000).map(([n]) => uploadPieceKey(key, n)));
  }
}

/** Pieces of uploads nobody came back to for a week. */
export async function dropOldUploadPieces(bucket) {
  const before = Date.now() - 7 * 86400000;
  let cursor;
  for (let i = 0; i < 5; i += 1) {
    const page = await bucket.list({ prefix: PIECES_ROOT, cursor });
    const old = page.objects.filter((o) => new Date(o.uploaded).getTime() < before).map((o) => o.key);
    if (old.length) await bucket.delete(old);
    if (!page.truncated) return;
    cursor = page.cursor;
  }
}

export function parseRange(rangeHeader, size) {
  const m = String(rangeHeader || "").match(/^bytes=(\d*)-(\d*)$/i);
  if (!m) return null;
  let start = m[1] === "" ? NaN : Number(m[1]);
  let end = m[2] === "" ? NaN : Number(m[2]);
  if (Number.isNaN(start) && Number.isNaN(end)) return null;
  if (Number.isNaN(start)) {
    const suffix = end;
    if (!suffix || suffix <= 0) return null;
    start = Math.max(0, size - suffix);
    end = size - 1;
  } else {
    if (Number.isNaN(end) || end >= size) end = size - 1;
    if (start > end || start >= size) return null;
  }
  return { offset: start, length: end - start + 1, start, end };
}
