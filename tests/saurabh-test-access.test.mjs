import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import "./cloudflare-sockets-loader.mjs";

import {
  COMMERCE_KV_KEY,
  TEST_ACCESS_EMAILS,
  appendCommerceSale,
  catalogCourseIdsForTestAccess,
  dedupeCommissions,
  dedupeOrders,
  dedupePayments,
  importDigestsIntoCommerce,
  isPaidOrder,
  isTestAccessEmail,
  learnerCountsFromDoc,
  mergeCommerceDocs,
  normalizeCommerceDoc,
  readCommerceDoc,
  summarizeSales
} from "../functions/_shared/commerce.js";
import { CATALOG_KV_KEY } from "../functions/_shared/catalog.js";
import { onRequest as commerceOnRequest } from "../functions/api/catalog/commerce.js";
import { learnerCookie } from "../functions/_shared/session.js";

const { recordCreatorSale } = await import("../functions/_shared/digest.js");

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..");

const TEST_EMAIL = "saurabh.rajak.9@gmail.com";
const TEST_EMAIL_MIXED = "Saurabh.Rajak.9@Gmail.com";

const listed = TEST_ACCESS_EMAILS.size;
test("desk410: saurabh.rajak.9@gmail.com is an ordinary learner now", () => {
  assert.equal(listed, 0);
  const src = fs.readFileSync(path.join(REPO_ROOT, "js/app.js"), "utf8");
  assert.match(src, /const TEST_ACCESS_EMAILS = \[\];/);
  const fn = src.match(/^function rebuildEnrolledForCurrentUser\(\) \{[\s\S]*?^\}/m)[0];
  const run = (mail, unlocked, ledger) => {
    const ctx = {
      ENROLL_KEY: "e", ALL_ENROLL_KEY: "all", COURSE_ACCESS_REVOKED: [TEST_EMAIL], out: unlocked,
      normEmail: (e) => String(e || "").trim().toLowerCase(),
      getUser: () => ({ email: mail }),
      isTestAccessEmail: () => false,
      isCourseAccessGrantAllEmail: () => false,
      readList: () => ledger,
      localStorage: { getItem: () => JSON.stringify(unlocked) }
    };
    ctx.setEnrolled = (ids) => { ctx.out = ids; };
    vm.createContext(ctx);
    vm.runInContext(fn + "\nrebuildEnrolledForCurrentUser();", ctx);
    return Array.from(ctx.out);
  };
  const bought = [{ email: TEST_EMAIL, courseId: "bought" }];
  assert.deepEqual(run(TEST_EMAIL_MIXED, ["slingshot"], []), [], "old unlocks are dropped");
  assert.deepEqual(run(TEST_EMAIL_MIXED, ["slingshot"], bought), ["bought"], "a course they buy stays");
  assert.deepEqual(run("other@gmail.com", ["slingshot"], []), ["slingshot"], "nobody else loses anything");
});

// The tests below check the unlock-all mechanism itself, for whoever is put on the list.
TEST_ACCESS_EMAILS.add(TEST_EMAIL);

function createMemoryKv(initial = {}) {
  const store = new Map(Object.entries(initial));
  const puts = [];
  return {
    puts,
    store,
    async get(key) {
      return store.has(key) ? store.get(key) : null;
    },
    async put(key, value) {
      puts.push({ key, value });
      store.set(key, String(value));
    },
    async list({ prefix = "" } = {}) {
      const keys = [];
      for (const name of store.keys()) {
        if (!prefix || name.startsWith(prefix)) keys.push({ name });
      }
      return { keys, list_complete: true };
    }
  };
}

