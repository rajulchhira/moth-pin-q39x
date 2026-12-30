/**
 * Server-side staff (Control / Creator CRM) authentication.
 *  - Passwords live only on the server, PBKDF2-hashed inside the KV staff roster.
 *  - The platform owner signs in with OWNER_EMAIL / OWNER_PASSWORD (Cloudflare env),
 *    replacing the old admin@bizgarh.in / admin123 hard-coded in public JS.
 *  - A successful login sets the HttpOnly bg_staff cookie (see session.js).
 */

import crypto from "node:crypto";
import { readStaffDoc, salesKv } from "./catalog.js";
import { generatePasswordSalt, hashPassword, verifyPassword, PBKDF2_ITERATIONS } from "./auth-users.js";

export const REHAN_CRM_LOGIN_ID = "rehan@bizgarh.in";
/** desk424: login ID → the email the account was made with. Their scripts, videos and sales are filed
 * under that email, so it stays; js/admin-core.js has the same list. */
const STAFF_LOGIN_IDS = {
  "atif@bizgarh.in": "atif@bizgarh.com",
  "tabrej@bizgarh.in": "tabrej@bizgarh.com"
};
export const REHAN_CANONICAL_EMAIL = "rrehann3377@gmail.com";
/** Owner-level accounts (mirrors HARD_ADMIN_EMAILS in social-auth.js). */
export const OWNER_EMAILS = new Set(["admin@bizgarh.in", "rajulchhira1@gmail.com", "bizgarh@gmail.com"]);

const FAIL_PREFIX = "staff_login_fail:";
const MAX_FAILS = 8;
const LOCK_SECONDS = 15 * 60;
/** Passwords that were hard-coded in public JS for years — never accepted again. */
export const LEAKED_PASSWORDS = new Set(["admin123", "Rehan8055"]);
export function isLeakedPassword(pw) { return LEAKED_PASSWORDS.has(String(pw || "")); }

function envGet(key) {
  const g = globalThis.process && globalThis.process.env ? globalThis.process.env : {};
  return String(g[key] == null ? "" : g[key]).trim();
}

export function normEmail(raw) {
  return String(raw || "").trim().toLowerCase();
}

export function resolveStaffLoginId(raw) {
  const v = normEmail(raw);
  return v === REHAN_CRM_LOGIN_ID ? REHAN_CANONICAL_EMAIL : (STAFF_LOGIN_IDS[v] || v);
}

function safeEqual(a, b) {
  const x = Buffer.from(String(a || ""), "utf8");
  const y = Buffer.from(String(b || ""), "utf8");
  if (!x.length || x.length !== y.length) return false;
  return crypto.timingSafeEqual(x, y);
}

function roleOf(row, email) {
  const r = String((row && row.role) || "").toLowerCase();
  if (r === "owner" || r === "superadmin") return r;
  if (OWNER_EMAILS.has(email)) return "superadmin";
  if (r === "editor") return "editor";
  return r || "subadmin";
}

/* desk423: a password that was set also lives under its own key. The roster is one big document that
 * open Control tabs write back every few seconds; two saves at once could put the old hash back, and
 * the new password never worked. Login takes whichever of the two was set last. */
const STAFF_PW_PREFIX = "staff_pw:";
async function readStaffSecret(env, email) {
  const kv = salesKv(env);
  if (!kv) return null;
  try {
    const rec = JSON.parse((await kv.get(STAFF_PW_PREFIX + email)) || "null");
    return rec && rec.passwordHash && rec.passwordSalt ? rec : null;
  } catch { return null; }
}
async function rowWithLatestSecret(env, row, email) {
  const rec = await readStaffSecret(env, email);
  if (!rec || String(row.passwordAt || "") > String(rec.passwordAt || "")) return row;
  const { password, ...rest } = row;
  return { ...rest, ...rec };
}

/** Strip every password field before a staff row leaves the server. */
export function stripStaffSecrets(row) {
  if (!row || typeof row !== "object") return row;
  const { password, passwordHash, passwordSalt, passwordIterations, passwordAt, ...rest } = row;
  return { ...rest, hasPassword: Boolean(password || passwordHash) };
}

