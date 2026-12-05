/**
 * Control Students Mobile falls back through CRM leads / commerce / support
 * (desk290), with leads synced via /api/catalog/leads.
 */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import "./cloudflare-sockets-loader.mjs";

const { onRequest: leadsApi } = await import("../functions/api/catalog/leads.js");
const { LEADS_KV_KEY, sanitizeLead, mergeLeadsDocs, emptyLeadsDoc } = await import("../functions/_shared/leads.js");
const { staffCookie } = await import("../functions/_shared/session.js");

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

function loadPhoneHelpers() {
  const src = read("js/admin-app.js");
  const start = src.indexOf("/** Digits-only phone key");
  const end = src.indexOf("/** Average lesson-completion");
  assert.ok(start >= 0 && end > start, "phone helper block missing");
  const block = src.slice(start, end);
  const sandbox = {
    window: { __bgAuthDirectory: {} },
    AdminCore: {
      leads: () => sandbox.__lists.leads,
      orders: () => sandbox.__lists.orders,
      payments: () => sandbox.__lists.payments,
      tickets: () => sandbox.__lists.tickets,
      isOwner: () => true
    },
    LEAD_KEY: "leads",
    USERS_KEY: "users",
    ALL_ENROLL_KEY: "enrolls",
    readList: (key) => sandbox.__lists[key] || [],
    console,
    Date,
    JSON,
    Math,
    String,
    Number,
    Array,
    Object,
    Boolean,
    Map
  };
  sandbox.__lists = { leads: [], orders: [], payments: [], tickets: [], users: [], enrolls: [] };
  vm.runInNewContext(
    block + `\n;this.studentPhone = studentPhone; this.studentPhoneResolve = studentPhoneResolve; this.formatStudentPhone = formatStudentPhone; this.studentPhoneDigits = studentPhoneDigits;`,
    sandbox
  );
  return sandbox;
}

test("studentPhone prefers CRM lead when auth_user has no phone", () => {
  const s = loadPhoneHelpers();
  const u = { name: "Priya Sharma", email: "priya@gmail.com", created: "2026-01-01", profile: {} };
  assert.equal(s.studentPhone(u), "");

  s.__lists.leads = [{
    id: "ld1",
    name: "Priya Sharma",
    email: "priya@gmail.com",
    phone: "9876543210",
    at: "2026-03-01T10:00:00.000Z",
    creatorEmail: "rrehann3377@gmail.com"
  }];
  const r = s.studentPhoneResolve(u);
  assert.equal(r.source, "crm_lead");
  assert.equal(r.phone, "+91 98765 43210");
});

test("most recent non-empty source wins; email match never crosses students", () => {
  const s = loadPhoneHelpers();
  const u = { name: "Aman", email: "aman@example.com", phone: "", profile: {}, created: "2026-01-01" };
  s.window.__bgAuthDirectory = {
    "aman@example.com": { phone: "9000011111", updatedAt: "2026-02-01T00:00:00.000Z" }
  };
  s.__lists.leads = [{
    id: "ld2",
    email: "aman@example.com",
    phone: "9811122233",
    at: "2026-04-01T00:00:00.000Z"
  }, {
    id: "ld3",
    email: "other@example.com",
    phone: "9999988888",
    at: "2026-05-01T00:00:00.000Z"
  }];
  const r = s.studentPhoneResolve(u);
  assert.equal(r.source, "crm_lead");
  assert.equal(r.phone, "+91 98111 22233");
  assert.notEqual(s.studentPhoneDigits(r.raw || r.phone).slice(-10), "9999988888");
});

