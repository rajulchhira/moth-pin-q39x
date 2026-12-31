/** desk377: Auto Edit — Lucky uploads, the signed edit desk returns a cut, Lucky sends it to the queue. */
import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import "./cloudflare-sockets-loader.mjs";

process.env.SESSION_SECRET = "test-session-secret-0123456789";
const { onRequest: luckyApi } = await import("../functions/api/editor/auto-edit.js");
const { onRequest: deskApi } = await import("../functions/api/editor/auto-edit-desk.js");
const { onRequest: workflowApi } = await import("../functions/api/editor/workflow.js");
const { readStudioDoc, updateStudioDoc } = await import("../functions/_shared/creator-studio.js");
const { STAFF_KV_KEY } = await import("../functions/_shared/catalog.js");
const { prepareStaffRosterForWrite } = await import("../functions/_shared/staff-auth.js");
const { staffCookie } = await import("../functions/_shared/session.js");

const b64 = (bytes) => Buffer.from(bytes).toString("base64");
const pair = await crypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"]);
const PUB = b64(await crypto.subtle.exportKey("raw", pair.publicKey));
const CREATOR = "creator-a@bizgarh.in";
const OTHER = "creator-b@bizgarh.in";
const LUCKY = { email: "lucky@bizgarh.in", role: "subadmin" };
const OWNER = { email: "owner@bizgarh.in", role: "owner" };

function bucket() {
  const objects = new Map();
  const ups = new Map();
  let n = 0;
  const b = {
    objects,
    async put(key, body, opts = {}) {
      const cur = objects.get(key);
      if (opts.onlyIf && opts.onlyIf.etagMatches !== (cur && cur.etag)) return null;
      const buf = typeof body === "string" ? Buffer.from(body) : Buffer.from(await new Response(body).arrayBuffer());
      const row = { body: buf, size: buf.length, etag: `e${n += 1}`, httpMetadata: opts.httpMetadata || {} };
      objects.set(key, row);
      return row;
    },
    async get(key) { return objects.get(key) || null; },
    async head(key) { return objects.get(key) || null; },
    async delete(key) { objects.delete(key); },
    async createMultipartUpload(key) { const uploadId = `u${n += 1}`; ups.set(uploadId, { key, parts: new Map() }); return { uploadId }; },
    resumeMultipartUpload(key, uploadId) {
      const up = ups.get(uploadId);
      return {
        async uploadPart(i, bytes) { up.parts.set(i, Buffer.from(bytes)); return { etag: `p${i}` }; },
        async complete(parts) { await b.put(key, Buffer.concat(parts.map((p) => up.parts.get(p.partNumber)))); }
      };
    }
  };
  return b;
}

async function makeEnv() {
  const store = new Map();
  const env = {
    AUTO_EDIT_PUBLIC_KEY: PUB,
    SESSION_SECRET: process.env.SESSION_SECRET,
    MEDIA: bucket(),
    SALES: {
      async get(k) { return store.get(k) ?? null; },
      async put(k, v) { store.set(k, String(v)); },
      async delete(k) { store.delete(k); }
    }
  };
  const staff = await prepareStaffRosterForWrite(env, {
    staff: [
      { email: CREATOR, name: "Creator A", role: "subadmin", password: "creator-a-pass-1", status: "active", creatorEnabled: true },
      { email: OTHER, name: "Creator B", role: "subadmin", password: "creator-b-pass-1", status: "active", creatorEnabled: true },
      { email: LUCKY.email, name: "Lucky Yadav", role: "subadmin", password: "lucky-pass-123", status: "active", creatorEnabled: true }
    ]
  });
  store.set(STAFF_KV_KEY, JSON.stringify({ version: 1, ...staff }));
  return env;
}

async function call(api, env, who, method, body) {
  const headers = { "Content-Type": "application/json", Origin: "https://www.bizgarh.com" };
  if (who) headers.Cookie = String(staffCookie(who.email, who.role, who.role === "owner")).split(";")[0];
  const init = { method, headers, ...(body ? { body: JSON.stringify(body) } : {}) };
  const res = await api({ env, request: new Request("https://www.bizgarh.com/api/x", init), params: {}, waitUntil() {} });
  return { status: res.status, ...(await res.json()) };
}

