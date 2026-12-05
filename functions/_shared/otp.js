/**
 * Server-side email OTP issuance, salted SHA-256 storage, rate limiting,
 * deliverability-hardened email composition, and constant-time verification.
 *
 * Stored in Cloudflare KV (SALES binding):
 *   - auth_otp:<email>     — salted SHA-256 hash, purpose, expiry, attempt count (TTL 600s)
 *   - auth_otp_rl:<email>  — resend cooldown + hourly send cap (TTL 3600s)
 *
 * Plaintext OTP codes are NEVER stored in KV, logged, or returned in API responses.
 */

import crypto from "node:crypto";
import { salesKv } from "./catalog.js";
import { mailConfigStatus, sendTransactionalEmail } from "./mail.js";
import { isTrustedOriginValue, isTrustedRequest } from "./support.js";
import { issuePasswordResetToken } from "./auth-users.js";

export const OTP_KV_PREFIX = "auth_otp:";
export const OTP_RL_KV_PREFIX = "auth_otp_rl:";

export const OTP_TTL_SECONDS = 600; // 10 minutes
export const OTP_MAX_ATTEMPTS = 5;
export const OTP_RESEND_COOLDOWN_SECONDS = 45;
export const OTP_HOURLY_CAP = 5;
export const OTP_HOURLY_WINDOW_SECONDS = 3600;

export const OTP_PURPOSES = new Set(["signup", "login", "reset", "google"]);

export function normalizeOtpEmail(raw) {
  return String(raw || "").trim().toLowerCase();
}

export function isValidOtpEmail(raw) {
  const email = normalizeOtpEmail(raw);
  if (!email || email.length > 254) return false;
  if (/[\r\n\s<>]/.test(email)) return false;
  return /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]{2,}$/.test(email);
}

export function normalizeOtpPurpose(raw) {
  const p = String(raw || "signup").trim().toLowerCase();
  return OTP_PURPOSES.has(p) ? p : null;
}

function webCrypto() {
  if (globalThis.crypto && typeof globalThis.crypto.getRandomValues === "function") {
    return globalThis.crypto;
  }
  return crypto.webcrypto;
}

/**
 * Cryptographically uniform 6-digit numeric OTP in [100000, 999999]
 * using rejection sampling on crypto.getRandomValues (zero modulo bias).
 */
export function generateOtpCode() {
  const RANGE = 900000;
  const LIMIT = Math.floor(0x100000000 / RANGE) * RANGE;
  const buf = new Uint32Array(1);
  const wc = webCrypto();
  while (true) {
    wc.getRandomValues(buf);
    if (buf[0] < LIMIT) {
      return String(100000 + (buf[0] % RANGE));
    }
  }
}

export function generateOtpSalt() {
  const bytes = new Uint8Array(16);
  webCrypto().getRandomValues(bytes);
  return Buffer.from(bytes).toString("hex");
}

export function hashOtpCode({ code, salt, email, purpose }) {
  const payload = `bizgarh-otp-v1:${String(salt || "")}:${normalizeOtpEmail(email)}:${String(purpose || "signup")}:${String(code || "")}`;
  return crypto.createHash("sha256").update(payload, "utf8").digest("hex");
}

export function constantTimeHashEqual(expectedHex, actualHex) {
  const a = String(expectedHex || "").toLowerCase();
  const b = String(actualHex || "").toLowerCase();
  if (!a || !b || a.length !== b.length || a.length % 2 !== 0) return false;
  if (!/^[0-9a-f]+$/.test(a) || !/^[0-9a-f]+$/.test(b)) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(a, "hex"), Buffer.from(b, "hex"));
  } catch {
    return false;
  }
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

function purposeCopy(purpose) {
  switch (purpose) {
    case "reset":
      return {
        subject: "Reset your Bizgarh password",
        heading: "Password reset code",
        actionLine: "Enter this 6-digit code on Bizgarh to reset your password."
      };
    case "login":
      return {
        subject: "Your Bizgarh sign-in code",
        heading: "Sign-in verification code",
        actionLine: "Enter this 6-digit code on Bizgarh to sign in to your account."
      };
    case "google":
      return {
        subject: "Your Bizgarh verification code",
        heading: "Email verification code",
        actionLine: "Enter this 6-digit code on Bizgarh to verify your email address."
      };
    case "signup":
    default:
      return {
        subject: "Your Bizgarh verification code",
        heading: "Email verification code",
        actionLine: "Enter this 6-digit code on Bizgarh to finish creating your account."
      };
  }
}

