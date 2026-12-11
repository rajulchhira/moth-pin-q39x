/**
 * desk321: Bizgarh Telegram channel (@bizgarh) — drafts that the owner approves in Control.
 *
 * Nothing posts on its own. Opening Control → Telegram fills today's drafts:
 *   brief   Mon–Fri from 07:00 IST  market headlines (ET Markets + Mint, tip headlines dropped)
 *   term    daily   from 11:00 IST  market term of the day
 *   close   Mon–Fri from 15:40 IST  closing headlines (new ones only)
 *   lesson  daily   from 17:00 IST  trading lesson of the day
 *   updates any time                new published course, price drop, new lessons, new webinar
 * Each draft carries an image card (Control draws it on a canvas) and editable text.
 * Only Approve / Post in Control sends anything to Telegram.
 *
 * Text uses a small markup the owner can edit: *bold*, _italic_, [text](https://link).
 * Posting uses TELEGRAM_BOT_TOKEN; the bot must be a channel admin with "Post messages".
 * TELEGRAM_CHANNEL overrides the default "@bizgarh".
 */

import { readCatalogDoc, readWebinarsDoc, salesKv } from "./catalog.js";
import { TG_LESSONS } from "./telegram-lessons.js";
import { TG_TERMS } from "./telegram-terms.js";

export const SITE = "https://www.bizgarh.com";
export const TG_QUEUE_KEY = "tg:channel:queue:v1";
export const TG_SEEN_KEY = "tg:channel:seen:v1";
const NEWS_FEEDS = [
  "https://economictimes.indiatimes.com/markets/rssfeeds/1977021501.cms",
  "https://www.livemint.com/rss/markets"
];
/** Tip-style headlines go against "process, not tips". */
const TIP_HEADLINE = /\b(buy|sell|target|stocks? to|multibagger|recommend\w*|tips?|picks?|should you|top \d+ stocks)\b/i;
const KEEP_HISTORY = 40;
const PENDING_DAYS = 3;
const CAPTION_MAX = 1000;
const LEARN_BUTTON = { text: "Learn on Bizgarh", url: `${SITE}/courses` };

export const SLOTS = [
  { slot: "brief", from: 7, weekdays: true },
  { slot: "term", from: 11, weekdays: false },
  { slot: "close", from: 15 + 40 / 60, weekdays: true },
  { slot: "lesson", from: 17, weekdays: false }
];

function envVal(env, key) {
  const v = env && env[key];
  if (v != null && String(v).trim()) return String(v).trim();
  if (typeof process !== "undefined" && process.env && process.env[key]) return String(process.env[key]).trim();
  return "";
}

export function channelConfig(env) {
  return { token: envVal(env, "TELEGRAM_BOT_TOKEN"), chat: envVal(env, "TELEGRAM_CHANNEL") || "@bizgarh" };
}

export function escHtml(s) {
  return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/** *bold*, _italic_, [text](https://url) → Telegram HTML. Everything else is escaped. */
export function liteToHtml(src) {
  const links = [];
  let s = String(src || "").replace(/\[([^\]\n]{1,300})\]\((https?:\/\/[^\s)]+)\)/g, (_, text, url) => {
    links.push(`<a href="${escHtml(url)}">${escHtml(text)}</a>`);
    return `\u0000${links.length - 1}\u0000`;
  });
  s = escHtml(s)
    .replace(/(^|[\s(])\*([^*\n]+)\*(?=[\s).,!?:;]|$)/gm, "$1<b>$2</b>")
    .replace(/(^|[\s(])_([^_\n]+)_(?=[\s).,!?:;]|$)/gm, "$1<i>$2</i>");
  return s.replace(/\u0000(\d+)\u0000/g, (_, i) => links[Number(i)]);
}

/** Visible length Telegram counts for a caption. */
export function visibleLength(html) {
  return String(html || "").replace(/<[^>]+>/g, "").replace(/&(amp|lt|gt|quot);/g, "x").length;
}

export function istParts(now) {
  const t = new Date(now.getTime() + 330 * 60 * 1000);
  return {
    date: t.toISOString().slice(0, 10),
    hour: t.getUTCHours() + t.getUTCMinutes() / 60,
    weekday: t.getUTCDay(),
    label: t.toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" })
  };
}

function dayNumber(now) {
  return Math.floor((now.getTime() + 330 * 60 * 1000) / 86400000);
}

function newId(prefix) {
  return prefix + "-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

/* ---------------- posting ---------------- */

function dataUrlToBlob(dataUrl) {
  const m = String(dataUrl || "").match(/^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=\s]+)$/);
  if (!m) return null;
  const bin = atob(m[2].replace(/\s+/g, ""));
  if (bin.length > 9 * 1024 * 1024) return null;
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: m[1] });
}

