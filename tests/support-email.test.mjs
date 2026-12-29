import test from "node:test";
import assert from "node:assert/strict";
import "./cloudflare-sockets-loader.mjs";
import { learnerCookie, staffCookie } from "../functions/_shared/session.js";

// Staff / learner identity now comes from server-signed session cookies.
process.env.SESSION_SECRET = process.env.SESSION_SECRET || "test-session-secret";
function staffCookieHeader() {
  return staffCookie("saurabh@bizgarh.com", "superadmin", true).split(";")[0];
}
function learnerCookieHeader(email) {
  return learnerCookie(email).split(";")[0];
}

const {
  buildMimeMessage,
  mailConfigStatus,
  resolveSmtpEndpoints,
  resolveSupportToEmail,
  sendResend,
  sendSmtp,
  sendTransactionalEmail
} = await import("../functions/_shared/mail.js");

const {
  buildSupportEmailPayload,
  dispatchSupportEmail,
  publicSupportDeliveryError,
  shouldInlineSupportAttachments
} = await import("../functions/_shared/support-mail.js");

const { onRequest: supportOnRequest } = await import("../functions/api/support.js");
const { SUPPORT_TICKETS_KV_KEY } = await import("../functions/_shared/support.js");

function createMockKv() {
  const store = new Map();
  return {
    store,
    async get(key) {
      const entry = store.get(key);
      if (!entry) return null;
      return typeof entry.value === "string" ? entry.value : null;
    },
    async getWithMetadata(key, opts) {
      const entry = store.get(key);
      if (!entry) return { value: null, metadata: null };
      if (opts?.type === "arrayBuffer") {
        return { value: entry.value, metadata: entry.metadata || null };
      }
      return { value: entry.value, metadata: entry.metadata || null };
    },
    async put(key, value, opts) {
      store.set(key, { value, metadata: opts?.metadata || null });
    }
  };
}

function createMockSmtpSocket(transcript, { failAuth = false, failData = false } = {}) {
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
          if (failData) push("552 5.3.4 Message size exceeds fixed limit");
          else push("250 2.0.0 OK queued");
        }
        return;
      }
      const cmd = text.trim();
      transcript.commands.push(cmd);
      if (cmd.startsWith("EHLO")) push("250-mock\r\n250 AUTH LOGIN");
      else if (cmd === "AUTH LOGIN") push("334 VXNlcm5hbWU6");
      else if (transcript.commands.at(-2) === "AUTH LOGIN") push("334 UGFzc3dvcmQ6");
      else if (transcript.commands.at(-3) === "AUTH LOGIN") {
        push(failAuth ? "535 5.7.8 Authentication failed" : "235 2.7.0 Authentication successful");
      } else if (cmd.startsWith("MAIL FROM:")) push("250 2.1.0 OK");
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

function clearMailProcessEnv() {
  for (const k of [
    "SMTP_HOST", "SMTP_PORT", "SMTP_USER", "SMTP_PASS", "MAIL_FROM",
    "RESEND_API_KEY", "RESEND_FROM", "EMAIL_PROVIDER",
    "SUPPORT_TO_EMAIL", "DESK_EMAIL", "SUPPORT_INLINE_ATTACHMENTS"
  ]) {
    delete process.env[k];
  }
}

test("mail.js: sendSmtp sets customer Reply-To, sanitizes CRLF, and encodes MIME attachments", async () => {
  clearMailProcessEnv();
  const transcript = { commands: [], rawData: "" };
  globalThis.__MOCK_CF_CONNECT__ = () => createMockSmtpSocket(transcript);

  const res = await sendSmtp({
    to: "desk@bizgarh.com",
    name: "Bizgarh Desk",
    replyTo: '"Riya\r\nBcc: evil@attacker.com" <riya@example.com>',
    subject: "New support query",
    html: "<p>Hello desk</p>",
    text: "Hello desk",
    attachments: [
      {
        filename: "screenshot.png",
        contentType: "image/png",
        contentBase64: Buffer.from("PNGDATA").toString("base64")
      }
    ],
    env: {
      SMTP_HOST: "smtpout.secureserver.net",
      SMTP_PORT: "465",
      SMTP_USER: "desk@bizgarh.com",
      SMTP_PASS: "test-secret",
      MAIL_FROM: "Bizgarh Desk <desk@bizgarh.com>"
    }
  });

  assert.equal(res.provider, "smtp");
  assert.equal(res.to, "desk@bizgarh.com");
  assert.ok(transcript.commands.includes("RCPT TO:<desk@bizgarh.com>"));
  assert.ok(transcript.rawData.includes("Content-Type: multipart/mixed;"));
  assert.ok(transcript.rawData.includes('Content-Disposition: attachment; filename="screenshot.png"'));
  // CRLF injection collapsed onto one header line (never spawns a Bcc: header line).
  assert.ok(!/\r\nBcc:/i.test(transcript.rawData));
  assert.ok(transcript.rawData.includes("Reply-To:"));
  assert.ok(transcript.rawData.includes("riya@example.com"));
});

