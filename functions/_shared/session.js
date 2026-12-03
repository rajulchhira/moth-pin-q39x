/**
 * Server-issued sessions (HttpOnly cookies) — the only thing protected APIs trust.
 *
 *   bg_s      learner session  { k:"l", e:email }              30 days
 *   bg_staff  staff session    { k:"s", e:email, r:role }      12 hours
 *
 * Tokens are HMAC-SHA256 signed with a key derived from SESSION_SECRET (set in Cloudflare
 * Pages env). Cookies are HttpOnly + Secure + SameSite=Lax, so page scripts can't read them
 * and other sites can't make the browser send them on POSTs.
 */

import crypto from "node:crypto";

export const LEARNER_COOKIE = "bg_s";
export const STAFF_COOKIE = "bg_staff";
export const LEARNER_TTL_S = 30 * 24 * 3600;
export const STAFF_TTL_S = 12 * 3600;

function envGet(key) {
  const g = globalThis.process && globalThis.process.env ? globalThis.process.env : {};
  return String(g[key] == null ? "" : g[key]).trim();
}

function signingKey() {
  // SESSION_SECRET is set on production. Fall back to other server-only secrets so a
  // missing variable never silently produces a guessable key; refuse if none exist.
  const base = envGet("SESSION_SECRET")
    || [envGet("RAZORPAY_KEY_SECRET"), envGet("VDOCIPHER_API_SECRET"), envGet("SMTP_PASS")].filter(Boolean).join("|");
  if (!base || base === "change-me-to-a-long-random-string") return null;
  return crypto.createHmac("sha256", "bizgarh-session-v1").update(base).digest();
}

export function sessionsReady() {
  return !!signingKey();
}

function normEmail(raw) {
  return String(raw || "").trim().toLowerCase();
}

export function signSession(claims, ttlSeconds) {
  const key = signingKey();
  if (!key) return "";
  const now = Math.floor(Date.now() / 1000);
  const payload = Buffer.from(JSON.stringify({ ...claims, iat: now, exp: now + ttlSeconds })).toString("base64url");
  const sig = crypto.createHmac("sha256", key).update(payload).digest("base64url");
  return payload + "." + sig;
}

export function verifySession(token) {
  const key = signingKey();
  const raw = String(token || "");
  const dot = raw.lastIndexOf(".");
  if (!key || dot < 1) return null;
  const payload = raw.slice(0, dot);
  const sig = raw.slice(dot + 1);
  const calc = crypto.createHmac("sha256", key).update(payload).digest("base64url");
  const a = Buffer.from(calc);
  const b = Buffer.from(sig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  let data = null;
  try { data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")); } catch { return null; }
  if (!data || !data.e || Math.floor(Date.now() / 1000) > Number(data.exp || 0)) return null;
  return data;
}

/** Works with both the adapt.js event ({ headers }) and a raw Request. */
function cookieHeader(src) {
  if (!src) return "";
  if (src.headers && typeof src.headers.get === "function") return String(src.headers.get("Cookie") || "");
  const h = src.headers || {};
  return String(h.cookie || h.Cookie || "");
}

export function readCookieValue(src, name) {
  for (const part of cookieHeader(src).split(";")) {
    const kv = part.trim();
    const eq = kv.indexOf("=");
    if (eq > 0 && kv.slice(0, eq) === name) return kv.slice(eq + 1);
  }
  return "";
}

/** { email } for a valid learner session, else null. A staff session also counts as signed in. */
export function readLearnerSession(src) {
  const s = verifySession(readCookieValue(src, LEARNER_COOKIE));
  if (s && s.k === "l") return { email: normEmail(s.e) };
  const staff = readStaffSessionToken(src);
  return staff ? { email: staff.email } : null;
}

/** { email, role } from the staff cookie (signature only — callers re-check the roster). */
export function readStaffSessionToken(src) {
  const s = verifySession(readCookieValue(src, STAFF_COOKIE));
  if (!s || s.k !== "s") return null;
  return { email: normEmail(s.e), role: String(s.r || "subadmin").toLowerCase(), creator: !!s.c };
}

function cookieString(name, value, maxAge) {
  return `${name}=${value}; Path=/; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=Lax`;
}

export function learnerCookie(email) {
  const token = signSession({ k: "l", e: normEmail(email) }, LEARNER_TTL_S);
  return token ? cookieString(LEARNER_COOKIE, token, LEARNER_TTL_S) : "";
}

export function staffCookie(email, role, creator) {
  const token = signSession({ k: "s", e: normEmail(email), r: String(role || "subadmin"), c: creator ? 1 : 0 }, STAFF_TTL_S);
  return token ? cookieString(STAFF_COOKIE, token, STAFF_TTL_S) : "";
}

export function clearCookies() {
  return [cookieString(LEARNER_COOKIE, "", 0), cookieString(STAFF_COOKIE, "", 0)];
}

/** Response with a learner cookie appended (Headers supports multiple Set-Cookie). */
export function withLearnerCookie(response, email) {
  const c = learnerCookie(email);
  if (c) response.headers.append("Set-Cookie", c);
  return response;
}