function makeBaseCommerceFixture() {
  const now = new Date().toISOString();
  return {
    version: 1,
    updatedAt: now,
    updatedBy: "admin@bizgarh.in",
    orders: [
      { id: "ord-real-1", email: "buyer1@gmail.com", name: "Buyer One", courseId: "slingshot", amount: 449, net: 449, status: "PAID", creatorEmail: "rrehann3377@gmail.com", tx: "pay_Real1", at: now },
      { id: "ord-real-2", email: "buyer2@gmail.com", name: "Buyer Two", courseId: "c-future-1", amount: 999, net: 999, status: "PAID", creatorEmail: "rrehann3377@gmail.com", tx: "pay_Real2", at: now },
      { id: "ord-test-1", email: TEST_EMAIL_MIXED, name: "Saurabh Test", courseId: "slingshot", amount: 449, net: 449, status: "PAID", creatorEmail: "rrehann3377@gmail.com", tx: "pay_Test1", at: now }
    ],
    payments: [
      { id: "pay-real-1", orderId: "ord-real-1", email: "buyer1@gmail.com", amount: 449, status: "SUCCESS", tx: "pay_Real1", at: now },
      { id: "pay-test-1", orderId: "ord-test-1", email: TEST_EMAIL, amount: 449, status: "SUCCESS", tx: "pay_Test1", at: now }
    ],
    enrolls: [
      { email: "buyer1@gmail.com", name: "Buyer One", courseId: "slingshot", at: now },
      { email: "buyer2@gmail.com", name: "Buyer Two", courseId: "c-future-1", at: now },
      { email: TEST_EMAIL_MIXED, name: "Saurabh Test", courseId: "slingshot", at: now },
      { email: TEST_EMAIL, name: "Saurabh Test", courseId: "c-future-1", at: now }
    ],
    refunds: [
      { id: "rf-test-1", orderId: "ord-test-1", email: TEST_EMAIL, courseId: "slingshot", amount: 449, at: now }
    ],
    commissions: [
      { id: "cm-real-1", creatorEmail: "rrehann3377@gmail.com", studentEmail: "buyer1@gmail.com", courseId: "slingshot", orderId: "ord-real-1", final: 150, status: "PENDING", created: now },
      { id: "cm-real-2", creatorEmail: "rrehann3377@gmail.com", studentEmail: "buyer2@gmail.com", courseId: "c-future-1", orderId: "ord-real-2", final: 300, status: "PENDING", created: now },
      { id: "cm-test-1", creatorEmail: "rrehann3377@gmail.com", studentEmail: TEST_EMAIL_MIXED, courseId: "slingshot", orderId: "ord-test-1", final: 150, status: "PENDING", created: now }
    ],
    users: [
      { email: "buyer1@gmail.com", name: "Buyer One", created: now },
      { email: "buyer2@gmail.com", name: "Buyer Two", created: now },
      { email: TEST_EMAIL_MIXED, name: "Saurabh Test", created: now }
    ],
    payouts: []
  };
}

function makeLocalStorage(seed = {}) {
  const map = new Map(Object.entries(seed));
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: (k) => { map.delete(k); },
    get length() { return map.size; },
    key: (i) => Array.from(map.keys())[i] || null
  };
}

