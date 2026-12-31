/**
 * Auto Edit (desk377): Lucky uploads a trimmed recording, the edit desk edits it in that
 * creator's own style, Lucky checks it (or asks for changes) and only then sends it into the
 * normal queue as a final cut (Post Review → Client Review → Completed).
 *
 *   waiting  → in line (held while the creator's editing style is not set up)
 *   editing  → being edited now (stage text)
 *   ready    → Lucky checks it: send to the Main Admin, or ask for changes
 *   sent     → attached to the editing queue as a final cut (changes can still be asked)
 *   failed   → could not be edited; Lucky can try again
 *
 * One doc in R2 with etag-conditional writes. Creators never see this page, only the edited
 * videos the Main Admin approved, in their Content Library (desk384, libraryVideos below).
 * The "_" key prefix keeps /api/media from ever serving it.
 */

import { mediaBucket } from "./media.js";
import { normEmail } from "./staff-auth.js";

export const AUTO_EDIT_R2_KEY = "_private/auto-edit/v1.json";
export const AUTO_EDIT_SOURCE_PREFIX = "creator-studio/auto-edit/";
export const AUTO_EDIT_OUTPUT_PREFIX = "creator-studio/final/auto/";
export const AUTO_EDIT_PUBLIC_KEY = "GW43eKL83I9Y5/zAXvBa6T9ZeqQ89gYFuv0tLh8/vhY=";
export const AUTO_EDIT_STATES = Object.freeze(["waiting", "editing", "ready", "sent", "failed"]);
export const AUTO_EDIT_ID = /^ae_[a-z0-9_]+$/;
const KEEP_JOBS = 400;

const str = (v, max) => String(v == null ? "" : v).trim().slice(0, max);
const int = (v) => Math.max(0, Math.floor(Number(v) || 0));

export function autoEditId() {
  return `ae_${Date.now().toString(36)}_${crypto.randomUUID().replace(/-/g, "").slice(0, 12)}`;
}

/** A media key inside one of our own folders, with nothing that could climb out of it. */
export function safeKeyUnder(raw, prefix) {
  const key = String(raw || "").trim().replace(/^\/+/, "");
  if (!key.startsWith(prefix) || key.length > 200) return "";
  if (key.includes("..") || key.includes("\\") || !/^[A-Za-z0-9._/-]+$/.test(key)) return "";
  return key;
}

export function mediaUrl(key) {
  return key ? "/api/media/" + key.split("/").map(encodeURIComponent).join("/") : "";
}

function normalizeOutput(o) {
  const key = safeKeyUnder(o && o.key, AUTO_EDIT_OUTPUT_PREFIX);
  if (!key) return null;
  return {
    label: str(o.label, 60) || "Edited video",
    key,
    size: int(o.size),
    // desk384: the Main Admin's decision on this file, and the name the creator sees.
    name: str(o.name, 200),
    caption: str(o.caption, 5000),
    approvedAt: str(o.approvedAt, 40),
    approvedBy: normEmail(o.approvedBy),
    removedAt: str(o.removedAt, 40)
  };
}

function normalizeRound(r, i) {
  if (!r || typeof r !== "object") return null;
  return {
    n: int(r.n) || i + 1,
    note: str(r.note, 2000),
    by: normEmail(r.by),
    at: str(r.at, 40),
    readyAt: str(r.readyAt, 40),
    summary: str(r.summary, 1000),
    outputs: (Array.isArray(r.outputs) ? r.outputs : []).map(normalizeOutput).filter(Boolean).slice(0, 4)
  };
}

