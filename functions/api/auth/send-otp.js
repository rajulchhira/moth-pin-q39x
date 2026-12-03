/**
 * POST /api/auth/send-otp
 * Generates a cryptographically secure 6-digit OTP, stores only its salted SHA-256 hash
 * in KV (SALES), and emails the code to the user's inbox via functions/_shared/mail.js.
 * Never returns the OTP in the response.
 */

import { injectEnv } from "../../_shared/adapt.js";
import {
  isTrustedRequest,
  otpCors,
  otpJson,
  sendOtpChallenge
} from "../../_shared/otp.js";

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

  const result = await sendOtpChallenge({
    env: context.env,
    email: body?.email,
    purpose: body?.purpose || "signup",
    name: body?.name || "",
    now: context.now,
    sendEmailImpl: context.sendEmailImpl
  });

  const { status, ...payload } = result;
  const extraHeaders = payload.retryAfterSeconds
    ? { "Retry-After": String(payload.retryAfterSeconds) }
    : undefined;
  return otpJson(request, payload, status, extraHeaders);
}
