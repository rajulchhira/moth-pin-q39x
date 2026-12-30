/**
 * GET /api/creator-page?slug=rehan-khan
 *   Small, edge-cached JSON for a creator's link-in-bio page (/rehan, /c/<slug>):
 *   profile, stats, public links and that creator's published courses (with price).
 * GET /api/creator-page?slug=…&asset=photo            → the profile photo bytes
 * GET /api/creator-page?slug=…&asset=banner&course=id → a course banner's bytes
 *
 * Built so a link-in-bio visit never downloads the full ~400 KB catalog document.
 */

import { injectEnv } from "../_shared/adapt.js";
import { readCatalogDoc, readInstructorsDoc, readStaffDoc } from "../_shared/catalog.js";

const CACHE_SECONDS = 300;

/** Links for creators whose page predates the Control "links" fields. */
const BUILT_IN = {
  "rehan-khan": {
    emails: ["rrehann3377@gmail.com", "rehan@bizgarh.in"],
    tagline: "Stock market instructor. Forex and Indian markets, taught as a process, not tips.",
    photo: "/img/instructors/rehan-khan.jpg?v=desk230",
    links: {
      telegram: "https://t.me/tradinghouseTH",
      instagram: "https://www.instagram.com/fxtrading.house",
      youtube: "https://www.youtube.com/@trading.house.official",
      facebook: "https://www.facebook.com/fxtrading.house.official"
    }
  },
  // desk411: /sheliee
  "sheliee-soni": {
    name: "Sheliee Soni",
    tidyStats: true,
    emails: [],
    tagline: "Stock market content creator. Forex and Indian markets, explained in simple words.",
    photo: "/img/instructors/sheliee-soni.jpg?v=desk408",
    links: {
      telegram: "https://t.me/fxsheliiee",
      instagram: "https://www.instagram.com/sheliee.fx",
      youtube: "https://www.youtube.com/@fx.sheliiee",
      facebook: "https://www.facebook.com/profile.php?id=61584588065076"
    }
  },
  // desk426: /tabrej
  "tabrej-khan": {
    name: "Tabrej Khan",
    tidyStats: true,
    emails: [],
    tagline: "Full time trader and market strategist. Equity, options, futures, commodity and crypto.",
    photo: "/img/instructors/tabrej-khan.jpg?v=desk408",
    links: {
      telegram: "https://t.me/officialoperatorkingkhan",
      instagram: "https://www.instagram.com/marketwithking",
      youtube: "https://www.youtube.com/@operatorkingkhan",
      facebook: "https://www.facebook.com/share/1ETKNxYVfN/"
    }
  }
};
const STATIC_BANNERS = { slingshot: "/mobile/assets/courses/slingshot-banner.jpg" };
const LINK_KEYS = ["telegram", "instagram", "youtube", "facebook", "whatsapp", "x", "website"];

function norm(s) { return String(s || "").trim().toLowerCase(); }
function slugify(s) { return norm(s).replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60); }

function safeUrl(raw) {
  const s = String(raw || "").trim();
  if (!s) return "";
  if (s.startsWith("/") && !s.startsWith("//")) return s;
  try {
    const u = new URL(s);
    return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : "";
  } catch { return ""; }
}

/** web.telegram.org/k/#@name → t.me/name (opens the app on phones). */
function telegramUrl(raw) {
  const s = String(raw || "").trim();
  const m = s.match(/#@?([A-Za-z0-9_]{4,})$/) || s.match(/^@([A-Za-z0-9_]{4,})$/);
  if (m) return "https://t.me/" + m[1];
  return safeUrl(s);
}

function shortText(raw, max) {
  const t = String(raw || "").replace(/\s+/g, " ").trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max);
  return cut.slice(0, Math.max(cut.lastIndexOf(" "), max - 30)).replace(/[,.;:\s]+$/, "") + "…";
}

/** Accept a full URL or a bare handle ("@name" / "name") typed in the CRM. */
const HANDLE_BASE = {
  instagram: "https://www.instagram.com/",
  youtube: "https://www.youtube.com/@",
  facebook: "https://www.facebook.com/",
  x: "https://x.com/",
  telegram: "https://t.me/"
};
function linkFor(key, raw) {
  const s = String(raw || "").trim();
  if (key === "telegram") { const t = telegramUrl(s); if (t) return t; }
  const url = safeUrl(s);
  if (url && /^https?:/.test(url)) return url;
  const handle = s.replace(/^@/, "");
  if (HANDLE_BASE[key] && /^[A-Za-z0-9._-]{2,60}$/.test(handle)) return HANDLE_BASE[key] + handle;
  if (key === "whatsapp" && /^\+?\d{10,15}$/.test(s.replace(/[\s-]/g, ""))) return "https://wa.me/" + s.replace(/\D/g, "");
  return "";
}

