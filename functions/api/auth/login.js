/**
 * POST /api/auth/login
 * Verifies email + password against the PBKDF2-SHA256 hash stored in SALES KV (auth_user:<email>)
 * with brute-force rate limiting. Never exposes password hashes or salts.
 */

import { injectEnv } from "../../_shared/adapt.js";
import { loginAuthUser } from "../../_shared/auth-users.js";
import { isTrustedRequest, otpCors, otpJson } from "../../_shared/otp.js";
import { withLearnerCookie } from "../../_shared/session.js";

export async function onRequest(context) {
  injectEnv(context.env);
  const request = context.request;
  const origin = String(request.headers.get("Origin") || "");

  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: otpCors(origin) });
  }
  if (request.method !== "POST") {
    return otpJson(request, { ok: false, code: "method", error: "Method not allowed" }, 405);
  }
  if (!isTrustedRequest(request)) {
    return otpJson(request, { ok: false, code: "forbidden", error: "Forbidden" }, 403);
  }

  let body = null;
  try {
    body = await request.json();
  } catch {
    return otpJson(request, { ok: false, code: "bad_body", error: "Invalid request payload." }, 400);
  }

  const result = await loginAuthUser({
    env: context.env,
    email: body?.email,
    password: body?.password,
    now: context.now
  });

  const { status, ...payload } = result;
  const extraHeaders = payload.retryAfterSeconds
    ? { "Retry-After": String(payload.retryAfterSeconds) }
    : undefined;
  const res = otpJson(request, payload, status, extraHeaders);
  return payload.ok ? withLearnerCookie(res, payload.user?.email || body?.email) : res;
}
