/**
 * Classroom media on R2.
 * GET/HEAD  /api/media/:key — stream lesson bytes (Range supported)
 * PUT       /api/media/:key — staff single-shot upload (≤ ~95MB request)
 * POST      /api/media/:key?action=multipart-init|multipart-resume|multipart-complete|multipart-abort
 * PUT       /api/media/:key?action=part&uploadId=&partNumber=
 * Recordings (desk399): PUT ?action=piece (X-Upload-Piece: n), POST ?action=pieces-start|pieces-join|pieces-drop
 */

import { injectEnv } from "../../_shared/adapt.js";
import {
  assertMediaWrite,
  buildAttachmentHeader,
  dropOldUploadPieces,
  dropUploadPieces,
  listUploadPieces,
  mediaBucket,
  mediaCors,
  mediaUploadToken,
  parseRange,
  sanitizeMediaKey,
  UPLOAD_PIECE_MAX,
  uploadPieceKey,
  uploadTokenOk
} from "../../_shared/media.js";
import {
  CREATOR_STUDIO_MEDIA_PREFIX,
  putStudioMedia
} from "../../_shared/creator-studio.js";

function originOf(request) {
  return String(request.headers.get("Origin") || "");
}

function json(request, body, status) {
  return new Response(JSON.stringify(body), {
    status: status || 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...mediaCors(originOf(request))
    }
  });
}

/** Lesson media only — never HTML/JS/SVG, which would run on www.bizgarh.com. */
function safeMediaType(raw, fallback) {
  const t = String(raw || "").split(";")[0].trim().toLowerCase();
  if (/^(video|audio)\/[a-z0-9.+-]+$/.test(t)) return t;
  if (t === "application/pdf" || t === "application/vnd.apple.mpegurl" || t === "application/x-mpegurl") return t;
  if (/^image\/(png|jpe?g|webp|gif|avif)$/.test(t)) return t;
  if (t === "application/octet-stream" || !t) return fallback;
  return "";
}

function keyFromContext(context) {
  const raw = context.params && context.params.key;
  if (Array.isArray(raw)) return sanitizeMediaKey(raw.filter(Boolean).join("/"));
  return sanitizeMediaKey(raw);
}

async function handleGet(context, key, headOnly) {
  const bucket = mediaBucket(context.env);
  if (!bucket) {
    return json(context.request, { ok: false, error: "MEDIA R2 binding missing", code: "media_missing" }, 503);
  }
  const rangeHdr = context.request.headers.get("Range") || "";
  let object;
  if (rangeHdr) {
    const head = await bucket.head(key);
    if (!head) {
      return json(context.request, { ok: false, error: "Media not found", code: "not_found" }, 404);
    }
    const size = Number(head.size) || 0;
    const range = parseRange(rangeHdr, size);
    if (!range) {
      return new Response("Invalid Range", {
        status: 416,
        headers: {
          "Content-Range": `bytes */${size}`,
          ...mediaCors(originOf(context.request), "GET, HEAD, OPTIONS")
        }
      });
    }
    object = await bucket.get(key, { range: { offset: range.offset, length: range.length } });
    if (!object) {
      return json(context.request, { ok: false, error: "Media not found", code: "not_found" }, 404);
    }
    const headers = new Headers();
    object.writeHttpMetadata(headers);
    headers.set("etag", object.httpEtag);
    headers.set("Accept-Ranges", "bytes");
    headers.set("Content-Length", String(range.length));
    headers.set("Content-Range", `bytes ${range.start}-${range.end}/${size}`);
    headers.set("Cache-Control", "private, max-age=3600");
    Object.entries(mediaCors(originOf(context.request), "GET, HEAD, OPTIONS")).forEach(([k, v]) => headers.set(k, v));
    if (headOnly) return new Response(null, { status: 206, headers });
    return new Response(object.body, { status: 206, headers });
  }

  object = await bucket.get(key);
  if (!object) {
    return json(context.request, { ok: false, error: "Media not found", code: "not_found" }, 404);
  }
  const url = new URL(context.request.url);
  const dlParam = String(url.searchParams.get("download") || "").trim().toLowerCase();
  const wantDownload = dlParam === "1" || dlParam === "true" || dlParam === "yes";
  const headers = new Headers();
  object.writeHttpMetadata(headers);
  const ct = String(headers.get("Content-Type") || "").toLowerCase();
  if (/\.pdf$/i.test(key) && (!ct || ct === "application/octet-stream")) {
    headers.set("Content-Type", "application/pdf");
  }
  headers.set("X-Content-Type-Options", "nosniff");
  // An old object with an HTML/SVG/JS type must never render on our origin: sandbox it and
  // force a download. (Not applied to PDFs/video — Chrome's PDF viewer refuses sandboxed docs.)
  if (!safeMediaType(headers.get("Content-Type"), "application/octet-stream")) {
    headers.set("Content-Security-Policy", "sandbox");
    headers.set("Content-Type", "application/octet-stream");
    headers.set("Content-Disposition", buildAttachmentHeader("", key));
  }
  if (wantDownload) {
    const requestedName = url.searchParams.get("filename") || "";
    headers.set("Content-Disposition", buildAttachmentHeader(requestedName, key));
  }
  headers.set("etag", object.httpEtag);
  headers.set("Accept-Ranges", "bytes");
  headers.set("Cache-Control", "private, max-age=3600");
  if (object.size != null) headers.set("Content-Length", String(object.size));
  Object.entries(mediaCors(originOf(context.request), "GET, HEAD, OPTIONS")).forEach(([k, v]) => headers.set(k, v));
  if (headOnly) return new Response(null, { status: 200, headers });
  return new Response(object.body, { status: 200, headers });
}

