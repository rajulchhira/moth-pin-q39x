/**
 * Support / Help Centre tickets API.
 * GET   /api/support               — Staff: all tickets; Learner (?email=): own tickets.
 * POST  /api/support               — Public Help/Contact form submission (multipart/form-data or JSON)
 *                                    with required WhatsApp number + optional multi-file attachments.
 * PATCH /api/support               — Staff reply / status / assignee update.
 * PUT   /api/support               — Same as PATCH (compat).
 */

import crypto from "node:crypto";
import { injectEnv } from "../_shared/adapt.js";
import {
  MAX_ATTACHMENTS,
  MAX_TOTAL_BYTES,
  classifyAttachment,
  emptySupportDoc,
  isTrustedRequest,
  normEmail,
  readSupportDoc,
  resolveSupportStaff,
  sanitizeFilename,
  sanitizeTicket,
  saveSupportAttachment,
  supportCors,
  supportJson,
  validEmail,
  validateWhatsapp,
  writeSupportDoc
} from "../_shared/support.js";

function fmtMb(bytes) {
  return Math.round(bytes / (1024 * 1024)) + " MB";
}

function decodeBase64DataUrl(dataUrl) {
  const m = String(dataUrl || "").match(/^data:([^;]+);base64,([A-Za-z0-9+/=\s]+)$/);
  if (!m) return null;
  const mime = m[1].trim().toLowerCase();
  const buf = Buffer.from(m[2].replace(/\s+/g, ""), "base64");
  return {
    mime,
    bytes: buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength)
  };
}

async function parseIncomingTicket(request) {
  const ct = String(request.headers.get("Content-Type") || "").toLowerCase();
  if (ct.includes("multipart/form-data")) {
    const fd = await request.formData();
    const rawFiles = [
      ...fd.getAll("attachments"),
      ...fd.getAll("files"),
      ...fd.getAll("attachment")
    ].filter((v) => v && typeof v === "object" && typeof v.arrayBuffer === "function" && Number(v.size) > 0);
    return {
      name: String(fd.get("name") || "").trim(),
      email: normEmail(fd.get("email") || ""),
      whatsapp: String(fd.get("whatsapp") || "").trim(),
      message: String(fd.get("message") || fd.get("body") || "").trim(),
      courseId: String(fd.get("courseId") || "").trim(),
      files: rawFiles,
      jsonAttachments: []
    };
  }
  let body = {};
  try {
    body = await request.json();
  } catch {
    body = {};
  }
  return {
    name: String(body?.name || "").trim(),
    email: normEmail(body?.email || ""),
    whatsapp: String(body?.whatsapp || "").trim(),
    message: String(body?.message || body?.body || "").trim(),
    courseId: String(body?.courseId || "").trim(),
    files: [],
    jsonAttachments: Array.isArray(body?.attachments) ? body.attachments : []
  };
}

async function handleGet(context) {
  const request = context.request;
  const staff = resolveSupportStaff(request);
  const url = new URL(request.url);
  const queryEmail = normEmail(url.searchParams.get("email") || "");

  if (!staff && !(queryEmail && validEmail(queryEmail) && isTrustedRequest(request))) {
    return supportJson(request, { ok: false, error: "Sign in as staff to read support tickets", code: "unauthorized" }, 401);
  }

  const { ok, missing, doc, error } = await readSupportDoc(context.env);
  if (!ok && missing === "kv") {
    return supportJson(request, {
      ok: false,
      error: "SALES KV binding missing",
      code: "kv_missing",
      ...emptySupportDoc()
    }, 503);
  }

  const tickets = staff
    ? (doc.tickets || [])
    : (doc.tickets || []).filter((t) => normEmail(t.email) === queryEmail);

  return supportJson(request, {
    ok: true,
    source: missing === "empty" && !tickets.length ? "empty" : "kv",
    parseError: error || null,
    version: doc.version,
    updatedAt: doc.updatedAt,
    tickets
  });
}

