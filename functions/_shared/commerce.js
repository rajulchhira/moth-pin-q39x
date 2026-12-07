/**
 * Shared Control commerce ledger — Cloudflare KV (SALES binding).
 * Orders / payments / enrolls written on purchase (welcome digest path)
 * and merged from Control; digests + sale: keys backfill existing PAID sales.
 */

import { readCatalogDoc, readStaffDoc, salesKv } from "./catalog.js";

export const COMMERCE_KV_KEY = "commerce:v1";

function istDay(d) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).format(d || new Date());
}

const REHAN_EMAILS = new Set([
  "rrehann3377@gmail.com",
  "rehan@bizgarh.in"
]);

const DEMO_LEARNER_EMAILS = new Set([
  "riya@gmail.com", "omkar@gmail.com", "pooja@gmail.com", "sahil@gmail.com",
  "dev@gmail.com", "mehul@gmail.com", "ananya.b@gmail.com", "kabir.s@gmail.com",
  "nisha.b@gmail.com", "vikram.g@gmail.com", "ankit.rao@gmail.com", "sneha.p@gmail.com",
  "karan.m@gmail.com", "divya.i@gmail.com", "ritesh@gmail.com", "kavya@gmail.com",
  "sneha@gmail.com", "aditya@gmail.com", "harsh@gmail.com", "isha@gmail.com",
  "rahulm@gmail.com", "tanvi@gmail.com"
]);

/**
 * Shared case-insensitive exclusion list for Control/CRM counts & lists.
 * Add emails here only — one-line change. Data stays in KV; login unchanged.
 * Keep in sync with ADMIN_HIDDEN_COUNT_EMAILS / HIDDEN_COUNT_EMAILS in js/admin-core.js, js/app.js, js/creator-crm.js.
 */
export const HIDDEN_COUNT_EMAILS = new Set([
  "saurabh.rajak.9@gmail.com",
  "rajulchhira1@gmail.com",
  "bizgarh@gmail.com"
]);

/** Internal QA unlock-all accounts: every course unlocked; never persisted via commerce sanitize/KV sale writes. Subset of HIDDEN_COUNT_EMAILS. */
export const TEST_ACCESS_EMAILS = new Set([
  "saurabh.rajak.9@gmail.com"
]);

const RETIRED_PUBLIC_COURSE_IDS = new Set([
  "breakout", "income", "price-action", "opening-range", "long-term", "mf-guide", "sip",
  "opt-start", "spreads", "first-month", "charts-101", "candles", "levels", "hindi-ta",
  "hindi-swing", "crypto-lab", "ema-swing", "vwap"
]);

function asArray(raw) {
  return Array.isArray(raw) ? raw : [];
}

function normEmail(email) {
  return String(email || "").trim().toLowerCase();
}

export function isHiddenCountEmail(email) {
  return HIDDEN_COUNT_EMAILS.has(normEmail(email));
}

export function isTestAccessEmail(email) {
  return TEST_ACCESS_EMAILS.has(normEmail(email));
}

export function isExcludedLearnerEmail(email) {
  const m = normEmail(email);
  return DEMO_LEARNER_EMAILS.has(m) || HIDDEN_COUNT_EMAILS.has(m);
}

/** Collect all live catalog course IDs (seed keep-courses + KV edits/extras, excluding deleted/retired). */
export function catalogCourseIdsForTestAccess(catalogDoc) {
  const ids = new Set();
  const edits = catalogDoc?.edits && typeof catalogDoc.edits === "object" ? catalogDoc.edits : {};
  if (!edits.slingshot?.deleted) ids.add("slingshot");
  Object.keys(edits).forEach((id) => {
    const cid = String(id || "").trim();
    if (!cid || edits[id]?.deleted || RETIRED_PUBLIC_COURSE_IDS.has(cid)) return;
    ids.add(cid);
  });
  asArray(catalogDoc?.extras).forEach((c) => {
    const cid = String(c?.id || "").trim();
    if (!cid || c?.deleted || RETIRED_PUBLIC_COURSE_IDS.has(cid)) return;
    ids.add(cid);
  });
  return Array.from(ids);
}

function canonicalCreatorEmail(email) {
  const m = normEmail(email);
  if (m === "rehan@bizgarh.in") return "rrehann3377@gmail.com";
  return m;
}

function validEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normEmail(email));
}

export function isDemoCommerceRecord(row) {
  if (!row || typeof row !== "object") return false;
  if (row.demo === true || row.sample === true) return true;
  if (isExcludedLearnerEmail(row.email || row.studentEmail || row.student)) return true;
  const id = String(row.id || row.orderId || "");
  const tx = String(row.tx || row.transactionId || "");
  if (/^ord-demo/i.test(id) || /^pay-ord-demo/i.test(id) || /^out-/i.test(id)) return true;
  if (/^TXNDEMO/i.test(tx) || /^rf-demo/i.test(id) || /^crm-st-/i.test(id) || /^ld-demo/i.test(id)) return true;
  return false;
}

/**
 * Canonical paid course sale predicate — shared with Control (AdminCore.isPaidOrder)
 * and Creator CRM so course sales counts cannot diverge.
 */
export function isPaidOrder(o) {
  if (!o || isDemoCommerceRecord(o)) return false;
  const s = String(o.status || "").toUpperCase();
  if (!(s === "PAID" || s === "SUCCESS" || s === "CAPTURED")) return false;
  if (String(o.source || "").toLowerCase() === "grant") return false;
  const gross = Math.max(0, Number(o.amount || 0));
  const net = Math.max(0, Number(o.net != null ? o.net : gross) || 0);
  if (net <= 0 && !(gross > 0 && String(o.coupon || "").trim())) return false;
  return true;
}

/**
 * Public learner counts from the commerce ledger.
 * Unique emails per courseId from PAID (non-refunded) orders + enrolls.
 */
