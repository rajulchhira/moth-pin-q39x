import { connect } from "cloudflare:sockets";
import crypto from "node:crypto";

function wrap76(s) {
  return String(s).replace(/(.{1,76})/g, "$1\r\n").trim();
}

export function encodeQuotedPrintable(input) {
  const bytes = Buffer.from(String(input || "").replace(/\r\n/g, "\n").replace(/\r/g, "\n"), "utf8");
  const lines = [];
  let line = "";

  const flush = () => {
    lines.push(line);
    line = "";
  };

  const appendToken = (token) => {
    if (line.length + token.length > 75) {
      lines.push(line + "=");
      line = "";
    }
    line += token;
  };

  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i];
    if (b === 0x0a) {
      // Escape trailing space or tab at end of line per RFC 2045 §6.7.
      if (line.endsWith(" ")) {
        line = line.slice(0, -1);
        appendToken("=20");
      } else if (line.endsWith("\t")) {
        line = line.slice(0, -1);
        appendToken("=09");
      }
      flush();
      continue;
    }
    const isPrintableSafe = (b >= 33 && b <= 126 && b !== 61) || b === 32 || b === 9;
    if (isPrintableSafe) {
      appendToken(String.fromCharCode(b));
    } else {
      appendToken("=" + b.toString(16).toUpperCase().padStart(2, "0"));
    }
  }
  if (line.endsWith(" ")) {
    line = line.slice(0, -1);
    appendToken("=20");
  } else if (line.endsWith("\t")) {
    line = line.slice(0, -1);
    appendToken("=09");
  }
  flush();
  return lines.join("\r\n");
}

function encodeSubjectHeader(subject) {
  const clean = cleanHeader(subject);
  if (/^[\x20-\x7E]*$/.test(clean) && !clean.includes("=?")) {
    return clean;
  }
  return `=?UTF-8?B?${Buffer.from(clean, "utf8").toString("base64")}?=`;
}

function extractEmailAddress(addr, fallback) {
  const raw = cleanHeader(addr);
  const angle = raw.match(/<([^>\s]+@[^>\s]+)>/);
  if (angle && isSimpleEmail(angle[1])) return angle[1].toLowerCase();
  if (isSimpleEmail(raw)) return raw.toLowerCase();
  return cleanHeader(fallback || "desk@bizgarh.com").toLowerCase();
}

function domainOfEmail(email) {
  const clean = extractEmailAddress(email, "desk@bizgarh.com");
  const at = clean.lastIndexOf("@");
  const domain = at > 0 ? clean.slice(at + 1).toLowerCase() : "";
  return /^[a-z0-9.-]+\.[a-z]{2,}$/.test(domain) ? domain : "bizgarh.com";
}

