/**
 * Support / Help Centre tickets API.
 * GET   /api/support               — Staff: all tickets; Learner (?email=): own tickets.
 * POST  /api/support               — Public Help/Contact form submission (multipart/form-data or JSON)
 *                                    with required WhatsApp number + optional multi-file attachments.
 * desk419: GET ?creator=<email> and POST source=creator-crm are a creator's own CRM tickets.
 * PATCH /api/support               — Staff reply / status / assignee update.
 * PUT   /api/support               — Same as PATCH (compat).
 */

import crypto from "node:crypto";
import { injectEnv } from "../_shared/adapt.js";
import { readLearnerSession } from "../_shared/session.js";
import { OWNER_EMAILS } from "../_shared/staff-auth.js";
import { mailConfigStatus, resolveSupportToEmail } from "../_shared/mail.js";
import {
  dispatchSupportEmail,
  loadSmallAttachmentsFromStorage,
  publicSupportDeliveryError
} from "../_shared/support-mail.js";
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
      source: String(fd.get("source") || "contact").trim().toLowerCase(),
      subject: String(fd.get("subject") || "").trim(),
      category: String(fd.get("category") || "").trim(),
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
    source: String(body?.source || "contact").trim().toLowerCase(),
    subject: String(body?.subject || "").trim(),
    category: String(body?.category || "").trim(),
    files: [],
    jsonAttachments: Array.isArray(body?.attachments) ? body.attachments : []
  };
}

