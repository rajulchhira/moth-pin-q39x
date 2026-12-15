/** Signed script intake: the script CRM drops scripts into a creator's Scripts page. */
import test from "node:test";
import assert from "node:assert/strict";
import "./cloudflare-sockets-loader.mjs";

process.env.SESSION_SECRET = "test-session-secret-0123456789";
const { onRequest: intake } = await import("../functions/api/creator/script-intake.js");
const { onRequest: studioApi } = await import("../functions/api/creator/studio.js");
const { readStudioDoc, updateStudioDoc } = await import("../functions/_shared/creator-studio.js");
const { STAFF_KV_KEY } = await import("../functions/_shared/catalog.js");
const { prepareStaffRosterForWrite } = await import("../functions/_shared/staff-auth.js");
const { staffCookie } = await import("../functions/_shared/session.js");

const b64 = (bytes) => Buffer.from(bytes).toString("base64");
const pair = await crypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"]);
const PUB = b64(await crypto.subtle.exportKey("raw", pair.publicKey));
const DOCX = (fill = 1) => b64(Buffer.concat([Buffer.from([0x50, 0x4b, 3, 4]), Buffer.alloc(400, fill)]));
const A = "creator-a@bizgarh.in";

function bucket() {
  const objects = new Map();
  let n = 0;
  return {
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
    async delete(key) { objects.delete(key); }
  };
}

async function makeEnv() {
  const store = new Map();
  const env = {
    SCRIPT_INTAKE_PUBLIC_KEY: PUB,
    SESSION_SECRET: process.env.SESSION_SECRET,
    MEDIA: bucket(),
    SALES: {
      store,
      async get(k) { return store.get(k) ?? null; },
      async put(k, v) { store.set(k, String(v)); },
      async delete(k) { store.delete(k); }
    }
  };
  const staff = await prepareStaffRosterForWrite(env, {
    staff: [
      { email: A, name: "Creator A", role: "subadmin", password: "creator-a-pass-1", status: "active", creatorEnabled: true },
      { email: "gone@bizgarh.in", name: "Gone", role: "subadmin", password: "creator-b-pass-1", status: "suspended", creatorEnabled: true },
      { email: "ed@bizgarh.in", name: "Editor", role: "editor", password: "editor-pass-12", status: "active" },
      { email: "lucky@bizgarh.in", name: "Lucky Yadav", role: "subadmin", password: "lucky-pass-123", status: "active", creatorEnabled: true }
    ]
  });
  store.set(STAFF_KV_KEY, JSON.stringify({ version: 1, ...staff }));
  return env;
}

async function send(env, body, { ts = Date.now(), signBody, method = "POST", headers } = {}) {
  const raw = JSON.stringify(body);
  const sig = await crypto.subtle.sign({ name: "Ed25519" }, pair.privateKey, new TextEncoder().encode(`${ts}.${signBody ?? raw}`));
  const init = { method, headers: headers || { "X-Script-Timestamp": String(ts), "X-Script-Signature": b64(sig) } };
  if (method === "POST") init.body = raw;
  const res = await intake({ env, request: new Request("https://www.bizgarh.com/api/creator/script-intake", init) });
  return { status: res.status, body: await res.json() };
}

const push = (over = {}) => ({ action: "push", creatorEmail: A, id: "factory_reel_235", name: "Ice cube theory", docx: DOCX(), ...over });

test("unsigned, tampered, stale or wrongly signed requests are refused and store nothing", async () => {
  const env = await makeEnv();
  assert.equal((await send(env, push(), { headers: {} })).status, 401);
  assert.equal((await send(env, push(), { signBody: JSON.stringify(push({ creatorEmail: "x@y.in" })) })).status, 401);
  assert.equal((await send(env, push(), { ts: Date.now() - 6 * 60 * 1000 })).status, 401);
  env.SCRIPT_INTAKE_PUBLIC_KEY = ""; // falls back to the real key, which this test key must not match
  assert.equal((await send(env, push())).status, 401);
  assert.equal((await send(env, push(), { method: "GET" })).status, 405);
  assert.equal(env.MEDIA.objects.size, 0);
});

test("creators list has active creators only, names and emails only", async () => {
  const r = await send(await makeEnv(), { action: "creators" });
  assert.deepEqual(r.body.creators, [{ name: "Creator A", email: A }]);
});