async function handlePost(context) {
  const request = context.request;
  if (!isTrustedRequest(request)) {
    return supportJson(request, { ok: false, error: "Forbidden", code: "forbidden" }, 403);
  }

  let input;
  try {
    input = await parseIncomingTicket(request);
  } catch {
    return supportJson(request, { ok: false, error: "Could not read form data.", code: "bad_body" }, 400);
  }

  if (!input.name) {
    return supportJson(request, { ok: false, error: "Please enter your name.", code: "bad_name" }, 400);
  }
  if (!validEmail(input.email)) {
    return supportJson(request, { ok: false, error: "Please enter a valid email address.", code: "bad_email" }, 400);
  }
  const wa = validateWhatsapp(input.whatsapp);
  if (!wa.ok) {
    return supportJson(request, { ok: false, error: wa.error, code: "bad_whatsapp" }, 400);
  }
  if (!input.message) {
    return supportJson(request, { ok: false, error: "Please enter a message.", code: "bad_message" }, 400);
  }

  const totalCount = input.files.length + input.jsonAttachments.length;
  if (totalCount > MAX_ATTACHMENTS) {
    return supportJson(request, {
      ok: false,
      error: `You can attach up to ${MAX_ATTACHMENTS} files per message.`,
      code: "too_many_files"
    }, 400);
  }

  const prepared = [];
  let totalBytes = 0;

  for (const f of input.files) {
    const name = sanitizeFilename(f.name || "attachment");
    const cls = classifyAttachment(name, f.type);
    if (!cls.ok) {
      return supportJson(request, { ok: false, error: cls.error, code: "bad_file_type" }, 415);
    }
    const size = Number(f.size) || 0;
    if (size <= 0) continue;
    if (size > cls.maxBytes) {
      return supportJson(request, {
        ok: false,
        error: `${name} exceeds the ${fmtMb(cls.maxBytes)} per-file limit.`,
        code: "file_too_large"
      }, 413);
    }
    totalBytes += size;
    if (totalBytes > MAX_TOTAL_BYTES) {
      return supportJson(request, {
        ok: false,
        error: `Total attachments cannot exceed ${fmtMb(MAX_TOTAL_BYTES)}.`,
        code: "total_too_large"
      }, 413);
    }
    const bytes = await f.arrayBuffer();
    prepared.push({ name, type: cls.mime, kind: cls.kind, ext: cls.ext, bytes });
  }

  for (const item of input.jsonAttachments) {
    if (!item || typeof item !== "object" || !item.dataUrl) continue;
    const decoded = decodeBase64DataUrl(item.dataUrl);
    if (!decoded) {
      return supportJson(request, { ok: false, error: "Invalid attachment encoding.", code: "bad_file" }, 400);
    }
    const name = sanitizeFilename(item.name || "attachment");
    const cls = classifyAttachment(name, item.type || decoded.mime);
    if (!cls.ok) {
      return supportJson(request, { ok: false, error: cls.error, code: "bad_file_type" }, 415);
    }
    const size = decoded.bytes.byteLength;
    if (size <= 0) continue;
    if (size > cls.maxBytes) {
      return supportJson(request, {
        ok: false,
        error: `${name} exceeds the ${fmtMb(cls.maxBytes)} per-file limit.`,
        code: "file_too_large"
      }, 413);
    }
    totalBytes += size;
    if (totalBytes > MAX_TOTAL_BYTES) {
      return supportJson(request, {
        ok: false,
        error: `Total attachments cannot exceed ${fmtMb(MAX_TOTAL_BYTES)}.`,
        code: "total_too_large"
      }, 413);
    }
    prepared.push({ name, type: cls.mime, kind: cls.kind, ext: cls.ext, bytes: decoded.bytes });
  }

  const now = new Date().toISOString();
  const ticketId = "tk-" + Date.now() + "-" + crypto.randomBytes(3).toString("hex");
  const savedAttachments = [];
  for (const item of prepared) {
    const saved = await saveSupportAttachment(context.env, {
      ticketId,
      name: item.name,
      type: item.type,
      kind: item.kind,
      ext: item.ext,
      bytes: item.bytes
    });
    savedAttachments.push(saved);
  }

  const ticket = sanitizeTicket({
    id: ticketId,
    title: input.message.slice(0, 80) || "Support",
    body: input.message,
    name: input.name,
    email: input.email,
    whatsapp: wa.normalized,
    courseId: input.courseId,
    status: "OPEN",
    assignee: "",
    attachments: savedAttachments,
    replies: [],
    at: now,
    updatedAt: now
  });

  const { ok, missing, doc } = await readSupportDoc(context.env);
  if (!ok && missing === "kv") {
    return supportJson(request, { ok: false, error: "SALES KV binding missing", code: "kv_missing" }, 503);
  }
  const nextList = [ticket, ...(doc.tickets || []).filter((t) => t.id !== ticket.id)];
  await writeSupportDoc(context.env, nextList);

  return supportJson(request, { ok: true, ticket }, 201);
}

async function handlePatch(context) {
  const request = context.request;
  const staff = resolveSupportStaff(request);
  if (!staff) {
    return supportJson(request, { ok: false, error: "Sign in as staff to update tickets", code: "unauthorized" }, 401);
  }

  let body = {};
  try {
    body = await request.json();
  } catch {
    body = {};
  }

  const id = String(body?.id || "").trim();
  if (!id) {
    return supportJson(request, { ok: false, error: "Ticket id required", code: "bad_id" }, 400);
  }

  const { ok, missing, doc } = await readSupportDoc(context.env);
  if (!ok && missing === "kv") {
    return supportJson(request, { ok: false, error: "SALES KV binding missing", code: "kv_missing" }, 503);
  }

  const list = Array.isArray(doc.tickets) ? doc.tickets.slice() : [];
  const idx = list.findIndex((t) => t.id === id);
  if (idx === -1) {
    return supportJson(request, { ok: false, error: "Ticket not found", code: "not_found" }, 404);
  }

  const cur = list[idx];
  const replyText = String(body?.reply || body?.body || "").trim().slice(0, 4000);
  const now = new Date().toISOString();
  const nextReplies = Array.isArray(cur.replies) ? cur.replies.slice() : [];
  if (replyText) {
    nextReplies.push({ by: staff.email, body: replyText, at: now });
  }
  const updated = sanitizeTicket({
    ...cur,
    status: body?.status ? String(body.status).toUpperCase() : cur.status,
    assignee: body?.assignee !== undefined ? String(body.assignee || "").trim() : (cur.assignee || staff.email),
    replies: nextReplies,
    updatedAt: now
  });
  list[idx] = updated;
  const saved = await writeSupportDoc(context.env, list);

  return supportJson(request, {
    ok: true,
    ticket: updated,
    updatedAt: saved.updatedAt,
    tickets: saved.tickets
  });
}

export async function onRequest(context) {
  injectEnv(context.env);
  const request = context.request;
  const origin = String(request.headers.get("Origin") || "");

  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: supportCors(origin) });
  }

  try {
    if (request.method === "GET") return await handleGet(context);
    if (request.method === "POST") return await handlePost(context);
    if (request.method === "PATCH" || request.method === "PUT") return await handlePatch(context);
    return supportJson(request, { ok: false, error: "Method not allowed", code: "method" }, 405);
  } catch (err) {
    return supportJson(request, {
      ok: false,
      error: err?.message || "Support API error",
      code: err?.code || ""
    }, err?.status || 500);
  }
}
