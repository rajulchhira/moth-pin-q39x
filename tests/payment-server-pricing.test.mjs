/**
 * Paid-course path: the server decides price / course / learner, and public endpoints
 * can no longer write PAID sales from request data.
 */
import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import "./cloudflare-sockets-loader.mjs";

const { onRequest: createOrder } = await import("../functions/api/create-order.js");
const { onRequest: verifyPayment } = await import("../functions/api/verify-payment.js");
const { onRequest: webhook } = await import("../functions/api/razorpay-webhook.js");
const { onRequest: welcome } = await import("../functions/api/welcome.js");
const { onRequest: commerceApi } = await import("../functions/api/catalog/commerce.js");
const { CATALOG_KV_KEY } = await import("../functions/_shared/catalog.js");
const { COMMERCE_KV_KEY } = await import("../functions/_shared/commerce.js");

const KEY_ID = "rzp_test_abc";
const KEY_SECRET = "secret_xyz";
const WEBHOOK_SECRET = "whsec_123";

function makeKv(seed = {}) {
  const store = new Map(Object.entries(seed));
  return {
    store,
    async get(k) { return store.has(k) ? store.get(k) : null; },
    async put(k, v) { store.set(k, String(v)); },
    async delete(k) { store.delete(k); },
    async list({ prefix = "" } = {}) {
      return { keys: [...store.keys()].filter((k) => k.startsWith(prefix)).map((name) => ({ name })), list_complete: true };
    }
  };
}

function makeEnv() {
  const kv = makeKv({
    [CATALOG_KV_KEY]: JSON.stringify({
      version: 1,
      edits: {
        slingshot: { price: 449, old: 999, title: "Slingshot", ownerEmail: "creator@example.com" },
        freebie: { price: 0, title: "Free intro" }
      },
      extras: [],
      hidden: []
    })
  });
  return {
    SALES: kv,
    RAZORPAY_KEY_ID: KEY_ID,
    RAZORPAY_KEY_SECRET: KEY_SECRET,
    RAZORPAY_WEBHOOK_SECRET: WEBHOOK_SECRET
  };
}

function ctx(env, method, path, body, headers = {}) {
  const init = {
    method,
    headers: { "Content-Type": "application/json", Origin: "https://www.bizgarh.com", ...headers }
  };
  if (body != null) init.body = typeof body === "string" ? body : JSON.stringify(body);
  return {
    env,
    request: new Request("https://www.bizgarh.com" + path, init),
    params: {},
    waitUntil() {}
  };
}

function orders(env) {
  const raw = env.SALES.store.get(COMMERCE_KV_KEY);
  return raw ? JSON.parse(raw).orders || [] : [];
}

/** Fake Razorpay API: remembers created orders and serves them back. */
function stubRazorpay() {
  const created = new Map();
  const orig = globalThis.fetch;
  globalThis.fetch = async (url, init = {}) => {
    const u = String(url);
    if (u === "https://api.razorpay.com/v1/orders" && init.method === "POST") {
      const body = JSON.parse(init.body);
      const id = "order_" + crypto.randomBytes(6).toString("hex");
      const order = { id, amount: body.amount, currency: body.currency, notes: body.notes || {}, status: "created" };
      created.set(id, order);
      return new Response(JSON.stringify(order), { status: 200 });
    }
    const m = u.match(/^https:\/\/api\.razorpay\.com\/v1\/orders\/(order_\w+)$/);
    if (m) {
      const o = created.get(m[1]);
      return o ? new Response(JSON.stringify(o), { status: 200 }) : new Response("{}", { status: 404 });
    }
    throw new Error("unexpected fetch " + u);
  };
  return { created, restore: () => { globalThis.fetch = orig; } };
}

function sign(orderId, paymentId) {
  return crypto.createHmac("sha256", KEY_SECRET).update(`${orderId}|${paymentId}`).digest("hex");
}