async function sign(text, ts = Date.now()) {
  const sig = await crypto.subtle.sign({ name: "Ed25519" }, pair.privateKey, new TextEncoder().encode(`${ts}.${text}`));
  return { "X-Desk-Timestamp": String(ts), "X-Desk-Signature": b64(sig) };
}

async function desk(env, body, { signText } = {}) {
  const raw = JSON.stringify(body);
  const res = await deskApi({ env, request: new Request("https://www.bizgarh.com/api/x", { method: "POST", headers: await sign(signText ?? raw), body: raw }) });
  return { status: res.status, ...(await res.json()) };
}

async function deskUpload(env, id, text, extra = {}) {
  const start = await desk(env, { action: "upload-start", id, name: "final 1080.mp4", ...extra });
  const bytes = Buffer.from(text);
  const hash = createHash("sha256").update(bytes).digest("hex");
  const q = `key=${encodeURIComponent(start.key)}&uploadId=${start.uploadId}&part=1`;
  const put = async (headers) => (await deskApi({ env, request: new Request(`https://www.bizgarh.com/api/x?${q}`, { method: "PUT", headers, body: bytes }) })).json();
  assert.equal((await put(await sign(`PUT.${start.key}.${start.uploadId}.1.${"0".repeat(64)}`))).code, "unauthorized"); // other bytes
  const part = await put(await sign(`PUT.${start.key}.${start.uploadId}.1.${hash}`));
  assert.equal((await desk(env, { action: "upload-finish", key: start.key, uploadId: start.uploadId, parts: [part] })).ok, true);
  return start.key;
}

async function addVideo(env, over = {}) {
  const mediaKey = over.mediaKey || "creator-studio/auto-edit/abc/video.mp4";
  await env.MEDIA.put(mediaKey, "raw video");
  return call(luckyApi, env, LUCKY, "POST", { creatorEmail: CREATOR, name: "1 rule.mp4", mediaKey, note: "show the chart", ...over });
}

test("only Lucky, editors and the owner may open Auto Edit; the desk needs its signature", async () => {
  const env = await makeEnv();
  assert.equal((await call(luckyApi, env, null, "GET")).status, 401);
  assert.equal((await call(luckyApi, env, { email: CREATOR, role: "subadmin" }, "GET")).status, 403);
  assert.deepEqual((await call(luckyApi, env, LUCKY, "GET")).jobs, []);
  assert.equal((await call(luckyApi, env, OWNER, "GET")).ok, true);
  assert.equal((await desk(env, { action: "sync" }, { signText: "{}" })).status, 401);
  const bare = await deskApi({ env, request: new Request("https://www.bizgarh.com/api/x", { method: "POST", body: "{}" }) });
  assert.equal(bare.status, 401);
});

test("a video needs a real upload in its own folder and a real creator", async () => {
  const env = await makeEnv();
  assert.equal((await call(luckyApi, env, LUCKY, "POST", { creatorEmail: CREATOR, name: "x.mp4", mediaKey: "creator-studio/auto-edit/none/video.mp4" })).code, "bad_input");
  await env.MEDIA.put("pdfs/secret.pdf", "x");
  assert.equal((await call(luckyApi, env, LUCKY, "POST", { creatorEmail: CREATOR, name: "x.mp4", mediaKey: "pdfs/secret.pdf" })).code, "bad_input");
  assert.equal((await addVideo(env, { creatorEmail: "nobody@bizgarh.in" })).code, "bad_input");
  assert.equal((await addVideo(env)).ok, true);
  assert.equal((await addVideo(env)).code, "exists");
});

