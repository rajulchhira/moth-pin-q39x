/**
 * Lucky Yadav — custom Creator Studio desk identity.
 * Match both the intended login and the live typo until the owner rename script runs.
 */

import { normEmail } from "./staff-auth.js";

export const LUCKY_CANONICAL_EMAIL = "lucky@bizgarh.in";
export const LUCKY_TYPO_EMAIL = "luck@bizgarh.in";
export const LUCKY_NAME_RE = /lucky\s*yadav/i;

export function isLuckyYadavEmail(email) {
  const e = normEmail(email);
  return e === LUCKY_CANONICAL_EMAIL || e === LUCKY_TYPO_EMAIL;
}

export function isLuckyYadavName(name) {
  return LUCKY_NAME_RE.test(String(name || "").trim());
}

/**
 * @param {null | { email?: string, name?: string }} staffOrRow
 */
export function isLuckyYadavStaff(staffOrRow) {
  if (!staffOrRow || typeof staffOrRow !== "object") return false;
  if (isLuckyYadavEmail(staffOrRow.email)) return true;
  if (isLuckyYadavName(staffOrRow.name)) return true;
  return false;
}