function requestSiteOrigin(request) {
  try {
    const u = new URL(request.url);
    if (u.origin && /^https?:\/\//i.test(u.origin)) return u.origin;
  } catch { /* ignore */ }
  return "";
}

function stripInternalTicketFields(ticket) {
  if (!ticket || typeof ticket !== "object") return ticket;
  const { emailDelivery, ...rest } = ticket;
  return rest;
}

const isOwnerRole = (staff) => ["owner", "superadmin"].includes(staff.role) || OWNER_EMAILS.has(normEmail(staff.email));

/** A creator's CRM ticket is for the desk and that creator, not for other creators. */
function visibleToStaff(staff, tickets) {
  const list = tickets || [];
  return isOwnerRole(staff) ? list : list.filter((t) => t.source !== "creator-crm" || normEmail(t.email) === normEmail(staff.email));
}

/** Whose CRM tickets: a creator only ever gets their own; the owner may open any creator's CRM. */
function crmTicketEmail(staff, asked) {
  const want = normEmail(asked);
  return want && isOwnerRole(staff) && validEmail(want) ? want : normEmail(staff.email);
}

async function handleGet(context) {
  const request = context.request;
  const staff = resolveSupportStaff(request);
  const url = new URL(request.url);
  // Learners only ever see their own tickets: the email comes from their session cookie,
  // not the query string (which let anyone read another person's name / phone / message).
  const learner = staff ? null : readLearnerSession(request);
  const queryEmail = learner ? learner.email : "";

  if (!staff && !(queryEmail && validEmail(queryEmail) && isTrustedRequest(request))) {
    return supportJson(request, { ok: false, error: "Please log in to see your support tickets", code: "unauthorized" }, 401);
  }

  const { ok, missing, doc, error } = await readSupportDoc(context.env);
  if (!ok && missing === "kv") {
    return supportJson(request, {
      ok: false,
      error: "SALES KV binding missing",
      code: "kv_missing",
      ...emptySupportDoc(),
      ...(staff ? { mailConfig: mailConfigStatus(context.env) } : {})
    }, 503);
  }

  if (staff && url.searchParams.has("creator")) {
    const mine = crmTicketEmail(staff, url.searchParams.get("creator"));
    return supportJson(request, {
      ok: true,
      tickets: (doc.tickets || [])
        .filter((t) => t.source === "creator-crm" && normEmail(t.email) === mine)
        .map(stripInternalTicketFields)
    });
  }

  const tickets = staff
    ? visibleToStaff(staff, doc.tickets)
    : (doc.tickets || [])
      .filter((t) => normEmail(t.email) === queryEmail)
      .map(stripInternalTicketFields);

  return supportJson(request, {
    ok: true,
    source: missing === "empty" && !tickets.length ? "empty" : "kv",
    parseError: error || null,
    version: doc.version,
    updatedAt: doc.updatedAt,
    tickets,
    ...(staff ? { mailConfig: mailConfigStatus(context.env) } : {})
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

  const fromCrm = input.source === "creator-crm";
  if (fromCrm) {
    const staff = resolveSupportStaff(request);
    if (!staff) {
      return supportJson(request, { ok: false, error: "Please sign in to the CRM again, then submit the ticket.", code: "unauthorized" }, 401);
    }
    input.email = crmTicketEmail(staff, input.email);
    input.name = input.name || input.email;
    if (!input.subject) {
      return supportJson(request, { ok: false, error: "Please enter a subject.", code: "bad_subject" }, 400);
    }
  }

  if (!input.name) {
    return supportJson(request, { ok: false, error: "Please enter your name.", code: "bad_name" }, 400);
  }
  if (!validEmail(input.email)) {
    return supportJson(request, { ok: false, error: "Please enter a valid email address.", code: "bad_email" }, 400);
  }
  const wa = fromCrm ? { ok: true, normalized: "" } : validateWhatsapp(input.whatsapp);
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

  const { ok: kvOk, missing: kvMissing } = await readSupportDoc(context.env);
  if (!kvOk && kvMissing === "kv") {
    return supportJson(request, { ok: false, error: "SALES KV binding missing", code: "kv_missing" }, 503);
  }

  const now = new Date().toISOString();
  const ticketId = "tk-" + Date.now() + "-" + crypto.randomBytes(3).toString("hex");
  const savedAttachments = [];
  const rawForEmail = [];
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
    rawForEmail.push({
      id: saved.id,
      name: saved.name,
      type: saved.type,
      bytes: item.bytes
    });
  }

  const deskTo = resolveSupportToEmail(context.env);
  const ticket = sanitizeTicket({
    id: ticketId,
    title: input.source === "become-a-creator"
      ? `Creator application: ${input.name}`
      : fromCrm ? input.subject : (input.message.slice(0, 80) || "Support"),
    body: input.message,
    name: input.name,
    email: input.email,
    whatsapp: wa.normalized,
    courseId: input.courseId,
    source: input.source,
    category: input.category,
    status: "OPEN",
    assignee: "",
    attachments: savedAttachments,
    replies: [],
    emailDelivery: {
      status: "pending",
      to: deskTo,
      provider: "",
      attempts: 0,
      at: now,
      sentAt: null,
      error: "",
      code: "",
      messageId: ""
    },
    at: now,
    updatedAt: now
  });

  // Save ticket to KV before emailing so queries are never lost even if SMTP/Resend fails.
  const firstRead = await readSupportDoc(context.env);
  if (!firstRead.ok && firstRead.missing === "kv") {
    return supportJson(request, { ok: false, error: "SALES KV binding missing", code: "kv_missing" }, 503);
  }
  const initialList = [ticket, ...(firstRead.doc.tickets || []).filter((t) => t.id !== ticket.id)];
  await writeSupportDoc(context.env, initialList);

  const mailResult = await dispatchSupportEmail({
    ticket,
    env: context.env,
    origin: requestSiteOrigin(request),
    rawAttachments: rawForEmail,
    prevDelivery: ticket.emailDelivery,
    sendEmailImpl: context.sendEmailImpl
  });

  const finalTicket = sanitizeTicket({
    ...ticket,
    emailDelivery: mailResult.emailDelivery,
    updatedAt: mailResult.emailDelivery.at || now
  });

  const latestRead = await readSupportDoc(context.env);
  const mergedList = [
    finalTicket,
    ...((latestRead.doc?.tickets || initialList).filter((t) => t.id !== finalTicket.id))
  ];
  await writeSupportDoc(context.env, mergedList);

  const publicDelivery = finalTicket.emailDelivery
    ? {
        status: finalTicket.emailDelivery.status,
        to: finalTicket.emailDelivery.to || deskTo,
        at: finalTicket.emailDelivery.at,
        sentAt: finalTicket.emailDelivery.sentAt,
        // Safe machine code only (no secrets / raw SMTP transcripts).
        code: finalTicket.emailDelivery.code || ""
      }
    : null;

  const delivered = Boolean(mailResult.ok);
  // Ticket is always persisted in KV first. When SMTP/Resend fails, still return 201 so
  // the query is not lost — but never claim delivery succeeded (no fake success).
  return supportJson(request, {
    ok: true,
    delivered,
    ticket: stripInternalTicketFields(finalTicket),
    emailDelivery: publicDelivery,
    ...(delivered
      ? {}
      : {
          error: publicSupportDeliveryError(publicDelivery?.code),
          code: publicDelivery?.code || "email_delivery_failed"
        })
  }, 201);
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
  if (idx === -1 || !visibleToStaff(staff, [list[idx]]).length) {
    return supportJson(request, { ok: false, error: "Ticket not found", code: "not_found" }, 404);
  }

  const cur = list[idx];
  const now = new Date().toISOString();

  if (body?.action === "retry_email" || body?.retryEmail === true) {
    const rawAttachments = await loadSmallAttachmentsFromStorage(context.env, cur.attachments);
    const mailResult = await dispatchSupportEmail({
      ticket: cur,
      env: context.env,
      origin: requestSiteOrigin(request),
      rawAttachments,
      prevDelivery: cur.emailDelivery,
      sendEmailImpl: context.sendEmailImpl
    });

    const fresh = await readSupportDoc(context.env);
    const freshList = Array.isArray(fresh.doc?.tickets) ? fresh.doc.tickets.slice() : list;
    const freshIdx = freshList.findIndex((t) => t.id === id);
    const baseRow = freshIdx !== -1 ? freshList[freshIdx] : cur;
    const updated = sanitizeTicket({
      ...baseRow,
      emailDelivery: mailResult.emailDelivery,
      updatedAt: mailResult.emailDelivery.at || now
    });
    if (freshIdx !== -1) freshList[freshIdx] = updated;
    else freshList.unshift(updated);
    const saved = await writeSupportDoc(context.env, freshList);

    return supportJson(request, {
      ok: true,
      delivered: mailResult.ok,
      ticket: updated,
      emailDelivery: updated.emailDelivery,
      updatedAt: saved.updatedAt,
      tickets: visibleToStaff(staff, saved.tickets)
    });
  }

  const replyText = String(body?.reply || body?.body || "").trim().slice(0, 4000);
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
    tickets: visibleToStaff(staff, saved.tickets)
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
