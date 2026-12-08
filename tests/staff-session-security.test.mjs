/**
 * Server-side sessions: staff login on the server, no forgeable staff headers, no leaked
 * default passwords, paid video OTP only for owners, my_enrolls only for your own email.
 */
import test from "node:test";
import assert from "node:assert/strict";
import "./cloudflare-sockets-loader.mjs";

const { onRequest: staffLogin } = await import("../functions/api/auth/staff-login.js");
const { onRequest: staffPassword } = await import("../functions/api/auth/staff-password.js");
const { onRequest: staffApi } = await import("../functions/api/catalog/staff.js");
const { onRequest: commerceApi } = await import("../functions/api/catalog/commerce.js");
const { onRequest: videoOtp } = await import("../functions/api/video/otp.js");
const { onRequest: videoUpload } = await import("../functions/api/video/upload.js");
const { onRequest: register } = await import("../functions/api/auth/register.js");
const { CATALOG_KV_KEY, STAFF_KV_KEY } = await import("../functions/_shared/catalog.js");
const { COMMERCE_KV_KEY } = await import("../functions/_shared/commerce.js");
const { learnerCookie, staffCookie } = await import("../functions/_shared/session.js");

process.env.SESSION_SECRET = "test-session-secret-0123456789";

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

function makeEnv(extra = {}) {
  const kv = makeKv({
    [CATALOG_KV_KEY]: JSON.stringify({
      version: 1,
      edits: { slingshot: { price: 449, title: "Slingshot" }, freebie: { price: 0, title: "Free" } },
      extras: [],
      hidden: [],
      videos: {
        slingshot: [{ id: "l1", t: "Intro", vdoId: "aaaabbbbccccdddd1111222233334444", drm: true }],
        freebie: [{ id: "f1", t: "Free one", vdoId: "ffffeeeeddddcccc1111222233334444", drm: true }]
      }
    }),
    [STAFF_KV_KEY]: JSON.stringify({
      version: 1,
      staff: [
        { email: "admin@bizgarh.in", name: "Owner", role: "owner", password: "admin123", status: "active" },
        { email: "rrehann3377@gmail.com", name: "Rehan Khan", role: "subadmin", password: "Rehan8055", status: "active", creatorEnabled: true },
        { email: "sub@example.com", name: "Sub", role: "subadmin", password: "sub-pass-123", status: "active" }
      ]
    }),
    [COMMERCE_KV_KEY]: JSON.stringify({
      orders: [{ id: "o1", email: "buyer@example.com", courseId: "slingshot", amount: 449, status: "PAID", at: "2026-01-01T00:00:00Z" }],
      enrolls: [{ email: "buyer@example.com", courseId: "slingshot", at: "2026-01-01T00:00:00Z" }]
    })
  });
  return { SALES: kv, SESSION_SECRET: process.env.SESSION_SECRET, ...extra };
}

function ctx(env, method, path, body, headers = {}) {
  const init = { method, headers: { "Content-Type": "application/json", Origin: "https://www.bizgarh.com", ...headers } };
  if (body != null) init.body = JSON.stringify(body);
  return { env, request: new Request("https://www.bizgarh.com" + path, init), params: {}, waitUntil() {} };
}

function cookieHeader(setCookie) {
  return String(setCookie || "").split(";")[0];
}

test("staff login: OWNER_PASSWORD works, admin123 never does (even from a roster row)", async () => {
  const env = makeEnv({ OWNER_PASSWORD: "Very-Strong-Owner-1" });
  const bad = await staffLogin(ctx(env, "POST", "/api/auth/staff-login", { email: "admin@bizgarh.in", password: "admin123" }));
  assert.equal(bad.status, 401);
  const ok = await staffLogin(ctx(env, "POST", "/api/auth/staff-login", { email: "admin@bizgarh.in", password: "Very-Strong-Owner-1" }));
  assert.equal(ok.status, 200);
  const body = await ok.json();
  assert.equal(body.staff.role, "owner");
  const cookies = ok.headers.getSetCookie ? ok.headers.getSetCookie() : [ok.headers.get("Set-Cookie")];
  assert.ok(cookies.some((c) => /^bg_staff=/.test(c) && /HttpOnly/.test(c)), "staff cookie is HttpOnly");
});

