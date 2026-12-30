/**
 * POST /api/auth/staff-password  { currentPassword, newPassword }
 * A signed-in staff member changes their OWN Control / CRM password. The current password
 * is checked on the server; the new one is stored PBKDF2-hashed in the KV roster.
 */

import { injectEnv } from "../../_shared/adapt.js";
import { isTrustedRequest, otpCors, otpJson } from "../../_shared/otp.js";
import { readStaffSessionToken } from "../../_shared/session.js";
import { readStaffDoc, writeStaffDoc } from "../../_shared/catalog.js";
import { isLeakedPassword, loginStaff, prepareStaffRosterForWrite, REHAN_CANONICAL_EMAIL, REHAN_CRM_LOGIN_ID } from "../../_shared/staff-auth.js";

export async function onRequest(context) {
  injectEnv(context.env);
  const request = context.request;
  const origin = String(request.headers.get("Origin") || "");
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: otpCors(origin) });
  if (request.method !== "POST") return otpJson(request, { ok: false, code: "method", error: "Method not allowed" }, 405);
  if (!isTrustedRequest(request)) return otpJson(request, { ok: false, code: "forbidden", error: "Forbidden" }, 403);

  const session = readStaffSessionToken(request);
  if (!session) return otpJson(request, { ok: false, code: "signed_out", error: "Please sign in again." }, 401);

  let body = null;
  try { body = await request.json(); } catch {
    return otpJson(request, { ok: false, code: "bad_body", error: "Invalid request payload." }, 400);
  }
  const current = String((body && body.currentPassword) || "");
  const next = String((body && body.newPassword) || "").trim(); // desk428: stored without spaces around it
  if (next.length < 8) return otpJson(request, { ok: false, code: "weak", error: "New password must be at least 8 characters" }, 400);
  if (isLeakedPassword(next)) return otpJson(request, { ok: false, code: "weak", error: "Choose a different password" }, 400);
  if (next === current) return otpJson(request, { ok: false, code: "same", error: "New password must be different" }, 400);

  // Re-use the login check so lockout / hashing rules are identical.
  const loginId = session.email === REHAN_CANONICAL_EMAIL ? REHAN_CRM_LOGIN_ID : session.email;
  const check = await loginStaff(context.env, loginId, current);
  if (!check.ok) {
    return otpJson(request, { ok: false, code: "bad_current", error: check.status === 429 ? check.error : "Current password is incorrect" }, check.status === 429 ? 429 : 400);
  }

  const res = await readStaffDoc(context.env);
  const rows = Array.isArray(res && res.doc && res.doc.staff) ? res.doc.staff : [];
  if (!rows.some((r) => r && String(r.email || "").toLowerCase() === session.email)) {
    return otpJson(request, { ok: false, code: "owner_env", error: "The owner password is set in Cloudflare (OWNER_PASSWORD), not here." }, 400);
  }
  const staff = rows.map((r) => (r && String(r.email || "").toLowerCase() === session.email
    ? { ...r, password: next, passwordReset: true, googleAuth: false } // desk366: explicit change
    : r));
  const prepared = await prepareStaffRosterForWrite(context.env, { ...res.doc, staff });
  await writeStaffDoc(context.env, prepared, session.email);
  return otpJson(request, { ok: true }, 200);
}
