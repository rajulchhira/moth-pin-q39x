/**
 * GET  /api/catalog/leads — shared CRM leads (staff only).
 * PUT  /api/catalog/leads — merge-write from Control / Creator CRM.
 *
 * Carries phone numbers so Control Students Mobile can fall back to CRM
 * when auth_user has no phone (Google / OTP learners).
 */

import { pagesHandler } from "../../_shared/adapt.js";
import {
  parseJsonBody,
  resolveSocialActor,
  socialCors,
  socialJson
} from "../../_shared/social-auth.js";
import {
  emptyLeadsDoc,
  mergeWriteLeadsDoc,
  readLeadsDoc
} from "../../_shared/leads.js";

function assertStaff(actor) {
  if (!actor || !actor.email) {
    const err = new Error("Sign in as staff to sync leads");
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
      const actor = resolveSocialActor(event, {});
      assertStaff(actor);
      const { ok, missing, doc, error } = await readLeadsDoc(event.env);
      if (!ok && missing === "kv") {
        return socialJson(event, {
          ok: false,
          error: "SALES KV binding missing",
          code: "kv_missing",
          ...emptyLeadsDoc()
        }, 503);
      }
      return socialJson(event, {
        ok: true,
        source: missing === "empty" ? "empty" : "kv",
        parseError: error || null,
        version: doc.version,
        updatedAt: doc.updatedAt,
        updatedBy: doc.updatedBy,
        leads: doc.leads || []
      });
    }

    if (event.httpMethod === "PUT" || event.httpMethod === "POST" || event.httpMethod === "PATCH") {
      const body = parseJsonBody(event);
      const actor = resolveSocialActor(event, body);
      assertStaff(actor);
      const doc = await mergeWriteLeadsDoc(event.env, body, actor.email);
      if (!doc) {
        return socialJson(event, { ok: false, error: "SALES KV binding missing", code: "kv_missing" }, 503);
      }
      return socialJson(event, {
        ok: true,
        version: doc.version,
        updatedAt: doc.updatedAt,
        updatedBy: doc.updatedBy,
        leads: doc.leads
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
