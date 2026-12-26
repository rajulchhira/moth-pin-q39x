/**
 * POST /api/play-purchase   (the Android app; needs the learner's login)
 *   { action: "start", courseId }                  may this account buy it, and under which ids
 *   { action: "verify", productId, purchaseToken } ask Google, open the course, record the sale
 * "verify" is safe to repeat: the app sends unfinished purchases again until it gets ok.
 */

import { pagesHandler } from "../_shared/adapt.js";
import { publicAuthUser, readAuthUser } from "../_shared/auth-users.js";
import { readCatalogDoc, salesKv } from "../_shared/catalog.js";
import { emptyCommerceDoc, readCommerceDoc } from "../_shared/commerce.js";
import { learnerAccessFromDoc, readLearnerAccess, recordLearnerAccess } from "../_shared/entitlement.js";
import {
  consumePlayPurchase, courseForProduct, fetchPlayPurchase, playAccountId, playProductId, playReady, sha256Hex
} from "../_shared/play.js";
import { coursePriceBreakdown, serverCoursePrice } from "../_shared/pricing.js";
import { recordVerifiedSale } from "../_shared/sale.js";
import { readLearnerSession } from "../_shared/session.js";

const RETRY = "Your payment is safe. The course will open in a few minutes — please keep the app open or come back soon.";

function reply(status, body) {
  return {
    statusCode: status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
    body: JSON.stringify(body)
  };
}

const fail = (status, code, error) => reply(status, { ok: false, code, error });

async function start(event, email, body) {
  const courseId = String(body.courseId || "").trim();
  if (!/^[A-Za-z0-9_-]{1,80}$/.test(courseId)) return fail(400, "bad_course", "courseId is required");
  if (!playReady()) return fail(503, "not_ready", "Buying in the app is not available yet. Please try again later.");
  const priced = await serverCoursePrice(event.env, courseId);
  if (!priced.ok) return fail(503, "price", "Could not load the course price. Please try again.");
  if (!(priced.price > 0)) return fail(400, "free", "This course is free.");
  const productId = playProductId(courseId);
  if (courseForProduct(priced.catalogDoc, productId) !== courseId) {
    return fail(503, "not_ready", "This course cannot be bought in the app yet.");
  }
  // Never take money for a course this account already has, or when that cannot be checked.
  const own = await readLearnerAccess(event.env, email);
  const ledger = await readCommerceDoc(event.env).catch(() => null);
  if (!ledger || !ledger.ok) return fail(503, "ledger", "Could not check your courses. Please try again.");
  const access = learnerAccessFromDoc(ledger.doc || emptyCommerceDoc(), email);
  if (own.courseIds.includes(courseId) || access.courseIds.includes(courseId)) {
    return fail(409, "owned", "You already have this course.");
  }
  return reply(200, { ok: true, courseId, productId, accountId: await playAccountId(email) });
}

async function verify(event, email, body) {
  const productId = String(body.productId || "").trim();
  const token = String(body.purchaseToken || "").trim();
  if (!/^[a-z0-9_.]{1,150}$/.test(productId) || !token || token.length > 2000) {
    return fail(400, "bad_purchase", "This purchase could not be read.");
  }
  const kv = salesKv(event.env);
  if (!kv || !playReady()) return fail(503, "retry", RETRY);

  let purchase;
  try {
    purchase = await fetchPlayPurchase(productId, token);
  } catch (err) {
    return err && err.status === 400
      ? fail(400, "bad_purchase", "Google Play could not confirm this payment.")
      : fail(503, "retry", RETRY);
  }
  const state = Number(purchase.purchaseState || 0); // 0 paid, 1 cancelled, 2 waiting for the money
  if (state === 2) {
    return fail(409, "pending", "Your payment is still pending. The course opens as soon as it is complete.");
  }
  if (state !== 0) return fail(400, "cancelled", "This payment was cancelled.");

  // One purchase opens one course for one account.
  const boundTo = String(purchase.obfuscatedExternalAccountId || "");
  const other = () => fail(409, "other_account", "This course was bought with a different Bizgarh account. Please log in with that account.");
  if (boundTo && boundTo !== await playAccountId(email)) return other();
  const claimKey = "play_token:" + await sha256Hex(token);
  let claim = null;
  try {
    claim = JSON.parse(await kv.get(claimKey) || "null");
  } catch {
    return fail(503, "retry", RETRY);
  }
  if (claim && claim.email !== email) return other();

  let courseId = claim ? String(claim.courseId) : "";
  if (!claim) {
    const cat = await readCatalogDoc(event.env).catch(() => null);
    if (!cat || !cat.ok) return fail(503, "retry", RETRY);
    courseId = courseForProduct(cat.doc, productId);
    if (!courseId) return fail(503, "retry", RETRY);

    // Test cards (0) and promo codes (1) bring no money: open the course, record no sale.
    const type = purchase.purchaseType;
    const paid = type == null || (Number(type) !== 0 && Number(type) !== 1);
    try {
      if (paid) {
        const priced = await serverCoursePrice(event.env, courseId, cat.doc);
        if (!priced.ok || !(priced.price > 0)) return fail(503, "retry", RETRY);
        const bill = coursePriceBreakdown(priced.price);
        const user = publicAuthUser((await readAuthUser(event.env, email).catch(() => ({}))).record) || {};
        await recordVerifiedSale(event.env, {
          paymentId: String(purchase.orderId || "") || "GP-" + claimKey.slice(-24),
          method: "google_play",
          order: {
            amount: bill.totalPaise,
            notes: {
              courseId,
              email,
              name: user.name || "",
              phone: user.phone || "",
              basePaise: String(bill.basePaise),
              gstPaise: String(bill.gstPaise),
              feePaise: String(bill.feePaise)
            }
          }
        });
        const own = await readLearnerAccess(event.env, email);
        if (!own.courseIds.includes(courseId)) return fail(503, "retry", RETRY);
      } else if (!await recordLearnerAccess(event.env, email, courseId, { paymentId: purchase.orderId || "test", amount: 0 })) {
        return fail(503, "retry", RETRY);
      }
      await kv.put(claimKey, JSON.stringify({ email, courseId, orderId: purchase.orderId || "", at: new Date().toISOString() }));
    } catch {
      return fail(503, "retry", RETRY);
    }
  }
  // Last, so a purchase is never marked delivered before the course is open.
  const done = Number(purchase.consumptionState || 0) === 1 || await consumePlayPurchase(productId, token);
  return reply(200, { ok: true, courseId, finished: done });
}

async function handler(event) {
  if (event.httpMethod !== "POST") return fail(405, "method", "POST only");
  const session = readLearnerSession(event);
  if (!session || !session.email) return fail(401, "signed_out", "Please log in first.");
  let body = {};
  try { body = JSON.parse(event.body || "{}") || {}; } catch { body = {}; }
  if (body.action === "start") return start(event, session.email, body);
  if (body.action === "verify") return verify(event, session.email, body);
  return fail(400, "action", "Unknown action");
}

export const onRequest = pagesHandler(handler);