test("a pushed script shows on the creator's Scripts page and downloads as Word", async () => {
  const env = await makeEnv();
  assert.deepEqual((await send(env, push())).body, { ok: true, id: "factory_reel_235", replaced: false });
  const cookie = staffCookie(A, "subadmin", false).split(";")[0];
  const get = (q) => studioApi({ env, params: {}, waitUntil() {}, request: new Request(`https://www.bizgarh.com/api/creator/studio?${q}`, { headers: { Cookie: cookie } }) });
  const list = await (await get(`creatorEmail=${A}`)).json();
  assert.equal(list.scripts.length, 1);
  assert.equal(list.scripts[0].name, "Ice cube theory.docx");
  assert.equal(list.scripts[0].readOnly, true);
  const file = await get(`action=download&kind=scripts&id=factory_reel_235&creatorEmail=${A}`);
  assert.equal(file.status, 200);
  assert.match(file.headers.get("Content-Type"), /wordprocessingml/);
  assert.equal(b64(await file.arrayBuffer()), DOCX());
});

test("sending again replaces the script; taking it back leaves Control's scripts alone", async () => {
  const env = await makeEnv();
  await updateStudioDoc(env, A, "admin@bizgarh.in", (d) => ({ ...d, scripts: [{ id: "script_own", name: "Own.pdf", mediaKey: "creator-studio/own/o.pdf", source: "control" }] }));
  await send(env, push());
  const again = await send(env, push({ name: "Ice cube theory v2", docx: DOCX(2) }));
  assert.equal(again.body.replaced, true);
  let doc = (await readStudioDoc(env, A)).doc;
  assert.deepEqual(doc.scripts.map((s) => s.name), ["Ice cube theory v2.docx", "Own.pdf"]);
  assert.equal([...env.MEDIA.objects.keys()].filter((k) => k.startsWith("creator-studio/factory_")).length, 1);

  assert.equal((await send(env, { action: "remove", creatorEmail: A, id: "script_own" })).status, 400);
  assert.equal((await send(env, { action: "remove", creatorEmail: A, id: "factory_reel_235" })).body.removed, true);
  assert.equal((await send(env, { action: "remove", creatorEmail: A, id: "factory_reel_235" })).body.removed, false);
  doc = (await readStudioDoc(env, A)).doc;
  assert.deepEqual(doc.scripts.map((s) => s.id), ["script_own"]);
  assert.equal([...env.MEDIA.objects.keys()].filter((k) => k.startsWith("creator-studio/factory_")).length, 0);
});

test("bad ids, files and unknown creators are refused", async () => {
  const env = await makeEnv();
  assert.equal((await send(env, push({ id: "script_own" }))).body.code, "bad_id");
  assert.equal((await send(env, push({ docx: b64(Buffer.alloc(500, 7)) }))).body.code, "bad_file");
  assert.equal((await send(env, push({ name: " " }))).body.code, "bad_input");
  assert.equal((await send(env, push({ creatorEmail: "nobody@bizgarh.in" }))).body.code, "creator_not_found");
  assert.equal((await send(env, push({ creatorEmail: "ed@bizgarh.in" }))).body.code, "creator_not_found");
  assert.equal((await send(env, { action: "wipe", creatorEmail: A, id: "factory_reel_1" })).body.code, "bad_action");
  assert.equal(env.MEDIA.objects.size, 0);
});

test("desk375: reel scripts land in Short, YouTube scripts in Long, and a moved one stays put", async () => {
  const env = await makeEnv();
  await send(env, push());
  await send(env, push({ id: "factory_yt_7", name: "Long one" }));
  const formats = async () => Object.fromEntries((await readStudioDoc(env, A)).doc.scripts.map((r) => [r.id, r.format]));
  assert.deepEqual(await formats(), { factory_yt_7: "long", factory_reel_235: "short" });
  await updateStudioDoc(env, A, "admin@bizgarh.in", (d) => ({ ...d, scripts: d.scripts.map((r) => (r.id === "factory_yt_7" ? { ...r, format: "short" } : r)) }));
  await send(env, push({ id: "factory_yt_7", name: "Long one v2" }));
  assert.equal((await formats()).factory_yt_7, "short");
});
