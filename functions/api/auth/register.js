/**
 * POST /api/auth/register
 * Creates a server-side email + password account in SALES KV (auth_user:<email>)
 * using PBKDF2-SHA256 (100,000 iterations, 16-byte random salt).
 * Returns 409 account_exists if the email already has a password account on the server.
 */

import { injectEnv } from "../../_shared/adapt.js";
import { registerAuthUser } from "../../_shared/auth-users.js";
import { isTrustedRequest, otpCors, otpJson } from "../../_shared/otp.js";
import { requireProofForEmail } from "../../_shared/auth-guard.js";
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

  const refusal = await requireProofForEmail(context.env, request, body?.email);
  if (refusal) {
    return otpJson(request, { ok: false, code: refusal.code, error: refusal.error }, refusal.status);
  }

  const result = await registerAuthUser({
    env: context.env,
    email: body?.email,
    password: body?.password,
    name: body?.name,
    phone: body?.phone,
    emailVerified: body?.emailVerified !== false,
    now: context.now
  });

  const { status, ...payload } = result;
  const res = otpJson(request, payload, status);
  return payload.ok ? withLearnerCookie(res, payload.user?.email || body?.email) : res;
}