function loadAdminAndCourseEnv(fixture, session) {
  const storage = makeLocalStorage({
    tradeshalaStaffSession: JSON.stringify(session),
    tradeshalaStaff: JSON.stringify([
      { email: "admin@bizgarh.in", name: "Owner", role: "owner", status: "active" },
      { email: "rrehann3377@gmail.com", name: "Rehan Khan", role: "subadmin", status: "active", creatorEnabled: true, referralCode: "REHAN", creatorId: "CR-REHAN", commission: { type: "fixed", newSale: 150, renewal: 150 } }
    ]),
    tradeshalaOrders: JSON.stringify(fixture.orders || []),
    tradeshalaPayments: JSON.stringify(fixture.payments || []),
    tradeshalaRefunds: JSON.stringify(fixture.refunds || []),
    tradeshalaCommissions: JSON.stringify(fixture.commissions || []),
    tradeshalaAllEnrolls: JSON.stringify(fixture.enrolls || []),
    tradeshalaUsers: JSON.stringify(fixture.users || []),
    tradeshalaPayouts: JSON.stringify(fixture.payouts || []),
    tradeshalaReferrals: "[]",
    controlDemoCommercePurgedV1: "1",
    crmDemoFillPurgedV2: "1"
  });
  const courses = [
    { id: "slingshot", title: "Slingshot", price: 449, instructor: "Rehan Khan", ownerEmail: "rrehann3377@gmail.com" },
    { id: "c-future-1", title: "Future Strategy Lab", price: 999, instructor: "Rehan Khan", ownerEmail: "rrehann3377@gmail.com" }
  ];
  const ctx = {
    console, Date, Math, JSON, Set, Map, Array, Object, Number, String, Boolean, RegExp, Intl, Error,
    localStorage: storage,
    navigator: { userAgent: "node-test" },
    location: { href: "https://www.bizgarh.com/control", origin: "https://www.bizgarh.com", pathname: "/control", search: "" },
    document: { querySelector: () => null, querySelectorAll: () => [], getElementById: () => null, addEventListener: () => {} },
    USERS_KEY: "tradeshalaUsers",
    ALL_ENROLL_KEY: "tradeshalaAllEnrolls",
    STAFF_KEY: "tradeshalaStaff",
    PAYOUT_KEY: "tradeshalaPayouts",
    REFERRAL_KEY: "tradeshalaReferrals",
    isSuperAdminEmail: (e) => ["rajulchhira1@gmail.com", "bizgarh@gmail.com"].includes(String(e || "").toLowerCase()),
    isTestAccessEmail: (e) => String(e || "").trim().toLowerCase() === TEST_EMAIL,
    readList: (k) => { try { return JSON.parse(storage.getItem(k) || "[]"); } catch { return []; } },
    writeList: (k, v) => { storage.setItem(k, JSON.stringify(v)); },
    getStaffSession: () => { try { return JSON.parse(storage.getItem("tradeshalaStaffSession") || "null"); } catch { return null; } },
    clearStaffSession: () => storage.removeItem("tradeshalaStaffSession"),
    staffList: () => { try { return JSON.parse(storage.getItem("tradeshalaStaff") || "[]"); } catch { return []; } },
    allCourses: () => courses,
    ownerEmailOf: (c) => c.ownerEmail || "",
    courseCompletion: () => ({ pct: 0, done: 0, total: 4, cert: false }),
    ratingStats: () => ({ avg: "4.9", count: 0 }),
    payouts: () => { try { return JSON.parse(storage.getItem("tradeshalaPayouts") || "[]"); } catch { return []; } },
    referrals: () => [],
    affiliates: () => [],
    scheduleCommercePush: () => {},
    scheduleStaffPush: () => {}
  };
  ctx.window = ctx;
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(REPO_ROOT, "js/admin-core.js"), "utf8"), ctx, { filename: "js/admin-core.js" });
  vm.runInContext(fs.readFileSync(path.join(REPO_ROOT, "js/admin-course.js"), "utf8") + "\nwindow.CourseAdmin = CourseAdmin;", ctx, { filename: "js/admin-course.js" });
  return { ctx, courses };
}