/**
 * Before saving a roster from Control: hash any plaintext password that came in, and keep
 * the stored hash for rows sent without one (clients never receive passwords back).
 */
export async function prepareStaffRosterForWrite(env, body) {
  const prev = await readStaffDoc(env).catch(() => null);
  const prevRows = Array.isArray(prev && prev.doc && prev.doc.staff) ? prev.doc.staff : [];
  const prevGranted = Array.isArray(prev && prev.doc && prev.doc.grantedEmails) ? prev.doc.grantedEmails : [];
  const byEmail = new Map(prevRows.map((r) => [normEmail(r && r.email), r]));
  const incoming = Array.isArray(body && body.staff) ? body.staff : [];
  // desk366: a Control tab with an old or half-loaded roster used to overwrite everyone —
  // stale browser-held passwords re-hashed over the real ones, and rows / granted emails it
  // didn't have were dropped. Now only an explicit Delete removes a row or a granted email,
  // and a plaintext password is only applied as an explicit reset (or for a row with no secret).
  const removed = new Set((Array.isArray(body && body.removed) ? body.removed : [])
    .map(normEmail).filter((e) => e.includes("@") && !OWNER_EMAILS.has(e)));
  const grantedRemoved = new Set((Array.isArray(body && body.grantedRemoved) ? body.grantedRemoved : [])
    .map(normEmail).filter((e) => e.includes("@")));
  const staff = [];
  const seen = new Set();
  const passwordsSaved = []; // whose new password was really stored; Control shows it
  const kv = salesKv(env);
  for (const raw of incoming) {
    if (!raw || typeof raw !== "object") continue;
    const row = { ...raw };
    const mail = normEmail(row.email);
    if (!mail || seen.has(mail) || removed.has(mail)) continue;
    seen.add(mail);
    const old = byEmail.get(mail) || {};
    const explicitReset = row.passwordReset === true;
    const oldLeaked = await storedSecretIsLeaked(old);
    const oldHasSecret = !!((old.passwordHash && old.passwordSalt && !oldLeaked)
      || (old.password && !isLeakedPassword(old.password)));
    // desk428: a copied password often brings a space along, which nobody can see.
    let plain = typeof row.password === "string" ? row.password.trim() : "";
    if (isLeakedPassword(plain) || OWNER_EMAILS.has(mail)) plain = "";
    if (plain && !explicitReset && (oldHasSecret || (await readStaffSecret(env, mail)))) plain = ""; // a stale browser copy never replaces the real password
    delete row.password;
    delete row.hasPassword;
    delete row.passwordReset;
    delete row.passwordAt;
    if (plain) {
      const salt = generatePasswordSalt();
      row.passwordSalt = salt;
      row.passwordHash = await hashPassword(plain, salt, PBKDF2_ITERATIONS);
      row.passwordIterations = PBKDF2_ITERATIONS;
      row.passwordAt = new Date().toISOString();
      if (kv) {
        await kv.put(STAFF_PW_PREFIX + mail, JSON.stringify({
          passwordHash: row.passwordHash, passwordSalt: salt, passwordIterations: PBKDF2_ITERATIONS, passwordAt: row.passwordAt
        }));
      }
      passwordsSaved.push(mail);
    } else if (old.passwordHash && old.passwordSalt && !oldLeaked) {
      row.passwordSalt = old.passwordSalt;
      row.passwordHash = old.passwordHash;
      row.passwordIterations = old.passwordIterations;
      if (old.passwordAt) row.passwordAt = old.passwordAt;
    } else if (old.password && !isLeakedPassword(old.password)) {
      // Legacy plaintext (non-leaked) → hash it now.
      const salt = generatePasswordSalt();
      row.passwordSalt = salt;
      row.passwordHash = await hashPassword(String(old.password), salt, PBKDF2_ITERATIONS);
      row.passwordIterations = PBKDF2_ITERATIONS;
    } else {
      // No usable secret: drop leaked plaintext / hashes of retired defaults so the
      // next Control password reset can write a fresh hash (desk268 left CRM locked).
      delete row.passwordSalt;
      delete row.passwordHash;
      delete row.passwordIterations;
    }
    staff.push(row);
  }
  // A deleted admin's password goes with the row.
  if (kv) {
    for (const old of prevRows) {
      const mail = normEmail(old && old.email);
      if (mail && removed.has(mail)) await kv.delete(STAFF_PW_PREFIX + mail);
    }
  }
  // Rows the sender didn't know about stay exactly as stored (only an explicit Delete removes one).
  for (const old of prevRows) {
    const mail = normEmail(old && old.email);
    if (!mail || seen.has(mail) || removed.has(mail)) continue;
    seen.add(mail);
    staff.push(old);
  }
  const incomingGranted = Array.isArray(body && body.grantedEmails) ? body.grantedEmails : [];
  const grantedEmails = Array.from(new Set([...prevGranted, ...incomingGranted].map(normEmail)))
    .filter((e) => e.includes("@") && !removed.has(e) && !grantedRemoved.has(e));
  const out = { ...(body || {}), staff, grantedEmails, passwordsSaved };
  delete out.removed;
  delete out.grantedRemoved;
  return out;
}