test("upload → edit → changes → edit → Main Admin, with nothing in the creator's queue before that", async () => {
  const env = await makeEnv();
  let r = await addVideo(env);
  const id = r.jobs[0].id;
  assert.equal(r.jobs[0].held, true); // no style for this creator yet
  let s = await desk(env, { action: "sync", styles: { [CREATOR]: { ready: true, name: "Blue" } } });
  assert.deepEqual(s.jobs.map((j) => [j.id, j.round, j.note]), [[id, 1, "show the chart"]]);
  r = await call(luckyApi, env, LUCKY, "GET");
  assert.equal(r.jobs[0].held, false);

  assert.equal((await call(luckyApi, env, LUCKY, "PATCH", { id, action: "send" })).code, "bad_state");
  await desk(env, { action: "update", id, round: 1, state: "editing", stage: "Cutting pauses" });
  assert.equal((await call(luckyApi, env, LUCKY, "DELETE", { id })).code, "bad_state");
  const key = await deskUpload(env, id, "cut one");
  assert.equal((await desk(env, { action: "update", id, round: 1, state: "ready", outputs: [{ label: "x", key: "pdfs/secret.pdf" }] })).code, "bad_input");
  assert.equal((await desk(env, { action: "update", id, round: 1, state: "ready", summary: "ok", outputs: [{ label: "Instagram", key, size: 7 }] })).ok, true);

  assert.equal((await call(luckyApi, env, LUCKY, "PATCH", { id, action: "changes", note: " " })).code, "bad_input");
  r = await call(luckyApi, env, LUCKY, "PATCH", { id, action: "changes", note: "bigger text" });
  assert.equal(r.jobs[0].state, "waiting");
  assert.equal((await desk(env, { action: "update", id, round: 1, state: "ready", outputs: [{ key }] })).code, "moved_on");
  s = await desk(env, { action: "sync" });
  assert.deepEqual([s.jobs[0].round, s.jobs[0].note, s.jobs[0].history.length], [2, "bigger text", 2]);
  const key2 = await deskUpload(env, id, "cut two");
  await desk(env, { action: "update", id, round: 2, state: "ready", outputs: [{ label: "Instagram", key: key2 }, { label: "YouTube", key }] });

  assert.deepEqual((await call(workflowApi, env, { email: CREATOR, role: "subadmin" }, "GET")).items, []);
  r = await call(luckyApi, env, LUCKY, "PATCH", { id, action: "send" });
  assert.equal(r.jobs[0].state, "sent");
  const queue = (await call(workflowApi, env, OWNER, "GET")).items;
  assert.equal(queue.length, 1);
  assert.deepEqual([queue[0].status, queue[0].title, queue[0].videoUrl], ["post_review", "1 rule", `/api/media/${key2}`]);
  assert.equal((await call(luckyApi, env, LUCKY, "DELETE", { id })).code, "bad_state");

  // The Main Admin wants a change: Lucky asks again, and the new cut lands on the same queue row.
  await call(luckyApi, env, LUCKY, "PATCH", { id, action: "changes", note: "softer music" });
  const key3 = await deskUpload(env, id, "cut three");
  await desk(env, { action: "update", id, round: 3, state: "ready", outputs: [{ label: "Instagram", key: key3 }] });
  await call(luckyApi, env, LUCKY, "PATCH", { id, action: "send" });
  const again = (await call(workflowApi, env, OWNER, "GET")).items;
  assert.deepEqual([again.length, again[0].versions.length], [1, 2]);
});

test("a failed video can be retried, and delete removes its files", async () => {
  const env = await makeEnv();
  const id = (await addVideo(env)).jobs[0].id;
  await desk(env, { action: "update", id, round: 1, state: "failed", error: "The video has no sound" });
  let r = await call(luckyApi, env, LUCKY, "GET");
  assert.deepEqual([r.jobs[0].state, r.jobs[0].error], ["failed", "The video has no sound"]);
  r = await call(luckyApi, env, LUCKY, "PATCH", { id, action: "retry" });
  assert.deepEqual([r.jobs[0].state, r.jobs[0].error], ["waiting", ""]);
  r = await call(luckyApi, env, LUCKY, "DELETE", { id });
  assert.deepEqual(r.jobs, []);
  assert.equal(env.MEDIA.objects.has("creator-studio/auto-edit/abc/video.mp4"), false);
});

test("scripts saved under the older ids come back with the neutral ones", async () => {
  const env = await makeEnv();
  await updateStudioDoc(env, CREATOR, OWNER.email, (d) => ({ ...d, scripts: [{ id: "factory_yt_7", name: "a.docx", mediaKey: "creator-studio/x/a.docx", source: "control", uploadedBy: "old@bizgarh.in" }] }));
  const [row] = (await readStudioDoc(env, CREATOR)).doc.scripts;
  assert.deepEqual([row.id, row.format, row.uploadedBy], ["posted_yt_7", "long", "studio@bizgarh.in"]);
});

