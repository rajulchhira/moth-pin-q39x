import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

const ROOT = path.resolve(import.meta.dirname, "..");

function createStubElement(id = "", tagName = "DIV") {
  const classes = new Set();
  const attrs = new Map();
  const el = {
    id,
    tagName,
    style: {},
    dataset: {},
    value: "",
    checked: false,
    disabled: false,
    innerHTML: "",
    textContent: "",
    firstChild: null,
    children: [],
    className: "",
    classList: {
      add(...names) { names.forEach((n) => classes.add(n)); },
      remove(...names) { names.forEach((n) => classes.delete(n)); },
      toggle(name, force) {
        if (force === undefined) {
          if (classes.has(name)) { classes.delete(name); return false; }
          classes.add(name);
          return true;
        }
        if (force) classes.add(name);
        else classes.delete(name);
        return !!force;
      },
      contains(name) { return classes.has(name); },
    },
    setAttribute(k, v) { attrs.set(k, String(v)); },
    getAttribute(k) { return attrs.has(k) ? attrs.get(k) : null; },
    removeAttribute(k) { attrs.delete(k); },
    addEventListener() {},
    removeEventListener() {},
    querySelector() { return null; },
    querySelectorAll() { return []; },
    closest() { return null; },
    contains() { return false; },
    appendChild(child) { this.children.push(child); return child; },
    insertBefore(child) { this.children.unshift(child); this.firstChild = child; return child; },
    insertAdjacentHTML() {},
    focus() {},
    blur() {},
    scrollIntoView() {},
  };
  return el;
}

function createBrowserContext({ pathname = "/control", hash = "#dashboard", storage = {} } = {}) {
  const ls = new Map(Object.entries(storage));
  const ss = new Map();
  const elements = new Map();
  for (const id of [
    "adMesh", "staffLogin", "staffLoginForm", "staffGoogleBtn", "staffContinue",
    "staffErr", "staffPassBtn", "adminApp", "adNavScrim", "adminSide", "adMenu",
    "adminTitle", "adminSub", "adminPill", "adminView", "editCourseOverlay",
    "videosOverlay", "toast"
  ]) {
    elements.set(id, createStubElement(id));
  }
  const errors = [];
  const docEl = createStubElement("html", "HTML");
  const bodyEl = createStubElement("body", "BODY");
  const headEl = createStubElement("head", "HEAD");
  const ctx = vm.createContext({
    window: null,
    self: null,
    globalThis: null,
    addEventListener() {},
    removeEventListener() {},
    dispatchEvent() {},
    document: {
      readyState: "complete",
      activeElement: null,
      addEventListener() {},
      removeEventListener() {},
      getElementById(id) { return elements.get(id) || null; },
      querySelector(sel) {
        if (sel && sel.startsWith("#")) return elements.get(sel.slice(1)) || null;
        return null;
      },
      querySelectorAll() { return []; },
      documentElement: docEl,
      body: bodyEl,
      head: headEl,
      createElement(tag) { return createStubElement("", String(tag || "DIV").toUpperCase()); },
    },
    localStorage: {
      getItem(k) { return ls.has(k) ? ls.get(k) : null; },
      setItem(k, v) { ls.set(k, String(v)); },
      removeItem(k) { ls.delete(k); },
    },
    sessionStorage: {
      getItem(k) { return ss.has(k) ? ss.get(k) : null; },
      setItem(k, v) { ss.set(k, String(v)); },
      removeItem(k) { ss.delete(k); },
    },
    location: {
      pathname,
      search: "",
      hash,
      href: `https://www.bizgarh.com${pathname}${hash}`,
      origin: "https://www.bizgarh.com",
      reload() {},
    },
    navigator: { userAgent: "Mozilla/5.0", clipboard: { writeText: async () => {} } },
    history: { replaceState() {}, pushState() {} },
    matchMedia: () => ({ matches: false, addEventListener() {} }),
    console: {
      log() {},
      info() {},
      warn() {},
      error(...args) { errors.push(args.map(String).join(" ")); },
    },
    setTimeout() { return 0; },
    clearTimeout() {},
    setInterval() { return 0; },
    clearInterval() {},
    requestAnimationFrame() { return 0; },
    fetch: async () => ({ ok: false, status: 404, json: async () => ({}) }),
    CustomEvent: class CustomEvent { constructor(type, init) { this.type = type; this.detail = init?.detail; } },
    URL, URLSearchParams, Intl, Map, Set, WeakMap, Promise, AbortController,
    Date, Math, JSON, Number, String, Boolean, Array, Object, RegExp, Error,
    encodeURIComponent, decodeURIComponent, atob, btoa,
  });
  ctx.window = ctx;
  ctx.self = ctx;
  ctx.globalThis = ctx;
  return { ctx, elements, errors };
}

