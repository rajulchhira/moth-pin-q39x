/**
 * POST /api/auth/verify-otp
 * Verifies a 6-digit OTP against the salted SHA-256 hash stored in KV (SALES),
 * enforcing expiry, purpose matching, max attempts, and one-time consumption.
 */

import { injectEnv } from "../../_shared/adapt.js";
import {
  isTrustedRequest,
  otpCors,
  otpJson,
  verifyOtpChallenge
} from "../../_shared/otp.js";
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

  const result = await verifyOtpChallenge({
    env: context.env,
    email: body?.email,
    code: body?.code,
    purpose: body?.purpose,
    now: context.now
  });

  const { status, ...payload } = result;
  const res = otpJson(request, payload, status);
  // A correct inbox code proves the email: sign the learner in (not for password resets,
  // which sign in once the new password is saved).
  if (payload.ok && payload.verified && payload.purpose !== "reset") {
    return withLearnerCookie(res, payload.email);
  }
  return res;
}
