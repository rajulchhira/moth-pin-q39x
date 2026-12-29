import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

import {
  dedupeCommissions,
  dedupeOrders,
  isPaidOrder,
  mergeCommerceDocs,
  normalizeCommerceDoc,
  summarizeSales
} from "../functions/_shared/commerce.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..");

/** Exact shape of production commerce:v1 snapshot that caused CRM 11 vs Control 8. */
function makeProductionMismatchFixture() {
  const now = new Date();
  const daysAgo = (d) => new Date(now.getTime() - d * 86400000).toISOString();
  const o1 = "ord-kv-2026-11-26-vrjproductionsoffi-slingshot";
  const o2 = "ord-kv-2026-11-27-psubudhi86gmailcom-slingshot";
  const o3 = "ord-kv-2026-11-27-saiartsltrgmailcom-slingshot";
  const o4 = "ord-mx0ahs1qjrya";
  const o5 = "ord-mx0ahs1qaux8";
  const o6 = "ord-kv-2026-11-28-ashishextgmailcom-slingshot";
  const o7 = "ord-kv-2026-11-28-sanketnikam098gmai-slingshot";
  const o8 = "ord-mu33ee0wbggk";
  const o9 = "ord-kv-2026-12-01-kanha58900gmailcom-slingshot";
  const o10 = "ord-kv-2026-12-01-kirandhavale8881gm-slingshot";

  return {
    orders: [
      { id: o1, email: "vrjproductionsofficial@gmail.com", name: "VRJ", courseId: "slingshot", amount: 449, discount: 0, net: 449, status: "PAID", creatorEmail: "rrehann3377@gmail.com", source: "digest_import", tx: "TXN-DG-1", at: daysAgo(6) },
      { id: o2, email: "psubudhi86@gmail.com", name: "P Subudhi", courseId: "slingshot", amount: 449, discount: 0, net: 449, status: "PAID", creatorEmail: "rrehann3377@gmail.com", source: "digest_import", tx: "TXN-DG-2", at: daysAgo(5) },
      { id: o3, email: "saiartsltr@gmail.com", name: "Sai Arts", courseId: "slingshot", amount: 449, discount: 0, net: 449, status: "PAID", creatorEmail: "rrehann3377@gmail.com", source: "digest_import", tx: "TXN-DG-3", at: daysAgo(5) },
      { id: o4, email: "bizgarh@gmail.com", name: "Bizgarh", courseId: "slingshot", amount: 449, discount: 0, net: 449, status: "PAID", creatorEmail: "rrehann3377@gmail.com", source: "course_owner", tx: "TXN-O4", at: daysAgo(4) },
      { id: o5, email: "bizgarh@gmail.com", name: "Bizgarh", courseId: "c-1795518180384", amount: 0, discount: 0, net: 0, status: "PAID", creatorEmail: "", source: "direct", tx: "TXN-O5", at: daysAgo(4) },
      { id: o6, email: "ashish.ext@gmail.com", name: "Ashish", courseId: "slingshot", amount: 449, discount: 0, net: 449, status: "PAID", creatorEmail: "rrehann3377@gmail.com", source: "course_owner", tx: "TXN-O6", at: daysAgo(4) },
      { id: o7, email: "sanketnikam098@gmail.com", name: "Sanket", courseId: "slingshot", amount: 449, discount: 0, net: 449, status: "PAID", creatorEmail: "rrehann3377@gmail.com", source: "course_owner", tx: "TXN-O7", at: daysAgo(4) },
      { id: o8, email: "bizgarh@gmail.com", name: "Bizgarh", courseId: "breakout", amount: 799, discount: 0, net: 799, status: "PAID", creatorEmail: "", source: "direct", tx: "TXN-O8", at: daysAgo(78) },
      { id: o9, email: "kanha58900@gmail.com", name: "Kanha", courseId: "slingshot", amount: 449, discount: 0, net: 449, status: "PAID", creatorEmail: "rrehann3377@gmail.com", source: "course_owner", tx: "TXN-O9", at: daysAgo(1) },
      { id: o10, email: "kirandhavale8881@gmail.com", name: "Kiran", courseId: "slingshot", amount: 449, discount: 0, net: 449, status: "PAID", creatorEmail: "rrehann3377@gmail.com", source: "course_owner", tx: "TXN-O10", at: daysAgo(1) }
    ],
    commissions: [
      { id: "cm-mx0ahs1q25o9", creatorEmail: "rrehann3377@gmail.com", student: "Bizgarh", studentEmail: "bizgarh@gmail.com", courseId: "slingshot", orderId: o4, gross: 449, net: 449, final: 90, status: "PENDING", created: daysAgo(4) },
      { id: "cm-mx09wryzy8wg", creatorEmail: "rrehann3377@gmail.com", student: "VRJ", studentEmail: "vrjproductionsofficial@gmail.com", courseId: "slingshot", orderId: o1, gross: 449, net: 449, final: 90, status: "PENDING", created: daysAgo(6) },
      { id: "cm-mx09wrz0wdss", creatorEmail: "rrehann3377@gmail.com", student: "P Subudhi", studentEmail: "psubudhi86@gmail.com", courseId: "slingshot", orderId: o2, gross: 449, net: 449, final: 90, status: "PENDING", created: daysAgo(5) },
      { id: "cm-mx09wrz0xmuy", creatorEmail: "rrehann3377@gmail.com", student: "Sai Arts", studentEmail: "saiartsltr@gmail.com", courseId: "slingshot", orderId: o3, gross: 449, net: 449, final: 90, status: "PENDING", created: daysAgo(5) },
      { id: "cm-mx0jctgxiomz", creatorEmail: "rrehann3377@gmail.com", student: "Ashish", studentEmail: "ashish.ext@gmail.com", courseId: "slingshot", orderId: o6, gross: 449, net: 449, final: 90, status: "PENDING", created: daysAgo(4) },
      { id: "cm-mx0kckurwx99", creatorEmail: "rrehann3377@gmail.com", student: "Sanket", studentEmail: "sanketnikam098@gmail.com", courseId: "slingshot", orderId: o7, gross: 449, net: 449, final: 225, status: "PENDING", created: daysAgo(4) },
      { id: "cm-kv-" + o9, creatorEmail: "rrehann3377@gmail.com", student: "Kanha", studentEmail: "kanha58900@gmail.com", courseId: "slingshot", orderId: o9, gross: 449, net: 449, final: 225, status: "PENDING", created: daysAgo(1) },
      { id: "cm-kv-" + o10, creatorEmail: "rrehann3377@gmail.com", student: "Kiran", studentEmail: "kirandhavale8881@gmail.com", courseId: "slingshot", orderId: o10, gross: 449, net: 449, final: 225, status: "PENDING", created: daysAgo(1) },
      // 3 historical multi-device duplicates of o1, o2, o3
      { id: "cm-mx05z022voz1", creatorEmail: "rrehann3377@gmail.com", student: "VRJ", studentEmail: "vrjproductionsofficial@gmail.com", courseId: "slingshot", orderId: o1, gross: 449, net: 449, final: 90, status: "PENDING", created: daysAgo(6) },
      { id: "cm-mx05z0228vxs", creatorEmail: "rrehann3377@gmail.com", student: "P Subudhi", studentEmail: "psubudhi86@gmail.com", courseId: "slingshot", orderId: o2, gross: 449, net: 449, final: 90, status: "PENDING", created: daysAgo(5) },
      { id: "cm-mx05z022govu", creatorEmail: "rrehann3377@gmail.com", student: "Sai Arts", studentEmail: "saiartsltr@gmail.com", courseId: "slingshot", orderId: o3, gross: 449, net: 449, final: 90, status: "PENDING", created: daysAgo(5) }
    ],
    payments: [],
    enrolls: [
      { email: "vrjproductionsofficial@gmail.com", name: "VRJ", courseId: "slingshot", at: daysAgo(6) },
      { email: "psubudhi86@gmail.com", name: "P Subudhi", courseId: "slingshot", at: daysAgo(5) },
      { email: "saiartsltr@gmail.com", name: "Sai Arts", courseId: "slingshot", at: daysAgo(5) },
      { email: "bizgarh@gmail.com", name: "Bizgarh", courseId: "slingshot", at: daysAgo(4) },
      { email: "bizgarh@gmail.com", name: "Bizgarh", courseId: "c-1795518180384", at: daysAgo(4), source: "grant" },
      { email: "ashish.ext@gmail.com", name: "Ashish", courseId: "slingshot", at: daysAgo(4) },
      { email: "sanketnikam098@gmail.com", name: "Sanket", courseId: "slingshot", at: daysAgo(4) },
      { email: "bizgarh@gmail.com", name: "Bizgarh", courseId: "breakout", at: daysAgo(78) },
      { email: "kanha58900@gmail.com", name: "Kanha", courseId: "slingshot", at: daysAgo(1) },
      { email: "kirandhavale8881@gmail.com", name: "Kiran", courseId: "slingshot", at: daysAgo(1) }
    ],
    users: [
      { email: "vrjproductionsofficial@gmail.com", name: "VRJ", created: daysAgo(6) },
      { email: "psubudhi86@gmail.com", name: "P Subudhi", created: daysAgo(5) },
      { email: "saiartsltr@gmail.com", name: "Sai Arts", created: daysAgo(5) },
      { email: "bizgarh@gmail.com", name: "Bizgarh", created: daysAgo(78) },
      { email: "ashish.ext@gmail.com", name: "Ashish", created: daysAgo(4) },
      { email: "sanketnikam098@gmail.com", name: "Sanket", created: daysAgo(4) },
      { email: "kanha58900@gmail.com", name: "Kanha", created: daysAgo(1) },
      { email: "kirandhavale8881@gmail.com", name: "Kiran", created: daysAgo(1) }
    ],
    refunds: [],
    payouts: []
  };
}

