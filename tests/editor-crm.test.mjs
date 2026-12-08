/**
 * Editor CRM v1 (desk304): /editor desk, editor staff role, KV workflow API,
 * Control > Admins create-editor, no Control access for editors.
 */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import "./cloudflare-sockets-loader.mjs";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel) => fs.readFileSync(path.join(REPO_ROOT, rel), "utf8");

const { onRequest: staffLogin } = await import("../functions/api/auth/staff-login.js");
const { onRequest: staffApi } = await import("../functions/api/catalog/staff.js");
const { onRequest: workflowApi } = await import("../functions/api/editor/workflow.js");
const { CATALOG_KV_KEY, STAFF_KV_KEY } = await import("../functions/_shared/catalog.js");
const { EDITOR_WORKFLOW_KV_KEY } = await import("../functions/_shared/editor-workflow.js");
const { staffCookie } = await import("../functions/_shared/session.js");
const { prepareStaffRosterForWrite } = await import("../functions/_shared/staff-auth.js");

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
    [CATALOG_KV_KEY]: JSON.stringify({ version: 1, edits: {}, extras: [], hidden: [], videos: {} }),
    [STAFF_KV_KEY]: JSON.stringify({
      version: 1,
      staff: [
        { email: "creator1@bizgarh.in", name: "Creator One", role: "subadmin", password: "creator-pass-1", status: "active", creatorEnabled: true },
        { email: "editor1@bizgarh.in", name: "Editor One", role: "editor", password: "editor-pass-1", status: "active", creatorEnabled: false },
        { email: "sub@example.com", name: "Sub", role: "subadmin", password: "sub-pass-123", status: "active" }
      ]
    })
  });
  return { SALES: kv, SESSION_SECRET: process.env.SESSION_SECRET, OWNER_PASSWORD: "Very-Strong-Owner-1", ...extra };
}

function ctx(env, method, path, body, headers = {}) {
  const init = { method, headers: { "Content-Type": "application/json", Origin: "https://www.bizgarh.com", ...headers } };
  if (body != null) init.body = JSON.stringify(body);
  return { env, request: new Request("https://www.bizgarh.com" + path, init), params: {}, waitUntil() {} };
}

function cookieHeader(setCookie) {
  return String(setCookie || "").split(";")[0];
}

test("editor.html is light-only with exact sidebar labels and desk304 assets", () => {
  const html = read("editor.html");
  assert.match(html, /data-crm-theme="light"/);
  assert.match(html, /Editor CRM/);
  assert.doesNotMatch(html, /crm-theme-toggle|Theme toggle/);
  assert.match(html, /\/js\/editor-crm\.js\?v=desk304/);
  assert.match(html, /\/css\/editor-crm\.css\?v=desk304/);
  const js = read("js/editor-crm.js");
  assert.match(js, /label:\s*"Dashboard"/);
  assert.match(js, /label:\s*"Creators"/);
  assert.match(js, /label:\s*"Final Video Uploads"/);
  assert.match(js, /label:\s*"Approval & Review"/);
  assert.match(js, /EDITOR WORKSPACE/);
  assert.match(js, /Total Creators/);
  assert.match(js, /Pending Editing/);
  assert.match(js, /Under Review/);
  assert.doesNotMatch(js, /\b24\b.*Total Creators|Total Creators.*\b24\b/);
});

test("Control Admins keeps editor staff + /editor redirects; no New editor create form", () => {
  const app = read("js/admin-app.js");
  assert.doesNotMatch(app, /id="addEditorForm"/);
  assert.doesNotMatch(app, /New editor|Create editor/);
  assert.match(app, /Editors use the Editor CRM at \/editor/);
  assert.match(app, /Editors sign in at \/editor/);
  assert.match(app, /New sub-admin/);
  assert.match(app, /Role Editor · signs in at \/editor/);

  const core = read("js/admin-core.js");
  assert.match(core, /role === "editor"/);
  assert.match(core, /AdminCore\.isEditorStaff/);
  assert.match(core, /n\.role === "editor"/);
});

