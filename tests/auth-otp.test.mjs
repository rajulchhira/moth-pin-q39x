import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import "./cloudflare-sockets-loader.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..");

const {
  buildMimeMessage,
  encodeQuotedPrintable,
  sendResend,
  sendSmtp
} = await import("../functions/_shared/mail.js");

const {
  OTP_HOURLY_CAP,
  OTP_KV_PREFIX,
  OTP_MAX_ATTEMPTS,
  OTP_RESEND_COOLDOWN_SECONDS,
  OTP_RL_KV_PREFIX,
  OTP_TTL_SECONDS,
  buildOtpEmailPayload,
  constantTimeHashEqual,
  generateOtpCode,
  generateOtpSalt,
  hashOtpCode
} = await import("../functions/_shared/otp.js");

const { onRequest: sendOtpOnRequest } = await import("../functions/api/auth/send-otp.js");
const { onRequest: verifyOtpOnRequest } = await import("../functions/api/auth/verify-otp.js");

function createMockKv() {
  const store = new Map();
  const puts = [];
  const deletes = [];
  return {
    store,
    puts,
    deletes,
    async get(key) {
      const entry = store.get(key);
      return entry ? entry.value : null;
    },
    async put(key, value, opts) {
      const rec = { key, value: String(value), opts: opts || {} };
      puts.push(rec);
      store.set(key, rec);
    },
    async delete(key) {
      deletes.push(key);
      store.delete(key);
    }
  };
}

function clearMailProcessEnv() {
  for (const k of [
    "SMTP_HOST", "SMTP_PORT", "SMTP_USER", "SMTP_PASS", "MAIL_FROM",
    "RESEND_API_KEY", "RESEND_FROM", "EMAIL_PROVIDER"
  ]) {
    delete process.env[k];
  }
}

function makePost(url, body, origin = "https://www.bizgarh.com") {
  return new Request(url, {
    method: "POST",
    headers: {
      Origin: origin,
      "Content-Type": "application/json"
    },
    body: JSON.stringify(body)
  });
}

function createMockSmtpSocket(transcript) {
  const enc = new TextEncoder();
  const dec = new TextDecoder();
  let controller;
  let inData = false;
  let dataBuf = "";
  const push = (line) => controller.enqueue(enc.encode(line + "\r\n"));

  const readable = new ReadableStream({
    start(c) {
      controller = c;
      push("220 smtpout.secureserver.net ESMTP mock ready");
    }
  });
  const writable = new WritableStream({
    write(chunk) {
      const text = dec.decode(chunk);
      if (inData) {
        dataBuf += text;
        if (dataBuf.includes("\r\n.\r\n")) {
          inData = false;
          transcript.rawData = dataBuf;
          push("250 2.0.0 OK queued");
        }
        return;
      }
      const cmd = text.trim();
      transcript.commands.push(cmd);
      if (cmd.startsWith("EHLO")) push("250-mock\r\n250 AUTH LOGIN");
      else if (cmd === "AUTH LOGIN") push("334 VXNlcm5hbWU6");
      else if (transcript.commands.at(-2) === "AUTH LOGIN") push("334 UGFzc3dvcmQ6");
      else if (transcript.commands.at(-3) === "AUTH LOGIN") push("235 2.7.0 Authentication successful");
      else if (cmd.startsWith("MAIL FROM:")) push("250 2.1.0 OK");
      else if (cmd.startsWith("RCPT TO:")) push("250 2.1.5 OK");
      else if (cmd === "DATA") {
        inData = true;
        dataBuf = "";
        push("354 End data with <CR><LF>.<CR><LF>");
      } else if (cmd === "QUIT") push("221 2.0.0 Bye");
      else push("250 OK");
    }
  });
  return {
    opened: Promise.resolve(),
    readable,
    writable,
    close() {}
  };
}

function extractSixDigitCode(text) {
  const m = String(text || "").match(/Verification code:\s*(\d{6})/);
  return m ? m[1] : "";
}