function loadFrontendAdminCore(fixture, staffSession) {
  const storage = new Map();
  const ls = {
    getItem: (k) => (storage.has(k) ? storage.get(k) : null),
    setItem: (k, v) => { storage.set(k, String(v)); },
    removeItem: (k) => { storage.delete(k); }
  };
  const staffRows = [
    { email: "admin@bizgarh.in", name: "Platform Owner", role: "owner", status: "active", creatorEnabled: false },
    {
      email: "rrehann3377@gmail.com",
      name: "Rehan Khan",
      role: "subadmin",
      status: "active",
      creatorEnabled: true,
      referralCode: "REHAN",
      creatorId: "CR-REHAN",
      commission: { type: "percent", newSale: 50, renewal: 10, start: "", end: "" }
    }
  ];
  const courses = [
    { id: "slingshot", title: "Slingshot: The 5-Minute Trading Edge", instructor: "Rehan Khan", ownerEmail: "rrehann3377@gmail.com", price: 449 },
    { id: "breakout", title: "Breakout Strategy", instructor: "Bizgarh", ownerEmail: "admin@bizgarh.in", price: 799 },
    { id: "c-1795518180384", title: "Draft Free", instructor: "Bizgarh", ownerEmail: "admin@bizgarh.in", price: 0 }
  ];

  ls.setItem("tradeshalaOrders", JSON.stringify(fixture.orders || []));
  ls.setItem("tradeshalaPayments", JSON.stringify(fixture.payments || []));
  ls.setItem("tradeshalaCommissions", JSON.stringify(fixture.commissions || []));
  ls.setItem("tradeshalaAllEnrolls", JSON.stringify(fixture.enrolls || []));
  ls.setItem("tradeshalaUsers", JSON.stringify(fixture.users || []));
  ls.setItem("tradeshalaRefunds", JSON.stringify(fixture.refunds || []));
  ls.setItem("tradeshalaPayouts", JSON.stringify(fixture.payouts || []));
  ls.setItem("tradeshalaStaff", JSON.stringify(staffRows));
  if (staffSession) ls.setItem("tradeshalaStaffSession", JSON.stringify(staffSession));

  const sandbox = {
    console,
    Date,
    Math,
    Intl,
    JSON,
    Map,
    Set,
    Array,
    Object,
    String,
    Number,
    Boolean,
    RegExp,
    Error,
    navigator: { userAgent: "node-test" },
    window: {},
    localStorage: ls,
    sessionStorage: ls,
    USERS_KEY: "tradeshalaUsers",
    ALL_ENROLL_KEY: "tradeshalaAllEnrolls",
    PAYOUT_KEY: "tradeshalaPayouts",
    STAFF_KEY: "tradeshalaStaff",
    readList: (k) => {
      try { const v = JSON.parse(ls.getItem(k) || "[]"); return Array.isArray(v) ? v : []; } catch { return []; }
    },
    writeList: (k, list) => ls.setItem(k, JSON.stringify(list)),
    staffList: () => {
      try { return JSON.parse(ls.getItem("tradeshalaStaff") || "[]"); } catch { return []; }
    },
    saveStaffList: (list) => ls.setItem("tradeshalaStaff", JSON.stringify(list)),
    getStaffSession: () => {
      try { return JSON.parse(ls.getItem("tradeshalaStaffSession") || "null"); } catch { return null; }
    },
    clearStaffSession: () => ls.removeItem("tradeshalaStaffSession"),
    isSuperAdminEmail: (e) => ["admin@bizgarh.in", "bizgarh@gmail.com"].includes(String(e || "").toLowerCase()),
    SUPER_ADMINS: [
      { email: "admin@bizgarh.in", name: "Platform Owner", role: "owner" },
      { email: "bizgarh@gmail.com", name: "Bizgarh", role: "superadmin" }
    ],
    allCourses: () => courses,
    ownerEmailOf: (c) => c?.ownerEmail || "",
    payouts: () => {
      try { return JSON.parse(ls.getItem("tradeshalaPayouts") || "[]"); } catch { return []; }
    },
    referrals: () => [],
    MENTORS: []
  };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  const src = fs.readFileSync(path.join(REPO_ROOT, "js/admin-core.js"), "utf8");
  vm.runInContext(src, sandbox, { filename: "js/admin-core.js" });
  return { sandbox, AdminCore: sandbox.AdminCore, ls };
}