test("desk384: a ready video waits for the Main Admin; approved with a name, that creator gets it", async () => {
  const env = await makeEnv();
  const as = (email) => ({ email, role: "subadmin" });
  const get = (who) => call(workflowApi, env, who, "GET");
  const library = async (who) => (await get(who)).autoEdits;
  const review = async () => (await get(OWNER)).autoReview;
  const decide = (who, body) => call(luckyApi, env, who, "PATCH", body);
  const id = (await addVideo(env, { name: "2984.mp4", note: "secret note" })).jobs[0].id;
  assert.deepEqual(await review(), []); // not edited yet

  const a = await deskUpload(env, id, "with music");
  const b = await deskUpload(env, id, "without music");
  // The desk can't approve anything itself, and the same file twice is listed once.
  const ready = { action: "update", id, round: 1, state: "ready", outputs: [{ label: "With music", key: a, size: 10, approvedAt: "2026-01-01", name: "x" }, { label: "Without music", key: b, size: 13 }, { label: "With music", key: a, size: 10 }] };
  assert.equal((await desk(env, ready)).ok, true);
  assert.equal((await desk(env, ready)).code, "moved_on");
  const rows = await review();
  assert.deepEqual(rows.map((r) => [r.title, r.videoUrl, r.size, r.round, r.approvedAt, r.creatorName]), [
    ["2984 - With music", `/api/media/${a}`, 10, 1, "", "Creator A"],
    ["2984 - Without music", `/api/media/${b}`, 13, 1, "", "Creator A"]
  ]);
  for (const who of [OWNER, as(CREATOR), as(OTHER), LUCKY]) assert.deepEqual(await library(who), []);
  for (const who of [as(CREATOR), LUCKY]) assert.equal("autoReview" in (await get(who)), false);

  const video = rows[0].id;
  assert.equal((await decide(as(CREATOR), { id, video, action: "approve", name: "Mine" })).status, 403);
  assert.equal((await decide(LUCKY, { id, video, action: "approve", name: "Mine" })).status, 403);
  assert.equal((await decide(OWNER, { id, video, action: "approve", name: " " })).code, "bad_input");
  assert.equal((await decide(OWNER, { id, video: "nope", action: "approve", name: "A" })).code, "not_found");
  assert.equal((await decide(OWNER, { id, video, action: "approve", name: "Nifty gap trap" })).ok, true);
  const mine = await library(as(CREATOR));
  assert.deepEqual(mine.map((r) => [r.title, r.videoUrl, r.latest]), [["Nifty gap trap", `/api/media/${a}`, true]]);
  assert.deepEqual(await library(OWNER), mine);
  assert.deepEqual(await library(as(OTHER)), []);
  assert.equal(JSON.stringify(mine).includes("secret note"), false);
  assert.equal((await call(luckyApi, env, LUCKY, "DELETE", { id })).code, "bad_state"); // its file is in use

  // Round 2: waits again. The creator keeps round 1, which turns old only when round 2 is approved.
  await decide(LUCKY, { id, action: "changes", note: "bigger text" });
  const c = await deskUpload(env, id, "round two");
  await desk(env, { action: "update", id, round: 2, state: "ready", outputs: [{ label: "With music", key: c, size: 9 }] });
  assert.deepEqual((await review()).map((r) => [r.round, !!r.approvedAt]).sort(), [[1, true], [2, false]]);
  assert.deepEqual((await library(as(CREATOR))).map((r) => [r.round, r.latest]), [[1, true]]);
  const second = (await review()).find((r) => r.round === 2).id;
  await decide(OWNER, { id, video: second, action: "approve", name: "Nifty gap trap" });
  assert.deepEqual((await library(as(CREATOR))).map((r) => [r.round, r.latest]).sort(), [[1, false], [2, true]]);

  await decide(OWNER, { id, video, action: "remove" });
  await decide(OWNER, { id, video: second, action: "unapprove" });
  assert.deepEqual(await library(as(CREATOR)), []);
  assert.deepEqual((await review()).map((r) => [r.round, r.title, r.approvedAt]), [[2, "Nifty gap trap", ""]]);
});