test("OTP generation produces uniform 6-digit numeric strings and salted SHA-256 hashes verify in constant time", () => {
  const seen = new Set();
  for (let i = 0; i < 60; i++) {
    const code = generateOtpCode();
    assert.match(code, /^[1-9]\d{5}$/);
    seen.add(code);
  }
  assert.ok(seen.size > 50, "cryptographic OTP generator produces varied codes");

  const salt1 = generateOtpSalt();
  const salt2 = generateOtpSalt();
  assert.equal(salt1.length, 32);
  assert.notEqual(salt1, salt2);

  const h1 = hashOtpCode({ code: "482913", salt: salt1, email: "User@Example.com", purpose: "signup" });
  const h1Same = hashOtpCode({ code: "482913", salt: salt1, email: "user@example.com", purpose: "signup" });
  const hDiffSalt = hashOtpCode({ code: "482913", salt: salt2, email: "user@example.com", purpose: "signup" });
  const hDiffCode = hashOtpCode({ code: "482914", salt: salt1, email: "user@example.com", purpose: "signup" });
  const hDiffPurpose = hashOtpCode({ code: "482913", salt: salt1, email: "user@example.com", purpose: "reset" });

  assert.equal(constantTimeHashEqual(h1, h1Same), true);
  assert.equal(constantTimeHashEqual(h1, hDiffSalt), false);
  assert.equal(constantTimeHashEqual(h1, hDiffCode), false);
  assert.equal(constantTimeHashEqual(h1, hDiffPurpose), false);
  assert.equal(constantTimeHashEqual(h1, "not-hex"), false);
});

test("POST /api/auth/send-otp emails OTP, never leaks plaintext in API or KV, and POST /api/auth/verify-otp consumes it once", async () => {
  clearMailProcessEnv();
  const kv = createMockKv();
  const sent = [];
  const t0 = 1_796_265_000_000;

  const sendRes = await sendOtpOnRequest({
    request: makePost("https://www.bizgarh.com/api/auth/send-otp", {
      email: "Learner.One@Example.com",
      purpose: "signup",
      name: "Aarav Sharma"
    }),
    env: { SALES: kv, SMTP_PASS: "secret" },
    now: t0,
    sendEmailImpl: async (opts) => {
      sent.push(opts);
      return { provider: "smtp", to: opts.to, messageId: "<otp-1@bizgarh.com>" };
    }
  });

  assert.equal(sendRes.status, 200);
  const sendText = await sendRes.text();
  const sendBody = JSON.parse(sendText);
  assert.equal(sendBody.ok, true);
  assert.equal(sendBody.email, "learner.one@example.com");
  assert.equal(sendBody.purpose, "signup");
  assert.equal(sendBody.expiresInSeconds, OTP_TTL_SECONDS);
  assert.equal(sendBody.cooldownSeconds, OTP_RESEND_COOLDOWN_SECONDS);

  assert.equal(sent.length, 1);
  const emailedCode = extractSixDigitCode(sent[0].text);
  assert.match(emailedCode, /^\d{6}$/);

  // Zero OTP leak in API response AND zero plaintext OTP stored in KV.
  assert.equal(sendText.includes(emailedCode), false, "API response must never contain OTP");
  assert.equal("code" in sendBody || "otp" in sendBody || "hash" in sendBody || "salt" in sendBody, false);

  const kvKey = OTP_KV_PREFIX + "learner.one@example.com";
  const storedRaw = await kv.get(kvKey);
  assert.ok(storedRaw, "salted hash stored in SALES KV");
  assert.equal(storedRaw.includes(emailedCode), false, "KV must never store plaintext OTP");
  const storedPut = kv.puts.find((p) => p.key === kvKey);
  assert.equal(storedPut.opts.expirationTtl, OTP_TTL_SECONDS);

  // Purpose mismatch is rejected without consuming the OTP.
  const wrongPurposeRes = await verifyOtpOnRequest({
    request: makePost("https://www.bizgarh.com/api/auth/verify-otp", {
      email: "learner.one@example.com",
      code: emailedCode,
      purpose: "reset"
    }),
    env: { SALES: kv },
    now: t0 + 10_000
  });
  assert.equal(wrongPurposeRes.status, 400);
  const wrongPurposeBody = await wrongPurposeRes.json();
  assert.equal(wrongPurposeBody.code, "otp_purpose_mismatch");

  // Correct verification succeeds and deletes the key immediately.
  const verifyRes = await verifyOtpOnRequest({
    request: makePost("https://www.bizgarh.com/api/auth/verify-otp", {
      email: "LEARNER.ONE@example.com",
      code: emailedCode,
      purpose: "signup"
    }),
    env: { SALES: kv },
    now: t0 + 15_000
  });
  assert.equal(verifyRes.status, 200);
  const verifyBody = await verifyRes.json();
  assert.equal(verifyBody.ok, true);
  assert.equal(verifyBody.verified, true);
  assert.equal(verifyBody.email, "learner.one@example.com");
  assert.equal(await kv.get(kvKey), null, "OTP key deleted immediately after verification");

  // Replaying the same OTP fails (one-time consumption).
  const replayRes = await verifyOtpOnRequest({
    request: makePost("https://www.bizgarh.com/api/auth/verify-otp", {
      email: "learner.one@example.com",
      code: emailedCode,
      purpose: "signup"
    }),
    env: { SALES: kv },
    now: t0 + 16_000
  });
  assert.equal(replayRes.status, 400);
  const replayBody = await replayRes.json();
  assert.equal(replayBody.ok, false);
  assert.equal(replayBody.code, "otp_missing");
});

