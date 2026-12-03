import { pagesHandler } from "../../_shared/adapt.js";
import { issueOtp, vdoReady } from "../../_shared/vdocipher.js";
import { readLearnerSession, readStaffSessionToken } from "../../_shared/session.js";
import { canWatchVideo } from "../../_shared/entitlement.js";
import { recordLearnerProgress } from "../../_shared/progress.js";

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
  let body = {};
  try { body = JSON.parse(event.body || "{}"); } catch { body = {}; }
  // Paid lessons: only a signed-in learner who owns the course (or staff previewing it).
  const staff = readStaffSessionToken(event);
  const learner = staff ? null : readLearnerSession(event);
  if (!staff && !learner) {
    return json(event, { ok: false, code: "signed_out", error: "Please log in to watch this lesson." }, 401);
  }
  const email = staff ? staff.email : learner.email;
  let access = null;
  if (!staff) {
    access = await canWatchVideo(event.env, email, body.videoId);
    if (!access.ok) return json(event, { ok: false, code: access.code, error: access.error }, access.status);
  }
  try {
    const out = await issueOtp({
      videoId: body.videoId,
      name: body.name,
      email // watermark always shows the signed-in account, not a typed value
    });
    // Server-side proof the learner opened this lesson (Control / Creator CRM progress).
    if (access && access.courseId && access.lessonId) {
      await recordLearnerProgress(event.env, email, [{ courseId: access.courseId, lessonId: access.lessonId, kind: "open" }])
        .catch(() => 0);
    }
    return json(event, { ok: true, ...out });
  } catch (err) {
    return json(event, { ok: false, error: err.message || "Could not unlock this lesson", ready: vdoReady() }, err.status || 500);
  }
}

export const onRequest = pagesHandler(handler);
