/**
 * Support query email composition & delivery tracking for desk@bizgarh.com.
 */

import { publicOrigin } from "./auth.js";
import { resolveSupportToEmail, sendTransactionalEmail } from "./mail.js";
import { readSupportAttachment } from "./support.js";

export const MAX_EMAIL_ATT_BYTES = 512 * 1024; // 512 KB per direct MIME attachment (Workers SMTP-safe)
export const MAX_EMAIL_ATT_TOTAL = 1024 * 1024; // 1 MB total direct MIME attachments

function envFlag(env, key, fallback = false) {
  const raw = env && env[key] != null
    ? String(env[key]).trim().toLowerCase()
    : (typeof process !== "undefined" && process?.env?.[key] != null
      ? String(process.env[key]).trim().toLowerCase()
      : "");
  if (!raw) return fallback;
  return raw === "1" || raw === "true" || raw === "yes" || raw === "on";
}

/** Inline MIME only when explicitly enabled — default is link-only (R2/KV URLs in the body). */
export function shouldInlineSupportAttachments(env) {
  return envFlag(env, "SUPPORT_INLINE_ATTACHMENTS", false);
}

/** desk365: per-file Open/Download links + image preview in the desk mail — off by default. */
export function supportEmailFileLinks(env) {
  return envFlag(env, "SUPPORT_EMAIL_FILE_LINKS", false);
}

