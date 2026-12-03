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
  // Telegram tickets are server-signed after Telegram's own hash check → sign the learner in.
  // (Google still goes through the email-code step, which signs in at verify-otp.)
  if ((row.provider || "telegram") === "telegram" && row.user && row.user.email) {
    const cookie = learnerCookie(row.user.email);
    if (cookie) out.headers["Set-Cookie"] = cookie;
  }
  return out;
}
