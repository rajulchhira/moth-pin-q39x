/**
 * Serve stored support ticket attachments (from R2 MEDIA or KV SALES).
 * GET/HEAD /api/support/attachment/:id[?download=1]
 * Supports Range requests so uploaded videos play smoothly in Control.
 */

import { injectEnv } from "../../../_shared/adapt.js";
import {
  isValidAttachmentId,
  readSupportAttachment,
  supportCors,
  supportJson
} from "../../../_shared/support.js";

function idFromContext(context) {
  const raw = context.params && context.params.id;
  if (Array.isArray(raw)) return String(raw[0] || "").trim();
  return String(raw || "").trim();
}

function safeDispositionFilename(name) {
  return String(name || "attachment")
    .replace(/["\\\r\n]+/g, "_")
    .slice(0, 120);
}

function shouldForceDownload(url, type) {
  if (url.searchParams.get("download") === "1") return true;
  if (type.startsWith("image/") || type.startsWith("video/") || type === "application/pdf" || type === "text/plain" || type === "text/csv") {
    return false;
  }
  return true;
}

export async function onRequest(context) {
  injectEnv(context.env);
  const request = context.request;
  const origin = String(request.headers.get("Origin") || "");

  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: supportCors(origin) });
  }
  if (request.method !== "GET" && request.method !== "HEAD") {
    return supportJson(request, { ok: false, error: "Method not allowed" }, 405);
  }

  const id = idFromContext(context);
  if (!isValidAttachmentId(id)) {
    return supportJson(request, { ok: false, error: "Invalid attachment id", code: "bad_id" }, 400);
  }

  try {
    const rangeHdr = request.headers.get("Range") || "";
    const out = await readSupportAttachment(context.env, id, rangeHdr);
    if (!out.ok) {
      if (out.status === 416) {
        return new Response("Invalid Range", {
          status: 416,
          headers: {
            "Content-Range": `bytes */${out.totalSize || 0}`,
            ...supportCors(origin)
          }
        });
      }
      return supportJson(request, { ok: false, error: out.error || "Not found" }, out.status || 404);
    }

    const url = new URL(request.url);
    const disp = shouldForceDownload(url, out.type) ? "attachment" : "inline";
    const fname = safeDispositionFilename(out.name);
    const headers = new Headers();
    headers.set("Content-Type", out.type || "application/octet-stream");
    headers.set("Content-Disposition", `${disp}; filename="${fname}"`);
    headers.set("X-Content-Type-Options", "nosniff");
    headers.set("Content-Security-Policy", "sandbox");
    headers.set("Accept-Ranges", "bytes");
    headers.set("Content-Length", String(out.size));
    headers.set("Cache-Control", "private, max-age=3600");
    if (out.status === 206 && out.range) {
      headers.set("Content-Range", `bytes ${out.range.start}-${out.range.end}/${out.totalSize}`);
    }
    const cors = supportCors(origin);
    headers.set("Access-Control-Allow-Origin", cors["Access-Control-Allow-Origin"]);
    headers.set("Access-Control-Expose-Headers", cors["Access-Control-Expose-Headers"]);

    if (request.method === "HEAD") {
      return new Response(null, { status: out.status, headers });
    }
    return new Response(out.body, { status: out.status, headers });
  } catch (err) {
    return supportJson(request, {
      ok: false,
      error: err?.message || "Attachment error"
    }, err?.status || 500);
  }
}