test("OTP verification enforces expiry and max 5 wrong attempts", async () => {
  clearMailProcessEnv();
  const kv = createMockKv();
  const sent = [];
  const t0 = 1_796_266_000_000;

  await sendOtpOnRequest({
    request: makePost("https://www.bizgarh.com/api/auth/send-otp", {
      email: "expire@example.com",
      purpose: "login"
    }),
    env: { SALES: kv, SMTP_PASS: "secret" },
    now: t0,
    sendEmailImpl: async (opts) => {
      sent.push(opts);
      return { provider: "smtp", to: opts.to, messageId: "<exp@bizgarh.com>" };
    }
  });
  const expiredCode = extractSixDigitCode(sent[0].text);

  const expiredRes = await verifyOtpOnRequest({
    request: makePost("https://www.bizgarh.com/api/auth/verify-otp", {
      email: "expire@example.com",
      code: expiredCode,
      purpose: "login"
    }),
    env: { SALES: kv },
    now: t0 + OTP_TTL_SECONDS * 1000 + 1
  });
  assert.equal(expiredRes.status, 400);
  const expiredBody = await expiredRes.json();
  assert.equal(expiredBody.code, "otp_expired");
  assert.equal(await kv.get(OTP_KV_PREFIX + "expire@example.com"), null);

  // Max attempts check
  sent.length = 0;
  await sendOtpOnRequest({
    request: makePost("https://www.bizgarh.com/api/auth/send-otp", {
      email: "brute@example.com",
      purpose: "reset"
    }),
    env: { SALES: kv, SMTP_PASS: "secret" },
    now: t0,
    sendEmailImpl: async (opts) => {
      sent.push(opts);
      return { provider: "smtp", to: opts.to, messageId: "<brute@bizgarh.com>" };
    }
  });
  const realCode = extractSixDigitCode(sent[0].text);
  const wrongCode = realCode === "000000" ? "111111" : "000000";

  for (let i = 1; i < OTP_MAX_ATTEMPTS; i++) {
    const res = await verifyOtpOnRequest({
      request: makePost("https://www.bizgarh.com/api/auth/verify-otp", {
        email: "brute@example.com",
        code: wrongCode,
        purpose: "reset"
      }),
      env: { SALES: kv },
      now: t0 + i * 1000
    });
    assert.equal(res.status, 400);
    const body = await res.json();
    assert.equal(body.code, "otp_invalid");
    assert.equal(body.remainingAttempts, OTP_MAX_ATTEMPTS - i);
  }

  // 5th wrong attempt invalidates and deletes the OTP key.
  const lockedRes = await verifyOtpOnRequest({
    request: makePost("https://www.bizgarh.com/api/auth/verify-otp", {
      email: "brute@example.com",
      code: wrongCode,
      purpose: "reset"
    }),
    env: { SALES: kv },
    now: t0 + 10_000
  });
  assert.equal(lockedRes.status, 429);
  const lockedBody = await lockedRes.json();
  assert.equal(lockedBody.code, "too_many_attempts");
  assert.equal(await kv.get(OTP_KV_PREFIX + "brute@example.com"), null);

  // Even the real code now fails.
  const afterLock = await verifyOtpOnRequest({
    request: makePost("https://www.bizgarh.com/api/auth/verify-otp", {
      email: "brute@example.com",
      code: realCode,
      purpose: "reset"
    }),
    env: { SALES: kv },
    now: t0 + 11_000
  });
  assert.equal(afterLock.status, 400);
  assert.equal((await afterLock.json()).code, "otp_missing");
});

