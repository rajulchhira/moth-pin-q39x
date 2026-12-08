/**
 * desk300/desk303: team hide-count emails (rajul, bizgarh, anandbasu) —
 * hidden from Control/CRM counts & lists via shared HIDDEN_COUNT_EMAILS.
 * Data stays in KV; login / unlock paths unchanged (not TEST_ACCESS).
 * Manual source:"grant" enrolls for hidden emails must not inflate counts.
 */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

import {
  HIDDEN_COUNT_EMAILS,
  TEST_ACCESS_EMAILS,
  isHiddenCountEmail,
  isTestAccessEmail,
  isExcludedLearnerEmail,
  isPaidOrder,
  learnerCountsFromDoc,
  normalizeCommerceDoc,
  summarizeSales
} from "../functions/_shared/commerce.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..");
const read = (rel) => fs.readFileSync(path.join(REPO_ROOT, rel), "utf8");

const TEAM = ["rajulchhira1@gmail.com", "bizgarh@gmail.com"];
const ANAND = "anandbasu.official@gmail.com";

test("shared HIDDEN_COUNT_EMAILS covers team + saurabh + anandbasu; TEST_ACCESS stays unlock-all subset only", () => {
  assert.equal(HIDDEN_COUNT_EMAILS.has("rajulchhira1@gmail.com"), true);
  assert.equal(HIDDEN_COUNT_EMAILS.has("bizgarh@gmail.com"), true);
  assert.equal(HIDDEN_COUNT_EMAILS.has("saurabh.rajak.9@gmail.com"), true);
  assert.equal(HIDDEN_COUNT_EMAILS.has(ANAND), true);
  assert.equal(TEST_ACCESS_EMAILS.has("saurabh.rajak.9@gmail.com"), true);
  assert.equal(TEST_ACCESS_EMAILS.has("rajulchhira1@gmail.com"), false);
  assert.equal(TEST_ACCESS_EMAILS.has("bizgarh@gmail.com"), false);
  assert.equal(TEST_ACCESS_EMAILS.has(ANAND), false);

  assert.equal(isHiddenCountEmail("RajulChhira1@Gmail.com"), true);
  assert.equal(isHiddenCountEmail("Bizgarh@Gmail.com"), true);
  assert.equal(isHiddenCountEmail("AnandBasu.Official@Gmail.com"), true);
  assert.equal(isTestAccessEmail("bizgarh@gmail.com"), false);
  assert.equal(isTestAccessEmail(ANAND), false);
  assert.equal(isExcludedLearnerEmail("rajulchhira1@gmail.com"), true);
  assert.equal(isExcludedLearnerEmail(ANAND), true);
  assert.equal(isExcludedLearnerEmail("buyer@example.com"), false);
});