test("mail.js: sendTransactionalEmail uses Resend when SMTP_PASS missing and reports clear error when unconfigured", async () => {
  clearMailProcessEnv();

  await assert.rejects(
    () => sendTransactionalEmail({ to: "desk@bizgarh.com", subject: "Test", html: "<p>x</p>", text: "x" }, {}),
    (err) => err.code === "email_not_configured" && /SMTP_PASS|RESEND_API_KEY/.test(err.message)
  );

  let captured = null;
  const fakeFetch = async (url, init) => {
    captured = { url, init, body: JSON.parse(init.body) };
    return new Response(JSON.stringify({ id: "re_test_123" }), { status: 200 });
  };

  const out = await sendResend({
    to: "desk@bizgarh.com",
    replyTo: "learner@example.com",
    subject: "Need help",
    html: "<p>Hi</p>",
    text: "Hi",
    attachments: [{ filename: "note.pdf", contentBase64: "JVBERg==" }],
    env: { RESEND_API_KEY: "re_secret_key", RESEND_FROM: "Bizgarh Desk <desk@bizgarh.com>" },
    fetchImpl: fakeFetch
  });

  assert.equal(out.provider, "resend");
  assert.equal(out.messageId, "re_test_123");
  assert.equal(captured.url, "https://api.resend.com/emails");
  assert.deepEqual(captured.body.to, ["desk@bizgarh.com"]);
  assert.equal(captured.body.reply_to, "learner@example.com");
  assert.equal(captured.body.attachments[0].filename, "note.pdf");

  const status = mailConfigStatus({ RESEND_API_KEY: "re_secret_key", SUPPORT_TO_EMAIL: "support@bizgarh.com" });
  assert.equal(status.configured, true);
  assert.equal(status.provider, "resend");
  assert.equal(status.to, "support@bizgarh.com");
  assert.equal(JSON.stringify(status).includes("re_secret_key"), false);
  assert.equal(resolveSupportToEmail({}), "desk@bizgarh.com");

  // When both providers are configured, prefer Resend (HTTPS) unless EMAIL_PROVIDER=smtp.
  const both = mailConfigStatus({ SMTP_PASS: "x", RESEND_API_KEY: "re_secret_key" });
  assert.equal(both.provider, "resend");
  const forceSmtp = mailConfigStatus({ SMTP_PASS: "x", RESEND_API_KEY: "re_secret_key", EMAIL_PROVIDER: "smtp" });
  assert.equal(forceSmtp.provider, "smtp");

  const endpoints = resolveSmtpEndpoints({ SMTP_HOST: "smtpout.secureserver.net", SMTP_PORT: "465" });
  assert.equal(endpoints[0].host, "smtpout.secureserver.net");
  assert.ok(endpoints.some((e) => e.host === "smtp.titan.email" && e.port === 465));
  assert.equal(shouldInlineSupportAttachments({}), false);
  assert.equal(shouldInlineSupportAttachments({ SUPPORT_INLINE_ATTACHMENTS: "1" }), true);
});

