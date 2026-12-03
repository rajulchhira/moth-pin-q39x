import { pagesHandler } from "../../_shared/adapt.js";
import { createUpload, vdoReady } from "../../_shared/vdocipher.js";
import { readStaffSessionToken } from "../../_shared/session.js";

function cors(origin) {
  const allow = [
    "https://bizgarh.com",
    "https://www.bizgarh.com",
    "http://127.0.0.1:5510",
    "http://127.0.0.1:5500",
    "http://localhost:5510",
    "http://localhost:5500"
  ];
  return {
    "Access-Control-Allow-Origin": allow.includes(origin) ? origin : "https://bizgarh.com",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Cache-Control": "no-store"
  };
}

function json(event, body, status) {
  const origin = String((event.headers || {}).origin || (event.headers || {}).Origin || "");
  return {
    statusCode: status || 200,
    headers: { "Content-Type": "application/json; charset=utf-8", ...cors(origin) },
    body: JSON.stringify(body)
  };
}

async function handler(event) {
  const origin = String((event.headers || {}).origin || (event.headers || {}).Origin || "");
  if (event.httpMethod === "OPTIONS") {
    return { statusCode: 204, headers: cors(origin), body: "" };
  }
  if (event.httpMethod !== "POST") {
    return json(event, { ok: false, error: "POST only", ready: vdoReady() }, 405);
  }
  if (!readStaffSessionToken(event)) {
    return json(event, { ok: false, error: "Sign in as staff to upload DRM videos", code: "unauthorized", ready: vdoReady() }, 401);
  }
  let body = {};
  try { body = JSON.parse(event.body || "{}"); } catch { body = {}; }
  try {
    const out = await createUpload(body.title);
    return json(event, { ok: true, ...out });
  } catch (err) {
    return json(event, {
      ok: false,
      error: err.message || "Could not start DRM upload",
      code: err.code || "",
      ready: vdoReady()
    }, err.status || 500);
  }
}

export const onRequest = pagesHandler(handler);