test("backend counts/lists hide team emails but normalizeCommerceDoc keeps their KV rows", () => {
  const now = new Date().toISOString();
  const doc = {
    orders: [
      { id: "ord-real", email: "buyer@example.com", name: "Buyer", courseId: "slingshot", amount: 449, net: 449, status: "PAID", creatorEmail: "rrehann3377@gmail.com", tx: "pay_Real", at: now },
      { id: "ord-biz", email: "Bizgarh@Gmail.com", name: "Bizgarh", courseId: "slingshot", amount: 449, net: 449, status: "PAID", creatorEmail: "rrehann3377@gmail.com", tx: "pay_Biz", at: now },
      { id: "ord-rajul", email: "rajulchhira1@gmail.com", name: "Rajul", courseId: "slingshot", amount: 999, net: 999, status: "PAID", creatorEmail: "rrehann3377@gmail.com", tx: "pay_Raj", at: now },
      { id: "ord-anand", email: "AnandBasu.Official@Gmail.com", name: "Anand", courseId: "slingshot", amount: 449, net: 449, status: "PAID", creatorEmail: "rrehann3377@gmail.com", tx: "pay_Anand", at: now }
    ],
    commissions: [
      { id: "cm-real", creatorEmail: "rrehann3377@gmail.com", studentEmail: "buyer@example.com", courseId: "slingshot", orderId: "ord-real", final: 225, status: "PENDING", created: now },
      { id: "cm-biz", creatorEmail: "rrehann3377@gmail.com", studentEmail: "bizgarh@gmail.com", courseId: "slingshot", orderId: "ord-biz", final: 90, status: "PENDING", created: now },
      { id: "cm-anand", creatorEmail: "rrehann3377@gmail.com", studentEmail: ANAND, courseId: "slingshot", orderId: "ord-anand", final: 90, status: "PENDING", created: now }
    ],
    enrolls: [
      { email: "buyer@example.com", name: "Buyer", courseId: "slingshot", at: now },
      { email: "bizgarh@gmail.com", name: "Bizgarh", courseId: "slingshot", at: now },
      { email: "rajulchhira1@gmail.com", name: "Rajul", courseId: "slingshot", at: now },
      { email: ANAND, name: "Anand", courseId: "slingshot", at: now }
    ],
    users: [
      { email: "buyer@example.com", name: "Buyer", created: now },
      { email: "bizgarh@gmail.com", name: "Bizgarh", created: now },
      { email: "rajulchhira1@gmail.com", name: "Rajul", created: now },
      { email: ANAND, name: "Anand", created: now }
    ],
    payments: [],
    refunds: [],
    payouts: []
  };

  const norm = normalizeCommerceDoc(doc, "admin@bizgarh.in");
  assert.equal(norm.orders.length, 4, "team/anand rows stay in normalized commerce doc (not deleted)");
  assert.equal(norm.enrolls.some((e) => e.email === "bizgarh@gmail.com"), true);
  assert.equal(norm.users.some((u) => u.email === "rajulchhira1@gmail.com"), true);
  assert.equal(norm.enrolls.some((e) => e.email === ANAND), true);

  const summary = summarizeSales(norm);
  assert.equal(summary.salesCount, 1);
  assert.equal(summary.revenue, 449);
  assert.equal(summary.uniqueBuyers, 1);
  assert.equal(summary.commissionCount, 1);
  assert.equal(summary.commissionTotal, 225);

  const counts = learnerCountsFromDoc(norm);
  assert.equal(counts.totalLearners, 1);
  assert.equal(counts.counts.slingshot, 1);

  assert.equal(isPaidOrder(norm.orders.find((o) => o.email === "bizgarh@gmail.com")), false);
  assert.equal(isPaidOrder(norm.orders.find((o) => o.email === "rajulchhira1@gmail.com")), false);
  assert.equal(isPaidOrder(norm.orders.find((o) => o.email === ANAND)), false);
  assert.equal(isPaidOrder(norm.orders.find((o) => o.email === "buyer@example.com")), true);
});

test("grant enrolls/orders for anandbasu do not inflate learner or sales counts", () => {
  const now = new Date().toISOString();
  const doc = {
    orders: [
      { id: "ord-real", email: "buyer@example.com", name: "Buyer", courseId: "slingshot", amount: 449, net: 449, status: "PAID", creatorEmail: "rrehann3377@gmail.com", tx: "pay_Real", at: now },
      { id: "ord-grant-anand", email: ANAND, name: "Anand", courseId: "slingshot", amount: 0, net: 0, status: "PAID", source: "grant", creatorEmail: "", tx: "", at: now },
      { id: "ord-grant-anand-2", email: ANAND, name: "Anand", courseId: "breakout", amount: 799, net: 799, status: "PAID", source: "grant", creatorEmail: "", tx: "", at: now }
    ],
    commissions: [],
    enrolls: [
      { email: "buyer@example.com", name: "Buyer", courseId: "slingshot", at: now },
      { email: ANAND, name: "Anand", courseId: "slingshot", at: now, source: "grant" },
      { email: ANAND, name: "Anand", courseId: "breakout", at: now, source: "grant" },
      { email: ANAND, name: "Anand", courseId: "income", at: now, source: "grant" }
    ],
    users: [
      { email: "buyer@example.com", name: "Buyer", created: now },
      { email: ANAND, name: "Anand", created: now }
    ],
    payments: [],
    refunds: [],
    payouts: []
  };

  const norm = normalizeCommerceDoc(doc, "admin@bizgarh.in");
  assert.equal(norm.enrolls.filter((e) => e.email === ANAND).length, 3, "grant enroll rows kept in KV");
  assert.equal(norm.orders.filter((o) => o.email === ANAND).length, 2, "grant order rows kept in KV");

  const summary = summarizeSales(norm);
  assert.equal(summary.salesCount, 1);
  assert.equal(summary.revenue, 449);
  assert.equal(summary.uniqueBuyers, 1);

  const counts = learnerCountsFromDoc(norm);
  assert.equal(counts.totalLearners, 1, "grant enrolls for hidden email must not inflate totalLearners");
  assert.equal(counts.counts.slingshot, 1);
  assert.equal(counts.counts.breakout, undefined);
  assert.equal(counts.counts.income, undefined);

  assert.equal(isPaidOrder(norm.orders.find((o) => o.id === "ord-grant-anand")), false);
  assert.equal(isPaidOrder(norm.orders.find((o) => o.id === "ord-grant-anand-2")), false);
  assert.equal(isPaidOrder({ id: "x", email: "AnandBasu.Official@Gmail.com", amount: 449, net: 449, status: "PAID" }), false);
});