test("desk385: the name and caption come from the script and go to the creator with the video", async () => {
  const env = await makeEnv();
  const get = (who) => call(workflowApi, env, who, "GET");
  const id = (await addVideo(env, { name: "2984.mp4" })).jobs[0].id;
  const key = await deskUpload(env, id, "cut");
  await desk(env, { action: "update", id, round: 1, state: "ready", outputs: [{ label: "With music", key, size: 3 }] });
  const script = { action: "describe", id, name: "Trading Day 1", captions: ["Buyer + Seller #trading", "Follow for Day 2", " "] };
  assert.equal((await desk(env, script, { signText: "{}" })).status, 401);
  assert.equal((await desk(env, { ...script, name: " " })).code, "bad_input");
  assert.equal((await desk(env, { ...script, id: "ae_nope" })).code, "not_found");
  assert.equal((await desk(env, script)).ok, true);
  assert.equal((await desk(env, script)).ok, true); // again: no change

  let [row] = (await get(OWNER)).autoReview;
  assert.deepEqual([row.title, row.caption, row.captions, row.file, row.approvedAt], ["Trading Day 1", "Buyer + Seller #trading", ["Buyer + Seller #trading", "Follow for Day 2"], "2984", ""]);
  assert.deepEqual((await get({ email: CREATOR, role: "subadmin" })).autoEdits, []); // still needs approval

  await call(luckyApi, env, OWNER, "PATCH", { id, video: row.id, action: "approve", name: "Trading Day 1", caption: "My own caption" });
  await desk(env, { ...script, name: "Other", captions: ["Other"] }); // the approved text stays
  [row] = (await get({ email: CREATOR, role: "subadmin" })).autoEdits;
  assert.deepEqual([row.title, row.caption, row.label], ["Trading Day 1", "My own caption", "With music"]);
});

test("desk386: a signed approval puts the whole round in the creator's library; changes start a new round", async () => {
  const env = await makeEnv();
  const library = async () => (await call(workflowApi, env, { email: CREATOR, role: "subadmin" }, "GET")).autoEdits.map((r) => [r.title, r.label, r.caption]).sort();
  const review = async () => (await desk(env, { action: "sync" })).review;
  const id = (await addVideo(env)).jobs[0].id;
  assert.equal((await desk(env, { action: "approve", id, round: 1, name: "A" })).code, "bad_state"); // not edited yet
  assert.equal((await desk(env, { action: "changes", id, round: 1, note: "x" })).code, "bad_state");
  assert.deepEqual(await review(), []);
  const a = await deskUpload(env, id, "one");
  await desk(env, { action: "update", id, round: 1, state: "ready", outputs: [{ label: "With music", key: a }] });
  assert.deepEqual(await review(), [{ id, round: 1, title: "1 rule", creatorName: "Creator A", name: "", caption: "" }]);

  assert.equal((await desk(env, { action: "approve", id, round: 1, name: "A" }, { signText: "{}" })).status, 401);
  assert.equal((await desk(env, { action: "changes", id, round: 1, note: " " })).code, "bad_input");
  assert.equal((await desk(env, { action: "changes", id, round: 1, note: "bigger text" })).ok, true);
  const job = (await call(luckyApi, env, LUCKY, "GET")).jobs[0];
  assert.deepEqual([job.state, job.rounds.length, job.rounds[1].note], ["waiting", 2, "bigger text"]);
  assert.equal((await desk(env, { action: "approve", id, round: 1, name: "A" })).code, "moved_on"); // an old message
  assert.equal((await desk(env, { action: "approve", id, round: 2, name: "A" })).code, "bad_state");

  const b = await deskUpload(env, id, "two");
  const c = await deskUpload(env, id, "three");
  await desk(env, { action: "update", id, round: 2, state: "ready", outputs: [{ label: "With music", key: b }, { label: "Without music", key: c }] });
  await desk(env, { action: "describe", id, name: "Day 1", captions: ["Buyer + seller #trading", "Other"] });
  assert.deepEqual((await review()).map((r) => [r.name, r.caption]), [["Day 1", "Buyer + seller #trading"]]);
  assert.equal((await desk(env, { action: "approve", id, round: 2, name: " " })).code, "bad_input");
  assert.equal((await desk(env, { action: "approve", id: "ae_nope", round: 2, name: "A" })).code, "not_found");
  assert.deepEqual(await library(), []);
  assert.equal((await desk(env, { action: "approve", id, round: 2, name: "Buyers and sellers" })).ok, true);
  assert.deepEqual(await library(), [["Buyers and sellers", "With music", "Buyer + seller #trading"], ["Buyers and sellers", "Without music", "Buyer + seller #trading"]]);
  assert.equal((await desk(env, { action: "approve", id, round: 2, name: "Other" })).code, "already");
  assert.equal((await desk(env, { action: "changes", id, round: 2, note: "late" })).code, "already");
  assert.deepEqual(await review(), []);
});

