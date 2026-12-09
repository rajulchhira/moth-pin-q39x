/**
 * POST /api/telegram/tick        → one posting pass for the @bizgarh channel (desk321)
 * GET  /api/telegram/tick?dry=1  → preview what would be posted now (nothing is sent)
 * GET  /api/telegram/tick?dry=1&only=brief|lesson|updates → preview one kind
 *
 * Called by .github/workflows/telegram-channel.yml (8:30 / 9:10 and 18:30 / 19:10 IST)
 * and after every course / webinar save. Safe to call publicly: each daily post goes
 * out once per IST day and each site update once, and calls are throttled.
 */
import { injectEnv } from "../../_shared/adapt.js";
import { runChannelTick } from "../../_shared/telegram-channel.js";

const THROTTLE_SECONDS = 60;

function json(body, status) {
  return new Response(JSON.stringify(body, null, 2), {
    status: status || 200,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }
  });
}

export async function onRequest(context) {
  injectEnv(context.env);
  const { request, env } = context;
  const url = new URL(request.url);
  const dry = url.searchParams.get("dry") === "1";
  if (!dry && request.method !== "POST") return json({ ok: false, error: "POST to run, or GET ?dry=1 to preview" }, 405);
  const only = ["brief", "lesson", "updates"].includes(url.searchParams.get("only")) ? url.searchParams.get("only") : "";

  if (!dry) {
    const cache = typeof caches !== "undefined" && caches.default ? caches.default : null;
    const key = new Request("https://www.bizgarh.com/__tg_tick_throttle");
    if (cache) {
      if (await cache.match(key).catch(() => null)) return json({ ok: true, throttled: true });
      await cache.put(key, new Response("1", { headers: { "Cache-Control": `max-age=${THROTTLE_SECONDS}` } })).catch(() => {});
    }
  }

  const report = await runChannelTick(env, { dry, only }).catch((err) => ({ ok: false, error: String(err && err.message || err) }));
  return json(report, report.ok ? 200 : 502);
}
