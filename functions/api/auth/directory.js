/**
 * GET /api/auth/directory
 * Staff-only: name + phone + account meta for every auth_user (no password material).
 * Used by Control Students so mobile numbers (and diagnostics createdAt/providers)
 * reach the desk even when commerce:v1 only has email/name stubs.
 */

import { injectEnv } from "../../_shared/adapt.js";
import { listAuthUserDirectory } from "../../_shared/auth-users.js";
import { otpJson } from "../../_shared/otp.js";
import { readStaffSessionToken } from "../../_shared/session.js";

export async function onRequest(context) {
  injectEnv(context.env);
  const request = context.request;

  if (request.method !== "GET") {
    return otpJson(request, { ok: false, code: "method", error: "Method not allowed" }, 405);
  }

  const staff = readStaffSessionToken(request);
  if (!staff?.email) {
    return otpJson(request, { ok: false, code: "signed_out", error: "Staff login required." }, 401);
  }

  const users = await listAuthUserDirectory(context.env);
  return otpJson(request, { ok: true, users }, 200);
}
