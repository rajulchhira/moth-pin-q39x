/** POST /api/auth/logout — clears the learner + staff session cookies. */

import { otpCors, otpJson } from "../../_shared/otp.js";
import { clearCookies } from "../../_shared/session.js";

export async function onRequest(context) {
  const request = context.request;
  const origin = String(request.headers.get("Origin") || "");
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: otpCors(origin) });
  const res = otpJson(request, { ok: true }, 200);
  for (const c of clearCookies()) res.headers.append("Set-Cookie", c);
  return res;
}
