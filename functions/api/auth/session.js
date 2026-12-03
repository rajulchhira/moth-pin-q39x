/**
 * GET  /api/auth/session  → who the cookies say you are: { learner, staff }.
 * POST /api/auth/session  { staff: true } → upgrade a public-site login (Google / email code)
 *       to a staff session when that email is an active roster member or an owner email.
 */

import { injectEnv } from "../../_shared/adapt.js";
import { isTrustedRequest, otpCors, otpJson } from "../../_shared/otp.js";
import { readLearnerSession, readStaffSessionToken, staffCookie } from "../../_shared/session.js";
import { staffFromLearnerEmail } from "../../_shared/staff-auth.js";

export async function onRequest(context) {
  injectEnv(context.env);
  const request = context.request;
  const origin = String(request.headers.get("Origin") || "");
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: otpCors(origin) });

  const learner = readLearnerSession(request);
  const staff = readStaffSessionToken(request);

  if (request.method === "GET") {
    return otpJson(request, {
      ok: true,
      learner: learner ? { email: learner.email } : null,
      staff: staff ? { email: staff.email, role: staff.role, creatorEnabled: staff.creator } : null
    }, 200, { "Cache-Control": "no-store, private" });
  }

  if (request.method === "POST") {
    if (!isTrustedRequest(request)) return otpJson(request, { ok: false, code: "forbidden", error: "Forbidden" }, 403);
    if (!learner) return otpJson(request, { ok: false, code: "signed_out", error: "Please log in first." }, 401);
    const row = await staffFromLearnerEmail(context.env, learner.email);
    if (!row) return otpJson(request, { ok: false, code: "not_staff", error: "This account has no staff access." }, 403);
    const res = otpJson(request, { ok: true, staff: row }, 200);
    res.headers.append("Set-Cookie", staffCookie(row.email, row.role, row.creatorEnabled));
    return res;
  }

  return otpJson(request, { ok: false, code: "method", error: "Method not allowed" }, 405);
}
