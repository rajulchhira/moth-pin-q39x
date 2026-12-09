/**
 * Creator Studio durable scripts + recordings (desk318).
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
  CREATOR_STUDIO_MEDIA_PREFIX,
  normalizeStudioItem,
  resolveStudioDownloadType
} = await import("../functions/_shared/creator-studio.js");
const { prepareStaffRosterForWrite } = await import("../functions/_shared/staff-auth.js");
const { STAFF_KV_KEY, CATALOG_KV_KEY } = await import("../functions/_shared/catalog.js");
const { staffCookie } = await import("../functions/_shared/session.js");
const { isLuckyYadavStaff } = await import("../functions/_shared/lucky-yadav.js");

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

test("desk318 assets + Scripts dropzone + Control post-script hooks exist", () => {
  assert.match(read("creator.html"), /\/js\/lucky-studio\.js\?v=desk318/);
  assert.match(read("creator.html"), /\/js\/creator-crm\.js\?v=desk318/);
  assert.match(read("control.html"), /\/js\/admin-app\.js\?v=desk318/);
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
  assert.match(admin, /\/api\/creator\/studio/);
  assert.match(admin, /\.pdf|\.doc|\.docx/);
  assert.match(admin, /25 \* 1024 \* 1024|CONTROL_SCRIPT_MAX|max 25 MB/);
  assert.doesNotMatch(admin, /controlScriptFile[^>]*\.txt|\.rtf/);
  assert.doesNotMatch(read("editor.html"), /lucky-studio/);
});