test("support-mail.js: with SUPPORT_EMAIL_FILE_LINKS=1 the payload carries full clickable attachment URLs", () => {
  clearMailProcessEnv();
  const payload = buildSupportEmailPayload({
    origin: "https://www.bizgarh.com",
    env: { SUPPORT_EMAIL_FILE_LINKS: "1" },
    attachedIds: ["att_img1"],
    ticket: {
      id: "tk-12345",
      name: "Aarav Sharma",
      email: "aarav@example.com",
      whatsapp: "+919876543210",
      body: "Cannot open lesson 3 video.\nAttached screenshot and recording.",
      source: "contact",
      at: "2026-12-02T17:30:00.000Z",
      attachments: [
        { id: "att_img1", name: "screen.png", type: "image/png", kind: "image", size: 42000, url: "/api/support/attachment/att_img1" },
        { id: "att_vid2", name: "clip.mp4", type: "video/mp4", kind: "video", size: 8 * 1024 * 1024, url: "/api/support/attachment/att_vid2" }
      ]
    }
  });

  assert.equal(payload.to, "desk@bizgarh.com");
  assert.ok(payload.replyTo.includes("aarav@example.com"));
  assert.ok(payload.subject.includes("tk-12345"));
  assert.ok(payload.html.includes("Aarav Sharma"));
  assert.ok(payload.html.includes("https://wa.me/919876543210"));
  assert.ok(payload.html.includes("https://www.bizgarh.com/api/support/attachment/att_img1"));
  assert.ok(payload.html.includes("https://www.bizgarh.com/api/support/attachment/att_vid2?download=1"));
  assert.ok(payload.html.includes("<img src=\"https://www.bizgarh.com/api/support/attachment/att_img1\""));
  assert.ok(payload.text.includes("https://wa.me/919876543210"));
  assert.ok(payload.text.includes("https://www.bizgarh.com/api/support/attachment/att_vid2"));
});

test("support-mail.js: falls back to link-only email if provider rejects MIME attachment size", async () => {
  clearMailProcessEnv();
  const calls = [];
  const mockSender = async (opts) => {
    calls.push(opts.attachments.length);
    if (opts.attachments.length > 0) {
      const err = new Error("552 Message size exceeds fixed limit");
      err.code = "smtp_error";
      throw err;
    }
    return { provider: "smtp", to: opts.to, messageId: "<fallback@bizgarh.com>" };
  };

  const res = await dispatchSupportEmail({
    ticket: {
      id: "tk-fallback",
      name: "Meera",
      email: "meera@example.com",
      whatsapp: "+919988776655",
      body: "Here is my file",
      attachments: [{ id: "att_12345678", name: "doc.pdf", type: "application/pdf", kind: "doc", size: 1000, url: "/api/support/attachment/att_12345678" }]
    },
    env: { SUPPORT_INLINE_ATTACHMENTS: "1" },
    origin: "https://www.bizgarh.com",
    rawAttachments: [{ id: "att_12345678", name: "doc.pdf", type: "application/pdf", bytes: new Uint8Array([1, 2, 3]).buffer }],
    sendEmailImpl: mockSender
  });

  assert.deepEqual(calls, [1, 0]);
  assert.equal(res.ok, true);
  assert.equal(res.emailDelivery.status, "sent");
  assert.equal(res.emailDelivery.attempts, 1);
});

test("POST /api/support dispatches email to desk@bizgarh.com with replyTo + attachments and records sent status in KV", async () => {
  clearMailProcessEnv();
  const kv = createMockKv();
  const sentEmails = [];
  const fakeSend = async (opts) => {
    sentEmails.push(opts);
    return { provider: "smtp", to: opts.to, messageId: "<msg1@bizgarh.com>" };
  };

  const fd = new FormData();
  fd.set("name", "Saurabh Tester");
  fd.set("email", "tester@example.com");
  fd.set("whatsapp", "+919876543210");
  fd.set("message", "Testing desk delivery with image attachment");
  fd.append("attachments", new File([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])], "issue.png", { type: "image/png" }));

  const req = new Request("https://www.bizgarh.com/api/support", {
    method: "POST",
    headers: { Origin: "https://www.bizgarh.com" },
    body: fd
  });

  const res = await supportOnRequest({
    request: req,
    env: { SALES: kv, SMTP_PASS: "configured-pass" },
    sendEmailImpl: fakeSend
  });
  assert.equal(res.status, 201);
  const body = await res.json();
  assert.equal(body.ok, true);
  assert.equal(body.delivered, true);
  assert.equal(body.emailDelivery.status, "sent");
  assert.equal(body.emailDelivery.to, "desk@bizgarh.com");
  assert.equal(body.error, undefined);

  assert.equal(sentEmails.length, 1);
  assert.equal(sentEmails[0].to, "desk@bizgarh.com");
  assert.ok(sentEmails[0].replyTo.includes("tester@example.com"));
  // Default: link-only notification (attachment stored in KV/R2; URL in HTML body).
  assert.equal(sentEmails[0].attachments.length, 0);
  // desk365: the desk mail names the file but carries no file URL / remote image (mail filters quarantined those).
  assert.ok(sentEmails[0].html.includes("issue.png"));
  assert.ok(!sentEmails[0].html.includes("/api/support/attachment/"));
  assert.ok(!/<img\b/i.test(sentEmails[0].html));
  assert.ok(!sentEmails[0].text.includes("/api/support/attachment/"));

  const stored = JSON.parse(await kv.get(SUPPORT_TICKETS_KV_KEY));
  assert.equal(stored.tickets.length, 1);
  assert.equal(stored.tickets[0].emailDelivery.status, "sent");
  assert.equal(stored.tickets[0].emailDelivery.provider, "smtp");
  assert.equal(stored.tickets[0].emailDelivery.attempts, 1);
  assert.ok(stored.tickets[0].emailDelivery.sentAt);
  assert.equal(stored.tickets[0].attachments.length, 1);
});

