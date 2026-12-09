/**
 * desk302: CRM login must not stay permanently locked when the only KV secret is a
 * retired default (Rehan8055 / admin123). Owner can set a new password via Control staff PUT.
 */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import "./cloudflare-sockets-loader.mjs";

const { onRequest: staffLogin } = await import("../functions/api/auth/staff-login.js");
const { onRequest: staffApi } = await import("../functions/api/catalog/staff.js");
const { STAFF_KV_KEY } = await import("../functions/_shared/catalog.js");
const { loginStaff, prepareStaffRosterForWrite, isLeakedPassword } = await import("../functions/_shared/staff-auth.js");
const { generatePasswordSalt, hashPassword, PBKDF2_ITERATIONS } = await import("../functions/_shared/auth-users.js");
const { staffCookie } = await import("../functions/_shared/session.js");

process.env.SESSION_SECRET = "test-session-secret-crm-login-0123456789";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

function makeKv(seed = {}) {
  const store = new Map(Object.entries(seed));
  return {
    store,
    async get(k) { return store.has(k) ? store.get(k) : null; },
    async put(k, v) { store.set(k, String(v)); },
    async delete(k) { store.delete(k); }
  };
}

function makeEnv(staff, extra = {}) {
  return {
    SALES: makeKv({ [STAFF_KV_KEY]: JSON.stringify({ version: 1, staff }) }),
    SESSION_SECRET: process.env.SESSION_SECRET,
    ...extra
  };
}

function ctx(env, method, pathName, body, headers = {}) {
  const init = { method, headers: { "Content-Type": "application/json", Origin: "https://www.bizgarh.com", ...headers } };
  if (body != null) init.body = JSON.stringify(body);
  return { env, request: new Request("https://www.bizgarh.com" + pathName, init), params: {}, waitUntil() {} };
}

function cookieHeader(setCookie) {
  return String(setCookie || "").split(";")[0];
}

test("leaked plaintext Rehan8055 in KV → password_reset_required (not a silent lockout)", async () => {
  const env = makeEnv([
    { email: "rrehann3377@gmail.com", name: "Rehan Khan", role: "subadmin", status: "active", creatorEnabled: true, password: "Rehan8055" }
  ]);
  const leaked = await loginStaff(env, "rehan@bizgarh.in", "Rehan8055");
  assert.equal(leaked.ok, false);
  assert.equal(leaked.code, "password_reset_required");
  assert.equal(leaked.status, 403);
  assert.match(leaked.error, /Control/i);

  const other = await loginStaff(env, "rehan@bizgarh.in", "SomeOtherPass9");
  assert.equal(other.code, "password_reset_required");

  const http = await staffLogin(ctx(env, "POST", "/api/auth/staff-login", { email: "rehan@bizgarh.in", password: "Rehan8055" }));
  assert.equal(http.status, 403);
  assert.equal((await http.json()).code, "password_reset_required");
});

test("PBKDF2 hash of Rehan8055 is treated as retired and dropped on next roster write", async () => {
  const salt = generatePasswordSalt();
  const hash = await hashPassword("Rehan8055", salt, PBKDF2_ITERATIONS);
  assert.equal(isLeakedPassword("Rehan8055"), true);
  const env = makeEnv([
    {
      email: "rrehann3377@gmail.com",
      name: "Rehan Khan",
      role: "subadmin",
      status: "active",
      creatorEnabled: true,
      passwordSalt: salt,
      passwordHash: hash,
      passwordIterations: PBKDF2_ITERATIONS
    }
  ]);
  const blocked = await loginStaff(env, "rehan@bizgarh.in", "Rehan8055");
  assert.equal(blocked.code, "password_reset_required");

  const prepared = await prepareStaffRosterForWrite(env, {
    staff: [{ email: "rrehann3377@gmail.com", name: "Rehan Khan", role: "subadmin", status: "active", creatorEnabled: true }]
  });
  const row = prepared.staff[0];
  assert.equal(row.passwordHash, undefined);
  assert.equal(row.passwordSalt, undefined);
});

test("owner Control password reset unlocks CRM login with the new password", async () => {
  const env = makeEnv([
    { email: "rrehann3377@gmail.com", name: "Rehan Khan", role: "subadmin", status: "active", creatorEnabled: true, password: "Rehan8055" },
    { email: "sub@example.com", name: "Sub", role: "subadmin", status: "active", password: "sub-pass-123" }
  ], { OWNER_PASSWORD: "Very-Strong-Owner-1" });

  const cookie = cookieHeader(staffCookie("admin@bizgarh.in", "owner", true));
  const put = await staffApi(ctx(env, "PUT", "/api/catalog/staff", {
    staff: [
      { email: "rrehann3377@gmail.com", name: "Rehan Khan", role: "subadmin", status: "active", creatorEnabled: true, password: "FreshCrmPass-42" },
      { email: "sub@example.com", name: "Sub", role: "subadmin", status: "active" }
    ]
  }, { Cookie: cookie }));
  assert.equal(put.status, 200);
  const stored = env.SALES.store.get(STAFF_KV_KEY);
  assert.doesNotMatch(stored, /FreshCrmPass-42|Rehan8055/);

  const stillLeaked = await staffLogin(ctx(env, "POST", "/api/auth/staff-login", { email: "rehan@bizgarh.in", password: "Rehan8055" }));
  assert.equal(stillLeaked.status, 401);

  const ok = await staffLogin(ctx(env, "POST", "/api/auth/staff-login", { email: "rehan@bizgarh.in", password: "FreshCrmPass-42" }));
  assert.equal(ok.status, 200);
  const body = await ok.json();
  assert.equal(body.ok, true);
  assert.equal(body.staff.email, "rrehann3377@gmail.com");
  assert.equal(body.staff.creatorEnabled, true);
});

test("desk314 cache-bust loads Creator CRM auth assets", () => {
  const control = fs.readFileSync(path.join(ROOT, "control.html"), "utf8");
  const creator = fs.readFileSync(path.join(ROOT, "creator.html"), "utf8");
  assert.match(control, /\/js\/admin-core\.js\?v=desk314/);
  assert.match(control, /\/js\/creator-crm\.js\?v=desk314/);
  assert.match(control, /\/js\/admin-app\.js\?v=desk314/);
  assert.match(creator, /\/js\/admin-core\.js\?v=desk314/);
  assert.match(creator, /\/js\/creator-crm\.js\?v=desk314/);
});
