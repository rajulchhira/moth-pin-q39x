/**
 * Control Students list: Mobile + Progress columns (desk287), phone sync via auth_user,
 * and overall % from server-backed lesson progress.
 */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import "./cloudflare-sockets-loader.mjs";

const { onRequest: profileApi } = await import("../functions/api/auth/profile.js");
const { onRequest: directoryApi } = await import("../functions/api/auth/directory.js");
const { registerAuthUser, AUTH_USER_KV_PREFIX, updateAuthUserProfile } = await import("../functions/_shared/auth-users.js");
const { mergeCommerceDocs, emptyCommerceDoc } = await import("../functions/_shared/commerce.js");
const { learnerCookie, staffCookie } = await import("../functions/_shared/session.js");

process.env.SESSION_SECRET = "test-session-secret-0123456789";
const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel) => fs.readFileSync(path.join(REPO_ROOT, rel), "utf8");

function makeKv(seed = {}) {
  const store = new Map(Object.entries(seed));
  return {
    store,
    async get(k) { return store.has(k) ? store.get(k) : null; },
    async put(k, v) { store.set(k, String(v)); },
    async delete(k) { store.delete(k); },
    async list({ prefix = "" } = {}) {
      return { keys: [...store.keys()].filter((k) => k.startsWith(prefix)).map((name) => ({ name })), list_complete: true };
    }
  };
}

function ctx(env, method, p, body, headers = {}) {
  const init = { method, headers: { "Content-Type": "application/json", Origin: "https://www.bizgarh.com", ...headers } };
  if (body != null) init.body = JSON.stringify(body);
  return { env, request: new Request("https://www.bizgarh.com" + p, init), params: {}, waitUntil() {} };
}
const cookie = (c) => String(c || "").split(";")[0];

test("Students table headers include Mobile after Email and Progress after Enrolls", () => {
  const app = read("js/admin-app.js");
  assert.match(app, /\["Student","Email","Mobile","Status","Attribution","Enrolls","Progress","Joined","Actions"\]/);
  assert.match(app, /function studentPhone/);
  assert.match(app, /function studentOverallProgress/);
  assert.match(app, /function adProgHTML/);
  assert.match(app, /ad-stu-mobile/);
  assert.match(app, /ad-stu-progress/);
  assert.match(app, /adProgHTML\(overall\.pct\)/);
  // Search includes mobile; export includes Mobile + Progress %
  assert.match(app, /\["name", "email", "referredBy", studentPhone\]/);
  assert.match(app, /label:\s*"Mobile"/);
  assert.match(app, /label:\s*"Progress %"/);
  // Detail drawer shows mobile + per-course progress bars
  assert.match(app, /Mobile:/);
  assert.match(app, /ad-stu-course-prog/);
});

test("Control pulls phones from /api/auth/directory and progress hydrate still runs", () => {
  const core = read("js/admin-core.js");
  const app = read("js/admin-app.js");
  assert.match(core, /AdminCore\.hydrateLearnerPhones = async/);
  assert.match(core, /\/api\/auth\/directory/);
  assert.match(app, /AdminCore\.hydrateLearnerPhones/);
  assert.match(app, /AdminCore\.hydrateLearnerProgress/);
});

test("commerce sanitizeUser keeps phone; empty phone does not wipe a prior one", () => {
  // sanitizeUser is not exported — exercise via mergeCommerceDocs users path
  const base = emptyCommerceDoc();
  const withPhone = mergeCommerceDocs(base, {
    users: [{ name: "Asha", email: "asha@example.com", phone: "+919876543210", created: "2026-01-01" }]
  }, "bizgarh@gmail.com");
  assert.equal(withPhone.users[0].phone, "+919876543210");

  const wiped = mergeCommerceDocs(withPhone, {
    users: [{ name: "Asha", email: "asha@example.com", created: "2026-01-02" }]
  }, "bizgarh@gmail.com");
  assert.equal(wiped.users[0].phone, "+919876543210");

  // Direct sanitize via re-import of module internals is hard; assert app push payload keeps phone.
  const appJs = read("js/app.js");
  assert.match(appJs, /u\.profile\?\.phone \|\| u\.phone/);
  assert.match(appJs, /\/api\/auth\/profile/);
  assert.match(appJs, /name="phone"/); // signup optional mobile
});

test("learner can save phone to auth_user; staff directory returns it; test email stays out of commerce sanitize", async () => {
  const env = { SALES: makeKv(), SESSION_SECRET: process.env.SESSION_SECRET };
  await registerAuthUser({
    env,
    email: "learner@example.com",
    password: "secret12",
    name: "Learner",
    phone: ""
  });

  const anon = await profileApi(ctx(env, "POST", "/api/auth/profile", { phone: "+911112223333" }));
  assert.equal(anon.status, 401);

  const ok = await profileApi(ctx(env, "POST", "/api/auth/profile", { phone: "+911112223333", name: "Learner One" }, {
    Cookie: cookie(learnerCookie("learner@example.com"))
  }));
  assert.equal(ok.status, 200);
  const body = await ok.json();
  assert.equal(body.user.phone, "+911112223333");
  assert.equal(body.user.name, "Learner One");

  const staff = await directoryApi(ctx(env, "GET", "/api/auth/directory", null, {
    Cookie: cookie(staffCookie("bizgarh@gmail.com", "superadmin", true))
  }));
  assert.equal(staff.status, 200);
  const dir = await staff.json();
  assert.equal(dir.users["learner@example.com"].phone, "+911112223333");

  // saurabh test access email must never enter commerce users
  const base = emptyCommerceDoc();
  const blocked = mergeCommerceDocs(base, {
    users: [{ email: "saurabh.rajak.9@gmail.com", name: "Saurabh", phone: "+919999999999" }]
  }, "bizgarh@gmail.com");
  assert.equal(blocked.users.length, 0);
});

test("Control students assets stay cache-busted (desk295+ keeps Students Mobile columns)", () => {
  const html = read("control.html");
  assert.match(html, /\/css\/admin\.css\?v=desk289/);
  assert.match(html, /\/css\/control-desk\.css\?v=desk289/);
  assert.match(html, /\/js\/admin-app\.js\?v=desk307/);
  assert.match(html, /\/js\/admin-core\.js\?v=desk307/);
  assert.match(html, /\/js\/app\.js\?v=desk307/);
  assert.match(read("css/admin.css"), /desk287: Students list Mobile \+ Progress/);
  assert.match(read("css/control-desk.css"), /desk287: Students Mobile \+ Progress/);
});

test("updateAuthUserProfile writes phone without requiring a password change", async () => {
  const env = { SALES: makeKv(), SESSION_SECRET: process.env.SESSION_SECRET };
  const r = await updateAuthUserProfile({
    env,
    email: "new@example.com",
    name: "New User",
    phone: "9876543210"
  });
  assert.equal(r.ok, true);
  assert.equal(r.user.phone, "+919876543210");
  const raw = await env.SALES.get(AUTH_USER_KV_PREFIX + "new@example.com");
  const rec = JSON.parse(raw);
  assert.equal(rec.phone, "+919876543210");
  assert.equal(rec.passwordHash, "");
  // Never overwrite a good E.164 phone with a worse stub.
  const keep = await updateAuthUserProfile({
    env,
    email: "new@example.com",
    name: "New User",
    phone: "98"
  });
  assert.equal(keep.user.phone, "+919876543210");
});
