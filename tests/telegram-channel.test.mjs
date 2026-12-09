/** desk321: regular posting on the Bizgarh Telegram channel. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { CATALOG_KV_KEY, WEBINARS_KV_KEY } from "../functions/_shared/catalog.js";
import {
  diffSiteUpdates, parseRss, pickHeadlines, lessonFor, runChannelTick, TG_SEEN_KEY, istParts
} from "../functions/_shared/telegram-channel.js";
import { TG_LESSONS } from "../functions/_shared/telegram-lessons.js";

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

function makeEnv(cat, webinars = []) {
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

function fakeFetch(sent) {
  return async (url, init) => {
    if (String(url).startsWith("https://api.telegram.org/")) {
      sent.push({ method: String(url).split("/").pop(), body: JSON.parse(init.body) });
      return new Response(JSON.stringify({ ok: true, result: { message_id: sent.length } }));
    }
    if (String(url).includes("economictimes")) {
      return new Response(RSS([
        ["Sensex opens flat as investors await Fed", "https://economictimes.indiatimes.com/a"],
        ["Market Trading Guide: 4 stocks to buy on Thursday", "https://economictimes.indiatimes.com/b"],
        ["Rupee steady against dollar", "https://economictimes.indiatimes.com/c"]
      ]));
    }
    return new Response(RSS([
      ["Oil falls on larger US crude build", "https://www.livemint.com/x"],
      ["Nifty 50 & bank stocks: what changed this week", "https://www.livemint.com/y"]
    ]));
  };
}

// 2026-12-10 is a Thursday. 03:10 UTC = 08:40 IST, 13:10 UTC = 18:40 IST.
const MORNING = new Date("2026-12-10T03:10:00Z");
const EVENING = new Date("2026-12-10T13:10:00Z");
const NOON = new Date("2026-12-10T07:00:00Z");

test("first run only saves the snapshot; later a new course, price drop and webinar each post once", () => {
  const now = NOON;
  const first = diffSiteUpdates(catalog(), { webinars: [] }, null, now);
  assert.equal(first.posts.length, 0);
  assert.ok(first.next.courses.slingshot);
  assert.equal(first.next.courses.draft1, undefined, "unpublished course is not tracked");

  const cat2 = catalog({ c2: { title: "Options <Basics>", price: 999, lessons: 4, banner: "data:image/png;base64,AAAA" } });
  cat2.edits.slingshot.price = 399;
  const web = { webinars: [{ id: "web1", title: "Risk masterclass", by: "Rehan Khan", at: "2026-12-20T14:30:00Z", when: "20 Dec, 8 PM" }] };
  const second = diffSiteUpdates(cat2, web, first.next, now);
  const kinds = second.posts.map((p) => p.kind).sort();
  assert.deepEqual(kinds, ["course_new", "course_price", "webinar_new"]);
  const fresh = second.posts.find((p) => p.kind === "course_new");
  assert.match(fresh.text, /Options &lt;Basics&gt;/, "titles are HTML-escaped");
  assert.equal(fresh.button.url, "https://www.bizgarh.com/course?id=c2");
  assert.equal(fresh.photo, "https://www.bizgarh.com/api/creator-page?slug=bizgarh&asset=banner&course=c2");
  assert.match(second.posts.find((p) => p.kind === "course_price").text, /₹399.*₹449/s);

  const third = diffSiteUpdates(cat2, web, second.next, now);
  assert.equal(third.posts.length, 0, "nothing posts twice");

  // A course that vanishes in a partial save and comes back is not "new" again.
  const partial = JSON.parse(JSON.stringify(cat2));
  delete partial.edits.c2;
  const gone = diffSiteUpdates(partial, web, second.next, now);
  const back = diffSiteUpdates(cat2, web, gone.next, now);
  assert.equal(back.posts.length, 0);
});

test("ended or past webinars never post", () => {
  const seen = diffSiteUpdates(catalog(), { webinars: [] }, null, NOON).next;
  const web = { webinars: [
    { id: "old", title: "Past", at: "2026-12-01T10:00:00Z" },
    { id: "done", title: "Ended", status: "ended", at: "2026-12-30T10:00:00Z" }
  ] };
  assert.equal(diffSiteUpdates(catalog(), web, seen, NOON).posts.length, 0);
});

test("morning brief drops buy/sell tip headlines and duplicates", () => {
  const a = parseRss(RSS([["Stocks to buy today", "https://x.in/1"], ["Sensex flat", "https://x.in/2"], ["Bad link", "javascript:alert(1)"]]));
  assert.deepEqual(a.map((i) => i.title), ["Stocks to buy today", "Sensex flat"]);
  const picks = pickHeadlines([a, [{ title: "Sensex flat!", link: "https://y.in/2" }, { title: "Rupee steady", link: "https://y.in/3" }]], 5);
  assert.deepEqual(picks.map((p) => p.title), ["Sensex flat!", "Rupee steady"]);
});

test("lesson of the day rotates through the bank, one per IST day", () => {
  assert.ok(TG_LESSONS.length >= 30);
  for (const l of TG_LESSONS) {
    assert.ok(l.title && l.body.length > 60 && l.body.length < 600, l.title);
    assert.doesNotMatch(l.body + l.title, /guaranteed|100% profit|sure ?shot (profit|call)/i);
  }
  const a = lessonFor(new Date("2026-12-10T13:00:00Z"));
  const b = lessonFor(new Date("2026-12-10T17:00:00Z"));
  const c = lessonFor(new Date("2026-12-11T13:00:00Z"));
  assert.equal(a.text, b.text);
  assert.notEqual(a.text, c.text);
  assert.equal(istParts(new Date("2026-12-10T19:00:00Z")).date, "2026-12-11", "IST date rolls over at 18:30 UTC");
});

test("tick: brief in the morning window, lesson in the evening, each once a day", async () => {
  const { env } = makeEnv(catalog());
  const sent = [];
  const f = fakeFetch(sent);

  const m1 = await runChannelTick(env, { now: MORNING, fetchImpl: f });
  assert.equal(m1.ok, true);
  assert.deepEqual(m1.sent.map((s) => s.kind), ["brief"]);
  const brief = sent[0].body;
  assert.equal(brief.chat_id, "@bizgarh");
  assert.equal(brief.parse_mode, "HTML");
  assert.doesNotMatch(brief.text, /stocks to buy/i);
  assert.match(brief.text, /Sensex opens flat/);
  assert.match(brief.text, /Nifty 50 &amp; bank stocks/);

  const m2 = await runChannelTick(env, { now: new Date(MORNING.getTime() + 40 * 60000), fetchImpl: f });
  assert.equal(m2.sent.length, 0);
  assert.ok(m2.skipped.includes("brief: already posted today"));

  const e1 = await runChannelTick(env, { now: EVENING, fetchImpl: f });
  assert.deepEqual(e1.sent.map((s) => s.kind), ["lesson"]);
  const e2 = await runChannelTick(env, { now: EVENING, fetchImpl: f });
  assert.equal(e2.sent.length, 0);
  assert.equal(sent.length, 2);
});

test("tick: no brief on weekends; dry run sends nothing and saves nothing", async () => {
  const { env, store } = makeEnv(catalog());
  const sent = [];
  const sat = new Date("2026-12-12T03:10:00Z");
  const r = await runChannelTick(env, { now: sat, fetchImpl: fakeFetch(sent) });
  assert.equal(r.sent.length, 0);
  const dry = await runChannelTick(env, { now: NOON, dry: true, only: "lesson", fetchImpl: fakeFetch(sent) });
  assert.equal(dry.sent[0].kind, "lesson");
  assert.equal(sent.length, 0);
  assert.ok(store.has(TG_SEEN_KEY), "the non-dry run saved the first snapshot");
});

test("tick: a failed post is retried on the next tick", async () => {
  const { env, store } = makeEnv(catalog());
  await runChannelTick(env, { now: NOON, fetchImpl: fakeFetch([]) }); // seeds snapshot
  store.set(CATALOG_KV_KEY, JSON.stringify(catalog({ c9: { title: "New one", price: 10 } })));
  const failing = async (url) => (String(url).includes("telegram")
    ? new Response(JSON.stringify({ ok: false, description: "Bad Request: chat not found" }))
    : new Response(""));
  const bad = await runChannelTick(env, { now: NOON, only: "updates", fetchImpl: failing });
  assert.equal(bad.ok, false);
  assert.match(bad.errors[0].error, /chat not found/);
  const sent = [];
  const good = await runChannelTick(env, { now: NOON, only: "updates", fetchImpl: fakeFetch(sent) });
  assert.deepEqual(good.sent.map((s) => s.kind), ["course_new"]);
  assert.equal(sent[0].method, "sendMessage", "a course without a banner posts as text");
});

test("wiring: endpoint, save hooks and the schedule", () => {
  const tick = read("functions/api/telegram/tick.js");
  assert.match(tick, /request\.method !== "POST"/);
  assert.match(tick, /THROTTLE_SECONDS = 60/);
  for (const f of ["functions/api/catalog/courses.js", "functions/api/catalog/webinars.js"]) {
    assert.match(read(f), /event\.waitUntil\(runChannelTick\(event\.env, \{ only: "updates" \}\)/, f);
  }
  const wf = read(".github/workflows/telegram-channel.yml");
  assert.match(wf, /cron: "0 3 \* \* 1-5"/);
  assert.match(wf, /cron: "0 13 \* \* \*"/);
  assert.match(wf, /-X POST --max-time 60 https:\/\/www\.bizgarh\.com\/api\/telegram\/tick/);
});
