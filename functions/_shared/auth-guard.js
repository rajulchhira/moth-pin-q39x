/**
 * Account-takeover guard for flows that set a password without proving the email
 * (direct register, legacy local migration, first-time change-password).
 * If the email already owns purchases, the caller must prove the inbox first (email OTP),
 * which shows up as a learner session cookie for that same email.
 */

import { readCommerceDoc } from "./commerce.js";
import { readLearnerSession } from "./session.js";

function normEmail(raw) {
  return String(raw || "").trim().toLowerCase();
}

export async function emailHasPurchases(env, email) {
  const mail = normEmail(email);
  if (!mail) return false;
  const res = await readCommerceDoc(env).catch(() => null);
  const doc = res && res.doc;
  if (!doc) return false;
  const rows = [].concat(Array.isArray(doc.orders) ? doc.orders : [], Array.isArray(doc.enrolls) ? doc.enrolls : []);
  return rows.some((r) => r && normEmail(r.email) === mail);
}

/** null when allowed, else a { status, code, error } refusal. */
export async function requireProofForEmail(env, request, email) {
  const mail = normEmail(email);
  const session = readLearnerSession(request);
  if (session && session.email === mail) return null;
  if (await emailHasPurchases(env, mail)) {
    return {
      status: 409,
      code: "verify_email",
      error: "This email already has a Bizgarh account. Please log in with the email code (OTP) option."
    };
  }
  return null;
}
