/**
 * GET /api/catalog/version — a short text that changes whenever Control saves courses, instructors,
 * staff or webinars. The app asks for it often and loads the full lists only when it changed.
 */
import {
  CATALOG_KV_KEY,
  INSTRUCTORS_KV_KEY,
  STAFF_KV_KEY,
  WEBINARS_KV_KEY,
  salesKv
} from "../../_shared/catalog.js";

const KEYS = [CATALOG_KV_KEY, INSTRUCTORS_KV_KEY, STAFF_KV_KEY, WEBINARS_KV_KEY];
const KEEP_SECONDS = 20; // one storage read per place for every app that asks in this time

const reply = (status, body, keep) => new Response(JSON.stringify(body), {
  status,
  headers: {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": keep ? `public, max-age=${KEEP_SECONDS}` : "no-store"
  }
});

export async function onRequestGet({ request, env, waitUntil }) {
  const kv = salesKv(env);
  if (!kv) return reply(503, { ok: false, code: "kv_missing" });
  const cache = typeof caches !== "undefined" ? caches.default : null;
  const key = new Request(new URL("/api/catalog/version", request.url).href);
  try {
    const kept = cache && await cache.match(key);
    if (kept) return kept;
    const docs = await Promise.all(KEYS.map((k) => kv.get(k)));
    const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(docs.map((d) => d || "").join("\n")));
    const version = Array.from(new Uint8Array(hash).slice(0, 8), (b) => b.toString(16).padStart(2, "0")).join("");
    const res = reply(200, { ok: true, version }, true);
    if (cache) waitUntil(cache.put(key, res.clone()));
    return res;
  } catch {
    return reply(500, { ok: false, code: "version" });
  }
}