test("POST /api/auth/send-otp enforces resend cooldown and hourly cap per email", async () => {
  clearMailProcessEnv();
  const kv = createMockKv();
  const codes = [];
  let now = 1_796_267_000_000;

  const sendOnce = (at) => sendOtpOnRequest({
    request: makePost("https://www.bizgarh.com/api/auth/send-otp", {
      email: "rate@example.com",
      purpose: "signup"
    }),
    env: { SALES: kv, SMTP_PASS: "secret" },
    now: at,
    sendEmailImpl: async (opts) => {
      codes.push(extractSixDigitCode(opts.text));
      return { provider: "smtp", to: opts.to, messageId: `<rl-${codes.length}@bizgarh.com>` };
    }
  });

  // 1st send succeeds.
  const r1 = await sendOnce(now);
  assert.equal(r1.status, 200);

  // Immediate resend within 45s fails with 429 cooldown + Retry-After header.
  const rCooldown = await sendOnce(now + 10_000);
  assert.equal(rCooldown.status, 429);
  const coolBody = await rCooldown.json();
  assert.equal(coolBody.code, "cooldown");
  assert.equal(coolBody.retryAfterSeconds, OTP_RESEND_COOLDOWN_SECONDS - 10);
  assert.equal(rCooldown.headers.get("Retry-After"), String(OTP_RESEND_COOLDOWN_SECONDS - 10));

  // Complete remaining sends up to OTP_HOURLY_CAP (spacing > cooldown).
  for (let i = 2; i <= OTP_HOURLY_CAP; i++) {
    now += (OTP_RESEND_COOLDOWN_SECONDS + 5) * 1000;
    const res = await sendOnce(now);
    assert.equal(res.status, 200, `send #${i} within hourly cap succeeds`);
  }

  // Next send within the same hour hits hourly cap.
  now += (OTP_RESEND_COOLDOWN_SECONDS + 5) * 1000;
  const rCap = await sendOnce(now);
  assert.equal(rCap.status, 429);
  const capBody = await rCap.json();
  assert.equal(capBody.code, "rate_limited");
  assert.ok(capBody.retryAfterSeconds > 0);
});