test("reconciles exact 11-vs-8 production mismatch identically across backend, Control, and CRM", () => {
  const fixture = makeProductionMismatchFixture();

  // 1) Backend normalizeCommerceDoc collapses the 3 duplicate commissions without dropping any real order
  const norm = normalizeCommerceDoc(fixture, "admin@bizgarh.in");
  assert.equal(norm.orders.length, 10, "all 10 distinct orders preserved");
  assert.equal(norm.commissions.length, 8, "11 commissions reconciled to 8 unique orders");

  // 2) Backend summarizeSales for Rehan (bizgarh@gmail.com team test email hidden from counts)
  const beRehan = summarizeSales(norm, { creatorEmail: "rrehann3377@gmail.com", courseIds: ["slingshot"] });
  assert.equal(beRehan.salesCount, 7);
  assert.equal(beRehan.uniqueBuyers, 7);
  assert.equal(beRehan.revenue, 7 * 449);
  assert.equal(beRehan.commissionCount, 7);
  assert.equal(beRehan.commissionTotal, 1035);
  assert.equal(beRehan.pendingCommission, 1035);

  // 3) Backend summarizeSales platform-wide (excludes ₹0 grant O5, team-test bizgarh paid rows, keeps 7 real paid)
  const beAll = summarizeSales(norm);
  assert.equal(beAll.salesCount, 7);
  assert.equal(beAll.revenue, 7 * 449);

  // 4) Frontend Control as Owner (default 30d window) vs Rehan CRM
  const ownerCtx = loadFrontendAdminCore(fixture, { email: "admin@bizgarh.in", role: "owner" });
  const kpiOwner30 = ownerCtx.AdminCore.kpis("30d");
  const kpiOwnerAll = ownerCtx.AdminCore.kpis("all");
  assert.equal(kpiOwner30.orders, 7, "Control Owner 30d orders hide bizgarh@gmail.com + exclude ₹0 grant O5 & 78d-old O8");
  assert.equal(kpiOwner30.revenue, 7 * 449);
  assert.equal(kpiOwner30.paidAll, 7, "Control Owner all-time paid hides team-test bizgarh rows");
  assert.equal(kpiOwnerAll.orders, 7);
  assert.equal(kpiOwner30.pendingCommission, 1035, "Control Owner pending commission excludes bizgarh team-test commission");

  // 5) Frontend Control as Rehan sub-admin vs Creator CRM salesSummary (using rehan@bizgarh.in alias too!)
  const rehanCtx = loadFrontendAdminCore(fixture, { email: "rrehann3377@gmail.com", role: "subadmin", creatorEnabled: true });
  const kpiRehan30 = rehanCtx.AdminCore.kpis("30d");
  const crmRehan30 = rehanCtx.AdminCore.salesSummary({ creatorEmail: "rehan@bizgarh.in", courseIds: ["slingshot"], range: "30d" });
  const crmRehanAll = rehanCtx.AdminCore.salesSummary({ creatorEmail: "rrehann3377@gmail.com", courseIds: ["slingshot"], range: "all" });

  assert.equal(kpiRehan30.orders, crmRehan30.salesCount, "Control Rehan 30d === CRM Rehan 30d");
  assert.equal(kpiRehan30.orders, 7);
  assert.equal(crmRehanAll.salesCount, beRehan.salesCount, "CRM all-time === Backend");
  assert.equal(crmRehanAll.revenue, beRehan.revenue, "CRM revenue === Backend");
  assert.equal(crmRehanAll.commissionCount, beRehan.commissionCount, "CRM commission rows === Backend (7, not 11)");
  assert.equal(crmRehanAll.commissionTotal, beRehan.commissionTotal, "CRM commission total === ₹1,035");
  assert.equal(kpiRehan30.pendingCommission, crmRehanAll.pendingCommission, "Control pending commission === CRM pending commission");
});