test("POST /api/support can inline small MIME attachments when SUPPORT_INLINE_ATTACHMENTS=1", async () => {
  clearMailProcessEnv();
  const kv = createMockKv();
  const sentEmails = [];
  const fd = new FormData();
  fd.set("name", "Inline Tester");
  fd.set("email", "inline@example.com");
  fd.set("whatsapp", "+919876543210");
  fd.set("message", "Please find screenshot");
  fd.append("attachments", new File([new Uint8Array([137, 80, 78, 71])], "shot.png", { type: "image/png" }));

  const res = await supportOnRequest({
    request: new Request("https://www.bizgarh.com/api/support", {
      method: "POST",
      headers: { Origin: "https://www.bizgarh.com" },
      body: fd
    }),
    env: { SALES: kv, SMTP_PASS: "configured-pass", SUPPORT_INLINE_ATTACHMENTS: "1" },
    sendEmailImpl: async (opts) => {
      sentEmails.push(opts);
      return { provider: "smtp", to: opts.to, messageId: "<inline@bizgarh.com>" };
    }
  });
  assert.equal(res.status, 201);
  assert.equal(sentEmails[0].attachments.length, 1);
  assert.equal(sentEmails[0].attachments[0].filename, "shot.png");
});

test("POST /api/support saves ticket & records emailDelivery failed when mail fails; Control GET exposes error & PATCH retry_email succeeds", async () => {
  clearMailProcessEnv();
  const kv = createMockKv();

  // 1. Submit while SMTP_PASS & RESEND_API_KEY are unset (real sendTransactionalEmail fails cleanly).
  const postReq = new Request("https://www.bizgarh.com/api/support", {
    method: "POST",
    headers: {
      Origin: "https://www.bizgarh.com",
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      name: "Kiran",
      email: "kiran@example.com",
      whatsapp: "+919123456789",
      message: "Payment went through but course locked",
      attachments: [
        {
          name: "receipt.png",
          type: "image/png",
          dataUrl: "data:image/png;base64," + Buffer.from("FAKEPNG").toString("base64")
        }
      ]
    })
  });

  const postRes = await supportOnRequest({ request: postReq, env: { SALES: kv } });
  assert.equal(postRes.status, 201);
  const postBody = await postRes.json();
  assert.equal(postBody.ok, true);
  assert.equal(postBody.delivered, false);
  assert.equal(postBody.emailDelivery.status, "failed");
  assert.equal(postBody.emailDelivery.to, "desk@bizgarh.com");
  assert.equal(postBody.emailDelivery.code, "email_not_configured");
  assert.equal(postBody.code, "email_not_configured");
  assert.match(postBody.error, /desk@bizgarh\.com/);
  assert.match(postBody.error, /saved/i);
  // Public POST response does not expose internal config details on ticket object.
  assert.equal(postBody.ticket.emailDelivery, undefined);
  // Query must still be stored in KV as the fallback when mail fails.
  const failedStored = JSON.parse(await kv.get(SUPPORT_TICKETS_KV_KEY));
  assert.equal(failedStored.tickets.length, 1);
  assert.equal(failedStored.tickets[0].emailDelivery.status, "failed");
  assert.equal(failedStored.tickets[0].emailDelivery.to, "desk@bizgarh.com");

  // 2. Staff GET returns full emailDelivery failure + mailConfig warning.
  const staffGetRes = await supportOnRequest({
    request: new Request("https://www.bizgarh.com/api/support", {
      method: "GET",
      headers: {
        Origin: "https://www.bizgarh.com",
        Cookie: staffCookieHeader()
      }
    }),
    env: { SALES: kv }
  });
  assert.equal(staffGetRes.status, 200);
  const staffBody = await staffGetRes.json();
  assert.equal(staffBody.mailConfig.configured, false);
  assert.equal(staffBody.tickets.length, 1);
  const savedTk = staffBody.tickets[0];
  assert.equal(savedTk.emailDelivery.status, "failed");
  assert.equal(savedTk.emailDelivery.code, "email_not_configured");
  assert.equal(savedTk.emailDelivery.attempts, 1);

  // 3. Learner GET omits internal emailDelivery & mailConfig.
  const learnerGetRes = await supportOnRequest({
    request: new Request("https://www.bizgarh.com/api/support?email=kiran@example.com", {
      method: "GET",
      headers: { Origin: "https://www.bizgarh.com", Cookie: learnerCookieHeader("kiran@example.com") }
    }),
    env: { SALES: kv }
  });
  const learnerBody = await learnerGetRes.json();
  assert.equal(learnerBody.tickets.length, 1);
  assert.equal(learnerBody.tickets[0].emailDelivery, undefined);
  assert.equal(learnerBody.mailConfig, undefined);

  // 4. Staff clicks Retry email after mail config is fixed.
  const retryCalls = [];
  const retryRes = await supportOnRequest({
    request: new Request("https://www.bizgarh.com/api/support", {
      method: "PATCH",
      headers: {
        Origin: "https://www.bizgarh.com",
        "Content-Type": "application/json",
        Cookie: staffCookieHeader()
      },
      body: JSON.stringify({ id: savedTk.id, action: "retry_email" })
    }),
    env: { SALES: kv, SMTP_PASS: "now-set" },
    sendEmailImpl: async (opts) => {
      retryCalls.push(opts);
      return { provider: "smtp", to: opts.to, messageId: "<retry-ok@bizgarh.com>" };
    }
  });

  assert.equal(retryRes.status, 200);
  const retryBody = await retryRes.json();
  assert.equal(retryBody.ok, true);
  assert.equal(retryBody.delivered, true);
  assert.equal(retryBody.emailDelivery.status, "sent");
  assert.equal(retryBody.emailDelivery.attempts, 2);
  assert.ok(retryBody.emailDelivery.sentAt);
  // Retry keeps link-only by default; ticket attachment remains in KV for Control.
  assert.equal(retryCalls.length, 1);
  assert.equal(retryCalls[0].attachments.length, 0);
  assert.ok(!retryCalls[0].html.includes("/api/support/attachment/"));
});

