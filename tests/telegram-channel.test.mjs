/** desk321: Bizgarh Telegram channel — drafts the owner approves in Control. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { CATALOG_KV_KEY, WEBINARS_KV_KEY } from "../functions/_shared/catalog.js";
import {
  approveDraft, checkBot, diffSiteUpdates, ensureDrafts, istParts, lessonDraft, liteToHtml, parseRss, pickHeadlines,
  postCustom, readQueue, sendPost, skipDraft, termDraft, visibleLength
} from "../functions/_shared/telegram-channel.js";
import { TG_LESSONS } from "../functions/_shared/telegram-lessons.js";
import { TG_TERMS } from "../functions/_shared/telegram-terms.js";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf8");

function catalog(extra = {}) {
  return {
    version: 1,
    edits: {
      slingshot: { title: "Slingshot", instructor: "Rehan Khan", price: 449, lessons: 6, hours: "5.0" },
      draft1: { title: "Secret draft", price: 99, unpublished: true },
      ...extra
    },
    extras: [],
    hidden: []
  };
}

function makeEnv(cat = catalog(), webinars = []) {
  const store = new Map([
    [CATALOG_KV_KEY, JSON.stringify(cat)],
    [WEBINARS_KV_KEY, JSON.stringify({ version: 1, webinars, deleted: [], rooms: {} })]
  ]);
  return {
    store,
    env: {
      TELEGRAM_BOT_TOKEN: "test-token",
      SALES: { get: async (k) => store.get(k) ?? null, put: async (k, v) => { store.set(k, String(v)); } }
    }
  };
}

const RSS = (items) => `<rss><channel><title>Feed</title>${items.map(([t, l]) => `<item><title><![CDATA[${t}]]></title><link>${l}</link></item>`).join("")}</channel></rss>`;

function fakeFetch(sent, { fail } = {}) {
  return async (url, init) => {
    const u = String(url);
    if (u.startsWith("https://api.telegram.org/")) {
      const method = u.split("/").pop();
      const body = init.body instanceof FormData ? Object.fromEntries(init.body.entries()) : JSON.parse(init.body);
      sent.push({ method, body });
      if (fail) return new Response(JSON.stringify({ ok: false, description: fail }));
      return new Response(JSON.stringify({ ok: true, result: { message_id: sent.length } }));
    }
    if (u.includes("economictimes")) {
      return new Response(RSS([
        ["Sensex opens flat as investors await Fed", "https://economictimes.indiatimes.com/a"],
        ["Market Trading Guide: 4 stocks to buy on Thursday", "https://economictimes.indiatimes.com/b"],
        ["Rupee steady against dollar", "https://economictimes.indiatimes.com/c"],
        ["Metal index ends higher", "https://economictimes.indiatimes.com/d"],
        ["IT shares gain in late trade", "https://economictimes.indiatimes.com/e"],
        ["Auto sales data due today", "https://economictimes.indiatimes.com/f"]
      ]));
    }
    return new Response(RSS([
      ["Oil falls on larger US crude build", "https://www.livemint.com/x"],
      ["Nifty 50 & bank stocks: what changed this week", "https://www.livemint.com/y"],
      ["Gold slips as dollar firms", "https://www.livemint.com/z"],
      ["Bond yields ease ahead of auction", "https://www.livemint.com/w"],
      ["Pharma index outperforms", "https://www.livemint.com/v"]
    ]));
  };
}

// 2026-12-10 is a Thursday (IST). UTC + 5:30 = IST.
const at = (istHHMM, day = "2026-12-10") => new Date(new Date(`${day}T${istHHMM}:00Z`).getTime() - 330 * 60000);

test("markup: *bold*, _italic_ and [links] become Telegram HTML; the rest is escaped", () => {
  const html = liteToHtml("*Price drop* for <Options> & more\n_note_\n[Read](https://x.in/a_b?c=1) 2*3");
  assert.equal(html, '<b>Price drop</b> for &lt;Options&gt; &amp; more\n<i>note</i>\n<a href="https://x.in/a_b?c=1">Read</a> 2*3');
  assert.equal(visibleLength('<b>ab</b> &amp; <a href="https://x">cd</a>'), 7);
});

test("drafts appear through the day: 4 on a weekday, 2 on a weekend, never twice", async () => {
  const { env } = makeEnv();
  const f = fakeFetch([]);
  let r = await ensureDrafts(env, { now: at("06:30"), fetchImpl: f });
  assert.equal(r.queue.items.filter((i) => i.slot).length, 0, "nothing before 7 AM");
  r = await ensureDrafts(env, { now: at("07:05"), fetchImpl: f });
  assert.deepEqual(r.queue.items.filter((i) => i.slot).map((i) => i.slot), ["brief"]);
  r = await ensureDrafts(env, { now: at("20:00"), fetchImpl: f });
  const slots = r.queue.items.filter((i) => i.slot).map((i) => i.slot).sort();
  assert.deepEqual(slots, ["brief", "close", "lesson", "term"]);
  r = await ensureDrafts(env, { now: at("21:00"), fetchImpl: f });
  assert.equal(r.added, 0);
  assert.ok(r.queue.items.every((i) => i.status === "pending"), "nothing is posted without approval");

  const brief = r.queue.items.find((i) => i.slot === "brief");
  const close = r.queue.items.find((i) => i.slot === "close");
  assert.doesNotMatch(brief.text, /stocks to buy/i);
  assert.equal(brief.card.tag, "MARKET MORNING BRIEF");
  assert.ok(brief.card.lines.length >= 2);
  assert.ok(close.links.every((l) => !brief.links.includes(l)), "closing update uses new headlines");

  const wk = makeEnv();
  const w = await ensureDrafts(wk.env, { now: at("20:00", "2026-12-12"), fetchImpl: f });
  assert.deepEqual(w.queue.items.filter((i) => i.slot).map((i) => i.slot).sort(), ["lesson", "term"]);
});

test("old pending drafts expire after 3 days", async () => {
  const { env } = makeEnv();
  const f = fakeFetch([]);
  await ensureDrafts(env, { now: at("20:00", "2026-12-06"), fetchImpl: f });
  const r = await ensureDrafts(env, { now: at("08:00", "2026-12-10"), fetchImpl: f });
  assert.ok(r.queue.items.filter((i) => i.date === "2026-12-06").every((i) => i.status === "expired"));
});

test("site updates: first visit only remembers; new course, price drop and webinar become drafts once", () => {
  const now = at("12:00");
  const first = diffSiteUpdates(catalog(), { webinars: [] }, null, now);
  assert.equal(first.drafts.length, 0);
  assert.equal(first.next.courses.draft1, undefined, "unpublished course is not tracked");

  const cat2 = catalog({ c2: { title: "Options Basics", price: 999, lessons: 4, banner: "data:image/png;base64,AAAA" } });
  cat2.edits.slingshot.price = 399;
  const web = { webinars: [{ id: "web1", title: "Risk masterclass", by: "Rehan Khan", at: "2026-12-20T14:30:00Z", when: "20 Dec, 8 PM" }] };
  const second = diffSiteUpdates(cat2, web, first.next, now);
  assert.deepEqual(second.drafts.map((d) => d.kind).sort(), ["course_new", "course_price", "webinar_new"]);
  const fresh = second.drafts.find((d) => d.kind === "course_new");
  assert.equal(fresh.button.url, "https://www.bizgarh.com/course?id=c2");
  assert.equal(fresh.photoUrl, "https://www.bizgarh.com/api/creator-page?slug=bizgarh&asset=banner&course=c2");
  assert.match(second.drafts.find((d) => d.kind === "course_price").text, /₹399.*₹449/s);

  assert.equal(diffSiteUpdates(cat2, web, second.next, now).drafts.length, 0);
  const partial = JSON.parse(JSON.stringify(cat2));
  delete partial.edits.c2;
  const gone = diffSiteUpdates(partial, web, second.next, now);
  assert.equal(diffSiteUpdates(cat2, web, gone.next, now).drafts.length, 0, "a course that blinks out is not new again");

  const pastWeb = { webinars: [{ id: "old", title: "Past", at: "2026-12-01T10:00:00Z" }, { id: "done", title: "Ended", status: "ended", at: "2026-12-30T10:00:00Z" }] };
  assert.equal(diffSiteUpdates(cat2, pastWeb, second.next, now).drafts.length, 0);
});

test("approve posts the edited text with the canvas image; skip and repeats are refused", async () => {
  const { env } = makeEnv();
  const sent = [];
  const f = fakeFetch(sent);
  const { queue } = await ensureDrafts(env, { now: at("12:00"), fetchImpl: f });
  const term = queue.items.find((i) => i.slot === "term");
  const brief = queue.items.find((i) => i.slot === "brief");
  const png = "data:image/jpeg;base64," + Buffer.from("fake-jpeg").toString("base64");

  const ok = await approveDraft(env, term.id, { text: "*Edited* term", image: png, actor: "owner@bizgarh.com", fetchImpl: f });
  assert.equal(ok.ok, true);
  assert.equal(sent[0].method, "sendPhoto");
  assert.equal(sent[0].body.chat_id, "@bizgarh");
  assert.equal(sent[0].body.caption, "<b>Edited</b> term");
  assert.ok(sent[0].body.photo instanceof Blob);
  assert.match(sent[0].body.reply_markup, /Learn on Bizgarh/);

  const again = await approveDraft(env, term.id, { fetchImpl: f });
  assert.equal(again.status, 409);
  assert.equal((await skipDraft(env, brief.id)).ok, true);
  assert.equal((await approveDraft(env, brief.id, { fetchImpl: f })).status, 409);
  assert.equal(sent.length, 1);

  const q = await readQueue(env);
  assert.equal(q.items.find((i) => i.id === term.id).status, "posted");
  assert.equal(q.items.find((i) => i.id === brief.id).status, "skipped");
});

test("text-only approval, long captions split, Telegram errors keep the draft pending", async () => {
  const { env } = makeEnv();
  const { queue } = await ensureDrafts(env, { now: at("18:00"), fetchImpl: fakeFetch([]) });
  const lesson = queue.items.find((i) => i.slot === "lesson");

  const bad = await approveDraft(env, lesson.id, { useImage: false, fetchImpl: fakeFetch([], { fail: "Bad Request: chat not found" }) });
  assert.equal(bad.ok, false);
  assert.match(bad.error, /chat not found/);
  assert.equal((await readQueue(env)).items.find((i) => i.id === lesson.id).status, "pending");

  const sent = [];
  assert.equal((await approveDraft(env, lesson.id, { useImage: false, fetchImpl: fakeFetch(sent) })).ok, true);
  assert.equal(sent[0].method, "sendMessage");

  const long = [];
  const png = "data:image/png;base64," + Buffer.from("x").toString("base64");
  await sendPost(env, { text: "a".repeat(1200), image: png }, fakeFetch(long));
  assert.deepEqual(long.map((s) => s.method), ["sendPhoto", "sendMessage"]);
  assert.equal(long[0].body.caption, undefined);
});

test("the owner's own post goes out text-only or with an uploaded image", async () => {
  const { env } = makeEnv();
  const sent = [];
  const r = await postCustom(env, { text: "Holiday tomorrow, market band.", actor: "owner@bizgarh.com", fetchImpl: fakeFetch(sent) });
  assert.equal(r.ok, true);
  assert.equal(sent[0].method, "sendMessage");
  assert.equal((await postCustom(env, { text: "", fetchImpl: fakeFetch(sent) })).ok, false);
  assert.equal((await readQueue(env)).items.find((i) => i.kind === "custom").status, "posted");
  const noToken = await sendPost({ SALES: env.SALES }, { text: "hi" }, fakeFetch([]));
  assert.match(noToken.error, /TELEGRAM_BOT_TOKEN/);
});

test("lesson and term banks rotate one per IST day and stay educational", () => {
  assert.ok(TG_LESSONS.length >= 30 && TG_TERMS.length >= 30);
  for (const l of [...TG_LESSONS.map((x) => x.title + x.body), ...TG_TERMS.map((x) => x.term + x.meaning)]) {
    assert.doesNotMatch(l, /guaranteed|100% profit|sure ?shot (profit|call)/i);
  }
  assert.equal(lessonDraft(at("17:00")).text, lessonDraft(at("23:00")).text);
  assert.notEqual(lessonDraft(at("17:00")).text, lessonDraft(at("17:00", "2026-12-11")).text);
  assert.notEqual(termDraft(at("11:00")).card.title, termDraft(at("11:00", "2026-12-11")).card.title);
  assert.equal(istParts(new Date("2026-12-10T19:00:00Z")).date, "2026-12-11");
  const picks = pickHeadlines([parseRss(RSS([["Top 5 stocks to buy", "https://a.in/1"], ["Sensex flat", "https://a.in/2"]])), [{ title: "Sensex flat!", link: "https://b.in/2" }]], 5);
  assert.deepEqual(picks.map((p) => p.title), ["Sensex flat!"], "tip headline dropped, near-duplicate merged");
});

test("Control wiring: owner-only API, Telegram page and no auto-posting", () => {
  const api = read("functions/api/telegram/queue.js");
  assert.match(api, /assertMutate\(actor\)/);
  assert.match(api, /action === "approve"/);
  assert.ok(!fs.existsSync(path.join(ROOT, "functions/api/telegram/tick.js")), "no public posting endpoint");
  assert.ok(!fs.existsSync(path.join(ROOT, ".github/workflows/telegram-channel.yml")), "no scheduled auto-posting");
  for (const f of ["functions/api/catalog/courses.js", "functions/api/catalog/webinars.js"]) assert.doesNotMatch(read(f), /telegram/i, f);
  const app = read("js/admin-app.js");
  assert.match(app, /\{ id: "telegram", label: "Telegram", owner: true \}/);
  assert.match(app, /TelegramDesk\.viewHTML\(\)/);
  const html = read("control.html");
  assert.match(html, /"\/js\/admin-telegram\.js\?v=desk322",\s*"\/js\/admin-app\.js\?v=desk321"/);
  const desk = read("js/admin-telegram.js");
  assert.match(desk, /Approve &amp; post/);
  assert.match(desk, /toDataURL\("image\/jpeg", 0\.92\)/);
  assert.match(desk, /window\.confirm\("Post this to "/);
  assert.match(read("css/control-desk.css"), /desk321: Control → Telegram approval desk/);
});

test("bot check is read-only and says whether the bot can post (desk322)", async () => {
  const calls = [];
  const tg = (member) => async (url, init) => {
    const method = String(url).split("/").pop();
    calls.push(method);
    if (method === "getMe") return new Response(JSON.stringify({ ok: true, result: { id: 42, username: "BizgarhBot" } }));
    if (method === "getChatMember") {
      assert.deepEqual(JSON.parse(init.body), { chat_id: "@bizgarh", user_id: 42 });
      return new Response(JSON.stringify(member));
    }
    throw new Error("unexpected " + method);
  };
  const env = { TELEGRAM_BOT_TOKEN: "t" };
  const ok = await checkBot(env, tg({ ok: true, result: { status: "administrator", can_post_messages: true } }));
  assert.deepEqual(ok, { ok: true, bot: "@BizgarhBot", admin: true, canPost: true, error: "" });
  const member = await checkBot(env, tg({ ok: true, result: { status: "member" } }));
  assert.equal(member.ok, false);
  assert.match(member.error, /not an admin of @bizgarh/);
  const noPost = await checkBot(env, tg({ ok: true, result: { status: "administrator", can_post_messages: false } }));
  assert.match(noPost.error, /cannot post messages/);
  const missing = await checkBot(env, tg({ ok: false, description: "Bad Request: chat not found" }));
  assert.match(missing.error, /chat not found/);
  assert.ok(calls.every((m) => m === "getMe" || m === "getChatMember"), "never sends a message");
  assert.match(read("js/admin-telegram.js"), /is connected and can post to/);
});
