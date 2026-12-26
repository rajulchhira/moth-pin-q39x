/**
 * One trusted write path for paid course sales, shared by /api/verify-payment (browser
 * handler) and /api/razorpay-webhook (server-to-server backup when the tab never returns).
 * Course, learner and amount come from Razorpay's own order record (set by create-order),
 * owner + commission from the KV catalog / staff roster — never from the request body.
 */

import { appendCommerceSale, readCommerceDoc, resolveCourseOwnerEmail } from "./commerce.js";
import { recordCreatorSale } from "./digest.js";
import { fetchRazorpayOrder } from "./razorpay.js";
import { serverCoursePrice, serverCreatorShare } from "./pricing.js";
import { recordLearnerAccess } from "./entitlement.js";

function normEmail(raw) {
  return String(raw || "").trim().toLowerCase();
}

function validEmail(raw) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(raw || ""));
}

function saleError(message, status) {
  const err = new Error(message);
  err.status = status || 400;
  return err;
}

/**
 * @param env  Pages env (SALES KV)
 * @param p    { orderId, paymentId, email?, name?, courseId?, order? (already-fetched Razorpay order), method? ("google_play") }
 * @returns    { doc, courseId, email, amount }
 */
export async function recordVerifiedSale(env, p) {
  const orderId = String(p.orderId || "").trim();
  const paymentId = String(p.paymentId || "").trim().slice(0, 60);
  const rzOrder = p.order || await fetchRazorpayOrder(orderId);
  const notes = (rzOrder && rzOrder.notes && typeof rzOrder.notes === "object") ? rzOrder.notes : {};

  const requestedCourse = String(p.courseId || "").trim().slice(0, 80);
  const noteCourse = String(notes.courseId || "").trim().slice(0, 80);
  if (noteCourse && requestedCourse && noteCourse !== requestedCourse) {
    throw saleError("This payment was made for a different course", 400);
  }
  const courseId = noteCourse || requestedCourse;
  const email = normEmail(notes.email || p.email);
  if (!courseId || !validEmail(email)) {
    throw saleError("Missing course or learner email for this payment", 400);
  }

  // Amount: what Razorpay says this order was for; fall back to the catalog price.
  let amount = rzOrder && Number(rzOrder.amount) > 0 ? Number(rzOrder.amount) / 100 : NaN;
  const priced = await serverCoursePrice(env, courseId).catch(() => ({ ok: false }));
  if (!Number.isFinite(amount)) {
    if (!priced.ok) throw saleError("Could not confirm the course price", 503);
    amount = priced.price;
  }


  // desk379: orders carry their breakdown. The ledger, commission and creator digest use the
  // base price; GST and the platform fee are kept beside it. Older orders have no breakdown,
  // so their whole amount is the base price.
  const paid = amount;
  const notePaise = (k) => { const v = Number(notes[k]); return Number.isFinite(v) && v >= 0 ? v / 100 : NaN; };
  const noteBase = notePaise("basePaise");
  const gst = Number.isFinite(noteBase) ? (notePaise("gstPaise") || 0) : 0;
  const platformFee = Number.isFinite(noteBase) ? (notePaise("feePaise") || 0) : 0;
  if (Number.isFinite(noteBase) && noteBase > 0) amount = noteBase;
  // Same Razorpay payment can't unlock a second course.
  const ledger = await readCommerceDoc(env).catch(() => null);
  const reused = (ledger && Array.isArray(ledger.doc && ledger.doc.orders) ? ledger.doc.orders : []).find((o) =>
    o && paymentId && String(o.tx || "") === paymentId && String(o.courseId || "") !== courseId
  );
  if (reused) throw saleError("This payment is already used for another course", 409);

  // 1) The learner's own access key — tiny, per-email, written first so the course unlocks
  //    even if the shared ledger write below races with another sale.
  const at = new Date().toISOString();
  await recordLearnerAccess(env, email, courseId, { paymentId, amount, at });

  // 2) Shared ledger (Control dashboard). Re-check once: KV is last-write-wins, so a
  //    simultaneous sale elsewhere could have dropped this order.
  const saleRow = {
    studentEmail: email,
    studentName: String(notes.name || p.name || "").trim().slice(0, 80),
    phone: String(notes.phone || p.phone || "").trim().slice(0, 32),
    courseId,
    amount,
    net: amount,
    gst,
    platformFee,
    paid,
    discount: 0,
    creatorEmail: "",
    source: p.method || "razorpay",
    method: p.method || "razorpay",
    tx: paymentId,
    paymentId,
    at
  };
  let doc = await appendCommerceSale(env, saleRow);
  try {
    await new Promise((r) => setTimeout(r, 1200));
    const check = await readCommerceDoc(env);
    const present = (check && check.doc && Array.isArray(check.doc.orders) ? check.doc.orders : []).some((o) =>
      o && normEmail(o.email) === email && String(o.courseId || "") === courseId && String(o.status || "").toUpperCase() === "PAID"
    );
    if (check && check.ok && !present) doc = await appendCommerceSale(env, saleRow);
  } catch { /* access key already holds the purchase; webhook retries reconcile */ }

  // Creator day-close digest, with the commission rule read from the staff roster.
  try {
    const owner = resolveCourseOwnerEmail(priced && priced.catalogDoc, courseId, "");
    if (owner) {
      const share = await serverCreatorShare(env, owner, courseId);
      if (share) {
        await recordCreatorSale(env, {
          ...share,
          studentEmail: email,
          courseId,
          title: (priced && priced.title) || courseId,
          amount
        });
      }
    }
  } catch { /* digest is best-effort; the sale itself is recorded */ }

  return { doc, courseId, email, amount };
}
