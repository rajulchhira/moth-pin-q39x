/**
 * desk321: regular posting on the Bizgarh Telegram channel (@bizgarh).
 *
 *  - Site updates: a newly published course, a price drop, new lessons, or a new
 *    upcoming webinar is posted once (diffed against a snapshot in SALES KV).
 *  - Morning brief (Mon–Fri, ~8:30 IST): 5 market headlines from ET Markets + Mint,
 *    links only, with "buy/sell/target" tip headlines filtered out.
 *  - Lesson of the day (daily, ~7 PM IST): one short educational post from TG_LESSONS.
 *
 * Posting uses the existing TELEGRAM_BOT_TOKEN; the bot must be an admin of the
 * channel with "Post messages". TELEGRAM_CHANNEL overrides the default "@bizgarh".
 */

import { readCatalogDoc, readWebinarsDoc, salesKv } from "./catalog.js";
import { TG_LESSONS } from "./telegram-lessons.js";

export const SITE = "https://www.bizgarh.com";
export const TG_SEEN_KEY = "tg:channel:seen:v1";
export const TG_LOG_KEY = "tg:channel:log:v1";
const NEWS_FEEDS = [
  "https://economictimes.indiatimes.com/markets/rssfeeds/1977021501.cms",
  "https://www.livemint.com/rss/markets"
];
/** Tip-style headlines go against "process, not tips". */
const TIP_HEADLINE = /\b(buy|sell|target|stocks? to|multibagger|recommend\w*|tips?|picks?|should you|top \d+ stocks)\b/i;
const MAX_UPDATE_POSTS = 3;

function envVal(env, key) {
  const v = env && env[key];
  if (v != null && String(v).trim()) return String(v).trim();
  if (typeof process !== "undefined" && process.env && process.env[key]) return String(process.env[key]).trim();
  return "";
}

export function channelConfig(env) {
  return {
    token: envVal(env, "TELEGRAM_BOT_TOKEN"),
    chat: envVal(env, "TELEGRAM_CHANNEL") || "@bizgarh"
  };
}

