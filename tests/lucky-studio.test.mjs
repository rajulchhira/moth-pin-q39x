/**
 * Lucky Yadav Creator Studio (desk319): custom /creator desk for Lucky only.
 * Compact frosted stats + polished icon sidebar; other CRMs stay on standard shells.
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
const { onRequest: workflowApi } = await import("../functions/api/editor/workflow.js");
const { CATALOG_KV_KEY, STAFF_KV_KEY } = await import("../functions/_shared/catalog.js");
const { EDITOR_WORKFLOW_KV_KEY } = await import("../functions/_shared/editor-workflow.js");
const { isLuckyYadavStaff, isLuckyYadavEmail } = await import("../functions/_shared/lucky-yadav.js");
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
    [STAFF_KV_KEY]: JSON.stringify({ version: 1, staff: [] })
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

test("Lucky identity matches lucky@, luck@ typo, and Lucky Yadav name (case-insensitive)", () => {
  assert.equal(isLuckyYadavEmail("lucky@bizgarh.in"), true);
  assert.equal(isLuckyYadavEmail("LUCKY@Bizgarh.in"), true);
  assert.equal(isLuckyYadavEmail("luck@bizgarh.in"), true);
  assert.equal(isLuckyYadavEmail("rehan@bizgarh.in"), false);
  assert.equal(isLuckyYadavStaff({ email: "luck@bizgarh.in", name: "Lucky yadav" }), true);
  assert.equal(isLuckyYadavStaff({ email: "other@bizgarh.in", name: "Lucky Yadav" }), true);
  assert.equal(isLuckyYadavStaff({ email: "neha@bizgarh.in", name: "Neha Kapoor" }), false);

  const core = read("js/admin-core.js");
  assert.match(core, /AdminCore\.isLuckyYadavEmail/);
  assert.match(core, /AdminCore\.isLuckyYadavStaff/);
  assert.match(core, /lucky@bizgarh\.in/);
  assert.match(core, /luck@bizgarh\.in/);
  assert.match(core, /lucky\\s\*yadav/i);
});

test("creator.html loads Lucky Studio + editor-crm assets; New sub-admin form untouched", () => {
  const html = read("creator.html");
  assert.match(html, /\/css\/editor-crm\.css\?v=desk319/);
  assert.match(html, /\/css\/lucky-studio\.css\?v=desk319/);
  assert.match(html, /\/js\/lucky-studio\.js\?v=desk319/);
  assert.match(html, /\/js\/creator-crm\.js\?v=desk319/);
  assert.match(html, /\/js\/admin-core\.js\?v=desk319/);

  const lucky = read("js/lucky-studio.js");
  assert.match(lucky, /Bizgarh Creator Studio/);
  assert.match(lucky, /EDITOR WORKSPACE · DASHBOARD/);
  assert.match(lucky, /label:\s*"Dashboard"/);
  assert.match(lucky, /label:\s*"Creators"/);
  assert.match(lucky, /label:\s*"Final Video Uploads"/);
  assert.match(lucky, /label:\s*"Approval & Review"/);
  assert.match(lucky, /label:\s*"Theme"/);
  assert.match(lucky, /lucky-nav-btn/);
  assert.match(lucky, /lucky-nav-ico/);
  assert.match(lucky, /Total Creators/);
  assert.match(lucky, /Pending Editing/);
  assert.match(lucky, /Under Review/);
  assert.match(lucky, /public-site/);
  assert.match(lucky, /setPublicSiteVisible\(false\)/);
  assert.doesNotMatch(lucky, /PROPOSED/);
  // Creators page: photo tiles, exclude Lucky, no table columns.
  assert.match(lucky, /lucky-creator-grid/);
  assert.match(lucky, /lucky-creator-tile/);
  assert.match(lucky, /creatorsForTiles/);
  assert.match(lucky, /isLuckyCreatorRow/);
  assert.match(lucky, /resolveCreatorPhoto/);
  assert.match(lucky, /creatorInitials/);
  assert.doesNotMatch(lucky, /Pipeline<\/th>/);
  assert.doesNotMatch(lucky, /content pipeline status/);
  assert.doesNotMatch(lucky, /Creator list and pipeline status/);

  const polish = read("css/lucky-studio.css");
  assert.match(polish, /body\.lucky-studio-body/);
  assert.match(polish, /backdrop-filter:\s*blur\(16px\)/);
  assert.match(polish, /\.lucky-studio-view \.ed-stat-card/);
  assert.match(polish, /clamp\(1\.2rem/);
  assert.match(polish, /\.lucky-nav-btn\.on/);
  assert.match(polish, /\.lucky-nav-theme/);
  assert.match(polish, /data-crm-theme="light".*lucky-studio-body\.crm-body/s);
  assert.match(polish, /#eef8ff/);
  // Dark theme: dark ink on pastel frost + brighter chrome muted text.
  assert.match(polish, /--lucky-card-ink:\s*#0b1220/);
  assert.match(polish, /--lucky-card-muted:\s*#1e293b/);
  // Light theme still uses dark card ink (readable on pastel frost).
  assert.match(polish, /data-crm-theme="light"[\s\S]*--lucky-card-ink:\s*#0f172a/);
  assert.match(polish, /--lucky-chrome-muted:\s*#cbd5e1/);
  assert.match(polish, /\.ed-stat-card b[\s\S]*color:\s*var\(--lucky-card-ink\)/);
  assert.match(polish, /\.ed-stat-card span[\s\S]*color:\s*var\(--lucky-card-muted\)/);
  assert.match(polish, /\.crm-top \.crm-sub[\s\S]*color:\s*var\(--lucky-chrome-muted\)/);
  assert.match(polish, /\.crm-who small[\s\S]*color:\s*var\(--lucky-chrome-muted\)/);
  assert.match(polish, /desk319/);
  assert.match(polish, /\.lucky-creator-grid/);
  assert.match(polish, /\.lucky-creator-tile/);
  assert.match(polish, /\.lucky-creator-photo/);
  assert.match(polish, /\.lucky-creator-initials/);
  // Editor CRM keeps solid opaque pastel cards (Lucky frosted is scoped).
  const editorCss = read("css/editor-crm.css");
  assert.match(editorCss, /\.ed-stat-card\.blue \{ background: var\(--ed-blue\); \}/);
  assert.doesNotMatch(editorCss, /body\.lucky-studio-body \.lucky-studio-view \.ed-stat-card/);
  assert.doesNotMatch(read("editor.html"), /lucky-studio\.css/);

  const creator = read("js/creator-crm.js");
  assert.match(creator, /usesLuckyStudio/);
  assert.match(creator, /LuckyStudio\.activate/);
  assert.match(creator, /isOwnerDesk\(\)/);

  // Other desks keep their own shells / assets.
  assert.match(read("editor.html"), /Editor CRM/);
  assert.match(read("editor.html"), /\/js\/editor-crm\.js/);
  assert.doesNotMatch(read("editor.html"), /lucky-studio/);
  // desk373: Control loads the studio too, so CRM → Lucky shows the same desk.
  assert.match(read("control.html"), /\/js\/lucky-studio\.js/);

  const app = read("js/admin-app.js");
  assert.match(app, /New sub-admin/);
  assert.match(app, /id="addStaffForm"|addStaffForm|Create sub-admin/);
});

test("other staff still get standard Creator / Editor CRM layouts (Lucky gate is exclusive)", () => {
  const creator = read("js/creator-crm.js");
  // Standard accordion nav still present for non-Lucky creators.
  assert.match(creator, /label: "Overview"/);
  assert.match(creator, /label: "Creator Studio"/);
  assert.match(creator, /label: "Finance"/);
  assert.match(creator, /Content Production/);
  // Lucky hand-off only when identity matches — in Control too (desk373).
  assert.match(creator, /LuckyStudio\.isLucky\(ownerMode\.staff\)/);
  assert.match(creator, /AdminCore\.isLuckyYadavStaff/);

  const editor = read("js/editor-crm.js");
  assert.match(editor, /label:\s*"Dashboard"/);
  assert.match(editor, /EDITOR WORKSPACE/);
  assert.doesNotMatch(editor, /LuckyStudio|isLuckyYadav/);
  assert.doesNotMatch(editor, /Bizgarh Creator Studio/);
  // Editor Creators view stays a table — tiles are Lucky-only.
  assert.match(editor, /<table class="ed-table">/);
  assert.match(editor, /<th>Pipeline<\/th>/);
  assert.doesNotMatch(editor, /lucky-creator-grid/);
});

test("Lucky Creators tiles exclude Lucky emails and never show email/pipeline columns", () => {
  const lucky = read("js/lucky-studio.js");
  assert.match(lucky, /filter\(\(c\) => !isLuckyCreatorRow\(c\)\)/);
  assert.match(lucky, /lucky@bizgarh\.in|isLuckyYadavStaff/);
  // Tile markup: photo/initials + name only.
  assert.match(lucky, /lucky-creator-name/);
  assert.match(lucky, /lucky-creator-avatar/);
  assert.doesNotMatch(lucky, /pipelineLabel\(c\)/);
  assert.doesNotMatch(lucky, /c\.status \|\| "active"/);
});

test("Lucky can upload + review via workflow API; other creators stay scoped / cannot upload", async () => {
  const env = makeEnv();
  const prepared = await prepareStaffRosterForWrite(env, {
    staff: [
      { email: "creator1@bizgarh.in", name: "Creator One", role: "subadmin", password: "creator-pass-1", status: "active", creatorEnabled: true },
      { email: "luck@bizgarh.in", name: "Lucky yadav", role: "subadmin", password: "Lucky7171", status: "active", creatorEnabled: true },
      { email: "editor1@bizgarh.in", name: "Editor One", role: "editor", password: "editor-pass-1", status: "active", creatorEnabled: false }
    ]
  });
  env.SALES.store.set(STAFF_KV_KEY, JSON.stringify({ version: 1, ...prepared }));

  const luckyCookie = cookieHeader(staffCookie("luck@bizgarh.in", "subadmin", false));
  const otherCookie = cookieHeader(staffCookie("creator1@bizgarh.in", "subadmin", false));

  const denied = await workflowApi(ctx(env, "POST", "/api/editor/workflow", {
    creatorEmail: "creator1@bizgarh.in",
    creatorName: "Creator One",
    title: "Other cut",
    videoUrl: "https://example.com/other.mp4",
    submitForReview: true
  }, { Cookie: otherCookie }));
  assert.equal(denied.status, 403);

  const created = await workflowApi(ctx(env, "POST", "/api/editor/workflow", {
    creatorEmail: "creator1@bizgarh.in",
    creatorName: "Creator One",
    title: "Lucky cut",
    videoUrl: "https://example.com/lucky.mp4",
    submitForReview: true
  }, { Cookie: luckyCookie }));
  assert.equal(created.status, 200);
  const createdBody = await created.json();
  assert.equal(createdBody.ok, true);
  assert.equal(createdBody.item.status, "under_review");

  const listed = await workflowApi(ctx(env, "GET", "/api/editor/workflow", null, { Cookie: luckyCookie }));
  const listedBody = await listed.json();
  assert.equal(listedBody.ok, true);
  assert.ok(listedBody.actor.isLucky);
  assert.equal(listedBody.items.length, 1);
  assert.equal(listedBody.stats.underReview, 1);

  const otherGet = await workflowApi(ctx(env, "GET", "/api/editor/workflow", null, { Cookie: otherCookie }));
  const otherBody = await otherGet.json();
  assert.equal(otherBody.ok, true);
  // Other creator still only sees their own items — not Lucky's full-pool privileges.
  assert.equal(otherBody.actor.isLucky || false, false);
  assert.equal(otherBody.items.length, 1);

  const approved = await workflowApi(ctx(env, "PATCH", "/api/editor/workflow", {
    id: createdBody.item.id,
    action: "approve"
  }, { Cookie: luckyCookie }));
  assert.equal(approved.status, 200);
  assert.equal((await approved.json()).item.status, "completed");
  assert.ok(env.SALES.store.get(EDITOR_WORKFLOW_KV_KEY));
});

test("staff login still works for Lucky typo email and a normal creator", async () => {
  const env = makeEnv();
  const prepared = await prepareStaffRosterForWrite(env, {
    staff: [
      { email: "luck@bizgarh.in", name: "Lucky yadav", role: "subadmin", password: "Lucky7171", status: "active", creatorEnabled: true },
      { email: "neha@bizgarh.in", name: "Neha Kapoor", role: "subadmin", password: "neha-pass-99", status: "active", creatorEnabled: true }
    ]
  });
  env.SALES.store.set(STAFF_KV_KEY, JSON.stringify({ version: 1, ...prepared }));

  const lucky = await staffLogin(ctx(env, "POST", "/api/auth/staff-login", { email: "luck@bizgarh.in", password: "Lucky7171" }));
  assert.equal(lucky.status, 200);
  const luckyBody = await lucky.json();
  assert.equal(luckyBody.staff.creatorEnabled, true);
  assert.equal(String(luckyBody.staff.role).toLowerCase(), "subadmin");

  const neha = await staffLogin(ctx(env, "POST", "/api/auth/staff-login", { email: "neha@bizgarh.in", password: "neha-pass-99" }));
  assert.equal(neha.status, 200);
});

test("desk319 cache-bust loads Lucky Studio assets on Creator", () => {
  const creator = read("creator.html");
  const control = read("control.html");
  assert.match(creator, /\/js\/app\.js\?v=desk319/);
  assert.match(creator, /\/js\/admin-core\.js\?v=desk319/);
  assert.match(creator, /\/js\/lucky-studio\.js\?v=desk319/);
  assert.match(creator, /\/css\/lucky-studio\.css\?v=desk319/);
  assert.match(control, /\/js\/admin-core\.js\?v=desk319/);
  assert.match(control, /\/js\/admin-app\.js\?v=desk321/);
  assert.match(control, /\/js\/lucky-studio\.js/);
});

test("Creator CRM + Lucky Studio guard against shell flicker", () => {
  const crm = read("js/creator-crm.js");
  const lucky = read("js/lucky-studio.js");
  // goView + hashchange must not double-paint (crmFadeUp flicker).
  assert.match(crm, /__crmHashRenderLock/);
  assert.match(crm, /withHashRenderLock/);
  assert.match(crm, /if \(__crmHashRenderLock\) return/);
  assert.match(crm, /Release after the hashchange macrotask/);
  assert.match(lucky, /hashRenderLock/);
  assert.match(lucky, /withHashRenderLock/);
  assert.match(lucky, /if \(hashRenderLock\) return/);
  assert.match(lucky, /Release after the hashchange macrotask/);
  // Commerce live-sync must not wipe Lucky Studio DOM every poll.
  assert.match(crm, /Lucky Studio owns its DOM/);
  assert.match(crm, /usesLuckyStudio\(s\) && window\.LuckyStudio && LuckyStudio\.isActive/);
  // Tab focus/pageshow must not hard-restart mesh animations.
  assert.match(crm, /Do NOT hard-restart mesh animations/);
  assert.match(crm, /addEventListener\("pageshow"[\s\S]*ensureCrmMesh\(\{\s*restart:\s*false\s*\}\)/);
  assert.doesNotMatch(crm, /visibilitychange[\s\S]*ensureCrmMesh\(\{\s*restart:\s*true\s*\}\)/);
  // Identical Lucky paints are skipped unless forced.
  assert.match(lucky, /function paintKey\(/);
  assert.match(lucky, /lastPaintKey/);
  assert.match(lucky, /Skip identical paints/);
});
