/**
 * POST /api/auth/staff-login  { email, password }
 * Control / Creator CRM sign-in, checked on the server (roster hashes or OWNER_PASSWORD).
 * Sets the HttpOnly bg_staff cookie. Passwords are never sent back to the browser.
 */

import { injectEnv } from "../../_shared/adapt.js";
import { isTrustedRequest, otpCors, otpJson } from "../../_shared/otp.js";
import { loginStaff } from "../../_shared/staff-auth.js";
import { learnerCookie, sessionsReady, staffCookie } from "../../_shared/session.js";

export async function onRequest(context) {
  injectEnv(context.env);
  const request = context.request;
  const origin = String(request.headers.get("Origin") || "");
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: otpCors(origin) });
  if (request.method !== "POST") return otpJson(request, { ok: false, code: "method", error: "Method not allowed" }, 405);
  if (!isTrustedRequest(request)) return otpJson(request, { ok: false, code: "forbidden", error: "Forbidden" }, 403);
  if (!sessionsReady()) {
    return otpJson(request, { ok: false, code: "session_secret_missing", error: "Sign-in is not configured (SESSION_SECRET)." }, 503);
  }

  let body = null;
  try { body = await request.json(); } catch {
    return otpJson(request, { ok: false, code: "bad_body", error: "Invalid request payload." }, 400);
  }

  const result = await loginStaff(context.env, body && body.email, body && body.password);
  if (!result.ok) {
    return otpJson(request, { ok: false, code: result.code, error: result.error }, result.status);
  }
  const s = result.staff;
  const res = otpJson(request, { ok: true, staff: s }, 200);
  res.headers.append("Set-Cookie", staffCookie(s.email, s.role, s.creatorEnabled));
  const lc = learnerCookie(s.email);
  if (lc) res.headers.append("Set-Cookie", lc);
  return res;
}
