/**
 * Required India mobile at checkout / free-enroll — normalize, reject, persist.
 */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import "./cloudflare-sockets-loader.mjs";

const {
  normalizeIndiaMobile,
  preferPhone,
  requireIndiaMobile,
  phoneQuality
} = await import("../functions/_shared/phone.js");
const { onRequest: createOrder } = await import("../functions/api/create-order.js");
const { onRequest: freeEnroll } = await import("../functions/api/free-enroll.js");
const { CATALOG_KV_KEY } = await import("../functions/_shared/catalog.js");
const { COMMERCE_KV_KEY } = await import("../functions/_shared/commerce.js");

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, "..");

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
    RAZORPAY_KEY_ID: "rzp_test_abc",
    RAZORPAY_KEY_SECRET: "secret_xyz"
  };
}

function ctx(env, method, pathName, body, headers = {}) {
  const init = {
    method,
    headers: { "Content-Type": "application/json", Origin: "https://www.bizgarh.com", ...headers }
  };
  if (body != null) init.body = typeof body === "string" ? body : JSON.stringify(body);
  return {
    env,
    request: new Request("https://www.bizgarh.com" + pathName, init),
    params: {},
    waitUntil() {}
  };
}

test("normalizeIndiaMobile accepts +91 / spaces / leading 0 and rejects bad values", () => {
  assert.equal(normalizeIndiaMobile("9876543210").e164, "+919876543210");
  assert.equal(normalizeIndiaMobile("+91 98765 43210").e164, "+919876543210");
  assert.equal(normalizeIndiaMobile("09876543210").e164, "+919876543210");
  assert.equal(normalizeIndiaMobile("91-9876543210").e164, "+919876543210");
  assert.equal(normalizeIndiaMobile("").code, "phone_required");
  assert.equal(normalizeIndiaMobile("12345").code, "phone_invalid");
  assert.equal(normalizeIndiaMobile("5876543210").code, "phone_invalid");
  assert.ok(requireIndiaMobile("9876543210").ok);
});

test("preferPhone never overwrites a good number with a worse one", () => {
  assert.equal(preferPhone("+919876543210", "98"), "+919876543210");
  assert.equal(preferPhone("98", "9876543210"), "+919876543210");
  assert.equal(preferPhone("", "98765 43210"), "+919876543210");
  assert.equal(phoneQuality("+919876543210"), 3);
  assert.ok(phoneQuality("98765") < phoneQuality("9876543210"));
});

test("create-order rejects missing or invalid phone with clean JSON", async () => {
  const env = makeEnv();
  const missing = await createOrder(ctx(env, "POST", "/api/create-order", {
    courseId: "slingshot", email: "buyer@example.com", name: "Buyer"
  }));
  const missingBody = await missing.json();
  assert.equal(missing.status, 400);
  assert.equal(missingBody.code, "phone_required");
  assert.match(missingBody.error, /mobile/i);

  const bad = await createOrder(ctx(env, "POST", "/api/create-order", {
    courseId: "slingshot", email: "buyer@example.com", name: "Buyer", phone: "123"
  }));
  const badBody = await bad.json();
  assert.equal(bad.status, 400);
  assert.equal(badBody.code, "phone_invalid");

  const noName = await createOrder(ctx(env, "POST", "/api/create-order", {
    courseId: "slingshot", email: "buyer@example.com", phone: "9876543210"
  }));
  assert.equal(noName.status, 400);
  assert.equal((await noName.json()).code, "name_required");
});

test("free-enroll rejects empty phone and records phone on free course", async () => {
  const env = makeEnv();
  const missing = await freeEnroll(ctx(env, "POST", "/api/free-enroll", {
    courseId: "freebie", email: "free@example.com", name: "Free Learner"
  }));
  const missingBody = await missing.json();
  assert.equal(missing.status, 400);
  assert.equal(missingBody.code, "phone_required");
  assert.equal(env.SALES.store.has(COMMERCE_KV_KEY), false);

  const paidAttempt = await freeEnroll(ctx(env, "POST", "/api/free-enroll", {
    courseId: "slingshot", email: "free@example.com", name: "Free Learner", phone: "9876543210"
  }));
  assert.equal(paidAttempt.status, 400);
  assert.equal((await paidAttempt.json()).code, "not_free");

  const ok = await freeEnroll(ctx(env, "POST", "/api/free-enroll", {
    courseId: "freebie", email: "free@example.com", name: "Free Learner", phone: "98765 43210"
  }));
  const body = await ok.json();
  assert.equal(ok.status, 200);
  assert.equal(body.ok, true);
  assert.equal(body.phone, "+919876543210");
  const doc = JSON.parse(env.SALES.store.get(COMMERCE_KV_KEY));
  const order = (doc.orders || []).find((o) => o.email === "free@example.com");
  assert.equal(order.phone, "+919876543210");
  const enroll = (doc.enrolls || []).find((e) => e.email === "free@example.com");
  assert.equal(enroll.phone, "+919876543210");
  const user = (doc.users || []).find((u) => u.email === "free@example.com");
  assert.equal(user.phone, "+919876543210");
  const auth = JSON.parse(env.SALES.store.get("auth_user:free@example.com"));
  assert.equal(auth.phone, "+919876543210");
});

test("public checkout UI + CSS ship required Name/Mobile helpers (desk291)", () => {
  const app = fs.readFileSync(path.join(root, "js/app.js"), "utf8");
  assert.match(app, /normalizeIndiaMobileClient/);
  assert.match(app, /checkoutContactModal/);
  assert.match(app, /collectCheckoutContact/);
  assert.match(app, /\/api\/free-enroll/);
  assert.match(app, /maybeShowPhonePrompt/);
  assert.match(app, /phonePromptBanner/);
  assert.match(app, /desk291/);
  const css = fs.readFileSync(path.join(root, "css/style.css"), "utf8");
  assert.match(css, /\.field-error/);
  assert.match(css, /\.phone-prompt-banner/);
  const course = fs.readFileSync(path.join(root, "course.html"), "utf8");
  assert.match(course, /app\.js\?v=desk316/);
  assert.match(course, /style\.css\?v=desk291/);
});

test("Flutter mobile app has no real checkout — profile phone only", () => {
  const detail = fs.readFileSync(path.join(root, "mobile/lib/screens/course_detail_screen.dart"), "utf8");
  assert.doesNotMatch(detail, /create-order|Razorpay|free-enroll/i);
});
