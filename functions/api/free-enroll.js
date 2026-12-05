/**
 * POST /api/free-enroll  { courseId, name, phone }
 * Free / ₹0 classroom enroll with required India mobile + name.
 * Records access + commerce order/enroll/user, updates auth_user profile.
 */

import { pagesHandler } from "../_shared/adapt.js";
import { updateAuthUserProfile } from "../_shared/auth-users.js";
import { appendCommerceSale, resolveCourseOwnerEmail } from "../_shared/commerce.js";
import { recordCreatorSale } from "../_shared/digest.js";
import { recordLearnerAccess } from "../_shared/entitlement.js";
import { requireIndiaMobile } from "../_shared/phone.js";
import { serverCoursePrice, serverCreatorShare } from "../_shared/pricing.js";
import { readLearnerSession } from "../_shared/session.js";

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
    return json(event, { ok: false, error: "POST only" }, 405);
  }

  let body = {};
  try { body = JSON.parse(event.body || "{}"); } catch { body = {}; }

  const session = readLearnerSession(event);
  const email = String((session && session.email) || body.email || "").trim().toLowerCase().slice(0, 120);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return json(event, { ok: false, code: "signed_out", error: "Please log in before enrolling." }, 401);
  }

  const courseId = String(body.courseId || "").trim().slice(0, 80);
  if (!courseId || !/^[A-Za-z0-9_-]+$/.test(courseId)) {
    return json(event, { ok: false, code: "bad_course", error: "courseId is required" }, 400);
  }

  const name = String(body.name || "").replace(/[\r\n<>"]/g, "").trim().slice(0, 100);
  if (!name) {
    return json(event, { ok: false, code: "name_required", error: "Name is required." }, 400);
  }

  const phoneCheck = requireIndiaMobile(body.phone);
  if (!phoneCheck.ok) {
    return json(event, { ok: false, code: phoneCheck.code, error: phoneCheck.error }, 400);
  }
  const phone = phoneCheck.phone;

  const priced = await serverCoursePrice(event.env, courseId);
  if (!priced.ok) {
    return json(event, { ok: false, error: "Could not load the course. Please refresh and try again." }, 503);
  }
  if (!(Number(priced.price) === 0)) {
    return json(event, {
      ok: false,
      code: "not_free",
      error: "This course requires payment. Use checkout instead."
    }, 400);
  }

  // Persist name + phone on auth_user (prefer better phone — handled inside update).
  try {
    await updateAuthUserProfile({
      env: event.env,
      email,
      name,
      phone,
      now: Date.now()
    });
  } catch { /* profile write is best-effort alongside enroll */ }

  const at = new Date().toISOString();
  await recordLearnerAccess(event.env, email, courseId, { amount: 0, at }).catch(() => null);

  const owner = resolveCourseOwnerEmail(priced.catalogDoc, courseId, "");
  if (owner) {
    try {
      const share = await serverCreatorShare(event.env, owner, courseId);
      if (share) {
        await recordCreatorSale(event.env, {
          ...share,
          studentEmail: email,
          courseId,
          title: priced.title || courseId,
          amount: 0
        });
      }
    } catch { /* digest best-effort */ }
  }

  const doc = await appendCommerceSale(event.env, {
    studentEmail: email,
    studentName: name,
    phone,
    courseId,
    amount: 0,
    net: 0,
    source: owner ? "course_owner" : "free_enroll",
    at
  }).catch(() => null);

  return json(event, {
    ok: true,
    courseId,
    phone,
    name,
    recorded: !!doc,
    updatedAt: doc?.updatedAt || at
  });
}

export const onRequest = pagesHandler(handler);