const BUYER = { name: "Buyer One", phone: "9876543210" };

test("create-order charges the catalog price, not the browser's amount", async () => {
  const env = makeEnv();
  const rz = stubRazorpay();
  try {
    const res = await createOrder(ctx(env, "POST", "/api/create-order", {
      courseId: "slingshot", email: "buyer@example.com", amount: 100, // tampered ₹1
      ...BUYER
    }));
    const out = await res.json();
    assert.equal(res.status, 200);
    // desk379: ₹449 + 18% GST (₹80.82) + 2% platform fee (₹8.98) = ₹538.80
    assert.equal(out.amount, 53880);
    const order = rz.created.get(out.order_id);
    assert.equal(order.notes.courseId, "slingshot");
    assert.equal(order.notes.email, "buyer@example.com");
    assert.equal(order.notes.phone, "+919876543210");
    assert.deepEqual([order.notes.basePaise, order.notes.gstPaise, order.notes.feePaise], ["44900", "8082", "898"]);
    assert.deepEqual(out.breakdown, { base: 449, gst: 80.82, platformFee: 8.98, total: 538.8 });
  } finally { rz.restore(); }
});

test("create-order still accepts the old body shape (cached app.js sends notes.courseId)", async () => {
  const env = makeEnv();
  const rz = stubRazorpay();
  try {
    const res = await createOrder(ctx(env, "POST", "/api/create-order", {
      amount: 99900,
      name: "Old Shape",
      phone: "+91 98765 43210",
      notes: { courseId: "slingshot", email: "old@example.com" }
    }));
    const out = await res.json();
    // desk379: ₹449 + 18% GST (₹80.82) + 2% platform fee (₹8.98) = ₹538.80
    assert.equal(out.amount, 53880);
    assert.equal(rz.created.get(out.order_id).notes.phone, "+919876543210");
  } finally { rz.restore(); }
});

test("verify-payment records course + amount from the Razorpay order, ignoring the body", async () => {
  const env = makeEnv();
  const rz = stubRazorpay();
  try {
    const o = await (await createOrder(ctx(env, "POST", "/api/create-order", {
      courseId: "slingshot", email: "buyer@example.com", ...BUYER
    }))).json();
    const res = await verifyPayment(ctx(env, "POST", "/api/verify-payment", {
      razorpay_order_id: o.order_id,
      razorpay_payment_id: "pay_AAA111",
      razorpay_signature: sign(o.order_id, "pay_AAA111"),
      courseId: "slingshot",
      email: "buyer@example.com",
      amount: 1,
      creatorEmail: "attacker@example.com"
    }));
    const out = await res.json();
    assert.equal(out.ok, true);
    assert.equal(out.recorded, true);
    const row = orders(env).find((x) => x.courseId === "slingshot");
    assert.equal(row.email, "buyer@example.com");
    assert.equal(Number(row.amount), 449);
    assert.equal(row.creatorEmail, "creator@example.com");
    // The ledger keeps the base price (commission is on it); GST + fee sit beside it.
    assert.equal(Number(row.net), 449);
    assert.equal(row.gst, 80.82);
    assert.equal(row.platformFee, 8.98);
    assert.equal(row.paid, 538.8);
    assert.equal(row.status, "PAID");
    assert.equal(row.phone, "+919876543210");
  } finally { rz.restore(); }
});

test("verify-payment rejects a payment made for a different course", async () => {
  const env = makeEnv();
  const rz = stubRazorpay();
  try {
    const o = await (await createOrder(ctx(env, "POST", "/api/create-order", {
      courseId: "slingshot", email: "buyer@example.com", ...BUYER
    }))).json();
    const res = await verifyPayment(ctx(env, "POST", "/api/verify-payment", {
      razorpay_order_id: o.order_id,
      razorpay_payment_id: "pay_BBB222",
      razorpay_signature: sign(o.order_id, "pay_BBB222"),
      courseId: "some-other-course",
      email: "buyer@example.com"
    }));
    assert.equal(res.status, 400);
    assert.equal(orders(env).length, 0);
  } finally { rz.restore(); }
});

