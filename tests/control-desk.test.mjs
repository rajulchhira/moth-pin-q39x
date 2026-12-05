/**
 * Control desk redesign (desk282): a presentation layer on top of the existing admin screens.
 * It must stay scoped to /control, load after the admin bundle, and keep its phone and
 * keyboard affordances.
 */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel) => fs.readFileSync(path.join(REPO_ROOT, rel), "utf8");
const html = read("control.html");
const css = read("css/control-desk.css");
const js = read("js/control-desk.js");

test("control.html loads the desk stylesheet after admin.css and the shell after admin-app.js", () => {
  const admin = html.indexOf("/css/admin.css?v=");
  const desk = html.indexOf("/css/control-desk.css?v=desk287");
  assert.ok(admin > 0 && desk > admin);
  assert.match(html, /\/css\/admin\.css\?v=desk287/);
  const app = html.indexOf('"/js/admin-app.js?v=');
  const shell = html.indexOf('"/js/control-desk.js?v=desk282"');
  assert.ok(app > 0 && shell > app);
  assert.match(html, /"\/js\/admin-app\.js\?v=desk287"/);
});

test("light Control sidebar uses theme tokens (pale translucent bg, dark ink) while dark keeps the ink rail", () => {
  assert.match(css, /--cd-side:\s*rgba\(255,\s*255,\s*255,\s*0\.9\)/);
  assert.match(css, /--cd-side-brand:\s*#0b1020/);
  assert.match(css, /--cd-side-nav:\s*#3d4a66/);
  assert.match(css, /--cd-side-scroll:\s*rgba\(15,\s*23,\s*42,\s*\.22\)/);
  assert.match(css, /html\.control-html\[data-control-theme="dark"\][\s\S]*?--cd-side:\s*rgba\(10,\s*15,\s*31,\s*0\.92\)/);
  assert.match(css, /html\.control-html\[data-control-theme="dark"\][\s\S]*?--cd-side-brand:\s*#ffffff/);
  assert.match(css, /background:\s*var\(--cd-side-wash\)/);
  assert.match(css, /scrollbar-color:\s*var\(--cd-side-scroll\)/);
  assert.match(css, /\.ad-brand \.logo-word \{ color: var\(--cd-side-brand\)/);
  // desk287: no backdrop-filter on the rail (blur over animated mesh flickered).
  assert.match(css, /html\.control-html \.ad-side \{[\s\S]*?backdrop-filter:\s*none/);
  assert.match(read("css/admin.css"), /data-control-theme="light"\] \.ad-side/);
  assert.match(read("js/admin-app.js"), /CONTROL_THEME_KEY = "controlTheme"/);
  assert.match(read("js/admin-app.js"), /localStorage\.setItem\(CONTROL_THEME_KEY, next\)/);
  assert.match(html, /localStorage\.getItem\("controlTheme"\)/);
});

test("desk286 restores desk238 animated mesh gradient (both themes) and respects reduced motion", () => {
  assert.doesNotMatch(css, /\.ad-mesh-photo,\s*\n\s*html\.control-html \.ad-mesh-waves \{ display: none !important; \}/);
  assert.match(css, /html\.control-html \.ad-mesh-photo,\s*\n\s*html\.control-html \.ad-mesh-waves \{\s*\n\s*display: block !important;/);
  assert.match(css, /animation:\s*adMeshDrift 14s ease-in-out infinite alternate/);
  assert.match(css, /animation:\s*adMeshDriftAlt 18s ease-in-out infinite alternate/);
  assert.match(css, /animation:\s*adMeshKenBurns 16s ease-in-out infinite alternate/);
  assert.match(css, /animation:\s*adMeshWaves 16s ease-in-out infinite alternate/);
  assert.match(css, /html\.control-html\[data-control-reduce-motion="1"\] \.ad-mesh-layer-a/);
  const admin = read("css/admin.css");
  assert.match(admin, /@keyframes adMeshDrift/);
  assert.match(admin, /@keyframes adMeshKenBurns/);
});

test("desk287 mesh animations are transform-only and glass blur is off over the mesh", () => {
  const admin = read("css/admin.css");
  const app = read("js/admin-app.js");
  // Keyframes must not animate background-position / opacity (those force paints).
  const ken = admin.match(/@keyframes adMeshKenBurns\s*\{([\s\S]*?)\n\}/);
  const drift = admin.match(/@keyframes adMeshDrift\s*\{([\s\S]*?)\n\}/);
  const waves = admin.match(/@keyframes adMeshWaves\s*\{([\s\S]*?)\n\}/);
  assert.ok(ken && drift && waves);
  for (const block of [ken[1], drift[1], waves[1]]) {
    assert.doesNotMatch(block, /background-position/);
    assert.doesNotMatch(block, /opacity\s*:/);
    assert.match(block, /transform\s*:/);
  }
  assert.match(admin, /\.ad-mesh-photo\s*\{[\s\S]*?will-change:\s*transform\b/);
  assert.match(admin, /\.ad-mesh-layer\s*\{[\s\S]*?will-change:\s*transform\b/);
  assert.match(admin, /\.ad-mesh\s*\{[\s\S]*?contain:\s*strict/);
  assert.match(css, /html\.control-html \.ad-head \{[\s\S]*?backdrop-filter:\s*none/);
  assert.match(app, /function setAdminViewHtml\(/);
  assert.match(app, /dataset\.cdPaintSig/);
  assert.match(app, /mesh\.dataset\.controlTheme === theme/);
  assert.match(app, /if \(!changed\) \{\s*ensureControlMesh\(\{ restart: false \}\);\s*return;/);
});

test("only /control uses the desk stylesheet and every rule is scoped to html.control-html", () => {
  for (const page of fs.readdirSync(REPO_ROOT).filter((f) => f.endsWith(".html") && f !== "control.html")) {
    assert.ok(!read(page).includes("control-desk."), page);
  }
  const body = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const selectors = [];
  for (const m of body.matchAll(/(^|[{}])\s*([^{}@]+?)\s*\{/g)) selectors.push(m[2].trim());
  // Split a selector list on its top-level commas only (":where(a, b)" stays whole).
  const topLevel = (s) => {
    const parts = [];
    let depth = 0, cur = "";
    for (const ch of s) {
      if (ch === "(") depth++;
      if (ch === ")") depth--;
      if (ch === "," && depth === 0) { parts.push(cur); cur = ""; } else cur += ch;
    }
    parts.push(cur);
    return parts;
  };
  const loose = selectors
    .flatMap(topLevel)
    .map((s) => s.trim())
    .filter((s) => s && !/^(from|to|\d+%)$/.test(s) && !s.startsWith("html.control-html"));
  assert.deepEqual(loose, []);
});

test("desk shell: nav icons, phone tab bar, Jump to palette, count-up that respects reduced motion", () => {
  assert.match(js, /function decorateNav\(\)/);
  assert.match(js, /function renderTabs\(\)/);
  assert.match(js, /function openPalette\(\)/);
  assert.match(js, /function revealActiveNav\(\)/);
  assert.match(js, /\(e\.ctrlKey \|\| e\.metaKey\) && !e\.altKey && String\(e\.key\)\.toLowerCase\(\) === "k"/);
  assert.match(js, /if \(b && fresh && !reduce\) countUp\(b\);/);
  assert.match(js, /td\.setAttribute\("data-label", heads\[i\]\)/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{/);
  assert.match(css, /html\.control-html \.ad-table td::before \{\n    content: attr\(data-label\);/);
  assert.match(css, /html\.control-html \.cd-tabs \{ display: none; \}/);
});

test("phone fixes: lesson names stay on one line block and the closed menu casts no shadow", () => {
  assert.match(css, /html\.control-html \.cb-item-copy \{ flex: 1 1 calc\(100% - 96px\); \}/);
  assert.match(css, /html\.control-html \.ad-side \{ box-shadow: none; \}/);
});

test("back from Google, the desk opens even when the login lands before the desk scripts", () => {
  const app = read("js/admin-app.js");
  assert.match(html, /if \(q\.get\("oauth_ticket"\)\) \{ window\.__bgOAuthPending = true; loadDesk\(true\); \}/);
  assert.match(html, /"\/js\/admin-app\.js\?v=desk287"/);
  assert.match(app, /try \{ if \(AdminCore\.adoptPublicUser\(\)\) s = AdminCore\.session\(\); \}/);
  assert.match(app, /Finishing Google sign-in…/);
  assert.match(app, /does not have Control access\./);
});

test("empty catalogs say there is nothing yet instead of blaming a search", () => {
  assert.match(read("js/admin-course.js"), /"No course matches that search\." : "No courses yet\./);
  assert.match(read("js/admin-mentor.js"), /"No mentorship matches that search\." : "No mentorships yet\./);
  assert.match(read("js/admin-webinar.js"), /"No webinar matches that search\." : "No webinars yet\./);
});
