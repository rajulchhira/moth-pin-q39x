/**
 * POST /api/auth/change-password
 * Updates a signed-in user's server-side password in SALES KV (auth_user:<email>).
 * Requires currentPassword verification if a server password already exists;
 * allows initial password setup if no server password exists yet.
 */

import { injectEnv } from "../../_shared/adapt.js";
import { changeAuthUserPassword, readAuthUser } from "../../_shared/auth-users.js";
import { isTrustedRequest, otpCors, otpJson } from "../../_shared/otp.js";
import { requireProofForEmail } from "../../_shared/auth-guard.js";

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

  // With no server password yet, the shared helper sets one without a current password —
  // only allow that for emails with nothing to steal, or a signed-in owner of the email.
  const existing = await readAuthUser(context.env, body?.email).catch(() => null);
  if (!(existing && existing.record && existing.record.passwordHash)) {
    const refusal = await requireProofForEmail(context.env, request, body?.email);
    if (refusal) {
      return otpJson(request, { ok: false, code: refusal.code, error: refusal.error }, refusal.status);
    }
  }

  const result = await changeAuthUserPassword({
    env: context.env,
    email: body?.email,
    currentPassword: body?.currentPassword,
    newPassword: body?.newPassword || body?.password,
    name: body?.name,
    phone: body?.phone,
    now: context.now
  });

  const { status, ...payload } = result;
  const extraHeaders = payload.retryAfterSeconds
    ? { "Retry-After": String(payload.retryAfterSeconds) }
    : undefined;
  return otpJson(request, payload, status, extraHeaders);
}
