/**
 * Creator Studio durable scripts + recordings (desk319).
 * Auth: creator self-only; Lucky/owner read any; Lucky cannot write; Control posts scripts.
 */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "path";
import { fileURLToPath } from "node:url";
import "./cloudflare-sockets-loader.mjs";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel) => fs.readFileSync(path.join(REPO_ROOT, rel), "utf8");

const { onRequest: studioApi } = await import("../functions/api/creator/studio.js");
const {
  buildStudioMediaKey,
  canDeleteStudioItem,
  canPostRecording,
  canPostScript,
  canReadStudio,
  CREATOR_STUDIO_BLOB_KV_PREFIX,
  CREATOR_STUDIO_KV_BLOB_MAX,
  CREATOR_STUDIO_MEDIA_PREFIX,
  normalizeStudioItem,
  putStudioMedia,
  readStudioMediaObject,
  resolveStudioDownloadType,
  studioBlobKvKey
} = await import("../functions/_shared/creator-studio.js");
const { onRequest: mediaApi } = await import("../functions/api/media/[[key]].js");
const { prepareStaffRosterForWrite } = await import("../functions/_shared/staff-auth.js");
const { STAFF_KV_KEY, CATALOG_KV_KEY } = await import("../functions/_shared/catalog.js");
const { staffCookie } = await import("../functions/_shared/session.js");
const { isLuckyYadavStaff } = await import("../functions/_shared/lucky-yadav.js");

process.env.SESSION_SECRET = "test-session-secret-0123456789";

function makeKv(seed = {}) {
  const store = new Map(Object.entries(seed));
  const meta = new Map();
  return {
    store,
    meta,
    async get(k, opts) {
      if (!store.has(k)) return null;
      const v = store.get(k);
      if (opts && opts.type === "arrayBuffer") {
        if (v instanceof ArrayBuffer) return v;
        if (Buffer.isBuffer(v)) return v.buffer.slice(v.byteOffset, v.byteOffset + v.byteLength);
        return new TextEncoder().encode(String(v)).buffer;
      }
      return typeof v === "string" ? v : String(v);
    },
    async getWithMetadata(k, opts) {
      const value = await this.get(k, opts);
      return { value, metadata: meta.get(k) || null };
    },
    async put(k, v, opts) {
      if (v instanceof ArrayBuffer || ArrayBuffer.isView(v) || Buffer.isBuffer(v)) {
        store.set(k, Buffer.isBuffer(v) ? v : Buffer.from(v instanceof ArrayBuffer ? v : v.buffer));
      } else {
        store.set(k, String(v));
      }
      if (opts && opts.metadata) meta.set(k, opts.metadata);
    },
    async delete(k) { store.delete(k); meta.delete(k); },
    async list({ prefix = "" } = {}) {
      return { keys: [...store.keys()].filter((k) => k.startsWith(prefix)).map((name) => ({ name })), list_complete: true };
    }
  };
}

function makeMedia() {
  const objects = new Map();
  return {
    objects,
    async put(key, body, opts) {
      const buf = body && typeof body.arrayBuffer === "function" ? Buffer.from(await body.arrayBuffer()) : Buffer.from(String(body || ""));
      objects.set(key, { body: buf, httpMetadata: opts?.httpMetadata || {} });
    },
    async get(key) {
      const row = objects.get(key);
      if (!row) return null;
      return {
        body: row.body,
        size: row.body.length,
        httpMetadata: row.httpMetadata,
        httpEtag: "etag",
        writeHttpMetadata(headers) {
          if (row.httpMetadata?.contentType) headers.set("Content-Type", row.httpMetadata.contentType);
        }
      };
    },
    async head(key) {
      const row = objects.get(key);
      return row ? { size: row.body.length } : null;
    },
    async delete(key) { objects.delete(key); }
  };
}

