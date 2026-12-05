/**
 * POST /api/auth/profile  { name?, phone? }
 * Signed-in learner updates name / mobile on auth_user:<email> so Control can read it.
 */

import { injectEnv } from "../../_shared/adapt.js";
import { updateAuthUserProfile } from "../../_shared/auth-users.js";
import { isTrustedRequest, otpCors, otpJson } from "../../_shared/otp.js";
import { readLearnerSession } from "../../_shared/session.js";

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

  const learner = readLearnerSession(request);
  if (!learner?.email) {
    return otpJson(request, { ok: false, code: "signed_out", error: "Please log in." }, 401);
  }

  let body = null;
  try {
    body = await request.json();
  } catch {
    return otpJson(request, { ok: false, code: "bad_body", error: "Invalid request payload." }, 400);
  }

  // Only the signed-in email may update its own profile (ignore body.email spoofing).
  const result = await updateAuthUserProfile({
    env: context.env,
    email: learner.email,
    name: body?.name,
    phone: body?.phone,
    now: context.now
  });

  const { status, ...payload } = result;
  return otpJson(request, payload, status);
}