test("multi-device random-ID order and commission merges stay deduplicated and preserve status precedence", () => {
  const base = {
    orders: [
      { id: "ord-rand-a1", email: "buyer@example.com", name: "Buyer", courseId: "slingshot", amount: 449, net: 449, status: "PAID", creatorEmail: "rrehann3377@gmail.com", tx: "TXNLOCAL1", at: "2026-12-01T10:00:00.000Z" }
    ],
    commissions: [
      { id: "cm-rand-a1", creatorEmail: "rrehann3377@gmail.com", studentEmail: "buyer@example.com", courseId: "slingshot", orderId: "ord-rand-a1", final: 225, status: "APPROVED", created: "2026-12-01T10:00:00.000Z" }
    ]
  };
  const incoming = {
    orders: [
      { id: "ord-kv-2026-12-01-buyerexamplecom-slingshot", email: "buyer@example.com", name: "Buyer", courseId: "slingshot", amount: 449, net: 449, status: "PAID", creatorEmail: "rrehann3377@gmail.com", tx: "pay_RzpLive123", at: "2026-12-01T10:00:05.000Z" }
    ],
    commissions: [
      { id: "cm-kv-ord-kv-2026-12-01-buyerexamplecom-slingshot", creatorEmail: "rrehann3377@gmail.com", studentEmail: "buyer@example.com", courseId: "slingshot", orderId: "ord-kv-2026-12-01-buyerexamplecom-slingshot", final: 225, status: "PENDING", created: "2026-12-01T10:00:05.000Z" }
    ]
  };
  const merged = mergeCommerceDocs(base, incoming, "admin@bizgarh.in");
  assert.equal(merged.orders.length, 1, "duplicate PAID order across devices collapses to 1");
  assert.equal(merged.orders[0].tx, "pay_RzpLive123", "real Razorpay tx wins");
  assert.equal(merged.commissions.length, 1, "duplicate commissions collapse to 1");
  assert.equal(merged.commissions[0].status, "APPROVED", "higher approval status preserved over PENDING");
  assert.equal(merged.commissions[0].orderId, merged.orders[0].id, "remapped to canonical winning orderId");
});

