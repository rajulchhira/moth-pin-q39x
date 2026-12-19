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
 * videos themselves, in their Content Library (desk383, libraryVideos below).
 * The "_" key prefix keeps /api/media from ever serving it.
 */

import { mediaBucket } from "./media.js";
import { normEmail } from "./staff-auth.js";

export const AUTO_EDIT_R2_KEY = "_private/auto-edit/v1.json";
export const AUTO_EDIT_SOURCE_PREFIX = "creator-studio/auto-edit/";
export const AUTO_EDIT_OUTPUT_PREFIX = "creator-studio/final/auto/";
export const AUTO_EDIT_PUBLIC_KEY = "GW43eKL83I9Y5/zAXvBa6T9ZeqQ89gYFuv0tLh8/vhY=";
export const AUTO_EDIT_STATES = Object.freeze(["waiting", "editing", "ready", "sent", "failed"]);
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
  return key ? { label: str(o.label, 60) || "Edited video", key, size: int(o.size) } : null;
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
  if (!/^ae_[a-z0-9_]+$/.test(id) || !creatorEmail.includes("@") || !sourceKey) return null;
  const rounds = (Array.isArray(raw.rounds) ? raw.rounds : []).map(normalizeRound).filter(Boolean).slice(-20);
  return {
    id,
    creatorEmail,
    creatorName: str(raw.creatorName, 120),
    title: str(raw.title, 200) || "Video",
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

/**
 * desk383: every edited video for the Content Library, newest first, one row per file.
 * Read straight from the jobs, so nothing can be listed twice, earlier jobs show up by themselves
 * and a deleted job takes its rows with it. The notes Lucky wrote stay out.
 * `creatorEmail` empty = every creator (Main Admin).
 */
export function libraryVideos(doc, creatorEmail) {
  const mail = normEmail(creatorEmail);
  const rows = [];
  for (const job of doc.jobs) {
    if (mail && job.creatorEmail !== mail) continue;
    const done = job.rounds.filter((r) => r.outputs.length);
    const seen = new Set();
    for (const r of done.slice().reverse()) { // newest round first: a file reused later counts as latest
      for (const o of r.outputs) {
        if (seen.has(o.key)) continue;
        seen.add(o.key);
        rows.push({
          id: `${job.id}:${r.n}:${o.key.split("/").slice(-2).join("/")}`,
          source: "auto-edit",
          jobId: job.id,
          round: r.n,
          latest: r === done[done.length - 1],
          creatorEmail: job.creatorEmail,
          title: `${job.title} - ${o.label}`,
          videoUrl: mediaUrl(o.key),
          size: o.size,
          readyAt: r.readyAt || job.updatedAt
        });
      }
    }
  }
  return rows.sort((a, b) => b.readyAt.localeCompare(a.readyAt)); // same time: the desk's own order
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
    sourceUrl: mediaUrl(job.sourceKey),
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