export function normalizeJob(raw) {
  if (!raw || typeof raw !== "object") return null;
  const id = str(raw.id, 60);
  const creatorEmail = normEmail(raw.creatorEmail);
  const sourceKey = safeKeyUnder(raw.sourceKey, AUTO_EDIT_SOURCE_PREFIX);
  const rounds = (Array.isArray(raw.rounds) ? raw.rounds : []).map(normalizeRound).filter(Boolean).slice(-20);
  // desk429: a video that arrived finished has no recording behind it, only its files.
  const finished = !sourceKey && rounds.some((r) => r.outputs.length);
  if (!AUTO_EDIT_ID.test(id) || !creatorEmail.includes("@") || (!sourceKey && !finished)) return null;
  return {
    id,
    creatorEmail,
    creatorName: str(raw.creatorName, 120),
    title: str(raw.title, 200) || "Video",
    // desk385: from the script this video was recorded from (the edit desk finds it by the spoken words).
    name: str(raw.name, 200),
    captions: (Array.isArray(raw.captions) ? raw.captions : []).map((c) => str(c, 5000)).filter(Boolean).slice(0, 5),
    sourceKey,
    sourceName: str(raw.sourceName, 200),
    sourceSize: int(raw.sourceSize),
    itemId: str(raw.itemId, 120),
    state: AUTO_EDIT_STATES.includes(raw.state) ? raw.state : "waiting",
    stage: str(raw.stage, 200),
    error: str(raw.error, 500),
    rounds: rounds.length ? rounds : [{ n: 1, note: "", by: "", at: str(raw.createdAt, 40), readyAt: "", summary: "", outputs: [] }],
    createdAt: str(raw.createdAt, 40) || new Date().toISOString(),
    createdBy: normEmail(raw.createdBy),
    updatedAt: str(raw.updatedAt, 40) || new Date().toISOString(),
    sentAt: str(raw.sentAt, 40)
  };
}

export function normalizeAutoEditDoc(body) {
  const src = body && typeof body === "object" ? body : {};
  const styles = {};
  for (const [mail, st] of Object.entries(src.styles && typeof src.styles === "object" ? src.styles : {}).slice(0, 200)) {
    const e = normEmail(mail);
    if (e.includes("@") && st && typeof st === "object") styles[e] = { ready: !!st.ready, name: str(st.name, 80) };
  }
  return {
    version: 1,
    updatedAt: str(src.updatedAt, 40),
    deskSeenAt: str(src.deskSeenAt, 40),
    styles,
    jobs: (Array.isArray(src.jobs) ? src.jobs : []).map(normalizeJob).filter(Boolean).slice(0, KEEP_JOBS)
  };
}

function fail(message, status, code) {
  const err = new Error(message);
  err.status = status;
  err.code = code;
  return err;
}

export async function readAutoEditDoc(env) {
  const bucket = mediaBucket(env);
  if (!bucket) throw fail("Video storage is not available", 503, "media_missing");
  const obj = await bucket.get(AUTO_EDIT_R2_KEY);
  if (!obj) return { doc: normalizeAutoEditDoc({}), etag: "" };
  return { doc: normalizeAutoEditDoc(JSON.parse(await new Response(obj.body).text())), etag: obj.etag || "" };
}

/**
 * Read → change → write; retries when someone else wrote in between. `change(doc)` edits the doc
 * in place and returns nothing, `false` for "no write needed", or { error, status, code } to stop.
 */
export async function updateAutoEditDoc(env, change, attempts = 6) {
  const bucket = mediaBucket(env);
  if (!bucket) throw fail("Video storage is not available", 503, "media_missing");
  for (let i = 0; i < attempts; i += 1) {
    if (i > 0) await new Promise((r) => setTimeout(r, 20 + Math.floor(Math.random() * 60 * i)));
    const { doc, etag } = await readAutoEditDoc(env);
    const out = await change(doc);
    if (out && out.error) return { stop: out, doc };
    if (out === false) return { doc };
    const saved = normalizeAutoEditDoc({ ...doc, updatedAt: new Date().toISOString() });
    const put = await bucket.put(AUTO_EDIT_R2_KEY, JSON.stringify(saved), {
      httpMetadata: { contentType: "application/json" },
      ...(etag ? { onlyIf: { etagMatches: etag } } : {}) // no doc yet: first write
    });
    if (put !== null) return { doc: saved };
  }
  throw fail("Someone else changed this at the same moment, please try again", 409, "conflict");
}

export function currentRound(job) {
  return job.rounds[job.rounds.length - 1];
}

/** One edited file of a job, as the Control panel names it when approving. */
export function outputId(job, round, output) {
  return `${job.id}:${round.n}:${output.key.split("/").slice(-2).join("/")}`;
}