function makeEnv(extra = {}) {
  const kv = makeKv({
    [CATALOG_KV_KEY]: JSON.stringify({ version: 1, edits: {}, extras: [], hidden: [], videos: {} }),
    [STAFF_KV_KEY]: JSON.stringify({ version: 1, staff: [] })
  });
  return {
    SALES: kv,
    MEDIA: makeMedia(),
    SESSION_SECRET: process.env.SESSION_SECRET,
    OWNER_PASSWORD: "Very-Strong-Owner-1",
    ...extra
  };
}

function ctx(env, method, path, body, headers = {}) {
  const init = { method, headers: { "Content-Type": "application/json", Origin: "https://www.bizgarh.com", ...headers } };
  if (body != null && method !== "GET" && method !== "HEAD") init.body = JSON.stringify(body);
  return { env, request: new Request("https://www.bizgarh.com" + path, init), params: {}, waitUntil() {} };
}

function cookieHeader(setCookie) {
  return String(setCookie || "").split(";")[0];
}

async function seedStaff(env) {
  const prepared = await prepareStaffRosterForWrite(env, {
    staff: [
      { email: "creator-a@bizgarh.in", name: "Creator A", role: "subadmin", password: "creator-a-pass-1", status: "active", creatorEnabled: true },
      { email: "creator-b@bizgarh.in", name: "Creator B", role: "subadmin", password: "creator-b-pass-1", status: "active", creatorEnabled: true },
      { email: "lucky@bizgarh.in", name: "Lucky Yadav", role: "subadmin", password: "Lucky7171", status: "active", creatorEnabled: true }
    ]
  });
  env.SALES.store.set(STAFF_KV_KEY, JSON.stringify({ version: 1, ...prepared }));
}

test("studio helpers: media keys and auth predicates", () => {
  const key = buildStudioMediaKey("script_abc", "Brief.pdf");
  assert.ok(key.startsWith(CREATOR_STUDIO_MEDIA_PREFIX));
  assert.ok(normalizeStudioItem({ name: "Brief.pdf", mediaKey: key, source: "control" }, "scripts").readOnly);

  const lucky = { email: "lucky@bizgarh.in", isLucky: true, isOwner: false, isCreator: true };
  const owner = { email: "owner@x", isOwner: true, isLucky: false, isCreator: true };
  const a = { email: "creator-a@bizgarh.in", isCreator: true, isOwner: false, isLucky: false };
  assert.equal(canReadStudio(lucky, "creator-a@bizgarh.in"), true);
  assert.equal(canReadStudio(a, "creator-b@bizgarh.in"), false);
  assert.equal(canReadStudio(a, "creator-a@bizgarh.in"), true);
  assert.equal(canPostScript(lucky, "creator-a@bizgarh.in"), false);
  assert.equal(canPostScript(owner, "creator-a@bizgarh.in"), true);
  assert.equal(canPostRecording(a, "creator-a@bizgarh.in"), true);
  assert.equal(canPostRecording(a, "creator-b@bizgarh.in"), false);
  assert.equal(canDeleteStudioItem(lucky, "creator-a@bizgarh.in", { source: "creator" }), false);
  assert.equal(canDeleteStudioItem(a, "creator-a@bizgarh.in", { source: "control", readOnly: true }), false);
  assert.equal(canDeleteStudioItem(owner, "creator-a@bizgarh.in", { source: "control", readOnly: true }), true);
  assert.ok(isLuckyYadavStaff({ email: "lucky@bizgarh.in", name: "Lucky Yadav" }));

  assert.equal(
    resolveStudioDownloadType({ name: "Brief.docx", mime: "application/octet-stream" }, "application/octet-stream"),
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
  );
  assert.equal(
    resolveStudioDownloadType({ name: "Brief.doc", mime: "application/msword" }, "application/octet-stream"),
    "application/msword"
  );
  assert.equal(
    resolveStudioDownloadType({ name: "Brief.pdf", mime: "application/pdf" }, "application/octet-stream"),
    "application/pdf"
  );
});

