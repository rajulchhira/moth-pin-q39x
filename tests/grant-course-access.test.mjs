/**
 * desk301: owner/superadmin "Grant course access" on Control Enrollments.
 * Writes enroll source:"grant" via staff commerce PUT; creators cannot grant.
 */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import "./cloudflare-sockets-loader.mjs";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel) => fs.readFileSync(path.join(REPO_ROOT, rel), "utf8");

const { onRequest: commerceApi } = await import("../functions/api/catalog/commerce.js");
const {
  COMMERCE_KV_KEY,
  findEnroll,
  isPaidOrder,
  stripNewGrantEnrolls
} = await import("../functions/_shared/commerce.js");
const { staffCookie } = await import("../functions/_shared/session.js");

process.env.SESSION_SECRET = process.env.SESSION_SECRET || "test-session-secret-0123456789";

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

function makeEnv(extra = {}) {
  const kv = makeKv({
    [COMMERCE_KV_KEY]: JSON.stringify({
      orders: [{ id: "o1", email: "buyer@example.com", courseId: "slingshot", amount: 449, net: 449, status: "PAID", at: "2026-01-01T00:00:00Z" }],
      enrolls: [{ email: "buyer@example.com", name: "Buyer", courseId: "slingshot", at: "2026-01-01T00:00:00Z" }],
      users: [{ email: "buyer@example.com", name: "Buyer", created: "2026-01-01T00:00:00Z" }]
    })
  });
  return { SALES: kv, SESSION_SECRET: process.env.SESSION_SECRET, ...extra };
}

function ctx(env, method, pathName, body, headers = {}) {
  const init = { method, headers: { "Content-Type": "application/json", Origin: "https://www.bizgarh.com", ...headers } };
  if (body != null) init.body = JSON.stringify(body);
  return { env, request: new Request("https://www.bizgarh.com" + pathName, init), params: {}, waitUntil() {} };
}

function cookieHeader(setCookie) {
  return String(setCookie || "").split(";")[0];
}