function esc(s) {
  return String(s || "").replace(/[&<>"']/g, (ch) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[ch]));
}

function fmtBytes(bytes) {
  const n = Number(bytes) || 0;
  if (n < 1024) return n + " B";
  if (n < 1024 * 1024) return (n / 1024).toFixed(n < 10 * 1024 ? 1 : 0) + " KB";
  return (n / (1024 * 1024)).toFixed(1) + " MB";
}

function fmtIst(iso) {
  try {
    const d = iso ? new Date(iso) : new Date();
    if (Number.isNaN(d.getTime())) return String(iso || "");
    return d.toLocaleString("en-IN", {
      timeZone: "Asia/Kolkata",
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
      hour12: true
    }) + " IST";
  } catch {
    return String(iso || "");
  }
}

export function whatsappUrl(raw) {
  const clean = String(raw || "").trim();
  if (!clean) return "";
  const digits = clean.replace(/\D/g, "");
  if (clean.startsWith("+")) {
    return digits.length >= 7 && digits.length <= 15 ? "https://wa.me/" + digits : "";
  }
  if (digits.length < 10) return "";
  const num = digits.length === 10 ? "91" + digits : digits;
  return "https://wa.me/" + num;
}

export function resolveSiteOrigin(origin, env) {
  const raw = String(origin || "").trim().replace(/\/+$/, "");
  if (/^https?:\/\/[^/\s]+$/i.test(raw)) return raw;
  const fromEnv = String((env && env.APP_URL) || "").trim().replace(/\/+$/, "");
  if (/^https?:\/\/[^/\s]+$/i.test(fromEnv)) return fromEnv;
  return publicOrigin();
}

function fullAttachmentUrl(origin, rawUrl, id) {
  const s = String(rawUrl || "").trim();
  if (/^https?:\/\//i.test(s)) return s;
  const path = s.startsWith("/") ? s : (id ? "/api/support/attachment/" + encodeURIComponent(id) : "");
  return path ? origin + path : "";
}

function sourceLabel(source) {
  if (source === "become-a-creator") return "Become a Creator form";
  if (source === "creator-crm") return "Creator CRM ticket";
  return "Help / Contact form";
}

export function buildSupportEmailPayload({ ticket, origin, env, attachedIds }) {
  const siteOrigin = resolveSiteOrigin(origin, env);
  const to = resolveSupportToEmail(env);
  const name = String(ticket?.name || "Visitor").trim();
  const email = String(ticket?.email || "").trim().toLowerCase();
  const wa = String(ticket?.whatsapp || "").trim();
  const waLink = whatsappUrl(wa);
  const id = String(ticket?.id || "").trim();
  const body = String(ticket?.body || "").trim();
  const courseId = String(ticket?.courseId || "").trim();
  const source = String(ticket?.source || "contact").trim();
  const receivedIst = fmtIst(ticket?.at);
  const controlUrl = siteOrigin + "/control#support";
  const attachedSet = new Set(Array.isArray(attachedIds) ? attachedIds : []);

  const snippet = body.replace(/\s+/g, " ").slice(0, 60);
  const subject = source === "become-a-creator"
    ? `[Bizgarh Creator Application · ${id}] ${name}`
    : source === "creator-crm"
      ? `[Bizgarh Creator Ticket · ${id}] ${name} — ${String(ticket?.title || "").replace(/\s+/g, " ").slice(0, 60)}`
    : `[Bizgarh Support · ${id}] ${name}${snippet ? " — " + snippet : ""}`;

  // desk419: a ticket raised in a creator's CRM.
  const fromCrm = source === "creator-crm";
  const ticketSubject = fromCrm ? String(ticket?.title || "").trim() : "";
  const category = fromCrm ? String(ticket?.category || "Other").trim() : "";

  const attachments = Array.isArray(ticket?.attachments) ? ticket.attachments : [];
  // desk365: queries with a photo/file reached the desk's mail server ("Sent") but never the inbox,
  // not even Spam — the mail filter silently quarantined them. Only those mails carried a remote
  // <img> and per-file Open/Download URLs. So by default the desk mail lists the files by name
  // and they are opened from Control → Support Inbox, exactly like a query without files.
  // SUPPORT_EMAIL_FILE_LINKS=1 brings the links back.
  const fileLinks = supportEmailFileLinks(env);
  const enrichedAtts = attachments.map((att) => {
    const viewUrl = fileLinks ? fullAttachmentUrl(siteOrigin, att.url, att.id) : "";
    const dlUrl = viewUrl
      ? viewUrl + (viewUrl.includes("?") ? "&" : "?") + "download=1"
      : "";
    return {
      ...att,
      viewUrl,
      dlUrl,
      sizeLabel: fmtBytes(att.size),
      isAttached: attachedSet.has(att.id)
    };
  });

  const attHtml = enrichedAtts.length
    ? `<tr>
        <td style="padding:20px 32px 0 32px;">
          <div style="font-family:Arial,Helvetica,sans-serif;font-size:11px;font-weight:800;letter-spacing:.12em;text-transform:uppercase;color:#4F46E5;margin-bottom:10px;">Attachments (${enrichedAtts.length})</div>
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;">
            ${enrichedAtts.map((a, idx) => {
              const border = idx > 0 ? "border-top:1px solid #f1f5f9;" : "";
              const imgBlock = a.kind === "image" && a.viewUrl
                ? `<div style="margin-top:8px;"><a href="${esc(a.viewUrl)}" target="_blank" rel="noopener"><img src="${esc(a.viewUrl)}" alt="${esc(a.name)}" style="max-width:100%;max-height:220px;border-radius:8px;border:1px solid #e2e8f0;display:block;"></a></div>`
                : "";
              const note = a.isAttached
                ? "Attached to this email &amp; hosted on Bizgarh"
                : (a.viewUrl ? "Hosted on Bizgarh (open or download below)" : "Open it in Control → Support Inbox");
              return `<tr>
                <td style="padding:12px 16px;${border}font-family:Arial,Helvetica,sans-serif;font-size:14px;color:#0f172a;">
                  <div style="font-weight:700;">${esc(a.name)} <span style="color:#64748b;font-weight:400;">(${esc(a.sizeLabel)} · ${esc(a.kind || "file")})</span></div>
                  <div style="font-size:12px;color:#64748b;margin-top:2px;">${note}</div>
                  ${a.viewUrl ? `<div style="margin-top:6px;font-size:13px;">
                    <a href="${esc(a.viewUrl)}" style="color:#4F46E5;font-weight:700;text-decoration:none;margin-right:14px;">Open file</a>
                    <a href="${esc(a.dlUrl)}" style="color:#047857;font-weight:700;text-decoration:none;">Download</a>
                  </div>` : ""}
                  ${imgBlock}
                </td>
              </tr>`;
            }).join("")}
          </table>
        </td>
      </tr>`
    : "";

  const html = `<!DOCTYPE html>
<html lang="en">
<body style="margin:0;padding:0;background:#eef1f7;">
  <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background:#eef1f7;padding:24px 0;">
    <tr>
      <td align="center">
        <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="max-width:620px;margin:0 auto;background:#fbf7f1;border-radius:16px;overflow:hidden;border:1px solid #eadfd4;">
          <tr>
            <td style="padding:0;background:linear-gradient(90deg,#4F46E5 0%,#7C3AED 48%,#E11D74 100%);height:6px;font-size:0;line-height:6px;">&nbsp;</td>
          </tr>
          <tr>
            <td style="padding:24px 32px 6px 32px;font-family:Arial,Helvetica,sans-serif;font-size:11px;font-weight:800;letter-spacing:.14em;text-transform:uppercase;color:#7C3AED;">
              ${esc(sourceLabel(source))} · ${esc(id)}
            </td>
          </tr>
          <tr>
            <td style="padding:4px 32px 0 32px;font-family:Georgia,'Times New Roman',serif;font-size:24px;line-height:1.25;color:#1e1b4b;font-weight:700;">
              ${fromCrm ? "New ticket from creator" : "New query from"} ${esc(name)}
            </td>
          </tr>
          <tr>
            <td style="padding:18px 32px 0 32px;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#ffffff;border:1px solid #eadfd4;border-radius:12px;">
                <tr>
                  <td style="padding:10px 16px;font-family:Arial,Helvetica,sans-serif;font-size:13px;color:#64748b;width:120px;border-bottom:1px solid #f1f5f9;">Ticket ID</td>
                  <td style="padding:10px 16px;font-family:monospace;font-size:13px;color:#0f172a;font-weight:700;border-bottom:1px solid #f1f5f9;">${esc(id)}</td>
                </tr>
                <tr>
                  <td style="padding:10px 16px;font-family:Arial,Helvetica,sans-serif;font-size:13px;color:#64748b;border-bottom:1px solid #f1f5f9;">Name</td>
                  <td style="padding:10px 16px;font-family:Arial,Helvetica,sans-serif;font-size:14px;color:#0f172a;font-weight:700;border-bottom:1px solid #f1f5f9;">${esc(name)}</td>
                </tr>
                <tr>
                  <td style="padding:10px 16px;font-family:Arial,Helvetica,sans-serif;font-size:13px;color:#64748b;border-bottom:1px solid #f1f5f9;">Email</td>
                  <td style="padding:10px 16px;font-family:Arial,Helvetica,sans-serif;font-size:14px;border-bottom:1px solid #f1f5f9;"><a href="mailto:${esc(email)}" style="color:#4F46E5;font-weight:700;text-decoration:none;">${esc(email)}</a></td>
                </tr>
                ${fromCrm ? `<tr>
                  <td style="padding:10px 16px;font-family:Arial,Helvetica,sans-serif;font-size:13px;color:#64748b;border-bottom:1px solid #f1f5f9;">Subject</td>
                  <td style="padding:10px 16px;font-family:Arial,Helvetica,sans-serif;font-size:14px;color:#0f172a;border-bottom:1px solid #f1f5f9;">${esc(ticketSubject)}</td>
                </tr>
                <tr>
                  <td style="padding:10px 16px;font-family:Arial,Helvetica,sans-serif;font-size:13px;color:#64748b;border-bottom:1px solid #f1f5f9;">Category</td>
                  <td style="padding:10px 16px;font-family:Arial,Helvetica,sans-serif;font-size:14px;color:#0f172a;border-bottom:1px solid #f1f5f9;">${esc(category)}</td>
                </tr>` : `<tr>
                  <td style="padding:10px 16px;font-family:Arial,Helvetica,sans-serif;font-size:13px;color:#64748b;border-bottom:1px solid #f1f5f9;">WhatsApp</td>
                  <td style="padding:10px 16px;font-family:Arial,Helvetica,sans-serif;font-size:14px;border-bottom:1px solid #f1f5f9;">
                    ${waLink
                      ? `<a href="${esc(waLink)}" style="color:#047857;font-weight:700;text-decoration:none;">${esc(wa)} (Open in WhatsApp)</a>`
                      : esc(wa || "—")}
                  </td>
                </tr>`}
                ${courseId ? `<tr>
                  <td style="padding:10px 16px;font-family:Arial,Helvetica,sans-serif;font-size:13px;color:#64748b;border-bottom:1px solid #f1f5f9;">Course</td>
                  <td style="padding:10px 16px;font-family:Arial,Helvetica,sans-serif;font-size:14px;color:#0f172a;border-bottom:1px solid #f1f5f9;">${esc(courseId)}</td>
                </tr>` : ""}
                <tr>
                  <td style="padding:10px 16px;font-family:Arial,Helvetica,sans-serif;font-size:13px;color:#64748b;">Received</td>
                  <td style="padding:10px 16px;font-family:Arial,Helvetica,sans-serif;font-size:13px;color:#334155;">${esc(receivedIst)}</td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:20px 32px 0 32px;">
              <div style="font-family:Arial,Helvetica,sans-serif;font-size:11px;font-weight:800;letter-spacing:.12em;text-transform:uppercase;color:#4F46E5;margin-bottom:8px;">Message</div>
              <div style="background:#ffffff;border:1px solid #eadfd4;border-radius:12px;padding:16px 18px;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.65;color:#1e293b;white-space:pre-wrap;word-break:break-word;">${esc(body)}</div>
            </td>
          </tr>
          ${attHtml}
          <tr>
            <td style="padding:24px 32px 28px 32px;" align="left">
              <a href="${esc(controlUrl)}" style="display:inline-block;background:#4F46E5;color:#ffffff;font-family:Arial,Helvetica,sans-serif;font-size:14px;font-weight:700;text-decoration:none;padding:12px 22px;border-radius:999px;">Open Control Support Inbox</a>
              <span style="display:inline-block;margin-left:12px;font-family:Arial,Helvetica,sans-serif;font-size:12px;color:#64748b;">Hit Reply to respond directly to ${esc(email)}</span>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const textLines = [
    fromCrm ? "New creator CRM ticket" : `New ${sourceLabel(source)} query`,
    "================================",
    `Ticket ID: ${id}`,
    `Name:      ${name}`,
    `Email:     ${email}`,
    ...(fromCrm
      ? [`Subject:   ${ticketSubject}`, `Category:  ${category}`]
      : [`WhatsApp:  ${wa || "—"}${waLink ? ` (${waLink})` : ""}`]),
    courseId ? `Course:    ${courseId}` : null,
    `Received:  ${receivedIst}`,
    "",
    "Message:",
    body,
    ""
  ].filter((l) => l !== null);

  if (enrichedAtts.length) {
    textLines.push(`Attachments (${enrichedAtts.length}):`);
    for (const a of enrichedAtts) {
      textLines.push(`- ${a.name} (${a.sizeLabel}, ${a.kind || "file"})${a.isAttached ? " [attached]" : ""}`);
      if (a.viewUrl) textLines.push(`  Open:     ${a.viewUrl}`);
      if (a.dlUrl) textLines.push(`  Download: ${a.dlUrl}`);
    }
    textLines.push("");
  }

  textLines.push(`Control Support Inbox: ${controlUrl}`);
  textLines.push(`Reply directly to this email to answer ${email}.`);

  const replyTo = name
    ? `"${name.replace(/["\\\r\n]/g, "")}" <${email}>`
    : email;

  return {
    to,
    name: "Bizgarh Desk",
    replyTo,
    subject,
    html,
    text: textLines.join("\n")
  };
}