export function learnerCountsFromDoc(doc) {
  const byCourse = new Map();
  const allEmails = new Set();
  const add = (email, courseId) => {
    const mail = normEmail(email);
    const cid = String(courseId || "").trim();
    if (!mail || !mail.includes("@") || !cid) return;
    if (isExcludedLearnerEmail(mail)) return;
    if (!byCourse.has(cid)) byCourse.set(cid, new Set());
    byCourse.get(cid).add(mail);
    allEmails.add(mail);
  };
  asArray(doc?.orders).forEach((o) => {
    if (!o || isDemoCommerceRecord(o)) return;
    if (String(o.status || "").toUpperCase() === "REFUNDED") return;
    add(o.email, o.courseId);
  });
  asArray(doc?.enrolls).forEach((e) => {
    if (!e || isDemoCommerceRecord(e)) return;
    add(e.email, e.courseId);
  });
  const counts = {};
  byCourse.forEach((set, cid) => {
    counts[cid] = set.size;
  });
  return {
    counts,
    totalLearners: allEmails.size,
    courseCount: byCourse.size
  };
}

export function emptyCommerceDoc() {
  return {
    version: 1,
    updatedAt: null,
    updatedBy: "",
    orders: [],
    payments: [],
    enrolls: [],
    refunds: [],
    commissions: [],
    payouts: [],
    users: [],
    digestSummary: null
  };
}