function extractControlFiles(html) {
  const match = html.match(/var\s+files\s*=\s*\[([\s\S]*?)\];/);
  assert.ok(match, "control.html must declare var files = [...]");
  return [...match[1].matchAll(/"(\/js\/[^"?]+\.js)(?:\?[^"]*)?"/g)].map((m) => m[1].replace(/^\//, ""));
}

function extractAllJsFiles(html) {
  const seen = new Set();
  const list = [];
  for (const m of html.matchAll(/["'](\/js\/[^"'?]+\.js)(?:\?[^"']*)?["']/g)) {
    const rel = m[1].replace(/^\//, "");
    if (!seen.has(rel)) {
      seen.add(rel);
      list.push(rel);
    }
  }
  return list;
}

test("control.html script bundle parses cleanly in shared global scope with zero identifier collisions and renders sidebar + dashboard", () => {
  const html = fs.readFileSync(path.join(ROOT, "control.html"), "utf8");
  const files = extractControlFiles(html);
  assert.ok(files.includes("js/app.js"), "control.html loads js/app.js");
  assert.ok(files.includes("js/admin-core.js"), "control.html loads js/admin-core.js");
  assert.ok(files.includes("js/admin-course.js"), "control.html loads js/admin-course.js");
  assert.ok(files.includes("js/admin-app.js"), "control.html loads js/admin-app.js");

  const { ctx, elements, errors } = createBrowserContext({
    pathname: "/control",
    hash: "#dashboard",
    storage: {
      tradeshalaStaffSession: JSON.stringify({
        email: "admin@bizgarh.in",
        name: "Bizgarh Owner",
        role: "owner",
        loggedInAt: Date.now(),
      }),
    },
  });

  for (const relPath of files) {
    const code = fs.readFileSync(path.join(ROOT, relPath), "utf8");
    assert.doesNotThrow(
      () => vm.runInContext(code, ctx, { filename: relPath }),
      `${relPath} must parse and evaluate cleanly alongside previous control.html scripts`
    );
  }

  assert.ok(ctx.AdminCore, "AdminCore must be defined after loading js/admin-core.js");
  assert.equal(ctx.AdminCore.isTestAccessEmail("saurabh.rajak.9@gmail.com"), false);
  assert.equal(ctx.AdminCore.isDemoLearnerEmail("saurabh.rajak.9@gmail.com"), true);
  assert.equal(ctx.AdminCore.isHiddenCountEmail("rajulchhira1@gmail.com"), true);
  assert.equal(ctx.AdminCore.isHiddenCountEmail("bizgarh@gmail.com"), true);
  assert.equal(ctx.AdminCore.isHiddenCountEmail("anandbasu.official@gmail.com"), true);
  assert.equal(ctx.AdminCore.isDemoLearnerEmail("bizgarh@gmail.com"), true);
  assert.equal(ctx.AdminCore.isDemoLearnerEmail("anandbasu.official@gmail.com"), true);
  assert.equal(ctx.AdminCore.isTestAccessEmail("bizgarh@gmail.com"), false);
  assert.equal(ctx.AdminCore.isTestAccessEmail("anandbasu.official@gmail.com"), false);
  assert.equal(ctx.AdminCore.isTestAccessEmail("regular@example.com"), false);
  assert.equal(typeof ctx.bootAdminUi, "function", "bootAdminUi must be defined");
  assert.equal(typeof ctx.showAdmin, "function", "showAdmin must be defined");
  assert.equal(vm.runInContext("typeof CourseAdmin", ctx), "object", "CourseAdmin must be defined");

  ctx.bootAdminUi();
  ctx.showAdmin();

  const sideHtml = elements.get("adminSide").innerHTML;
  const viewHtml = elements.get("adminView").innerHTML;

  assert.equal(errors.length, 0, `showAdmin must not log runtime errors, got: ${errors.join(" | ")}`);
  assert.ok(sideHtml.length > 100, "adminSide must render navigation items (not blank)");
  assert.match(sideHtml, /Dashboard/i, "sidebar must include Dashboard link");
  assert.match(sideHtml, /Courses/i, "sidebar must include Courses link");
  assert.ok(viewHtml.length > 100, "adminView must render Dashboard content");
  assert.doesNotMatch(viewHtml, /Desk is open/, "adminView must not fall back to the 'Desk is open' error card");

  // Also verify switching to Courses section renders the course builder & Slingshot without throwing
  ctx.location.hash = "#courses";
  ctx.applyAdminRoute(ctx.parseAdminRoute());
  ctx.paint();
  const coursesHtml = elements.get("adminView").innerHTML;
  assert.match(coursesHtml, /cb-home/, "Courses view must render course builder shell");
  assert.match(coursesHtml, /Slingshot/i, "Courses view must render Slingshot course");
  assert.doesNotMatch(coursesHtml, /Desk is open/, "Courses view must not hit fallback card");
});

test("creator.html and course.html script bundles parse cleanly with zero global identifier collisions", () => {
  for (const page of ["creator.html", "course.html"]) {
    const html = fs.readFileSync(path.join(ROOT, page), "utf8");
    const files = extractAllJsFiles(html).filter((f) => fs.existsSync(path.join(ROOT, f)));
    assert.ok(files.length > 0, `${page} must load local /js scripts`);
    const { ctx } = createBrowserContext({ pathname: `/${page.replace(/\.html$/, "")}`, hash: "" });
    for (const relPath of files) {
      const code = fs.readFileSync(path.join(ROOT, relPath), "utf8");
      assert.doesNotThrow(
        () => vm.runInContext(code, ctx, { filename: relPath }),
        `${page}: ${relPath} must parse and evaluate cleanly with zero duplicate global declarations`
      );
    }
    if (page === "creator.html") {
      assert.ok(files.includes("js/admin-core.js"), "creator.html must load js/admin-core.js");
      assert.ok(ctx.AdminCore, "creator.html must expose AdminCore cleanly");
    }
  }
});

test("js/admin-core.js does not redeclare js/app.js top-level TEST_ACCESS_EMAILS and uses desk265 cache-bust", () => {
  const adminCoreSrc = fs.readFileSync(path.join(ROOT, "js/admin-core.js"), "utf8");
  assert.doesNotMatch(
    adminCoreSrc,
    /\bconst\s+TEST_ACCESS_EMAILS\b/,
    "js/admin-core.js must not redeclare top-level const TEST_ACCESS_EMAILS (already declared in js/app.js)"
  );
  assert.match(adminCoreSrc, /\bconst\s+ADMIN_TEST_ACCESS_EMAILS\s*=\s*new\s+Set\(/);

  const controlHtml = fs.readFileSync(path.join(ROOT, "control.html"), "utf8");
  assert.match(controlHtml, /\/js\/admin-core\.js\?v=desk319/);
  assert.match(controlHtml, /\/js\/app\.js\?v=desk319/);
  assert.match(controlHtml, /\/js\/admin-course\.js\?v=desk282/);
  assert.match(controlHtml, /\/js\/admin-app\.js\?v=desk321/);

  const creatorHtml = fs.readFileSync(path.join(ROOT, "creator.html"), "utf8");
  assert.match(creatorHtml, /\/js\/admin-core\.js\?v=desk319/);
});
