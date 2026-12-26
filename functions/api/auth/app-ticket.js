/**
 * POST /api/auth/app-ticket   carries the app's login into the browser screen it opens
 *   { action: "start" }           app, signed in  → { ticket }   (works for two minutes)
 *   { action: "use", ticket }     /app-lesson     → learner cookie + { user: { email, name } }
 * The ticket is not a session: only "use" accepts it. It gives a learner login, never a staff one.
 */

import { injectEnv } from "../../_shared/adapt.js";
import { readAuthUser } from "../../_shared/auth-users.js";
import { isTrustedRequest, otpCors, otpJson } from "../../_shared/otp.js";
import { readLearnerSession, signSession, verifySession, withLearnerCookie } from "../../_shared/session.js";

const KIND = "app";
const TTL_S = 120;

export async function onRequest(context) {
  injectEnv(context.env);
  const request = context.request;
  const fail = (status, code, error) => otpJson(request, { ok: false, code, error }, status);
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: otpCors(String(request.headers.get("Origin") || "")) });
  }
  if (request.method !== "POST") return fail(405, "method", "Method not allowed");
  if (!isTrustedRequest(request)) return fail(403, "forbidden", "Forbidden");

  let body = null;
  try { body = await request.json(); } catch { /* handled below */ }

  if (body?.action === "start") {
    const learner = readLearnerSession(request);
    if (!learner?.email) return fail(401, "signed_out", "Please log in.");
    const ticket = signSession({ k: KIND, e: learner.email }, TTL_S);
    if (!ticket) return fail(503, "session_secret_missing", "Sign-in is not configured.");
    return otpJson(request, { ok: true, ticket }, 200, { "Cache-Control": "no-store, private" });
  }

  if (body?.action === "use") {
    const claims = verifySession(body.ticket);
    if (!claims || claims.k !== KIND) return fail(401, "expired", "This link has expired. Open the lesson from the app again.");
    const { record } = await readAuthUser(context.env, claims.e);
    if (record && (record.status === "blocked" || record.status === "suspended")) {
      return fail(403, "account_blocked", "This account is blocked.");
    }
    const name = String(record?.name || "").trim() || claims.e.split("@")[0];
    return withLearnerCookie(
      otpJson(request, { ok: true, user: { email: claims.e, name } }, 200, { "Cache-Control": "no-store, private" }),
      claims.e
    );
  }

  return fail(400, "bad_body", "Invalid request payload.");
}