test("staffAccessRole never grants Control to editors", () => {
  const app = read("js/app.js");
  assert.match(app, /if \(row\.role === "editor"\) return "";/);
  assert.match(read("js/admin-core.js"), /if \(s\.role === "editor".*return false/s);
});

test("HIDDEN_COUNT_EMAILS list is untouched by Editor CRM", () => {
  const app = read("js/app.js");
  assert.match(app, /const HIDDEN_COUNT_EMAILS = \[/);
  assert.match(app, /anandbasu\.official@gmail\.com/);
  const core = read("js/admin-core.js");
  assert.match(core, /ADMIN_HIDDEN_COUNT_EMAILS/);
  assert.match(core, /anandbasu\.official@gmail\.com/);
});

test("editor login sets editor role cookie; subadmin password still works", async () => {
  const env = makeEnv();
  // Hash roster passwords the same way Control PUT would.
  const prepared = await prepareStaffRosterForWrite(env, {
    staff: [
      { email: "creator1@bizgarh.in", name: "Creator One", role: "subadmin", password: "creator-pass-1", status: "active", creatorEnabled: true },
      { email: "editor1@bizgarh.in", name: "Editor One", role: "editor", password: "editor-pass-1", status: "active", creatorEnabled: false },
      { email: "sub@example.com", name: "Sub", role: "subadmin", password: "sub-pass-123", status: "active" }
    ]
  });
  env.SALES.store.set(STAFF_KV_KEY, JSON.stringify({ version: 1, ...prepared }));

  const ok = await staffLogin(ctx(env, "POST", "/api/auth/staff-login", { email: "editor1@bizgarh.in", password: "editor-pass-1" }));
  assert.equal(ok.status, 200);
  const body = await ok.json();
  assert.equal(body.staff.role, "editor");
  assert.equal(body.staff.creatorEnabled, false);
  const cookies = ok.headers.getSetCookie ? ok.headers.getSetCookie() : [ok.headers.get("Set-Cookie")];
  assert.ok(cookies.some((c) => /^bg_staff=/.test(c) && /HttpOnly/.test(c)));

  const sub = await staffLogin(ctx(env, "POST", "/api/auth/staff-login", { email: "sub@example.com", password: "sub-pass-123" }));
  assert.equal(sub.status, 200);
});

test("editor workflow API: upload + stats from real data (zeros when empty)", async () => {
  const env = makeEnv();
  const prepared = await prepareStaffRosterForWrite(env, {
    staff: [
      { email: "creator1@bizgarh.in", name: "Creator One", role: "subadmin", password: "creator-pass-1", status: "active", creatorEnabled: true },
      { email: "editor1@bizgarh.in", name: "Editor One", role: "editor", password: "editor-pass-1", status: "active", creatorEnabled: false }
    ]
  });
  env.SALES.store.set(STAFF_KV_KEY, JSON.stringify({ version: 1, ...prepared }));

  const editorCookie = cookieHeader(staffCookie("editor1@bizgarh.in", "editor", false));
  const empty = await workflowApi(ctx(env, "GET", "/api/editor/workflow", null, { Cookie: editorCookie }));
  assert.equal(empty.status, 200);
  const emptyBody = await empty.json();
  assert.equal(emptyBody.ok, true);
  assert.equal(emptyBody.stats.totalCreators, 1);
  assert.equal(emptyBody.stats.pendingEditing, 0);
  assert.equal(emptyBody.stats.underReview, 0);
  assert.equal(emptyBody.stats.completed, 0);
  assert.equal(emptyBody.stats.display.underReview, "00");

  const created = await workflowApi(ctx(env, "POST", "/api/editor/workflow", {
    creatorEmail: "creator1@bizgarh.in",
    creatorName: "Creator One",
    title: "Cut 1",
    videoUrl: "https://example.com/video.mp4",
    note: "first pass",
    submitForReview: true
  }, { Cookie: editorCookie }));
  assert.equal(created.status, 200);
  const createdBody = await created.json();
  assert.equal(createdBody.ok, true);
  assert.equal(createdBody.item.status, "under_review");
  assert.ok(env.SALES.store.get(EDITOR_WORKFLOW_KV_KEY));

  const listed = await workflowApi(ctx(env, "GET", "/api/editor/workflow", null, { Cookie: editorCookie }));
  const listedBody = await listed.json();
  assert.equal(listedBody.stats.underReview, 1);
  assert.equal(listedBody.stats.display.underReview, "01");

  const ownerCookie = cookieHeader(staffCookie("admin@bizgarh.in", "owner", true));
  const approved = await workflowApi(ctx(env, "PATCH", "/api/editor/workflow", {
    id: createdBody.item.id,
    action: "approve"
  }, { Cookie: ownerCookie }));
  assert.equal(approved.status, 200);
  const approvedBody = await approved.json();
  assert.equal(approvedBody.item.status, "completed");
});

test("editor cannot PUT staff roster; owner still can", async () => {
  const env = makeEnv();
  const editorCookie = cookieHeader(staffCookie("editor1@bizgarh.in", "editor", false));
  const denied = await staffApi(ctx(env, "PUT", "/api/catalog/staff", {
    staff: [{ email: "evil@example.com", role: "owner", password: "x" }]
  }, { Cookie: editorCookie }));
  assert.ok(denied.status === 401 || denied.status === 403, "editor roster write refused, got " + denied.status);

  const ownerCookie = cookieHeader(staffCookie("admin@bizgarh.in", "owner", true));
  const ok = await staffApi(ctx(env, "PUT", "/api/catalog/staff", {
    staff: [
      { email: "editor1@bizgarh.in", name: "Editor One", role: "editor", password: "editor-pass-9", status: "active" },
      { email: "creator1@bizgarh.in", name: "Creator One", role: "subadmin", status: "active", creatorEnabled: true }
    ]
  }, { Cookie: ownerCookie }));
  assert.equal(ok.status, 200);
  const text = await ok.text();
  assert.doesNotMatch(text, /editor-pass-9|passwordHash/);
  assert.match(env.SALES.store.get(STAFF_KV_KEY), /"role":"editor"/);
});

test("desk310 cache-bust loads editor + shared auth assets", () => {
  const control = read("control.html");
  const creator = read("creator.html");
  const editor = read("editor.html");
  assert.match(control, /\/js\/admin-core\.js\?v=desk310/);
  assert.match(control, /\/js\/admin-app\.js\?v=desk310/);
  assert.match(control, /\/js\/app\.js\?v=desk310/);
  assert.match(creator, /\/js\/admin-core\.js\?v=desk310/);
  assert.match(creator, /\/js\/app\.js\?v=desk310/);
  assert.match(editor, /\/js\/editor-crm\.js\?v=desk304/);
});