test("isPaidOrder excludes demo, refunded, grant, and ₹0 non-coupon rows but keeps 100%-off coupons", () => {
  assert.equal(isPaidOrder({ id: "ord-1", email: "real@example.com", amount: 449, net: 449, status: "PAID" }), true);
  assert.equal(isPaidOrder({ id: "ord-2", email: "real@example.com", amount: 449, discount: 449, net: 0, coupon: "FREE100", status: "PAID" }), true);
  assert.equal(isPaidOrder({ id: "ord-3", email: "bizgarh@gmail.com", amount: 0, net: 0, coupon: "", status: "PAID" }), false);
  assert.equal(isPaidOrder({ id: "ord-4", email: "bizgarh@gmail.com", amount: 449, net: 449, source: "grant", status: "PAID" }), false);
  assert.equal(isPaidOrder({ id: "ord-4b", email: "bizgarh@gmail.com", amount: 449, net: 449, status: "PAID" }), false, "team hide-count email never counts as paid sale");
  assert.equal(isPaidOrder({ id: "ord-4c", email: "RajulChhira1@gmail.com", amount: 999, net: 999, status: "PAID" }), false, "rajul team email case-insensitive hide");
  assert.equal(isPaidOrder({ id: "ord-4d", email: "AnandBasu.Official@Gmail.com", amount: 449, net: 449, status: "PAID" }), false, "anandbasu hide-count email never counts as paid sale");
  assert.equal(isPaidOrder({ id: "ord-4e", email: "anandbasu.official@gmail.com", amount: 0, net: 0, source: "grant", status: "PAID" }), false, "anandbasu grant order excluded");
  assert.equal(isPaidOrder({ id: "ord-5", email: "real@example.com", amount: 449, net: 449, status: "REFUNDED" }), false);
  assert.equal(isPaidOrder({ id: "ord-6", email: "riya@gmail.com", amount: 449, net: 449, status: "PAID" }), false);
});

