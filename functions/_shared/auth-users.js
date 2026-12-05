/**
 * Cross-device email + password authentication store in Cloudflare KV (SALES binding).
 *
 * Stored keys (100% isolated from commerce:v1, sale:*, digest:*, learner_counts, Control & CRM):
 *   - auth_user:<email>         — PBKDF2-SHA256 salted password hash + basic auth profile (permanent)
 *   - auth_login_rl:<email>     — failed password login brute-force window (TTL 900s)
 *   - auth_reset_token:<email>  — one-time SHA-256 hashed password reset token issued after reset OTP (TTL 600s)
 *
 * Plaintext passwords, password salts, and password hashes are NEVER returned in API responses.
 */

import crypto from "node:crypto";
import { salesKv } from "./catalog.js";

export const AUTH_USER_KV_PREFIX = "auth_user:";
export const AUTH_LOGIN_RL_KV_PREFIX = "auth_login_rl:";
export const AUTH_RESET_TOKEN_KV_PREFIX = "auth_reset_token:";

export const PBKDF2_ITERATIONS = 100000;
export const PBKDF2_KEY_BYTES = 32;
export const PASSWORD_SALT_BYTES = 16;
export const PASSWORD_MIN_LENGTH = 4;
export const PASSWORD_MAX_LENGTH = 128;

export const LOGIN_MAX_FAILURES = 8;
export const LOGIN_RL_WINDOW_SECONDS = 900; // 15 minutes
export const RESET_TOKEN_TTL_SECONDS = 600; // 10 minutes

function getWebCrypto() {
  if (globalThis.crypto && globalThis.crypto.subtle && typeof globalThis.crypto.getRandomValues === "function") {
    return globalThis.crypto;
  }
  return crypto.webcrypto;
}

function bytesToHex(bytes) {
  return Buffer.from(bytes).toString("hex");
}

function hexToBytes(hex) {
  const clean = String(hex || "").trim().toLowerCase();
  if (!clean || clean.length % 2 !== 0 || !/^[0-9a-f]+$/.test(clean)) return null;
  return Uint8Array.from(Buffer.from(clean, "hex"));
}

async function kvDeleteSafe(kv, key) {
  if (!kv) return;
  if (typeof kv.delete === "function") {
    await kv.delete(key);
    return;
  }
  await kv.put(key, "", { expirationTtl: 60 });
}

function constantTimeHexEqual(expectedHex, actualHex) {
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

export function normalizeAuthEmail(raw) {
  return String(raw || "").trim().toLowerCase();
}

export function isValidAuthEmailServer(raw) {
  const email = normalizeAuthEmail(raw);
  if (!email || email.length > 254) return false;
  if (/[\r\n\s<>]/.test(email)) return false;
  return /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]{2,}$/.test(email);
}

export function validatePasswordInput(raw) {
  const pass = typeof raw === "string" ? raw : "";
  if (pass.length < PASSWORD_MIN_LENGTH) {
    return { ok: false, error: `Password must be at least ${PASSWORD_MIN_LENGTH} characters.` };
  }
  if (pass.length > PASSWORD_MAX_LENGTH) {
    return { ok: false, error: `Password must be ${PASSWORD_MAX_LENGTH} characters or fewer.` };
  }
  return { ok: true, password: pass };
}

export function generatePasswordSalt() {
  const bytes = new Uint8Array(PASSWORD_SALT_BYTES);
  getWebCrypto().getRandomValues(bytes);
  return bytesToHex(bytes);
}

/**
 * Derives a 256-bit PBKDF2-SHA256 hex digest using Web Crypto (Cloudflare Workers + Node 18+).
 */
export async function hashPassword(password, saltHex, iterations = PBKDF2_ITERATIONS) {
  const wc = getWebCrypto();
  const saltBytes = hexToBytes(saltHex);
  if (!saltBytes) throw new Error("Invalid password salt");
  const enc = new TextEncoder();
  const baseKey = await wc.subtle.importKey(
    "raw",
    enc.encode(String(password || "")),
    { name: "PBKDF2" },
    false,
    ["deriveBits"]
  );
  const derived = await wc.subtle.deriveBits(
    {
      name: "PBKDF2",
      hash: "SHA-256",
      salt: saltBytes,
      iterations: Math.max(10000, Math.min(PBKDF2_ITERATIONS, Number(iterations) || PBKDF2_ITERATIONS))
    },
    baseKey,
    PBKDF2_KEY_BYTES * 8
  );
  return bytesToHex(new Uint8Array(derived));
}