const PASSWORD_RESET_REQUIRED = {
  ok: false,
  status: 403,
  code: "password_reset_required",
  error: "This password was retired for security. Ask the owner to set a new password in Control → Admins (edit the creator, Password reset), then sign in again."
};

/** True when the only stored secret is a retired default (plaintext or its PBKDF2 hash). */
async function storedSecretIsLeaked(row) {
  if (!row) return false;
  if (row.password && isLeakedPassword(row.password)) return true;
  if (row.passwordHash && row.passwordSalt) {
    for (const leaked of LEAKED_PASSWORDS) {
      if (await verifyPassword(leaked, {
        passwordHash: row.passwordHash,
        passwordSalt: row.passwordSalt,
        iterations: row.passwordIterations || PBKDF2_ITERATIONS
      })) return true;
    }
  }
  return false;
}

function hasAnyPasswordMaterial(row) {
  return !!(row && (row.passwordHash || row.password));
}

/** desk428: as typed first (an older password may really hold a space), then without the spaces around it. */
async function rowPasswordOk(row, password) {
  if (await rowPasswordMatches(row, password)) return true;
  const trimmed = String(password || "").trim();
  return trimmed !== password && rowPasswordMatches(row, trimmed);
}

async function rowPasswordMatches(row, password) {
  if (!row || !password || isLeakedPassword(password)) return false;
  if (row.passwordHash && row.passwordSalt) {
    return verifyPassword(password, {
      passwordHash: row.passwordHash,
      passwordSalt: row.passwordSalt,
      iterations: row.passwordIterations || PBKDF2_ITERATIONS
    });
  }
  if (row.password) {
    if (isLeakedPassword(row.password)) return false;
    return safeEqual(row.password, password); // legacy plaintext, hashed on next save
  }
  return false;
}

async function failCount(env, email) {
  const kv = salesKv(env);
  if (!kv) return 0;
  return Number(await kv.get(FAIL_PREFIX + email).catch(() => 0)) || 0;
}

async function noteFail(env, email) {
  const kv = salesKv(env);
  if (!kv) return;
  const n = (await failCount(env, email)) + 1;
  await kv.put(FAIL_PREFIX + email, String(n), { expirationTtl: LOCK_SECONDS }).catch(() => {});
}

async function clearFails(env, email) {
  const kv = salesKv(env);
  if (kv) await kv.delete(FAIL_PREFIX + email).catch(() => {});
}

/**
 * @returns {{ ok:true, staff:{email,name,role,status,creatorEnabled} } | { ok:false, status, code, error }}
 */