test("backend commerce.js excludes saurabh.rajak.9@gmail.com from all counts, ledgers, sales, and KV writes", async () => {
  assert.equal(isTestAccessEmail(TEST_EMAIL), true);
  assert.equal(isTestAccessEmail(TEST_EMAIL_MIXED), true);
  assert.equal(isTestAccessEmail("buyer1@gmail.com"), false);

  const fixture = makeBaseCommerceFixture();

  // isPaidOrder must always reject saurabh.rajak.9@gmail.com
  assert.equal(isPaidOrder(fixture.orders[2]), false);
  assert.equal(isPaidOrder(fixture.orders[0]), true);

  // learnerCountsFromDoc must ignore saurabh.rajak.9@gmail.com in both orders and enrolls
  const counts = learnerCountsFromDoc(fixture);
  assert.deepEqual(counts.counts, { slingshot: 1, "c-future-1": 1 });
  assert.equal(counts.totalLearners, 2);

  // dedupeOrders / dedupeCommissions / dedupePayments strip test access rows
  const dOrders = dedupeOrders(fixture.orders);
  assert.equal(dOrders.length, 2);
  assert.equal(dOrders.some((o) => o.email.toLowerCase() === TEST_EMAIL), false);

  const dComms = dedupeCommissions(fixture.commissions, dOrders);
  assert.equal(dComms.length, 2);
  assert.equal(dComms.some((c) => c.studentEmail.toLowerCase() === TEST_EMAIL), false);

  const dPays = dedupePayments(fixture.payments, dOrders);
  assert.equal(dPays.length, 1);

  // summarizeSales reports 0 contribution from saurabh.rajak.9@gmail.com
  const summary = summarizeSales(fixture);
  assert.equal(summary.salesCount, 2);
  assert.equal(summary.uniqueBuyers, 2);
  assert.equal(summary.revenue, 449 + 999);
  assert.equal(summary.commissionCount, 2);
  assert.equal(summary.commissionTotal, 450);

  // normalizeCommerceDoc & mergeCommerceDocs & readCommerceDoc strip all test rows
  const norm = normalizeCommerceDoc(fixture, "admin@bizgarh.in");
  assert.equal(norm.orders.length, 2);
  assert.equal(norm.payments.length, 1);
  assert.equal(norm.enrolls.length, 2);
  assert.equal(norm.refunds.length, 0);
  assert.equal(norm.commissions.length, 2);
  assert.equal(norm.users.length, 2);

  const merged = mergeCommerceDocs(norm, fixture, "admin@bizgarh.in");
  assert.equal(merged.enrolls.some((e) => e.email === TEST_EMAIL), false);
  assert.equal(merged.users.some((u) => u.email === TEST_EMAIL), false);

  const kv = createMemoryKv({ [COMMERCE_KV_KEY]: JSON.stringify(fixture) });
  const env = { SALES: kv };
  const readRes = await readCommerceDoc(env);
  assert.equal(readRes.ok, true);
  assert.equal(readRes.doc.orders.length, 2);
  assert.equal(readRes.doc.enrolls.length, 2);
  assert.equal(readRes.doc.users.length, 2);

  // appendCommerceSale and recordCreatorSale MUST NOT write to KV for saurabh.rajak.9@gmail.com
  const beforePuts = kv.puts.length;
  const appended = await appendCommerceSale(env, {
    studentEmail: TEST_EMAIL_MIXED,
    studentName: "Saurabh",
    courseId: "slingshot",
    amount: 449,
    creatorEmail: "rrehann3377@gmail.com"
  });
  assert.equal(appended, null);

  const digestRec = await recordCreatorSale(env, {
    creatorEmail: "rrehann3377@gmail.com",
    creatorName: "Rehan Khan",
    studentEmail: TEST_EMAIL_MIXED,
    courseId: "slingshot",
    title: "Slingshot",
    amount: 449
  });
  assert.equal(digestRec, null);
  assert.equal(kv.puts.length, beforePuts, "zero KV writes performed for test access email");

  // importDigestsIntoCommerce ignores any sale: key for saurabh.rajak.9@gmail.com
  const day = "2026-12-03";
  const digestKv = createMemoryKv({
    [COMMERCE_KV_KEY]: JSON.stringify(norm),
    [`digest:${day}:rrehann3377@gmail.com`]: JSON.stringify({
      date: day,
      creatorEmail: "rrehann3377@gmail.com",
      sales: 1,
      gross: 449,
      earning: 150,
      courses: { slingshot: { title: "Slingshot", sales: 1, earning: 150 } }
    }),
    [`sale:${day}:${TEST_EMAIL}:slingshot`]: "1"
  });
  const imported = await importDigestsIntoCommerce({ SALES: digestKv }, { forceScan: true, persistSummary: false });
  assert.equal(imported.imported, 0);
  assert.equal(imported.doc.orders.some((o) => o.email === TEST_EMAIL), false);
});

