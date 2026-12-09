import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import "./cloudflare-sockets-loader.mjs";

const {
  AUTH_USER_KV_PREFIX,
  PBKDF2_ITERATIONS,
  LOGIN_MAX_FAILURES,
  generatePasswordSalt,
  hashPassword,
  verifyPassword,
  readAuthUser
} = await import("../functions/_shared/auth-users.js");
const { onRequest: registerHandler } = await import("../functions/api/auth/register.js");
const { onRequest: loginHandler } = await import("../functions/api/auth/login.js");
const { onRequest: migrateLocalHandler } = await import("../functions/api/auth/migrate-local.js");
const { onRequest: resetPasswordHandler } = await import("../functions/api/auth/reset-password.js");
const { onRequest: changePasswordHandler } = await import("../functions/api/auth/change-password.js");
const { onRequest: sendOtpHandler } = await import("../functions/api/auth/send-otp.js");
const { onRequest: verifyOtpHandler } = await import("../functions/api/auth/verify-otp.js");
const { onRequest: commerceOnRequest } = await import("../functions/api/catalog/commerce.js");
const { readCommerceDoc, learnerCountsFromDoc } = await import("../functions/_shared/commerce.js");

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..");

function createMemoryKv() {
  const store = new Map();
  return {
    store,
    async get(key) {
      return store.has(key) ? store.get(key) : null;
    },
    async put(key, value) {
      store.set(key, String(value));
    },
    async delete(key) {
      store.delete(key);
    },
    async list({ prefix = "" } = {}) {
      const keys = [];
      for (const name of store.keys()) {
        if (!prefix || name.startsWith(prefix)) keys.push({ name });
      }
      return { keys, list_complete: true };
    }
  };
}

function makeJsonReq(url, body, headers = {}) {
  return new Request(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Origin: "https://www.bizgarh.com",
      ...headers
    },
    body: JSON.stringify(body)
  });
}

function makeEnv(kv, overrides = {}) {
  return {
    SALES: kv,
    OTP_SECRET: "test-otp-secret-cross-device-auth",
    RESEND_API_KEY: "re_test_key",
    OTP_FROM_EMAIL: "Bizgarh <login@bizgarh.com>",
    ...overrides
  };
}

function assertNoSecretLeaks(payload, rawPassword) {
  const serialized = JSON.stringify(payload);
  assert.doesNotMatch(serialized, /passwordHash/i);
  assert.doesNotMatch(serialized, /passwordSalt/i);
  assert.doesNotMatch(serialized, /"iterations"/i);
  if (rawPassword) {
    assert.ok(!serialized.includes(rawPassword), "response must never echo plaintext password");
  }
}

test("PBKDF2-SHA256 hashPassword and verifyPassword work with 100000 iterations and reject wrong passwords", async () => {
  assert.equal(PBKDF2_ITERATIONS, 100000);
  const salt1 = generatePasswordSalt();
  const salt2 = generatePasswordSalt();
  assert.notEqual(salt1, salt2, "random 16-byte salts must be unique");
  assert.equal(salt1.length, 32, "16-byte salt encoded as 32 hex chars");

  const hash1 = await hashPassword("MySecret#2026", salt1, PBKDF2_ITERATIONS);
  const hash2 = await hashPassword("MySecret#2026", salt2, PBKDF2_ITERATIONS);
  assert.equal(hash1.length, 64, "32-byte derived key encoded as 64 hex chars");
  assert.notEqual(hash1, hash2, "different salts produce different derived keys");

  const rec1 = { passwordSalt: salt1, passwordHash: hash1, iterations: PBKDF2_ITERATIONS };
  assert.equal(await verifyPassword("MySecret#2026", rec1), true);
  assert.equal(await verifyPassword("WrongPassword", rec1), false);
  assert.equal(await verifyPassword("mysecret#2026", rec1), false);
  assert.equal(await verifyPassword("", rec1), false);
  assert.equal(await verifyPassword("MySecret#2026", { passwordSalt: salt1, passwordHash: "deadbeef", iterations: PBKDF2_ITERATIONS }), false);
});

