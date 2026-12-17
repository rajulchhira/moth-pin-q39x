/**
 * Server-side source of truth for what a course costs and who owns it.
 * Paid sales must never trust price / owner / commission values sent by the browser.
 */

import { readCatalogDoc, readStaffDoc } from "./catalog.js";

function asArray(raw) {
  return Array.isArray(raw) ? raw : [];
}

function normEmail(raw) {
  return String(raw || "").trim().toLowerCase();
}

/**
 * Price in rupees for a course, read from the KV catalog (Control edits, then custom extras).
 * Returns { ok, price, title, catalogDoc } — ok:false when the catalog can't be read or the
 * course has no known price (callers must then refuse to charge / record a paid sale).
 */
export async function serverCoursePrice(env, courseId, catalogDoc) {
  const cid = String(courseId || "").trim();
  if (!cid) return { ok: false, error: "courseId required" };
  let doc = catalogDoc;
  if (!doc) {
    const res = await readCatalogDoc(env).catch(() => ({ ok: false }));
    if (!res || !res.ok) return { ok: false, error: "Catalog unavailable" };
    doc = res.doc;
  }
  const edits = doc && doc.edits && typeof doc.edits === "object" ? doc.edits : {};
  const edit = edits[cid] && typeof edits[cid] === "object" ? edits[cid] : {};
  const extra = asArray(doc && doc.extras).find((c) => c && String(c.id || "") === cid) || null;
  const raw = edit.price != null && edit.price !== "" ? edit.price : (extra ? extra.price : undefined);
  const price = Number(raw);
  if (raw == null || raw === "" || !Number.isFinite(price) || price < 0) {
    return { ok: false, error: "Price unavailable for this course", catalogDoc: doc };
  }
  return {
    ok: true,
    price,
    title: String(edit.title || (extra && extra.title) || cid),
    catalogDoc: doc
  };
}

/** A non-refunded PAID order for this learner + course, if the ledger already has one. */
export function paidOrderFor(commerceDoc, email, courseId) {
  const mail = normEmail(email);
  const cid = String(courseId || "");
  return asArray(commerceDoc && commerceDoc.orders).find((o) =>
    o
    && normEmail(o.email) === mail
    && String(o.courseId || "") === cid
    && String(o.status || "").toUpperCase() === "PAID"
  ) || null;
}

/**
 * Commission rule for a creator, mirrored from the browser's creatorShareFor() but read
 * from the KV staff roster instead of trusting the request.
 */
export async function serverCreatorShare(env, creatorEmail, courseId, staffDoc) {
  const mail = normEmail(creatorEmail);
  if (!mail) return null;
  let doc = staffDoc;
  if (!doc) {
    const res = await readStaffDoc(env).catch(() => null);
    doc = res && res.doc;
  }
  const row = asArray(doc && doc.staff).find((s) => s && normEmail(s.email) === mail) || null;
  const rule = (row && row.commission) || { type: "percent", newSale: 20 };
  const courseRule = asArray(rule.courses).find((x) => x && x.courseId === courseId) || null;
  const shareType = (courseRule && courseRule.type) || rule.type || "percent";
  const shareRate = courseRule ? Number(courseRule.value) : Number(rule.newSale || 20);
  return {
    creatorEmail: mail,
    creatorName: String((row && row.name) || ""),
    shareType,
    shareRate
  };
}

/** desk379: every paid course is charged base + 18% GST + 2% platform fee. Keep in sync with js/app.js. */
export const COURSE_GST_PERCENT = 18;
export const COURSE_PLATFORM_FEE_PERCENT = 2;

/**
 * Price breakdown in paise (whole numbers, so ₹449 → GST 8082, fee 898, total 53880).
 * The base price stays what the catalog says; only the amount charged grows.
 */
export function coursePriceBreakdown(basePrice) {
  const basePaise = Math.max(0, Math.round((Number(basePrice) || 0) * 100));
  const gstPaise = Math.round(basePaise * COURSE_GST_PERCENT / 100);
  const feePaise = Math.round(basePaise * COURSE_PLATFORM_FEE_PERCENT / 100);
  return { basePaise, gstPaise, feePaise, totalPaise: basePaise + gstPaise + feePaise };
}