/** desk399: the token for the pieces of one recording (sent to the address answered in Mumbai). */
const PIECES = "pieces";
function piecesAllowed(request, key) {
  return key.startsWith(CREATOR_STUDIO_MEDIA_PREFIX) && uploadTokenOk(request, key, PIECES);
}

async function putPiece(context, key, bucket) {
  const n = Number(context.request.headers.get("X-Upload-Piece") || NaN);
  const length = Number(context.request.headers.get("Content-Length")) || 0;
  if (!key.startsWith(CREATOR_STUDIO_MEDIA_PREFIX) || !(Number.isInteger(n) && n >= 0 && n < 50000) || length > UPLOAD_PIECE_MAX) {
    return json(context.request, { ok: false, error: "Bad piece", code: "bad_piece" }, 400);
  }
  const saved = await bucket.put(uploadPieceKey(key, n), context.request.body);
  return json(context.request, { ok: true, piece: n, size: saved.size });
}

/** Join pieces from..to-1 into one part of the multipart upload. */
async function joinPieces(context, key, bucket, body) {
  const [from, to, size, partNumber] = [body.from, body.to, body.size, body.partNumber].map(Number);
  const uploadId = String(body.uploadId || "").trim();
  if (!uploadId || !(from >= 0 && to > from && to - from <= 20) || !(size > 0 && size <= UPLOAD_PIECE_MAX) || !(partNumber >= 1 && partNumber <= 10000)) {
    return json(context.request, { ok: false, error: "Bad join", code: "bad_part" }, 400);
  }
  const pieces = await Promise.all(Array.from({ length: to - from }, async (_, i) => {
    const obj = await bucket.get(uploadPieceKey(key, from + i));
    return obj ? new Uint8Array(await obj.arrayBuffer()) : null;
  }));
  if (pieces.some((p) => !p) || pieces.reduce((sum, p) => sum + p.length, 0) !== size) {
    return json(context.request, { ok: false, error: "Part of the video is missing", code: "piece_missing" }, 409);
  }
  const whole = new Uint8Array(size);
  let at = 0;
  for (const p of pieces) { whole.set(p, at); at += p.length; }
  try {
    const part = await bucket.resumeMultipartUpload(key, uploadId).uploadPart(partNumber, whole);
    return json(context.request, { ok: true, partNumber, etag: part.etag });
  } catch (err) {
    if (!uploadGone(err)) throw err;
    return json(context.request, { ok: false, error: "This upload has expired. Please try again.", code: "upload_gone" }, 410);
  }
}

/** R2 says the multipart upload was finished, aborted or has expired. */
function uploadGone(err) {
  return /multipart upload does not exist|NoSuchUpload|\(10024\)/i.test(String((err && err.message) || err || ""));
}