test("Cross-device register -> login works, rejects duplicate register (409), and never leaks hash/salt", async () => {
  const kv = createMemoryKv();
  const env = makeEnv(kv);

  // Register on Device A (Android)
  const regRes = await registerHandler({
    request: makeJsonReq("https://www.bizgarh.com/api/auth/register", {
      name: "Aarav Sharma",
      email: "  Aarav.CrossDevice@Example.com ",
      password: "Password@123",
      phone: "+919876543210"
    }),
    env
  });
  assert.equal(regRes.status, 201);
  assert.equal(regRes.headers.get("Cache-Control"), "no-store");
  const regData = await regRes.json();
  assert.equal(regData.ok, true);
  assert.equal(regData.user.email, "aarav.crossdevice@example.com");
  assert.equal(regData.user.name, "Aarav Sharma");
  assert.equal(regData.user.phone, "+919876543210");
  assertNoSecretLeaks(regData, "Password@123");

  // Stored KV record must have PBKDF2 hash + salt, never plaintext password
  const rawStored = kv.store.get(AUTH_USER_KV_PREFIX + "aarav.crossdevice@example.com");
  assert.ok(rawStored, "auth_user:<email> stored in SALES KV");
  assert.ok(!rawStored.includes("Password@123"), "plaintext password must never be stored in KV");
  const parsed = JSON.parse(rawStored);
  assert.equal(parsed.iterations, 100000);
  assert.equal(parsed.passwordSalt.length, 32);
  assert.equal(parsed.passwordHash.length, 64);

  // Duplicate register returns 409 account_exists
  const dupRes = await registerHandler({
    request: makeJsonReq("https://www.bizgarh.com/api/auth/register", {
      name: "Attacker",
      email: "aarav.crossdevice@example.com",
      password: "DifferentPassword"
    }),
    env
  });
  assert.equal(dupRes.status, 409);
  const dupData = await dupRes.json();
  assert.equal(dupData.ok, false);
  assert.equal(dupData.code, "account_exists");

  // Login on Device B (iPhone Safari, Origin: null + Sec-Fetch-Site: same-origin)
  const loginRes = await loginHandler({
    request: new Request("https://www.bizgarh.com/api/auth/login", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: "null",
        "Sec-Fetch-Site": "same-origin"
      },
      body: JSON.stringify({
        email: "AARAV.CROSSDEVICE@example.com",
        password: "Password@123"
      })
    }),
    env
  });
  assert.equal(loginRes.status, 200);
  const loginData = await loginRes.json();
  assert.equal(loginData.ok, true);
  assert.equal(loginData.user.email, "aarav.crossdevice@example.com");
  assert.equal(loginData.user.name, "Aarav Sharma");
  assertNoSecretLeaks(loginData, "Password@123");

  // Wrong password -> 401 invalid_credentials with clean standard copy
  const badPassRes = await loginHandler({
    request: makeJsonReq("https://www.bizgarh.com/api/auth/login", {
      email: "aarav.crossdevice@example.com",
      password: "WrongPassword"
    }),
    env
  });
  assert.equal(badPassRes.status, 401);
  const badPassData = await badPassRes.json();
  assert.equal(badPassData.ok, false);
  assert.equal(badPassData.code, "invalid_credentials");
  assert.equal(badPassData.error, "Incorrect email or password.");

  // Unknown email -> 404 account_not_found with clean standard copy
  const missingRes = await loginHandler({
    request: makeJsonReq("https://www.bizgarh.com/api/auth/login", {
      email: "nobody.yet@example.com",
      password: "Password@123"
    }),
    env
  });
  assert.equal(missingRes.status, 404);
  const missingData = await missingRes.json();
  assert.equal(missingData.ok, false);
  assert.equal(missingData.code, "account_not_found");
  assert.equal(missingData.error, "No account found for this email. Please create an account.");
});