function bytesToBase64(bytes) {
  if (!bytes) return "";
  if (bytes instanceof ArrayBuffer) return Buffer.from(bytes).toString("base64");
  if (ArrayBuffer.isView(bytes)) {
    return Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString("base64");
  }
  return "";
}

async function readStreamToBuffer(body) {
  if (!body) return null;
  if (body instanceof ArrayBuffer) return body;
  if (ArrayBuffer.isView(body)) {
    return body.buffer.slice(body.byteOffset, body.byteOffset + body.byteLength);
  }
  if (typeof body.getReader === "function") {
    const reader = body.getReader();
    const chunks = [];
    let total = 0;
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      if (value) {
        chunks.push(value);
        total += value.byteLength;
      }
    }
    const merged = new Uint8Array(total);
    let off = 0;
    for (const c of chunks) {
      merged.set(c, off);
      off += c.byteLength;
    }
    return merged.buffer;
  }
  return null;
}

export function selectMimeAttachments(rawList) {
  const mimeAttachments = [];
  const attachedIds = [];
  let running = 0;
  for (const item of Array.isArray(rawList) ? rawList : []) {
    if (!item || !item.bytes || !item.name) continue;
    const size = item.bytes.byteLength || 0;
    if (size <= 0 || size > MAX_EMAIL_ATT_BYTES) continue;
    if (running + size > MAX_EMAIL_ATT_TOTAL) continue;
    const contentBase64 = bytesToBase64(item.bytes);
    if (!contentBase64) continue;
    mimeAttachments.push({
      filename: item.name,
      contentType: item.type || "application/octet-stream",
      contentBase64
    });
    if (item.id) attachedIds.push(item.id);
    running += size;
  }
  return { mimeAttachments, attachedIds };
}

