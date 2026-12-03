/**
 * Accessibility pass (no visual change): field labels tied to their controls,
 * placeholder-only inputs named, keyboard-only skip link.
 */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const app = fs.readFileSync(path.join(REPO_ROOT, "js/app.js"), "utf8");

test("app.js links .field labels, names placeholder inputs and adds a skip link", () => {
  assert.match(app, /function bizgarhA11yPass\(root\)/);
  assert.match(app, /label\.htmlFor = ctl\.id;/);
  assert.match(app, /el\.setAttribute\("aria-label", el\.getAttribute\("placeholder"\)\)/);
  assert.match(app, /\.bg-skip-link\{position:absolute;left:-9999px/);
  assert.match(app, /\.bg-skip-link:focus\{left:12px\}/);
});

test("Control login fields have real labels", () => {
  const html = fs.readFileSync(path.join(REPO_ROOT, "control.html"), "utf8");
  assert.match(html, /<label for="ctlLoginEmail">Email<\/label><input id="ctlLoginEmail"/);
  assert.match(html, /<label for="ctlLoginPassword">Password<\/label><input id="ctlLoginPassword"/);
});

test("design-skill audit CSS: readable grey, tap areas, footer headings in order", () => {
  const css = fs.readFileSync(path.join(REPO_ROOT, "css/style.css"), "utf8");
  assert.match(css, /--muted: #5b697e;/);
  assert.match(css, /\.cd-crumb a \{ display: inline-block; padding: 13px 4px; margin: -13px -4px; \}/);
  assert.match(css, /html:not\(\[data-theme="dark"\]\) \.star \{ color: #a16207; \}/);
  assert.match(css, /\.footer h2,\n\.footer h4 \{/);
  assert.match(app, /<h2>Classroom<\/h2>/);
  const index = fs.readFileSync(path.join(REPO_ROOT, "index.html"), "utf8");
  assert.match(index, /\/css\/style\.css\?v=desk281/);
});

test("JS-rendered pages show the brand loader instead of their SEO fallback while app.js loads", () => {
  const boot = fs.readFileSync(path.join(REPO_ROOT, "js/boot.js"), "utf8");
  const css = fs.readFileSync(path.join(REPO_ROOT, "css/style.css"), "utf8");
  assert.match(boot, /classList\.add\("bg-js"\)/);
  assert.match(css, /html\.bg-js \[data-seo-fallback\] > :not\(\.bg-seo-loader\) \{ visibility: hidden; animation: bgSeoReveal 0s linear 12s forwards; \}/);
  for (const page of ["course.html", "instructor.html", "program.html", "dashboard.html", "webinar.html", "mentorship.html", "live.html"]) {
    const html = fs.readFileSync(path.join(REPO_ROOT, page), "utf8");
    assert.match(html, /data-seo-fallback/, page);
    assert.match(html, /class="bg-loader bg-loader--md bg-seo-loader"/, page);
    assert.match(html, /\/js\/boot\.js\?v=desk281/, page);
  }
});

test("no square Android tap highlight; presses darken the control in its own shape", () => {
  const fonts = fs.readFileSync(path.join(REPO_ROOT, "css/fonts.css"), "utf8");
  assert.match(fonts, /html \{ -webkit-tap-highlight-color: transparent; \}/);
  assert.match(fonts, /button:active:not\(:disabled\),\n\.btn:active,\n\[role="button"\]:active \{ filter: brightness\(\.93\); \}/);
  for (const page of ["index.html", "course.html", "creator.html", "rehan.html", "links.html"]) {
    const html = fs.readFileSync(path.join(REPO_ROOT, page), "utf8");
    assert.match(html, /\/css\/fonts\.css\?v=desk274/, page);
  }
});

test("course overview: video lessons get the video icon, PDFs the PDF icon, closed sections hide their lessons", () => {
  const css = fs.readFileSync(path.join(REPO_ROOT, "css/style.css"), "utf8");
  assert.match(app, /video: '<rect x="3" y="6\.5"/);
  assert.match(app, /pdf: '<path d="M7 3h7l5 5v13/);
  assert.match(app, /iconSvg\(mode \? \(rec \? "video" : "wifi"\) : \(live \? "wifi" : "video"\)\)/);
  assert.match(app, /<span class="cd-topic-ico">\$\{iconSvg\("pdf"\)\}<\/span>/);
  assert.match(css, /\.cd-sec:not\(\.open\) \.cd-topics-inner \{ padding-bottom: 0; visibility: hidden; \}/);
});

test("phone hero redesign stays inside the phone breakpoint and long rotating words shrink to fit", () => {
  const css = fs.readFileSync(path.join(REPO_ROOT, "css/style.css"), "utf8");
  const i = css.indexOf("/* desk276: phone hero redesign.");
  assert.ok(i > 0);
  assert.match(css.slice(i, i + 200), /@media \(max-width: 640px\) \{/);
  assert.match(css, /\.word-swap\.in \{ animation: hueShift 8s ease-in-out infinite, wsRise \.5s/);
  assert.match(app, /const fitTyped = \(\) => \{/);
  assert.match(app, /range\.selectNodeContents\(typedEl\);/);
});

test("homepage phone layout: scoped to the home page, All Courses copy stays white, empty live row gets a card", () => {
  const css = fs.readFileSync(path.join(REPO_ROOT, "css/style.css"), "utf8");
  const index = fs.readFileSync(path.join(REPO_ROOT, "index.html"), "utf8");
  assert.match(index, /<main class="bg-home">/);
  assert.match(css, /\.explore-tile:not\(\.t-courses\) em,\n\.explore-trust span,/);
  assert.match(css, /\.bg-home \.explore-tile:not\(\.t-courses\) \.ex-top \{ display: contents; \}/);
  assert.match(css, /\.footer-nav \{ grid-template-columns: 1fr 1fr; gap: 0 18px; padding-top: 0; \}/);
  assert.match(app, /class="home-live-empty" href="\/live"/);
});

test("every page on phones: no stuck loader without an id, friendly empty lists, course buy bar", () => {
  const css = fs.readFileSync(path.join(REPO_ROOT, "css/style.css"), "utf8");
  assert.match(app, /if \(!id\) \{ location\.replace\("\/courses"\); return; \}/);
  assert.match(app, /if \(!id && !preview\) \{ location\.replace\("\/live#webinars"\); return; \}/);
  assert.match(app, /if \(!id && !preview\) \{ location\.replace\("\/mentorship"\); return; \}/);
  assert.match(app, /if \(!slug\) \{ location\.replace\("\/instructors"\); return; \}/);
  assert.match(app, /function emptyCardHTML\(title, sub, href, cta\)/);
  assert.match(app, /function mountCourseBuyBar\(box, c\)/);
  assert.match(css, /\.cd-mbar \{ display: none; \}/);
  assert.match(css, /\.field \.radios label \{/);
});

test("phone login/sign-up sheet keeps its main button pinned and visible", () => {
  const css = fs.readFileSync(path.join(REPO_ROOT, "css/style.css"), "utf8");
  const i = css.indexOf("/* desk279: login / sign-up / OTP sheets on phones.");
  assert.ok(i > 0);
  const block = css.slice(i);
  assert.match(block, /\.auth-modal \.btn-primary\.btn-block \{\n    position: sticky;/);
  assert.match(block, /\.auth-modal \.auth-sbtn \{\n    flex-direction: row;/);
  assert.match(block, /\.auth-modal \.switch \{ position: relative; z-index: 3;/);
});

test("every page waits behind one loader and appears all at once", () => {
  const boot = fs.readFileSync(path.join(REPO_ROOT, "js/boot.js"), "utf8");
  const css = fs.readFileSync(path.join(REPO_ROOT, "css/style.css"), "utf8");
  assert.match(boot, /document\.documentElement\.classList\.add\("bg-loading"\);/);
  assert.match(boot, /if \(document\.documentElement\.classList\.contains\("bg-loading"\)\) return;/);
  assert.match(boot, /setTimeout\(reveal, MAX_WAIT\);/);
  assert.ok(boot.includes(String.raw`var curtain = !/^\/live-room/.test(location.pathname);`));
  assert.match(app, /\.finally\(\(\) => \{ try \{ window\.BizgarhLoader\?\.ready\?\.\(\); \} catch/);
  assert.match(css, /html\.bg-loading body > :not\(#bgWait\) \{ opacity: 0 !important; \}/);
});
