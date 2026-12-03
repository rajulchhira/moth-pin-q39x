/**
 * Learner watch progress, kept on the server so Control / Creator CRM see every learner
 * (it used to live only in each learner's own browser, so staff always saw 0%).
 *
 *   learner_progress:<email> = {
 *     email, updatedAt,
 *     courses: { [courseId]: { opened: {lessonId: iso}, done: {lessonId: iso}, doneIdx: {idx: iso}, last: iso } }
 *   }
 *
 * One small key per learner, so two learners never race on a shared document.
 */

import { salesKv } from "./catalog.js";

export const PROGRESS_PREFIX = "learner_progress:";
const MAX_COURSES = 60;
const MAX_LESSONS = 400;

function normEmail(email) {
  return String(email || "").trim().toLowerCase();
}

function cleanId(raw) {
  const s = String(raw == null ? "" : raw).trim();
  return /^[A-Za-z0-9_.:-]{1,80}$/.test(s) ? s : "";
}

function cleanIdx(raw) {
  const n = Number(raw);
  return Number.isInteger(n) && n >= 0 && n < 1000 ? String(n) : "";
}

function capMap(map) {
  const keys = Object.keys(map);
  if (keys.length <= MAX_LESSONS) return map;
  const keep = keys.sort((a, b) => String(map[b]).localeCompare(String(map[a]))).slice(0, MAX_LESSONS);
  return Object.fromEntries(keep.map((k) => [k, map[k]]));
}

export async function readLearnerProgress(env, email) {
  const kv = salesKv(env);
  const mail = normEmail(email);
  const empty = { email: mail, updatedAt: "", courses: {} };
  if (!kv || !mail) return empty;
  try {
    const raw = await kv.get(PROGRESS_PREFIX + mail);
    const doc = raw ? JSON.parse(raw) : null;
    if (!doc || typeof doc !== "object" || !doc.courses || typeof doc.courses !== "object") return empty;
    return { email: mail, updatedAt: String(doc.updatedAt || ""), courses: doc.courses };
  } catch {
    return empty;
  }
}

/**
 * @param events  [{ courseId, lessonId?, idx?, kind: "open" | "done" }]
 * @returns       number of events stored
 */
export async function recordLearnerProgress(env, email, events) {
  const kv = salesKv(env);
  const mail = normEmail(email);
  const list = (Array.isArray(events) ? events : [events]).slice(0, 100);
  if (!kv || !mail || !list.length) return 0;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const doc = await readLearnerProgress(env, mail);
    const now = new Date().toISOString();
    let stored = 0;
    for (const ev of list) {
      const cid = cleanId(ev && ev.courseId);
      if (!cid) continue;
      const kind = ev.kind === "done" ? "done" : "open";
      const lid = cleanId(ev.lessonId);
      const idx = cleanIdx(ev.idx);
      if (!lid && !(kind === "done" && idx)) continue;
      if (!doc.courses[cid] && Object.keys(doc.courses).length >= MAX_COURSES) continue;
      const c = doc.courses[cid] || (doc.courses[cid] = { opened: {}, done: {}, doneIdx: {}, last: "" });
      c.opened = c.opened || {};
      c.done = c.done || {};
      c.doneIdx = c.doneIdx || {};
      if (lid) c.opened[lid] = c.opened[lid] || now;
      if (kind === "done") {
        if (lid) c.done[lid] = c.done[lid] || now;
        if (idx) c.doneIdx[idx] = c.doneIdx[idx] || now;
      }
      c.opened = capMap(c.opened);
      c.done = capMap(c.done);
      c.doneIdx = capMap(c.doneIdx);
      c.last = now;
      stored += 1;
    }
    if (!stored) return 0;
    try {
      await kv.put(PROGRESS_PREFIX + mail, JSON.stringify({ email: mail, updatedAt: now, courses: doc.courses }));
      return stored;
    } catch {
      await new Promise((r) => setTimeout(r, 300 * (attempt + 1)));
    }
  }
  return 0;
}

/** Staff view: every learner's progress (paged KV list, small parallel reads). */
export async function listLearnerProgress(env, maxLearners = 2000) {
  const kv = salesKv(env);
  const out = {};
  if (!kv || typeof kv.list !== "function") return out;
  const names = [];
  let cursor;
  do {
    const page = await kv.list({ prefix: PROGRESS_PREFIX, cursor, limit: 1000 });
    for (const k of page.keys || []) names.push(k.name);
    cursor = page.list_complete === false ? page.cursor : undefined;
  } while (cursor && names.length < maxLearners);
  for (let i = 0; i < names.length; i += 25) {
    const chunk = names.slice(i, i + 25);
    const docs = await Promise.all(chunk.map((n) => readLearnerProgress(env, n.slice(PROGRESS_PREFIX.length))));
    docs.forEach((d) => { if (d.email && Object.keys(d.courses).length) out[d.email] = d.courses; });
  }
  return out;
}