/** desk411: only for tidyStats pages. Control says "2 year +" and "0"; the chips read "2+ years in markets" and skip a zero. */
function yearsText(raw) {
  const s = String(raw || "").trim();
  const m = s.match(/^(\d+(?:\.\d+)?)\s*(?:years?|yrs?)?\s*(\+?)$/i);
  return m ? (Number(m[1]) ? m[1] + m[2] : "") : s.slice(0, 8);
}
function learnersText(raw) {
  const s = String(raw || "").trim().slice(0, 12);
  return /^0+\+?$/.test(s) ? "" : s;
}

function json(body, status, cacheable) {
  return new Response(JSON.stringify(body), {
    status: status || 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": cacheable ? `public, max-age=60, s-maxage=${CACHE_SECONDS}` : "no-store",
      "Access-Control-Allow-Origin": "*"
    }
  });
}

function dataUrlResponse(dataUrl) {
  const m = String(dataUrl || "").match(/^data:(image\/(?:png|jpe?g|webp|gif|avif));base64,([A-Za-z0-9+/=\s]+)$/i);
  if (!m) return null;
  const bin = atob(m[2].replace(/\s+/g, ""));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
  return new Response(bytes, {
    status: 200,
    headers: {
      "Content-Type": m[1].toLowerCase(),
      "Cache-Control": `public, max-age=3600, s-maxage=${CACHE_SECONDS * 4}`,
      "X-Content-Type-Options": "nosniff"
    }
  });
}

function findInstructor(insDoc, slug) {
  const edits = insDoc && insDoc.edits && typeof insDoc.edits === "object" ? insDoc.edits : {};
  if (edits[slug]) return { key: slug, row: edits[slug] };
  for (const [key, row] of Object.entries(edits)) {
    if (row && (slugify(row.name) === slug || row.faceKey === slug)) return { key, row };
  }
  return null;
}

function publicCourses(catDoc, owner) {
  const edits = catDoc && catDoc.edits && typeof catDoc.edits === "object" ? catDoc.edits : {};
  const extras = Array.isArray(catDoc && catDoc.extras) ? catDoc.extras : [];
  const hidden = new Set((Array.isArray(catDoc && catDoc.hidden) ? catDoc.hidden : []).map(String));
  const byId = {};
  for (const [id, e] of Object.entries(edits)) if (e && typeof e === "object") byId[id] = { ...e, id };
  for (const c of extras) if (c && c.id) byId[c.id] = { ...(byId[c.id] || {}), ...c, id: c.id };
  return Object.values(byId).filter((c) => {
    if (!c.title || c.deleted || c.unpublished || c.status === "unlisted" || c.status === "draft" || hidden.has(String(c.id))) return false;
    if (!owner) return true; // brand page: every published course
    const mail = norm(c.ownerEmail);
    return owner.emails.includes(mail) || (owner.name && norm(c.instructor) === norm(owner.name));
  });
}

function courseCard(c, slug) {
  const price = Number(c.price);
  const old = Number(c.old);
  const banner = String(c.banner || "");
  let bannerUrl = "";
  if (banner.startsWith("data:")) bannerUrl = `/api/creator-page?slug=${encodeURIComponent(slug)}&asset=banner&course=${encodeURIComponent(c.id)}`;
  else bannerUrl = safeUrl(banner) || STATIC_BANNERS[c.id] || "";
  return {
    id: String(c.id),
    title: String(c.title).slice(0, 140),
    description: shortText(c.description, 200),
    price: Number.isFinite(price) ? price : null,
    old: Number.isFinite(old) && old > price ? old : null,
    lessons: Number(c.lessons) || 0,
    hours: String(c.hours || "").slice(0, 10),
    banner: bannerUrl,
    url: "/course?id=" + encodeURIComponent(c.id)
  };
}

/** desk302: Bizgarh's own link-in-bio (/links) — brand links only, no courses (owner 8 Dec 2026). */
const BRAND_SLUG = "bizgarh";
const BRAND_PAGE = {
  name: "Bizgarh",
  tagline: "Creator-driven learning for Indian traders. Process, risk and journals, not tips.",
  photo: "/img/bizgarh-mark-centered.svg?v=desk303",
  links: {
    telegram: "https://t.me/bizgarh",
    instagram: "https://www.instagram.com/bizgarh",
    youtube: "https://www.youtube.com/@bizgarh",
    facebook: "https://www.facebook.com/profile.php?id=61596658659941"
  }
};

function buildBrand(catDoc) {
  const courses = [];
  return {
    _row: {},
    _cat: catDoc,
    page: {
      ok: true,
      brand: true,
      slug: BRAND_SLUG,
      name: BRAND_PAGE.name,
      title: "",
      tagline: BRAND_PAGE.tagline,
      bio: "",
      photo: BRAND_PAGE.photo,
      stats: { years: "", learners: "", languages: [] },
      links: { ...BRAND_PAGE.links },
      courses
    }
  };
}