test("backfillAttribution and syncOrdersFromEnrolls are idempotent and skip grant / ₹0 enrolls", () => {
  const fixture = makeProductionMismatchFixture();
  const { AdminCore } = loadFrontendAdminCore(fixture, { email: "admin@bizgarh.in", role: "owner" });

  // Add a fresh grant enroll for slingshot — syncOrdersFromEnrolls must NOT turn it into a PAID order
  const enrolls = JSON.parse(JSON.stringify(fixture.enrolls));
  enrolls.push({ email: "grant-test@bizgarh.in", name: "Grant", courseId: "slingshot", at: new Date().toISOString(), source: "grant" });
  enrolls.push({ email: "free-test@example.com", name: "Free", courseId: "c-1795518180384", at: new Date().toISOString() });
  const ctx = loadFrontendAdminCore({ ...fixture, enrolls }, { email: "admin@bizgarh.in", role: "owner" });

  ctx.AdminCore.seedControlPlane();
  ctx.AdminCore.backfillAttribution();
  ctx.AdminCore.backfillAttribution();

  const summary = ctx.AdminCore.salesSummary({ creatorEmail: "rrehann3377@gmail.com", courseIds: ["slingshot"], range: "all" });
  assert.equal(summary.salesCount, 7, "grant enroll did not fabricate an extra sale; bizgarh team-test stays hidden");
  assert.equal(summary.commissionCount, 7, "repeated backfillAttribution produced zero duplicate commissions");
  assert.equal(ctx.AdminCore.orders().some((o) => o.email === "grant-test@bizgarh.in"), false);
  assert.equal(ctx.AdminCore.orders().some((o) => o.email === "free-test@example.com"), false);
  assert.equal(AdminCore.commissions().length, 7);
});