test("Login rate limiting triggers 429 with Retry-After after repeated failures", async () => {
  const kv = createMemoryKv();
  const env = makeEnv(kv);

  await registerHandler({
    request: makeJsonReq("https://www.bizgarh.com/api/auth/register", {
      name: "Rate Limit User",
      email: "ratelimit@example.com",
      password: "CorrectPassword1"
    }),
    env
  });

  for (let i = 0; i < LOGIN_MAX_FAILURES - 1; i++) {
    const res = await loginHandler({
      request: makeJsonReq("https://www.bizgarh.com/api/auth/login", {
        email: "ratelimit@example.com",
        password: "WrongPassword" + i
      }),
      env
    });
    assert.equal(res.status, 401);
  }

  // Nth failure hits lockout
  const lockoutRes = await loginHandler({
    request: makeJsonReq("https://www.bizgarh.com/api/auth/login", {
      email: "ratelimit@example.com",
      password: "WrongPasswordFinal"
    }),
    env
  });
  assert.equal(lockoutRes.status, 429);
  const lockoutData = await lockoutRes.json();
  assert.equal(lockoutData.code, "rate_limited");
  assert.ok(Number(lockoutRes.headers.get("Retry-After")) > 0);

  // Even the correct password is blocked while rate-limited
  const blockedCorrectRes = await loginHandler({
    request: makeJsonReq("https://www.bizgarh.com/api/auth/login", {
      email: "ratelimit@example.com",
      password: "CorrectPassword1"
    }),
    env
  });
  assert.equal(blockedCorrectRes.status, 429);
});

test("Safe first-time local migration succeeds when absent and refuses overwrite (409) when server record exists", async () => {
  const kv = createMemoryKv();
  const env = makeEnv(kv);

  // First migration from Android localStorage -> 201
  const firstRes = await migrateLocalHandler({
    request: makeJsonReq("https://www.bizgarh.com/api/auth/migrate-local", {
      email: "legacy.android@example.com",
      password: "AndroidSavedPassword",
      name: "Legacy Android User",
      providers: ["email"]
    }),
    env
  });
  assert.equal(firstRes.status, 201);
  const firstData = await firstRes.json();
  assert.equal(firstData.ok, true);
  assert.equal(firstData.migrated, true);
  assertNoSecretLeaks(firstData, "AndroidSavedPassword");

  // Second migration attempt (e.g., attacker trying to overwrite password) -> MUST fail with 409
  const hijackRes = await migrateLocalHandler({
    request: makeJsonReq("https://www.bizgarh.com/api/auth/migrate-local", {
      email: "legacy.android@example.com",
      password: "HijackPassword999",
      name: "Attacker"
    }),
    env
  });
  assert.equal(hijackRes.status, 409);
  const hijackData = await hijackRes.json();
  assert.equal(hijackData.ok, false);
  assert.equal(hijackData.code, "already_exists");

  // Original Android password still works on iPhone; hijack password rejected
  const goodLogin = await loginHandler({
    request: makeJsonReq("https://www.bizgarh.com/api/auth/login", {
      email: "legacy.android@example.com",
      password: "AndroidSavedPassword"
    }),
    env
  });
  assert.equal(goodLogin.status, 200);

  const badLogin = await loginHandler({
    request: makeJsonReq("https://www.bizgarh.com/api/auth/login", {
      email: "legacy.android@example.com",
      password: "HijackPassword999"
    }),
    env
  });
  assert.equal(badLogin.status, 401);
});

