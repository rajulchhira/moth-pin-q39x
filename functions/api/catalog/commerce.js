/**
 * GET  /api/catalog/commerce — shared Control commerce ledger (KV).
 *   Staff: full orders/payments/enrolls + digest import/summary (all creators).
 * PUT  /api/catalog/commerce — control merge write (staff session).
 * POST /api/catalog/commerce —
 *   Staff: merge write (same as PUT).
 *   Trusted origin + body.sale: append one FREE enrolment (public beacon). Paid sales
 *   are accepted here only from staff; learners' paid sales go through verify-payment.
 *   Trusted origin + body.action=my_enrolls + email: learner's enrolls/courseIds
 *   only (cross-device My Courses hydrate — no full ledger).
 *   Trusted origin + body.action=learner_counts: per-course unique PAID/enroll
 *   counts for public course cards (no PII).
 */

import { pagesHandler } from "../../_shared/adapt.js";
import {
  parseJsonBody,
  resolveSocialActor,
  socialCors,
  socialJson
} from "../../_shared/social-auth.js";
import { readCatalogDoc } from "../../_shared/catalog.js";
import { serverCoursePrice } from "../../_shared/pricing.js";
import { learnerAccessFromDoc, readLearnerAccess } from "../../_shared/entitlement.js";
import { readLearnerSession } from "../../_shared/session.js";
import {
  appendCommerceSale,
  catalogCourseIdsForTestAccess,
  emptyCommerceDoc,
  importDigestsIntoCommerce,
  isTestAccessEmail,
  learnerCountsFromDoc,
  findEnroll,
  mergeWriteCommerceDoc,
  readCommerceDoc,
  stripNewGrantEnrolls,
  summarizeSales
} from "../../_shared/commerce.js";
import { requireIndiaMobile } from "../../_shared/phone.js";

function assertStaff(actor) {
  if (!actor || !actor.email) {
    const err = new Error("Sign in as staff to read or update commerce");
    err.status = 401;
    err.code = "unauthorized";
    throw err;
  }
}

function header(event, name) {
  const headers = event.headers || {};
  const lower = name.toLowerCase();
  for (const [k, v] of Object.entries(headers)) {
    if (String(k).toLowerCase() === lower) return String(v || "");
  }
  return "";
}

const TRUSTED_ORIGINS = new Set([
  "https://bizgarh.com",
  "https://www.bizgarh.com",
  "http://127.0.0.1:5510",
  "http://127.0.0.1:5500",
  "http://localhost:5510",
  "http://localhost:5500"
]);

function isTrustedOriginValue(origin) {
  if (!origin) return false;
  if (TRUSTED_ORIGINS.has(origin)) return true;
  // Cloudflare Pages branch previews (PR testing).
  try {
    const host = new URL(origin).hostname;
    return host === "bizgarh.pages.dev" || host.endsWith(".bizgarh.pages.dev");
  } catch {
    return false;
  }
}

function isTrustedBrowserOrigin(event) {
  const origin = header(event, "origin");
  if (isTrustedOriginValue(origin)) return true;
  const referer = header(event, "referer");
  if (!referer) return false;
  try {
    return isTrustedOriginValue(new URL(referer).origin);
  } catch {
    return false;
  }
}

function normEmail(email) {
  return String(email || "").trim().toLowerCase();
}


