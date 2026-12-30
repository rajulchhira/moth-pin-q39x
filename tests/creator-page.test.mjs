/** Creator link-in-bio API: small JSON, no inline images, only that creator's public courses. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { onRequest as creatorPage } from "../functions/api/creator-page.js";
import { CATALOG_KV_KEY, INSTRUCTORS_KV_KEY, STAFF_KV_KEY } from "../functions/_shared/catalog.js";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

function env() {
  const store = new Map([
    [CATALOG_KV_KEY, JSON.stringify({
      version: 1,
      edits: {
        slingshot: { title: "Slingshot", instructor: "Rehan Khan", ownerEmail: "rrehann3377@gmail.com", price: 449, old: 999, lessons: 6, hours: "5.0", banner: PNG },
        draft1: { title: "Secret draft", ownerEmail: "rrehann3377@gmail.com", price: 99, unpublished: true },
        other: { title: "Someone else", ownerEmail: "x@example.com", price: 10 }
      },
      extras: [{ id: "c-neha", title: "Neha's options", ownerEmail: "neha@bizgarh.in", price: 0 }],
      hidden: []
    })],
    [INSTRUCTORS_KV_KEY, JSON.stringify({
      version: 1,
      edits: {
        "rehan-khan": { name: "Rehan Khan", email: "rrehann3377@gmail.com", photo: PNG, years: "8+", learners: "1,240", languages: ["English", "Hindi"] },
        "neha-kapoor": { name: "Neha Kapoor", email: "neha@bizgarh.in", hidden: false, instagram: "@neha.trades" },
        "aarav-mehta": { name: "Aarav Mehta", email: "aarav@bizgarh.in", hidden: true }
      }
    })],
    [STAFF_KV_KEY, JSON.stringify({ version: 1, staff: [{ email: "neha@bizgarh.in", youtube: "nehatrades", password: "secret-pw" }] })]
  ]);
  return { SALES: { get: async (k) => store.get(k) ?? null, put: async (k, v) => store.set(k, v) } };
}

function call(e, qs) {
  return creatorPage({ env: e, request: new Request("https://www.bizgarh.com/api/creator-page?" + qs), params: {}, waitUntil() {} });
}

test("Rehan's page: small JSON, published courses only, images served by URL", async () => {
  const res = await call(env(), "slug=rehan-khan");
  assert.equal(res.status, 200);
  const text = await res.text();
  assert.ok(text.length < 4000, "payload stays small");
  assert.doesNotMatch(text, /base64|secret-pw|Secret draft|Someone else/);
  const body = JSON.parse(text);
  assert.deepEqual(body.courses.map((c) => c.id), ["slingshot"]);
  assert.equal(body.courses[0].price, 449);
  assert.equal(body.links.telegram, "https://t.me/tradinghouseTH");
  assert.match(res.headers.get("Cache-Control"), /s-maxage/);

  const photo = await call(env(), "slug=rehan-khan&asset=photo");
  assert.equal(photo.status, 200);
  assert.equal(photo.headers.get("Content-Type"), "image/png");
  const banner = await call(env(), "slug=rehan-khan&asset=banner&course=slingshot");
  assert.equal(banner.status, 200);
  const notTheirs = await call(env(), "slug=rehan-khan&asset=banner&course=other");
  assert.equal(notTheirs.status, 404);
});

test("any visible creator gets a page; handles become links; hidden or unknown is 404", async () => {
  const neha = await (await call(env(), "slug=neha-kapoor")).json();
  assert.equal(neha.name, "Neha Kapoor");
  assert.equal(neha.links.instagram, "https://www.instagram.com/neha.trades");
  assert.equal(neha.links.youtube, "https://www.youtube.com/@nehatrades");
  assert.deepEqual(neha.courses.map((c) => [c.id, c.price]), [["c-neha", 0]]);
  assert.equal((await call(env(), "slug=aarav-mehta")).status, 404);
  assert.equal((await call(env(), "slug=nobody-here")).status, 404);
});

test("/c/<slug> rewrites to the creator page and it no longer loads the full catalog", () => {
  const redirects = fs.readFileSync(path.join(ROOT, "_redirects"), "utf8");
  assert.match(redirects, /^\/c\/\* \/rehan 200\r?$/m);
  const js = fs.readFileSync(path.join(ROOT, "js/creator-links.js"), "utf8");
  assert.match(js, /\/api\/creator-page\?slug=/);
  assert.doesNotMatch(js, /\/api\/catalog\/courses/);
  assert.doesNotMatch(js, /web\.telegram\.org/);
});

test("creator page course cards show Explore and the learn link, no price or enroll (desk297)", () => {
  const js = fs.readFileSync(path.join(ROOT, "js/creator-links.js"), "utf8");
  const html = fs.readFileSync(path.join(ROOT, "rehan.html"), "utf8");
  assert.match(js, /data-link-id="explore-' \+ esc\(c\.id\) \+ '">Explore<\/a>/);
  assert.match(js, /data-link-id="details-' \+ esc\(c\.id\) \+ '">See what you will learn<\/a>/);
  assert.match(js, /<span class="cl-explore">Explore<\/span>/);
  assert.match(js, /buy\.textContent = "Explore";/);
  assert.doesNotMatch(js, /priceBlock|buyLabel|cl-off-tag|Enroll for/);
  assert.doesNotMatch(html, /clStickyPrice/);
  assert.match(html, /tabindex="-1">Explore<\/a>/);
  assert.match(html, /\/css\/creator-links\.css\?v=desk400/);
  assert.match(html, /\/js\/creator-links\.js\?v=desk303/);
});

test("creator page has an Open for collab card that mails the Bizgarh desk (desk298)", () => {
  const html = fs.readFileSync(path.join(ROOT, "rehan.html"), "utf8");
  const css = fs.readFileSync(path.join(ROOT, "css/creator-links.css"), "utf8");
  assert.match(html, /<span class="cl-collab-dot"><\/span>Open for collab<\/span>/);
  assert.match(html, /<h2 class="cl-collab-title" id="clCollabH">/);
  assert.match(html, /href="mailto:desk@bizgarh\.com\?subject=Collab%20with%20Rehan%20Khan%20at%20Bizgarh" data-link-id="collab-email"/);
  assert.match(html, /<\/svg>desk@bizgarh\.com<\/span>/);
  assert.match(css, /\.cl-collab \{/);
});

test("collab mail subject names each creator: Collab with <name> at Bizgarh (desk299)", () => {
  const js = fs.readFileSync(path.join(ROOT, "js/creator-links.js"), "utf8");
  assert.match(js, /"Collab with " \+ who \+ " at Bizgarh"/);
  assert.match(js, /"mailto:desk@bizgarh\.com\?subject=" \+ encodeURIComponent\(subject\)/);
});

test("Bizgarh /links uses the creator page design with no courses (desk302, owner 8 Dec 2026)", async () => {
  const res = await call(env(), "slug=bizgarh");
  assert.equal(res.status, 200);
  const text = await res.text();
  assert.doesNotMatch(text, /base64|secret-pw|Secret draft/);
  const body = JSON.parse(text);
  assert.equal(body.brand, true);
  assert.equal(body.name, "Bizgarh");
  assert.deepEqual(body.courses, []);
  assert.equal(body.links.telegram, "https://t.me/bizgarh");
  assert.equal(body.links.website, undefined); // the footer links the site
  const banner = await call(env(), "slug=bizgarh&asset=banner&course=slingshot");
  assert.notEqual(banner.status, 200);

  const html = fs.readFileSync(path.join(ROOT, "links.html"), "utf8");
  assert.match(html, /window\.__creatorSlug = "bizgarh"/);
  assert.match(html, /<body class="cl-body cl-brandpage">/);
  assert.match(html, /\/css\/creator-links\.css\?v=desk400/);
  assert.match(html, /\/js\/creator-links\.js\?v=desk303/);
  assert.match(html, /href="mailto:desk@bizgarh\.com\?subject=Collab%20with%20Bizgarh" data-link-id="collab-email"/);
  assert.doesNotMatch(html, /"\/js\/links\.js|"\/css\/links\.css|links-scene/);
  assert.doesNotMatch(html, /[Cc]ourse|clSticky|href="\/"/);
  const js = fs.readFileSync(path.join(ROOT, "js/creator-links.js"), "utf8");
  assert.match(js, /var BRAND = slug === "bizgarh";/);
  assert.match(js, /if \(!box \|\| BRAND\) return;/);
  assert.match(js, /if \(BRAND\) return; \/\/ desk302: no course bar/);
  assert.match(js, /who && !BRAND \? "Collab with " \+ who \+ " at Bizgarh" : "Collab with Bizgarh"/);
});

test("the Google Play link is on every link-in-bio page and in the site footer (desk400)", () => {
  const link = "https://play.google.com/store/apps/details?id=com.bizgarh.bizgarh_mobile";
  const gradle = fs.readFileSync(path.join(ROOT, "mobile/android/app/build.gradle"), "utf8");
  assert.match(gradle, /applicationId\s*=?\s*"com\.bizgarh\.bizgarh_mobile"/);
  for (const page of ["links.html", "rehan.html", "sheliee.html", "tabrej.html"]) { // rehan.html also serves /c/<slug>
    assert.ok(fs.readFileSync(path.join(ROOT, page), "utf8").includes(`class="cl-app" href="${link}"`), page);
  }
  assert.ok(fs.readFileSync(path.join(ROOT, "js/app.js"), "utf8").includes(`PLAY_STORE_URL = "${link}"`));
});

test("Sheliee's page /sheliee: her own links, photo and preview, same design as /rehan (desk411)", async () => {
  const e = env();
  const doc = JSON.parse(await e.SALES.get(INSTRUCTORS_KV_KEY));
  doc.edits["sheliee-soni"] = { name: "Sheliee Soni", email: "s@example.com", years: "2 year +", learners: "0", languages: ["Hindi", "English"] };
  doc.edits["atif-ansari"] = { name: "Atif Ansari", email: "t@example.com", years: "8+", learners: "0" };
  await e.SALES.put(INSTRUCTORS_KV_KEY, JSON.stringify(doc));
  const atif = await (await call(e, "slug=atif-ansari")).json();
  assert.deepEqual(atif.stats, { years: "8+", learners: "0", languages: [] }, "other creators' pages stay as they were");
  const body = await (await call(e, "slug=sheliee-soni")).json();
  assert.equal(body.name, "Sheliee Soni");
  assert.deepEqual(body.links, {
    telegram: "https://t.me/fxsheliiee",
    instagram: "https://www.instagram.com/sheliee.fx",
    youtube: "https://www.youtube.com/@fx.sheliiee",
    facebook: "https://www.facebook.com/profile.php?id=61584588065076"
  });
  assert.deepEqual(body.stats, { years: "2+", learners: "", languages: ["Hindi", "English"] });
  assert.deepEqual(body.courses, []);
  assert.equal((await (await call(env(), "slug=sheliee-soni")).json()).name, "Sheliee Soni", "works without a Control row");

  const html = fs.readFileSync(path.join(ROOT, "sheliee.html"), "utf8");
  const rehan = fs.readFileSync(path.join(ROOT, "rehan.html"), "utf8");
  assert.match(html, /window\.__creatorSlug = "sheliee-soni"/);
  assert.match(html, /property="og:image" content="https:\/\/www\.bizgarh\.com\/img\/instructors\/sheliee-soni\.jpg/);
  assert.doesNotMatch(html, /Rehan/);
  for (const re of [/\/css\/creator-links\.css\?v=\w+/, /\/js\/creator-links\.js\?v=\w+/]) assert.equal(html.match(re)[0], rehan.match(re)[0]);
  const redirects = fs.readFileSync(path.join(ROOT, "_redirects"), "utf8");
  assert.ok(redirects.indexOf("/c/sheliee-soni /sheliee 302") >= 0 && redirects.indexOf("/c/sheliee-soni") < redirects.indexOf("/c/* "));
});

test("Tabrej's page /tabrej: his own links, photo and preview, same design as /rehan (desk426)", async () => {
  const e = env();
  const doc = JSON.parse(await e.SALES.get(INSTRUCTORS_KV_KEY));
  doc.edits["tabrej-khan"] = { name: "Tabrej Khan", email: "t@example.com", years: "7+", learners: "0", languages: ["Hindi", "English"] };
  await e.SALES.put(INSTRUCTORS_KV_KEY, JSON.stringify(doc));
  const body = await (await call(e, "slug=tabrej-khan")).json();
  assert.deepEqual(body.links, {
    telegram: "https://t.me/officialoperatorkingkhan",
    instagram: "https://www.instagram.com/marketwithking",
    youtube: "https://www.youtube.com/@operatorkingkhan",
    facebook: "https://www.facebook.com/share/1ETKNxYVfN/"
  });
  assert.deepEqual(body.stats, { years: "7+", learners: "", languages: ["Hindi", "English"] });
  assert.deepEqual(body.courses, []);
  assert.equal((await (await call(env(), "slug=tabrej-khan")).json()).name, "Tabrej Khan", "works without a Control row");

  const html = fs.readFileSync(path.join(ROOT, "tabrej.html"), "utf8");
  assert.match(html, /window\.__creatorSlug = "tabrej-khan"/);
  assert.match(html, /property="og:image" content="https:\/\/www\.bizgarh\.com\/img\/instructors\/tabrej-khan\.jpg/);
  assert.doesNotMatch(html, /Rehan|Sheliee|sheliee/);
  const redirects = fs.readFileSync(path.join(ROOT, "_redirects"), "utf8");
  assert.ok(redirects.indexOf("/c/tabrej-khan /tabrej 302") >= 0 && redirects.indexOf("/c/tabrej-khan") < redirects.indexOf("/c/* "));
});