test("support-mail.js: publicSupportDeliveryError never exposes secrets and covers auth failure", () => {
  assert.match(publicSupportDeliveryError("smtp_auth_failed"), /desk@bizgarh\.com/);
  assert.match(publicSupportDeliveryError("email_not_configured"), /desk@bizgarh\.com/);
  assert.equal(publicSupportDeliveryError("smtp_auth_failed").includes("SMTP_PASS"), false);
  assert.equal(publicSupportDeliveryError("smtp_auth_failed").includes("password"), false);
});

test("POST /api/support surfaces smtp_auth_failed without fake success while keeping KV ticket", async () => {
  clearMailProcessEnv();
  const kv = createMockKv();
  const req = new Request("https://www.bizgarh.com/api/support", {
    method: "POST",
    headers: {
      Origin: "https://www.bizgarh.com",
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      name: "Auth Fail Probe",
      email: "probe@example.com",
      whatsapp: "+919876543210",
      message: "Simulated SMTP auth failure path"
    })
  });

  const res = await supportOnRequest({
    request: req,
    env: { SALES: kv, SMTP_PASS: "wrong-but-present" },
    sendEmailImpl: async () => {
      const err = new Error("SMTP login failed");
      err.code = "smtp_auth_failed";
      throw err;
    }
  });
  assert.equal(res.status, 201);
  const body = await res.json();
  assert.equal(body.ok, true);
  assert.equal(body.delivered, false);
  assert.equal(body.emailDelivery.status, "failed");
  assert.equal(body.emailDelivery.to, "desk@bizgarh.com");
  assert.equal(body.emailDelivery.code, "smtp_auth_failed");
  assert.equal(body.code, "smtp_auth_failed");
  assert.match(body.error, /could not email the desk/i);
  assert.match(body.error, /desk@bizgarh\.com/);

  const stored = JSON.parse(await kv.get(SUPPORT_TICKETS_KV_KEY));
  assert.equal(stored.tickets[0].emailDelivery.status, "failed");
  assert.equal(stored.tickets[0].emailDelivery.code, "smtp_auth_failed");
});

