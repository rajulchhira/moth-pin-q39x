/**
 * GET  /api/catalog/courses — public read of shared course catalog (KV).
 * PUT  /api/catalog/courses — control/staff write (same auth style as social APIs).
 */

import { pagesHandler } from "../../_shared/adapt.js";
import { runChannelTick } from "../../_shared/telegram-channel.js";
import {
  parseJsonBody,
  resolveSocialActor,
  socialCors,
  socialJson
} from "../../_shared/social-auth.js";
import { emptyCatalogDoc, readCatalogDoc, writeCatalogDoc } from "../../_shared/catalog.js";

function assertCatalogWrite(actor) {
  if (!actor || !actor.email) {
    const err = new Error("Sign in as staff to update the catalog");
    err.status = 401;
    err.code = "unauthorized";
    throw err;
  }
}

async function handler(event) {
  const origin = String((event.headers || {}).origin || (event.headers || {}).Origin || "");
  if (event.httpMethod === "OPTIONS") {
    return { statusCode: 204, headers: socialCors(origin), body: "" };
  }

  try {
    if (event.httpMethod === "GET") {
      const { ok, missing, doc, error } = await readCatalogDoc(event.env);
      if (!ok && missing === "kv") {
        return socialJson(event, { ok: false, error: "SALES KV binding missing", code: "kv_missing", ...emptyCatalogDoc() }, 503);
      }
      return socialJson(event, {
        ok: true,
        source: missing === "empty" ? "empty" : "kv",
        parseError: error || null,
        version: doc.version,
        updatedAt: doc.updatedAt,
        updatedBy: doc.updatedBy,
        edits: doc.edits || {},
        extras: doc.extras || [],
        hidden: doc.hidden || [],
        videos: doc.videos || {},
        syllabus: doc.syllabus || {},
        rooms: doc.rooms || {}
      });
    }

    if (event.httpMethod === "PUT" || event.httpMethod === "POST" || event.httpMethod === "PATCH") {
      const body = parseJsonBody(event);
      const actor = resolveSocialActor(event, body);
      assertCatalogWrite(actor);
      const doc = await writeCatalogDoc(event.env, body, actor.email);
      // desk321: post a new course / price drop / new webinar to the Telegram channel.
      if (typeof event.waitUntil === "function") event.waitUntil(runChannelTick(event.env, { only: "updates" }).catch(() => {}));
      return socialJson(event, {
        ok: true,
        version: doc.version,
        updatedAt: doc.updatedAt,
        updatedBy: doc.updatedBy,
        edits: doc.edits,
        extras: doc.extras,
        hidden: doc.hidden,
        videos: doc.videos,
        syllabus: doc.syllabus,
        rooms: doc.rooms
      });
    }

    return socialJson(event, { ok: false, error: "Method not allowed", code: "method" }, 405);
  } catch (err) {
    return socialJson(event, {
      ok: false,
      error: err.message || "error",
      code: err.code || ""
    }, err.status || 500);
  }
}

export const onRequest = pagesHandler(handler);