function resolveFromHeader(configuredFrom, fallbackEmail, fromName) {
  const email = extractEmailAddress(configuredFrom, fallbackEmail);
  if (fromName) {
    const cleanName = cleanHeader(fromName).replace(/["\\<>]/g, "");
    return cleanName ? `${cleanName} <${email}>` : email;
  }
  const cleanConfigured = cleanHeader(configuredFrom);
  if (cleanConfigured) return cleanConfigured;
  return `Bizgarh Desk <${email}>`;
}

const RESERVED_EXTRA_HEADERS = new Set([
  "from",
  "to",
  "cc",
  "bcc",
  "reply-to",
  "subject",
  "date",
  "message-id",
  "mime-version",
  "content-type",
  "content-transfer-encoding"
]);

function sanitizeExtraHeaders(headers) {
  if (!headers || typeof headers !== "object" || Array.isArray(headers)) return [];
  const out = [];
  for (const [k, v] of Object.entries(headers)) {
    const name = String(k || "").trim();
    if (!/^[A-Za-z][A-Za-z0-9-]{0,63}$/.test(name)) continue;
    if (RESERVED_EXTRA_HEADERS.has(name.toLowerCase())) continue;
    const val = cleanHeader(v);
    if (!val) continue;
    out.push([name, val]);
  }
  return out;
}

function withTimeout(promise, ms, msg) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(msg)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

function attachIo(socket) {
  const writer = socket.writable.getWriter();
  const reader = socket.readable.getReader();
  const decoder = new TextDecoder();
  let leftover = "";

  async function readResp() {
    const started = Date.now();
    while (true) {
      if (Date.now() - started > 12000) throw new Error("SMTP timeout");
      const chunk = await withTimeout(reader.read(), 12000, "SMTP timeout");
      if (chunk.done) throw new Error("SMTP closed");
      leftover += decoder.decode(chunk.value, { stream: true });
      const chunks = leftover.split(/\r?\n/);
      leftover = chunks.pop() || "";
      const lines = chunks.filter(Boolean);
      if (!lines.length) continue;
      const last = lines[lines.length - 1];
      if (/^\d{3} /.test(last)) {
        return { code: Number(last.slice(0, 3)), text: lines.join("\n") };
      }
    }
  }

  async function talk(cmd) {
    if (cmd != null) await writer.write(new TextEncoder().encode(cmd + "\r\n"));
    return readResp();
  }

  async function writeRaw(raw) {
    const bytes = Buffer.from(String(raw || ""), "utf8");
    const CHUNK = 24 * 1024;
    for (let i = 0; i < bytes.length; i += CHUNK) {
      await writer.write(bytes.subarray(i, Math.min(i + CHUNK, bytes.length)));
    }
  }

  async function close() {
    try { await writer.close(); } catch { /* ignore */ }
    try { reader.releaseLock(); } catch { /* ignore */ }
    try { socket.close(); } catch { /* ignore */ }
  }

  async function release() {
    try { writer.releaseLock(); } catch { /* ignore */ }
    try { reader.releaseLock(); } catch { /* ignore */ }
  }

  return { talk, readResp, writeRaw, close, release };
}

async function smtpSession(host, port) {
  const useTls = Number(port) === 465;
  let socket = connect(
    { hostname: host, port: Number(port) },
    { secureTransport: useTls ? "on" : "starttls" }
  );
  await withTimeout(socket.opened, 10000, "SMTP connect timeout");
  let io = attachIo(socket);

  const greet = await io.readResp();
  if (greet.code !== 220) throw new Error(greet.text || "SMTP greeting failed");

  if (!useTls) {
    const ehlo = await io.talk("EHLO bizgarh.com");
    if (ehlo.code !== 250) throw new Error(ehlo.text);
    const start = await io.talk("STARTTLS");
    if (start.code !== 220) throw new Error(start.text);
    await io.release();
    socket = socket.startTls();
    await withTimeout(socket.opened, 10000, "SMTP TLS timeout");
    io = attachIo(socket);
  }

  return io;
}

function cleanHeader(v) {
  return String(v || "").replace(/[\r\n]+/g, " ").trim();
}

function envVal(env, key, fallback) {
  const fromEnv = env && env[key] != null ? String(env[key]).trim() : "";
  if (fromEnv) return fromEnv;
  const fromProc = typeof process !== "undefined" && process?.env && process.env[key] != null
    ? String(process.env[key]).trim()
    : "";
  if (fromProc) return fromProc;
  return fallback === undefined ? "" : String(fallback);
}

function isSimpleEmail(v) {
  return /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(String(v || "").trim());
}

export function resolveSupportToEmail(env) {
  const raw = envVal(env, "SUPPORT_TO_EMAIL", "") || envVal(env, "DESK_EMAIL", "");
  if (raw && isSimpleEmail(raw)) return raw.toLowerCase();
  return "desk@bizgarh.com";
}

/** GoDaddy Professional Email (secureserver) + Titan Mail SMTP candidates. */
export function resolveSmtpEndpoints(env) {
  const primaryHost = envVal(env, "SMTP_HOST", "smtpout.secureserver.net") || "smtpout.secureserver.net";
  const primaryPort = Number(envVal(env, "SMTP_PORT", "465")) || 465;
  const endpoints = [];
  const push = (host, port) => {
    const h = String(host || "").trim().toLowerCase();
    const p = Number(port) || 0;
    if (!h || !p) return;
    if (endpoints.some((e) => e.host === h && e.port === p)) return;
    endpoints.push({ host: h, port: p });
  };
  push(primaryHost, primaryPort);
  push("smtpout.secureserver.net", 465);
  push("smtpout.secureserver.net", 587);
  push("smtp.titan.email", 465);
  push("smtp.titan.email", 587);
  return endpoints;
}

export function mailConfigStatus(env) {
  const smtpPass = envVal(env, "SMTP_PASS", "");
  const resendKey = envVal(env, "RESEND_API_KEY", "");
  const endpoints = resolveSmtpEndpoints(env);
  const smtpHost = endpoints[0]?.host || "smtpout.secureserver.net";
  const smtpPort = endpoints[0]?.port || 465;
  const prefer = envVal(env, "EMAIL_PROVIDER", "").toLowerCase();
  const smtpConfigured = Boolean(smtpPass);
  const resendConfigured = Boolean(resendKey);
  let provider = "";
  // Prefer Resend over raw SMTP when both are configured (HTTPS is more reliable from Workers).
  if (prefer === "smtp" && smtpConfigured) provider = "smtp";
  else if (prefer === "resend" && resendConfigured) provider = "resend";
  else if (resendConfigured) provider = "resend";
  else if (smtpConfigured) provider = "smtp";
  const from = provider === "resend"
    ? (envVal(env, "RESEND_FROM", "") || envVal(env, "MAIL_FROM", "Bizgarh Desk <desk@bizgarh.com>"))
    : envVal(env, "MAIL_FROM", "Bizgarh Desk <desk@bizgarh.com>");
  return {
    configured: smtpConfigured || resendConfigured,
    provider,
    smtpConfigured,
    resendConfigured,
    smtpHost,
    smtpPort,
    from: cleanHeader(from),
    to: resolveSupportToEmail(env)
  };
}

function formatAddressHeader(email, name) {
  const cleanEmail = cleanHeader(email);
  const cleanName = cleanHeader(name).replace(/["\\]/g, "");
  return cleanName ? `"${cleanName}" <${cleanEmail}>` : cleanEmail;
}

export function buildMimeMessage({ from, toHeader, replyTo, subject, html, text, attachments, headers }) {
  const fromDomain = domainOfEmail(from);
  const uniqueId = typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : `${Date.now()}.${crypto.randomBytes(8).toString("hex")}`;
  const msgId = `<${uniqueId}@${fromDomain}>`;
  const altBoundary = "bgalt" + crypto.randomBytes(8).toString("hex");
  const cleanReplyTo = cleanHeader(replyTo || "desk@bizgarh.com");
  const encodedSubject = encodeSubjectHeader(subject);
  const extraHeaderLines = sanitizeExtraHeaders(headers).map(([k, v]) => `${k}: ${v}`);
  const validAtts = Array.isArray(attachments)
    ? attachments.filter((a) => a && a.filename && a.contentBase64)
    : [];

  const altPart = [
    `--${altBoundary}`,
    "Content-Type: text/plain; charset=UTF-8",
    "Content-Transfer-Encoding: quoted-printable",
    "",
    encodeQuotedPrintable(text || ""),
    `--${altBoundary}`,
    "Content-Type: text/html; charset=UTF-8",
    "Content-Transfer-Encoding: quoted-printable",
    "",
    encodeQuotedPrintable(html || ""),
    `--${altBoundary}--`
  ];

  if (!validAtts.length) {
    const raw = [
      `From: ${cleanHeader(from)}`,
      `To: ${cleanHeader(toHeader)}`,
      `Reply-To: ${cleanReplyTo}`,
      `Subject: ${encodedSubject}`,
      `Date: ${new Date().toUTCString()}`,
      `Message-ID: ${msgId}`,
      "MIME-Version: 1.0",
      ...extraHeaderLines,
      `Content-Type: multipart/alternative; boundary="${altBoundary}"`,
      "",
      ...altPart,
      ""
    ].join("\r\n");
    return { raw, messageId: msgId };
  }

  const mixBoundary = "bgmix" + crypto.randomBytes(8).toString("hex");
  const lines = [
    `From: ${cleanHeader(from)}`,
    `To: ${cleanHeader(toHeader)}`,
    `Reply-To: ${cleanReplyTo}`,
    `Subject: ${encodedSubject}`,
    `Date: ${new Date().toUTCString()}`,
    `Message-ID: ${msgId}`,
    "MIME-Version: 1.0",
    ...extraHeaderLines,
    `Content-Type: multipart/mixed; boundary="${mixBoundary}"`,
    "",
    `--${mixBoundary}`,
    `Content-Type: multipart/alternative; boundary="${altBoundary}"`,
    "",
    ...altPart
  ];

  for (const att of validAtts) {
    const safeName = cleanHeader(att.filename).replace(/["\\;]/g, "_").slice(0, 120) || "attachment";
    const safeType = cleanHeader(att.contentType || "application/octet-stream").replace(/[\s;].*$/, "") || "application/octet-stream";
    lines.push(
      `--${mixBoundary}`,
      `Content-Type: ${safeType}; name="${safeName}"`,
      `Content-Disposition: attachment; filename="${safeName}"`,
      "Content-Transfer-Encoding: base64",
      "",
      wrap76(String(att.contentBase64).replace(/\s+/g, ""))
    );
  }
  lines.push(`--${mixBoundary}--`, "");
  return { raw: lines.join("\r\n"), messageId: msgId };
}

async function smtpAuth(smtp, user, pass) {
  const login = await smtp.talk("AUTH LOGIN");
  if (login.code === 334) {
    const u = await smtp.talk(Buffer.from(user, "utf8").toString("base64"));
    if (u.code !== 334) {
      const authErr = new Error("SMTP login failed");
      authErr.code = "smtp_auth_failed";
      throw authErr;
    }
    const p = await smtp.talk(Buffer.from(pass, "utf8").toString("base64"));
    if (p.code === 235) return;
    const authErr = new Error("SMTP login failed");
    authErr.code = "smtp_auth_failed";
    throw authErr;
  }

  // Some Titan / Postfix hosts prefer AUTH PLAIN.
  const plainToken = Buffer.from(`\0${user}\0${pass}`, "utf8").toString("base64");
  const plain = await smtp.talk("AUTH PLAIN " + plainToken);
  if (plain.code === 235) return;
  const authErr = new Error("SMTP login failed");
  authErr.code = "smtp_auth_failed";
  throw authErr;
}

async function sendSmtpOnce({ host, port, user, pass, fromEmail, cleanTo, toHeader, from, replyTo, subject, html, text, attachments, headers }) {
  const { raw, messageId } = buildMimeMessage({
    from,
    toHeader,
    replyTo: replyTo || fromEmail || "desk@bizgarh.com",
    subject,
    html,
    text,
    attachments,
    headers
  });

  const smtp = await smtpSession(host, port);
  try {
    const ehlo = await smtp.talk("EHLO bizgarh.com");
    if (ehlo.code !== 250) throw new Error(ehlo.text || "EHLO failed");
    await smtpAuth(smtp, user, pass);
    const mail = await smtp.talk(`MAIL FROM:<${fromEmail}>`);
    if (mail.code !== 250) throw new Error(mail.text || "MAIL FROM failed");
    const rcpt = await smtp.talk(`RCPT TO:<${cleanTo}>`);
    if (rcpt.code !== 250) throw new Error(rcpt.text || "RCPT TO failed");
    const data = await smtp.talk("DATA");
    if (data.code !== 354) throw new Error(data.text || "DATA failed");
    // RFC 5321: end DATA with <CRLF>.<CRLF>
    const payload = raw.replace(/^\./gm, "..") + "\r\n.\r\n";
    await smtp.writeRaw(payload);
    const done = await smtp.readResp();
    if (done.code !== 250) {
      const sizeErr = /size|exceed|too large|552|5\.3\.4/i.test(String(done.text || ""));
      const err = new Error(done.text || "SMTP DATA rejected");
      err.code = sizeErr ? "smtp_message_too_large" : "smtp_error";
      throw err;
    }
    await smtp.talk("QUIT").catch(() => {});
    return { provider: "smtp", to: cleanTo, messageId, smtpHost: host, smtpPort: port };
  } finally {
    await smtp.close();
  }
}

export async function sendSmtp({ to, name, fromName, replyTo, subject, html, text, attachments, headers, env }) {
  const user = envVal(env, "SMTP_USER", "desk@bizgarh.com");
  const pass = envVal(env, "SMTP_PASS", "");
  const configuredFrom = envVal(env, "MAIL_FROM", `Bizgarh Desk <${user}>`);
  const from = resolveFromHeader(configuredFrom, user, fromName);
  if (!pass) {
    const err = new Error("SMTP_PASS is not set");
    err.code = "smtp_not_configured";
    throw err;
  }

  const cleanTo = cleanHeader(to);
  if (!isSimpleEmail(cleanTo)) {
    const err = new Error("Invalid recipient email");
    err.code = "bad_recipient";
    throw err;
  }

  const fromEmail = extractEmailAddress(from, user);
  const toHeader = formatAddressHeader(cleanTo, name);
  const endpoints = resolveSmtpEndpoints(env);
  let lastErr = null;
  let sawAuthFailure = false;

  for (const endpoint of endpoints) {
    try {
      return await sendSmtpOnce({
        host: endpoint.host,
        port: endpoint.port,
        user,
        pass,
        fromEmail,
        cleanTo,
        toHeader,
        from,
        replyTo,
        subject,
        html,
        text,
        attachments,
        headers
      });
    } catch (err) {
      lastErr = err;
      if (!lastErr.code) lastErr.code = "smtp_error";
      if (lastErr.code === "smtp_auth_failed") sawAuthFailure = true;
      if (lastErr.code === "bad_recipient") throw lastErr;
    }
  }

  if (sawAuthFailure) {
    const authErr = new Error("SMTP login failed");
    authErr.code = "smtp_auth_failed";
    throw authErr;
  }
  throw lastErr || new Error("SMTP send failed");
}

export async function sendResend({ to, fromName, replyTo, subject, html, text, attachments, headers, env, fetchImpl }) {
  const apiKey = envVal(env, "RESEND_API_KEY", "");
  if (!apiKey) {
    const err = new Error("RESEND_API_KEY is not set");
    err.code = "resend_not_configured";
    throw err;
  }
  const cleanTo = cleanHeader(to);
  if (!isSimpleEmail(cleanTo)) {
    const err = new Error("Invalid recipient email");
    err.code = "bad_recipient";
    throw err;
  }
  const configuredFrom = envVal(env, "RESEND_FROM", "") || envVal(env, "MAIL_FROM", "Bizgarh Desk <desk@bizgarh.com>");
  const from = resolveFromHeader(configuredFrom, "desk@bizgarh.com", fromName);
  const payload = {
    from,
    to: [cleanTo],
    subject: cleanHeader(subject),
    html: String(html || ""),
    text: String(text || "")
  };
  const resolvedReplyTo = cleanHeader(replyTo || "desk@bizgarh.com");
  if (resolvedReplyTo) {
    payload.reply_to = resolvedReplyTo;
  }
  const extraHeaders = sanitizeExtraHeaders(headers);
  if (extraHeaders.length) {
    payload.headers = Object.fromEntries(extraHeaders);
  }
  if (Array.isArray(attachments) && attachments.length) {
    payload.attachments = attachments
      .filter((a) => a && a.filename && a.contentBase64)
      .map((a) => ({
        filename: cleanHeader(a.filename).slice(0, 120) || "attachment",
        content: String(a.contentBase64).replace(/\s+/g, "")
      }));
  }

  const doFetch = fetchImpl || globalThis.fetch;
  const res = await doFetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify(payload)
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = data?.message || data?.error || `Resend HTTP ${res.status}`;
    const err = new Error(`Resend failed (${res.status}): ${msg}`);
    err.code = "resend_error";
    throw err;
  }
  return { provider: "resend", to: cleanTo, messageId: String(data?.id || "") };
}

export async function sendTransactionalEmail(opts, env) {
  const targetEnv = env || opts?.env || null;
  const smtpConfigured = Boolean(envVal(targetEnv, "SMTP_PASS", ""));
  const resendConfigured = Boolean(envVal(targetEnv, "RESEND_API_KEY", ""));
  const prefer = envVal(targetEnv, "EMAIL_PROVIDER", "").toLowerCase();

  if (!smtpConfigured && !resendConfigured) {
    const err = new Error("Email delivery not configured: set SMTP_PASS (GoDaddy/M365) or RESEND_API_KEY in Cloudflare Pages environment variables.");
    err.code = "email_not_configured";
    throw err;
  }

  const order = [];
  if (prefer === "smtp" && smtpConfigured) {
    order.push("smtp");
    if (resendConfigured) order.push("resend");
  } else if (prefer === "resend" && resendConfigured) {
    order.push("resend");
    if (smtpConfigured) order.push("smtp");
  } else {
    // Default: Resend (HTTPS) before SMTP sockets when both exist.
    if (resendConfigured) order.push("resend");
    if (smtpConfigured) order.push("smtp");
  }

  let lastErr = null;
  for (const prov of order) {
    try {
      if (prov === "smtp") {
        return await sendSmtp({ ...opts, env: targetEnv });
      }
      return await sendResend({ ...opts, env: targetEnv });
    } catch (err) {
      lastErr = err;
      if (!lastErr.code) lastErr.code = prov === "smtp" ? "smtp_error" : "resend_error";
    }
  }
  throw lastErr || new Error("Email send failed");
}
