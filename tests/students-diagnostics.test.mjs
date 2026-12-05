/**
 * Control Students diagnostics (desk288): Copy diagnostics JSON + Last known step.
 */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import "./cloudflare-sockets-loader.mjs";

const { onRequest: directoryApi } = await import("../functions/api/auth/directory.js");
const { registerAuthUser, updateAuthUserProfile } = await import("../functions/_shared/auth-users.js");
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

function loadStudentHelpers() {
  const src = read("js/admin-app.js");
  const start = src.indexOf("/** Mobile from profile.phone");
  const end = src.indexOf("function adProgHTML");
  assert.ok(start >= 0 && end > start, "helper block markers missing");
  const block = src.slice(start, end);
  const sandbox = {
    window: { __bgAuthDirectory: {}, __bgLearnerProgressMeta: {}, __bgLessonsOpened: {} },
    AdminCore: {
      session: () => ({ email: "bizgarh@gmail.com", role: "superadmin" }),
      assert() {},
      orders: () => [],
      payments: () => [],
      tickets: () => [],
      lessonsOpened: (email, courseId) => {
        const m = sandbox.window.__bgLessonsOpened || {};
        return Number((m[email] || {})[courseId] || 0);
      },
      learnerProgressMeta: (email, courseId) => {
        const m = sandbox.window.__bgLearnerProgressMeta || {};
        return (m[email] || {})[courseId] || { opened: {}, done: {}, doneIdx: {}, last: "" };
      },
      scope: { students: (rows) => rows },
      can: () => true
    },
    USERS_KEY: "users",
    ALL_ENROLL_KEY: "enrolls",
    readList: (key) => sandbox.__lists[key] || [],
    courseCompletion: (email, courseId) => {
      const p = (sandbox.__progress[email] || {})[courseId] || { pct: 0, done: 0, total: 6 };
      return p;
    },
    lessonsFor: (courseId) => sandbox.__lessons[courseId] || [],
    adTitle: (id) => sandbox.__titles[id] || id,
    studentPhone: null,
    console,
    Date,
    JSON,
    Math,
    String,
    Number,
    Array,
    Object,
    Boolean
  };
  sandbox.__lists = { users: [], enrolls: [] };
  sandbox.__progress = {};
  sandbox.__lessons = {};
  sandbox.__titles = {};
  // studentPhone is defined in the block — provide a stub only if extraction fails to include it
  vm.runInNewContext(
    block + `\n;this.studentPhone = studentPhone; this.studentLastKnownStep = studentLastKnownStep; this.buildStudentDiagnostics = buildStudentDiagnostics; this.studentCourseWatchHint = studentCourseWatchHint;`,
    sandbox
  );
  return sandbox;
}

test("Students UI exposes Copy diagnostics and Last known step", () => {
  const app = read("js/admin-app.js");
  assert.match(app, /function studentLastKnownStep/);
  assert.match(app, /function buildStudentDiagnostics/);
  assert.match(app, /function copyStudentDiagnostics/);
  assert.match(app, /data-copy-stu-diag/);
  assert.match(app, /Copy diagnostics/);
  assert.match(app, /ad-stu-last-step/);
  assert.match(app, /Last known step:/);
  assert.match(app, /Never opened player/);
  assert.match(app, /Watched \$\{bestPct\}%/);
  const core = read("js/admin-core.js");
  assert.match(core, /__bgLearnerProgressMeta/);
  assert.match(core, /AdminCore\.learnerProgressMeta\s*=/);
  assert.match(core, /__bgAuthDirectory/);
});

test("last known step + diagnostics JSON from existing desk data", () => {
  const s = loadStudentHelpers();
  s.__lists.users = [{
    email: "learner@example.com",
    name: "Learner",
    created: "2026-11-26T10:00:00.000Z",
    phone: "+919999999999",
    status: "active"
  }];
  s.__lists.enrolls = [];
  assert.equal(s.studentLastKnownStep("learner@example.com", []), "Signed up");

  s.__lists.enrolls = [{ email: "learner@example.com", courseId: "slingshot", at: "2026-11-27T10:00:00.000Z" }];
  s.__progress = { "learner@example.com": { slingshot: { pct: 0, done: 0, total: 6 } } };
  assert.equal(s.studentLastKnownStep("learner@example.com", s.__lists.enrolls), "Never opened player");

  s.window.__bgLearnerProgressMeta = {
    "learner@example.com": {
      slingshot: {
        opened: { "les-1": "2026-11-28T08:00:00.000Z" },
        done: {},
        doneIdx: {},
        last: "2026-11-28T08:00:00.000Z"
      }
    }
  };
  s.window.__bgLessonsOpened = { "learner@example.com": { slingshot: 1 } };
  s.__lessons = { slingshot: [{ id: "les-1", title: "Introduction" }] };
  assert.equal(
    s.studentLastKnownStep("learner@example.com", s.__lists.enrolls),
    "Opened lesson Introduction"
  );

  s.__progress = { "learner@example.com": { slingshot: { pct: 33, done: 2, total: 6 } } };
  assert.equal(s.studentLastKnownStep("learner@example.com", s.__lists.enrolls), "Watched 33%");

  s.AdminCore.orders = () => [{
    id: "ord_1", email: "learner@example.com", courseId: "slingshot", status: "PAID", net: 449, at: "2026-11-27T10:05:00.000Z"
  }];
  s.AdminCore.tickets = () => [{
    id: "tk_1", email: "learner@example.com", status: "OPEN", at: "2026-11-29T12:00:00.000Z", body: "Video not playing"
  }];
  const diag = s.buildStudentDiagnostics("learner@example.com");
  assert.equal(diag.email, "learner@example.com");
  assert.equal(diag.phone, "+919999999999");
  assert.equal(diag.lastKnownStep, "Watched 33%");
  assert.equal(diag.enrollments.length, 1);
  assert.equal(diag.enrollments[0].progressPct, 33);
  assert.equal(diag.enrollments[0].order.status, "PAID");
  assert.equal(diag.openSupportTickets.length, 1);
  assert.equal(diag.openSupportTickets[0].id, "tk_1");
});

test("auth directory returns createdAt/providers for staff diagnostics", async () => {
  const env = { SALES: makeKv(), SESSION_SECRET: process.env.SESSION_SECRET };
  await registerAuthUser({
    env,
    email: "diag@example.com",
    password: "secret12",
    name: "Diag User",
    phone: ""
  });
  await updateAuthUserProfile({
    env,
    email: "diag@example.com",
    phone: "9876501234"
  });
  const staff = await directoryApi(ctx(env, "GET", "/api/auth/directory", null, {
    Cookie: cookie(staffCookie("bizgarh@gmail.com", "superadmin", true))
  }));
  assert.equal(staff.status, 200);
  const dir = await staff.json();
  const row = dir.users["diag@example.com"];
  assert.equal(row.phone, "9876501234");
  assert.ok(Array.isArray(row.providers));
  assert.ok(row.createdAt);
  assert.ok("emailVerified" in row);
  assert.ok("updatedAt" in row);
});
