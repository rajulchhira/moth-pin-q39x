import { pagesHandler } from "../_shared/adapt.js";
import {
  createRazorpayOrder,
  razorpayKeyId,
  razorpayReady
} from "../_shared/razorpay.js";
import { requireIndiaMobile } from "../_shared/phone.js";
import { coursePriceBreakdown, serverCoursePrice } from "../_shared/pricing.js";
import { readLearnerSession } from "../_shared/session.js";
import { updateAuthUserProfile } from "../_shared/auth-users.js";

function cors(origin) {
  const allow = [
    "https://bizgarh.com",
    "https://www.bizgarh.com",
    "http://127.0.0.1:5510",
    "http://127.0.0.1:5500",
    "http://localhost:5510",
    "http://localhost:5500"
  ];
  return {
    "Access-Control-Allow-Origin": allow.includes(origin) ? origin : "https://bizgarh.com",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Cache-Control": "no-store"
  };
}

function json(event, body, status) {
  const origin = String((event.headers || {}).origin || (event.headers || {}).Origin || "");
  return {
    statusCode: status || 200,
    headers: { "Content-Type": "application/json; charset=utf-8", ...cors(origin) },
    body: JSON.stringify(body)
  };
}

async function handler(event) {
  const origin = String((event.headers || {}).origin || (event.headers || {}).Origin || "");
  if (event.httpMethod === "OPTIONS") {
    return { statusCode: 204, headers: cors(origin), body: "" };
  }
  if (event.httpMethod !== "POST") {
    return json(event, { ok: false, error: "POST only", ready: razorpayReady() }, 405);
  }
  if (!razorpayReady()) {
    return json(event, { ok: false, error: "Razorpay is not configured", ready: false }, 401);
  }

  let body = {};
  try { body = JSON.parse(event.body || "{}"); } catch { body = {}; }

  // The price always comes from the KV catalog — never from the browser — so a stale
  // seed price (or a tampered request) can't charge the wrong amount.
  const clientNotes = body.notes && typeof body.notes === "object" ? body.notes : {};
  const courseId = String(body.courseId || clientNotes.courseId || "").trim().slice(0, 80);
  if (!courseId || !/^[A-Za-z0-9_-]+$/.test(courseId)) {
    return json(event, { ok: false, error: "courseId is required" }, 400);
  }
  const priced = await serverCoursePrice(event.env, courseId);
  if (!priced.ok) {
    return json(event, { ok: false, error: "Could not load the course price. Please refresh and try again." }, 503);
  }
  // desk379: the learner pays the base price + 18% GST + 2% platform fee.
  const bill = coursePriceBreakdown(priced.price);
  const amount = bill.totalPaise;
  if (!Number.isInteger(amount) || bill.basePaise < 100) {
    return json(event, { ok: false, error: "This course is free — no payment needed.", free: true }, 400);
  }

  const currency = "INR";
  const receipt = (`course_${courseId}`).slice(0, 40);
  // The paid course is unlocked for this email, so an order must carry one: the signed-in
  // session's email when there is one, else the logged-in browser's. Never an order nobody
  // can be matched to after paying.
  const session = readLearnerSession(event);
  const email = String((session && session.email) || body.email || clientNotes.email || "").trim().toLowerCase().slice(0, 120);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return json(event, { ok: false, code: "signed_out", error: "Please log in before buying this course." }, 401);
  }
  const name = String(body.name || clientNotes.name || "").replace(/[\r\n<>"]/g, "").trim().slice(0, 80);
  if (!name) {
    return json(event, { ok: false, code: "name_required", error: "Name is required." }, 400);
  }
  const phoneCheck = requireIndiaMobile(body.phone || clientNotes.phone);
  if (!phoneCheck.ok) {
    return json(event, { ok: false, code: phoneCheck.code, error: phoneCheck.error }, 400);
  }
  const phone = phoneCheck.phone;
  // The breakdown rides on the Razorpay order, so the sale is recorded at the base price later.
  const notes = {
    courseId, email, name, phone,
    basePaise: String(bill.basePaise),
    gstPaise: String(bill.gstPaise),
    feePaise: String(bill.feePaise)
  };

  // Keep auth_user profile in sync so Control Students / CRM see the number.
  try {
    await updateAuthUserProfile({
      env: event.env,
      email,
      name,
      phone,
      now: Date.now()
    });
  } catch { /* order still proceeds; profile is best-effort */ }

  try {
    const order = await createRazorpayOrder({ amount, currency, receipt, notes });
    return json(event, {
      ok: true,
      order_id: order.id,
      amount: order.amount,
      currency: order.currency || currency,
      key_id: razorpayKeyId(),
      breakdown: { base: bill.basePaise / 100, gst: bill.gstPaise / 100, platformFee: bill.feePaise / 100, total: bill.totalPaise / 100 },
      phone,
      name
    });
  } catch (err) {
    const status = err.status || 500;
    return json(event, {
      ok: false,
      error: err.message || "Could not create order",
      ready: razorpayReady()
    }, status);
  }
}

export const onRequest = pagesHandler(handler);