test("AdminCore.scope.students filters demo learners, team hide-count emails, and deduplicates emails identically to Control KPIs", () => {
  const fixture = makeProductionMismatchFixture();
  const extraUsers = [
    ...fixture.users,
    { email: "sneha@gmail.com", name: "Sneha Demo", created: new Date().toISOString() },
    { email: "aditya@gmail.com", name: "Aditya Demo", created: new Date().toISOString() },
    { email: "VRJPRODUCTIONSOFFICIAL@GMAIL.COM", name: "VRJ Dup Case", created: new Date().toISOString() },
    { email: "rajulchhira1@gmail.com", name: "Rajul Team", created: new Date().toISOString() }
  ];
  const { AdminCore } = loadFrontendAdminCore({ ...fixture, users: extraUsers }, { email: "admin@bizgarh.in", role: "owner" });
  const scoped = AdminCore.scope.students(extraUsers);
  const k = AdminCore.kpis("all");
  assert.equal(scoped.length, 7, "scope.students drops demos, bizgarh/rajul team-test emails, and case-duplicate emails");
  assert.equal(k.students, scoped.length, "Control KPI students matches Students table row count");
  assert.equal(AdminCore.isHiddenCountEmail("Bizgarh@Gmail.com"), true);
  assert.equal(AdminCore.isHiddenCountEmail("rajulchhira1@gmail.com"), true);
  assert.equal(AdminCore.isHiddenCountEmail("AnandBasu.Official@Gmail.com"), true);
  assert.equal(AdminCore.isTestAccessEmail("bizgarh@gmail.com"), false, "team hide-count is not unlock-all test-access");
  assert.equal(AdminCore.isTestAccessEmail("anandbasu.official@gmail.com"), false, "anandbasu hide-count is not unlock-all test-access");
  assert.equal(AdminCore.isPurgeableDemoEmail("bizgarh@gmail.com"), false, "team hide-count must not be purged from localStorage");
  assert.equal(AdminCore.isPurgeableDemoEmail("anandbasu.official@gmail.com"), false, "anandbasu must not be purged from localStorage");
});

test("CRM Total Revenue cards show the exact 50% share, not a rounded K figure (desk412)", () => {
  const src = fs.readFileSync(path.join(REPO_ROOT, "js/creator-crm.js"), "utf8").replace(/\r\n/g, "\n");
  assert.equal(src.match(/<b>\$\{inrFull\(m\.revenue\)\}<\/b>/g).length, 2, "dashboard and analytics cards");
  assert.doesNotMatch(src, /inrCompact\(m\.revenue\)/);
  const pick = (re) => { const m = src.match(re); assert.ok(m, String(re)); return m[0]; };
  const code = [
    pick(/const CREATOR_REVENUE_SHARE = .*;/), pick(/const money2 = .*;/),
    ...["orderCourseRevenue", "creatorShareOf", "sumCreatorShare", "inrFull"].map((f) => pick(new RegExp("function " + f + "\\([\\s\\S]*?\\n  \\}")))
  ].join("\n");
  const show = vm.runInNewContext("(function () {" + code + "\nreturn (orders) => inrFull(sumCreatorShare(orders)); })()");
  const sales = (n) => Array.from({ length: n }, () => ({ net: 449 }));
  assert.equal(show(sales(11)), "\u20b92,469.50");
  assert.equal(show(sales(6)), "\u20b91,347");
  assert.equal(show([]), "\u20b90");
  for (const page of ["control.html", "creator.html"]) {
    const html = fs.readFileSync(path.join(REPO_ROOT, page), "utf8");
    assert.match(html, /\/js\/creator-crm\.js\?v=desk422/, page);
  }
});