test("staff login: leaked Rehan8055 rejected; roster password works and is never echoed", async () => {
  const env = makeEnv();
  const leaked = await staffLogin(ctx(env, "POST", "/api/auth/staff-login", { email: "rehan@bizgarh.in", password: "Rehan8055" }));
  // Fixture still has plaintext Rehan8055 — account needs a Control password reset (desk302).
  assert.equal(leaked.status, 403);
  assert.equal((await leaked.json()).code, "password_reset_required");
  const ok = await staffLogin(ctx(env, "POST", "/api/auth/staff-login", { email: "sub@example.com", password: "sub-pass-123" }));
  assert.equal(ok.status, 200);
  const text = await ok.text();
  assert.doesNotMatch(text, /sub-pass-123/);
});

test("staff roster: forged X-Staff-Email header cannot write; GET never returns passwords", async () => {
  const env = makeEnv();
  const forged = await staffApi(ctx(env, "PUT", "/api/catalog/staff", { staff: [{ email: "evil@example.com", role: "owner", password: "x" }] }, {
    "X-Staff-Email": "admin@bizgarh.in",
    "X-Staff-Role": "owner"
  }));
  assert.ok(forged.status === 401 || forged.status === 403, "forged header refused, got " + forged.status);
  assert.doesNotMatch(env.SALES.store.get(STAFF_KV_KEY), /evil@example\.com/);

  const cookie = cookieHeader(staffCookie("admin@bizgarh.in", "owner", true));
  const got = await staffApi(ctx(env, "GET", "/api/catalog/staff", null, { Cookie: cookie }));
  const text = await got.text();
  assert.doesNotMatch(text, /admin123|Rehan8055|sub-pass-123|passwordHash/);
});

test("staff roster PUT hashes new passwords and ignores leaked defaults", async () => {
  const env = makeEnv();
  const cookie = cookieHeader(staffCookie("admin@bizgarh.in", "owner", true));
  const res = await staffApi(ctx(env, "PUT", "/api/catalog/staff", {
    staff: [
      { email: "sub@example.com", name: "Sub", role: "subadmin", password: "brand-new-pass-9", status: "active" },
      { email: "rrehann3377@gmail.com", name: "Rehan Khan", role: "subadmin", password: "Rehan8055", status: "active" }
    ]
  }, { Cookie: cookie }));
  assert.equal(res.status, 200);
  const stored = env.SALES.store.get(STAFF_KV_KEY);
  assert.doesNotMatch(stored, /brand-new-pass-9/);
  const login = await staffLogin(ctx(env, "POST", "/api/auth/staff-login", { email: "sub@example.com", password: "brand-new-pass-9" }));
  assert.equal(login.status, 200);
  const rehan = await staffLogin(ctx(env, "POST", "/api/auth/staff-login", { email: "rehan@bizgarh.in", password: "Rehan8055" }));
  // Leaked default ignored on write and cleared from legacy plaintext → reset required.
  assert.ok(rehan.status === 401 || rehan.status === 403, "Rehan8055 must not sign in, got " + rehan.status);
  assert.notEqual((await rehan.json()).ok, true);
});

test("staff can change their own password on the server", async () => {
  const env = makeEnv();
  const cookie = cookieHeader(staffCookie("sub@example.com", "subadmin", false));
  const wrong = await staffPassword(ctx(env, "POST", "/api/auth/staff-password", { currentPassword: "nope", newPassword: "another-pass-77" }, { Cookie: cookie }));
  assert.equal(wrong.status, 400);
  const ok = await staffPassword(ctx(env, "POST", "/api/auth/staff-password", { currentPassword: "sub-pass-123", newPassword: "another-pass-77" }, { Cookie: cookie }));
  assert.equal(ok.status, 200);
  const login = await staffLogin(ctx(env, "POST", "/api/auth/staff-login", { email: "sub@example.com", password: "another-pass-77" }));
  assert.equal(login.status, 200);
  const old = await staffLogin(ctx(env, "POST", "/api/auth/staff-login", { email: "sub@example.com", password: "sub-pass-123" }));
  assert.equal(old.status, 401);
});

function stubVdo() {
  const orig = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), body: init && init.body });
    if (/vdocipher\.com\/api\/videos\/.+\/otp/.test(String(url))) {
      return new Response(JSON.stringify({ otp: "otp123", playbackInfo: "pb456" }), { status: 200 });
    }
    return orig(url, init);
  };
  return { calls, restore() { globalThis.fetch = orig; } };
}