export function buildOtpEmailPayload({ email, code, purpose, name }) {
  const cleanEmail = normalizeOtpEmail(email);
  const cleanName = String(name || "").replace(/[\r\n<>"]/g, "").trim().slice(0, 80);
  const first = cleanName ? cleanName.split(/\s+/)[0] : "";
  const copy = purposeCopy(purpose);
  const expiryMinutes = Math.round(OTP_TTL_SECONDS / 60);
  const greetingText = first ? `Hello ${first},` : "Hello,";
  const greetingHtml = first ? `Hello ${esc(first)},` : "Hello,";

  const text = [
    greetingText,
    "",
    `${copy.actionLine}`,
    "",
    `Verification code: ${code}`,
    "",
    `This code expires in ${expiryMinutes} minutes and can only be used once.`,
    "For your security, do not share this code with anyone. Bizgarh staff will never ask for it.",
    "",
    "If you did not request this code, you can safely ignore this email.",
    "Need help? Reply to this email or write to desk@bizgarh.com.",
    "",
    "Bizgarh Media Ventures Pvt. Ltd",
    "https://www.bizgarh.com"
  ].join("\n");

  const html = `<!DOCTYPE html>
<html lang="en">
<body style="margin:0;padding:0;background:#f8fafc;color:#0f172a;">
  <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background:#f8fafc;padding:24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="max-width:520px;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;">
          <tr>
            <td style="padding:28px 28px 8px 28px;font-family:Arial,Helvetica,sans-serif;font-size:18px;font-weight:700;color:#1e1b4b;">
              Bizgarh
            </td>
          </tr>
          <tr>
            <td style="padding:8px 28px 0 28px;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.6;color:#334155;">
              ${greetingHtml}<br><br>
              ${esc(copy.actionLine)}
            </td>
          </tr>
          <tr>
            <td style="padding:20px 28px;">
              <div style="background:#f1f5f9;border:1px solid #cbd5e1;border-radius:10px;padding:16px 20px;text-align:center;font-family:'Courier New',Courier,monospace;font-size:30px;font-weight:700;letter-spacing:6px;color:#0f172a;">
                ${esc(code)}
              </div>
            </td>
          </tr>
          <tr>
            <td style="padding:0 28px 20px 28px;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.6;color:#475569;">
              This code expires in ${expiryMinutes} minutes and can only be used once. Do not share it with anyone.<br><br>
              If you did not request this code, you can safely ignore this email. For help, reply to this email or write to <a href="mailto:desk@bizgarh.com" style="color:#4f46e5;text-decoration:none;">desk@bizgarh.com</a>.
            </td>
          </tr>
          <tr>
            <td style="padding:16px 28px 24px 28px;border-top:1px solid #e2e8f0;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:1.6;color:#64748b;">
              Bizgarh Media Ventures Pvt. Ltd &middot; bizgarh.com
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  return {
    to: cleanEmail,
    name: cleanName || undefined,
    fromName: "Bizgarh",
    replyTo: "desk@bizgarh.com",
    subject: copy.subject,
    text,
    html,
    headers: {
      "Auto-Submitted": "auto-generated",
      "X-Auto-Response-Suppress": "OOF, AutoReply"
    }
  };
}

async function kvDeleteSafe(kv, key) {
  if (!kv) return;
  if (typeof kv.delete === "function") {
    await kv.delete(key);
    return;
  }
  await kv.put(key, "", { expirationTtl: 60 });
}

export async function sendOtpChallenge({ env, email, purpose, name, now, sendEmailImpl }) {
  const cleanEmail = normalizeOtpEmail(email);
  if (!isValidOtpEmail(cleanEmail)) {
    return { ok: false, status: 400, code: "bad_email", error: "Please enter a valid email address." };
  }
  const cleanPurpose = normalizeOtpPurpose(purpose);
  if (!cleanPurpose) {
    return { ok: false, status: 400, code: "bad_purpose", error: "Invalid verification request." };
  }

  const kv = salesKv(env);
  if (!kv) {
    return {
      ok: false,
      status: 503,
      code: "kv_missing",
      error: "Verification service is temporarily unavailable. Please try again later."
    };
  }

  if (!sendEmailImpl) {
    const status = mailConfigStatus(env);
    if (!status.configured) {
      return {
        ok: false,
        status: 503,
        code: "email_not_configured",
        error: "Email delivery is currently unavailable. Please try again later or continue with Google."
      };
    }
  }

  const ts = typeof now === "number" ? now : Date.now();
  const rlKey = OTP_RL_KV_PREFIX + cleanEmail;
  let rl = null;
  try {
    const rawRl = await kv.get(rlKey);
    if (rawRl) rl = JSON.parse(rawRl);
  } catch {
    rl = null;
  }

  if (rl && typeof rl === "object") {
    const lastSentAt = Number(rl.lastSentAt) || 0;
    const elapsedCooldownMs = ts - lastSentAt;
    if (lastSentAt > 0 && elapsedCooldownMs >= 0 && elapsedCooldownMs < OTP_RESEND_COOLDOWN_SECONDS * 1000) {
      const retryAfterSeconds = Math.max(1, Math.ceil((OTP_RESEND_COOLDOWN_SECONDS * 1000 - elapsedCooldownMs) / 1000));
      return {
        ok: false,
        status: 429,
        code: "cooldown",
        retryAfterSeconds,
        error: `Please wait ${retryAfterSeconds}s before requesting another code.`
      };
    }

    const windowStart = Number(rl.windowStart) || 0;
    const inWindow = windowStart > 0 && (ts - windowStart) < OTP_HOURLY_WINDOW_SECONDS * 1000;
    const count = inWindow ? (Number(rl.count) || 0) : 0;
    if (inWindow && count >= OTP_HOURLY_CAP) {
      const retryAfterSeconds = Math.max(1, Math.ceil((OTP_HOURLY_WINDOW_SECONDS * 1000 - (ts - windowStart)) / 1000));
      return {
        ok: false,
        status: 429,
        code: "rate_limited",
        retryAfterSeconds,
        error: "Too many verification codes requested for this email. Please try again later."
      };
    }
  }

  const code = generateOtpCode();
  const salt = generateOtpSalt();
  const hash = hashOtpCode({ code, salt, email: cleanEmail, purpose: cleanPurpose });
  const payload = buildOtpEmailPayload({ email: cleanEmail, code, purpose: cleanPurpose, name });

  const sender = sendEmailImpl || sendTransactionalEmail;
  try {
    await sender({ ...payload, env }, env);
  } catch (err) {
    const errCode = String(err?.code || "email_delivery_failed");
    const isUnconfigured = errCode === "email_not_configured"
      || errCode === "smtp_not_configured"
      || errCode === "resend_not_configured";
    const isAuthFailure = errCode === "smtp_auth_failed";
    // Use 503 (not 502): Cloudflare's edge replaces bare 502 Function responses with an HTML
    // "Bad gateway" page, which hides our JSON error from the client.
    return {
      ok: false,
      status: 503,
      code: isUnconfigured ? "email_not_configured" : (isAuthFailure ? "email_auth_failed" : "email_delivery_failed"),
      error: isUnconfigured
        ? "Email delivery is currently unavailable. Please try again later or continue with Google."
        : isAuthFailure
          ? "Email delivery is temporarily unavailable right now. Please try again shortly or continue with Google."
          : "Could not send verification email right now. Please try again shortly or continue with Google."
    };
  }

  const otpRecord = {
    v: 1,
    email: cleanEmail,
    purpose: cleanPurpose,
    salt,
    hash,
    createdAt: ts,
    expiresAt: ts + OTP_TTL_SECONDS * 1000,
    attempts: 0,
    maxAttempts: OTP_MAX_ATTEMPTS
  };
  await kv.put(OTP_KV_PREFIX + cleanEmail, JSON.stringify(otpRecord), {
    expirationTtl: OTP_TTL_SECONDS
  });

  const prevWindowStart = Number(rl?.windowStart) || 0;
  const keepWindow = prevWindowStart > 0 && (ts - prevWindowStart) < OTP_HOURLY_WINDOW_SECONDS * 1000;
  const nextWindowStart = keepWindow ? prevWindowStart : ts;
  const nextCount = keepWindow ? (Number(rl?.count) || 0) + 1 : 1;
  const rlRemainingTtl = Math.max(60, Math.ceil((OTP_HOURLY_WINDOW_SECONDS * 1000 - (ts - nextWindowStart)) / 1000));
  await kv.put(rlKey, JSON.stringify({
    v: 1,
    lastSentAt: ts,
    windowStart: nextWindowStart,
    count: nextCount
  }), {
    expirationTtl: rlRemainingTtl
  });

  return {
    ok: true,
    status: 200,
    email: cleanEmail,
    purpose: cleanPurpose,
    expiresInSeconds: OTP_TTL_SECONDS,
    cooldownSeconds: OTP_RESEND_COOLDOWN_SECONDS
  };
}

export async function verifyOtpChallenge({ env, email, code, purpose, now }) {
  const cleanEmail = normalizeOtpEmail(email);
  if (!isValidOtpEmail(cleanEmail)) {
    return { ok: false, status: 400, code: "bad_email", error: "Please enter a valid email address." };
  }
  const cleanCode = String(code || "").trim();
  if (!/^\d{6}$/.test(cleanCode)) {
    return { ok: false, status: 400, code: "bad_otp", error: "Enter the 6-digit verification code." };
  }
  const cleanPurpose = purpose != null && String(purpose).trim() !== ""
    ? normalizeOtpPurpose(purpose)
    : null;
  if (purpose != null && String(purpose).trim() !== "" && !cleanPurpose) {
    return { ok: false, status: 400, code: "bad_purpose", error: "Invalid verification request." };
  }

  const kv = salesKv(env);
  if (!kv) {
    return {
      ok: false,
      status: 503,
      code: "kv_missing",
      error: "Verification service is temporarily unavailable. Please try again later."
    };
  }

  const key = OTP_KV_PREFIX + cleanEmail;
  const raw = await kv.get(key);
  if (!raw) {
    return {
      ok: false,
      status: 400,
      code: "otp_missing",
      error: "Verification code expired or not found. Please request a new code."
    };
  }

  let record = null;
  try {
    record = JSON.parse(raw);
  } catch {
    record = null;
  }
  if (!record || typeof record !== "object" || !record.hash || !record.salt) {
    await kvDeleteSafe(kv, key);
    return {
      ok: false,
      status: 400,
      code: "otp_missing",
      error: "Verification code expired or not found. Please request a new code."
    };
  }

  const ts = typeof now === "number" ? now : Date.now();
  if (ts > Number(record.expiresAt || 0)) {
    await kvDeleteSafe(kv, key);
    return {
      ok: false,
      status: 400,
      code: "otp_expired",
      error: "Verification code has expired. Please request a new code."
    };
  }

  if (cleanPurpose && record.purpose && cleanPurpose !== record.purpose) {
    return {
      ok: false,
      status: 400,
      code: "otp_purpose_mismatch",
      error: "This code is not valid for this action. Please request a new code."
    };
  }

  const maxAttempts = Math.max(1, Number(record.maxAttempts) || OTP_MAX_ATTEMPTS);
  const attempts = Math.max(0, Number(record.attempts) || 0);
  if (attempts >= maxAttempts) {
    await kvDeleteSafe(kv, key);
    return {
      ok: false,
      status: 429,
      code: "too_many_attempts",
      remainingAttempts: 0,
      error: "Too many incorrect attempts. Please request a new code."
    };
  }

  const candidateHash = hashOtpCode({
    code: cleanCode,
    salt: record.salt,
    email: cleanEmail,
    purpose: record.purpose || cleanPurpose || "signup"
  });

  if (!constantTimeHashEqual(record.hash, candidateHash)) {
    const nextAttempts = attempts + 1;
    const remainingAttempts = Math.max(0, maxAttempts - nextAttempts);
    if (remainingAttempts <= 0) {
      await kvDeleteSafe(kv, key);
      return {
        ok: false,
        status: 429,
        code: "too_many_attempts",
        remainingAttempts: 0,
        error: "Too many incorrect attempts. Please request a new code."
      };
    }
    const remainingTtl = Math.max(60, Math.ceil((Number(record.expiresAt) - ts) / 1000));
    await kv.put(key, JSON.stringify({ ...record, attempts: nextAttempts }), {
      expirationTtl: remainingTtl
    });
    return {
      ok: false,
      status: 400,
      code: "otp_invalid",
      remainingAttempts,
      error: `Incorrect verification code. ${remainingAttempts} ${remainingAttempts === 1 ? "attempt" : "attempts"} left.`
    };
  }

  await kvDeleteSafe(kv, key);
  const verifiedPurpose = record.purpose || cleanPurpose || "signup";
  let resetToken = "";
  if (verifiedPurpose === "reset") {
    resetToken = await issuePasswordResetToken({ env, email: cleanEmail, now: ts });
  }
  return {
    ok: true,
    status: 200,
    verified: true,
    email: cleanEmail,
    purpose: verifiedPurpose,
    ...(resetToken ? { resetToken } : {})
  };
}

export function otpCors(origin) {
  const o = String(origin || "");
  return {
    "Access-Control-Allow-Origin": isTrustedOriginValue(o) ? o : "https://www.bizgarh.com",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Cache-Control": "no-store"
  };
}

export function otpJson(request, body, status, extraHeaders) {
  const origin = String(request.headers.get("Origin") || "");
  return new Response(JSON.stringify(body), {
    status: status || 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      ...otpCors(origin),
      ...(extraHeaders || {})
    }
  });
}

export { isTrustedRequest };
