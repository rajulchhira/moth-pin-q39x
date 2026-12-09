/**
 * Watch progress is saved on the server so Control / Creator CRM see every learner, and a
 * verified Google login gets a real session (Control's Google button + public Google users).
 */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import "./cloudflare-sockets-loader.mjs";

const { onRequest: progressApi } = await import("../functions/api/progress.js");
const { onRequest: videoOtp } = await import("../functions/api/video/otp.js");
const { handler: ticketHandler } = await import("../functions/_shared/ticket.js");
const { signTicket, oauthUserFromGoogle } = await import("../functions/_shared/auth.js");
const { CATALOG_KV_KEY } = await import("../functions/_shared/catalog.js");
const { COMMERCE_KV_KEY } = await import("../functions/_shared/commerce.js");
const { PROGRESS_PREFIX } = await import("../functions/_shared/progress.js");
const { learnerCookie, staffCookie } = await import("../functions/_shared/session.js");

process.env.SESSION_SECRET = "test-session-secret-0123456789";
const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PAID_VDO = "aaaabbbbccccdddd1111222233334444";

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
        slingshot: { price: 449, title: "Slingshot", ownerEmail: "rrehann3377@gmail.com" },
        other: { price: 999, title: "Other", ownerEmail: "someone@example.com" }
      },
      extras: [],
      hidden: [],
      videos: { slingshot: [{ id: "l1", t: "Intro", vdoId: PAID_VDO, drm: true }], other: [] }
    }),
    [COMMERCE_KV_KEY]: JSON.stringify({
      orders: [{ id: "o1", email: "buyer@example.com", courseId: "slingshot", amount: 449, status: "PAID" }],
      enrolls: [{ email: "buyer@example.com", courseId: "slingshot" }]
    })
  });
  return { SALES: kv, SESSION_SECRET: process.env.SESSION_SECRET, VDOCIPHER_API_SECRET: "vdo-secret" };
}

function ctx(env, method, p, body, headers = {}) {
  const init = { method, headers: { "Content-Type": "application/json", Origin: "https://www.bizgarh.com", ...headers } };
  if (body != null) init.body = JSON.stringify(body);
  return { env, request: new Request("https://www.bizgarh.com" + p, init), params: {}, waitUntil() {} };
}
const cookie = (c) => String(c || "").split(";")[0];

test("learner marks lessons done; owner sees them; signed-out and other origins are refused", async () => {
  const env = makeEnv();
  const anon = await progressApi(ctx(env, "POST", "/api/progress", { courseId: "slingshot", lessons: [{ lessonId: "l1", idx: 0 }] }));
  assert.equal(anon.status, 401);
  const evil = await progressApi(ctx(env, "POST", "/api/progress", { courseId: "slingshot", lessons: [{ lessonId: "l1", idx: 0 }] }, {
    Origin: "https://evil.example", Cookie: cookie(learnerCookie("buyer@example.com"))
  }));
  assert.equal(evil.status, 403);

  const ok = await progressApi(ctx(env, "POST", "/api/progress", { courseId: "slingshot", lessons: [{ lessonId: "l1", idx: 0 }] }, {
    Cookie: cookie(learnerCookie("buyer@example.com"))
  }));
  assert.equal(ok.status, 200);
  assert.equal((await ok.json()).stored, 1);

  const mine = await (await progressApi(ctx(env, "GET", "/api/progress", null, { Cookie: cookie(learnerCookie("buyer@example.com")) }))).json();
  assert.ok(mine.courses.slingshot.done.l1);
  assert.ok(mine.courses.slingshot.doneIdx["0"]);

  const owner = await (await progressApi(ctx(env, "GET", "/api/progress", null, {
    Cookie: cookie(staffCookie("bizgarh@gmail.com", "superadmin", true))
  }))).json();
  assert.ok(owner.learners["buyer@example.com"].slingshot.done.l1);
});

test("a creator only sees learners of their own courses", async () => {
  const env = makeEnv();
  await env.SALES.put(PROGRESS_PREFIX + "a@example.com", JSON.stringify({
    email: "a@example.com",
    courses: { slingshot: { done: { l1: "x" } }, other: { done: { z: "x" } } }
  }));
  const rehan = await (await progressApi(ctx(env, "GET", "/api/progress", null, {
    Cookie: cookie(staffCookie("rrehann3377@gmail.com", "subadmin", true))
  }))).json();
  assert.deepEqual(Object.keys(rehan.learners["a@example.com"]), ["slingshot"]);
});

test("unlocking a paid video records the lesson as opened for that learner", async () => {
  const env = makeEnv();
  const orig = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    if (/vdocipher\.com\/api\/videos\/.+\/otp/.test(String(url))) {
      return new Response(JSON.stringify({ otp: "otp123", playbackInfo: "pb456" }), { status: 200 });
    }
    return orig(url, init);
  };
  try {
    const res = await videoOtp(ctx(env, "POST", "/api/video/otp", { videoId: PAID_VDO }, { Cookie: cookie(learnerCookie("buyer@example.com")) }));
    assert.equal(res.status, 200);
  } finally {
    globalThis.fetch = orig;
  }
  const doc = JSON.parse(env.SALES.store.get(PROGRESS_PREFIX + "buyer@example.com"));
  assert.ok(doc.courses.slingshot.opened.l1);
  assert.deepEqual(doc.courses.slingshot.done, {});
});

test("a verified Google ticket signs the learner in; an unverified one does not", async () => {
  const verified = signTicket(oauthUserFromGoogle({ email: "Bizgarh@gmail.com", email_verified: true, sub: "1" }), "google");
  const res = await ticketHandler({ path: "/api/auth/ticket/" + verified, queryStringParameters: {}, headers: {} });
  assert.equal(res.statusCode, 200);
  assert.match(String(res.headers["Set-Cookie"] || ""), /^bg_s=/);

  const unverified = signTicket(oauthUserFromGoogle({ email: "x@example.com", email_verified: false, sub: "2" }), "google");
  const res2 = await ticketHandler({ path: "/api/auth/ticket/" + unverified, queryStringParameters: {}, headers: {} });
  assert.equal(res2.statusCode, 200);
  assert.equal(res2.headers["Set-Cookie"], undefined);
});

test("browser code saves finished lessons on the server and Control reads them", () => {
  const lms = fs.readFileSync(path.join(REPO_ROOT, "js/lms.js"), "utf8");
  const app = fs.readFileSync(path.join(REPO_ROOT, "js/app.js"), "utf8");
  const core = fs.readFileSync(path.join(REPO_ROOT, "js/admin-core.js"), "utf8");
  assert.match(lms, /window\.bizgarhProgressSync\(email, courseId, idx\)/);
  assert.match(app, /settle\(hydrateMyProgressFromRemote\)/);
  assert.match(core, /AdminCore\.hydrateLearnerProgress = async/);
  for (const page of ["course.html", "control.html", "creator.html"]) {
    const html = fs.readFileSync(path.join(REPO_ROOT, page), "utf8");
    const bust = page === "course.html" ? "desk314" : "desk314";
    assert.ok(html.includes(`/js/app.js?v=${bust}`), page + " missing app.js ?" + bust);
  }
});