test("video OTP: signed-out 401, non-buyer 403, buyer and free course and staff OK", async () => {
  const env = makeEnv({ VDOCIPHER_API_SECRET: "vdo-secret" });
  const vdo = stubVdo();
  try {
    const paidId = "aaaabbbbccccdddd1111222233334444";
    const anon = await videoOtp(ctx(env, "POST", "/api/video/otp", { videoId: paidId, email: "buyer@example.com" }));
    assert.equal(anon.status, 401);
    assert.equal((await anon.json()).code, "signed_out");

    const stranger = await videoOtp(ctx(env, "POST", "/api/video/otp", { videoId: paidId, email: "buyer@example.com" }, {
      Cookie: cookieHeader(learnerCookie("stranger@example.com"))
    }));
    assert.equal(stranger.status, 403);
    assert.equal((await stranger.json()).code, "not_enrolled");

    const buyer = await videoOtp(ctx(env, "POST", "/api/video/otp", { videoId: paidId }, {
      Cookie: cookieHeader(learnerCookie("buyer@example.com"))
    }));
    assert.equal(buyer.status, 200);
    assert.equal((await buyer.json()).otp, "otp123");

    const free = await videoOtp(ctx(env, "POST", "/api/video/otp", { videoId: "ffffeeeeddddcccc1111222233334444" }, {
      Cookie: cookieHeader(learnerCookie("stranger@example.com"))
    }));
    assert.equal(free.status, 200);

    const staff = await videoOtp(ctx(env, "POST", "/api/video/otp", { videoId: paidId }, {
      Cookie: cookieHeader(staffCookie("sub@example.com", "subadmin", false))
    }));
    assert.equal(staff.status, 200);
  } finally {
    vdo.restore();
  }
});

test("video upload needs a staff session", async () => {
  const env = makeEnv({ VDOCIPHER_API_SECRET: "vdo-secret" });
  const res = await videoUpload(ctx(env, "POST", "/api/video/upload", { title: "x" }));
  assert.equal(res.status, 401);
});

test("my_enrolls: signed-out 401; a learner only ever gets their own courses", async () => {
  const env = makeEnv();
  const anon = await commerceApi(ctx(env, "POST", "/api/catalog/commerce", { action: "my_enrolls", email: "buyer@example.com" }));
  assert.equal(anon.status, 401);

  const snoop = await commerceApi(ctx(env, "POST", "/api/catalog/commerce", { action: "my_enrolls", email: "buyer@example.com" }, {
    Cookie: cookieHeader(learnerCookie("stranger@example.com"))
  }));
  const s = await snoop.json();
  assert.equal(s.email, "stranger@example.com");
  assert.deepEqual(s.courseIds, []);

  const own = await commerceApi(ctx(env, "POST", "/api/catalog/commerce", { action: "my_enrolls" }, {
    Cookie: cookieHeader(learnerCookie("buyer@example.com"))
  }));
  assert.deepEqual((await own.json()).courseIds, ["slingshot"]);
});

test("register cannot take over an email that already bought a course", async () => {
  const env = makeEnv();
  const res = await register(ctx(env, "POST", "/api/auth/register", { email: "buyer@example.com", password: "hijack-1234", name: "X" }));
  assert.equal(res.status, 409);
});

test("a purchase survives even if the shared ledger write is lost (per-learner access key)", async () => {
  const { recordLearnerAccess, canWatchVideo } = await import("../functions/_shared/entitlement.js");
  const env = makeEnv();
  await recordLearnerAccess(env, "late@example.com", "slingshot", { paymentId: "pay_1", amount: 449 });
  // Simulate another sale's write clobbering the ledger.
  env.SALES.store.set(COMMERCE_KV_KEY, JSON.stringify({ orders: [], enrolls: [] }));
  const access = await canWatchVideo(env, "late@example.com", "aaaabbbbccccdddd1111222233334444");
  assert.equal(access.ok, true);
  const res = await commerceApi(ctx(env, "POST", "/api/catalog/commerce", { action: "my_enrolls" }, {
    Cookie: cookieHeader(learnerCookie("late@example.com"))
  }));
  assert.deepEqual((await res.json()).courseIds, ["slingshot"]);
});
