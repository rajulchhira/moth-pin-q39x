/**
 * Control → Telegram (owner / superadmin only). desk321
 *   GET  /api/telegram/queue                         today's drafts (filled on open) + history
 *   POST { action: "approve", id, text, image?, useImage }  post a draft (edited text, canvas PNG)
 *   POST { action: "skip", id }                       drop a draft
 *   POST { action: "post", text, image? }             the owner's own post
 * Nothing reaches the channel without one of these POSTs.
 */
import { pagesHandler } from "../../_shared/adapt.js";
import { assertMutate, parseJsonBody, resolveSocialActor, socialCors, socialJson } from "../../_shared/social-auth.js";
import { approveDraft, channelConfig, checkBot, ensureDrafts, postCustom, skipDraft } from "../../_shared/telegram-channel.js";

function view(env, queue, added, bot) {
  const { token, chat } = channelConfig(env);
  return {
    ok: true,
    channel: chat,
    botReady: Boolean(token),
    bot,
    added: added || 0,
    pending: queue.items.filter((i) => i.status === "pending"),
    history: queue.items.filter((i) => i.status !== "pending").slice(0, 20)
  };
}

async function handler(event) {
  const origin = String((event.headers || {}).origin || (event.headers || {}).Origin || "");
  if (event.httpMethod === "OPTIONS") return { statusCode: 204, headers: socialCors(origin), body: "" };
  try {
    const body = event.httpMethod === "POST" ? parseJsonBody(event) : {};
    const actor = resolveSocialActor(event, body);
    assertMutate(actor);

    if (event.httpMethod === "GET") {
      const [{ queue, added }, bot] = await Promise.all([ensureDrafts(event.env), checkBot(event.env)]);
      return socialJson(event, view(event.env, queue, added, bot));
    }
    if (event.httpMethod !== "POST") return socialJson(event, { ok: false, error: "Method not allowed" }, 405);

    const image = typeof body.image === "string" && body.image.startsWith("data:image/") ? body.image : "";
    let res;
    if (body.action === "approve") {
      res = await approveDraft(event.env, String(body.id || ""), { text: body.text, image, useImage: body.useImage !== false, actor: actor.email });
    } else if (body.action === "skip") {
      res = await skipDraft(event.env, String(body.id || ""), { actor: actor.email });
    } else if (body.action === "post") {
      res = await postCustom(event.env, { text: body.text, image, actor: actor.email });
    } else {
      return socialJson(event, { ok: false, error: "Unknown action" }, 400);
    }
    if (!res.ok) return socialJson(event, { ok: false, error: res.error }, res.status || 500);
    return socialJson(event, { ok: true, item: res.item });
  } catch (err) {
    return socialJson(event, { ok: false, error: err.message || "Telegram desk error", code: err.code || "" }, err.status || 500);
  }
}

export const onRequest = pagesHandler(handler);