async function handler(event) {
  const origin = String((event.headers || {}).origin || (event.headers || {}).Origin || "");
  if (event.httpMethod === "OPTIONS") {
    return { statusCode: 204, headers: socialCors(origin), body: "" };
  }

  try {
    if (event.httpMethod === "GET") {
      const actor = resolveSocialActor(event, {});
      assertStaff(actor);
      const { ok, missing, doc, error } = await readCommerceDoc(event.env);
      if (!ok && missing === "kv") {
        return socialJson(event, {
          ok: false,
          error: "SALES KV binding missing",
          code: "kv_missing",
          ...emptyCommerceDoc()
        }, 503);
      }
      // Scan digests for every creator (any sub-admin), throttled to avoid KV writes on live polls.
      const qs = event.queryStringParameters || {};
      const forceScan = qs.scan === "1" || qs.force === "1";
      const imported = await importDigestsIntoCommerce(event.env, { persistSummary: true, forceScan });
      const out = imported.doc || doc;
      return socialJson(event, {
        ok: true,
        source: missing === "empty" && !(out.orders || []).length ? "empty" : "kv",
        parseError: error || null,
        version: out.version,
        updatedAt: out.updatedAt,
        updatedBy: out.updatedBy,
        orders: out.orders || [],
        payments: out.payments || [],
        enrolls: out.enrolls || [],
        refunds: out.refunds || [],
        commissions: out.commissions || [],
        payouts: out.payouts || [],
        users: out.users || [],
        salesSummary: summarizeSales(out),
        digestSummary: imported.digestSummary || out.digestSummary || null,
        imported: imported.imported || 0
      });
    }

    if (event.httpMethod === "PUT" || event.httpMethod === "POST" || event.httpMethod === "PATCH") {
      const body = parseJsonBody(event);
      const actor = resolveSocialActor(event, body);

      // Public per-course learner counts (unique PAID + enroll emails) — no PII.
      if (event.httpMethod === "POST" && body && (body.action === "learner_counts" || body.learnerCounts === true)) {
        if (!isTrustedBrowserOrigin(event) && !actor?.email) {
          return socialJson(event, { ok: false, error: "Forbidden", code: "forbidden" }, 403);
        }
        const { ok, missing, doc, error } = await readCommerceDoc(event.env);
        if (!ok && missing === "kv") {
          return socialJson(event, {
            ok: false,
            error: "SALES KV binding missing",
            code: "kv_missing",
            counts: {},
            totalLearners: 0,
            courseCount: 0
          }, 503);
        }
        const stats = learnerCountsFromDoc(doc || emptyCommerceDoc());
        return socialJson(event, {
          ok: true,
          source: missing === "empty" ? "empty" : "kv",
          parseError: error || null,
          updatedAt: doc?.updatedAt || null,
          counts: stats.counts,
          totalLearners: stats.totalLearners,
          courseCount: stats.courseCount
        });
      }

      // Learner My Courses hydrate — only that email's enrolls / PAID course ids.
      if (event.httpMethod === "POST" && body && (body.action === "my_enrolls" || body.myEnrolls === true)) {
        if (!isTrustedBrowserOrigin(event) && !actor?.email) {
          return socialJson(event, { ok: false, error: "Forbidden", code: "forbidden" }, 403);
        }
        // Learners only see their OWN purchases (signed session); staff may look up anyone.
        let email = "";
        if (actor?.email) {
          email = normEmail(body.email || actor.email);
        } else {
          const learner = readLearnerSession(event);
          if (!learner) {
            return socialJson(event, { ok: false, error: "Please log in again.", code: "signed_out" }, 401);
          }
          email = normEmail(learner.email);
        }
        if (!email || !email.includes("@")) {
          return socialJson(event, { ok: false, error: "Email required", code: "bad_email" }, 400);
        }
        if (isTestAccessEmail(email)) {
          const catalogRes = await readCatalogDoc(event.env).catch(() => ({ doc: null }));
          const courseIds = catalogCourseIdsForTestAccess(catalogRes?.doc);
          const enrolls = courseIds.map((courseId) => ({
            email,
            courseId,
            source: "test_access"
          }));
          return socialJson(event, {
            ok: true,
            email,
            source: "test_access",
            grantAll: true,
            parseError: null,
            enrolls,
            courseIds
          });
        }
        const { ok, missing, doc, error } = await readCommerceDoc(event.env);
        if (!ok && missing === "kv") {
          return socialJson(event, {
            ok: false,
            error: "SALES KV binding missing",
            code: "kv_missing",
            email,
            enrolls: [],
            courseIds: []
          }, 503);
        }
        const access = learnerAccessFromDoc(doc || emptyCommerceDoc(), email);
        const own = await readLearnerAccess(event.env, email);
        own.courseIds.forEach((cid) => {
          if (access.courseIds.includes(cid)) return;
          access.courseIds.push(cid);
          const item = own.items.find((x) => String(x.courseId) === cid) || {};
          access.enrolls.push({ email, courseId: cid, at: item.at || "", source: "purchase" });
        });
        return socialJson(event, {
          ok: true,
          email,
          source: missing === "empty" ? "empty" : "kv",
          parseError: error || null,
          enrolls: access.enrolls,
          courseIds: access.courseIds
        });
      }

      // Public purchase beacon: one PAID sale for any course owner / sub-admin.
      if (event.httpMethod === "POST" && body && body.sale && typeof body.sale === "object") {
        if (!actor?.email && !isTrustedBrowserOrigin(event)) {
          return socialJson(event, { ok: false, error: "Forbidden", code: "forbidden" }, 403);
        }
        const sale = body.sale;
        if (isTestAccessEmail(sale.studentEmail || sale.email)) {
          return socialJson(event, {
            ok: true,
            appended: false,
            skipped: "test_access"
          });
        }
        // Public callers may only record FREE enrolments. Paid sales are written solely by
        // /api/verify-payment and /api/razorpay-webhook after Razorpay confirms the payment.
        let phone = String(sale.phone || "").trim();
        if (!actor?.email) {
          const priced = await serverCoursePrice(event.env, sale.courseId).catch(() => ({ ok: false }));
          if (!priced.ok || priced.price !== 0) {
            return socialJson(event, { ok: true, appended: false, skipped: "paid_requires_verify" });
          }
          const phoneCheck = requireIndiaMobile(sale.phone);
          if (!phoneCheck.ok) {
            return socialJson(event, { ok: false, code: phoneCheck.code, error: phoneCheck.error }, 400);
          }
          phone = phoneCheck.phone;
          sale.amount = 0;
          sale.net = 0;
          sale.creatorEmail = "";
        }
        const doc = await appendCommerceSale(event.env, {
          creatorEmail: sale.creatorEmail,
          studentEmail: sale.studentEmail || sale.email,
          studentName: sale.studentName || sale.name || "",
          phone,
          courseId: sale.courseId,
          amount: sale.net != null ? sale.net : sale.amount,
          source: sale.source || "course_owner",
          referralCode: sale.referralCode || "",
          creatorId: sale.creatorId || "",
          tx: sale.tx || "",
          at: sale.at || new Date().toISOString()
        });
        if (!doc) {
          return socialJson(event, { ok: false, error: "Invalid sale", code: "bad_sale" }, 400);
        }
        return socialJson(event, {
          ok: true,
          appended: true,
          version: doc.version,
          updatedAt: doc.updatedAt,
          orders: doc.orders,
          payments: doc.payments,
          enrolls: doc.enrolls,
          commissions: doc.commissions,
          payouts: doc.payouts || []
        });
      }

      assertStaff(actor);

      // Owner/superadmin manual course grant (no order, no payment, source:"grant").
      if (body && (body.action === "grant_access" || body.grantAccess === true)) {
        if (!actor.canMutate) {
          return socialJson(event, {
            ok: false,
            error: "Only owner / superadmin can grant course access",
            code: "forbidden"
          }, 403);
        }
        const enrollIn = body.enroll && typeof body.enroll === "object" ? body.enroll : {};
        const email = normEmail(body.email || enrollIn.email);
        const courseId = String(body.courseId || enrollIn.courseId || "").trim().slice(0, 80);
        const name = String(body.name || enrollIn.name || "").trim().slice(0, 120);
        const note = String(body.note || enrollIn.note || "").replace(/[\r\n<>]/g, " ").trim().slice(0, 200);
        if (!email || !email.includes("@")) {
          return socialJson(event, { ok: false, error: "Enter a valid email", code: "bad_email" }, 400);
        }
        if (!courseId) {
          return socialJson(event, { ok: false, error: "Pick a course", code: "bad_course" }, 400);
        }
        if (!name) {
          return socialJson(event, { ok: false, error: "Enter the student name", code: "bad_name" }, 400);
        }
        const { ok, missing, doc: current } = await readCommerceDoc(event.env);
        if (!ok && missing === "kv") {
          return socialJson(event, { ok: false, error: "SALES KV binding missing", code: "kv_missing" }, 503);
        }
        if (findEnroll(current, email, courseId)) {
          return socialJson(event, {
            ok: false,
            error: "Already enrolled in this course",
            code: "duplicate",
            email,
            courseId
          }, 409);
        }
        const at = String(body.at || enrollIn.at || new Date().toISOString());
        const enroll = { name, email, courseId, at, source: "grant" };
        if (note) enroll.note = note;
        const phone = String(body.phone || enrollIn.phone || "").trim().slice(0, 32);
        if (phone) enroll.phone = phone;
        const userRow = { name, email, created: at };
        if (phone) userRow.phone = phone;
        const doc = await mergeWriteCommerceDoc(event.env, { enrolls: [enroll], users: [userRow] }, actor.email);
        return socialJson(event, {
          ok: true,
          granted: true,
          enroll,
          version: doc.version,
          updatedAt: doc.updatedAt,
          updatedBy: doc.updatedBy,
          orders: doc.orders,
          payments: doc.payments,
          enrolls: doc.enrolls,
          refunds: doc.refunds,
          commissions: doc.commissions,
          payouts: doc.payouts || [],
          users: doc.users,
          digestSummary: doc.digestSummary
        });
      }

      // Staff merge push: keep creator sync, but only owners may add new grant enrolls.
      const { doc: currentForGrants } = await readCommerceDoc(event.env);
      const safeBody = actor.canMutate ? body : stripNewGrantEnrolls(currentForGrants, body);
      const doc = await mergeWriteCommerceDoc(event.env, safeBody, actor.email);
      return socialJson(event, {
        ok: true,
        version: doc.version,
        updatedAt: doc.updatedAt,
        updatedBy: doc.updatedBy,
        orders: doc.orders,
        payments: doc.payments,
        enrolls: doc.enrolls,
        refunds: doc.refunds,
        commissions: doc.commissions,
        payouts: doc.payouts || [],
        users: doc.users,
        digestSummary: doc.digestSummary
      });
    }

    return socialJson(event, { ok: false, error: "Method not allowed", code: "method" }, 405);
  } catch (err) {
    return socialJson(event, {
      ok: false,
      error: err.message || "error",
      code: err.code || ""
    }, err.status || 500);
  }
}

export const onRequest = pagesHandler(handler);