test("creator A cannot list or download creator B studio files; Lucky can list read-only", async () => {
  const env = makeEnv();
  await seedStaff(env);
  const aCookie = cookieHeader(staffCookie("creator-a@bizgarh.in", "subadmin", false));
  const bCookie = cookieHeader(staffCookie("creator-b@bizgarh.in", "subadmin", false));
  const luckyCookie = cookieHeader(staffCookie("lucky@bizgarh.in", "subadmin", false));
  const ownerCookie = cookieHeader(staffCookie("bizgarh@gmail.com", "owner", true));

  const mediaKey = buildStudioMediaKey("script_1", "A-script.pdf");
  await env.MEDIA.put(mediaKey, Buffer.from("%PDF-1.4 demo"), { httpMetadata: { contentType: "application/pdf" } });

  const posted = await studioApi(ctx(env, "POST", "/api/creator/studio", {
    kind: "scripts",
    creatorEmail: "creator-a@bizgarh.in",
    name: "A-script.pdf",
    size: 12,
    mime: "application/pdf",
    mediaKey,
    id: "script_1"
  }, { Cookie: ownerCookie }));
  assert.equal(posted.status, 200);
  const postedBody = await posted.json();
  assert.equal(postedBody.ok, true);
  assert.equal(postedBody.scripts.length, 1);
  assert.equal(postedBody.scripts[0].source, "control");
  assert.equal(postedBody.scripts[0].readOnly, true);

  const aList = await studioApi(ctx(env, "GET", "/api/creator/studio?creatorEmail=creator-a@bizgarh.in", null, { Cookie: aCookie }));
  assert.equal(aList.status, 200);
  assert.equal((await aList.json()).scripts.length, 1);

  const bDenied = await studioApi(ctx(env, "GET", "/api/creator/studio?creatorEmail=creator-a@bizgarh.in", null, { Cookie: bCookie }));
  assert.equal(bDenied.status, 403);

  const luckyList = await studioApi(ctx(env, "GET", "/api/creator/studio?creatorEmail=creator-a@bizgarh.in", null, { Cookie: luckyCookie }));
  assert.equal(luckyList.status, 200);
  const luckyBody = await luckyList.json();
  assert.equal(luckyBody.scripts.length, 1);
  assert.match(luckyBody.scripts[0].downloadPath, /action=download/);

  const luckyWrite = await studioApi(ctx(env, "POST", "/api/creator/studio", {
    kind: "recordings",
    creatorEmail: "creator-a@bizgarh.in",
    name: "x.mp4",
    size: 1,
    mime: "video/mp4",
    mediaKey: buildStudioMediaKey("rec_x", "x.mp4")
  }, { Cookie: luckyCookie }));
  assert.equal(luckyWrite.status, 403);

  const luckyDelete = await studioApi(ctx(env, "DELETE", "/api/creator/studio", {
    kind: "scripts",
    creatorEmail: "creator-a@bizgarh.in",
    id: "script_1"
  }, { Cookie: luckyCookie }));
  assert.equal(luckyDelete.status, 403);

  const aDeleteControl = await studioApi(ctx(env, "DELETE", "/api/creator/studio", {
    kind: "scripts",
    creatorEmail: "creator-a@bizgarh.in",
    id: "script_1"
  }, { Cookie: aCookie }));
  assert.equal(aDeleteControl.status, 403);

  const dl = await studioApi(ctx(env, "GET", "/api/creator/studio?action=download&kind=scripts&id=script_1&creatorEmail=creator-a@bizgarh.in", null, { Cookie: luckyCookie }));
  assert.equal(dl.status, 200);
  assert.match(String(dl.headers.get("Content-Type") || ""), /pdf/i);
  assert.match(String(dl.headers.get("Content-Disposition") || ""), /A-script\.pdf/);

  const dlDenied = await studioApi(ctx(env, "GET", "/api/creator/studio?action=download&kind=scripts&id=script_1&creatorEmail=creator-a@bizgarh.in", null, { Cookie: bCookie }));
  assert.equal(dlDenied.status, 403);

  // Owner can delete Control-posted script; Word download gets correct content-type + filename.
  const docKey = buildStudioMediaKey("script_doc", "Outline.docx");
  await env.MEDIA.put(docKey, Buffer.from("PK\x03\x04docx"), { httpMetadata: { contentType: "application/octet-stream" } });
  const postedDoc = await studioApi(ctx(env, "POST", "/api/creator/studio", {
    kind: "scripts",
    creatorEmail: "creator-a@bizgarh.in",
    name: "Outline.docx",
    size: 8,
    mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    mediaKey: docKey,
    id: "script_doc"
  }, { Cookie: ownerCookie }));
  assert.equal(postedDoc.status, 200);
  const dlDoc = await studioApi(ctx(env, "GET", "/api/creator/studio?action=download&kind=scripts&id=script_doc&creatorEmail=creator-a@bizgarh.in", null, { Cookie: aCookie }));
  assert.equal(dlDoc.status, 200);
  assert.match(String(dlDoc.headers.get("Content-Type") || ""), /wordprocessingml|msword|officedocument/i);
  assert.match(String(dlDoc.headers.get("Content-Disposition") || ""), /Outline\.docx/);

  const ownerDel = await studioApi(ctx(env, "DELETE", "/api/creator/studio", {
    kind: "scripts",
    creatorEmail: "creator-a@bizgarh.in",
    id: "script_1"
  }, { Cookie: ownerCookie }));
  assert.equal(ownerDel.status, 200);
  assert.equal((await ownerDel.json()).deleted, "script_1");
});