test("desk387: trial cuts stay with the Main Admin, also after approval and in Lucky's note", async () => {
  const env = await makeEnv();
  const creator = { email: CREATOR, role: "subadmin" };
  const labels = (rows) => rows.map((r) => r.label).sort();
  const id = (await addVideo(env)).jobs[0].id;
  const outputs = [];
  for (const label of ["With music", "Without music", "Trial B: best moment first", "Trial C: starts from line 2"]) {
    outputs.push({ label, key: await deskUpload(env, id, label), size: 5 });
  }
  await desk(env, { action: "update", id, round: 1, state: "ready", outputs });
  assert.equal((await desk(env, { action: "approve", id, round: 1, name: "Day 1" })).ok, true);
  const mine = await call(workflowApi, env, creator, "GET");
  assert.deepEqual(labels(mine.autoEdits), ["With music", "Without music"]);
  const all = await call(workflowApi, env, OWNER, "GET");
  assert.equal(all.autoEdits.length, 4);
  assert.equal(all.autoReview.length, 4);

  await call(luckyApi, env, LUCKY, "PATCH", { id, action: "send" });
  const [row] = (await call(workflowApi, env, OWNER, "GET")).items;
  assert.match(row.versions[0].note, /Without music/);
  for (const o of outputs.slice(2)) assert.equal(JSON.stringify(await call(workflowApi, env, creator, "GET")).includes(o.key), false);
  assert.equal(row.versions[0].note.includes("Trial"), false);
});

test("desk429: a finished video goes straight to that creator's Content Library, once", async () => {
  const env = await makeEnv();
  const id = "ae_done_1";
  assert.equal((await desk(env, { action: "upload-start", id, name: "x.mp4" })).code, "not_found");
  assert.equal((await desk(env, { action: "upload-start", id: "../x", name: "x.mp4", fresh: true })).code, "not_found");
  const key = await deskUpload(env, id, "finished cut", { fresh: true });
  const body = { action: "add", id, creatorEmail: CREATOR, title: "trade", name: "BTC trade", caption: "My trade", outputs: [{ label: "With music", key, size: 1 }] };
  assert.equal((await desk(env, body, { signText: "{}" })).status, 401);
  assert.equal((await desk(env, { ...body, creatorEmail: "nobody@bizgarh.in" })).code, "no_creator");
  assert.equal((await desk(env, { ...body, name: "" })).code, "bad_input");
  assert.equal((await desk(env, { ...body, id: "ae_done_2" })).code, "bad_input"); // another video's file
  assert.equal((await desk(env, { ...body, outputs: [{ label: "x", key: `creator-studio/final/auto/${id}/none/x.mp4` }] })).code, "bad_input");
  assert.equal((await desk(env, body)).ok, true);
  assert.equal((await desk(env, body)).code, "exists");

  const mine = (await call(workflowApi, env, { email: CREATOR, role: "subadmin" }, "GET")).autoEdits;
  assert.deepEqual(mine.map((v) => [v.title, v.caption, v.label, v.size]), [["BTC trade", "My trade", "With music", 12]]);
  assert.deepEqual((await call(workflowApi, env, { email: OTHER, role: "subadmin" }, "GET")).autoEdits, []);

  const s = await desk(env, { action: "sync" });
  assert.deepEqual([s.jobs, s.review], [[], []]); // nothing to edit, nothing to approve
  assert.equal((await desk(env, { action: "changes", id, round: 1, note: "again" })).ok, false);
  assert.equal((await call(luckyApi, env, LUCKY, "PATCH", { id, action: "changes", note: "again" })).code, "finished");
  assert.match((await call(luckyApi, env, LUCKY, "GET")).jobs[0].sourceUrl, /final\/auto\/ae_done_1/);
});