export function escHtml(s) {
  return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/** IST clock parts for a Date. */
export function istParts(now) {
  const t = new Date(now.getTime() + 330 * 60 * 1000);
  return {
    date: t.toISOString().slice(0, 10),
    hour: t.getUTCHours() + t.getUTCMinutes() / 60,
    weekday: t.getUTCDay(), // 0 Sun … 6 Sat
    label: t.toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" })
  };
}

/** Send one post. msg = { text, photo?, button? {text,url} }. Returns { ok, error? }. */
export async function sendToChannel(env, msg, fetchImpl) {
  const { token, chat } = channelConfig(env);
  if (!token) return { ok: false, error: "TELEGRAM_BOT_TOKEN missing" };
  const f = fetchImpl || fetch;
  const markup = msg.button ? { inline_keyboard: [[{ text: msg.button.text, url: msg.button.url }]] } : undefined;
  const method = msg.photo ? "sendPhoto" : "sendMessage";
  const body = msg.photo
    ? { chat_id: chat, photo: msg.photo, caption: msg.text, parse_mode: "HTML", reply_markup: markup }
    : { chat_id: chat, text: msg.text, parse_mode: "HTML", disable_web_page_preview: true, reply_markup: markup };
  try {
    let res = await f(`https://api.telegram.org/bot${token}/${method}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body)
    });
    let data = await res.json().catch(() => ({}));
    // A banner Telegram cannot fetch should not lose the post: retry as text.
    if (!data.ok && msg.photo) return sendToChannel(env, { ...msg, photo: "" }, f);
    if (!data.ok) return { ok: false, error: String(data.description || "Telegram error " + res.status) };
    return { ok: true, id: data.result && data.result.message_id };
  } catch (err) {
    return { ok: false, error: String(err && err.message || err) };
  }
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
    const st = String(w.status || "").toLowerCase();
    if (["ended", "draft", "unlisted", "cancelled", "deleted"].includes(st)) return false;
    const at = Date.parse(w.at || "");
    return Number.isFinite(at) && at > now.getTime();
  });
}

/**
 * Compare the live catalog + webinars with the last snapshot.
 * First run only records the snapshot (no flood of old courses).
 */
export function diffSiteUpdates(cat, web, seen, now) {
  // Courses that drop out (unpublished, or a partial save) stay remembered, so they never post twice.
  const next = { init: true, courses: { ...((seen && seen.courses) || {}) }, webinars: { ...((seen && seen.webinars) || {}) } };
  const posts = [];
  const first = !seen || !seen.init;
  for (const c of publishedCourses(cat)) {
    const price = Number(c.price);
    const lessons = Number(c.lessons) || 0;
    next.courses[c.id] = { price: Number.isFinite(price) ? price : null, lessons };
    if (first) continue;
    const prev = seen.courses && seen.courses[c.id];
    const url = `${SITE}/course?id=${encodeURIComponent(c.id)}`;
    const title = escHtml(c.title);
    const by = c.instructor ? ` by ${escHtml(c.instructor)}` : "";
    if (!prev) {
      const meta = [lessons ? `${lessons} lessons` : "", parseFloat(c.hours) > 0 ? `${parseFloat(c.hours)} hours of video` : ""].filter(Boolean).join(" · ");
      posts.push({
        kind: "course_new",
        text: `🆕 <b>New course on Bizgarh</b>\n\n<b>${title}</b>${by}\n${meta ? meta + "\n" : ""}\nProcess, risk aur practice ke saath seekho. 👇`,
        photo: courseBanner(c),
        button: { text: "Explore the course", url }
      });
      continue;
    }
    if (Number.isFinite(price) && prev.price != null && price < prev.price) {
      posts.push({
        kind: "course_price",
        text: `🔥 <b>Price drop</b>\n\n<b>${title}</b> ab sirf <b>${rupees(price)}</b> (pehle ${rupees(prev.price)}).`,
        photo: courseBanner(c),
        button: { text: "See the offer", url }
      });
    } else if (lessons > (prev.lessons || 0)) {
      const added = lessons - (prev.lessons || 0);
      posts.push({
        kind: "course_lessons",
        text: `📚 <b>${added} new lesson${added === 1 ? "" : "s"} added</b>\n\n<b>${title}</b> me naya content aa gaya hai.`,
        button: { text: "Open the course", url }
      });
    }
  }
  for (const w of upcomingWebinars(web, now)) {
    if (next.webinars[w.id]) continue;
    next.webinars[w.id] = 1;
    if (first) continue;
    const when = w.when || new Date(w.at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" });
    posts.push({
      kind: "webinar_new",
      text: `🎙️ <b>Live session</b>\n\n<b>${escHtml(w.title)}</b>${w.by ? `\nHost: ${escHtml(w.by)}` : ""}\n🗓️ ${escHtml(when)}${w.lang ? `\n🗣️ ${escHtml(w.lang)}` : ""}\n\nSeat book kar lo. 👇`,
      button: { text: "Reserve a seat", url: `${SITE}/webinar?id=${encodeURIComponent(w.id)}` }
    });
  }
  return { posts: posts.slice(0, MAX_UPDATE_POSTS), next };
}

/* ---------------- morning brief ---------------- */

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
    const block = m[0];
    const title = decodeXml((block.match(/<title>([\s\S]*?)<\/title>/) || [])[1]);
    const link = decodeXml((block.match(/<link>([\s\S]*?)<\/link>/) || [])[1]);
    if (title && /^https:\/\//.test(link)) items.push({ title, link });
  }
  return items;
}

export function pickHeadlines(lists, max) {
  const out = [];
  const seen = new Set();
  const rows = Math.max(0, ...lists.map((l) => l.length));
  for (let i = 0; i < rows && out.length < max; i += 1) {
    for (const l of lists) {
      const it = l[i];
      if (!it || out.length >= max) continue;
      const key = it.title.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().slice(0, 60);
      if (seen.has(key) || TIP_HEADLINE.test(it.title)) continue;
      seen.add(key);
      out.push(it);
    }
  }
  return out;
}

export async function buildMorningBrief(now, fetchImpl) {
  const f = fetchImpl || fetch;
  const lists = await Promise.all(NEWS_FEEDS.map((u) => f(u, { headers: { "User-Agent": "Mozilla/5.0 BizgarhBot" } })
    .then((r) => (r.ok ? r.text() : ""))
    .then(parseRss)
    .catch(() => [])));
  const picks = pickHeadlines(lists, 5);
  if (picks.length < 2) return null;
  const day = istParts(now).label;
  const lines = picks.map((p, i) => `${i + 1}. <a href="${escHtml(p.link)}">${escHtml(p.title)}</a>`);
  return {
    kind: "brief",
    text: `☀️ <b>Market Morning Brief · ${escHtml(day)}</b>\n\n${lines.join("\n\n")}\n\n<i>Sirf news hai, buy/sell advice nahi. Apna plan aur stop-loss follow karo.</i>`,
    button: { text: "Learn trading on Bizgarh", url: `${SITE}/courses` }
  };
}

/* ---------------- lesson of the day ---------------- */

export function lessonFor(now) {
  const day = Math.floor((now.getTime() + 330 * 60 * 1000) / 86400000);
  const l = TG_LESSONS[day % TG_LESSONS.length];
  return {
    kind: "lesson",
    text: `📘 <b>Aaj ka trading lesson</b>\n\n<b>${escHtml(l.title)}</b>\n\n${escHtml(l.body)}\n\n#Bizgarh #TradingLesson`,
    button: { text: "More on Bizgarh", url: `${SITE}/courses` }
  };
}

/* ---------------- runner ---------------- */

async function kvJson(kv, key) {
  try { return JSON.parse((await kv.get(key)) || "null"); } catch { return null; }
}

/**
 * One pass: site updates, then the morning brief / lesson if their IST window is open
 * and they have not gone out today. dry=true builds posts without sending or saving.
 */
export async function runChannelTick(env, { now = new Date(), dry = false, only = "", fetchImpl } = {}) {
  const kv = salesKv(env);
  if (!kv) return { ok: false, error: "SALES KV binding missing" };
  const ist = istParts(now);
  const report = { ok: true, dry, date: ist.date, sent: [], skipped: [], errors: [] };
  const log = (await kvJson(kv, TG_LOG_KEY)) || {};
  const logBefore = JSON.stringify(log);

  const send = async (msg, mark) => {
    if (dry) { report.sent.push({ kind: msg.kind, text: msg.text, photo: msg.photo || "", button: msg.button || null }); return true; }
    const res = await sendToChannel(env, msg, fetchImpl);
    if (!res.ok) { report.errors.push({ kind: msg.kind, error: res.error }); return false; }
    report.sent.push({ kind: msg.kind, id: res.id });
    if (mark) log[mark] = ist.date;
    return true;
  };

  if (!only || only === "updates") {
    const [cat, web] = await Promise.all([readCatalogDoc(env).catch(() => null), readWebinarsDoc(env).catch(() => null)]);
    if (cat && cat.ok !== false && web && web.ok !== false) {
      const seen = await kvJson(kv, TG_SEEN_KEY);
      const { posts, next } = diffSiteUpdates(cat.doc, web.doc, seen, now);
      // Save first so a second save a moment later does not post the same update again;
      // put the old snapshot back if a post failed, so it is retried next tick.
      if (!dry) await kv.put(TG_SEEN_KEY, JSON.stringify(next));
      let allOk = true;
      for (const p of posts) allOk = (await send(p)) && allOk;
      if (!dry && !allOk && seen) await kv.put(TG_SEEN_KEY, JSON.stringify(seen));
      if (!seen) report.skipped.push("updates: first run, snapshot saved");
    } else {
      report.skipped.push("updates: catalog unavailable");
    }
  }

  const weekday = ist.weekday >= 1 && ist.weekday <= 5;
  if (!only || only === "brief") {
    const due = (dry && only === "brief") || (weekday && ist.hour >= 8 && ist.hour < 11.5);
    if (!due) report.skipped.push("brief: outside 8:00–11:30 IST on a weekday");
    else if (log.brief === ist.date && !dry) report.skipped.push("brief: already posted today");
    else {
      const brief = await buildMorningBrief(now, fetchImpl);
      if (brief) await send(brief, "brief");
      else report.errors.push({ kind: "brief", error: "news feeds unavailable" });
    }
  }
  if (!only || only === "lesson") {
    const due = (dry && only === "lesson") || (ist.hour >= 18 && ist.hour < 22);
    if (!due) report.skipped.push("lesson: outside 6–10 PM IST");
    else if (log.lesson === ist.date && !dry) report.skipped.push("lesson: already posted today");
    else await send(lessonFor(now), "lesson");
  }

  if (!dry && JSON.stringify(log) !== logBefore) await kv.put(TG_LOG_KEY, JSON.stringify(log));
  report.ok = !report.errors.length;
  return report;
}