async function handlePut(context, key) {
  const bucket = mediaBucket(context.env);
  const url = new URL(context.request.url);
  const action = String(url.searchParams.get("action") || "").toLowerCase();
  // desk381: parts may carry the token of their own upload instead of the staff cookie.
  if (!(action === "part" && uploadTokenOk(context.request, key, String(url.searchParams.get("uploadId") || "").trim()))
    && !(action === "piece" && piecesAllowed(context.request, key))) {
    assertMediaWrite(context.request);
  }

  // Creator Studio scripts: when MEDIA R2 is unbound, store small PDF/Word bytes in SALES KV.
  if (!bucket && String(key || "").startsWith(CREATOR_STUDIO_MEDIA_PREFIX)) {
    if (action === "part" || action === "piece") {
      return json(context.request, {
        ok: false,
        error: "Video/recording uploads need MEDIA R2 storage. Bind the bizgarh-media bucket as MEDIA in Cloudflare Pages, then redeploy.",
        code: "media_missing"
      }, 503);
    }
    const rawType = String(context.request.headers.get("Content-Type") || "").split(";")[0].trim().toLowerCase();
    const contentType = safeMediaType(rawType, /\.pdf$/i.test(key) ? "application/pdf" : "application/octet-stream")
      || (rawType === "application/octet-stream" ? "application/octet-stream" : "");
    if (!contentType) {
      return json(context.request, { ok: false, error: "Only PDF or Word script files can be stored without MEDIA R2", code: "bad_type" }, 415);
    }
    try {
      const saved = await putStudioMedia(context.env, key, context.request.body, contentType);
      return json(context.request, {
        ok: true,
        key,
        backend: saved.backend || "kv",
        src: "/api/media/" + key.split("/").map(encodeURIComponent).join("/")
      });
    } catch (err) {
      return json(context.request, {
        ok: false,
        error: err.message || "Upload failed",
        code: err.code || ""
      }, err.status || 500);
    }
  }

  if (!bucket) {
    return json(context.request, {
      ok: false,
      error: "MEDIA R2 binding missing — create bucket bizgarh-media and bind as MEDIA in Cloudflare Pages → Settings → Bindings, then redeploy.",
      code: "media_missing"
    }, 503);
  }

  if (action === "piece") return putPiece(context, key, bucket);

  if (action === "part") {
    const uploadId = String(url.searchParams.get("uploadId") || "").trim();
    const partNumber = Number(url.searchParams.get("partNumber") || 0);
    if (!uploadId || !(partNumber >= 1 && partNumber <= 10000)) {
      return json(context.request, { ok: false, error: "uploadId and partNumber required", code: "bad_part" }, 400);
    }
    const multipart = bucket.resumeMultipartUpload(key, uploadId);
    let part;
    try {
      part = await multipart.uploadPart(partNumber, context.request.body);
    } catch (err) {
      if (!uploadGone(err)) throw err;
      return json(context.request, { ok: false, error: "This upload has expired. Please upload the video again.", code: "upload_gone" }, 410);
    }
    return json(context.request, { ok: true, partNumber, etag: part.etag });
  }

  const contentType = safeMediaType(context.request.headers.get("Content-Type"), /\.pdf$/i.test(key) ? "application/pdf" : "video/mp4");
  if (!contentType) {
    return json(context.request, { ok: false, error: "Only video, audio, PDF or image files can be uploaded", code: "bad_type" }, 415);
  }
  await bucket.put(key, context.request.body, {
    httpMetadata: { contentType }
  });
  return json(context.request, { ok: true, key, backend: "r2", src: "/api/media/" + encodeURIComponent(key).replace(/%2F/gi, "/") });
}