function videoRow(job, round, output, latest) {
  return {
    id: outputId(job, round, output),
    source: "auto-edit",
    jobId: job.id,
    round: round.n,
    latest,
    creatorEmail: job.creatorEmail,
    title: output.name || job.name || `${job.title} - ${output.label}`,
    caption: output.caption || job.captions[0] || "",
    label: output.label,
    videoUrl: mediaUrl(output.key),
    size: output.size,
    readyAt: round.readyAt || job.updatedAt
  };
}

/**
 * Rows for the files `keep` accepts, newest first, each file once. Read straight from the jobs, so
 * nothing is listed twice and earlier jobs show up by themselves. `latest` = the newest round listed.
 */
function videoRows(jobs, keep) {
  const rows = [];
  for (const job of jobs) {
    const rounds = job.rounds.filter((r) => r.outputs.some(keep)).reverse();
    const seen = new Set();
    for (const r of rounds) {
      for (const o of r.outputs) {
        if (!keep(o) || seen.has(o.key)) continue;
        seen.add(o.key);
        rows.push([videoRow(job, r, o, r === rounds[0]), o, job]);
      }
    }
  }
  return rows.sort((a, b) => b[0].readyAt.localeCompare(a[0].readyAt)); // same time: the desk's own order
}

/** desk387: trial cuts are the Main Admin's to post; creators get the normal versions only. */
export function isTrial(output) {
  return /^trial\b/i.test(output.label);
}

/**
 * desk384: the Content Library gets only what the Main Admin approved. Empty email = the Main Admin:
 * every creator's videos, trial cuts included.
 */
export function libraryVideos(doc, creatorEmail) {
  const mail = normEmail(creatorEmail);
  return videoRows(doc.jobs.filter((j) => !mail || j.creatorEmail === mail), (o) => !!o.approvedAt && !(mail && isTrial(o))).map(([row]) => row);
}

/**
 * desk384: Approval & Review (Main Admin only): the newest round of every job, waiting or approved,
 * and whatever was approved earlier. An older round nobody approved is out of date, so it is left out.
 */
export function reviewVideos(doc) {
  return videoRows(doc.jobs, (o) => !o.removedAt)
    .filter(([row, o]) => row.latest || o.approvedAt)
    .map(([row, o, job]) => ({ ...row, creatorName: job.creatorName, file: job.title, captions: job.captions, approvedAt: o.approvedAt }));
}

/** desk386: files of the newest round that nobody approved or took off the list yet. */
export function undecidedOutputs(job) {
  if (job.state !== "ready" && job.state !== "sent") return [];
  return currentRound(job).outputs.filter((o) => !o.approvedAt && !o.removedAt);
}

/** "Edit it again with this note": a new round, back in line. Used by Lucky's page and the signed desk. */
export function addRound(job, note, by) {
  if (job.state !== "ready" && job.state !== "sent") return { error: "This video is not ready yet", status: 409, code: "bad_state" };
  if (!note) return { error: "Write what needs to change", status: 400, code: "bad_input" };
  if (!job.sourceKey) return { error: "This video came in finished, so it can't be edited here", status: 409, code: "finished" }; // desk429
  const at = new Date().toISOString();
  job.rounds.push({ n: currentRound(job).n + 1, note, by, at, readyAt: "", summary: "", outputs: [] });
  Object.assign(job, { state: "waiting", stage: "", error: "", updatedAt: at });
}

/** What Lucky's page gets: playable links instead of storage keys. */
export function publicJob(job, styles) {
  const style = (styles || {})[job.creatorEmail];
  return {
    id: job.id,
    creatorEmail: job.creatorEmail,
    creatorName: job.creatorName,
    title: job.title,
    sourceName: job.sourceName,
    sourceSize: job.sourceSize,
    sourceUrl: mediaUrl(job.sourceKey || (job.rounds[0].outputs[0] || {}).key),
    state: job.state,
    held: job.state === "waiting" && !(style && style.ready),
    stage: job.stage,
    error: job.error,
    rounds: job.rounds.map((r) => ({
      n: r.n, note: r.note, at: r.at, readyAt: r.readyAt, summary: r.summary,
      outputs: r.outputs.map((o) => ({ label: o.label, url: mediaUrl(o.key), size: o.size }))
    })),
    createdAt: job.createdAt,
    updatedAt: job.updatedAt,
    sentAt: job.sentAt
  };
}