async function tgCall(token, method, payload, fetchImpl) {
  const f = fetchImpl || fetch;
  const init = payload instanceof FormData
    ? { method: "POST", body: payload }
    : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) };
  const res = await f(`https://api.telegram.org/bot${token}/${method}`, init);
  const data = await res.json().catch(() => ({}));
  if (!data.ok) throw new Error(String(data.description || "Telegram error " + res.status));
  return data.result || {};
}

/**
 * Send one post. post = { text (lite markup), image? (data URL), photoUrl?, button? }.
 * A long text goes out as photo + separate message (captions max out at 1024).
 */
export async function sendPost(env, post, fetchImpl) {
  const { token, chat } = channelConfig(env);
  if (!token) return { ok: false, error: "TELEGRAM_BOT_TOKEN is not set in Cloudflare" };
  const html = liteToHtml(post.text).trim();
  const markup = post.button && post.button.url ? { inline_keyboard: [[{ text: post.button.text, url: post.button.url }]] } : undefined;
  const blob = post.image ? dataUrlToBlob(post.image) : null;
  if (post.image && !blob) return { ok: false, error: "Image could not be read" };
  const hasPhoto = Boolean(blob || post.photoUrl);
  if (!html && !hasPhoto) return { ok: false, error: "Nothing to post" };
  try {
    if (!hasPhoto) {
      const r = await tgCall(token, "sendMessage", { chat_id: chat, text: html, parse_mode: "HTML", disable_web_page_preview: true, reply_markup: markup }, fetchImpl);
      return { ok: true, id: r.message_id };
    }
    const fits = visibleLength(html) <= CAPTION_MAX;
    const fd = new FormData();
    fd.append("chat_id", chat);
    if (blob) fd.append("photo", blob, "bizgarh.png"); else fd.append("photo", post.photoUrl);
    if (fits && html) { fd.append("caption", html); fd.append("parse_mode", "HTML"); }
    if (fits && markup) fd.append("reply_markup", JSON.stringify(markup));
    const r = await tgCall(token, "sendPhoto", fd, fetchImpl);
    if (!fits) await tgCall(token, "sendMessage", { chat_id: chat, text: html, parse_mode: "HTML", disable_web_page_preview: true, reply_markup: markup }, fetchImpl);
    return { ok: true, id: r.message_id };
  } catch (err) {
    return { ok: false, error: String(err && err.message || err) };
  }
}

/**
 * Can the bot post to the channel? Read-only: getMe + getChatMember, nothing is sent.
 * Returns { ok, bot, admin, canPost, error }.
 */
export async function checkBot(env, fetchImpl) {
  const { token, chat } = channelConfig(env);
  if (!token) return { ok: false, error: "TELEGRAM_BOT_TOKEN is not set in Cloudflare" };
  try {
    const me = await tgCall(token, "getMe", {}, fetchImpl);
    const member = await tgCall(token, "getChatMember", { chat_id: chat, user_id: me.id }, fetchImpl);
    const admin = member.status === "administrator" || member.status === "creator";
    const canPost = member.status === "creator" || (admin && member.can_post_messages !== false);
    return { ok: canPost, bot: me.username ? "@" + me.username : "", admin, canPost, error: canPost ? "" : (admin ? "Bot is admin but cannot post messages" : "Bot is not an admin of " + chat) };
  } catch (err) {
    return { ok: false, error: String(err && err.message || err) };
  }
}

/* ---------------- news ---------------- */

function decodeXml(s) {
  return String(s || "")
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
    .replace(/<[^>]+>/g, "")
    .trim();
}

