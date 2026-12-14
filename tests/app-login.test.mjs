import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { safeNext, publicPath } from "../functions/_shared/auth.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..");
const html = fs.readFileSync(path.join(REPO_ROOT, "app-login.html"), "utf8");
const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];

// Run the page's script against a fake location and return where it sent the browser.
function land(search) {
  const els = {};
  const el = (id) => (els[id] = els[id] || { href: "", textContent: "" });
  let replaced = "";
  let history = "";
  vm.runInNewContext(script, {
    URLSearchParams,
    encodeURIComponent,
    location: { search, pathname: "/app-login", replace: (u) => { replaced = u; } },
    history: { replaceState: (_s, _t, u) => { history = u; } },
    document: { getElementById: el }
  });
  return { replaced, history, els };
}

test("Google login with next=app-login comes back to /app-login (desk371)", () => {
  assert.equal(safeNext("app-login"), "app-login.html");
  assert.equal(publicPath("app-login"), "/app-login");
});

test("/app-login hands the ticket to the app and keeps it out of the address bar (desk371)", () => {
  const out = land("?oauth_ticket=abc.def%2B1");
  assert.equal(out.replaced, "bizgarh://auth?ticket=abc.def%2B1");
  assert.equal(out.els.go.href, "bizgarh://auth?ticket=abc.def%2B1");
  assert.equal(out.history, "/app-login");
  assert.match(html, /<meta name="robots" content="noindex, nofollow">/);
  assert.doesNotMatch(html, /\/js\/app\.js/);
});

test("/app-login passes a Google error back to the app (desk371)", () => {
  const out = land("?oauth_error=Google+login+cancelled");
  assert.equal(out.replaced, "bizgarh://auth?error=Google%20login%20cancelled");
  assert.equal(out.els.t.textContent, "Login did not finish");
  assert.equal(land("").replaced, "bizgarh://auth?error=Google%20login%20did%20not%20finish.%20Try%20again.");
});