test("POST /api/catalog/commerce gives saurabh.rajak.9@gmail.com all KV catalog courses in my_enrolls without KV writes or count pollution", async () => {
  const fixture = makeBaseCommerceFixture();
  const catalogDoc = {
    version: 1,
    edits: {
      slingshot: { title: "Slingshot" },
      "c-edited-live": { title: "Edited Live Course" },
      "c-deleted-course": { title: "Deleted Course", deleted: true },
      breakout: { title: "Retired Demo" }
    },
    extras: [
      { id: "c-future-1", title: "Future Strategy Lab" },
      { id: "c-future-2", title: "Options Mastery 2027" },
      { id: "c-extra-deleted", title: "Removed", deleted: true }
    ],
    hidden: []
  };

  assert.deepEqual(
    new Set(catalogCourseIdsForTestAccess(catalogDoc)),
    new Set(["slingshot", "c-edited-live", "c-future-1", "c-future-2"])
  );

  const kv = createMemoryKv({
    [COMMERCE_KV_KEY]: JSON.stringify(fixture),
    [CATALOG_KV_KEY]: JSON.stringify(catalogDoc)
  });
  process.env.SESSION_SECRET = process.env.SESSION_SECRET || "test-session-secret-0123456789";
  const env = { SALES: kv, SESSION_SECRET: process.env.SESSION_SECRET };
  // my_enrolls needs the signed learner session for that email.
  const sessionCookie = learnerCookie(TEST_EMAIL_MIXED).split(";")[0];
  const makeReq = (body) => ({
    request: new Request("https://www.bizgarh.com/api/catalog/commerce", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: "https://www.bizgarh.com",
        Cookie: sessionCookie
      },
      body: JSON.stringify(body)
    }),
    env
  });

  // 1) my_enrolls returns ALL current + future non-deleted catalog courses
  const myRes = await commerceOnRequest(makeReq({ action: "my_enrolls", email: TEST_EMAIL_MIXED }));
  assert.equal(myRes.status, 200);
  const myData = await myRes.json();
  assert.equal(myData.ok, true);
  assert.equal(myData.grantAll, true);
  assert.equal(myData.source, "test_access");
  assert.deepEqual(
    new Set(myData.courseIds),
    new Set(["slingshot", "c-edited-live", "c-future-1", "c-future-2"])
  );
  assert.equal(kv.puts.length, 0, "my_enrolls for test access performs zero KV writes");

  // 2) learner_counts excludes saurabh.rajak.9@gmail.com completely
  const countRes = await commerceOnRequest(makeReq({ action: "learner_counts" }));
  assert.equal(countRes.status, 200);
  const countData = await countRes.json();
  assert.equal(countData.ok, true);
  assert.deepEqual(countData.counts, { slingshot: 1, "c-future-1": 1 });
  assert.equal(countData.totalLearners, 2);

  // 3) sale beacon for saurabh.rajak.9@gmail.com is cleanly skipped with zero KV writes
  const saleRes = await commerceOnRequest(makeReq({
    sale: { email: TEST_EMAIL_MIXED, courseId: "slingshot", amount: 449 }
  }));
  assert.equal(saleRes.status, 200);
  const saleData = await saleRes.json();
  assert.equal(saleData.ok, true);
  assert.equal(saleData.appended, false);
  assert.equal(saleData.skipped, "test_access");
  assert.equal(kv.puts.length, 0);
});

test("Control (AdminCore + CourseAdmin) and Creator CRM exclude saurabh.rajak.9@gmail.com from KPIs, Students, Orders, and Commissions", () => {
  const fixture = makeBaseCommerceFixture();
  const { ctx: ownerCtx, courses } = loadAdminAndCourseEnv(fixture, { email: "admin@bizgarh.in", role: "owner" });

  const kpi = ownerCtx.AdminCore.kpis("all");
  assert.equal(kpi.students, 2, "Control KPI students excludes saurabh.rajak.9@gmail.com");
  assert.equal(kpi.orders, 2, "Control KPI orders excludes saurabh.rajak.9@gmail.com");
  assert.equal(kpi.revenue, 449 + 999, "Control KPI revenue excludes saurabh.rajak.9@gmail.com");
  assert.equal(kpi.pendingCommission, 450, "Control pending commission excludes saurabh.rajak.9@gmail.com");
  assert.equal(kpi.refunds, 0, "Control refunds excludes saurabh.rajak.9@gmail.com");

  assert.equal(ownerCtx.AdminCore.scope.students(fixture.users).length, 2);
  assert.equal(ownerCtx.AdminCore.scope.enrolls(fixture.enrolls).length, 2);
  assert.equal(ownerCtx.AdminCore.scope.orders(fixture.orders).length, 2);
  assert.equal(ownerCtx.AdminCore.scope.commissions(fixture.commissions).length, 2);

  // Course Students view excludes saurabh.rajak.9@gmail.com
  const slingshotStudents = ownerCtx.CourseAdmin.courseStudents(courses[0]);
  assert.equal(slingshotStudents.length, 1);
  assert.equal(slingshotStudents[0].email, "buyer1@gmail.com");

  // Creator CRM summary for Rehan excludes saurabh.rajak.9@gmail.com
  const rehanCtx = loadAdminAndCourseEnv(fixture, { email: "rrehann3377@gmail.com", role: "subadmin", creatorEnabled: true }).ctx;
  const crmSum = rehanCtx.AdminCore.salesSummary({
    creatorEmail: "rehan@bizgarh.in",
    courseIds: ["slingshot", "c-future-1"],
    range: "all"
  });
  assert.equal(crmSum.salesCount, 2);
  assert.equal(crmSum.uniqueBuyers, 2);
  assert.equal(crmSum.revenue, 449 + 999);
  assert.equal(crmSum.commissionCount, 2);
  assert.equal(crmSum.commissionTotal, 450);

  // Verify js/creator-crm.js explicitly guards saurabh.rajak.9@gmail.com even standalone
  const crmSrc = fs.readFileSync(path.join(REPO_ROOT, "js/creator-crm.js"), "utf8");
  assert.match(crmSrc, /saurabh\.rajak\.9@gmail\.com/);
});