test("Control Enrollments UI: Grant access is owner-only and wires grantCourseAccessForm", () => {
  const app = read("js/admin-app.js");
  const core = read("js/admin-core.js");
  assert.match(app, /data-grant-access/);
  assert.match(app, /grantCourseAccessForm/);
  assert.match(app, /data-grant-access>Grant access/);
  assert.match(app, /Only owner \/ superadmin can grant course access/);
  assert.match(app, /enrolls\(\) \{[\s\S]*?AdminCore\.isOwner\(\)[\s\S]*?data-grant-access/);
  assert.match(core, /AdminCore\.grantCourseAccess\s*=\s*async/);
  assert.match(core, /action:\s*"grant_access"/);
  assert.match(core, /source:\s*"grant"/);
  assert.match(core, /err\.code\s*=\s*"duplicate"/);
  assert.match(core, /if \(!AdminCore\.isOwner\(\)\)/);
  assert.match(app, /if \(!AdminCore\.isOwner\(\)\) \{\s*toast\("Only owner \/ superadmin can grant course access"\)/);
});

test("desk301 cache-bust loads grant-access Control assets", () => {
  const control = read("control.html");
  const creator = read("creator.html");
  assert.match(control, /\/js\/admin-core\.js\?v=desk301/);
  assert.match(control, /\/js\/admin-app\.js\?v=desk301/);
  assert.match(creator, /\/js\/admin-core\.js\?v=desk301/);
});

test("stripNewGrantEnrolls drops new grants for non-owners but keeps existing grant re-pushes", () => {
  const current = {
    enrolls: [
      { email: "buyer@example.com", courseId: "slingshot", source: "purchase" },
      { email: "bizgarh@gmail.com", courseId: "slingshot", source: "grant" }
    ]
  };
  const incoming = {
    enrolls: [
      { email: "buyer@example.com", courseId: "slingshot", source: "purchase" },
      { email: "bizgarh@gmail.com", courseId: "slingshot", source: "grant", note: "resync" },
      { email: "rrehann3377@gmail.com", courseId: "slingshot", source: "grant", name: "Rehan" },
      { email: "new@example.com", courseId: "slingshot", name: "New" }
    ]
  };
  const filtered = stripNewGrantEnrolls(current, incoming);
  assert.equal(filtered.enrolls.length, 3);
  assert.ok(filtered.enrolls.some((e) => e.email === "bizgarh@gmail.com" && e.source === "grant"));
  assert.ok(filtered.enrolls.some((e) => e.email === "new@example.com"));
  assert.equal(filtered.enrolls.some((e) => e.email === "rrehann3377@gmail.com"), false);
});

test("grant_access: owner can grant; duplicate rejected; grant is not a paid order", async () => {
  const env = makeEnv();
  const ownerCookie = cookieHeader(staffCookie("admin@bizgarh.in", "owner", true));
  const ok = await commerceApi(ctx(env, "PUT", "/api/catalog/commerce", {
    action: "grant_access",
    name: "Rehan Khan",
    email: "rrehann3377@gmail.com",
    courseId: "slingshot",
    note: "Manual Control grant"
  }, { Cookie: ownerCookie }));
  assert.equal(ok.status, 200);
  const body = await ok.json();
  assert.equal(body.ok, true);
  assert.equal(body.granted, true);
  assert.equal(body.enroll.source, "grant");
  assert.equal(body.enroll.email, "rrehann3377@gmail.com");
  assert.equal(body.enroll.courseId, "slingshot");
  assert.equal(body.enroll.note, "Manual Control grant");
  assert.ok(findEnroll({ enrolls: body.enrolls }, "rrehann3377@gmail.com", "slingshot"));
  assert.equal(body.orders.some((o) => o.email === "rrehann3377@gmail.com" && o.courseId === "slingshot"), false);
  assert.equal(isPaidOrder({ email: "rrehann3377@gmail.com", amount: 449, net: 449, source: "grant", status: "PAID" }), false);

  const dup = await commerceApi(ctx(env, "PUT", "/api/catalog/commerce", {
    action: "grant_access",
    name: "Rehan Khan",
    email: "Rrehann3377@gmail.com",
    courseId: "slingshot"
  }, { Cookie: ownerCookie }));
  assert.equal(dup.status, 409);
  assert.equal((await dup.json()).code, "duplicate");
});

test("grant_access: subadmin forbidden; merge PUT cannot introduce grant for creators", async () => {
  const env = makeEnv();
  const subCookie = cookieHeader(staffCookie("rrehann3377@gmail.com", "subadmin", true));
  const denied = await commerceApi(ctx(env, "PUT", "/api/catalog/commerce", {
    action: "grant_access",
    name: "Someone",
    email: "someone@example.com",
    courseId: "slingshot"
  }, { Cookie: subCookie }));
  assert.equal(denied.status, 403);
  assert.equal((await denied.json()).code, "forbidden");

  const sneaky = await commerceApi(ctx(env, "PUT", "/api/catalog/commerce", {
    enrolls: [{ name: "Hacker", email: "hacker@example.com", courseId: "slingshot", at: new Date().toISOString(), source: "grant" }]
  }, { Cookie: subCookie }));
  assert.equal(sneaky.status, 200);
  const sneakyBody = await sneaky.json();
  assert.equal(findEnroll({ enrolls: sneakyBody.enrolls }, "hacker@example.com", "slingshot"), null);

  // Non-grant staff merges still work.
  const normal = await commerceApi(ctx(env, "PUT", "/api/catalog/commerce", {
    enrolls: [{ name: "Freebie", email: "freebie@example.com", courseId: "freebie", at: "2026-06-01T00:00:00Z" }]
  }, { Cookie: subCookie }));
  assert.equal(normal.status, 200);
  assert.ok(findEnroll({ enrolls: (await normal.json()).enrolls }, "freebie@example.com", "freebie"));
});

test("grant_access: superadmin allowed; bad email rejected", async () => {
  const env = makeEnv();
  const cookie = cookieHeader(staffCookie("bizgarh@gmail.com", "superadmin", true));
  const bad = await commerceApi(ctx(env, "PUT", "/api/catalog/commerce", {
    action: "grant_access",
    name: "X",
    email: "not-an-email",
    courseId: "slingshot"
  }, { Cookie: cookie }));
  assert.equal(bad.status, 400);
  assert.equal((await bad.json()).code, "bad_email");

  const ok = await commerceApi(ctx(env, "PUT", "/api/catalog/commerce", {
    action: "grant_access",
    name: "Learner",
    email: "learner.grant@example.com",
    courseId: "slingshot"
  }, { Cookie: cookie }));
  assert.equal(ok.status, 200);
  assert.equal((await ok.json()).enroll.source, "grant");
});
