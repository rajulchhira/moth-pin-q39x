import { json, readTicket } from "./auth.js";
import { learnerCookie } from "./session.js";

export async function handler(event) {
  const qs = event.queryStringParameters || {};
  const path = String(event.path || event.rawUrl || "");
  let id = qs.ticket || "";
  if (!id) {
    const marker = "/ticket/";
    const i = path.lastIndexOf(marker);
    if (i >= 0) id = path.slice(i + marker.length).split("?")[0];
  }
  try {
    id = decodeURIComponent(id);
  } catch {
    id = String(id || "");
  }
  const row = readTicket(id);
  if (!row) return json({ error: "Login ticket expired. Try again." }, 400);
  const out = json({ user: row.user, provider: row.provider || "telegram" });
  // Tickets are server-signed: Telegram after its own hash check, Google after our server
  // exchanged the OAuth code with Google itself. Sign the learner in for a Telegram login or
  // a Google address Google has verified (Control's Google button relies on this too).
  const provider = row.provider || "telegram";
  const verifiedGoogle = provider === "google" && row.user && row.user.emailVerified === true;
  if ((provider === "telegram" || verifiedGoogle) && row.user && row.user.email) {
    const cookie = learnerCookie(row.user.email);
    if (cookie) out.headers["Set-Cookie"] = cookie;
  }
  return out;
}