test("frontend app.js + drm.js unlock every current & future course for saurabh.rajak.9@gmail.com without writing ALL_ENROLL_KEY or leaking after user switch", () => {
  const appSrc = fs.readFileSync(path.join(REPO_ROOT, "js/app.js"), "utf8");
  const drmSrc = fs.readFileSync(path.join(REPO_ROOT, "js/drm.js"), "utf8");

  // Extract and run the real helper functions from js/app.js & canAccess from js/drm.js in a clean VM
  const storage = makeLocalStorage({
    tradeshalaUser: JSON.stringify({ name: "Saurabh", email: TEST_EMAIL_MIXED }),
    tradeshalaAllEnrolls: JSON.stringify([
      { email: "buyer1@gmail.com", name: "Buyer One", courseId: "slingshot", at: "2026-12-01T10:00:00.000Z" }
    ]),
    tradeshalaLearnerCountsV1: JSON.stringify({ counts: { slingshot: 1 }, totalLearners: 1, updatedAt: "2026-12-01T10:00:00.000Z" })
  });

  const liveCourses = [
    { id: "slingshot", title: "Slingshot", price: 449, instructor: "Rehan Khan" },
    { id: "c-future-999", title: "Brand New Future Course", price: 1499, instructor: "Rehan Khan" }
  ];

  // Verify exact wiring in js/app.js source
  assert.match(appSrc, /localStorage\.removeItem\(ENROLL_KEY\);/);

  // Build isolated harness loading the real grant/unlock/ledger helpers from js/app.js
  const grabFn = (src, name) => {
    const re = new RegExp(`^function ${name}\\([^)]*\\) \\{[\\s\\S]*?^\\}`, "m");
    const m = src.match(re);
    if (m) return m[0];
    // Handle single-line functions like `function getUser() { ... }`
    const single = new RegExp(`^function ${name}\\([^)]*\\) \\{[^\\n]*\\}`, "m");
    const ms = src.match(single);
    assert.ok(ms, `found function ${name}`);
    return ms[0];
  };

  const snippet = [
    'const USER_KEY = "tradeshalaUser";',
    'const ENROLL_KEY = "tradeshalaEnroll";',
    'const ALL_ENROLL_KEY = "tradeshalaAllEnrolls";',
    'const USERS_KEY = "tradeshalaUsers";',
    'const LEARNER_COUNTS_KEY = "tradeshalaLearnerCountsV1";',
    'let __learnerCounts = null;',
    'let __learnerCountsHydrated = true;',
    'const SUPER_ADMINS = [{ email: "rajulchhira1@gmail.com", name: "Rajul" }, { email: "bizgarh@gmail.com", name: "Bizgarh" }];',
    'const COURSE_ACCESS_GRANT_ALL = [{ email: "bizgarh@gmail.com", name: "Bizgarh" }];',
    'const TEST_ACCESS_EMAILS = ["saurabh.rajak.9@gmail.com"];',
    'const COURSE_ACCESS_REVOKED = [];',
    grabFn(appSrc, "normEmail"),
    grabFn(appSrc, "isTestAccessEmail"),
    grabFn(appSrc, "isCourseAccessGrantAllEmail"),
    grabFn(appSrc, "allCatalogCourseIdsForGrant"),
    grabFn(appSrc, "rebuildEnrolledForCurrentUser"),
    grabFn(appSrc, "ensureCourseAccessGrants"),
    grabFn(appSrc, "courseOwnedForPage"),
    grabFn(appSrc, "getUser"),
    grabFn(appSrc, "setUser"),
    grabFn(appSrc, "enrolled"),
    grabFn(appSrc, "setEnrolled"),
    grabFn(appSrc, "isEnrolled"),
    grabFn(appSrc, "readList"),
    grabFn(appSrc, "writeList"),
    grabFn(appSrc, "saveJson"),
    grabFn(appSrc, "isQuotaError"),
    grabFn(appSrc, "getLearnerCountsDoc"),
    grabFn(appSrc, "setLearnerCountsDoc"),
    grabFn(appSrc, "bumpLearnerCountLocal"),
    grabFn(appSrc, "logEnroll"),
    grabFn(appSrc, "ownedCourses"),
    grabFn(drmSrc, "canAccess")
  ].join("\n");

  const ctx = {
    console, Date, Math, JSON, Set, Map, Array, Object, Number, String, Boolean, URLSearchParams,
    localStorage: storage,
    location: { search: "" },
    COURSES: liveCourses,
    allCourses: () => liveCourses,
    staffCoursePreview: () => "",
    courseCompletion: () => ({ pct: 0, cert: false }),
    resumeFor: () => ({ i: 0, done: 0 }),
    isAdminPage: () => false,
    scheduleCommercePush: () => { throw new Error("must not schedule KV push for test access email"); }
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(snippet, ctx, { filename: "saurabh-access-harness.js" });

  // 1) All current + future courses unlocked immediately
  assert.equal(ctx.isTestAccessEmail(TEST_EMAIL_MIXED), true);
  assert.equal(ctx.isEnrolled("slingshot"), true);
  assert.equal(ctx.isEnrolled("c-future-999"), true);
  assert.equal(ctx.isEnrolled("c-unlisted-future-2028"), true, "future course ID unlocks automatically");
  assert.equal(ctx.courseOwnedForPage(liveCourses[0]), true);
  assert.equal(ctx.courseOwnedForPage(liveCourses[1]), true);
  assert.equal(ctx.canAccess(liveCourses[0]), true, "VdoCipher DRM canAccess unlocked for slingshot");
  assert.equal(ctx.canAccess(liveCourses[1]), true, "VdoCipher DRM canAccess unlocked for future course");

  // 2) Visible in My Courses (ownedCourses)
  const mine = ctx.ownedCourses(TEST_EMAIL_MIXED);
  assert.deepEqual(mine.map((x) => x.c.id), ["slingshot", "c-future-999"]);

  // 3) ensureCourseAccessGrants + logEnroll + bumpLearnerCountLocal do NOT pollute ALL_ENROLL_KEY or counts
  ctx.ensureCourseAccessGrants();
  ctx.logEnroll("slingshot");
  ctx.logEnroll("c-future-999");
  ctx.bumpLearnerCountLocal("slingshot", TEST_EMAIL_MIXED);

  const ledger = JSON.parse(storage.getItem("tradeshalaAllEnrolls"));
  assert.equal(ledger.length, 1);
  assert.equal(ledger.some((e) => e.email.toLowerCase() === TEST_EMAIL), false);
  assert.equal(ctx.getLearnerCountsDoc().counts.slingshot, 1);
  assert.equal(ctx.getLearnerCountsDoc().totalLearners, 1);

  // 4) Switching to a normal user clears ENROLL_KEY so test unlocks never leak
  ctx.setUser({ name: "Other Learner", email: "other@gmail.com" });
  assert.deepEqual(ctx.enrolled(), []);
  assert.equal(ctx.isEnrolled("slingshot"), false);
  assert.equal(ctx.canAccess(liveCourses[0]), false);
});