function sanitizeOrder(row) {
  if (!row || typeof row !== "object" || Array.isArray(row)) return null;
  const email = normEmail(row.email);
  const courseId = String(row.courseId || "").trim().slice(0, 80);
  if (!validEmail(email) || !courseId || isTestAccessEmail(email)) return null;
  const id = String(row.id || "").trim().slice(0, 80) || orderIdFor(email, courseId, row.at);
  const amount = Math.max(0, Number(row.amount) || 0);
  const discount = Math.max(0, Number(row.discount) || 0);
  const net = Math.max(0, Number(row.net != null ? row.net : amount - discount) || 0);
  const status = String(row.status || "PAID").toUpperCase() || "PAID";
  const phone = String(row.phone || "").replace(/[\r\n<>"]/g, "").trim().slice(0, 32);
  const out = {
    id,
    email,
    name: String(row.name || "").trim().slice(0, 120),
    courseId,
    amount,
    discount,
    tax: Math.max(0, Number(row.tax) || 0),
    net,
    status,
    coupon: String(row.coupon || "").slice(0, 40),
    creatorEmail: canonicalCreatorEmail(row.creatorEmail),
    referralCode: String(row.referralCode || "").slice(0, 40),
    creatorId: String(row.creatorId || "").slice(0, 40),
    source: String(row.source || "direct").slice(0, 40),
    tx: String(row.tx || "").slice(0, 60),
    at: String(row.at || new Date().toISOString()),
    attribAt: row.attribAt ? String(row.attribAt) : undefined
  };
  if (phone) out.phone = phone;
  return out;
}

function sanitizePayment(row) {
  if (!row || typeof row !== "object" || Array.isArray(row)) return null;
  const email = normEmail(row.email);
  if (!validEmail(email) || isTestAccessEmail(email)) return null;
  return {
    id: String(row.id || "").trim().slice(0, 80) || ("pay-" + Date.now()),
    orderId: String(row.orderId || "").slice(0, 80),
    email,
    amount: Math.max(0, Number(row.amount) || 0),
    status: String(row.status || "SUCCESS").toUpperCase(),
    method: String(row.method || "upi").slice(0, 20),
    tx: String(row.tx || "").slice(0, 60),
    at: String(row.at || new Date().toISOString())
  };
}

function sanitizeEnroll(row) {
  if (!row || typeof row !== "object" || Array.isArray(row)) return null;
  const email = normEmail(row.email);
  const courseId = String(row.courseId || "").trim().slice(0, 80);
  if (!validEmail(email) || !courseId || isTestAccessEmail(email)) return null;
  const out = {
    name: String(row.name || "").trim().slice(0, 120),
    email,
    courseId,
    at: String(row.at || new Date().toISOString())
  };
  const src = String(row.source || "").trim().slice(0, 40);
  if (src) out.source = src;
  const phone = String(row.phone || "").replace(/[\r\n<>"]/g, "").trim().slice(0, 32);
  if (phone) out.phone = phone;
  const note = String(row.note || "").replace(/[\r\n<>]/g, " ").trim().slice(0, 200);
  if (note) out.note = note;
  return out;
}

function enrollKeyOf(row) {
  return normEmail(row?.email) + "|" + String(row?.courseId || "");
}

function isGrantEnroll(row) {
  return String(row?.source || "").toLowerCase() === "grant";
}

/**
 * Sub-admins may merge commerce, but only owner/superadmin may introduce
 * source:"grant" enrolls. Strip unauthorized new grants so creator sync pushes
 * keep working when their local ledger already mirrors existing KV grants.
 */
export function stripNewGrantEnrolls(currentDoc, incomingBody) {
  if (!incomingBody || typeof incomingBody !== "object" || Array.isArray(incomingBody)) {
    return incomingBody;
  }
  const enrolls = asArray(incomingBody.enrolls);
  if (!enrolls.length) return incomingBody;
  const existing = new Map();
  asArray(currentDoc?.enrolls).forEach((row) => {
    if (!row) return;
    existing.set(enrollKeyOf(row), row);
  });
  const filtered = enrolls.filter((row) => {
    if (!row || !isGrantEnroll(row)) return true;
    const prev = existing.get(enrollKeyOf(row));
    return !!(prev && isGrantEnroll(prev));
  });
  if (filtered.length === enrolls.length) return incomingBody;
  return { ...incomingBody, enrolls: filtered };
}

export function findEnroll(doc, email, courseId) {
  const mail = normEmail(email);
  const cid = String(courseId || "").trim();
  if (!mail || !cid) return null;
  return asArray(doc?.enrolls).find((e) => e && normEmail(e.email) === mail && String(e.courseId || "") === cid) || null;
}

function sanitizeRefund(row) {
  if (!row || typeof row !== "object" || Array.isArray(row)) return null;
  const email = normEmail(row.email);
  if (!validEmail(email) || isTestAccessEmail(email)) return null;
  return {
    id: String(row.id || "").trim().slice(0, 80) || ("rf-" + Date.now()),
    orderId: String(row.orderId || "").slice(0, 80),
    email,
    courseId: String(row.courseId || "").slice(0, 80),
    amount: Math.max(0, Number(row.amount) || 0),
    at: String(row.at || new Date().toISOString()),
    by: normEmail(row.by)
  };
}

function sanitizeCommission(row) {
  if (!row || typeof row !== "object" || Array.isArray(row)) return null;
  const creatorEmail = canonicalCreatorEmail(row.creatorEmail);
  if (!validEmail(creatorEmail)) return null;
  const orderId = String(row.orderId || "").trim().slice(0, 80);
  const studentFromField = normEmail(row.studentEmail || row.email || (String(row.student || "").includes("@") ? row.student : ""));
  if (isTestAccessEmail(studentFromField)) return null;
  return {
    ...row,
    id: String(row.id || "").trim().slice(0, 80) || (orderId ? ("cm-kv-" + orderId).slice(0, 80) : ("cm-" + Date.now())),
    creatorEmail,
    studentEmail: studentFromField,
    courseId: String(row.courseId || "").trim().slice(0, 80),
    orderId,
    status: String(row.status || "PENDING").toUpperCase()
  };
}

function sanitizePayout(row) {
  if (!row || typeof row !== "object" || Array.isArray(row)) return null;
  const email = normEmail(row.email || row.creatorEmail);
  if (!validEmail(email)) return null;
  const id = String(row.id || "").trim().slice(0, 80)
    || ("po-" + email.replace(/[^a-z0-9]/g, "").slice(0, 14) + "-" + String(row.at || Date.now()).slice(0, 19));
  return {
    ...row,
    id,
    email,
    amount: Math.max(0, Number(row.amount) || 0),
    status: String(row.status || "pending").toLowerCase(),
    commissionIds: asArray(row.commissionIds).map(String),
    at: String(row.at || row.created || new Date().toISOString()),
    paid: row.paid ? String(row.paid) : "",
    note: row.note ? String(row.note).slice(0, 200) : ""
  };
}

function sanitizeUser(row) {
  if (!row || typeof row !== "object" || Array.isArray(row)) return null;
  const email = normEmail(row.email);
  if (!validEmail(email) || isTestAccessEmail(email)) return null;
  const phone = String(row.phone || row.profile?.phone || "")
    .replace(/[\r\n<>"]/g, "")
    .trim()
    .slice(0, 32);
  const out = {
    name: String(row.name || "").trim().slice(0, 120),
    email,
    created: String(row.created || row.at || new Date().toISOString()),
    referredBy: String(row.referredBy || "").slice(0, 40)
  };
  if (phone) out.phone = phone;
  return out;
}

function orderIdFor(email, courseId, at) {
  const day = String(at || "").slice(0, 10) || istDay();
  const slug = normEmail(email).replace(/[^a-z0-9]/g, "").slice(0, 18);
  return ("ord-kv-" + day + "-" + slug + "-" + courseId).slice(0, 80);
}

function mergeById(existing, incoming, idKey) {
  const map = new Map();
  asArray(existing).forEach((row) => {
    const id = row && row[idKey];
    if (id) map.set(String(id), row);
  });
  asArray(incoming).forEach((row) => {
    const id = row && row[idKey];
    if (!id) return;
    const prev = map.get(String(id));
    map.set(String(id), prev ? { ...prev, ...row } : row);
  });
  return Array.from(map.values());
}

function mergeEnrolls(existing, incoming) {
  const map = new Map();
  const keyOf = (r) => normEmail(r.email) + "|" + String(r.courseId || "");
  asArray(existing).forEach((row) => {
    if (row) map.set(keyOf(row), row);
  });
  asArray(incoming).forEach((row) => {
    if (!row) return;
    const k = keyOf(row);
    const prev = map.get(k);
    map.set(k, prev ? { ...prev, ...row } : row);
  });
  return Array.from(map.values());
}

function mergeUsers(existing, incoming) {
  const map = new Map();
  asArray(existing).forEach((row) => {
    if (row?.email) map.set(normEmail(row.email), row);
  });
  asArray(incoming).forEach((row) => {
    if (!row?.email) return;
    const k = normEmail(row.email);
    const prev = map.get(k);
    if (!prev) {
      map.set(k, row);
      return;
    }
    // Prefer a better phone (never clobber +91XXXXXXXXXX with a worse value).
    const phone = preferPhoneMerge(prev.phone, row.phone);
    map.set(k, {
      ...prev,
      ...row,
      phone: phone || undefined
    });
  });
  return Array.from(map.values());
}

/** Lightweight prefer: keep existing when incoming is empty or clearly worse. */
function preferPhoneMerge(existing, incoming) {
  const a = String(existing || "").trim();
  const b = String(incoming || "").trim();
  if (!b) return a || undefined;
  if (!a) return b;
  const score = (p) => {
    const d = String(p || "").replace(/\D/g, "");
    if (/^\+91[6-9]\d{9}$/.test(String(p || "").trim()) || /^91[6-9]\d{9}$/.test(d)) return 3;
    if (d.length >= 10) return 2;
    if (d.length > 0) return 1;
    return 0;
  };
  if (score(b) > score(a)) return b;
  if (score(b) === score(a) && /^\+91[6-9]\d{9}$/.test(b)) return b;
  return a;
}

const COMMISSION_STATUS_RANK = {
  PAID: 5,
  PAYABLE: 4,
  APPROVED: 3,
  REVERSED: 2,
  PENDING: 1
};

function orderTimestampMs(row) {
  const t = Date.parse(row?.at || row?.created || "");
  return Number.isFinite(t) ? t : Number.MAX_SAFE_INTEGER;
}

function isActiveOrderStatus(status) {
  const s = String(status || "").toUpperCase();
  return s === "PAID" || s === "SUCCESS" || s === "CAPTURED";
}

function preferOrder(a, b) {
  const score = (o) => [
    String(o.tx || "").startsWith("pay_") ? 1 : 0,
    String(o.id || "").startsWith("ord-kv-") ? 1 : 0,
    Number(o.net || o.amount || 0) > 0 ? 1 : 0,
    o.creatorEmail ? 1 : 0,
    -orderTimestampMs(o)
  ];
  const sa = score(a);
  const sb = score(b);
  for (let i = 0; i < sa.length; i += 1) {
    if (sa[i] !== sb[i]) return sa[i] > sb[i] ? [a, b] : [b, a];
  }
  return String(a.id || "") <= String(b.id || "") ? [a, b] : [b, a];
}

/**
 * Deduplicate orders deterministically:
 * 1) Collapse identical IDs (later row wins, preserving PAID -> REFUNDED updates).
 * 2) Collapse active PAID orders sharing (email, courseId) so multi-device random IDs
 *    never double-count a single purchase.
 */
export function dedupeOrders(list) {
  const byId = new Map();
  asArray(list).forEach((raw) => {
    if (!raw || !raw.id) return;
    if (isTestAccessEmail(raw.email)) return;
    const id = String(raw.id);
    const prev = byId.get(id);
    byId.set(id, prev ? { ...prev, ...raw } : raw);
  });
  const byPair = new Map();
  const nonActive = [];
  const idRemap = new Map();
  byId.forEach((o) => {
    if (!isActiveOrderStatus(o.status) || !o.email || !o.courseId) {
      nonActive.push(o);
      return;
    }
    const key = normEmail(o.email) + "|" + String(o.courseId).trim();
    const prev = byPair.get(key);
    if (!prev) {
      byPair.set(key, o);
      return;
    }
    const [win, lose] = preferOrder(prev, o);
    const merged = {
      ...lose,
      ...win,
      name: win.name || lose.name || "",
      creatorEmail: win.creatorEmail || lose.creatorEmail || "",
      referralCode: win.referralCode || lose.referralCode || "",
      creatorId: win.creatorId || lose.creatorId || "",
      coupon: win.coupon || lose.coupon || "",
      amount: Number(win.amount || 0) || Number(lose.amount || 0),
      net: Number(win.net != null ? win.net : win.amount || 0) || Number(lose.net != null ? lose.net : lose.amount || 0)
    };
    byPair.set(key, merged);
    if (lose.id && win.id && lose.id !== win.id) idRemap.set(String(lose.id), String(win.id));
  });
  const out = [...Array.from(byPair.values()), ...nonActive];
  Object.defineProperty(out, "_idRemap", { value: idRemap, enumerable: false, configurable: true });
  return out;
}

function preferCommission(a, b) {
  const rank = (c) => COMMISSION_STATUS_RANK[String(c.status || "").toUpperCase()] || 0;
  const score = (c) => [
    rank(c),
    String(c.id || "").startsWith("cm-kv-") ? 1 : 0,
    c.orderId ? 1 : 0,
    c.transactionId ? 1 : 0,
    -orderTimestampMs(c)
  ];
  const sa = score(a);
  const sb = score(b);
  for (let i = 0; i < sa.length; i += 1) {
    if (sa[i] !== sb[i]) return sa[i] > sb[i] ? [a, b] : [b, a];
  }
  return String(a.id || "") <= String(b.id || "") ? [a, b] : [b, a];
}

/**
 * Deduplicate commissions deterministically to at most 1 row per orderId
 * and 1 active row per (creatorEmail, studentEmail, courseId).
 * Reconciles historical multi-device random-ID duplicates (e.g. cm-mx05... vs cm-mx09...)
 * without losing any real purchase or payout approval state.
 */
export function dedupeCommissions(list, orders) {
  const idRemap = orders && orders._idRemap instanceof Map ? orders._idRemap : new Map();
  const orderEmailById = new Map();
  asArray(orders).forEach((o) => {
    if (o && o.id && o.email) orderEmailById.set(String(o.id), normEmail(o.email));
  });
  const byId = new Map();
  asArray(list).forEach((raw) => {
    if (!raw || !raw.id) return;
    const remappedOrderId = raw.orderId && idRemap.has(String(raw.orderId))
      ? idRemap.get(String(raw.orderId))
      : String(raw.orderId || "").trim();
    const rawStudentMail = normEmail(
      raw.studentEmail
      || raw.email
      || (String(raw.student || "").includes("@") ? raw.student : "")
      || (remappedOrderId ? orderEmailById.get(remappedOrderId) : "")
    );
    if (isTestAccessEmail(rawStudentMail) || isTestAccessEmail(raw.email || raw.studentEmail || raw.student)) return;
    const row = {
      ...raw,
      creatorEmail: canonicalCreatorEmail(raw.creatorEmail),
      studentEmail: rawStudentMail,
      courseId: String(raw.courseId || "").trim(),
      orderId: remappedOrderId
    };
    const id = String(row.id);
    const prev = byId.get(id);
    byId.set(id, prev ? { ...prev, ...row } : row);
  });

  const byOrderId = new Map();
  const byPair = new Map();
  const keep = new Set();

  const mergePair = (prev, next) => {
    const [win, lose] = preferCommission(prev, next);
    return {
      ...lose,
      ...win,
      orderId: win.orderId || lose.orderId || "",
      transactionId: win.transactionId || lose.transactionId || "",
      student: win.student || lose.student || "",
      studentEmail: win.studentEmail || lose.studentEmail || "",
      courseId: win.courseId || lose.courseId || "",
      approved: win.approved || lose.approved || "",
      paid: win.paid || lose.paid || ""
    };
  };

  byId.forEach((c) => {
    const oid = String(c.orderId || "").trim();
    const status = String(c.status || "").toUpperCase();
    const pairKey = (c.creatorEmail && c.studentEmail && c.courseId && status !== "REVERSED")
      ? (c.creatorEmail + "|" + c.studentEmail + "|" + c.courseId)
      : "";

    const hitByOrder = oid ? byOrderId.get(oid) : null;
    const hitByPair = pairKey ? byPair.get(pairKey) : null;
    const existing = hitByOrder || hitByPair;

    if (!existing) {
      keep.add(c);
      if (oid) byOrderId.set(oid, c);
      if (pairKey) byPair.set(pairKey, c);
      return;
    }

    const merged = mergePair(existing, c);
    keep.delete(existing);
    if (hitByOrder && hitByPair && hitByOrder !== hitByPair) {
      keep.delete(hitByPair);
      const mergedBoth = mergePair(merged, hitByPair);
      keep.add(mergedBoth);
      if (mergedBoth.orderId) byOrderId.set(mergedBoth.orderId, mergedBoth);
      if (oid) byOrderId.set(oid, mergedBoth);
      if (pairKey) byPair.set(pairKey, mergedBoth);
      return;
    }
    keep.add(merged);
    if (merged.orderId) byOrderId.set(merged.orderId, merged);
    if (oid) byOrderId.set(oid, merged);
    if (pairKey) byPair.set(pairKey, merged);
  });

  return Array.from(keep);
}

export function dedupePayments(list, orders) {
  const idRemap = orders && orders._idRemap instanceof Map ? orders._idRemap : new Map();
  const byId = new Map();
  asArray(list).forEach((raw) => {
    if (!raw || !raw.id) return;
    if (isTestAccessEmail(raw.email)) return;
    const orderId = raw.orderId && idRemap.has(String(raw.orderId))
      ? idRemap.get(String(raw.orderId))
      : String(raw.orderId || "").trim();
    const row = { ...raw, orderId };
    const prev = byId.get(String(row.id));
    byId.set(String(row.id), prev ? { ...prev, ...row } : row);
  });
  const byOrderId = new Map();
  const out = [];
  byId.forEach((p) => {
    const oid = String(p.orderId || "").trim();
    const status = String(p.status || "").toUpperCase();
    if (!oid || status !== "SUCCESS") {
      out.push(p);
      return;
    }
    const prev = byOrderId.get(oid);
    if (!prev) {
      byOrderId.set(oid, p);
      return;
    }
    const pick = String(p.tx || "").startsWith("pay_") && !String(prev.tx || "").startsWith("pay_")
      ? p
      : (String(p.id || "").startsWith("pay-ord-kv-") && !String(prev.id || "").startsWith("pay-ord-kv-") ? p : prev);
    byOrderId.set(oid, pick);
  });
  return [...Array.from(byOrderId.values()), ...out];
}

/**
 * Canonical sales & commission summary over a commerce doc.
 * Mirrors frontend AdminCore.salesSummary so backend, Control, and CRM agree 100%.
 */
export function summarizeSales(doc, opts = {}) {
  const ordersAll = dedupeOrders(asArray(doc?.orders).map(sanitizeOrder).filter(Boolean))
    .filter((o) => !isDemoCommerceRecord(o));
  const commsAll = dedupeCommissions(asArray(doc?.commissions).map(sanitizeCommission).filter(Boolean), ordersAll)
    .filter((c) => !isDemoCommerceRecord(c));
  const creator = canonicalCreatorEmail(opts.creatorEmail || "");
  const courseSet = Array.isArray(opts.courseIds) && opts.courseIds.length
    ? new Set(opts.courseIds.map((x) => String(x || "").trim()))
    : null;

  const scopedOrders = (creator || courseSet)
    ? ordersAll.filter((o) =>
      (creator && canonicalCreatorEmail(o.creatorEmail) === creator)
      || (courseSet && courseSet.has(String(o.courseId || "").trim()))
    )
    : ordersAll;
  const paidOrders = scopedOrders.filter(isPaidOrder);
  const scopedComms = creator
    ? commsAll.filter((c) => canonicalCreatorEmail(c.creatorEmail) === creator)
    : (courseSet ? commsAll.filter((c) => courseSet.has(String(c.courseId || "").trim())) : commsAll);
  const activeComms = scopedComms.filter((c) => String(c.status || "").toUpperCase() !== "REVERSED");

  const buyers = new Set(paidOrders.map((o) => normEmail(o.email)).filter(Boolean));
  const revenue = paidOrders.reduce((s, o) => s + Number(o.net != null ? o.net : o.amount || 0), 0);
  const commissionTotal = activeComms.reduce((s, c) => s + Number(c.final != null ? c.final : c.amount || 0), 0);
  const pendingCommission = activeComms
    .filter((c) => ["PENDING", "APPROVED", "PAYABLE"].includes(String(c.status || "").toUpperCase()))
    .reduce((s, c) => s + Number(c.final != null ? c.final : c.amount || 0), 0);

  return {
    salesCount: paidOrders.length,
    uniqueBuyers: buyers.size,
    revenue,
    commissionCount: activeComms.length,
    commissionTotal,
    pendingCommission,
    paidOrders,
    commissions: scopedComms
  };
}

export function normalizeCommerceDoc(body, actorEmail) {
  const src = body && typeof body === "object" ? body : {};
  const orders = dedupeOrders(asArray(src.orders).map(sanitizeOrder).filter(Boolean));
  const payments = dedupePayments(asArray(src.payments).map(sanitizePayment).filter(Boolean), orders);
  const commissions = dedupeCommissions(asArray(src.commissions).map(sanitizeCommission).filter(Boolean), orders);
  return {
    version: 1,
    updatedAt: new Date().toISOString(),
    updatedBy: normEmail(actorEmail),
    orders,
    payments,
    enrolls: mergeEnrolls([], asArray(src.enrolls).map(sanitizeEnroll).filter(Boolean)),
    refunds: mergeById([], asArray(src.refunds).map(sanitizeRefund).filter(Boolean), "id"),
    commissions,
    payouts: mergeById([], asArray(src.payouts).map(sanitizePayout).filter(Boolean), "id"),
    users: mergeUsers([], asArray(src.users).map(sanitizeUser).filter(Boolean)),
    digestSummary: src.digestSummary && typeof src.digestSummary === "object" ? src.digestSummary : null
  };
}

export function mergeCommerceDocs(base, incoming, actorEmail) {
  const a = base && typeof base === "object" ? base : emptyCommerceDoc();
  const b = incoming && typeof incoming === "object" ? incoming : {};
  return normalizeCommerceDoc({
    orders: mergeById(a.orders, b.orders, "id"),
    payments: mergeById(a.payments, b.payments, "id"),
    enrolls: mergeEnrolls(a.enrolls, b.enrolls),
    refunds: mergeById(a.refunds, b.refunds, "id"),
    commissions: mergeById(a.commissions, b.commissions, "id"),
    payouts: mergeById(a.payouts, b.payouts, "id"),
    users: mergeUsers(a.users, b.users),
    digestSummary: b.digestSummary || a.digestSummary || null
  }, actorEmail);
}

export async function readCommerceDoc(env) {
  const kv = salesKv(env);
  if (!kv) return { ok: false, missing: "kv", doc: emptyCommerceDoc() };
  try {
    const raw = await kv.get(COMMERCE_KV_KEY);
    if (!raw) return { ok: true, missing: "empty", doc: emptyCommerceDoc() };
    const parsed = JSON.parse(raw);
    const doc = normalizeCommerceDoc(parsed, parsed?.updatedBy || "");
    if (parsed?.updatedAt) doc.updatedAt = parsed.updatedAt;
    if (parsed?.updatedBy) doc.updatedBy = String(parsed.updatedBy);
    if (parsed?.digestSummary) doc.digestSummary = parsed.digestSummary;
    const rawOrderN = asArray(parsed?.orders).length;
    const rawCommN = asArray(parsed?.commissions).length;
    const rawPayN = asArray(parsed?.payments).length;
    const reconciled = rawOrderN !== doc.orders.length || rawCommN !== doc.commissions.length || rawPayN !== doc.payments.length;
    return { ok: true, missing: null, doc, reconciled };
  } catch (err) {
    return { ok: false, missing: "parse", error: String(err?.message || err), doc: emptyCommerceDoc() };
  }
}

export async function writeCommerceDoc(env, body, actorEmail) {
  const kv = salesKv(env);
  if (!kv) {
    const err = new Error("SALES KV binding missing");
    err.status = 503;
    err.code = "kv_missing";
    throw err;
  }
  const doc = normalizeCommerceDoc(body, actorEmail);
  const payload = JSON.stringify(doc);
  if (payload.length > 8 * 1024 * 1024) {
    const err = new Error("Commerce payload too large");
    err.status = 413;
    err.code = "payload_too_large";
    throw err;
  }
  await kv.put(COMMERCE_KV_KEY, payload);
  return doc;
}

export async function mergeWriteCommerceDoc(env, body, actorEmail) {
  const { doc: current } = await readCommerceDoc(env);
  const merged = mergeCommerceDocs(current, body, actorEmail);
  return writeCommerceDoc(env, merged, actorEmail);
}

export function resolveCourseOwnerEmail(catalogDoc, courseId, explicitEmail) {
  const direct = canonicalCreatorEmail(explicitEmail);
  if (validEmail(direct)) return direct;
  const cid = String(courseId || "").trim();
  if (!cid) return "";
  const edits = catalogDoc?.edits && typeof catalogDoc.edits === "object" ? catalogDoc.edits : {};
  const editOwner = canonicalCreatorEmail(edits[cid]?.ownerEmail);
  if (validEmail(editOwner)) return editOwner;
  const extra = asArray(catalogDoc?.extras).find((c) => c && String(c.id || "") === cid);
  const extraOwner = canonicalCreatorEmail(extra?.ownerEmail);
  if (validEmail(extraOwner)) return extraOwner;
  if (cid === "slingshot") return "rrehann3377@gmail.com";
  return "";
}

function buildCommissionForOrder({ order, staffRows, existingOrders, existingCommissions }) {
  if (!order || String(order.status || "").toUpperCase() === "REFUNDED") return null;
  const creatorEmail = canonicalCreatorEmail(order.creatorEmail);
  if (!validEmail(creatorEmail)) return null;
  const net = Math.max(0, Number(order.net != null ? order.net : order.amount) || 0);
  if (net <= 0) return null;
  const hasExisting = asArray(existingCommissions).some((c) => {
    if (!c) return false;
    if (c.orderId && String(c.orderId) === String(order.id)) return true;
    return canonicalCreatorEmail(c.creatorEmail) === creatorEmail
      && normEmail(c.studentEmail) === normEmail(order.email)
      && String(c.courseId || "") === String(order.courseId || "")
      && String(c.status || "").toUpperCase() !== "REVERSED";
  });
  if (hasExisting) return null;
  const staff = asArray(staffRows).find((s) => s && canonicalCreatorEmail(s.email) === creatorEmail) || null;
  const rule = staff?.commission && typeof staff.commission === "object"
    ? staff.commission
    : { type: "percent", newSale: 20, renewal: 10 };
  const priorPaid = asArray(existingOrders).some((o) =>
    o && o.id !== order.id && normEmail(o.email) === normEmail(order.email)
    && String(o.status || "").toUpperCase() === "PAID"
  );
  const saleKind = priorPaid ? "renewal" : "new";
  const baseRate = saleKind === "renewal"
    ? Number(rule.renewal != null ? rule.renewal : 10)
    : Number(rule.newSale != null ? rule.newSale : 20);
  const courseRule = asArray(rule.courses).find((x) => x && String(x.courseId || "") === String(order.courseId || ""));
  const useRate = courseRule ? Number(courseRule.value) : baseRate;
  const useType = String(courseRule?.type || rule.type || "percent");
  const atMs = Date.parse(order.at || "") || Date.now();
  const startOk = !rule.start || atMs >= Date.parse(rule.start);
  const endOk = !rule.end || atMs <= Date.parse(rule.end);
  if (!startOk || !endOk) return null;
  const amount = useType === "fixed"
    ? Math.max(0, Math.round(Number(useRate || 0)))
    : Math.max(0, Math.round(net * Number(useRate || 0) / 100));
  if (amount <= 0) return null;
  return sanitizeCommission({
    id: ("cm-kv-" + order.id).slice(0, 80),
    creatorEmail,
    student: order.name || "",
    studentEmail: order.email,
    courseId: order.courseId,
    orderId: order.id,
    transactionId: order.tx || "",
    gross: Number(order.amount || net),
    discount: Number(order.discount || 0),
    tax: Number(order.tax || 0),
    net,
    rule: useType,
    rate: useRate,
    amount,
    refundAdj: 0,
    final: amount,
    saleKind,
    status: "PENDING",
    created: order.at,
    approved: "",
    paid: ""
  });
}

/**
 * Atomically append one PAID sale (order + payment + enroll + user + commission)
 * into commerce:v1 KV. Works identically for learner AND sub-admin purchases.
 */
export async function appendCommerceSale(env, raw) {
  const kv = salesKv(env);
  if (!kv) return null;
  const studentEmail = normEmail(raw.studentEmail || raw.email);
  const courseId = String(raw.courseId || "").trim().slice(0, 80);
  if (!validEmail(studentEmail) || !courseId) return null;
  if (isTestAccessEmail(studentEmail)) return null;

  const [commerceRes, catalogRes, staffRes] = await Promise.all([
    readCommerceDoc(env),
    readCatalogDoc(env).catch(() => ({ doc: null })),
    readStaffDoc(env).catch(() => ({ doc: null }))
  ]);
  const current = commerceRes?.doc || emptyCommerceDoc();
  const staffRows = asArray(staffRes?.doc?.staff);
  const creatorEmail = resolveCourseOwnerEmail(catalogRes?.doc, courseId, raw.creatorEmail);
  const creatorStaff = staffRows.find((s) => s && canonicalCreatorEmail(s.email) === creatorEmail) || null;

  const existingOrder = asArray(current.orders).find((o) =>
    o && normEmail(o.email) === studentEmail
    && String(o.courseId || "") === courseId
    && String(o.status || "").toUpperCase() !== "REFUNDED"
  );

  const at = String(existingOrder?.at || raw.at || new Date().toISOString());
  const day = String(at).slice(0, 10) || istDay();
  const id = String(existingOrder?.id || raw.id || "").trim().slice(0, 80) || orderIdFor(studentEmail, courseId, day);
  const incomingAmt = Math.max(0, Number(raw.net != null ? raw.net : raw.amount) || 0);
  const amount = incomingAmt || Math.max(0, Number(existingOrder?.amount || existingOrder?.net) || 0);
  const discount = Math.max(0, Number(raw.discount != null ? raw.discount : existingOrder?.discount) || 0);
  const net = Math.max(0, Number(raw.net != null ? raw.net : (amount - discount)) || amount);
  const incomingTx = String(raw.tx || raw.paymentId || "").trim().slice(0, 60);
  const tx = (incomingTx && (!existingOrder?.tx || incomingTx.startsWith("pay_")))
    ? incomingTx
    : String(existingOrder?.tx || ("TXN-KV-" + day.replace(/-/g, "") + "-" + courseId)).slice(0, 60);
  const studentName = String(raw.studentName || raw.name || existingOrder?.name || "").trim();
  const phone = preferPhoneMerge(existingOrder?.phone, raw.phone);

  const order = sanitizeOrder({
    ...(existingOrder || {}),
    id,
    email: studentEmail,
    name: studentName,
    phone: phone || undefined,
    courseId,
    amount,
    discount,
    tax: 0,
    net,
    status: "PAID",
    creatorEmail: creatorEmail || existingOrder?.creatorEmail || "",
    referralCode: String(raw.referralCode || existingOrder?.referralCode || creatorStaff?.referralCode || ""),
    creatorId: String(raw.creatorId || existingOrder?.creatorId || creatorStaff?.creatorId || ""),
    source: String(raw.source || existingOrder?.source || (creatorEmail ? "course_owner" : "checkout")),
    tx,
    at
  });
  const payment = sanitizePayment({
    id: "pay-" + id,
    orderId: id,
    email: studentEmail,
    amount: net,
    status: "SUCCESS",
    method: String(raw.method || "razorpay").slice(0, 20),
    tx,
    at
  });
  const enroll = sanitizeEnroll({
    name: order.name,
    email: studentEmail,
    courseId,
    phone: phone || undefined,
    at
  });
  const user = sanitizeUser({
    name: order.name,
    email: studentEmail,
    phone: phone || undefined,
    created: at
  });
  const commission = buildCommissionForOrder({
    order,
    staffRows,
    existingOrders: current.orders,
    existingCommissions: current.commissions
  });
  return mergeWriteCommerceDoc(env, {
    orders: [order],
    payments: [payment],
    enrolls: [enroll],
    users: [user],
    commissions: commission ? [commission] : []
  }, creatorEmail || studentEmail || "checkout@bizgarh.com");
}

function isoFromIstDay(ymd, hour) {
  const h = String(Number(hour) || 12).padStart(2, "0");
  const ms = Date.parse(String(ymd || "") + "T" + h + ":00:00+05:30");
  if (!Number.isFinite(ms)) return new Date().toISOString();
  return new Date(ms).toISOString();
}

async function listAllKeys(kv, prefix) {
  const out = [];
  let cursor;
  do {
    const listed = await kv.list({ prefix, cursor });
    (listed.keys || []).forEach((k) => out.push(k.name));
    cursor = listed.list_complete ? undefined : listed.cursor;
  } while (cursor);
  return out;
}

/**
 * Import PAID sales from digest:/sale: KV keys into the commerce ledger.
 * Only materializes student-level rows when a matching sale: key exists
 * (real student email). Digest aggregates are always returned in digestSummary.
 */
export async function importDigestsIntoCommerce(env, opts) {
  const kv = salesKv(env);
  if (!kv || typeof kv.list !== "function") {
    return { imported: 0, digestSummary: null, doc: null };
  }
  const { doc: current, reconciled } = await readCommerceDoc(env);
  const scanTtlMs = Number(opts?.scanTtlMs) || 5 * 60 * 1000;
  const lastScanned = Date.parse(current?.digestSummary?.scannedAt || "");
  if (!opts?.forceScan && !reconciled && Number.isFinite(lastScanned) && (Date.now() - lastScanned) < scanTtlMs) {
    return { imported: 0, digestSummary: current.digestSummary, doc: current };
  }
  const digestKeys = await listAllKeys(kv, "digest:");
  const saleKeys = await listAllKeys(kv, "sale:");

  // sale:YYYY-MM-DD:student@mail:courseId
  const salesByDateCourse = new Map();
  saleKeys.forEach((name) => {
    const parts = String(name).split(":");
    if (parts.length < 4) return;
    const date = parts[1];
    const courseId = parts[parts.length - 1];
    const studentEmail = parts.slice(2, -1).join(":");
    if (!date || !courseId || !validEmail(studentEmail) || isTestAccessEmail(studentEmail)) return;
    const k = date + "|" + courseId;
    if (!salesByDateCourse.has(k)) salesByDateCourse.set(k, []);
    salesByDateCourse.get(k).push(normEmail(studentEmail));
  });

  const creators = {};
  const newOrders = [];
  const newPayments = [];
  const newEnrolls = [];
  const newUsers = [];
  let imported = 0;

  for (const key of digestKeys) {
    let row;
    try {
      row = JSON.parse((await kv.get(key)) || "null");
    } catch {
      continue;
    }
    if (!row || !Number(row.sales)) continue;
    const creatorEmail = normEmail(row.creatorEmail);
    if (!validEmail(creatorEmail)) continue;
    const date = String(row.date || key.split(":")[1] || "");
    if (!creators[creatorEmail]) {
      creators[creatorEmail] = {
        sales: 0,
        gross: 0,
        earning: 0,
        days: [],
        courses: {},
        isRehan: REHAN_EMAILS.has(creatorEmail)
      };
    }
    const csum = creators[creatorEmail];
    csum.sales += Number(row.sales) || 0;
    csum.gross += Number(row.gross) || 0;
    csum.earning += Number(row.earning) || 0;
    csum.days.push({
      date,
      sales: Number(row.sales) || 0,
      gross: Number(row.gross) || 0,
      earning: Number(row.earning) || 0,
      courses: row.courses || {}
    });
    Object.entries(row.courses || {}).forEach(([courseId, info]) => {
      if (!csum.courses[courseId]) csum.courses[courseId] = { title: info?.title || courseId, sales: 0, earning: 0 };
      csum.courses[courseId].sales += Number(info?.sales) || 0;
      csum.courses[courseId].earning += Number(info?.earning) || 0;
      csum.courses[courseId].title = info?.title || csum.courses[courseId].title;

      const saleList = salesByDateCourse.get(date + "|" + courseId) || [];
      const perSale = Number(row.sales) > 0
        ? Math.round((Number(row.gross) || 0) / Number(row.sales))
        : 0;
      const courseSales = Number(info?.sales) || 0;
      // Prefer per-course share of gross when possible.
      const courseGross = courseSales > 0 && Number(row.sales) > 0
        ? Math.round((Number(row.gross) || 0) * (courseSales / Number(row.sales)))
        : perSale * courseSales;
      const unit = courseSales > 0 ? Math.round(courseGross / courseSales) : perSale;

      saleList.slice(0, courseSales || saleList.length).forEach((studentEmail, idx) => {
        const at = isoFromIstDay(date, 10 + (idx % 8));
        const id = orderIdFor(studentEmail, courseId, date);
        if (asArray(current.orders).some((o) => o.id === id || (o.email === studentEmail && o.courseId === courseId && String(o.status || "").toUpperCase() !== "REFUNDED"))) {
          return;
        }
        if (newOrders.some((o) => o.id === id || (o.email === studentEmail && o.courseId === courseId))) return;
        const amount = unit || perSale;
        const order = sanitizeOrder({
          id,
          email: studentEmail,
          name: "",
          courseId,
          amount,
          net: amount,
          status: "PAID",
          creatorEmail,
          source: "digest_import",
          tx: ("TXN-DG-" + date.replace(/-/g, "") + "-" + String(idx + 1)).slice(0, 60),
          at
        });
        if (!order) return;
        newOrders.push(order);
        newPayments.push(sanitizePayment({
          id: "pay-" + id,
          orderId: id,
          email: studentEmail,
          amount,
          status: "SUCCESS",
          method: "upi",
          tx: order.tx,
          at
        }));
        newEnrolls.push(sanitizeEnroll({ email: studentEmail, courseId, at }));
        newUsers.push(sanitizeUser({ email: studentEmail, created: at }));
        imported += 1;
      });
    });
  }

  const rehan = Object.entries(creators)
    .filter(([email, row]) => row.isRehan || REHAN_EMAILS.has(email))
    .reduce((acc, [, row]) => ({
      sales: acc.sales + row.sales,
      gross: acc.gross + row.gross,
      earning: acc.earning + row.earning
    }), { sales: 0, gross: 0, earning: 0 });

  const allCreators = Object.values(creators).reduce((acc, row) => ({
    sales: acc.sales + (Number(row.sales) || 0),
    gross: acc.gross + (Number(row.gross) || 0),
    earning: acc.earning + (Number(row.earning) || 0),
    count: acc.count + 1
  }), { sales: 0, gross: 0, earning: 0, count: 0 });

  const digestSummary = {
    scannedAt: new Date().toISOString(),
    digestKeyCount: digestKeys.length,
    saleKeyCount: saleKeys.length,
    // Per-creator breakdown (every sub-admin / creator with digests).
    creators,
    creatorCount: allCreators.count,
    totalSales: allCreators.sales,
    totalGross: allCreators.gross,
    totalEarning: allCreators.earning,
    // Backward-compatible Rehan rollup (also in creators[rrehann3377@gmail.com]).
    rehanSales: rehan.sales,
    rehanGross: rehan.gross,
    rehanEarning: rehan.earning,
    imported
  };

  // Backfill missing commission rows for PAID creator orders (digest or legacy).
  const staffRes = await readStaffDoc(env).catch(() => ({ doc: null }));
  const staffRows = asArray(staffRes?.doc?.staff);
  const allOrders = [...asArray(current.orders), ...newOrders];
  const accCommissions = [...asArray(current.commissions)];
  const newCommissions = [];
  allOrders.forEach((order) => {
    const cm = buildCommissionForOrder({
      order,
      staffRows,
      existingOrders: allOrders,
      existingCommissions: accCommissions
    });
    if (cm) {
      newCommissions.push(cm);
      accCommissions.push(cm);
    }
  });

  const prevSum = current?.digestSummary || null;
  const summaryChanged = !prevSum
    || prevSum.digestKeyCount !== digestSummary.digestKeyCount
    || prevSum.saleKeyCount !== digestSummary.saleKeyCount
    || prevSum.totalSales !== digestSummary.totalSales
    || prevSum.totalGross !== digestSummary.totalGross;

  let doc = current;
  if (reconciled || imported > 0 || newCommissions.length > 0 || (opts?.persistSummary && summaryChanged)) {
    doc = await mergeWriteCommerceDoc(env, {
      orders: newOrders,
      payments: newPayments.filter(Boolean),
      enrolls: newEnrolls.filter(Boolean),
      commissions: newCommissions,
      users: newUsers.filter(Boolean),
      digestSummary
    }, "digest-import@bizgarh.com");
  } else {
    doc = { ...current, digestSummary };
  }

  return { imported, digestSummary, doc };
}