test("Control AdminCore + CRM source lists share the same hide-count emails", () => {
  const storage = new Map();
  const ls = {
    getItem: (k) => (storage.has(k) ? storage.get(k) : null),
    setItem: (k, v) => { storage.set(k, String(v)); },
    removeItem: (k) => { storage.delete(k); }
  };
  const now = new Date().toISOString();
  const orders = [
    { id: "ord-1", email: "buyer@example.com", name: "Buyer", courseId: "slingshot", amount: 449, net: 449, status: "PAID", creatorEmail: "rrehann3377@gmail.com", tx: "TXN1", at: now },
    { id: "ord-2", email: "bizgarh@gmail.com", name: "Bizgarh", courseId: "slingshot", amount: 449, net: 449, status: "PAID", creatorEmail: "rrehann3377@gmail.com", tx: "TXN2", at: now },
    { id: "ord-3", email: "rajulchhira1@gmail.com", name: "Rajul", courseId: "slingshot", amount: 449, net: 449, status: "PAID", creatorEmail: "rrehann3377@gmail.com", tx: "TXN3", at: now },
    { id: "ord-4", email: ANAND, name: "Anand", courseId: "slingshot", amount: 0, net: 0, status: "PAID", source: "grant", creatorEmail: "", tx: "", at: now }
  ];
  const users = [
    { email: "buyer@example.com", name: "Buyer", created: now },
    { email: "bizgarh@gmail.com", name: "Bizgarh", created: now },
    { email: "rajulchhira1@gmail.com", name: "Rajul", created: now },
    { email: ANAND, name: "Anand", created: now }
  ];
  const enrolls = [
    { email: "buyer@example.com", name: "Buyer", courseId: "slingshot", at: now },
    { email: "bizgarh@gmail.com", name: "Bizgarh", courseId: "slingshot", at: now },
    { email: "rajulchhira1@gmail.com", name: "Rajul", courseId: "slingshot", at: now },
    { email: ANAND, name: "Anand", courseId: "slingshot", at: now, source: "grant" }
  ];
  ls.setItem("tradeshalaOrders", JSON.stringify(orders));
  ls.setItem("tradeshalaUsers", JSON.stringify(users));
  ls.setItem("tradeshalaAllEnrolls", JSON.stringify(enrolls));
  ls.setItem("tradeshalaCommissions", JSON.stringify([]));
  ls.setItem("tradeshalaPayments", JSON.stringify([]));
  ls.setItem("tradeshalaRefunds", JSON.stringify([]));
  ls.setItem("tradeshalaPayouts", JSON.stringify([]));
  ls.setItem("tradeshalaStaff", JSON.stringify([
    { email: "admin@bizgarh.in", name: "Owner", role: "owner", status: "active" },
    { email: "rrehann3377@gmail.com", name: "Rehan", role: "subadmin", status: "active", creatorEnabled: true, referralCode: "REHAN" }
  ]));
  ls.setItem("tradeshalaStaffSession", JSON.stringify({ email: "admin@bizgarh.in", role: "owner" }));

  const sandbox = {
    console, Date, Math, Intl, JSON, Map, Set, Array, Object, String, Number, Boolean, RegExp, Error,
    navigator: { userAgent: "node-test" },
    window: {},
    localStorage: ls,
    sessionStorage: ls,
    USERS_KEY: "tradeshalaUsers",
    ALL_ENROLL_KEY: "tradeshalaAllEnrolls",
    PAYOUT_KEY: "tradeshalaPayouts",
    STAFF_KEY: "tradeshalaStaff",
    readList: (k) => { try { const v = JSON.parse(ls.getItem(k) || "[]"); return Array.isArray(v) ? v : []; } catch { return []; } },
    writeList: (k, list) => ls.setItem(k, JSON.stringify(list)),
    staffList: () => { try { return JSON.parse(ls.getItem("tradeshalaStaff") || "[]"); } catch { return []; } },
    saveStaffList: (list) => ls.setItem("tradeshalaStaff", JSON.stringify(list)),
    getStaffSession: () => { try { return JSON.parse(ls.getItem("tradeshalaStaffSession") || "null"); } catch { return null; } },
    clearStaffSession: () => ls.removeItem("tradeshalaStaffSession"),
    isSuperAdminEmail: (e) => TEAM.includes(String(e || "").toLowerCase()),
    SUPER_ADMINS: TEAM.map((email) => ({ email, name: email })),
    allCourses: () => [{ id: "slingshot", title: "Slingshot", instructor: "Rehan", ownerEmail: "rrehann3377@gmail.com", price: 449 }],
    ownerEmailOf: (c) => c?.ownerEmail || "",
    payouts: () => [],
    referrals: () => [],
    MENTORS: []
  };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(read("js/admin-core.js"), sandbox, { filename: "js/admin-core.js" });

  const { AdminCore } = sandbox;
  assert.equal(AdminCore.isHiddenCountEmail("rajulchhira1@gmail.com"), true);
  assert.equal(AdminCore.isHiddenCountEmail("bizgarh@gmail.com"), true);
  assert.equal(AdminCore.isHiddenCountEmail("AnandBasu.Official@Gmail.com"), true);
  assert.equal(AdminCore.isTestAccessEmail("bizgarh@gmail.com"), false);
  assert.equal(AdminCore.isTestAccessEmail(ANAND), false);
  assert.equal(AdminCore.isPurgeableDemoEmail("bizgarh@gmail.com"), false);
  assert.equal(AdminCore.isPurgeableDemoEmail(ANAND), false);

  const scopedStudents = AdminCore.scope.students(users);
  assert.equal(scopedStudents.length, 1);
  assert.equal(scopedStudents[0].email, "buyer@example.com");

  const scopedOrders = AdminCore.scope.orders(orders);
  assert.equal(scopedOrders.length, 1);
  assert.equal(scopedOrders[0].email, "buyer@example.com");

  const kpi = AdminCore.kpis("all");
  assert.equal(kpi.students, 1);
  assert.equal(kpi.orders, 1);
  assert.equal(kpi.revenue, 449);

  // Raw store still holds hide-count rows — hide only, no delete
  assert.equal(JSON.parse(ls.getItem("tradeshalaOrders")).length, 4);
  assert.equal(JSON.parse(ls.getItem("tradeshalaUsers")).length, 4);

  const crmSrc = read("js/creator-crm.js");
  assert.match(crmSrc, /CRM_HIDDEN_COUNT_EMAILS/);
  assert.match(crmSrc, /rajulchhira1@gmail\.com/);
  assert.match(crmSrc, /bizgarh@gmail\.com/);
  assert.match(crmSrc, /anandbasu\.official@gmail\.com/);

  const appSrc = read("js/app.js");
  assert.match(appSrc, /anandbasu\.official@gmail\.com/);
  const commerceSrc = read("functions/_shared/commerce.js");
  assert.match(commerceSrc, /anandbasu\.official@gmail\.com/);
});

test("desk310 cache-bust loads hide-count assets on Control and Creator", () => {
  const control = read("control.html");
  const creator = read("creator.html");
  assert.match(control, /\/js\/app\.js\?v=desk310/);
  assert.match(control, /\/js\/admin-core\.js\?v=desk310/);
  assert.match(control, /\/js\/creator-crm\.js\?v=desk303/);
  assert.match(control, /\/js\/admin-app\.js\?v=desk310/);
  assert.match(creator, /\/js\/app\.js\?v=desk310/);
  assert.match(creator, /\/js\/admin-core\.js\?v=desk310/);
  assert.match(creator, /\/js\/creator-crm\.js\?v=desk303/);
});