export async function loginStaff(env, rawEmail, password) {
  const email = resolveStaffLoginId(rawEmail);
  const pass = String(password || "");
  if (!email || !email.includes("@") || !pass) {
    return { ok: false, status: 400, code: "bad_input", error: "Enter your email and password." };
  }
  // Rehan's CRM must use rehan@bizgarh.in (the canonical gmail is not a CRM login ID).
  if (email === REHAN_CANONICAL_EMAIL && normEmail(rawEmail) !== REHAN_CRM_LOGIN_ID) {
    return { ok: false, status: 401, code: "bad_credentials", error: "Wrong email or password" };
  }
  if ((await failCount(env, email)) >= MAX_FAILS) {
    return { ok: false, status: 429, code: "locked", error: "Too many failed logins. Try again in 15 minutes." };
  }

  const ownerEmail = normEmail(envGet("OWNER_EMAIL") || "admin@bizgarh.in");
  const ownerPass = envGet("OWNER_PASSWORD");
  if (email === ownerEmail && ownerPass && (safeEqual(ownerPass, pass) || safeEqual(ownerPass, pass.trim()))) {
    await clearFails(env, email);
    return { ok: true, staff: { email, name: "Platform Owner", role: "owner", status: "active", creatorEnabled: true } };
  }

  const res = await readStaffDoc(env).catch(() => null);
  const rows = Array.isArray(res && res.doc && res.doc.staff) ? res.doc.staff : [];
  // The owner signs in with OWNER_PASSWORD only — never a roster row.
  const found = email === ownerEmail ? null : (rows.find((r) => r && normEmail(r.email) === email) || null);
  const row = found ? await rowWithLatestSecret(env, found, email) : null;
  if (!row) {
    await noteFail(env, email);
    if (email === ownerEmail && !ownerPass) {
      return { ok: false, status: 503, code: "owner_password_missing", error: "Owner password is not set yet. Add OWNER_PASSWORD in Cloudflare Pages settings, then redeploy." };
    }
    return { ok: false, status: 401, code: "bad_credentials", error: "Wrong email or password" };
  }
  // desk268 retired admin123 / Rehan8055. If that is still the only secret in KV,
  // every login fails — tell the user to reset instead of a generic wrong-password.
  if (!hasAnyPasswordMaterial(row) || (await storedSecretIsLeaked(row))) {
    return { ...PASSWORD_RESET_REQUIRED };
  }
  if (!(await rowPasswordOk(row, pass))) {
    await noteFail(env, email);
    return { ok: false, status: 401, code: "bad_credentials", error: "Wrong email or password" };
  }
  const status = String(row.status || "active").toLowerCase();
  if (status === "suspended" || status === "inactive") {
    return { ok: false, status: 403, code: "inactive", error: "This account is " + status };
  }
  await clearFails(env, email);
  return {
    ok: true,
    staff: {
      email,
      name: String(row.name || ""),
      role: roleOf(row, email),
      status: "active",
      creatorEnabled: !!row.creatorEnabled || OWNER_EMAILS.has(email)
    }
  };
}

/**
 * Staff who sign in on the public site (Google / email code) get a staff session when their
 * email is an active roster member or an owner email. Rehan always uses the CRM password.
 */
export async function staffFromLearnerEmail(env, learnerEmail) {
  const email = normEmail(learnerEmail);
  if (!email || email === REHAN_CANONICAL_EMAIL || email === REHAN_CRM_LOGIN_ID) return null;
  const res = await readStaffDoc(env).catch(() => null);
  const rows = Array.isArray(res && res.doc && res.doc.staff) ? res.doc.staff : [];
  const row = rows.find((r) => r && normEmail(r.email) === email) || null;
  const status = String((row && row.status) || "active").toLowerCase();
  if (row && (status === "suspended" || status === "inactive")) return null;
  if (!row && !OWNER_EMAILS.has(email)) return null;
  return {
    email,
    name: String((row && row.name) || ""),
    role: roleOf(row, email),
    status: "active",
    creatorEnabled: !!(row && row.creatorEnabled) || OWNER_EMAILS.has(email)
  };
}