test("webhook records the sale when the browser never called verify-payment", async () => {
  const env = makeEnv();
  const rz = stubRazorpay();
  try {
    const o = await (await createOrder(ctx(env, "POST", "/api/create-order", {
      courseId: "slingshot", email: "upi@example.com", name: "Upi Buyer", phone: "9811122233"
    }))).json();
    const evt = JSON.stringify({
      event: "order.paid",
      payload: {
        payment: { entity: { id: "pay_CCC333", order_id: o.order_id, email: "upi@example.com", notes: {} } },
        order: { entity: rz.created.get(o.order_id) }
      }
    });
    const sig = crypto.createHmac("sha256", WEBHOOK_SECRET).update(evt).digest("hex");
    const res = await webhook(ctx(env, "POST", "/api/razorpay-webhook", evt, { "X-Razorpay-Signature": sig }));
    const out = await res.json();
    assert.equal(res.status, 200);
    assert.equal(out.recorded, true);
    const row = orders(env).find((x) => x.email === "upi@example.com");
    assert.equal(Number(row.amount), 449);
    assert.equal(row.phone, "+919811122233");

    // Razorpay retries / verify-payment arriving later must not duplicate the order.
    await webhook(ctx(env, "POST", "/api/razorpay-webhook", evt, { "X-Razorpay-Signature": sig }));
    assert.equal(orders(env).filter((x) => x.email === "upi@example.com").length, 1);
  } finally { rz.restore(); }
});

test("webhook rejects a bad signature", async () => {
  const env = makeEnv();
  const res = await webhook(ctx(env, "POST", "/api/razorpay-webhook", "{}", { "X-Razorpay-Signature": "deadbeef" }));
  assert.equal(res.status, 400);
});

test("/api/welcome can no longer forge a PAID sale", async () => {
  const env = makeEnv();
  const res = await welcome(ctx(env, "POST", "/api/welcome", {
    email: "freeloader@example.com", courseId: "slingshot", amount: 449, creatorEmail: "attacker@example.com"
  }));
  assert.equal(res.status, 403);
  assert.equal(orders(env).length, 0);
});

test("public commerce sale beacon can't write a paid sale, but free enrolments still record", async () => {
  const env = makeEnv();
  const paid = await (await commerceApi(ctx(env, "POST", "/api/catalog/commerce", {
    sale: { email: "freeloader@example.com", courseId: "slingshot", amount: 449 }
  }))).json();
  assert.equal(paid.appended, false);
  assert.equal(orders(env).length, 0);

  const missingPhone = await commerceApi(ctx(env, "POST", "/api/catalog/commerce", {
    sale: { email: "learner@example.com", courseId: "freebie", amount: 999, name: "Learner" }
  }));
  assert.equal(missingPhone.status, 400);
  assert.equal((await missingPhone.json()).code, "phone_required");

  const free = await (await commerceApi(ctx(env, "POST", "/api/catalog/commerce", {
    sale: {
      email: "learner@example.com",
      courseId: "freebie",
      amount: 999,
      name: "Learner",
      phone: "9876500011"
    }
  }))).json();
  assert.equal(free.appended, true);
  const row = orders(env).find((x) => x.courseId === "freebie");
  assert.equal(Number(row.amount), 0);
  assert.equal(row.phone, "+919876500011");
});

test("create-order refuses an order with no learner email (nobody to unlock after paying)", async () => {
  const env = makeEnv();
  const rz = stubRazorpay();
  try {
    const res = await createOrder(ctx(env, "POST", "/api/create-order", { courseId: "slingshot" }));
    assert.equal(res.status, 401);
    assert.equal((await res.json()).code, "signed_out");
    assert.equal(rz.created.size, 0);
  } finally { rz.restore(); }
});