test("desk375: scripts are short or long; only the owner can move one", async () => {
  const env = makeEnv();
  await seedStaff(env);
  const A = "creator-a@bizgarh.in";
  const aCookie = cookieHeader(staffCookie(A, "subadmin", false));
  const luckyCookie = cookieHeader(staffCookie("lucky@bizgarh.in", "subadmin", false));
  const ownerCookie = cookieHeader(staffCookie("bizgarh@gmail.com", "owner", true));
  const post = async (id, format) => (await studioApi(ctx(env, "POST", "/api/creator/studio", {
    kind: "scripts", creatorEmail: A, name: `${id}.pdf`, size: 1, mime: "application/pdf",
    mediaKey: buildStudioMediaKey(id, "s.pdf"), id, format
  }, { Cookie: ownerCookie }))).json();
  const move = (cookie, body) => studioApi(ctx(env, "PATCH", "/api/creator/studio", { creatorEmail: A, ...body }, { Cookie: cookie }));
  const formats = async () => Object.fromEntries((await (await studioApi(
    ctx(env, "GET", `/api/creator/studio?creatorEmail=${A}`, null, { Cookie: aCookie })
  )).json()).scripts.map((r) => [r.id, r.format]));

  await post("script_s", "short");
  await post("script_l", "long");
  await post("script_old"); // no format, like every script saved before the split
  assert.deepEqual(await formats(), { script_old: "short", script_l: "long", script_s: "short" });

  assert.equal((await move(aCookie, { id: "script_old", format: "long" })).status, 403);
  assert.equal((await move(luckyCookie, { id: "script_old", format: "long" })).status, 403);
  assert.equal((await move(ownerCookie, { id: "script_old", format: "medium" })).status, 400);
  assert.equal((await move(ownerCookie, { id: "nope", format: "long" })).status, 404);
  assert.equal((await move(ownerCookie, { id: "script_old", format: "long" })).status, 200);
  assert.deepEqual(await formats(), { script_old: "long", script_l: "long", script_s: "short" });
});

