/**
 * Shared CRM leads store in Cloudflare KV (SALES binding).
 *   leads:v1 = { version, updatedAt, updatedBy, leads: [...] }
 *
 * Keeps name + phone + email so Control Students can show Mobile even when
 * the learner never saved a phone on auth_user (Google / OTP accounts).
 */

import { salesKv } from "./catalog.js";

export const LEADS_KV_KEY = "leads:v1";
const MAX_LEADS = 5000;

function normEmail(email) {
  return String(email || "").trim().toLowerCase();
}

function validEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function cleanPhone(raw) {
  return String(raw || "").replace(/[\r\n<>"]/g, "").trim().slice(0, 32);
}

export function emptyLeadsDoc() {
  return {
    version: 1,
    updatedAt: "",
    updatedBy: "",
    leads: []
  };
}

export function sanitizeLead(row) {
  if (!row || typeof row !== "object" || Array.isArray(row)) return null;
  const id = String(row.id || "").trim().slice(0, 80);
  if (!id) return null;
  const email = normEmail(row.email);
  // Leads may be phone-only (no email) — keep them if they have a phone or name.
  const phone = cleanPhone(row.phone);
  const name = String(row.name || "").replace(/[\r\n<>"]/g, "").trim().slice(0, 120);
  if (!email && !phone && !name) return null;
  if (email && !validEmail(email)) return null;
  // Never store the owner's test-access email as a CRM lead.
  if (email === "saurabh.rajak.9@gmail.com") return null;
  return {
    id,
    name,
    email: email || "",
    phone,
    source: String(row.source || "").trim().slice(0, 60),
    creatorEmail: normEmail(row.creatorEmail),
    status: String(row.status || "NEW").trim().slice(0, 40),
    notes: String(row.notes || "").trim().slice(0, 4000),
    followUp: String(row.followUp || "").trim().slice(0, 40),
    history: Array.isArray(row.history) ? row.history.slice(0, 50) : [],
    at: String(row.at || row.created || new Date().toISOString())
  };
}

function mergeLeads(existing, incoming) {
  const map = new Map();
  (Array.isArray(existing) ? existing : []).forEach((row) => {
    if (row?.id) map.set(String(row.id), row);
  });
  (Array.isArray(incoming) ? incoming : []).forEach((row) => {
    if (!row?.id) return;
    const prev = map.get(String(row.id));
    if (!prev) {
      map.set(String(row.id), row);
      return;
    }
    // Prefer newer non-empty phone / fields.
    const prevAt = Date.parse(prev.at || "") || 0;
    const nextAt = Date.parse(row.at || "") || 0;
    const newer = nextAt >= prevAt ? row : prev;
    const older = newer === row ? prev : row;
    map.set(String(row.id), {
      ...older,
      ...newer,
      phone: cleanPhone(newer.phone) || cleanPhone(older.phone),
      email: normEmail(newer.email) || normEmail(older.email),
      name: String(newer.name || older.name || "").trim(),
      notes: newer.notes || older.notes || "",
      followUp: newer.followUp || older.followUp || "",
      history: Array.isArray(newer.history) && newer.history.length
        ? newer.history
        : (older.history || [])
    });
  });
  return Array.from(map.values())
    .sort((a, b) => String(b.at || "").localeCompare(String(a.at || "")))
    .slice(0, MAX_LEADS);
}

export function normalizeLeadsDoc(body, actorEmail) {
  const src = body && typeof body === "object" ? body : {};
  return {
    version: 1,
    updatedAt: new Date().toISOString(),
    updatedBy: normEmail(actorEmail),
    leads: mergeLeads([], (Array.isArray(src.leads) ? src.leads : []).map(sanitizeLead).filter(Boolean))
  };
}

export function mergeLeadsDocs(base, incoming, actorEmail) {
  const a = base && typeof base === "object" ? base : emptyLeadsDoc();
  const b = incoming && typeof incoming === "object" ? incoming : {};
  return normalizeLeadsDoc({
    leads: mergeLeads(
      (a.leads || []).map(sanitizeLead).filter(Boolean),
      (b.leads || []).map(sanitizeLead).filter(Boolean)
    )
  }, actorEmail);
}

export async function readLeadsDoc(env) {
  const kv = salesKv(env);
  if (!kv) return { ok: false, missing: "kv", doc: emptyLeadsDoc() };
  try {
    const raw = await kv.get(LEADS_KV_KEY);
    if (!raw) return { ok: true, missing: "empty", doc: emptyLeadsDoc() };
    const parsed = JSON.parse(raw);
    const doc = normalizeLeadsDoc(parsed, parsed?.updatedBy || "");
    if (parsed?.updatedAt) doc.updatedAt = parsed.updatedAt;
    if (parsed?.updatedBy) doc.updatedBy = String(parsed.updatedBy);
    return { ok: true, missing: null, doc };
  } catch (err) {
    return { ok: false, missing: "parse", doc: emptyLeadsDoc(), error: String(err?.message || err) };
  }
}

export async function mergeWriteLeadsDoc(env, body, actorEmail) {
  const current = await readLeadsDoc(env);
  const next = mergeLeadsDocs(current.doc, body, actorEmail);
  const kv = salesKv(env);
  if (!kv) return null;
  await kv.put(LEADS_KV_KEY, JSON.stringify(next));
  return next;
}