async function build(env, slug) {
  if (slug === BRAND_SLUG) return buildBrand(null);
  const [insRes, catRes, staffRes] = await Promise.all([
    readInstructorsDoc(env).catch(() => null),
    readCatalogDoc(env).catch(() => null),
    readStaffDoc(env).catch(() => null)
  ]);
  const builtIn = BUILT_IN[slug] || null;
  const found = findInstructor(insRes && insRes.doc, slug);
  if (!found && !builtIn) return null;
  const row = (found && found.row) || {};
  if (row.hidden && !builtIn) return null;

  const emails = new Set((builtIn ? builtIn.emails : []).map(norm));
  if (row.email) emails.add(norm(row.email));
  const name = String(row.name || (slug === "rehan-khan" ? "Rehan Khan" : (builtIn && builtIn.name) || "")).trim();
  const staffRow = (Array.isArray(staffRes && staffRes.doc && staffRes.doc.staff) ? staffRes.doc.staff : [])
    .find((s) => s && emails.has(norm(s.email))) || {};

  const links = {};
  const sources = [builtIn ? builtIn.links : {}, staffRow, row.links && typeof row.links === "object" ? row.links : {}, row];
  for (const key of LINK_KEYS) {
    for (const src of sources) {
      const v = src && src[key];
      if (!v) continue;
      const url = linkFor(key, v);
      if (url) links[key] = url;
    }
  }

  let photo = "";
  const rawPhoto = String(row.photo || "");
  if (rawPhoto.startsWith("data:")) photo = `/api/creator-page?slug=${encodeURIComponent(slug)}&asset=photo`;
  else photo = safeUrl(rawPhoto) || (builtIn && builtIn.photo) || (row.faceKey ? `/img/instructors/${slugify(row.faceKey)}.jpg` : "");

  const courses = publicCourses(catRes && catRes.doc, { emails: [...emails], name })
    .map((c) => courseCard(c, slug))
    .sort((a, b) => (a.id === "slingshot" ? -1 : b.id === "slingshot" ? 1 : a.title.localeCompare(b.title)));

  return {
    _row: row,
    _cat: catRes && catRes.doc,
    page: {
      ok: true,
      slug,
      name,
      title: String(row.title || "").slice(0, 80),
      tagline: (builtIn && builtIn.tagline) || String(row.tag || row.title || "").slice(0, 140),
      bio: String(row.bio || "").replace(/\s+/g, " ").trim().slice(0, 400),
      photo,
      stats: {
        years: builtIn && builtIn.tidyStats ? yearsText(row.years) : String(row.years || "").slice(0, 8),
        learners: builtIn && builtIn.tidyStats ? learnersText(row.learners) : String(row.learners || "").slice(0, 12),
        languages: Array.isArray(row.languages) ? row.languages.slice(0, 4).map((l) => String(l).slice(0, 20)) : []
      },
      links,
      courses
    }
  };
}

export async function onRequest(context) {
  injectEnv(context.env);
  const request = context.request;
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: { "Access-Control-Allow-Origin": "*" } });
  if (request.method !== "GET" && request.method !== "HEAD") return json({ ok: false, error: "GET only" }, 405);

  const url = new URL(request.url);
  const slug = slugify(url.searchParams.get("slug") || "rehan-khan") || "rehan-khan";
  const asset = url.searchParams.get("asset") || "";

  const cache = typeof caches !== "undefined" && caches.default ? caches.default : null;
  const cacheKey = new Request(url.toString(), { method: "GET" });
  if (cache) {
    const hit = await cache.match(cacheKey).catch(() => null);
    if (hit) return hit;
  }

  const built = await build(context.env, slug).catch(() => null);
  if (!built) return json({ ok: false, code: "not_found", error: "This creator page does not exist." }, 404);

  let res;
  if (asset === "photo") {
    res = dataUrlResponse(built._row.photo);
  } else if (asset === "banner") {
    const cid = String(url.searchParams.get("course") || "");
    const c = (built._cat && built._cat.edits && built._cat.edits[cid])
      || (Array.isArray(built._cat && built._cat.extras) ? built._cat.extras.find((x) => x && x.id === cid) : null);
    const ok = c && built.page.courses.some((x) => x.id === cid);
    res = ok ? dataUrlResponse(c.banner) : null;
  } else {
    res = json(built.page, 200, true);
  }
  if (!res) return json({ ok: false, code: "not_found", error: "Image not found" }, 404);
  if (cache && typeof context.waitUntil === "function") context.waitUntil(cache.put(cacheKey, res.clone()).catch(() => {}));
  return res;
}
