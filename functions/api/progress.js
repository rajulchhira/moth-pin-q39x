/**
 * GET  /api/progress                → signed-in learner: their own progress
 *                                     staff: every learner's progress ({ learners: { email: courses } })
 * GET  /api/progress?email=x        → staff: one learner
 * POST /api/progress { courseId, lessons: [{ lessonId, idx }] }
 *                                   → signed-in learner marks lessons finished
 *
 * Lesson "opened" events are recorded by /api/video/otp when the player is unlocked.
 */

import { injectEnv } from "../_shared/adapt.js";
import { isTrustedRequest } from "../_shared/otp.js";
import { readLearnerSession, readStaffSessionToken } from "../_shared/session.js";
import { listLearnerProgress, readLearnerProgress, recordLearnerProgress } from "../_shared/progress.js";
import { readCatalogDoc } from "../_shared/catalog.js";

const FULL_VIEW_ROLES = new Set(["owner", "superadmin", "admin"]);

async function ownedCourseIds(env, email) {
  const mail = String(email || "").trim().toLowerCase();
  const out = new Set();
  const cat = await readCatalogDoc(env).catch(() => null);
  const doc = cat && cat.doc ? cat.doc : {};
  const rows = Object.entries(doc.edits || {}).map(([id, e]) => ({ ...(e || {}), id }))
    .concat(Array.isArray(doc.extras) ? doc.extras : []);
  rows.forEach((c) => {
    if (c && c.id && String(c.ownerEmail || "").trim().toLowerCase() === mail) out.add(String(c.id));
  });
  return out;
}

function reply(body, status) {
  return new Response(JSON.stringify(body), {
    status: status || 200,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store, private" }
  });
}

export async function onRequest(context) {
  injectEnv(context.env);
  const request = context.request;
  const env = context.env;
  const staff = readStaffSessionToken(request);
  const learner = readLearnerSession(request);

  if (request.method === "GET") {
    const url = new URL(request.url);
    if (staff) {
      const one = String(url.searchParams.get("email") || "").trim().toLowerCase();
      let learners;
      if (one) {
        const doc = await readLearnerProgress(env, one);
        learners = Object.keys(doc.courses).length ? { [doc.email]: doc.courses } : {};
      } else {
        learners = await listLearnerProgress(env);
      }
      // Owners / admins see everyone; a creator sees only learners of their own courses.
      if (!FULL_VIEW_ROLES.has(staff.role)) {
        const mine = await ownedCourseIds(env, staff.email);
        const scoped = {};
        for (const [mail, courses] of Object.entries(learners)) {
          const keep = Object.fromEntries(Object.entries(courses).filter(([cid]) => mine.has(cid)));
          if (Object.keys(keep).length) scoped[mail] = keep;
        }
        learners = scoped;
      }
      return reply({ ok: true, learners });
    }
    if (!learner) return reply({ ok: false, code: "signed_out", error: "Please log in." }, 401);
    const doc = await readLearnerProgress(env, learner.email);
    return reply({ ok: true, email: doc.email, courses: doc.courses });
  }

  if (request.method === "POST") {
    if (!isTrustedRequest(request)) return reply({ ok: false, code: "forbidden", error: "Forbidden" }, 403);
    if (!learner) return reply({ ok: false, code: "signed_out", error: "Please log in." }, 401);
    let body = null;
    try { body = await request.json(); } catch { body = null; }
    const courseId = body && body.courseId;
    const lessons = Array.isArray(body && body.lessons) ? body.lessons : [];
    const events = lessons.slice(0, 100).map((l) => ({ courseId, lessonId: l && l.lessonId, idx: l && l.idx, kind: "done" }));
    const stored = await recordLearnerProgress(env, learner.email, events);
    return reply({ ok: true, stored });
  }

  return reply({ ok: false, error: "Method not allowed" }, 405);
}