test("creator can register own recording; appears for Lucky under that creator", async () => {
  const env = makeEnv();
  await seedStaff(env);
  const aCookie = cookieHeader(staffCookie("creator-a@bizgarh.in", "subadmin", false));
  const luckyCookie = cookieHeader(staffCookie("lucky@bizgarh.in", "subadmin", false));
  const mediaKey = buildStudioMediaKey("rec_1", "take.mp4");
  await env.MEDIA.put(mediaKey, Buffer.from("ftypmp42"), { httpMetadata: { contentType: "video/mp4" } });

  const created = await studioApi(ctx(env, "POST", "/api/creator/studio", {
    kind: "recordings",
    creatorEmail: "creator-a@bizgarh.in",
    name: "take.mp4",
    size: 8,
    mime: "video/mp4",
    mediaKey,
    id: "rec_1"
  }, { Cookie: aCookie }));
  assert.equal(created.status, 200);

  const lucky = await studioApi(ctx(env, "GET", "/api/creator/studio?creatorEmail=creator-a@bizgarh.in", null, { Cookie: luckyCookie }));
  const body = await lucky.json();
  assert.equal(body.ok, true);
  assert.equal(body.recordings.length, 1);
  assert.equal(body.recordings[0].name, "take.mp4");
});

test("scripts fall back to SALES KV when MEDIA R2 is unbound; recordings stay blocked", async () => {
  assert.ok(CREATOR_STUDIO_KV_BLOB_MAX < 25 * 1024 * 1024);
  const env = makeEnv();
  delete env.MEDIA;
  await seedStaff(env);
  const ownerCookie = cookieHeader(staffCookie("bizgarh@gmail.com", "owner", true));
  const mediaKey = buildStudioMediaKey("script_kv", "Brief.pdf");
  const blobKey = studioBlobKvKey(mediaKey);
  assert.ok(blobKey.startsWith(CREATOR_STUDIO_BLOB_KV_PREFIX));

  const saved = await putStudioMedia(env, mediaKey, Buffer.from("%PDF-1.4 kv-fallback"), "application/pdf");
  assert.equal(saved.backend, "kv");
  assert.ok(env.SALES.store.has(blobKey));

  const got = await readStudioMediaObject(env, mediaKey, "");
  assert.equal(got.ok, true);
  assert.equal(got.backend, "kv");
  assert.match(String(got.type || ""), /pdf/i);

  // /api/media PUT for creator-studio/* without MEDIA stores in KV
  const putRes = await mediaApi({
    env,
    request: new Request("https://www.bizgarh.com/api/media/" + mediaKey.split("/").map(encodeURIComponent).join("/"), {
      method: "PUT",
      headers: {
        "Content-Type": "application/pdf",
        Cookie: ownerCookie,
        Origin: "https://www.bizgarh.com"
      },
      body: Buffer.from("%PDF-1.4 via-media-api")
    }),
    params: { key: mediaKey.split("/") },
    waitUntil() {}
  });
  assert.equal(putRes.status, 200);
  const putBody = await putRes.json();
  assert.equal(putBody.ok, true);
  assert.equal(putBody.backend, "kv");

  // Register + download via studio API still works
  const posted = await studioApi(ctx(env, "POST", "/api/creator/studio", {
    kind: "scripts",
    creatorEmail: "creator-a@bizgarh.in",
    name: "Brief.pdf",
    size: 18,
    mime: "application/pdf",
    mediaKey,
    id: "script_kv"
  }, { Cookie: ownerCookie }));
  assert.equal(posted.status, 200);

  const aCookie = cookieHeader(staffCookie("creator-a@bizgarh.in", "subadmin", false));
  const dl = await studioApi(ctx(env, "GET", "/api/creator/studio?action=download&kind=scripts&id=script_kv&creatorEmail=creator-a@bizgarh.in", null, { Cookie: aCookie }));
  assert.equal(dl.status, 200);
  assert.match(String(dl.headers.get("Content-Type") || ""), /pdf/i);
  assert.match(String(dl.headers.get("Content-Disposition") || ""), /Brief\.pdf/);

  // Video/multipart still requires MEDIA
  const videoPut = await mediaApi({
    env,
    request: new Request("https://www.bizgarh.com/api/media/creator-studio/rec_x/take.mp4?action=part&uploadId=x&partNumber=1", {
      method: "PUT",
      headers: { "Content-Type": "video/mp4", Cookie: ownerCookie, Origin: "https://www.bizgarh.com" },
      body: Buffer.from("ftyp")
    }),
    params: { key: ["creator-studio", "rec_x", "take.mp4"] },
    waitUntil() {}
  });
  assert.equal(videoPut.status, 503);
  const videoBody = await videoPut.json();
  assert.equal(videoBody.code, "media_missing");
  assert.match(String(videoBody.error || ""), /MEDIA R2|Video\/recording/i);

  // Oversized KV put rejected
  let threw = false;
  try {
    await putStudioMedia(env, buildStudioMediaKey("huge", "big.pdf"), Buffer.alloc(CREATOR_STUDIO_KV_BLOB_MAX + 1), "application/pdf");
  } catch (err) {
    threw = true;
    assert.equal(err.code, "kv_too_large");
  }
  assert.equal(threw, true);
});