export async function loadSmallAttachmentsFromStorage(env, attachments) {
  const out = [];
  let running = 0;
  for (const att of Array.isArray(attachments) ? attachments : []) {
    if (!att || !att.id) continue;
    const estSize = Number(att.size) || 0;
    if (estSize > MAX_EMAIL_ATT_BYTES || running + estSize > MAX_EMAIL_ATT_TOTAL) continue;
    try {
      const loaded = await readSupportAttachment(env, att.id, null);
      if (!loaded.ok || !loaded.body) continue;
      const buf = await readStreamToBuffer(loaded.body);
      if (!buf || buf.byteLength > MAX_EMAIL_ATT_BYTES || running + buf.byteLength > MAX_EMAIL_ATT_TOTAL) continue;
      running += buf.byteLength;
      out.push({
        id: att.id,
        name: att.name || loaded.name || "attachment",
        type: att.type || loaded.type || "application/octet-stream",
        bytes: buf
      });
    } catch {
      /* Link-only fallback remains in email body */
    }
  }
  return out;
}

function isTransientMailError(err) {
  const code = String(err?.code || "");
  const msg = String(err?.message || err || "");
  if (code === "smtp_auth_failed" || code === "email_not_configured" || code === "smtp_not_configured"
    || code === "resend_not_configured" || code === "bad_recipient") {
    return false;
  }
  return code === "smtp_error"
    || code === "smtp_message_too_large"
    || code === "resend_error"
    || /timeout|closed|ECONN|network|temporar|try again|421|451|452/i.test(msg);
}

