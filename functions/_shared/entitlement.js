/**
 * Who may open which course — read from the server ledger, never from the browser.
 * Used by the video OTP endpoint (paid lessons) and the learner "my courses" hydrate.
 */

import { readCatalogDoc, salesKv } from "./catalog.js";
import { catalogCourseIdsForTestAccess, emptyCommerceDoc, isTestAccessEmail, readCommerceDoc } from "./commerce.js";

function normEmail(email) {
  return String(email || "").trim().toLowerCase();
}

const ACCESS_PREFIX = "learner_access:";

/**
 * Per-learner access record (one small KV key per email). Written for every verified sale
 * BEFORE the shared ledger, so two purchases in the same second can never cost a learner
 * their course even if the big commerce document write races.
 */
export async function readLearnerAccess(env, email) {
  const kv = salesKv(env);
  const mail = normEmail(email);
  if (!kv || !mail) return { courseIds: [], items: [] };
  try {
    const raw = await kv.get(ACCESS_PREFIX + mail);
    const doc = raw ? JSON.parse(raw) : null;
    const items = Array.isArray(doc && doc.items) ? doc.items.filter((x) => x && x.courseId) : [];
    return { courseIds: Array.from(new Set(items.map((x) => String(x.courseId)))), items };
  } catch {
    return { courseIds: [], items: [] };
  }
}

export async function recordLearnerAccess(env, email, courseId, meta = {}) {
  const kv = salesKv(env);
  const mail = normEmail(email);
  const cid = String(courseId || "").trim();
  if (!kv || !mail || !cid) return false;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const cur = await readLearnerAccess(env, mail);
    if (cur.items.some((x) => String(x.courseId) === cid)) return true;
    const items = cur.items.concat([{
      courseId: cid,
      paymentId: String(meta.paymentId || "").slice(0, 60),
      amount: Number(meta.amount) || 0,
      at: meta.at || new Date().toISOString()
    }]);
    try {
      await kv.put(ACCESS_PREFIX + mail, JSON.stringify({ email: mail, items }));
      return true;
    } catch {
      await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
    }
  }
  return false;
}

/** Learner-safe slice: enroll rows + PAID (non-refunded) course ids for one email. */
export function learnerAccessFromDoc(doc, email) {
  const mail = normEmail(email);
  const enrolls = (doc?.enrolls || []).filter((e) => e && normEmail(e.email) === mail && e.courseId);
  const courseIds = new Set(enrolls.map((e) => String(e.courseId)));
  (doc?.orders || []).forEach((o) => {
    if (!o || normEmail(o.email) !== mail || !o.courseId) return;
    if (String(o.status || "").toUpperCase() === "REFUNDED") return;
    courseIds.add(String(o.courseId));
  });
  return { enrolls, courseIds: Array.from(courseIds) };
}

/** Course ids whose lesson list (catalog.videos[courseId]) uses this VdoCipher id. */
export function coursesForVideo(catalogDoc, videoId) {
  const id = String(videoId || "").trim();
  const out = [];
  if (!id) return out;
  const videos = catalogDoc && catalogDoc.videos && typeof catalogDoc.videos === "object" ? catalogDoc.videos : {};
  for (const [courseId, lessons] of Object.entries(videos)) {
    if (!Array.isArray(lessons)) continue;
    if (lessons.some((l) => l && String(l.vdoId || "").trim() === id)) out.push(courseId);
  }
  return out;
}

/** The lesson id inside this course whose VdoCipher id is videoId ("" if none). */
export function lessonForVideo(catalogDoc, courseId, videoId) {
  const id = String(videoId || "").trim();
  const lessons = catalogDoc && catalogDoc.videos && Array.isArray(catalogDoc.videos[courseId]) ? catalogDoc.videos[courseId] : [];
  const hit = lessons.find((l) => l && String(l.vdoId || "").trim() === id);
  return hit && hit.id ? String(hit.id) : "";
}

function priceOf(catalogDoc, courseId) {
  const edit = catalogDoc?.edits?.[courseId] || {};
  const extra = (Array.isArray(catalogDoc?.extras) ? catalogDoc.extras : []).find((c) => c && String(c.id) === courseId) || {};
  const raw = edit.price != null && edit.price !== "" ? edit.price : extra.price;
  const n = Number(raw);
  return raw == null || raw === "" || !Number.isFinite(n) ? null : n;
}

/**
 * May this learner watch this VdoCipher video?
 * @returns {{ ok:true, courseId, lessonId } | { ok:false, status, code, error }}
 */
export async function canWatchVideo(env, email, videoId) {
  const res = await canWatchVideoInner(env, email, videoId);
  if (res.ok && res.catalog) {
    res.lessonId = lessonForVideo(res.catalog, res.courseId, videoId);
    delete res.catalog;
  }
  return res;
}

async function canWatchVideoInner(env, email, videoId) {
  const mail = normEmail(email);
  const cat = await readCatalogDoc(env).catch(() => null);
  if (!cat || !cat.ok) {
    return { ok: false, status: 503, code: "catalog_unavailable", error: "Could not check your course access. Please try again." };
  }
  const courseIds = coursesForVideo(cat.doc, videoId);
  if (!courseIds.length) {
    return { ok: false, status: 404, code: "not_found", error: "This lesson's video could not be found." };
  }
  if (isTestAccessEmail(mail)) {
    const all = new Set(catalogCourseIdsForTestAccess(cat.doc).map(String));
    const hit = courseIds.find((c) => all.has(c)) || courseIds[0];
    return { ok: true, courseId: hit, catalog: cat.doc };
  }
  const free = courseIds.find((c) => priceOf(cat.doc, c) === 0);
  if (free) return { ok: true, courseId: free, catalog: cat.doc };

  // Small per-learner key first (cheap, never races); then the shared ledger.
  const own = await readLearnerAccess(env, mail);
  const quick = courseIds.find((c) => own.courseIds.includes(c));
  if (quick) return { ok: true, courseId: quick, catalog: cat.doc };
  const res = await readCommerceDoc(env).catch(() => null);
  if (!res || !res.ok) {
    return { ok: false, status: 503, code: "ledger_unavailable", error: "Could not check your course access. Please try again." };
  }
  const access = learnerAccessFromDoc(res.doc || emptyCommerceDoc(), mail);
  const owned = new Set(access.courseIds);
  const hit = courseIds.find((c) => owned.has(c));
  if (hit) return { ok: true, courseId: hit, catalog: cat.doc };
  return { ok: false, status: 403, code: "not_enrolled", error: "This lesson is part of a course you have not bought on this account." };
}
