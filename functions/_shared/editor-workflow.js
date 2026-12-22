/**
 * Video editing workflow (desk336) — one item per raw recording a creator uploads.
 *
 *   Under Review  → raw video waiting for Lucky (also where feedback sends it back)
 *   Editing       → Lucky uploaded a final cut; waiting for the Main Admin
 *   Client Review → the admin sent it to the creator for approval
 *   Completed     → creator approved + admin added title / description / hashtags
 *
 * "Changes required" is a feedback record on the item (from admin or creator), never a status.
 * Every final cut is kept in `versions`; every action is kept in `history`.
 * Stored in R2 (etag-conditional writes) with SALES KV as fallback / mirror.
 */

import { readStaffDoc, salesKv } from "./catalog.js";
import { mediaBucket } from "./media.js";
import { isLuckyYadavStaff } from "./lucky-yadav.js";
import { OWNER_EMAILS, normEmail } from "./staff-auth.js";
import { readStaffSessionToken } from "./session.js";

export const EDITOR_WORKFLOW_KV_KEY = "editor:workflow:v1";

export const EDITOR_STATUSES = Object.freeze([
  "under_review",
  "editing",
  "post_review", // desk345: Lucky uploaded the edit — the Main Admin checks it
  "client_review",
  "completed"
]);

export const STATUS_LABELS = Object.freeze({
  under_review: "Under Review",
  editing: "Editing",
  post_review: "Post Review",
  client_review: "Client Review",
  completed: "Completed"
});

export function emptyWorkflowDoc() {
  return {
    version: 2,
    updatedAt: "",
    updatedBy: "",
    items: []
  };
}

export function normalizeStatus(raw) {
  const s = String(raw || "").trim().toLowerCase().replace(/[\s-]+/g, "_");
  return EDITOR_STATUSES.includes(s) ? s : "";
}

/** Items saved before desk336 used other status names; map them onto the four statuses. */
function legacyStatus(raw) {
  const s = String(raw.status || "").trim().toLowerCase();
  if (s === "completed" || s === "approved" || s === "complete" || s === "done") return "completed";
  if (s === "changes_requested" || s === "revision") return "under_review";
  if (s === "under_review" || s === "review") return "editing"; // a final cut waiting for review
  return String(raw.videoUrl || "").trim() ? "editing" : "under_review";
}

