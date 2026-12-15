/**
 * POST /api/creator/script-intake — scripts the owner posts by signed request.
 *
 * Body (signed, see _shared/script-intake.js):
 *   { action: "creators" }                                   → active creators (name + email)
 *   { action: "push", creatorEmail, id, name, docx }         → add / replace a posted script
 *   { action: "remove", creatorEmail, id }                   → take back a posted script
 */

import { injectEnv } from "../../_shared/adapt.js";
import { readStaffDoc } from "../../_shared/catalog.js";
import {
  POSTED_ACTOR,
  assertCreatorExists,
  buildStudioMediaKey,
  deleteStudioMedia,
  normalizeStudioItem,
  postedItemId,
  putStudioMedia,
  updateStudioDoc
} from "../../_shared/creator-studio.js";
import { isLuckyYadavStaff } from "../../_shared/lucky-yadav.js";
import {
  DOCX_MIME,
  INTAKE_ID,
  INTAKE_MAX_BYTES,
  INTAKE_PUBLIC_KEY,
  fromBase64,
  isDocx,
  verifyIntakeSignature
} from "../../_shared/script-intake.js";
import { normEmail } from "../../_shared/staff-auth.js";

const MAX_BODY = Math.ceil(INTAKE_MAX_BYTES * 4 / 3) + 4096;

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }
  });
}

function fail(status, code, error) {
  return json({ ok: false, code, error }, status);
}

async function listCreators(env) {
  const res = await readStaffDoc(env);
  if (!res.ok) return fail(503, "staff_unavailable", "Creator list is unavailable");
  const creators = (res.doc.staff || [])
    .filter((r) => r && !["suspended", "inactive"].includes(String(r.status || "active").toLowerCase()))
    .filter((r) => r.creatorEnabled || String(r.role || "").toLowerCase() === "creator")
    .filter((r) => String(r.role || "").toLowerCase() !== "editor")
    .filter((r) => !isLuckyYadavStaff({ email: normEmail(r.email), name: r.name }))
    .map((r) => ({ name: String(r.name || ""), email: normEmail(r.email) }));
  return json({ ok: true, creators });
}

async function pushScript(env, body, email, id) {
  const name = String(body.name || "").replace(/[\u0000-\u001f]+/g, " ").trim().slice(0, 195);
  if (!name) return fail(400, "bad_input", "Script name required");
  const bytes = fromBase64(body.docx);
  if (!isDocx(bytes) || bytes.length > INTAKE_MAX_BYTES) return fail(400, "bad_file", "A .docx up to 2 MB is required");

  const filename = /\.docx$/i.test(name) ? name : `${name}.docx`;
  const mediaKey = buildStudioMediaKey(`${id}-${crypto.randomUUID()}`, "script.docx");
  await putStudioMedia(env, mediaKey, new Blob([bytes]), DOCX_MIME);

  let oldKey = "";
  let replaced = false;
  try {
    await updateStudioDoc(env, email, POSTED_ACTOR, (doc) => {
      const list = (doc.scripts || []).slice();
      const at = list.findIndex((r) => r.id === id);
      oldKey = at >= 0 ? list[at].mediaKey : "";
      replaced = at >= 0;
      const item = normalizeStudioItem({
        id,
        name: filename,
        size: bytes.length,
        mime: DOCX_MIME,
        mediaKey,
        uploadedAt: new Date().toISOString(),
        uploadedBy: POSTED_ACTOR,
        source: "control",
        readOnly: true,
        format: at >= 0 ? list[at].format : "" // new ones: short / long comes from the id
      }, "scripts");
      if (at >= 0) list.splice(at, 1);
      return { ...doc, scripts: [item, ...list] };
    });
  } catch (err) {
    await deleteStudioMedia(env, mediaKey).catch(() => {});
    throw err;
  }
  if (oldKey && oldKey !== mediaKey) await deleteStudioMedia(env, oldKey).catch(() => {});
  return json({ ok: true, id, replaced });
}

async function removeScript(env, email, id) {
  let oldKey = "";
  await updateStudioDoc(env, email, POSTED_ACTOR, (doc) => {
    const item = (doc.scripts || []).find((r) => r.id === id);
    oldKey = item ? item.mediaKey : "";
    if (!item) return { error: "Not found" };
    return { ...doc, scripts: doc.scripts.filter((r) => r.id !== id) };
  });
  if (oldKey) await deleteStudioMedia(env, oldKey).catch(() => {});
  return json({ ok: true, id, removed: !!oldKey });
}

export async function onRequest(context) {
  const { request, env } = context;
  injectEnv(env);
  if (request.method !== "POST") return fail(405, "method", "Method not allowed");
  if (Number(request.headers.get("Content-Length") || 0) > MAX_BODY) return fail(413, "too_large", "Too large");
  const raw = await request.text();
  if (raw.length > MAX_BODY) return fail(413, "too_large", "Too large");
  const signed = await verifyIntakeSignature({
    timestamp: request.headers.get("X-Script-Timestamp"),
    signature: request.headers.get("X-Script-Signature"),
    body: raw,
    publicKey: env.SCRIPT_INTAKE_PUBLIC_KEY || INTAKE_PUBLIC_KEY // env only for rotating the key
  });
  if (!signed) return fail(401, "unauthorized", "Unauthorized");

  let body;
  try { body = JSON.parse(raw); } catch { body = null; }
  if (!body || typeof body !== "object") return fail(400, "bad_input", "Invalid JSON");
  try {
    if (body.action === "creators") return await listCreators(env);
    const email = normEmail(body.creatorEmail || "");
    const id = postedItemId(body.id);
    if (!INTAKE_ID.test(id)) return fail(400, "bad_id", "Invalid script id");
    // Taking a script back must still work after the creator's account was removed.
    if (body.action === "remove" && email.includes("@")) return await removeScript(env, email, id);
    if (body.action !== "push") return fail(400, "bad_action", "Unknown action");
    if (!(await assertCreatorExists(env, email))) return fail(404, "creator_not_found", "Creator not found");
    return await pushScript(env, body, email, id);
  } catch (err) {
    console.error("script-intake", (err && err.message) || err);
    return fail((err && err.status) || 500, (err && err.code) || "error", "Could not save the script");
  }
}