/** Safe, public-facing copy when desk email fails (never includes secrets or SMTP transcripts). */
export function publicSupportDeliveryError(code) {
  const c = String(code || "").trim();
  if (c === "email_not_configured" || c === "smtp_not_configured" || c === "resend_not_configured") {
    return "Your message was saved, but desk email is not configured right now. Please also write to desk@bizgarh.com.";
  }
  if (c === "smtp_auth_failed" || c === "email_auth_failed") {
    return "Your message was saved, but we could not email the desk right now. Please also write to desk@bizgarh.com.";
  }
  if (c === "bad_recipient") {
    return "Your message was saved, but the desk email address looks invalid. Please write to desk@bizgarh.com.";
  }
  return "Your message was saved, but we could not email the desk right now. Please also write to desk@bizgarh.com.";
}

export async function dispatchSupportEmail({
  ticket,
  env,
  origin,
  rawAttachments,
  prevDelivery,
  sendEmailImpl
}) {
  const sender = sendEmailImpl || sendTransactionalEmail;
  const to = resolveSupportToEmail(env);
  const attempts = Math.max(0, Number(prevDelivery?.attempts) || 0) + 1;
  const prevSentAt = prevDelivery?.sentAt || null;
  // Default: notification email with clickable R2/KV links (no large MIME through Workers SMTP).
  const inline = shouldInlineSupportAttachments(env);
  const selected = inline
    ? selectMimeAttachments(rawAttachments)
    : { mimeAttachments: [], attachedIds: [] };
  const { mimeAttachments, attachedIds } = selected;
  const payload = buildSupportEmailPayload({ ticket, origin, env, attachedIds });

  const sendOnce = (atts, bodyPayload) => sender({
    ...(bodyPayload || payload),
    attachments: atts,
    env
  }, env);

  try {
    let result;
    try {
      result = await sendOnce(mimeAttachments);
    } catch (firstErr) {
      // If a provider rejects inline MIME attachments (e.g. size cap), retry once link-only
      // so the desk still receives the query + full clickable attachment URLs.
      const code = String(firstErr?.code || "");
      const canFallbackLinkOnly = mimeAttachments.length > 0
        && code !== "email_not_configured"
        && code !== "smtp_not_configured"
        && code !== "resend_not_configured"
        && code !== "bad_recipient"
        && code !== "smtp_auth_failed";
      if (!canFallbackLinkOnly) {
        if (!isTransientMailError(firstErr)) throw firstErr;
        // One short automatic retry for transient transport failures.
        await new Promise((r) => setTimeout(r, 400));
        result = await sendOnce(mimeAttachments);
      } else {
        const linkOnlyPayload = buildSupportEmailPayload({ ticket, origin, env, attachedIds: [] });
        try {
          result = await sendOnce([], linkOnlyPayload);
        } catch (linkErr) {
          if (!isTransientMailError(linkErr)) throw linkErr;
          await new Promise((r) => setTimeout(r, 400));
          result = await sendOnce([], linkOnlyPayload);
        }
      }
    }

    const sentAt = new Date().toISOString();
    return {
      ok: true,
      emailDelivery: {
        status: "sent",
        to: result?.to || to,
        provider: String(result?.provider || ""),
        attempts,
        at: sentAt,
        sentAt,
        error: "",
        code: "",
        messageId: String(result?.messageId || "")
      }
    };
  } catch (err) {
    const at = new Date().toISOString();
    const errorMsg = String(err?.message || err || "Email delivery failed").slice(0, 300);
    const errorCode = String(err?.code || "email_error").slice(0, 60);
    try {
      console.error("[support-email-failed]", {
        ticketId: ticket?.id,
        to,
        code: errorCode,
        error: errorMsg
      });
    } catch { /* ignore */ }
    return {
      ok: false,
      emailDelivery: {
        status: "failed",
        to,
        provider: "",
        attempts,
        at,
        sentAt: prevSentAt,
        error: errorMsg,
        code: errorCode,
        messageId: ""
      }
    };
  }
}