export async function verifyPassword(password, record) {
  if (!record || !record.passwordSalt || !record.passwordHash) return false;
  if (typeof password !== "string" || !password) return false;
  try {
    const candidate = await hashPassword(
      password,
      record.passwordSalt,
      Number(record.iterations) || PBKDF2_ITERATIONS
    );
    return constantTimeHexEqual(record.passwordHash, candidate);
  } catch {
    return false;
  }
}

export function publicAuthUser(record) {
  if (!record || typeof record !== "object") return null;
  return {
    name: String(record.name || "").trim() || fallbackNameFromEmail(record.email),
    email: normalizeAuthEmail(record.email),
    phone: String(record.phone || "").trim(),
    providers: Array.isArray(record.providers) && record.providers.length ? record.providers.slice() : ["email"],
    emailVerified: Boolean(record.emailVerified),
    status: String(record.status || "active"),
    createdAt: record.createdAt || "",
    updatedAt: record.updatedAt || ""
  };
}

function fallbackNameFromEmail(email) {
  const local = normalizeAuthEmail(email).split("@")[0] || "";
  return local.replace(/[._-]+/g, " ").trim() || "Learner";
}

function cleanName(raw, email) {
  const s = String(raw || "").replace(/[\r\n<>"]/g, "").trim().slice(0, 100);
  return s || fallbackNameFromEmail(email);
}

function cleanPhone(raw) {
  const s = String(raw || "").replace(/[\r\n<>"]/g, "").trim().slice(0, 32);
  if (!s) return "";
  // Prefer E.164 India when the value normalizes cleanly.
  try {
    const digits = s.replace(/\D/g, "");
    let national = digits;
    if (national.length === 12 && national.startsWith("91")) national = national.slice(2);
    else if (national.length === 11 && national.startsWith("0")) national = national.slice(1);
    if (/^[6-9]\d{9}$/.test(national)) return "+91" + national;
  } catch { /* keep raw cleaned string */ }
  return s;
}

/** Never replace a good phone with a worse incoming value. */
function preferAuthPhone(existing, incoming) {
  const a = cleanPhone(existing);
  const b = cleanPhone(incoming);
  if (!b) return a;
  if (!a) return b;
  const score = (p) => {
    if (/^\+91[6-9]\d{9}$/.test(p)) return 3;
    const d = String(p || "").replace(/\D/g, "");
    if (d.length >= 10) return 2;
    if (d.length > 0) return 1;
    return 0;
  };
  if (score(b) > score(a)) return b;
  if (score(b) === score(a) && /^\+91[6-9]\d{9}$/.test(b)) return b;
  return a;
}

export async function readAuthUser(env, email) {
  const kv = salesKv(env);
  if (!kv) return { ok: false, missing: "kv", record: null };
  const cleanEmail = normalizeAuthEmail(email);
  if (!isValidAuthEmailServer(cleanEmail)) return { ok: true, record: null };
  const raw = await kv.get(AUTH_USER_KV_PREFIX + cleanEmail);
  if (!raw) return { ok: true, record: null };
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object" && parsed.email) {
      return { ok: true, record: parsed };
    }
  } catch { /* ignore */ }
  return { ok: true, record: null };
}

async function writeAuthUser(env, record) {
  const kv = salesKv(env);
  if (!kv) return false;
  const cleanEmail = normalizeAuthEmail(record.email);
  await kv.put(AUTH_USER_KV_PREFIX + cleanEmail, JSON.stringify(record));
  return true;
}

async function readLoginRateLimit(kv, email, ts) {
  const key = AUTH_LOGIN_RL_KV_PREFIX + email;
  let rl = null;
  try {
    const raw = await kv.get(key);
    if (raw) rl = JSON.parse(raw);
  } catch {
    rl = null;
  }
  if (!rl || typeof rl !== "object") {
    return { blocked: false, count: 0, windowStart: ts, retryAfterSeconds: 0 };
  }
  const windowStart = Number(rl.windowStart) || 0;
  const inWindow = windowStart > 0 && (ts - windowStart) < LOGIN_RL_WINDOW_SECONDS * 1000;
  const count = inWindow ? Math.max(0, Number(rl.count) || 0) : 0;
  if (inWindow && count >= LOGIN_MAX_FAILURES) {
    const retryAfterSeconds = Math.max(1, Math.ceil((LOGIN_RL_WINDOW_SECONDS * 1000 - (ts - windowStart)) / 1000));
    return { blocked: true, count, windowStart, retryAfterSeconds };
  }
  return { blocked: false, count, windowStart: inWindow ? windowStart : ts, retryAfterSeconds: 0 };
}

async function recordLoginFailure(kv, email, ts, prevRl) {
  const key = AUTH_LOGIN_RL_KV_PREFIX + email;
  const windowStart = prevRl && prevRl.count > 0 ? prevRl.windowStart : ts;
  const nextCount = (prevRl ? prevRl.count : 0) + 1;
  const ttl = Math.max(60, Math.ceil((LOGIN_RL_WINDOW_SECONDS * 1000 - (ts - windowStart)) / 1000));
  await kv.put(key, JSON.stringify({ v: 1, count: nextCount, windowStart, lastFailAt: ts }), {
    expirationTtl: ttl
  });
  return {
    count: nextCount,
    blocked: nextCount >= LOGIN_MAX_FAILURES,
    retryAfterSeconds: nextCount >= LOGIN_MAX_FAILURES ? ttl : 0
  };
}

async function clearLoginRateLimit(kv, email) {
  await kvDeleteSafe(kv, AUTH_LOGIN_RL_KV_PREFIX + email);
}

function hashResetToken(token, salt, email) {
  const payload = `bizgarh-reset-v1:${String(salt || "")}:${normalizeAuthEmail(email)}:${String(token || "")}`;
  return crypto.createHash("sha256").update(payload, "utf8").digest("hex");
}

/**
 * Issues a single-use password reset token after a server-side `purpose: "reset"` OTP succeeds.
 * Stores only the salted SHA-256 hash in SALES KV with a 10-minute TTL.
 */
export async function issuePasswordResetToken({ env, email, now }) {
  const kv = salesKv(env);
  const cleanEmail = normalizeAuthEmail(email);
  if (!kv || !isValidAuthEmailServer(cleanEmail)) return "";
  const tokenBytes = new Uint8Array(24);
  getWebCrypto().getRandomValues(tokenBytes);
  const token = bytesToHex(tokenBytes);
  const salt = generatePasswordSalt();
  const hash = hashResetToken(token, salt, cleanEmail);
  const ts = typeof now === "number" ? now : Date.now();
  await kv.put(AUTH_RESET_TOKEN_KV_PREFIX + cleanEmail, JSON.stringify({
    v: 1,
    email: cleanEmail,
    salt,
    hash,
    createdAt: ts,
    expiresAt: ts + RESET_TOKEN_TTL_SECONDS * 1000
  }), {
    expirationTtl: RESET_TOKEN_TTL_SECONDS
  });
  return token;
}

export async function registerAuthUser({ env, email, password, name, phone, emailVerified = true, now }) {
  const cleanEmail = normalizeAuthEmail(email);
  if (!isValidAuthEmailServer(cleanEmail)) {
    return { ok: false, status: 400, code: "bad_email", error: "Please enter a valid email address." };
  }
  const passCheck = validatePasswordInput(password);
  if (!passCheck.ok) {
    return { ok: false, status: 400, code: "bad_password", error: passCheck.error };
  }
  const existing = await readAuthUser(env, cleanEmail);
  if (!existing.ok) {
    return { ok: false, status: 503, code: "kv_missing", error: "Authentication service is temporarily unavailable." };
  }
  if (existing.record && existing.record.passwordHash) {
    return {
      ok: false,
      status: 409,
      code: "account_exists",
      error: "An account with this email already exists. Please log in instead."
    };
  }

  const ts = typeof now === "number" ? now : Date.now();
  const iso = new Date(ts).toISOString();
  const salt = generatePasswordSalt();
  const hash = await hashPassword(passCheck.password, salt, PBKDF2_ITERATIONS);
  const prev = existing.record || {};
  const providers = Array.from(new Set([...(Array.isArray(prev.providers) ? prev.providers : []), "email"]));

  const record = {
    v: 1,
    email: cleanEmail,
    name: cleanName(name || prev.name, cleanEmail),
    phone: cleanPhone(phone || prev.phone),
    passwordSalt: salt,
    passwordHash: hash,
    iterations: PBKDF2_ITERATIONS,
    providers,
    emailVerified: Boolean(emailVerified || prev.emailVerified),
    status: String(prev.status || "active"),
    createdAt: prev.createdAt || iso,
    updatedAt: iso
  };
  await writeAuthUser(env, record);
  return { ok: true, status: 201, user: publicAuthUser(record) };
}

/**
 * Safe first-time migration for legacy localStorage-only password accounts.
 * Refuses with 409 already_exists if any server record already exists for the email.
 */
export async function migrateLocalAuthUser({ env, email, password, name, phone, now }) {
  const cleanEmail = normalizeAuthEmail(email);
  if (!isValidAuthEmailServer(cleanEmail)) {
    return { ok: false, status: 400, code: "bad_email", error: "Please enter a valid email address." };
  }
  const passCheck = validatePasswordInput(password);
  if (!passCheck.ok) {
    return { ok: false, status: 400, code: "bad_password", error: passCheck.error };
  }
  const existing = await readAuthUser(env, cleanEmail);
  if (!existing.ok) {
    return { ok: false, status: 503, code: "kv_missing", error: "Authentication service is temporarily unavailable." };
  }
  if (existing.record) {
    return {
      ok: false,
      status: 409,
      code: "already_exists",
      error: "Account already exists on server."
    };
  }

  const ts = typeof now === "number" ? now : Date.now();
  const iso = new Date(ts).toISOString();
  const salt = generatePasswordSalt();
  const hash = await hashPassword(passCheck.password, salt, PBKDF2_ITERATIONS);
  const record = {
    v: 1,
    email: cleanEmail,
    name: cleanName(name, cleanEmail),
    phone: cleanPhone(phone),
    passwordSalt: salt,
    passwordHash: hash,
    iterations: PBKDF2_ITERATIONS,
    providers: ["email"],
    emailVerified: true,
    status: "active",
    migratedFromLocal: true,
    createdAt: iso,
    updatedAt: iso
  };
  await writeAuthUser(env, record);
  return { ok: true, status: 201, migrated: true, user: publicAuthUser(record) };
}

export async function loginAuthUser({ env, email, password, now }) {
  const cleanEmail = normalizeAuthEmail(email);
  if (!isValidAuthEmailServer(cleanEmail)) {
    return { ok: false, status: 400, code: "bad_email", error: "Please enter a valid email address." };
  }
  if (typeof password !== "string" || !password) {
    return { ok: false, status: 400, code: "bad_password", error: "Please enter your password." };
  }

  const kv = salesKv(env);
  if (!kv) {
    return { ok: false, status: 503, code: "kv_missing", error: "Authentication service is temporarily unavailable." };
  }

  const ts = typeof now === "number" ? now : Date.now();
  const rl = await readLoginRateLimit(kv, cleanEmail, ts);
  if (rl.blocked) {
    return {
      ok: false,
      status: 429,
      code: "rate_limited",
      retryAfterSeconds: rl.retryAfterSeconds,
      error: `Too many failed login attempts. Please try again in ${Math.max(1, Math.ceil(rl.retryAfterSeconds / 60))} minute(s).`
    };
  }

  const existing = await readAuthUser(env, cleanEmail);
  const record = existing.record;
  if (!record || !record.passwordHash) {
    return {
      ok: false,
      status: 404,
      code: "account_not_found",
      error: "No account found for this email. Please create an account."
    };
  }

  if (record.status === "pending") {
    return { ok: false, status: 403, code: "account_pending", error: "This account is waiting for admin approval." };
  }
  if (record.status === "blocked" || record.status === "suspended") {
    return { ok: false, status: 403, code: "account_blocked", error: "This account is blocked." };
  }

  const valid = await verifyPassword(password, record);
  if (!valid) {
    const nextRl = await recordLoginFailure(kv, cleanEmail, ts, rl);
    if (nextRl.blocked) {
      return {
        ok: false,
        status: 429,
        code: "rate_limited",
        retryAfterSeconds: nextRl.retryAfterSeconds,
        error: `Too many failed login attempts. Please try again in ${Math.max(1, Math.ceil(nextRl.retryAfterSeconds / 60))} minute(s).`
      };
    }
    return {
      ok: false,
      status: 401,
      code: "invalid_credentials",
      error: "Incorrect email or password."
    };
  }

  await clearLoginRateLimit(kv, cleanEmail);
  return { ok: true, status: 200, user: publicAuthUser(record) };
}

export async function resetAuthUserPassword({ env, email, resetToken, password, name, now }) {
  const cleanEmail = normalizeAuthEmail(email);
  if (!isValidAuthEmailServer(cleanEmail)) {
    return { ok: false, status: 400, code: "bad_email", error: "Please enter a valid email address." };
  }
  const passCheck = validatePasswordInput(password);
  if (!passCheck.ok) {
    return { ok: false, status: 400, code: "bad_password", error: passCheck.error };
  }
  const token = String(resetToken || "").trim();
  if (!token) {
    return {
      ok: false,
      status: 401,
      code: "invalid_reset_token",
      error: "Verify your email code first before setting a new password."
    };
  }

  const kv = salesKv(env);
  if (!kv) {
    return { ok: false, status: 503, code: "kv_missing", error: "Authentication service is temporarily unavailable." };
  }

  const tokenKey = AUTH_RESET_TOKEN_KV_PREFIX + cleanEmail;
  const rawToken = await kv.get(tokenKey);
  if (!rawToken) {
    return {
      ok: false,
      status: 401,
      code: "invalid_reset_token",
      error: "Password reset session expired. Please request a new verification code."
    };
  }

  let tokenRec = null;
  try {
    tokenRec = JSON.parse(rawToken);
  } catch {
    tokenRec = null;
  }
  const ts = typeof now === "number" ? now : Date.now();
  if (!tokenRec || !tokenRec.hash || !tokenRec.salt || ts > Number(tokenRec.expiresAt || 0)) {
    await kvDeleteSafe(kv, tokenKey);
    return {
      ok: false,
      status: 401,
      code: "invalid_reset_token",
      error: "Password reset session expired. Please request a new verification code."
    };
  }

  const candidateHash = hashResetToken(token, tokenRec.salt, cleanEmail);
  if (!constantTimeHexEqual(tokenRec.hash, candidateHash)) {
    return {
      ok: false,
      status: 401,
      code: "invalid_reset_token",
      error: "Invalid password reset session. Please request a new verification code."
    };
  }

  // Consume one-time token immediately.
  await kvDeleteSafe(kv, tokenKey);

  const existing = await readAuthUser(env, cleanEmail);
  const prev = existing.record || {};
  const iso = new Date(ts).toISOString();
  const salt = generatePasswordSalt();
  const hash = await hashPassword(passCheck.password, salt, PBKDF2_ITERATIONS);
  const providers = Array.from(new Set([...(Array.isArray(prev.providers) ? prev.providers : []), "email"]));

  const record = {
    v: 1,
    email: cleanEmail,
    name: cleanName(name || prev.name, cleanEmail),
    phone: cleanPhone(prev.phone),
    passwordSalt: salt,
    passwordHash: hash,
    iterations: PBKDF2_ITERATIONS,
    providers,
    emailVerified: true,
    status: String(prev.status || "active"),
    createdAt: prev.createdAt || iso,
    updatedAt: iso
  };
  await writeAuthUser(env, record);
  await clearLoginRateLimit(kv, cleanEmail);
  return { ok: true, status: 200, user: publicAuthUser(record) };
}

export async function changeAuthUserPassword({ env, email, currentPassword, newPassword, name, phone, now }) {
  const cleanEmail = normalizeAuthEmail(email);
  if (!isValidAuthEmailServer(cleanEmail)) {
    return { ok: false, status: 400, code: "bad_email", error: "Please enter a valid email address." };
  }
  const passCheck = validatePasswordInput(newPassword);
  if (!passCheck.ok) {
    return { ok: false, status: 400, code: "bad_password", error: passCheck.error };
  }

  const kv = salesKv(env);
  if (!kv) {
    return { ok: false, status: 503, code: "kv_missing", error: "Authentication service is temporarily unavailable." };
  }

  const ts = typeof now === "number" ? now : Date.now();
  const existing = await readAuthUser(env, cleanEmail);
  const prev = existing.record || null;

  if (prev && prev.passwordHash) {
    const rl = await readLoginRateLimit(kv, cleanEmail, ts);
    if (rl.blocked) {
      return {
        ok: false,
        status: 429,
        code: "rate_limited",
        retryAfterSeconds: rl.retryAfterSeconds,
        error: "Too many failed password attempts. Please try again later."
      };
    }
    if (typeof currentPassword !== "string" || !currentPassword) {
      return {
        ok: false,
        status: 400,
        code: "current_password_required",
        error: "Enter your current password to set a new one."
      };
    }
    const valid = await verifyPassword(currentPassword, prev);
    if (!valid) {
      await recordLoginFailure(kv, cleanEmail, ts, rl);
      return {
        ok: false,
        status: 401,
        code: "invalid_credentials",
        error: "Current password is incorrect."
      };
    }
    await clearLoginRateLimit(kv, cleanEmail);
  }

  const iso = new Date(ts).toISOString();
  const salt = generatePasswordSalt();
  const hash = await hashPassword(passCheck.password, salt, PBKDF2_ITERATIONS);
  const providers = Array.from(new Set([...(Array.isArray(prev?.providers) ? prev.providers : []), "email"]));

  const record = {
    v: 1,
    email: cleanEmail,
    name: cleanName(name || prev?.name, cleanEmail),
    phone: cleanPhone(phone || prev?.phone),
    passwordSalt: salt,
    passwordHash: hash,
    iterations: PBKDF2_ITERATIONS,
    providers,
    emailVerified: Boolean(prev?.emailVerified ?? true),
    status: String(prev?.status || "active"),
    createdAt: prev?.createdAt || iso,
    updatedAt: iso
  };
  await writeAuthUser(env, record);
  return { ok: true, status: 200, user: publicAuthUser(record) };
}

/**
 * Signed-in learner updates name / phone on auth_user:<email> without changing the password.
 * Creates a password-less auth_user row only when none exists yet (Google / OTP accounts).
 */
export async function updateAuthUserProfile({ env, email, name, phone, now }) {
  const cleanEmail = normalizeAuthEmail(email);
  if (!isValidAuthEmailServer(cleanEmail)) {
    return { ok: false, status: 400, code: "bad_email", error: "Please enter a valid email address." };
  }
  const kv = salesKv(env);
  if (!kv) {
    return { ok: false, status: 503, code: "kv_missing", error: "Authentication service is temporarily unavailable." };
  }
  const ts = typeof now === "number" ? now : Date.now();
  const iso = new Date(ts).toISOString();
  const existing = await readAuthUser(env, cleanEmail);
  const prev = existing.record || {};
  const nextPhone = phone != null
    ? preferAuthPhone(prev.phone, phone)
    : cleanPhone(prev.phone);
  const record = {
    v: 1,
    email: cleanEmail,
    name: cleanName(name != null ? name : prev.name, cleanEmail),
    phone: nextPhone,
    passwordSalt: prev.passwordSalt || "",
    passwordHash: prev.passwordHash || "",
    iterations: prev.iterations || PBKDF2_ITERATIONS,
    providers: Array.isArray(prev.providers) && prev.providers.length ? prev.providers.slice() : ["email"],
    emailVerified: Boolean(prev.emailVerified ?? true),
    status: String(prev.status || "active"),
    createdAt: prev.createdAt || iso,
    updatedAt: iso
  };
  await writeAuthUser(env, record);
  return { ok: true, status: 200, user: publicAuthUser(record) };
}

/** Staff directory: email → { name, phone } from auth_user:* (no password material). */
export async function listAuthUserDirectory(env, maxLearners = 2000) {
  const kv = salesKv(env);
  const out = {};
  if (!kv || typeof kv.list !== "function") return out;
  const names = [];
  let cursor;
  do {
    const page = await kv.list({ prefix: AUTH_USER_KV_PREFIX, cursor, limit: 1000 });
    for (const k of page.keys || []) names.push(k.name);
    cursor = page.list_complete === false ? page.cursor : undefined;
  } while (cursor && names.length < maxLearners);
  for (let i = 0; i < names.length; i += 25) {
    const chunk = names.slice(i, i + 25);
    const docs = await Promise.all(chunk.map(async (n) => {
      const email = n.slice(AUTH_USER_KV_PREFIX.length);
      const { record } = await readAuthUser(env, email);
      return record ? publicAuthUser(record) : null;
    }));
    docs.forEach((u) => {
      if (u && u.email) out[u.email] = { name: u.name, phone: u.phone || "" };
    });
  }
  return out;
}