test("POST /api/support handles become-a-creator queries with creator subject", async () => {
  clearMailProcessEnv();
  const kv = createMockKv();
  const sent = [];
  const req = new Request("https://www.bizgarh.com/api/support", {
    method: "POST",
    headers: {
      Origin: "https://www.bizgarh.com",
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      source: "become-a-creator",
      name: "Neha Verma",
      email: "neha@example.com",
      whatsapp: "+919876501234",
      message: "City: Mumbai\nExperience: 7 yrs\nSegments: Equity\n\nI teach swing trading."
    })
  });

  const res = await supportOnRequest({
    request: req,
    env: { SALES: kv, SMTP_PASS: "ok" },
    sendEmailImpl: async (opts) => {
      sent.push(opts);
      return { provider: "smtp", to: opts.to, messageId: "<creator@bizgarh.com>" };
    }
  });

  assert.equal(res.status, 201);
  assert.equal(sent.length, 1);
  assert.ok(sent[0].subject.startsWith("[Bizgarh Creator Application"));
  assert.equal(sent[0].to, "desk@bizgarh.com");
  assert.ok(sent[0].replyTo.includes("neha@example.com"));
});

test("desk419: a creator's CRM ticket reaches the desk, and only that creator and the owner can read it", async () => {
  clearMailProcessEnv();
  const kv = createMockKv();
  const sent = [];
  const call = (email, role, path, method, body) => supportOnRequest({
    request: new Request("https://www.bizgarh.com/api/support" + path, {
      method,
      headers: {
        Origin: "https://www.bizgarh.com",
        "Content-Type": "application/json",
        ...(email ? { Cookie: staffCookie(email, role, true).split(";")[0] } : {})
      },
      ...(body ? { body: JSON.stringify(body) } : {})
    }),
    env: { SALES: kv, SMTP_PASS: "ok" },
    sendEmailImpl: async (opts) => { sent.push(opts); return { provider: "smtp", to: opts.to, messageId: "<t@bizgarh.com>" }; }
  });
  const ticket = { source: "creator-crm", name: "Creator One", subject: "Payout late", category: "Payout", message: "Not received" };

  assert.equal((await call("", "", "", "POST", ticket)).status, 401, "needs a CRM login");
  // The email in the form is ignored for a creator: the ticket is always their own.
  const res = await call("one@example.com", "subadmin", "", "POST", { ...ticket, email: "two@example.com" });
  assert.equal(res.status, 201);
  const { ticket: saved } = await res.json();
  assert.equal(saved.email, "one@example.com");
  assert.equal(sent[0].to, "desk@bizgarh.com");
  assert.ok(sent[0].subject.includes("Payout late"));

  const titles = async (email, role, path) => (await (await call(email, role, path, "GET")).json()).tickets.map((t) => t.title);
  assert.deepEqual(await titles("one@example.com", "subadmin", "?creator=one@example.com"), ["Payout late"]);
  assert.deepEqual(await titles("two@example.com", "subadmin", "?creator=one@example.com"), []);
  assert.deepEqual(await titles("two@example.com", "subadmin", ""), []);
  assert.deepEqual(await titles("boss@example.com", "superadmin", ""), ["Payout late"]);
  assert.equal((await call("two@example.com", "subadmin", "", "PATCH", { id: saved.id, reply: "x" })).status, 404);
});