test("POST /api/auth/send-otp returns clean error when mail is unconfigured or fails delivery without burning rate limit", async () => {
  clearMailProcessEnv();
  const kv = createMockKv();
  const t0 = 1_796_268_000_000;

  // Missing SMTP_PASS & RESEND_API_KEY -> 503 email_not_configured.
  const unconfRes = await sendOtpOnRequest({
    request: makePost("https://www.bizgarh.com/api/auth/send-otp", {
      email: "user@example.com",
      purpose: "signup"
    }),
    env: { SALES: kv },
    now: t0
  });
  assert.equal(unconfRes.status, 503);
  const unconfBody = await unconfRes.json();
  assert.equal(unconfBody.ok, false);
  assert.equal(unconfBody.code, "email_not_configured");
  assert.equal(kv.puts.length, 0);

  // Provider transport error -> 502 email_delivery_failed, does not write OTP or rate-limit key.
  const failRes = await sendOtpOnRequest({
    request: makePost("https://www.bizgarh.com/api/auth/send-otp", {
      email: "user@example.com",
      purpose: "signup"
    }),
    env: { SALES: kv, SMTP_PASS: "secret" },
    now: t0,
    sendEmailImpl: async () => {
      const err = new Error("SMTP connection refused");
      err.code = "smtp_error";
      throw err;
    }
  });
  assert.equal(failRes.status, 502);
  const failBody = await failRes.json();
  assert.equal(failBody.ok, false);
  assert.equal(failBody.code, "email_delivery_failed");
  assert.equal(await kv.get(OTP_KV_PREFIX + "user@example.com"), null);
  assert.equal(await kv.get(OTP_RL_KV_PREFIX + "user@example.com"), null);
});

test("OTP email adheres to RFC 5322 & anti-spam headers on both SMTP and Resend with clean semantic template", async () => {
  clearMailProcessEnv();
  const payload = buildOtpEmailPayload({
    email: "student@gmail.com",
    code: "619428",
    purpose: "signup",
    name: "Priya Nair"
  });

  // Template hygiene checks
  assert.equal(payload.subject, "Your Bizgarh verification code");
  assert.equal(payload.fromName, "Bizgarh");
  assert.equal(payload.replyTo, "desk@bizgarh.com");
  assert.equal(payload.headers["Auto-Submitted"], "auto-generated");
  assert.equal(payload.headers["X-Auto-Response-Suppress"], "OOF, AutoReply");
  assert.ok(payload.text.includes("619428"));
  assert.ok(payload.text.includes("10 minutes"));
  assert.ok(payload.text.includes("Bizgarh Media Ventures Pvt. Ltd"));
  assert.ok(payload.html.includes("619428"));
  assert.ok(payload.html.includes("10 minutes"));
  assert.ok(payload.html.includes("Bizgarh Media Ventures Pvt. Ltd"));
  assert.equal(/Bizgarh Learning Pvt Ltd/i.test(payload.html + payload.text), false);
  assert.equal(/<img\b/i.test(payload.html), false, "no remote tracking images in OTP email");
  assert.equal(/!/.test(payload.subject), false, "no exclamation marks in subject");
  assert.equal(/FREE|URGENT|ACT NOW|CLICK HERE/.test(payload.subject + payload.text), false);

  // SMTP wire format checks
  const transcript = { commands: [], rawData: "" };
  globalThis.__MOCK_CF_CONNECT__ = () => createMockSmtpSocket(transcript);
  const smtpRes = await sendSmtp({
    ...payload,
    env: {
      SMTP_HOST: "smtpout.secureserver.net",
      SMTP_PORT: "465",
      SMTP_USER: "desk@bizgarh.com",
      SMTP_PASS: "secret",
      MAIL_FROM: "Bizgarh Desk <desk@bizgarh.com>"
    }
  });
  assert.equal(smtpRes.provider, "smtp");
  assert.match(smtpRes.messageId, /^<[^@\s]+@bizgarh\.com>$/);
  assert.ok(transcript.commands.includes("MAIL FROM:<desk@bizgarh.com>"));
  assert.ok(transcript.commands.includes("RCPT TO:<student@gmail.com>"));
  assert.ok(transcript.rawData.includes("From: Bizgarh <desk@bizgarh.com>\r\n"));
  assert.ok(transcript.rawData.includes("Reply-To: desk@bizgarh.com\r\n"));
  assert.ok(transcript.rawData.includes("Subject: Your Bizgarh verification code\r\n"), "ASCII subject sent plain without unnecessary base64");
  assert.ok(transcript.rawData.includes("MIME-Version: 1.0\r\n"));
  assert.ok(transcript.rawData.includes("Auto-Submitted: auto-generated\r\n"));
  assert.ok(transcript.rawData.includes("X-Auto-Response-Suppress: OOF, AutoReply\r\n"));
  assert.ok(transcript.rawData.includes("Content-Type: multipart/alternative;"));
  assert.ok(transcript.rawData.includes("Content-Transfer-Encoding: quoted-printable\r\n"));
  assert.ok(transcript.rawData.includes("619428"));

  // Header injection & reserved-header override protection
  const safeMime = buildMimeMessage({
    from: "Bizgarh <desk@bizgarh.com>",
    toHeader: "student@gmail.com",
    replyTo: "desk@bizgarh.com",
    subject: "Your Bizgarh verification code",
    text: "Code: 619428",
    html: "<p>Code: 619428</p>",
    headers: {
      "Auto-Submitted": "auto-generated\r\nBcc: evil@attacker.com",
      "Bcc": "evil@attacker.com",
      "X-Auto-Response-Suppress": "OOF, AutoReply"
    }
  });
  assert.equal(/\r\nBcc:/i.test(safeMime.raw), false);
  assert.ok(encodeQuotedPrintable("Hello — world ").includes("=20"));

  // Resend payload checks
  let capturedResend = null;
  const resendOut = await sendResend({
    ...payload,
    env: { RESEND_API_KEY: "re_test_key", RESEND_FROM: "Bizgarh Desk <desk@bizgarh.com>" },
    fetchImpl: async (url, init) => {
      capturedResend = { url, body: JSON.parse(init.body) };
      return new Response(JSON.stringify({ id: "re_otp_1" }), { status: 200 });
    }
  });
  assert.equal(resendOut.provider, "resend");
  assert.equal(capturedResend.body.from, "Bizgarh <desk@bizgarh.com>");
  assert.equal(capturedResend.body.reply_to, "desk@bizgarh.com");
  assert.deepEqual(capturedResend.body.headers, {
    "Auto-Submitted": "auto-generated",
    "X-Auto-Response-Suppress": "OOF, AutoReply"
  });
});

