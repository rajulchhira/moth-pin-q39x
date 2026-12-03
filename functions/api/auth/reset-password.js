/**
 * POST /api/auth/reset-password
 * Updates (or creates) the PBKDF2-SHA256 password hash in SALES KV (auth_user:<email>)
 * ONLY after server-side Forgot Password OTP verification issued a single-use resetToken.
 */

import { injectEnv } from "../../_shared/adapt.js";
import { resetAuthUserPassword } from "../../_shared/auth-users.js";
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

  const result = await resetAuthUserPassword({
    env: context.env,
    email: body?.email,
    resetToken: body?.resetToken,
    password: body?.password,
    name: body?.name,
    now: context.now
  });

  const { status, ...payload } = result;
  const res = otpJson(request, payload, status);
  return payload.ok ? withLearnerCookie(res, payload.user?.email || body?.email) : res;
}
