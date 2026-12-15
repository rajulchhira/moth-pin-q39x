/**
 * Signed script intake: the owner's script CRM (separate server) drops scripts into a
 * creator's Scripts page, the same place Control posts them.
 *
 * Auth is an Ed25519 signature, so no shared secret lives here: only that server holds the
 * private key. Signed text is `${timestamp}.${raw request body}`; timestamps older than
 * 5 minutes are refused. Items it makes are always `factory_*`, and it can only replace or
 * take back those, never a script Control or a creator added.
 */

export const INTAKE_PUBLIC_KEY = "OjG7RHzQ47q2BMiGOv/hjOAQmv4flLhkRK8YdMXjo3k=";
export const INTAKE_MAX_SKEW_MS = 5 * 60 * 1000;
export const INTAKE_MAX_BYTES = 2 * 1024 * 1024;
export const INTAKE_ACTOR = "script-crm@bizgarh.in";
export const INTAKE_ID = /^factory_(reel|yt)_\d{1,9}$/;
export const DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

export function fromBase64(text) {
  try {
    const bin = atob(String(text || ""));
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
    return out;
  } catch {
    return null;
  }
}

export async function verifyIntakeSignature({ timestamp, signature, body, now = Date.now(), publicKey = INTAKE_PUBLIC_KEY }) {
  if (!/^\d{13}$/.test(String(timestamp || ""))) return false;
  if (Math.abs(now - Number(timestamp)) > INTAKE_MAX_SKEW_MS) return false;
  const sig = fromBase64(signature);
  const raw = fromBase64(publicKey);
  if (!sig || sig.length !== 64 || !raw || raw.length !== 32) return false;
  try {
    const key = await crypto.subtle.importKey("raw", raw, { name: "Ed25519" }, false, ["verify"]);
    return await crypto.subtle.verify({ name: "Ed25519" }, key, sig, new TextEncoder().encode(`${timestamp}.${body}`));
  } catch {
    return false;
  }
}

/** A .docx is a zip: it starts with "PK\x03\x04". */
export function isDocx(bytes) {
  return !!bytes && bytes.length > 100 && bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 3 && bytes[3] === 4;
}