function uid(prefix) {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

const str = (v, max) => String(v == null ? "" : v).trim().slice(0, max);

function normalizeRaw(raw) {
  if (!raw || typeof raw !== "object") return null;
  const recordingId = str(raw.recordingId, 120);
  if (!recordingId) return null;
  return {
    recordingId,
    name: str(raw.name, 200),
    mediaKey: str(raw.mediaKey, 600),
    size: Math.max(0, Math.floor(Number(raw.size) || 0)),
    mime: str(raw.mime, 120),
    uploadedAt: str(raw.uploadedAt, 40),
    deleted: !!raw.deleted
  };
}

function normalizeVersion(v, i) {
  if (!v || typeof v !== "object") return null;
  const videoUrl = str(v.videoUrl, 2000);
  if (!videoUrl) return null;
  return {
    n: Math.max(1, Math.floor(Number(v.n) || i + 1)),
    videoUrl,
    name: str(v.name, 200),
    note: str(v.note, 2000),
    uploadedAt: str(v.uploadedAt, 40),
    uploadedBy: normEmail(v.uploadedBy)
  };
}

function normalizeFeedback(f) {
  if (!f || typeof f !== "object") return null;
  const note = str(f.note, 2000);
  const from = f.from === "creator" ? "creator" : "admin";
  if (!note) return null;
  return { from, note, at: str(f.at, 40), by: normEmail(f.by), version: Math.max(0, Math.floor(Number(f.version) || 0)) };
}

export function normalizeHashtags(raw) {
  const list = Array.isArray(raw) ? raw : String(raw || "").split(/[\s,]+/);
  const out = [];
  for (const t of list) {
    const tag = String(t || "").trim().replace(/^#+/, "").replace(/[^\p{L}\p{N}_]/gu, "").slice(0, 60);
    if (tag && !out.includes("#" + tag)) out.push("#" + tag);
    if (out.length >= 30) break;
  }
  return out;
}

function normalizeMeta(m) {
  if (!m || typeof m !== "object") return null;
  const meta = { title: str(m.title, 200), description: str(m.description, 5000), hashtags: normalizeHashtags(m.hashtags) };
  return meta.title || meta.description || meta.hashtags.length ? meta : null;
}

function normalizeHistory(list) {
  return (Array.isArray(list) ? list : [])
    .filter((h) => h && typeof h === "object" && h.action)
    .map((h) => ({
      at: str(h.at, 40),
      by: normEmail(h.by),
      role: str(h.role, 20),
      action: str(h.action, 40),
      status: normalizeStatus(h.status),
      note: str(h.note, 2000),
      version: Math.max(0, Math.floor(Number(h.version) || 0))
    }))
    .slice(-200);
}

export function normalizeItem(raw) {
  if (!raw || typeof raw !== "object") return null;
  const flow2 = Number(raw.flow) >= 2;
  const creatorEmail = normEmail(raw.creatorEmail);
  const title = str(raw.title, 200);
  if (!creatorEmail || !creatorEmail.includes("@")) return null;
  if (!title) return null;
  let status = (flow2 && normalizeStatus(raw.status)) || legacyStatus(raw);
  let versions = (Array.isArray(raw.versions) ? raw.versions : []).map(normalizeVersion).filter(Boolean).slice(-30);
  const legacyUrl = str(raw.videoUrl, 2000);
  if (!versions.length && legacyUrl) {
    versions = [{ n: 1, videoUrl: legacyUrl, name: "", note: str(raw.note, 2000), uploadedAt: str(raw.updatedAt || raw.createdAt, 40), uploadedBy: normEmail(raw.editorEmail) }];
  }
  let feedback = normalizeFeedback(raw.feedback);
  if (!flow2 && !feedback && String(raw.status || "") === "changes_requested" && raw.reviewNote) {
    feedback = normalizeFeedback({ from: "admin", note: raw.reviewNote, at: raw.updatedAt });
  }
  const approval = raw.creatorApproval && typeof raw.creatorApproval === "object"
    ? { at: str(raw.creatorApproval.at, 40), by: normEmail(raw.creatorApproval.by), version: Math.max(0, Math.floor(Number(raw.creatorApproval.version) || 0)) }
    : null;
  // desk342: "Under Review" now means the Main Admin is checking the raw video (Lucky can't see it).
  // Items sent back with feedback used to sit in Under Review — they are with Lucky, so Editing.
  if (status === "under_review" && feedback && versions.length) status = "editing";
  // desk345: an edit Lucky uploaded now waits in "Post Review" for the Main Admin. Items saved before
  // (flow 2) that sat in Editing with an edit and no open feedback move there once; flow 3 is kept as-is.
  if (Number(raw.flow) < 3 && status === "editing" && versions.length && !feedback) status = "post_review";
  const denial = status === "client_review" && raw.creatorDenial && typeof raw.creatorDenial === "object"
    ? { at: str(raw.creatorDenial.at, 40), by: normEmail(raw.creatorDenial.by), version: Math.max(0, Math.floor(Number(raw.creatorDenial.version) || 0)), note: str(raw.creatorDenial.note, 2000) }
    : null;
  const latest = versions[versions.length - 1] || null;
  return {
    id: str(raw.id, 120) || uid("edv"),
    flow: 3,
    creatorEmail,
    creatorName: str(raw.creatorName, 120),
    title,
    raw: normalizeRaw(raw.raw),
    versions,
    videoUrl: latest ? latest.videoUrl : "",
    status,
    feedback: status === "under_review" || status === "editing" ? feedback : null,
    creatorApproval: status === "client_review" || status === "completed" ? approval : null,
    creatorDenial: denial, // desk345: the creator pressed Deny (status stays Client Review)
    meta: normalizeMeta(raw.meta),
    note: str(raw.note, 2000),
    editorEmail: normEmail(raw.editorEmail),
    history: normalizeHistory(raw.history),
    completedAt: status === "completed" ? str(raw.completedAt || raw.updatedAt, 40) : "",
    completedBy: status === "completed" ? normEmail(raw.completedBy) : "",
    createdAt: str(raw.createdAt, 40) || new Date().toISOString(),
    updatedAt: str(raw.updatedAt, 40) || new Date().toISOString()
  };
}

export function latestVersion(item) {
  const v = item && Array.isArray(item.versions) ? item.versions : [];
  return v[v.length - 1] || null;
}

/** Append an approval / action record (kept on the item forever, capped at 200). */
export function logEvent(item, actor, action, extra) {
  const e = extra || {};
  const role = actor ? (actor.isOwner ? "admin" : (actor.isLucky || actor.isEditor ? "editor" : "creator")) : "system";
  const hist = Array.isArray(item.history) ? item.history.slice(-199) : [];
  hist.push({
    at: new Date().toISOString(),
    by: actor ? normEmail(actor.email) : "",
    role,
    action,
    status: item.status,
    note: str(e.note, 2000),
    version: Math.max(0, Math.floor(Number(e.version) || 0))
  });
  item.history = hist;
  return item;
}

/** desk343: "1 rule.mp4", "1 Rule" and "1_rule" are the same video title. */
export function videoTitleKey(s) {
  return String(s || "").toLowerCase().replace(/\.[a-z0-9]{2,5}$/i, "").replace(/[\s_\-]+/g, " ").trim();
}

/** The creator's one raw-recording item whose title matches (null when none or ambiguous). */
export function findRawMatch(items, creatorEmail, title) {
  const mail = normEmail(creatorEmail);
  const key = videoTitleKey(title);
  if (!mail || !key) return null;
  const hits = (Array.isArray(items) ? items : []).filter((x) => x && x.creatorEmail === mail && x.raw && !x.raw.deleted
    && x.status !== "completed" && videoTitleKey(x.title) === key);
  return hits.length === 1 ? hits[0] : null;
}

const STATUS_RANK = { under_review: 0, editing: 1, post_review: 2, client_review: 3, completed: 4 };

/** Lucky may (re)upload an edit while the video is with him, waiting for the admin, or denied by the creator. */
export function editorCanUploadTo(item) {
  if (!item) return false;
  if (item.status === "editing" || item.status === "post_review") return true;
  return item.status === "client_review" && !!item.creatorDenial;
}

/**
 * desk345: which of the creator's videos an edit from Final Video Uploads belongs to, when Lucky
 * didn't pick one. Only videos Lucky can work on count. Same title first ("1 rule.mp4" → "1 rule"),
 * then a title contained in the file name ("1 rule final.mp4"). Nothing else.
 */
export function findEditTarget(items, creatorEmail, title) {
  const mail = normEmail(creatorEmail);
  const key = videoTitleKey(title);
  const pool = (Array.isArray(items) ? items : []).filter((x) => x && x.creatorEmail === mail && editorCanUploadTo(x)
    && !(x.raw && x.raw.deleted));
  if (!pool.length) return null;
  const exact = pool.filter((x) => videoTitleKey(x.title) === key);
  if (exact.length === 1) return exact[0];
  if (exact.length > 1) return null;
  const inside = key ? pool.filter((x) => {
    const k = videoTitleKey(x.title);
    return k.length >= 2 && (key.includes(k) || k.includes(key));
  }) : [];
  if (inside.length === 1) return inside[0];
  if (inside.length > 1) return null;
  // desk348: no guessing — "SEBI Study.mp4" must never become a new cut of "6;30" just because
  // it was the creator's only open video. No title match → the edit is its own video.
  return null;
}

/**
 * desk343: a final video Lucky uploaded without picking the raw recording made a second item
 * ("1 rule" twice in the creator's queue). Fold it into the creator's raw item with the same title:
 * one row per video, the edit kept as its version, the further-along status kept.
 */
function mergeUnlinkedFinals(items) {
  const out = items.slice();
  for (let i = out.length - 1; i >= 0; i--) {
    const x = out[i];
    if (!x || x.raw || !x.versions || !x.versions.length) continue;
    const target = findRawMatch(out, x.creatorEmail, x.title);
    if (!target || (target.versions && target.versions.length)) continue;
    const ahead = (STATUS_RANK[x.status] || 0) > (STATUS_RANK[target.status] || 0);
    const versions = x.versions.map((v, k) => ({ ...v, n: k + 1 }));
    const merged = {
      ...target,
      versions,
      videoUrl: versions[versions.length - 1].videoUrl,
      status: ahead ? x.status : target.status,
      feedback: ahead ? x.feedback : target.feedback,
      creatorApproval: ahead ? x.creatorApproval : target.creatorApproval,
      meta: ahead ? x.meta : target.meta,
      completedAt: ahead ? x.completedAt : target.completedAt,
      completedBy: ahead ? x.completedBy : target.completedBy,
      editorEmail: target.editorEmail || x.editorEmail,
      history: (target.history || []).concat(x.history || []).sort((a, b) => String(a.at).localeCompare(String(b.at))).slice(-200),
      updatedAt: String(x.updatedAt) > String(target.updatedAt) ? x.updatedAt : target.updatedAt
    };
    out[out.indexOf(target)] = merged;
    out.splice(i, 1);
  }
  return out;
}

/**
 * desk349: before desk348, an edit whose file name matched no video ("SEBI Study.mp4") was added
 * to the creator's only open video ("6;30") as a new cut. They are different videos. Take every
 * such auto-joined cut back out as its own video, and put the original back where it was.
 * Only cuts the server joined by itself (history note = the quoted file name) and whose file name
 * doesn't fit the video's title are moved; cuts Lucky linked on purpose stay. Ids are fixed,
 * so reading the doc again gives the same result until it is saved.
 */
function titleFits(fileTitle, title) {
  const a = videoTitleKey(fileTitle);
  const b = videoTitleKey(title);
  if (!a || !b || a === b) return true;
  return (a.length >= 2 && b.includes(a)) || (b.length >= 2 && a.includes(b));
}

function splitGuessedEdits(items) {
  const out = [];
  for (const x of items) {
    if (!x || !x.raw || !x.versions || !x.versions.length) { out.push(x); continue; }
    const guessed = x.versions.filter((v) => {
      const fileTitle = String(v.name || "").replace(/\.[a-z0-9]{2,5}$/i, "").trim();
      if (!fileTitle || titleFits(fileTitle, x.title)) return false;
      return (x.history || []).some((h) => h.action === "final_uploaded" && h.version === v.n
        && h.note === `“${v.name}”`);
    });
    if (!guessed.length) { out.push(x); continue; }
    const latest = x.versions[x.versions.length - 1];
    const keep = x.versions.filter((v) => !guessed.includes(v));
    const late = ["post_review", "client_review", "completed"];
    for (const v of guessed) {
      const isLatest = v === latest;
      const status = isLatest && late.includes(x.status) ? x.status : "post_review";
      const own = v.n;
      out.push({
        ...x,
        id: `${x.id}_e${own}`,
        title: String(v.name || "").replace(/\.[a-z0-9]{2,5}$/i, "").trim().slice(0, 200),
        raw: null,
        versions: [{ ...v, n: 1 }],
        videoUrl: v.videoUrl,
        status,
        feedback: null,
        creatorApproval: isLatest && x.creatorApproval && x.creatorApproval.version === own ? { ...x.creatorApproval, version: 1 } : null,
        creatorDenial: isLatest && x.creatorDenial && x.creatorDenial.version === own ? { ...x.creatorDenial, version: 1 } : null,
        meta: isLatest && status === "completed" ? x.meta : normalizeMeta(null),
        completedAt: status === "completed" ? x.completedAt : "",
        completedBy: status === "completed" ? x.completedBy : "",
        history: (x.history || []).filter((h) => h.version === own && h.action === "final_uploaded").map((h) => ({ ...h, version: 1 })),
        createdAt: v.uploadedAt || x.updatedAt,
        updatedAt: v.uploadedAt || x.updatedAt
      });
    }
    const left = keep[keep.length - 1] || null;
    const backToEditing = !left || guessed.includes(latest);
    out.push({
      ...x,
      versions: keep,
      videoUrl: left ? left.videoUrl : "",
      status: backToEditing && x.status !== "under_review" ? "editing" : x.status,
      creatorApproval: backToEditing ? null : x.creatorApproval,
      creatorDenial: backToEditing ? null : x.creatorDenial,
      completedAt: backToEditing ? "" : x.completedAt,
      completedBy: backToEditing ? "" : x.completedBy
    });
  }
  return out;
}

export function normalizeWorkflowDoc(body, actorEmail) {
  const src = body && typeof body === "object" ? body : {};
  const items = mergeUnlinkedFinals(splitGuessedEdits((Array.isArray(src.items) ? src.items : [])
    .map(normalizeItem)
    .filter(Boolean)))
    .slice(0, 2000);
  return {
    version: 2,
    updatedAt: new Date().toISOString(),
    updatedBy: normEmail(actorEmail),
    items,
    // desk337: recordings whose queue item the admin deleted — never re-added by the backfill.
    skipRaw: (Array.isArray(src.skipRaw) ? src.skipRaw : []).map((x) => String(x || "").slice(0, 120)).filter(Boolean).slice(-5000)
  };
}

/**
 * desk333: like the Creator Studio index (desk328), the workflow doc lives in R2 when MEDIA
 * is bound. SALES KV is eventually consistent, so read-modify-write on a stale copy could drop
 * items (e.g. a delete right after several uploads). R2 is strongly consistent and supports
 * etag-conditional writes; KV stays as the fallback (no MEDIA) and as a mirror.
 * The key starts with "_" so /api/media can never serve it.
 */
export const EDITOR_WORKFLOW_R2_KEY = "_private/editor-workflow/v1.json";

async function r2ObjectText(obj) {
  if (!obj) return "";
  if (typeof obj.text === "function") return obj.text();
  const body = obj.body;
  if (body == null) return "";
  if (typeof body === "string") return body;
  if (ArrayBuffer.isView(body) || body instanceof ArrayBuffer) return new TextDecoder().decode(body);
  if (typeof body.arrayBuffer === "function") return new TextDecoder().decode(await body.arrayBuffer());
  return String(body);
}

function parseWorkflowDoc(raw) {
  const parsed = JSON.parse(raw);
  const doc = normalizeWorkflowDoc(parsed, parsed?.updatedBy || "");
  if (parsed?.updatedAt) doc.updatedAt = parsed.updatedAt;
  if (parsed?.updatedBy) doc.updatedBy = String(parsed.updatedBy);
  return doc;
}

async function readWorkflowDocFromKv(env) {
  const kv = salesKv(env);
  if (!kv) return { ok: false, missing: "kv", doc: emptyWorkflowDoc() };
  try {
    const raw = await kv.get(EDITOR_WORKFLOW_KV_KEY);
    if (!raw) return { ok: true, missing: "empty", doc: emptyWorkflowDoc() };
    return { ok: true, missing: null, doc: parseWorkflowDoc(raw) };
  } catch (err) {
    return { ok: false, missing: "parse", error: String(err?.message || err), doc: emptyWorkflowDoc() };
  }
}

/** Returns { ok, missing, doc, etag } — etag is set when the doc came from R2. */
export async function readWorkflowDoc(env) {
  const bucket = mediaBucket(env);
  if (bucket) {
    try {
      const obj = await bucket.get(EDITOR_WORKFLOW_R2_KEY);
      if (obj) {
        return { ok: true, missing: null, doc: parseWorkflowDoc(await r2ObjectText(obj)), etag: obj.etag || "" };
      }
    } catch (err) {
      return { ok: false, missing: "parse", error: String(err?.message || err), doc: emptyWorkflowDoc() };
    }
    // Not migrated yet: start from the KV copy; the next write moves it to R2.
    const legacy = await readWorkflowDocFromKv(env);
    return { ...legacy, ok: legacy.ok || legacy.missing === "kv", missing: legacy.missing === "kv" ? "empty" : legacy.missing, etag: "" };
  }
  return readWorkflowDocFromKv(env);
}

/** With R2 and an etag, only lands if nobody changed the doc since it was read (else 409 conflict). */
export async function writeWorkflowDoc(env, body, actorEmail, opts) {
  const kv = salesKv(env);
  const bucket = mediaBucket(env);
  if (!bucket && !kv) {
    const err = new Error("SALES KV binding missing");
    err.status = 503;
    err.code = "kv_missing";
    throw err;
  }
  const doc = normalizeWorkflowDoc(body, actorEmail);
  const json = JSON.stringify(doc);
  if (bucket) {
    const etag = opts && opts.etag;
    const put = await bucket.put(EDITOR_WORKFLOW_R2_KEY, json, {
      httpMetadata: { contentType: "application/json" },
      ...(etag ? { onlyIf: { etagMatches: etag } } : {})
    });
    if (put === null) {
      const err = new Error("Workflow changed while saving — please retry");
      err.status = 409;
      err.code = "conflict";
      throw err;
    }
  }
  if (kv) {
    try { await kv.put(EDITOR_WORKFLOW_KV_KEY, json); } catch (err) {
      if (!bucket) throw err; // KV is the only store — surface the failure
    }
  }
  return doc;
}

/**
 * Read → change → write with retries on concurrent edits. `change(items, doc)` returns the next
 * items array, or { error, status, code } to stop without writing.
 */
export async function updateWorkflowDoc(env, actorEmail, change, attempts = 6) {
  let lastErr = null;
  for (let i = 0; i < attempts; i += 1) {
    // Small random back-off after a conflict so simultaneous writers don't collide again.
    if (i > 0) await new Promise((r) => setTimeout(r, 20 + Math.floor(Math.random() * 60 * i)));
    const current = await readWorkflowDoc(env);
    if (!current.ok) {
      const err = new Error(current.missing === "kv" ? "SALES KV binding missing" : (current.error || "Workflow is unreadable"));
      err.status = current.missing === "kv" ? 503 : 500;
      err.code = current.missing === "kv" ? "kv_missing" : "parse";
      throw err;
    }
    const items = Array.isArray(current.doc.items) ? current.doc.items.slice() : [];
    const next = await change(items, current.doc);
    if (next && !Array.isArray(next) && next.error) return { stop: next };
    try {
      const saved = await writeWorkflowDoc(env, { items: next, skipRaw: current.doc.skipRaw }, actorEmail, { etag: current.etag });
      return { saved };
    } catch (err) {
      if (err.code !== "conflict") throw err;
      lastErr = err;
    }
  }
  throw lastErr || new Error("Could not save workflow changes");
}

export function workflowStats(items) {
  const list = Array.isArray(items) ? items : [];
  const count = (st) => list.filter((x) => x && x.status === st).length;
  return {
    underReview: count("under_review"),
    editing: count("editing"),
    postReview: count("post_review"),
    clientReview: count("client_review"),
    completed: count("completed"),
    totalItems: list.length
  };
}

/**
 * desk342: Lucky / editors work only on videos the Main Admin moved to Editing (or later).
 * Under Review = the admin is still checking the creator's raw video.
 */
export function editorCanSee(item) {
  return !!item && item.status !== "under_review";
}

/** Recording ids of one creator that Lucky may see (their queue item is past Under Review). */
export function editorVisibleRecordingIds(items, creatorEmail) {
  const mail = normEmail(creatorEmail);
  const ids = new Set();
  for (const x of Array.isArray(items) ? items : []) {
    if (x && x.creatorEmail === mail && x.raw && x.raw.recordingId && editorCanSee(x)) ids.add(x.raw.recordingId);
  }
  return ids;
}

/** desk336: a creator's raw recording lands in the queue as "Under Review" (one item per recording). */
export async function upsertRawQueueItem(env, { creatorEmail, creatorName, recording, actorEmail }) {
  const mail = normEmail(creatorEmail);
  const rec = recording || {};
  if (!mail || !rec.id) return null;
  let item = null;
  await updateWorkflowDoc(env, actorEmail, (items) => {
    const found = items.find((x) => x.raw && x.raw.recordingId === rec.id && x.creatorEmail === mail);
    if (found) {
      item = found;
      return { error: "exists", status: 200, code: "exists" }; // nothing to write
    }
    const now = new Date().toISOString();
    const title = String(rec.name || "Recording").replace(/\.[a-z0-9]{2,5}$/i, "").trim() || "Recording";
    item = normalizeItem({
      id: `wq_${rec.id}`.slice(0, 120),
      flow: 2,
      creatorEmail: mail,
      creatorName: creatorName || "",
      title,
      status: "under_review",
      raw: { recordingId: rec.id, name: rec.name, mediaKey: rec.mediaKey, size: rec.size, mime: rec.mime, uploadedAt: rec.uploadedAt || now },
      createdAt: now,
      updatedAt: now
    });
    logEvent(item, { email: actorEmail, isOwner: false }, "raw_uploaded", { note: rec.name || "" });
    items.unshift(item);
    return items;
  });
  return item;
}

/** Creator deleted a raw recording: drop its queue item if Lucky never uploaded a cut, else keep the record. */
export async function detachRawQueueItem(env, creatorEmail, recordingId, actorEmail) {
  const mail = normEmail(creatorEmail);
  if (!mail || !recordingId) return;
  await updateWorkflowDoc(env, actorEmail, (items) => {
    const idx = items.findIndex((x) => x.raw && x.raw.recordingId === recordingId && x.creatorEmail === mail);
    if (idx < 0) return { error: "none", status: 200, code: "none" };
    const item = items[idx];
    // desk344: gone from the creator = gone from the queue, unless it already reached their review.
    if (!item.versions || !item.versions.length || item.status === "under_review" || item.status === "editing") {
      items.splice(idx, 1);
    } else {
      items[idx] = { ...item, raw: { ...item.raw, deleted: true }, updatedAt: new Date().toISOString() };
      logEvent(items[idx], { email: actorEmail }, "raw_deleted", {});
    }
    return items;
  });
}

/**
 * What a creator may see of their own item: the final cut only once the admin has sent it
 * (Client Review / Completed), and none of the internal admin → editor feedback.
 */
export function creatorSafeItem(item) {
  const visible = item.status === "client_review" || item.status === "completed";
  const latest = latestVersion(item);
  return {
    id: item.id,
    flow: 2,
    creatorEmail: item.creatorEmail,
    creatorName: item.creatorName,
    title: item.title,
    raw: item.raw,
    status: item.status,
    videoUrl: visible && latest ? latest.videoUrl : "",
    versions: visible && latest ? [latest] : [],
    feedback: item.feedback && item.feedback.from === "creator" ? item.feedback : null,
    creatorApproval: item.creatorApproval,
    creatorDenial: item.creatorDenial || null,
    meta: item.status === "completed" ? item.meta : null,
    history: (item.history || []).filter((h) => h.role === "creator"),
    completedAt: item.completedAt,
    createdAt: item.createdAt,
    updatedAt: item.updatedAt
  };
}

/**
 * desk392: what Lucky / editors get. The creator's reason for a Deny is for Control only: Lucky sees
 * that the video was denied, and the Main Admin decides what to tell him.
 */
export function editorSafeItem(item) {
  if (!item) return item;
  return {
    ...item,
    creatorDenial: item.creatorDenial ? { ...item.creatorDenial, note: "" } : null,
    history: (item.history || []).map((h) => (h.action === "creator_denied" ? { ...h, note: "" } : h))
  };
}

/**
 * Resolve who is calling the Editor CRM API from the HttpOnly staff cookie + live roster.
 * @returns {null | { email, role, name, creatorEnabled, isOwner, isEditor, isCreator, isLucky }}
 */
export async function resolveEditorActor(env, requestOrEvent) {
  const session = readStaffSessionToken(requestOrEvent);
  if (!session || !session.email) return null;
  const email = normEmail(session.email);
  if (!email) return null;

  if (OWNER_EMAILS.has(email) || session.role === "owner" || session.role === "superadmin") {
    return {
      email,
      role: session.role === "owner" ? "owner" : "superadmin",
      name: "Platform Owner",
      creatorEnabled: true,
      isOwner: true,
      isEditor: false,
      isCreator: true,
      isLucky: false
    };
  }

  const res = await readStaffDoc(env).catch(() => null);
  const rows = Array.isArray(res && res.doc && res.doc.staff) ? res.doc.staff : [];
  const row = rows.find((r) => r && normEmail(r.email) === email) || null;
  if (!row) {
    // Cookie may still be valid after a deleted roster row — treat as signed-out for this API.
    return null;
  }
  const status = String(row.status || "active").toLowerCase();
  if (status === "suspended" || status === "inactive") return null;
  const role = String(row.role || session.role || "subadmin").toLowerCase();
  const creatorEnabled = !!row.creatorEnabled || role === "creator";
  const isLucky = isLuckyYadavStaff({ email, name: row.name });
  return {
    email,
    role: role === "editor" ? "editor" : (role || "subadmin"),
    name: String(row.name || ""),
    creatorEnabled,
    isOwner: false,
    isEditor: role === "editor",
    isCreator: creatorEnabled,
    isLucky
  };
}

export function canAccessEditorCrm(actor) {
  return !!(actor && (actor.isEditor || actor.isOwner || actor.isCreator || actor.isLucky));
}

export function canMutateEditorUpload(actor, item) {
  if (!actor) return false;
  if (actor.isOwner) return true;
  // Lucky Yadav's Creator Studio reuses Final Video Uploads — same mutate rights as editors.
  if (actor.isLucky || actor.isEditor) {
    if (!item) return true;
    // Editors / Lucky may edit their own uploads, or unassigned / any editor-owned rows in v1.
    return !item.editorEmail || item.editorEmail === actor.email;
  }
  return false;
}

/** desk336: only the Main Admin (Control owner / super admin) reviews cuts and sends them to creators. */
export function canAdminReview(actor) {
  return !!(actor && actor.isOwner);
}

/** The creator the video belongs to decides in Client Review; the Main Admin may do it for them (desk392). */
export function canCreatorDecide(actor, item) {
  if (canAdminReview(actor)) return true;
  return !!(actor && item && actor.email && normEmail(item.creatorEmail) === normEmail(actor.email));
}

/**
 * desk337: recordings uploaded before the queue existed (or while it was unavailable) get their
 * "Under Review" item here. One item per recording; recordings the admin removed are skipped.
 * `recordingsByCreator`: [{ creatorEmail, creatorName, recordings: [...] }]
 */
export async function backfillRawQueue(env, recordingsByCreator, actorEmail) {
  const groups = Array.isArray(recordingsByCreator) ? recordingsByCreator : [];
  let added = 0;
  const result = await updateWorkflowDoc(env, actorEmail, (items, doc) => {
    added = 0;
    const have = new Set(items.filter((x) => x.raw && x.raw.recordingId).map((x) => `${x.creatorEmail}|${x.raw.recordingId}`));
    const skip = new Set(Array.isArray(doc.skipRaw) ? doc.skipRaw : []);
    const fresh = [];
    for (const g of groups) {
      const mail = normEmail(g.creatorEmail);
      for (const rec of Array.isArray(g.recordings) ? g.recordings : []) {
        if (!mail || !rec || !rec.id || skip.has(rec.id) || have.has(`${mail}|${rec.id}`)) continue;
        have.add(`${mail}|${rec.id}`);
        const at = rec.uploadedAt || new Date().toISOString();
        const item = normalizeItem({
          id: `wq_${rec.id}`.slice(0, 120),
          flow: 2,
          creatorEmail: mail,
          creatorName: g.creatorName || "",
          title: String(rec.name || "Recording").replace(/\.[a-z0-9]{2,5}$/i, "").trim() || "Recording",
          status: "under_review",
          raw: { recordingId: rec.id, name: rec.name, mediaKey: rec.mediaKey, size: rec.size, mime: rec.mime, uploadedAt: at },
          createdAt: at,
          updatedAt: at
        });
        if (!item) continue;
        logEvent(item, { email: rec.uploadedBy || mail }, "raw_uploaded", { note: rec.name || "" });
        fresh.push(item);
      }
    }
    // desk344: the queue mirrors the creator's real Recording Submissions. A raw item whose
    // recording is gone (deleted by the creator, or a delete whose queue update failed) leaves
    // the queue — unless it already reached the creator's review or was published.
    // Only for creators whose recordings list was read for sure (g.authoritative).
    const sure = new Map();
    for (const g of groups) {
      if (g && g.authoritative) sure.set(normEmail(g.creatorEmail), new Set((g.recordings || []).map((r) => r && r.id).filter(Boolean)));
    }
    const kept = items.filter((x) => {
      const ids = x && x.raw ? sure.get(x.creatorEmail) : null;
      if (!ids) return true;
      if (x.status === "client_review" || x.status === "completed") return true;
      return !x.raw.deleted && ids.has(x.raw.recordingId);
    });
    const removed = items.length - kept.length;
    if (!fresh.length && !removed) return { error: "nothing", status: 200, code: "nothing" };
    added = fresh.length;
    return fresh.concat(kept);
  });
  return result.saved ? added : 0;
}

/**
 * desk344: what Control's Approval & Review and the creator's Editing Queue list — one row per
 * video the creator uploaded. A final Lucky uploaded that matches no recording stays in Lucky's
 * own CRM until it is linked; once it reaches Client Review / Completed it shows everywhere.
 */
export function isCreatorVideoRow(item) {
  if (!item) return false;
  if (item.raw) return !item.raw.deleted || item.status === "client_review" || item.status === "completed";
  // desk345: an edit Lucky uploaded for a creator (no matching recording) still comes to the admin.
  return item.status === "post_review" || item.status === "client_review" || item.status === "completed";
}