test("name-only lead match only when unique and lead has no email", () => {
  const s = loadPhoneHelpers();
  const u = { name: "Rohit Das", email: "rohit@gmail.com", profile: {} };
  s.__lists.leads = [
    { id: "a", name: "Rohit Das", email: "", phone: "8800011111", at: "2026-01-01" },
    { id: "b", name: "Rohit Das", email: "", phone: "8800022222", at: "2026-02-01" }
  ];
  assert.equal(s.studentPhone(u), "", "ambiguous same-name leads must not apply");

  s.__lists.leads = [
    { id: "a", name: "Rohit Das", email: "", phone: "8800011111", at: "2026-01-01" }
  ];
  const r = s.studentPhoneResolve(u);
  assert.equal(r.source, "crm_lead_name");
  assert.equal(r.phone, "+91 88000 11111");
});

test("support whatsapp and order phone are valid fallbacks", () => {
  const s = loadPhoneHelpers();
  const u = { name: "Neha", email: "neha@bizmail.in", profile: {} };
  s.__lists.tickets = [{
    email: "neha@bizmail.in",
    whatsapp: "+91 90000 11122",
    at: "2026-03-10T00:00:00.000Z"
  }];
  assert.equal(s.studentPhoneResolve(u).source, "support");
  s.__lists.orders = [{
    email: "neha@bizmail.in",
    phone: "9000033333",
    at: "2026-04-10T00:00:00.000Z"
  }];
  assert.equal(s.studentPhoneResolve(u).source, "order");
});

test("leads API stores phones for staff and refuses signed-out callers", async () => {
  const env = { SALES: makeKv(), SESSION_SECRET: process.env.SESSION_SECRET };
  const anon = await leadsApi(ctx(env, "GET", "/api/catalog/leads"));
  assert.equal(anon.status, 401);

  const put = await leadsApi(ctx(env, "PUT", "/api/catalog/leads", {
    leads: [{
      id: "ld-crm-1",
      name: "Sana Qureshi",
      email: "sana.q@gmail.com",
      phone: "8899776655",
      creatorEmail: "rrehann3377@gmail.com",
      status: "NEW",
      at: "2026-03-01T00:00:00.000Z"
    }]
  }, { Cookie: cookie(staffCookie("bizgarh@gmail.com", "superadmin", true)) }));
  assert.equal(put.status, 200);
  const body = await put.json();
  assert.equal(body.leads[0].phone, "8899776655");

  const get = await leadsApi(ctx(env, "GET", "/api/catalog/leads", null, {
    Cookie: cookie(staffCookie("bizgarh@gmail.com", "superadmin", true))
  }));
  const listed = await get.json();
  assert.equal(listed.leads[0].email, "sana.q@gmail.com");
  assert.ok(env.SALES.store.get(LEADS_KV_KEY));
});

test("sanitizeLead drops saurabh test email; merge keeps newer phone", () => {
  assert.equal(sanitizeLead({ id: "x", email: "saurabh.rajak.9@gmail.com", phone: "1" }), null);
  const base = emptyLeadsDoc();
  const a = mergeLeadsDocs(base, {
    leads: [{ id: "1", email: "a@x.com", phone: "1111111111", at: "2026-01-01" }]
  }, "bizgarh@gmail.com");
  const b = mergeLeadsDocs(a, {
    leads: [{ id: "1", email: "a@x.com", phone: "", at: "2026-02-01" }]
  }, "bizgarh@gmail.com");
  assert.equal(b.leads[0].phone, "1111111111");
});

test("Control wires leads hydrate + multi-source studentPhone (desk290)", () => {
  const app = read("js/admin-app.js");
  assert.match(app, /function studentPhoneResolve/);
  assert.match(app, /crm_lead/);
  assert.match(app, /hydrateLeadsFromRemote/);
  assert.match(app, /from \$\{adEsc\(phoneSrcLabel\)\}/);
  const js = read("js/app.js");
  assert.match(js, /\/api\/catalog\/leads/);
  assert.match(js, /function hydrateLeadsFromRemote/);
  assert.match(js, /function scheduleLeadsPush/);
  const html = read("control.html");
  assert.match(html, /\/js\/admin-app\.js\?v=desk290/);
  assert.match(html, /\/js\/app\.js\?v=desk290/);
});