test("Frontend js/app.js & css/style.css remove all browser OTP generation/display and keep Google Sign-In & saurabh test access intact", () => {
  const appSrc = fs.readFileSync(path.join(REPO_ROOT, "js/app.js"), "utf8");
  const cssSrc = fs.readFileSync(path.join(REPO_ROOT, "css/style.css"), "utf8");
  const indexHtml = fs.readFileSync(path.join(REPO_ROOT, "index.html"), "utf8");

  // Fake browser OTP completely removed
  assert.doesNotMatch(appSrc, /\bfunction makeOtp\b/);
  assert.doesNotMatch(appSrc, /\bfunction paintOtpMail\b/);
  assert.doesNotMatch(appSrc, /\bOTP_STORE_KEY\b/);
  assert.doesNotMatch(appSrc, /id="otpMail"/);
  assert.doesNotMatch(appSrc, /gmail-card/);
  assert.doesNotMatch(cssSrc, /\.gmail-card\b/);

  // Real server endpoints wired
  assert.match(appSrc, /\/api\/auth\/send-otp/);
  assert.match(appSrc, /\/api\/auth\/verify-otp/);
  assert.match(appSrc, /We sent a 6-digit code to/);
  assert.match(appSrc, /Resend code in/);

  // Google Sign-In & saurabh.rajak.9@gmail.com test access intact
  assert.match(appSrc, /data-social="google"/);
  assert.match(appSrc, /\/auth\/" \+ encodeURIComponent\(provider\)/);
  assert.match(appSrc, /saurabh\.rajak\.9@gmail\.com/);

  // Cache-bust updated to desk265
  assert.match(indexHtml, /\/js\/app\.js\?v=desk269/);
  assert.match(indexHtml, /\/css\/style\.css\?v=desk269/);
  assert.match(indexHtml, /\/js\/boot\.js\?v=desk265/);
  assert.match(indexHtml, /\/js\/lms\.js\?v=desk266/);
});

test("isTrustedRequest accepts iOS Safari / WKWebView Origin: null same-origin and rejects cross-site origins", async () => {
  const { isTrustedRequest } = await import("../functions/_shared/support.js");

  const sameOriginNull = new Request("https://www.bizgarh.com/api/auth/send-otp", {
    method: "POST",
    headers: { Origin: "null", "Sec-Fetch-Site": "same-origin" }
  });
  assert.equal(isTrustedRequest(sameOriginNull), true);

  const apexOrigin = new Request("https://bizgarh.com/api/auth/send-otp", {
    method: "POST",
    headers: { Origin: "https://bizgarh.com" }
  });
  assert.equal(isTrustedRequest(apexOrigin), true);

  const pagesPreview = new Request("https://abc123.bizgarh.pages.dev/api/auth/send-otp", {
    method: "POST",
    headers: { Origin: "https://abc123.bizgarh.pages.dev" }
  });
  assert.equal(isTrustedRequest(pagesPreview), true);

  const crossSiteNull = new Request("https://www.bizgarh.com/api/auth/send-otp", {
    method: "POST",
    headers: { Origin: "null", "Sec-Fetch-Site": "cross-site" }
  });
  assert.equal(isTrustedRequest(crossSiteNull), false);

  const evilOrigin = new Request("https://www.bizgarh.com/api/auth/send-otp", {
    method: "POST",
    headers: { Origin: "https://evil.example", Referer: "https://www.bizgarh.com/" }
  });
  assert.equal(isTrustedRequest(evilOrigin), false);
});

test("POST /api/auth/send-otp returns clear message on SMTP auth failure without blaming user email", async () => {
  clearMailProcessEnv();
  const kv = createMockKv();
  globalThis.__MOCK_CF_CONNECT__ = () => {
    const enc = new TextEncoder();
    const dec = new TextDecoder();
    let controller;
    const cmds = [];
    const push = (l) => controller.enqueue(enc.encode(l + "\r\n"));
    return {
      opened: Promise.resolve(),
      readable: new ReadableStream({ start(c) { controller = c; push("220 mock ready"); } }),
      writable: new WritableStream({
        write(chunk) {
          const cmd = dec.decode(chunk).trim();
          cmds.push(cmd);
          if (cmd.startsWith("EHLO")) push("250-mock\r\n250 AUTH LOGIN");
          else if (cmd === "AUTH LOGIN") push("334 VXNlcm5hbWU6");
          else if (cmds.at(-2) === "AUTH LOGIN") push("334 UGFzc3dvcmQ6");
          else if (cmds.at(-3) === "AUTH LOGIN") push("535 5.7.8 Authentication failed");
          else push("250 OK");
        }
      }),
      close() {}
    };
  };

  const env = {
    SALES: kv,
    SMTP_HOST: "smtpout.secureserver.net",
    SMTP_PORT: "465",
    SMTP_USER: "desk@bizgarh.com",
    SMTP_PASS: "bad-pass"
  };

  const res = await sendOtpOnRequest({
    request: makePost("https://www.bizgarh.com/api/auth/send-otp", { email: "saurabh@example.com", purpose: "login" }),
    env
  });
  assert.equal(res.status, 502);
  const body = await res.json();
  assert.equal(body.ok, false);
  assert.equal(body.code, "email_delivery_failed");
  assert.match(body.error, /continue with Google/i);
  assert.doesNotMatch(body.error, /check your email address/i);
});

test("iOS Safari auth UX & compatibility invariants (z-index layering, inline errors, OTP autofill, bfcache, storage fallback)", () => {
  const appSrc = fs.readFileSync(path.join(REPO_ROOT, "js/app.js"), "utf8");
  const bootSrc = fs.readFileSync(path.join(REPO_ROOT, "js/boot.js"), "utf8");
  const lmsSrc = fs.readFileSync(path.join(REPO_ROOT, "js/lms.js"), "utf8");
  const cssSrc = fs.readFileSync(path.join(REPO_ROOT, "css/style.css"), "utf8");

  // 1. Auth modal overlay & toast stack strictly above header (90), mobile nav (86), and dropdowns (120)
  const overlayZ = Number(cssSrc.match(/\.overlay\s*\{[^}]*z-index:\s*(\d+)/)?.[1] || 0);
  const toastZ = Number(cssSrc.match(/\.toast\s*\{[^}]*z-index:\s*(\d+)/)?.[1] || 0);
  assert.ok(overlayZ >= 1000, `Expected .overlay z-index >= 1000, got ${overlayZ}`);
  assert.ok(toastZ > overlayZ, `Expected .toast z-index (${toastZ}) > .overlay (${overlayZ})`);

  // 2. Mobile visualViewport keyboard sizing + top-placed toast + no WebKit blur animation glitch
  assert.match(cssSrc, /--vv-height/);
  assert.match(cssSrc, /--vv-top/);
  assert.match(cssSrc, /@media\s*\(max-width:\s*640px\)\s*\{[\s\S]*?\.toast\s*\{[^}]*top:/);
  const authInBlock = cssSrc.match(/@keyframes\s+authIn\s*\{[\s\S]*?\}\s*\}/)?.[0] || "";
  assert.doesNotMatch(authInBlock, /filter:\s*blur/);

  // 3. Inline status boxes on all auth forms
  for (const id of ["loginStatus", "emailOtpLoginStatus", "signupStatus", "forgotStatus"]) {
    assert.match(appSrc, new RegExp(`id="${id}"`), `Missing inline auth status #${id}`);
  }

  // 4. iOS Safari OTP AutoFill (no maxlength="1" truncation, numeric pattern, safe submit helper)
  assert.doesNotMatch(appSrc, /maxlength="1"\s+inputmode="numeric"/);
  assert.match(appSrc, /type="text"\s+maxlength="6"\s+inputmode="numeric"\s+pattern="\[0-9\]\*"\s+autocomplete="one-time-code"/);
  assert.match(appSrc, /function submitFormSafe\(/);
  assert.doesNotMatch(appSrc, /getElementById\("otpForm"\)\?\.requestSubmit/);

  // 5. Older iOS Safari compatibility: no .toSorted( in js/app.js and guarded AbortSignal.timeout
  assert.doesNotMatch(appSrc, /\.toSorted\(/);
  assert.doesNotMatch(appSrc, /signal:\s*AbortSignal\.timeout\(/);

  // 6. Private browsing / blocked storage safety + bfcache loader cleanup
  assert.match(appSrc, /function safeStorageGet\(/);
  assert.match(appSrc, /function safeStorageSet\(/);
  assert.match(appSrc, /globalThis\.__bgMemUser/);
  assert.match(appSrc, /addEventListener\("pageshow"/);
  assert.match(bootSrc, /addEventListener\("pageshow"/);
  assert.match(lmsSrc, /function seedLms\(\)\s*\{\s*try\s*\{/);

  // 7. Same-origin credentials on OTP endpoints
  assert.match(appSrc, /fetch\("\/api\/auth\/send-otp",\s*\{\s*method:\s*"POST",\s*credentials:\s*"same-origin"/);
  assert.match(appSrc, /fetch\("\/api\/auth\/verify-otp",\s*\{\s*method:\s*"POST",\s*credentials:\s*"same-origin"/);
});