async function handlePost(context, key) {
  const action = String(new URL(context.request.url).searchParams.get("action") || "").toLowerCase();
  const email = action === "pieces-join" && piecesAllowed(context.request, key) ? "" : assertMediaWrite(context.request);
  const bucket = mediaBucket(context.env);
  if (!bucket) {
    return json(context.request, {
      ok: false,
      error: "Video/recording uploads need MEDIA R2 storage. Bind the bizgarh-media bucket as MEDIA in Cloudflare Pages → Settings → Bindings, then redeploy.",
      code: "media_missing"
    }, 503);
  }
  let body = {};
  try { body = await context.request.json(); } catch { body = {}; }

  if (/^pieces-/.test(action) && !key.startsWith(CREATOR_STUDIO_MEDIA_PREFIX)) {
    return json(context.request, { ok: false, error: "Recordings only", code: "bad_key" }, 400);
  }
  // Which pieces are already here? `done`: the joined file is, only the answer was lost.
  if (action === "pieces-start") {
    const size = Number(body.size) || 0;
    const [head, have] = await Promise.all([bucket.head(key), listUploadPieces(bucket, key)]);
    context.waitUntil(dropOldUploadPieces(bucket).catch(() => {}));
    return json(context.request, {
      ok: true,
      done: !!(head && size && Number(head.size) === size),
      have,
      uploadToken: mediaUploadToken(email, key, PIECES)
    });
  }
  if (action === "pieces-join") return joinPieces(context, key, bucket, body);
  if (action === "pieces-drop") {
    await dropUploadPieces(bucket, key);
    return json(context.request, { ok: true });
  }

  if (action === "multipart-init" || action === "init") {
    const contentType = safeMediaType(body.contentType || context.request.headers.get("Content-Type"), "video/mp4");
    if (!contentType) {
      return json(context.request, { ok: false, error: "Only video, audio, PDF or image files can be uploaded", code: "bad_type" }, 415);
    }
    const multipart = await bucket.createMultipartUpload(key, {
      httpMetadata: { contentType }
    });
    return json(context.request, {
      ok: true,
      key,
      uploadId: multipart.uploadId,
      uploadToken: mediaUploadToken(email, key, multipart.uploadId),
      src: "/api/media/" + key.split("/").map(encodeURIComponent).join("/")
    });
  }

  // desk381: continue an earlier upload (its token may have expired).
  if (action === "multipart-resume") {
    const uploadId = String(body.uploadId || "").trim();
    if (!uploadId) return json(context.request, { ok: false, error: "uploadId required", code: "bad_input" }, 400);
    return json(context.request, { ok: true, key, uploadId, uploadToken: mediaUploadToken(email, key, uploadId) });
  }

  if (action === "multipart-complete" || action === "complete") {
    const uploadId = String(body.uploadId || "").trim();
    const parts = Array.isArray(body.parts) ? body.parts : [];
    if (!uploadId || !parts.length) {
      return json(context.request, { ok: false, error: "uploadId and parts required", code: "bad_complete" }, 400);
    }
    const multipart = bucket.resumeMultipartUpload(key, uploadId);
    try {
      await multipart.complete(parts.map((p) => ({
        partNumber: Number(p.partNumber),
        etag: String(p.etag || "")
      })));
    } catch (err) {
      // The first answer may have been lost on the way to a phone: the file is already joined.
      const head = await bucket.head(key).catch(() => null);
      const size = Number(body.size) || 0;
      if (!(head && size && Number(head.size) === size)) {
        if (!uploadGone(err)) throw err;
        return json(context.request, { ok: false, error: "This upload has expired. Please upload the video again.", code: "upload_gone" }, 410);
      }
    }
    if (body.pieces) context.waitUntil(dropUploadPieces(bucket, key).catch(() => {}));
    return json(context.request, {
      ok: true,
      key,
      src: "/api/media/" + key.split("/").map(encodeURIComponent).join("/")
    });
  }

  if (action === "multipart-abort" || action === "abort") {
    const uploadId = String(body.uploadId || "").trim();
    if (!uploadId) return json(context.request, { ok: false, error: "uploadId required" }, 400);
    const multipart = bucket.resumeMultipartUpload(key, uploadId);
    await multipart.abort();
    return json(context.request, { ok: true, aborted: true });
  }

  return json(context.request, { ok: false, error: "Unknown action", code: "action" }, 400);
}

export async function onRequest(context) {
  injectEnv(context.env);
  const request = context.request;
  const origin = originOf(request);

  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: mediaCors(origin) });
  }

  // Health probe (no object)
  const url = new URL(request.url);
  if (url.pathname === "/api/media" || url.pathname === "/api/media/") {
    const ready = Boolean(mediaBucket(context.env));
    return json(request, {
      ok: ready,
      ready,
      binding: "MEDIA",
      bucket: "bizgarh-media",
      // Scripts (PDF/Word under creator-studio/*) can use SALES KV when MEDIA is unbound.
      scriptKvFallback: true,
      code: ready ? "" : "media_missing"
    }, ready ? 200 : 503);
  }

  const key = keyFromContext(context);
  if (!key) {
    return json(request, { ok: false, error: "Missing media key", code: "bad_key" }, 400);
  }

  try {
    if (request.method === "GET") return await handleGet(context, key, false);
    if (request.method === "HEAD") return await handleGet(context, key, true);
    if (request.method === "PUT") return await handlePut(context, key);
    if (request.method === "POST") return await handlePost(context, key);
    return json(request, { ok: false, error: "Method not allowed" }, 405);
  } catch (err) {
    return json(request, {
      ok: false,
      error: err.message || "Media error",
      code: err.code || ""
    }, err.status || 500);
  }
}