export function parseRss(xml) {
  const items = [];
  const re = /<item\b[\s\S]*?<\/item>/g;
  let m;
  while ((m = re.exec(String(xml || "")))) {
    const title = decodeXml((m[0].match(/<title>([\s\S]*?)<\/title>/) || [])[1]);
    const link = decodeXml((m[0].match(/<link>([\s\S]*?)<\/link>/) || [])[1]);
    if (title && /^https:\/\//.test(link)) items.push({ title, link });
  }
  return items;
}

export function pickHeadlines(lists, max, skipLinks) {
  const out = [];
  const seen = new Set();
  const skip = new Set(skipLinks || []);
  const rows = Math.max(0, ...lists.map((l) => l.length));
  for (let i = 0; i < rows && out.length < max; i += 1) {
    for (const l of lists) {
      const it = l[i];
      if (!it || out.length >= max || skip.has(it.link)) continue;
      const key = it.title.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().slice(0, 60);
      if (seen.has(key) || TIP_HEADLINE.test(it.title)) continue;
      seen.add(key);
      out.push(it);
    }
  }
  return out;
}

async function fetchNews(fetchImpl) {
  const f = fetchImpl || fetch;
  return Promise.all(NEWS_FEEDS.map((u) => f(u, { headers: { "User-Agent": "Mozilla/5.0 BizgarhBot" } })
    .then((r) => (r.ok ? r.text() : ""))
    .then(parseRss)
    .catch(() => [])));
}

function shortLine(s, max) {
  const t = String(s || "").replace(/\s+/g, " ").trim();
  return t.length <= max ? t : t.slice(0, max - 1).replace(/[\s,;:]+\S*$/, "") + "…";
}

function newsDraft(slot, picks, ist) {
  const morning = slot === "brief";
  const head = morning ? "☀️ *Market Morning Brief*" : "🔔 *Market Closing Update*";
  const lines = picks.map((p, i) => `${i + 1}. [${p.title.replace(/[[\]]/g, "")}](${p.link})`);
  return {
    slot,
    kind: slot,
    text: `${head} · ${ist.label}\n\n${lines.join("\n\n")}\n\n_Sirf news hai, buy/sell advice nahi. Apna plan aur stop-loss follow karo._`,
    links: picks.map((p) => p.link),
    card: {
      tag: morning ? "MARKET MORNING BRIEF" : "MARKET CLOSING UPDATE",
      title: morning ? "Aaj market me kya chal raha hai" : "Aaj ka market, ek nazar me",
      lines: picks.slice(0, 4).map((p) => shortLine(p.title, 78)),
      date: ist.label,
      theme: morning ? "sunrise" : "dusk"
    },
    button: LEARN_BUTTON
  };
}

/* ---------------- term + lesson ---------------- */

export function termDraft(now) {
  const t = TG_TERMS[dayNumber(now) % TG_TERMS.length];
  return {
    slot: "term",
    kind: "term",
    text: `📖 *Market term of the day*\n\n*${t.term}*\n${t.meaning}\n\n#Bizgarh #StockMarket`,
    card: { tag: "MARKET TERM OF THE DAY", title: t.term, lines: [t.meaning], theme: "violet" },
    button: LEARN_BUTTON
  };
}

export function lessonDraft(now) {
  const l = TG_LESSONS[dayNumber(now) % TG_LESSONS.length];
  return {
    slot: "lesson",
    kind: "lesson",
    text: `📘 *Aaj ka trading lesson*\n\n*${l.title}*\n\n${l.body}\n\n#Bizgarh #TradingLesson`,
    card: { tag: "AAJ KA TRADING LESSON", title: l.title, lines: [l.body], theme: "indigo" },
    button: LEARN_BUTTON
  };
}

/* ---------------- site updates ---------------- */

function publishedCourses(cat) {
  const edits = cat && cat.edits && typeof cat.edits === "object" ? cat.edits : {};
  const extras = Array.isArray(cat && cat.extras) ? cat.extras : [];
  const hidden = new Set((Array.isArray(cat && cat.hidden) ? cat.hidden : []).map(String));
  const byId = {};
  for (const [id, e] of Object.entries(edits)) if (e && typeof e === "object") byId[id] = { ...e, id };
  for (const c of extras) if (c && c.id) byId[c.id] = { ...(byId[c.id] || {}), ...c, id: c.id };
  return Object.values(byId).filter((c) => c.title && !c.deleted && !c.unpublished
    && c.status !== "unlisted" && c.status !== "draft" && !hidden.has(String(c.id)));
}

function courseBanner(c) {
  const b = String(c.banner || "");
  if (b.startsWith("data:")) return `${SITE}/api/creator-page?slug=bizgarh&asset=banner&course=${encodeURIComponent(c.id)}`;
  if (/^https:\/\//.test(b)) return b;
  if (b.startsWith("/") && !b.startsWith("//")) return SITE + b;
  if (c.id === "slingshot") return SITE + "/mobile/assets/courses/slingshot-banner.jpg";
  return "";
}

function rupees(n) {
  return "₹" + Number(n).toLocaleString("en-IN");
}

function upcomingWebinars(doc, now) {
  const list = Array.isArray(doc && doc.webinars) ? doc.webinars : [];
  return list.filter((w) => {
    if (!w || !w.id || !w.title) return false;
    if (["ended", "draft", "unlisted", "cancelled", "deleted"].includes(String(w.status || "").toLowerCase())) return false;
    const at = Date.parse(w.at || "");
    return Number.isFinite(at) && at > now.getTime();
  });
}

/** New course / price drop / new lessons / new webinar since the last snapshot. First run only saves it. */
export function diffSiteUpdates(cat, web, seen, now) {
  // Courses that drop out (unpublished, or a partial save) stay remembered, so they never post twice.
  const next = { init: true, courses: { ...((seen && seen.courses) || {}) }, webinars: { ...((seen && seen.webinars) || {}) } };
  const drafts = [];
  const first = !seen || !seen.init;
  for (const c of publishedCourses(cat)) {
    const price = Number(c.price);
    const lessons = Number(c.lessons) || 0;
    const prev = seen && seen.courses && seen.courses[c.id];
    next.courses[c.id] = { price: Number.isFinite(price) ? price : null, lessons };
    if (first) continue;
    const button = { text: "Explore the course", url: `${SITE}/course?id=${encodeURIComponent(c.id)}` };
    const by = c.instructor ? ` by ${c.instructor}` : "";
    if (!prev) {
      const meta = [lessons ? `${lessons} lessons` : "", parseFloat(c.hours) > 0 ? `${parseFloat(c.hours)} hours of video` : ""].filter(Boolean).join(" · ");
      drafts.push({
        kind: "course_new",
        text: `🆕 *New course on Bizgarh*\n\n*${c.title}*${by}\n${meta ? meta + "\n" : ""}\nProcess, risk aur practice ke saath seekho. 👇`,
        photoUrl: courseBanner(c),
        card: { tag: "NEW COURSE", title: c.title, lines: [by.trim(), meta].filter(Boolean), theme: "indigo" },
        button
      });
    } else if (Number.isFinite(price) && prev.price != null && price < prev.price) {
      drafts.push({
        kind: "course_price",
        text: `🔥 *Price drop*\n\n*${c.title}* ab sirf *${rupees(price)}* (pehle ${rupees(prev.price)}).`,
        photoUrl: courseBanner(c),
        card: { tag: "PRICE DROP", title: c.title, lines: [`Ab sirf ${rupees(price)} (pehle ${rupees(prev.price)})`], theme: "sunrise" },
        button: { text: "See the offer", url: button.url }
      });
    } else if (lessons > (prev.lessons || 0)) {
      const added = lessons - (prev.lessons || 0);
      drafts.push({
        kind: "course_lessons",
        text: `📚 *${added} new lesson${added === 1 ? "" : "s"} added*\n\n*${c.title}* me naya content aa gaya hai.`,
        card: { tag: "NEW LESSONS", title: c.title, lines: [`${added} new lesson${added === 1 ? "" : "s"} added`], theme: "violet" },
        button: { text: "Open the course", url: button.url }
      });
    }
  }
  for (const w of upcomingWebinars(web, now)) {
    if (next.webinars[w.id]) continue;
    next.webinars[w.id] = 1;
    if (first) continue;
    const when = w.when || new Date(w.at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" });
    drafts.push({
      kind: "webinar_new",
      text: `🎙️ *Live session*\n\n*${w.title}*${w.by ? `\nHost: ${w.by}` : ""}\n🗓️ ${when}${w.lang ? `\n🗣️ ${w.lang}` : ""}\n\nSeat book kar lo. 👇`,
      card: { tag: "LIVE SESSION", title: w.title, lines: [w.by ? `Host: ${w.by}` : "", when].filter(Boolean), theme: "dusk" },
      button: { text: "Reserve a seat", url: `${SITE}/webinar?id=${encodeURIComponent(w.id)}` }
    });
  }
  return { drafts, next };
}

/* ---------------- queue ---------------- */

async function kvJson(kv, key) {
  try { return JSON.parse((await kv.get(key)) || "null"); } catch { return null; }
}

export async function readQueue(env) {
  const kv = salesKv(env);
  const q = kv ? await kvJson(kv, TG_QUEUE_KEY) : null;
  return q && Array.isArray(q.items) ? q : { version: 1, items: [] };
}

async function saveQueue(env, q) {
  const pending = q.items.filter((i) => i.status === "pending");
  const done = q.items.filter((i) => i.status !== "pending")
    .sort((a, b) => String(b.doneAt || "").localeCompare(String(a.doneAt || "")))
    .slice(0, KEEP_HISTORY);
  q.items = [...pending, ...done];
  await salesKv(env).put(TG_QUEUE_KEY, JSON.stringify(q));
  return q;
}

/** Add whatever drafts are due today, plus site updates. Returns { queue, added }. */
export async function ensureDrafts(env, { now = new Date(), fetchImpl } = {}) {
  const kv = salesKv(env);
  if (!kv) throw Object.assign(new Error("SALES KV binding missing"), { status: 503 });
  const q = await readQueue(env);
  const ist = istParts(now);
  const nowIso = now.toISOString();
  const added = [];
  let changed = false;

  // Old pending drafts expire so the list stays about today.
  const cutoff = istParts(new Date(now.getTime() - PENDING_DAYS * 86400000)).date;
  for (const it of q.items) {
    if (it.status === "pending" && it.date < cutoff) { Object.assign(it, { status: "expired", doneAt: nowIso }); changed = true; }
  }

  const has = (slot) => q.items.some((i) => i.slot === slot && i.date === ist.date);
  const weekday = ist.weekday >= 1 && ist.weekday <= 5;
  let news = null;
  for (const s of SLOTS) {
    if (ist.hour < s.from || (s.weekdays && !weekday) || has(s.slot)) continue;
    let draft = null;
    if (s.slot === "brief" || s.slot === "close") {
      news = news || await fetchNews(fetchImpl);
      const used = q.items.filter((i) => i.date === ist.date && Array.isArray(i.links)).flatMap((i) => i.links);
      const picks = pickHeadlines(news, 5, used);
      if (picks.length >= 2) draft = newsDraft(s.slot, picks, ist);
    } else if (s.slot === "term") draft = termDraft(now);
    else if (s.slot === "lesson") draft = lessonDraft(now);
    if (draft) added.push(draft);
  }

  const [cat, web] = await Promise.all([readCatalogDoc(env).catch(() => null), readWebinarsDoc(env).catch(() => null)]);
  if (cat && cat.ok !== false && web && web.ok !== false) {
    const seen = await kvJson(kv, TG_SEEN_KEY);
    const { drafts, next } = diffSiteUpdates(cat.doc, web.doc, seen, now);
    added.push(...drafts);
    if (JSON.stringify(next) !== JSON.stringify(seen)) await kv.put(TG_SEEN_KEY, JSON.stringify(next));
  }

  for (const d of added) q.items.unshift({ id: newId(d.slot || d.kind), status: "pending", date: ist.date, createdAt: nowIso, ...d });
  if (added.length || changed) await saveQueue(env, q);
  return { queue: q, added: added.length };
}

function findPending(q, id) {
  const it = q.items.find((i) => i.id === id);
  if (!it) return { error: { ok: false, status: 404, error: "Draft not found" } };
  if (it.status !== "pending") return { error: { ok: false, status: 409, error: "This draft was already " + it.status } };
  return { it };
}

/** Approve a draft (optionally edited) and post it. */
export async function approveDraft(env, id, { text, image, useImage = true, actor = "", now = new Date(), fetchImpl } = {}) {
  const q = await readQueue(env);
  const { it, error } = findPending(q, id);
  if (error) return error;
  const finalText = typeof text === "string" ? text.slice(0, 4000) : it.text;
  const res = await sendPost(env, {
    text: finalText,
    image: useImage ? image : "",
    photoUrl: useImage && !image ? it.photoUrl : "",
    button: it.button
  }, fetchImpl);
  if (!res.ok) return { ok: false, status: 502, error: res.error };
  Object.assign(it, { status: "posted", text: finalText, doneAt: now.toISOString(), by: actor, messageId: res.id, withImage: Boolean(useImage && (image || it.photoUrl)) });
  await saveQueue(env, q);
  return { ok: true, item: it };
}

export async function skipDraft(env, id, { actor = "", now = new Date() } = {}) {
  const q = await readQueue(env);
  const { it, error } = findPending(q, id);
  if (error) return error;
  Object.assign(it, { status: "skipped", doneAt: now.toISOString(), by: actor });
  await saveQueue(env, q);
  return { ok: true, item: it };
}

/** The owner's own post from Control (text and/or an image). Pressing Post is the approval. */
export async function postCustom(env, { text, image, actor = "", now = new Date(), fetchImpl } = {}) {
  const res = await sendPost(env, { text: String(text || "").slice(0, 4000), image }, fetchImpl);
  if (!res.ok) return { ok: false, status: 502, error: res.error };
  const q = await readQueue(env);
  const it = { id: newId("custom"), kind: "custom", status: "posted", date: istParts(now).date, createdAt: now.toISOString(), doneAt: now.toISOString(), by: actor, text: String(text || ""), messageId: res.id, withImage: Boolean(image) };
  q.items.push(it);
  await saveQueue(env, q);
  return { ok: true, item: it };
}