test("Forgot password reset requires verified reset OTP token and rejects unverified or replayed resets", async () => {
  const kv = createMemoryKv();
  const env = makeEnv(kv);

  await registerHandler({
    request: makeJsonReq("https://www.bizgarh.com/api/auth/register", {
      name: "Reset Tester",
      email: "reset.tester@example.com",
      password: "OldPassword1"
    }),
    env
  });

  // Unauthenticated reset without token -> 401
  const noTokenRes = await resetPasswordHandler({
    request: makeJsonReq("https://www.bizgarh.com/api/auth/reset-password", {
      email: "reset.tester@example.com",
      password: "HackedPassword1"
    }),
    env
  });
  assert.equal(noTokenRes.status, 401);

  // Forged token -> 401 invalid_reset_token
  const forgedRes = await resetPasswordHandler({
    request: makeJsonReq("https://www.bizgarh.com/api/auth/reset-password", {
      email: "reset.tester@example.com",
      resetToken: "00000000000000000000000000000000",
      password: "HackedPassword1"
    }),
    env
  });
  assert.equal(forgedRes.status, 401);
  assert.equal((await forgedRes.json()).code, "invalid_reset_token");

  // Intercept Resend fetch to capture the real 6-digit OTP sent for purpose: "reset"
  const origFetch = globalThis.fetch;
  let capturedOtp = "";
  globalThis.fetch = async (url, init) => {
    if (String(url).includes("api.resend.com/emails")) {
      const payload = JSON.parse(String(init?.body || "{}"));
      const match = String(payload.text || "").match(/\b(\d{6})\b/);
      capturedOtp = match ? match[1] : "";
      return new Response(JSON.stringify({ id: "re_reset_1" }), { status: 200 });
    }
    return origFetch(url, init);
  };

  try {
    const sendRes = await sendOtpHandler({
      request: makeJsonReq("https://www.bizgarh.com/api/auth/send-otp", {
        email: "reset.tester@example.com",
        purpose: "reset"
      }),
      env
    });
    assert.equal(sendRes.status, 200);
    assert.match(capturedOtp, /^\d{6}$/);

    // Verify OTP for purpose: "reset" -> issues one-time resetToken
    const verifyRes = await verifyOtpHandler({
      request: makeJsonReq("https://www.bizgarh.com/api/auth/verify-otp", {
        email: "reset.tester@example.com",
        purpose: "reset",
        code: capturedOtp
      }),
      env
    });
    assert.equal(verifyRes.status, 200);
    const verifyData = await verifyRes.json();
    assert.equal(verifyData.ok, true);
    assert.ok(verifyData.resetToken && verifyData.resetToken.length >= 32, "verify-otp returns resetToken for reset purpose");

    // Reset password with verified token -> 200
    const resetRes = await resetPasswordHandler({
      request: makeJsonReq("https://www.bizgarh.com/api/auth/reset-password", {
        email: "reset.tester@example.com",
        resetToken: verifyData.resetToken,
        password: "BrandNewPassword9"
      }),
      env
    });
    assert.equal(resetRes.status, 200);
    const resetData = await resetRes.json();
    assert.equal(resetData.ok, true);
    assertNoSecretLeaks(resetData, "BrandNewPassword9");

    // Replaying the same resetToken MUST fail (single-use)
    const replayRes = await resetPasswordHandler({
      request: makeJsonReq("https://www.bizgarh.com/api/auth/reset-password", {
        email: "reset.tester@example.com",
        resetToken: verifyData.resetToken,
        password: "AnotherPassword9"
      }),
      env
    });
    assert.equal(replayRes.status, 401);

    // Old password rejected, new password works cross-device
    const oldLogin = await loginHandler({
      request: makeJsonReq("https://www.bizgarh.com/api/auth/login", {
        email: "reset.tester@example.com",
        password: "OldPassword1"
      }),
      env
    });
    assert.equal(oldLogin.status, 401);

    const newLogin = await loginHandler({
      request: makeJsonReq("https://www.bizgarh.com/api/auth/login", {
        email: "reset.tester@example.com",
        password: "BrandNewPassword9"
      }),
      env
    });
    assert.equal(newLogin.status, 200);
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("change-password supports initial password setup and verifies currentPassword once set", async () => {
  const kv = createMemoryKv();
  const env = makeEnv(kv);

  // Initial password setup for an OTP/Google-only user with no server password yet
  const setupRes = await changePasswordHandler({
    request: makeJsonReq("https://www.bizgarh.com/api/auth/change-password", {
      email: "google.only@example.com",
      name: "Google Learner",
      newPassword: "InitialPassword1"
    }),
    env
  });
  assert.equal(setupRes.status, 200);
  const setupData = await setupRes.json();
  assert.equal(setupData.ok, true);
  assert.equal(setupData.user.email, "google.only@example.com");
  assertNoSecretLeaks(setupData, "InitialPassword1");

  // Changing password without currentPassword -> 400 current_password_required
  const missingCurrentRes = await changePasswordHandler({
    request: makeJsonReq("https://www.bizgarh.com/api/auth/change-password", {
      email: "google.only@example.com",
      newPassword: "UpdatedPassword2"
    }),
    env
  });
  assert.equal(missingCurrentRes.status, 400);
  assert.equal((await missingCurrentRes.json()).code, "current_password_required");

  // Wrong currentPassword -> 401 invalid_credentials
  const wrongCurrentRes = await changePasswordHandler({
    request: makeJsonReq("https://www.bizgarh.com/api/auth/change-password", {
      email: "google.only@example.com",
      currentPassword: "WrongOldPassword",
      newPassword: "UpdatedPassword2"
    }),
    env
  });
  assert.equal(wrongCurrentRes.status, 401);
  assert.equal((await wrongCurrentRes.json()).code, "invalid_credentials");

  // Correct currentPassword -> 200
  const okChangeRes = await changePasswordHandler({
    request: makeJsonReq("https://www.bizgarh.com/api/auth/change-password", {
      email: "google.only@example.com",
      currentPassword: "InitialPassword1",
      newPassword: "UpdatedPassword2"
    }),
    env
  });
  assert.equal(okChangeRes.status, 200);

  // Login succeeds with updated password
  const loginRes = await loginHandler({
    request: makeJsonReq("https://www.bizgarh.com/api/auth/login", {
      email: "google.only@example.com",
      password: "UpdatedPassword2"
    }),
    env
  });
  assert.equal(loginRes.status, 200);
});

test("Untrusted cross-site origins are rejected with 403 on all password auth endpoints", async () => {
  const kv = createMemoryKv();
  const env = makeEnv(kv);
  const evilHeaders = { Origin: "https://evil.example" };

  for (const [handler, url, body] of [
    [registerHandler, "https://www.bizgarh.com/api/auth/register", { email: "a@b.com", password: "password1" }],
    [loginHandler, "https://www.bizgarh.com/api/auth/login", { email: "a@b.com", password: "password1" }],
    [migrateLocalHandler, "https://www.bizgarh.com/api/auth/migrate-local", { email: "a@b.com", password: "password1" }],
    [resetPasswordHandler, "https://www.bizgarh.com/api/auth/reset-password", { email: "a@b.com", resetToken: "abc", password: "password1" }],
    [changePasswordHandler, "https://www.bizgarh.com/api/auth/change-password", { email: "a@b.com", newPassword: "password1" }]
  ]) {
    const res = await handler({
      request: makeJsonReq(url, body, evilHeaders),
      env
    });
    assert.equal(res.status, 403, `${url} must reject cross-site origin`);
  }

  // Preflight OPTIONS still succeeds cleanly
  const optRes = await registerHandler({
    request: new Request("https://www.bizgarh.com/api/auth/register", {
      method: "OPTIONS",
      headers: { Origin: "https://www.bizgarh.com" }
    })
  });
  assert.equal(optRes.status, 204);
});

test("Isolation invariant: storing auth_user:saurabh.rajak.9@gmail.com causes ZERO pollution to learner_counts or commerce:v1", async () => {
  const kv = createMemoryKv();
  const env = makeEnv(kv);

  const migRes = await migrateLocalHandler({
    request: makeJsonReq("https://www.bizgarh.com/api/auth/migrate-local", {
      email: "saurabh.rajak.9@gmail.com",
      password: "SaurabhTestPassword1",
      name: "Saurabh Rajak",
      providers: ["email"]
    }),
    env
  });
  assert.equal(migRes.status, 201);

  const authRec = await readAuthUser(env, "saurabh.rajak.9@gmail.com");
  assert.ok(authRec, "auth_user:saurabh.rajak.9@gmail.com exists in KV");

  // Only auth_user:* key exists in KV — no commerce:v1, sale:*, digest:*, or learner_counts touched
  const allKeys = Array.from(kv.store.keys());
  assert.deepEqual(allKeys, ["auth_user:saurabh.rajak.9@gmail.com"]);

  // commerce:v1 state has zero students, zero sales, zero creator revenue
  const commerce = await readCommerceDoc(env);
  assert.equal((commerce.orders || []).length, 0);
  assert.equal((commerce.payments || []).length, 0);
  assert.equal((commerce.commissions || []).length, 0);
  assert.equal(Object.keys(commerce.enrolls || {}).length, 0);
  assert.deepEqual(learnerCountsFromDoc(commerce), { counts: {}, courseCount: 0, totalLearners: 0 });

  // POST /api/catalog/commerce learner_counts returns zero counts and never counts auth_user:* records
  const countsRes = await commerceOnRequest({
    request: makeJsonReq("https://www.bizgarh.com/api/catalog/commerce", {
      action: "learner_counts"
    }),
    env
  });
  assert.equal(countsRes.status, 200);
  const countsData = await countsRes.json();
  assert.deepEqual(countsData.counts || {}, {});
});

test("Direct Create Account (register) for saurabh.rajak.9@gmail.com logs in cross-device on iOS/Android with ZERO commerce/learner pollution", async () => {
  const kv = createMemoryKv();
  const env = makeEnv(kv);

  const regRes = await registerHandler({
    request: new Request("https://www.bizgarh.com/api/auth/register", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: "null",
        "Sec-Fetch-Site": "same-origin"
      },
      body: JSON.stringify({
        name: "Saurabh Rajak",
        email: "saurabh.rajak.9@gmail.com",
        password: "SaurabhDirectPassword1",
        emailVerified: false
      })
    }),
    env
  });
  assert.equal(regRes.status, 201);
  const regData = await regRes.json();
  assert.equal(regData.ok, true);
  assert.equal(regData.user.email, "saurabh.rajak.9@gmail.com");
  assertNoSecretLeaks(regData, "SaurabhDirectPassword1");

  // Immediately works on second device (Android Chrome / iPhone Safari)
  const loginRes = await loginHandler({
    request: makeJsonReq("https://www.bizgarh.com/api/auth/login", {
      email: "saurabh.rajak.9@gmail.com",
      password: "SaurabhDirectPassword1"
    }),
    env
  });
  assert.equal(loginRes.status, 200);

  // Zero commerce:v1 / learner_counts pollution
  assert.deepEqual(Array.from(kv.store.keys()), ["auth_user:saurabh.rajak.9@gmail.com"]);
  const commerce = await readCommerceDoc(env);
  assert.deepEqual(learnerCountsFromDoc(commerce), { counts: {}, courseCount: 0, totalLearners: 0 });
});

test("Frontend js/app.js supports direct Create account without OTP, clean standard login copy, keepalive migration, and desk265 cache-bust", () => {
  const appSrc = fs.readFileSync(path.join(REPO_ROOT, "js/app.js"), "utf8");
  const authUsersSrc = fs.readFileSync(path.join(REPO_ROOT, "functions/_shared/auth-users.js"), "utf8");
  const cssSrc = fs.readFileSync(path.join(REPO_ROOT, "css/style.css"), "utf8");
  const indexHtml = fs.readFileSync(path.join(REPO_ROOT, "index.html"), "utf8");

  // Cross-device auth endpoints wired in js/app.js
  assert.match(appSrc, /\/api\/auth\/login/);
  assert.match(appSrc, /\/api\/auth\/register/);
  assert.match(appSrc, /\/api\/auth\/migrate-local/);
  assert.match(appSrc, /\/api\/auth\/reset-password/);
  assert.match(appSrc, /\/api\/auth\/change-password/);
  assert.match(appSrc, /maybeMigrateLocalPasswordAccount\(\)/);

  // Direct Create Account modal: normal "Create account" submit button, NO forced Email OTP
  const signupModalStart = appSrc.indexOf('<div class="overlay" id="signupModal">');
  const signupModalEnd = appSrc.indexOf('<div class="overlay" id="forgotModal">');
  assert.ok(signupModalStart > 0 && signupModalEnd > signupModalStart);
  const signupModalHtml = appSrc.slice(signupModalStart, signupModalEnd);
  assert.match(signupModalHtml, /<button[^>]*type="submit"[^>]*>Create account<\/button>/);
  assert.doesNotMatch(signupModalHtml, /Send verification code/i);

  const signupHandlerStart = appSrc.indexOf('bindChromeOnce(document.getElementById("signupForm")');
  const signupHandlerEnd = appSrc.indexOf('bindChromeOnce(document.getElementById("forgotForm")');
  assert.ok(signupHandlerStart > 0 && signupHandlerEnd > signupHandlerStart);
  const signupHandler = appSrc.slice(signupHandlerStart, signupHandlerEnd);
  assert.match(signupHandler, /registerServerAuthAccount\(/);
  assert.match(signupHandler, /completeStudentSession\(/);
  assert.doesNotMatch(signupHandler, /requestEmailOtp\(/, "Create account must NOT force Email OTP verification");

  // Optional Login with Email OTP remains strictly inside Login modal
  const loginModalStart = appSrc.indexOf('<div class="overlay" id="loginModal">');
  const loginModalEnd = appSrc.indexOf('<div class="overlay" id="emailOtpLoginModal">');
  assert.ok(loginModalStart > 0 && loginModalEnd > loginModalStart);
  assert.match(appSrc.slice(loginModalStart, loginModalEnd), /data-open="emailOtpLoginModal">Login with Email OTP</);

  // Zero confusing "No synced password" / "saved on this device" copy anywhere
  assert.doesNotMatch(appSrc, /No synced password/i);
  assert.doesNotMatch(appSrc, /saved on this device/i);
  assert.doesNotMatch(authUsersSrc, /No synced password/i);
  assert.doesNotMatch(authUsersSrc, /saved on this device/i);
  assert.match(appSrc, /No account found for this email\. Please create an account\./);
  assert.match(appSrc, /Incorrect email or password\./);

  // Legacy migration uses keepalive: true, scans USERS_KEY as well as getUser(), and awaits sync before login redirect
  const syncFnStart = appSrc.indexOf("async function syncLocalPasswordToServer(");
  const syncFnEnd = appSrc.indexOf("async function registerServerAuthAccount(");
  assert.ok(syncFnStart > 0 && syncFnEnd > syncFnStart);
  const syncBlock = appSrc.slice(syncFnStart, syncFnEnd);
  assert.match(syncBlock, /keepalive:\s*true/);
  assert.match(syncBlock, /readList\(USERS_KEY\)/);

  // Duplicate toast suppression: setAuthStatus, setOtpStatus, openModal hide #toast
  const setAuthStatusStart = appSrc.indexOf("function setAuthStatus(");
  const setAuthStatusBlock = appSrc.slice(setAuthStatusStart, setAuthStatusStart + 500);
  assert.match(setAuthStatusBlock, /getElementById\("toast"\)\?\.classList\.remove\("show"\)/);

  const setOtpStatusStart = appSrc.indexOf("function setOtpStatus(");
  const setOtpStatusBlock = appSrc.slice(setOtpStatusStart, setOtpStatusStart + 500);
  assert.match(setOtpStatusBlock, /getElementById\("toast"\)\?\.classList\.remove\("show"\)/);

  // Login form must NOT call toast(...) alongside inline #loginStatus errors, and awaits legacy KV sync
  const loginHandlerStart = appSrc.indexOf('bindChromeOnce(document.getElementById("loginForm")');
  const loginHandlerEnd = appSrc.indexOf('bindChromeOnce(document.getElementById("emailOtpLoginForm")');
  assert.ok(loginHandlerStart > 0 && loginHandlerEnd > loginHandlerStart);
  const loginHandler = appSrc.slice(loginHandlerStart, loginHandlerEnd);
  assert.match(loginHandler, /setAuthStatus\("loginStatus"/);
  assert.match(loginHandler, /await Promise\.race\(\[\s*syncLocalPasswordToServer\(/);
  assert.doesNotMatch(loginHandler, /\btoast\(/, "loginForm must not fire floating toast over Welcome back heading");

  // Mobile modal top padding protects headings from top toast
  assert.match(cssSrc, /padding:\s*calc\(env\(safe-area-inset-top,\s*0px\)\s*\+\s*52px\)\s*0\s*0/);

  // Cache-bust bumped to desk265 everywhere
  assert.match(indexHtml, /\/js\/app\.js\?v=desk318/);
  assert.match(indexHtml, /\/css\/style\.css\?v=desk291/);
  assert.match(appSrc, /desk265/);
});
