/**
 * POST /api/razorpay-webhook
 * Server-to-server backup for paid enrolments. When a learner pays in GPay / PhonePe and
 * the browser tab is reloaded or closed before Razorpay's handler runs, /api/verify-payment
 * is never called — this webhook still records the PAID sale so the course unlocks.
 *
 * Razorpay Dashboard → Settings → Webhooks → Add:
 *   URL:     https://www.bizgarh.com/api/razorpay-webhook
 *   Secret:  same value as RAZORPAY_WEBHOOK_SECRET in Cloudflare Pages env
 *   Events:  order.paid, payment.captured
 */

import { injectEnv } from "../_shared/adapt.js";
import { verifyWebhookSignature, razorpayWebhookSecret } from "../_shared/razorpay.js";
import { recordVerifiedSale } from "../_shared/sale.js";

function reply(body, status) {
  return new Response(JSON.stringify(body), {
    status: status || 200,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }
  });
}

export async function onRequest(context) {
  injectEnv(context.env);
  const request = context.request;
  if (request.method !== "POST") return reply({ ok: false, error: "POST only" }, 405);
  if (!razorpayWebhookSecret()) return reply({ ok: false, error: "Webhook secret not configured" }, 503);

  const raw = await request.text();
  if (!verifyWebhookSignature(raw, request.headers.get("X-Razorpay-Signature"))) {
    return reply({ ok: false, error: "Bad signature" }, 400);
  }

  let evt = null;
  try { evt = JSON.parse(raw); } catch { return reply({ ok: false, error: "Bad JSON" }, 400); }
  const type = String(evt && evt.event || "");
  if (type !== "order.paid" && type !== "payment.captured") {
    return reply({ ok: true, ignored: type });
  }

  const payment = evt.payload && evt.payload.payment && evt.payload.payment.entity || {};
  const order = evt.payload && evt.payload.order && evt.payload.order.entity || null;
  const orderId = String((order && order.id) || payment.order_id || "");
  const paymentId = String(payment.id || "");
  if (!orderId || !paymentId) return reply({ ok: true, ignored: "no order/payment id" });

  try {
    const out = await recordVerifiedSale(context.env, {
      orderId,
      paymentId,
      order: order && order.notes ? order : null,
      email: payment.email,
      courseId: payment.notes && payment.notes.courseId
    });
    return reply({ ok: true, recorded: !!out.doc, courseId: out.courseId });
  } catch (err) {
    // 4xx = permanent (not a course order / mismatch): acknowledge so Razorpay stops retrying.
    if (err && err.status && err.status < 500) return reply({ ok: true, skipped: err.message });
    // 5xx = transient (KV / network): ask Razorpay to retry later.
    return reply({ ok: false, error: "Temporary error, retry" }, 500);
  }
}