test("desk319 assets + Scripts dropzone + Control post-script hooks exist", () => {
  assert.match(read("creator.html"), /\/js\/lucky-studio\.js\?v=desk319/);
  assert.match(read("creator.html"), /\/js\/creator-crm\.js\?v=desk319/);
  assert.match(read("control.html"), /\/js\/admin-app\.js\?v=desk321/);
  const lucky = read("js/lucky-studio.js");
  assert.match(lucky, /\/api\/creator\/studio/);
  assert.match(lucky, /lucky-creator-detail|renderCreatorDetail|data-lucky-open-creator/);
  assert.match(lucky, /Recording Submissions|Scripts/);
  assert.doesNotMatch(lucky, /data-studio-del|Delete<\/button>/);
  const crm = read("js/creator-crm.js");
  assert.match(crm, /\/api\/creator\/studio/);
  assert.match(crm, /putMediaRemote|mediaRemoteReady/);
  assert.match(crm, /readOnly|source === "control"|Control/);
  assert.match(crm, /canOwnerPostScripts|SCRIPT_ACCEPT|SCRIPT_MAX_BYTES|SCRIPT_HINT/);
  assert.match(crm, /SCRIPT_KV_FALLBACK_MAX_BYTES|putStudioScriptRemote|RECORDINGS_MEDIA_MISSING_MSG/);
  assert.match(crm, /isScriptFile|scriptLogicalMime|\.pdf|\.docx/);
  assert.match(crm, /crm-dropzone|Drag &amp; drop files here|Browse files/);
  assert.match(crm, /Accepts PDF, DOC and DOCX files \(up to 25MB\)/);
  assert.match(crm, /data-studio-script-post|data-studio-script-cancel|crm-drop-pending/);
  // Upload chrome is gated behind canOwnerPostScripts() — not shown to real creators.
  assert.match(crm, /ownerPost[\s\S]{0,220}dropzoneHTML\("scripts"/);
  const admin = read("js/admin-app.js");
  assert.match(admin, /data-post-script|Post script|controlScriptFile/);
  assert.match(admin, /data-control-script-drop|crm-dropzone|Browse files/);
  assert.match(admin, /Accepts PDF, DOC and DOCX files \(up to 25MB\)/);
  assert.match(admin, /CONTROL_SCRIPT_KV_MAX|putMediaRemote/);
  assert.match(admin, /\/api\/creator\/studio/);
  assert.match(admin, /\.pdf|\.doc|\.docx/);
  assert.match(admin, /25 \* 1024 \* 1024|CONTROL_SCRIPT_MAX|max 25 MB/);
  assert.doesNotMatch(admin, /controlScriptFile[^>]*\.txt|\.rtf/);
  assert.match(read("wrangler.toml"), /\[\[r2_buckets\]\]\r?\nbinding = "MEDIA"\r?\nbucket_name = "bizgarh-media"/); // desk320
  assert.doesNotMatch(read("editor.html"), /lucky-studio/);
});
