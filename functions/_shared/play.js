/**
 * Google Play Billing, server side (desk403): the app takes the money through Google Play,
 * and the course opens only after Google itself confirms the purchase here.
 *
 * Needs PLAY_SERVICE_ACCOUNT_JSON in Cloudflare Pages env: the whole key file (JSON) of a
 * Google Cloud service account that was invited in Play Console with permission to view
 * financial data and manage orders. Never put it in git or in the app.
 */

const PACKAGE = "com.bizgarh.bizgarh_mobile";
const API = "https://androidpublisher.googleapis.com/androidpublisher/v3/applications/" + PACKAGE;
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const SCOPE = "https://www.googleapis.com/auth/androidpublisher";

function serviceAccount() {
  const g = globalThis.process && globalThis.process.env ? globalThis.process.env : {};
  const raw = String(g.PLAY_SERVICE_ACCOUNT_JSON || "").trim();
  if (!raw) return null;
  try {
    const doc = JSON.parse(raw);
    if (doc && doc.client_email && doc.private_key) {
      return { email: String(doc.client_email), key: String(doc.private_key).replace(/\\n/g, "\n") };
    }
  } catch { /* not the key file */ }
  return null;
}

export function playReady() {
  return !!serviceAccount();
}

/** Play product ids allow only a-z, 0-9, "_" and "."; the same id is typed in Play Console. */
export function playProductId(courseId) {
  const id = String(courseId || "").trim().toLowerCase().replace(/[^a-z0-9_.]+/g, "_");
  return id ? "course_" + id : "";
}

/** The one catalog course sold as this Play product, or "" when none or more than one match. */
export function courseForProduct(catalogDoc, productId) {
  const edits = catalogDoc && catalogDoc.edits && typeof catalogDoc.edits === "object" ? Object.keys(catalogDoc.edits) : [];
  const extras = (Array.isArray(catalogDoc && catalogDoc.extras) ? catalogDoc.extras : []).map((c) => String((c && c.id) || ""));
  const hits = Array.from(new Set(edits.concat(extras))).filter((id) => id && playProductId(id) === productId);
  return hits.length === 1 ? hits[0] : "";
}

export async function sha256Hex(text) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(String(text)));
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** What the app hands to Google with the purchase: ties it to one Bizgarh account, no email in it. */
export function playAccountId(email) {
  return sha256Hex("bizgarh-play:" + String(email || "").trim().toLowerCase());
}

function b64url(bytes) {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

let cached = { email: "", token: "", until: 0 };

async function accessToken() {
  const sa = serviceAccount();
  if (!sa) throw playError("Google Play is not configured", 503);
  const now = Math.floor(Date.now() / 1000);
  if (cached.token && cached.email === sa.email && cached.until > now + 60) return cached.token;
  const text = new TextEncoder();
  const head = b64url(text.encode(JSON.stringify({ alg: "RS256", typ: "JWT" })));
  const claims = b64url(text.encode(JSON.stringify({ iss: sa.email, scope: SCOPE, aud: TOKEN_URL, iat: now, exp: now + 3600 })));
  const der = Uint8Array.from(atob(sa.key.replace(/-----[^-]+-----/g, "").replace(/\s+/g, "")), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey("pkcs8", der, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, text.encode(head + "." + claims));
  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: head + "." + claims + "." + b64url(new Uint8Array(sig))
    }).toString()
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.access_token) throw playError("Google Play login failed", 503);
  cached = { email: sa.email, token: data.access_token, until: now + (Number(data.expires_in) || 3600) };
  return cached.token;
}

function playError(message, status) {
  const err = new Error(message);
  err.status = status;
  return err;
}

function tokenUrl(productId, purchaseToken) {
  return `${API}/purchases/products/${encodeURIComponent(productId)}/tokens/${encodeURIComponent(purchaseToken)}`;
}

/**
 * Google's own record of a purchase. Throws status 400 when Google does not know it, and
 * 503 for anything that is worth trying again.
 */
export async function fetchPlayPurchase(productId, purchaseToken) {
  const auth = await accessToken();
  const res = await fetch(tokenUrl(productId, purchaseToken), { headers: { Authorization: "Bearer " + auth } });
  if (res.ok) {
    const data = await res.json().catch(() => null);
    if (data && typeof data === "object") return data;
  }
  if (res.status === 400 || res.status === 404 || res.status === 410) {
    throw playError("Google Play does not recognise this purchase", 400);
  }
  throw playError("Google Play did not answer", 503);
}

/**
 * Tells Google the course was delivered. Without this Google refunds the buyer after three
 * days. Consuming also lets another Bizgarh account on the same phone buy the course; who
 * owns what is kept on our side. Returns false when it has to be tried again.
 */
export async function consumePlayPurchase(productId, purchaseToken) {
  try {
    const auth = await accessToken();
    const res = await fetch(tokenUrl(productId, purchaseToken) + ":consume", {
      method: "POST",
      headers: { Authorization: "Bearer " + auth }
    });
    return res.ok;
  } catch {
    return false;
  }
}
