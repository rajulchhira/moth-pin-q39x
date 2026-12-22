/**
 * Video editing workflow API (desk336).
 *
 * GET    — queue items + creators + counts (creators see only their own, creator-safe view)
 * POST   — { id, videoUrl, name?, note? } editor attaches a final cut → "Editing"
 * PATCH  — { id, action, note?, meta? }
 *            admin:   set_status (desk342: the Approval & Review status menu), send_to_client → "Client Review",
 *                     admin_feedback → back to "Editing",
 *                     complete (needs creator approval + title/description/hashtags) → "Completed"
 *            creator: creator_approve, creator_deny (desk392: its note reaches the admin, never Lucky),
 *                     creator_request_changes → back to "Editing"
 *          desk342: "Under Review" = the admin checks the creator's raw video; Lucky sees a video
 *          only after the admin moves it to "Editing".
 * DELETE — { id, version: "latest" } editor withdraws an unreviewed cut; { id } owner removes the item
 *
 * Raw items are created by /api/creator/studio when a creator uploads a recording.
 * Auth: HttpOnly bg_staff cookie.
 */

import { pagesHandler } from "../../_shared/adapt.js";
import { readStaffDoc } from "../../_shared/catalog.js";
import {
  STATUS_LABELS,
  backfillRawQueue,
  canAccessEditorCrm,
  canAdminReview,
  canCreatorDecide,
  canMutateEditorUpload,
  creatorSafeItem,
  editorCanSee,
  editorSafeItem,
  findRawMatch,
  findEditTarget,
  editorCanUploadTo,
  isCreatorVideoRow,
  EDITOR_STATUSES,
  emptyWorkflowDoc,
  latestVersion,
  logEvent,
  normalizeItem,
  normalizeHashtags,
  readWorkflowDoc,
  updateWorkflowDoc,
  resolveEditorActor,
  workflowStats
} from "../../_shared/editor-workflow.js";
import { libraryVideos, readAutoEditDoc, reviewVideos } from "../../_shared/auto-edit.js";
import { normEmail } from "../../_shared/staff-auth.js";
import { deleteStudioMedia, readStudioDoc, updateStudioDoc } from "../../_shared/creator-studio.js";
import { parseJsonBody, socialCors, socialJson } from "../../_shared/social-auth.js";

function creatorPhoto(raw) {
  const v = String(raw || "").trim();
  if (!v) return "";
  if (v.startsWith("data:")) return v.length <= 200 * 1024 && /^data:image\//i.test(v) ? v : "";
  return /^(\/|https:\/\/)/.test(v) ? v.slice(0, 2000) : "";
}

export function creatorDirectory(staffRows) {
  return (Array.isArray(staffRows) ? staffRows : [])
    .filter((r) => {
      if (!r || !r.email) return false;
      const role = String(r.role || "").toLowerCase();
      if (role === "owner" || role === "superadmin" || role === "editor") return false;
      const status = String(r.status || "active").toLowerCase();
      if (status === "suspended" || status === "inactive") return false;
      return !!(r.creatorEnabled || role === "creator");
    })
    .map((r) => ({
      email: normEmail(r.email),
      name: String(r.name || ""),
      // desk334: the live DP from the staff doc, so Lucky's tiles never rely on a stale local copy.
      photo: creatorPhoto(r.photo),
      status: String(r.status || "active"),
      contentProduction: {
        scriptsPending: Math.max(0, Math.floor(Number(r.contentProduction?.scriptsPending) || 0)),
        inEditing: Math.max(0, Math.floor(Number(r.contentProduction?.inEditing) || 0)),
        awaitingApproval: Math.max(0, Math.floor(Number(r.contentProduction?.awaitingApproval) || 0)),
        videosDelivered: Math.max(0, Math.floor(Number(r.contentProduction?.videosDelivered) || 0))
      }
    }));
}

/** desk392: one saved item as this caller may see it. */
const forActor = (actor, item, luckyView) => (actor.isOwner && !luckyView ? item : editorSafeItem(item));

/**
 * desk373: Control opens Lucky's CRM as Owner with ?view=lucky. The owner keeps full rights, but the
 * list is exactly the one Lucky gets. Only an owner can ask for it, and it only narrows what they see.
 */
function isLuckyView(actor, event) {
  const qs = event.queryStringParameters || {};
  return !!(actor && actor.isOwner && String(qs.view || "") === "lucky");
}

function scopedItems(actor, items, luckyView) {
  const list = Array.isArray(items) ? items : [];
  if (!actor) return [];
  // desk344: one row per video the creator uploaded (see isCreatorVideoRow).
  if (actor.isOwner && !luckyView) return list.filter(isCreatorVideoRow);
  // Lucky / editors: every creator, but only videos the Main Admin moved past Under Review (desk342).
  if (luckyView || actor.isEditor || actor.isLucky) return list.filter(editorCanSee).map(editorSafeItem);
  // desk336: creators see their own items only, without unsent cuts or internal admin feedback.
  if (actor.isCreator) return list.filter((x) => x.creatorEmail === actor.email && isCreatorVideoRow(x)).map(creatorSafeItem);
  return [];
}

/** Only files Lucky uploaded through Final Video Uploads are removed with the item. */
function finalVideoMediaKey(videoUrl) {
  const m = /^\/api\/media\/(creator-studio\/final\/[^?#]+)/.exec(String(videoUrl || ""));
  if (!m) return "";
  try {
    return m[1].split("/").map(decodeURIComponent).join("/");
  } catch {
    return "";
  }
}

function padStat(n) {
  const v = Math.max(0, Math.floor(Number(n) || 0));
  return v < 10 ? String(v).padStart(2, "0") : String(v);
}

async function handler(event) {
  const origin = String((event.headers || {}).origin || (event.headers || {}).Origin || "");
  if (event.httpMethod === "OPTIONS") {
    return { statusCode: 204, headers: socialCors(origin), body: "" };
  }

  try {
    const actor = await resolveEditorActor(event.env, event);
    if (!actor || !canAccessEditorCrm(actor)) {
      return socialJson(event, { ok: false, error: "Sign in as an editor, creator, or owner", code: "unauthorized" }, 401);
    }

    const luckyView = isLuckyView(actor, event);
    // desk373: a final the owner uploads from Lucky's CRM stays unassigned, so Lucky can keep working on it.
    const assignTo = luckyView ? "" : actor.email;

    // Editors must not use this session for Control — role is enforced here and on /control UI.
    if (actor.isEditor === false && !actor.isOwner && !actor.isCreator) {
      return socialJson(event, { ok: false, error: "Forbidden", code: "forbidden" }, 403);
    }

    if (event.httpMethod === "GET") {
      // desk337 + desk344: every load syncs the queue with the creators' real Recording Submissions —
      // missing recordings are added, recordings the creator no longer has leave the queue.
      // The admin / Lucky sync every creator; a creator syncs their own.
      // desk360: the sync never holds the page for long — wait at most 2.5s, then answer with the
      // queue as it is and let the sync finish in the background (the next poll shows its result).
      const sync = (actor.isOwner || actor.isLucky || actor.isEditor || actor.isCreator) ? (async () => {
        try {
          const staffNow = await readStaffDoc(event.env).catch(() => null);
          const roster = creatorDirectory(staffNow && staffNow.doc && staffNow.doc.staff)
            .filter((c) => actor.isOwner || actor.isLucky || actor.isEditor || c.email === actor.email);
          const groups = await Promise.all(roster.map(async (c) => {
            const res = await readStudioDoc(event.env, c.email).catch(() => null);
            return {
              creatorEmail: c.email,
              creatorName: c.name,
              recordings: (res && res.doc && res.doc.recordings) || [],
              // Only an index actually found in storage may remove rows (never on a read error).
              authoritative: !!(res && res.ok && res.missing === null && res.doc && Array.isArray(res.doc.recordings))
            };
          }));
          if (groups.some((g) => g.recordings.length || g.authoritative)) await backfillRawQueue(event.env, groups, actor.email);
        } catch { /* the queue still loads; the next visit retries */ }
      })() : null;
      if (sync) {
        let timer = null;
        const late = await Promise.race([
          sync.then(() => false),
          new Promise((resolve) => { timer = setTimeout(() => resolve(true), 2500); })
        ]);
        if (timer) clearTimeout(timer);
        if (late && typeof event.waitUntil === "function") event.waitUntil(sync);
      }
      const wf = await readWorkflowDoc(event.env);
      if (!wf.ok && wf.missing === "kv") {
        return socialJson(event, {
          ok: false,
          error: "SALES KV binding missing",
          code: "kv_missing",
          ...emptyWorkflowDoc(),
          creators: [],
          stats: { totalCreators: 0, underReview: 0, editing: 0, clientReview: 0, completed: 0 }
        }, 503);
      }
      // desk384: Auto Edit videos. Approved ones are for the Content Library (the Main Admin: every
      // creator's, a creator: their own); the ones to approve go to the Main Admin only. Lucky has them
      // on his Auto Edit page. The queue loads even if this can't.
      const forLibrary = !luckyView && !actor.isLucky && !actor.isEditor && (actor.isOwner || actor.isCreator);
      const [staffRes, autoDoc] = await Promise.all([
        readStaffDoc(event.env).catch(() => null),
        forLibrary
          ? readAutoEditDoc(event.env).then(({ doc }) => doc).catch(() => null)
          : null
      ]);
      const creators = creatorDirectory(staffRes && staffRes.doc && staffRes.doc.staff);
      const items = scopedItems(actor, wf.doc.items, luckyView);
      // desk342: Lucky's Under Review card still counts videos waiting for the admin (not in his list).
      const itemStats = workflowStats(luckyView || actor.isLucky || actor.isEditor ? wf.doc.items.filter(isCreatorVideoRow) : items);
      // desk336: one count per main status (Under Review / Editing / Client Review / Completed).
      const stats = {
        totalCreators: creators.length,
        underReview: itemStats.underReview,
        editing: itemStats.editing,
        postReview: itemStats.postReview,
        clientReview: itemStats.clientReview,
        completed: itemStats.completed,
        display: {
          totalCreators: padStat(creators.length),
          underReview: padStat(itemStats.underReview),
          editing: padStat(itemStats.editing),
          postReview: padStat(itemStats.postReview),
          clientReview: padStat(itemStats.clientReview),
          completed: padStat(itemStats.completed)
        }
      };
      return socialJson(event, {
        ok: true,
        actor: {
          email: actor.email,
          role: actor.role,
          name: actor.name,
          isEditor: !!actor.isEditor,
          isOwner: !!actor.isOwner,
          isCreator: !!actor.isCreator,
          isLucky: !!actor.isLucky
        },
        items,
        autoEdits: autoDoc ? libraryVideos(autoDoc, actor.isOwner ? "" : actor.email) : [],
        ...(autoDoc && actor.isOwner ? { autoReview: reviewVideos(autoDoc) } : {}),
        creators,
        stats,
        updatedAt: wf.doc.updatedAt || ""
      });
    }

    // desk336: Lucky (or an editor / the owner) attaches a final cut to a raw video in the queue.
    if (event.httpMethod === "POST" || event.httpMethod === "PUT") {
      if (!actor.isEditor && !actor.isOwner && !actor.isLucky) {
        return socialJson(event, { ok: false, error: "Only the editor can upload final videos", code: "forbidden" }, 403);
      }
      const body = parseJsonBody(event) || {};
      const id = String(body.id || "").trim();
      const videoUrl = String(body.videoUrl || "").trim().slice(0, 2000);
      if (!finalVideoMediaKey(videoUrl) && !/^https:\/\//i.test(videoUrl)) {
        return socialJson(event, { ok: false, error: "Upload the final video file first", code: "bad_input" }, 400);
      }
      // desk338: no raw recording to link to — the final video starts its own queue item in "Editing",
      // then follows the same admin → creator → Completed path.
      if (!id) {
        const creatorEmail = normEmail(body.creatorEmail);
        const staffRes = await readStaffDoc(event.env).catch(() => null);
        const creator = creatorDirectory(staffRes && staffRes.doc && staffRes.doc.staff).find((c) => c.email === creatorEmail);
        if (!creator) return socialJson(event, { ok: false, error: "Pick a creator first", code: "bad_input" }, 400);
        const now = new Date().toISOString();
        const name = String(body.name || "").trim().slice(0, 200);
        const item = normalizeItem({
          flow: 3,
          creatorEmail,
          creatorName: creator.name,
          title: String(body.title || name.replace(/\.[a-z0-9]{2,5}$/i, "") || "Final video").trim().slice(0, 200),
          status: "post_review",
          raw: null,
          versions: [{ n: 1, videoUrl, name, note: String(body.note || "").trim().slice(0, 2000), uploadedAt: now, uploadedBy: actor.email }],
          editorEmail: assignTo,
          createdAt: now,
          updatedAt: now
        });
        if (!item) return socialJson(event, { ok: false, error: "Could not create the video", code: "bad_input" }, 400);
        let saved = item;
        const created = await updateWorkflowDoc(event.env, actor.email, (items) => {
          // desk343 + desk345: the edit joins the creator's video it belongs to — no second row —
          // and goes to the Main Admin as "Post Review".
          const match = findEditTarget(items, creatorEmail, item.title)
            || (() => { const m = findRawMatch(items, creatorEmail, item.title); return m && m.status === "under_review" ? m : null; })();
          if (match) {
            const idx = items.indexOf(match);
            const next = { ...match };
            const versions = (next.versions || []).slice();
            const n = versions.reduce((m, v) => Math.max(m, v.n || 0), 0) + 1;
            versions.push({ ...item.versions[0], n });
            const answered = next.feedback; // desk392: never the creator's Deny reason, Lucky reads this
            next.versions = versions;
            next.videoUrl = videoUrl;
            next.status = "post_review";
            next.feedback = null;
            next.creatorApproval = null;
            next.creatorDenial = null;
            next.editorEmail = next.editorEmail || assignTo;
            next.updatedAt = now;
            logEvent(next, actor, "final_uploaded", { version: n, note: answered && answered.note ? `Revision for: ${answered.note}` : `“${name}”` });
            items[idx] = next;
            saved = next;
            return items;
          }
          saved = item;
          logEvent(item, actor, "final_uploaded", { version: 1, note: "No raw recording linked" });
          return [item].concat(items);
        });
        return socialJson(event, { ok: true, item: forActor(actor, saved, luckyView), items: scopedItems(actor, created.saved.items, luckyView) });
      }
      let changed = null;
      const result = await updateWorkflowDoc(event.env, actor.email, (items) => {
        const idx = items.findIndex((x) => x.id === id);
        if (idx < 0) return { error: "This queue item no longer exists", status: 404, code: "not_found" };
        const item = { ...items[idx] };
        if (!canMutateEditorUpload(actor, item)) return { error: "Forbidden", status: 403, code: "forbidden" };
        // desk342: Lucky edits only once the admin moved the raw video to Editing.
        if (!actor.isOwner && item.status === "under_review") {
          return { error: "The Main Admin hasn't moved this video to Editing yet", status: 409, code: "bad_state" };
        }
        if (item.status !== "under_review" && !editorCanUploadTo(item)) {
          return { error: `A final cut can't be uploaded while the video is in ${STATUS_LABELS[item.status] || item.status}`, status: 409, code: "bad_state" };
        }
        const versions = (item.versions || []).slice();
        const n = versions.reduce((m, v) => Math.max(m, v.n || 0), 0) + 1;
        versions.push({
          n,
          videoUrl,
          name: String(body.name || "").trim().slice(0, 200),
          note: String(body.note || "").trim().slice(0, 2000),
          uploadedAt: new Date().toISOString(),
          uploadedBy: actor.email
        });
        const answered = item.feedback; // desk392: never the creator's Deny reason, Lucky reads this
        item.versions = versions;
        item.videoUrl = videoUrl;
        item.status = "post_review"; // desk345: the admin checks Lucky's edit next
        item.feedback = null;
        item.creatorApproval = null;
        item.creatorDenial = null;
        item.editorEmail = item.editorEmail || assignTo;
        item.updatedAt = new Date().toISOString();
        logEvent(item, actor, "final_uploaded", { version: n, note: answered && answered.note ? `Revision for: ${answered.note}` : "" });
        items[idx] = item;
        changed = item;
        return items;
      });
      if (result.stop) {
        return socialJson(event, { ok: false, error: result.stop.error, code: result.stop.code }, result.stop.status || 400);
      }
      return socialJson(event, { ok: true, item: forActor(actor, changed, luckyView), items: scopedItems(actor, result.saved.items, luckyView) });
    }

    // desk336: review actions. Admin: send_to_client / admin_feedback / complete.
    // Creator: creator_approve / creator_request_changes.
    if (event.httpMethod === "PATCH") {
      const body = parseJsonBody(event) || {};
      const id = String(body.id || "").trim();
      const action = String(body.action || "").trim().toLowerCase();
      const note = String(body.note || body.reviewNote || "").trim().slice(0, 2000);
      if (!id) return socialJson(event, { ok: false, error: "Missing item id", code: "bad_input" }, 400);

      let changed = null;
      const result = await updateWorkflowDoc(event.env, actor.email, (items) => {
        const idx = items.findIndex((x) => x.id === id);
        if (idx < 0) return { error: "Item not found", status: 404, code: "not_found" };
        const item = { ...items[idx] };
        const latest = latestVersion(item);
        const now = new Date().toISOString();
        const deny = (msg) => ({ error: msg, status: 403, code: "forbidden" });
        const wrong = (msg) => ({ error: msg, status: 409, code: "bad_state" });

        if (action === "set_status") {
          // desk342: the status menu on Control → Approval & Review.
          if (!canAdminReview(actor)) return deny("Only the Main Admin can change the status");
          const to = String(body.status || "").trim().toLowerCase();
          if (!EDITOR_STATUSES.includes(to)) return { error: "Pick a status", status: 400, code: "bad_input" };
          if (to === item.status) return wrong(`This video is already in ${STATUS_LABELS[to]}`);
          if ((to === "client_review" || to === "post_review") && !latest) return wrong("Lucky hasn't uploaded the edited video yet");
          item.creatorDenial = null; // desk345: a new status starts a fresh creator decision
          if (to === "completed") {
            if (!latest) return wrong("Lucky hasn't uploaded the edited video yet");
            // desk398: Client Review is optional — the Main Admin may complete an edit straight from Post Review.
            if (item.status !== "post_review" && item.status !== "client_review") {
              return wrong(`A video in ${STATUS_LABELS[item.status] || item.status} can't be completed`);
            }
            const meta = body.meta && typeof body.meta === "object" ? body.meta : {};
            const title = String(meta.title || "").trim().slice(0, 200);
            const description = String(meta.description || "").trim().slice(0, 5000);
            const hashtags = normalizeHashtags(meta.hashtags); // desk353: optional — Control asks only title + description
            if (!title) return { error: "Add a video title", status: 400, code: "bad_input" };
            if (!description) return { error: "Add a video description", status: 400, code: "bad_input" };
            item.meta = { title, description, hashtags };
            item.completedAt = now;
            item.completedBy = actor.email;
          } else {
            item.completedAt = "";
            item.completedBy = "";
          }
          if (to === "under_review" || to === "editing") item.creatorApproval = null;
          // Under Review is the admin's own check of the raw video — no open feedback for Lucky there.
          if (to === "under_review") item.feedback = null;
          if (to === "client_review") {
            if (item.status !== "completed") item.creatorApproval = null;
            if (item.feedback && item.feedback.from === "admin") item.feedback = null;
          }
          // Going back to Lucky with a note = feedback on the edit.
          if (to === "editing" && note) item.feedback = { from: "admin", note, at: now, by: actor.email, version: latest ? latest.n : 0 };
          const from = item.status;
          item.status = to;
          logEvent(item, actor, "status_changed", { version: latest ? latest.n : 0, note: `${STATUS_LABELS[from] || from} → ${STATUS_LABELS[to]}${note ? `: ${note}` : ""}` });
        } else if (action === "send_to_client") {
          if (!canAdminReview(actor)) return deny("Only the Main Admin can send a video to the creator");
          if ((item.status !== "editing" && item.status !== "post_review") || !latest) return wrong("Only an edited video waiting for admin review can be sent to the creator");
          item.status = "client_review";
          item.creatorApproval = null;
          logEvent(item, actor, "sent_to_client", { version: latest.n, note });
        } else if (action === "admin_feedback") {
          if (!canAdminReview(actor)) return deny("Only the Main Admin can send feedback to the editor");
          if (item.status !== "editing" && item.status !== "post_review" && item.status !== "client_review") return wrong("Feedback can be sent only on an edited video");
          if (!note) return { error: "Write what needs to change", status: 400, code: "bad_input" };
          item.status = "editing"; // desk342: back with Lucky
          item.feedback = { from: "admin", note, at: now, by: actor.email, version: latest ? latest.n : 0 };
          item.creatorApproval = null;
          logEvent(item, actor, "changes_required", { version: latest ? latest.n : 0, note });
        } else if (action === "creator_approve") {
          if (!canCreatorDecide(actor, item)) return deny("Only the creator of this video can approve it");
          if (item.status !== "client_review" || !latest) return wrong("This video is not waiting for your approval");
          if (item.creatorApproval && item.creatorApproval.version === latest.n) return wrong("You already approved this video");
          item.creatorApproval = { at: now, by: actor.email, version: latest.n };
          item.creatorDenial = null;
          logEvent(item, actor, "creator_approved", { version: latest.n, note });
        } else if (action === "creator_deny") {
          // desk345: the creator turns the edit down. It stays in Client Review; the admin sees "Denied".
          if (!canCreatorDecide(actor, item)) return deny("Only the creator of this video can deny it");
          if (item.status !== "client_review" || !latest) return wrong("This video is not waiting for your decision");
          if (item.creatorDenial && item.creatorDenial.version === latest.n) return wrong("You already denied this video");
          item.creatorApproval = null;
          item.creatorDenial = { at: now, by: actor.email, version: latest.n, note };
          logEvent(item, actor, "creator_denied", { version: latest.n, note });
        } else if (action === "creator_request_changes") {
          if (!canCreatorDecide(actor, item)) return deny("Only the creator of this video can request changes");
          if (item.status !== "client_review" || !latest) return wrong("This video is not waiting for your approval");
          if (item.creatorApproval && item.creatorApproval.version === latest.n) return wrong("You already approved this video");
          if (!note) return { error: "Write what needs to change", status: 400, code: "bad_input" };
          item.status = "editing"; // desk342: back with Lucky
          item.feedback = { from: "creator", note, at: now, by: actor.email, version: latest.n };
          item.creatorApproval = null;
          logEvent(item, actor, "changes_required", { version: latest.n, note });
        } else if (action === "complete") {
          if (!canAdminReview(actor)) return deny("Only the Main Admin can mark a video Completed");
          if (item.status !== "client_review" || !latest) return wrong("Only a video in Client Review can be completed");
          if (!item.creatorApproval || item.creatorApproval.version !== latest.n) {
            return wrong("The creator has not approved this video yet");
          }
          const meta = body.meta && typeof body.meta === "object" ? body.meta : {};
          const title = String(meta.title || "").trim().slice(0, 200);
          const description = String(meta.description || "").trim().slice(0, 5000);
          const hashtags = normalizeHashtags(meta.hashtags);
          if (!title) return { error: "Add a video title", status: 400, code: "bad_input" };
          if (!description) return { error: "Add a video description", status: 400, code: "bad_input" };
          item.meta = { title, description, hashtags };
          item.status = "completed";
          item.completedAt = now;
          item.completedBy = actor.email;
          logEvent(item, actor, "completed", { version: latest.n, note: title });
        } else {
          return { error: "Unknown action", status: 400, code: "bad_input" };
        }
        item.updatedAt = now;
        items[idx] = item;
        changed = item;
        return items;
      });
      if (result.stop) {
        return socialJson(event, { ok: false, error: result.stop.error, code: result.stop.code }, result.stop.status || 400);
      }
      const visible = scopedItems(actor, result.saved.items, luckyView);
      return socialJson(event, { ok: true, item: visible.find((x) => x.id === id) || null, items: visible });
    }

    // desk336 DELETE:
    //  { id, version: "latest" } — editor withdraws their last cut before the admin acts on it.
    //  { id } — owner removes the whole item; editors only old items with no raw recording.
    if (event.httpMethod === "DELETE") {
      const body = parseJsonBody(event) || {};
      const qs = event.queryStringParameters || {};
      const id = String(body.id || qs.id || "").trim();
      const onlyLatest = String(body.version || qs.version || "") === "latest";
      if (!id) return socialJson(event, { ok: false, error: "Missing item id", code: "bad_input" }, 400);
      let removedUrls = [];
      let rawToRemove = null; // desk359
      const result = await updateWorkflowDoc(event.env, actor.email, (items, doc) => {
        removedUrls = [];
        rawToRemove = null;
        const idx = items.findIndex((x) => x.id === id);
        if (idx < 0) return { error: "Item not found", status: 404, code: "not_found" };
        const item = { ...items[idx] };
        if (onlyLatest) {
          const latest = latestVersion(item);
          if (!latest) return { error: "No final video to remove", status: 409, code: "bad_state" };
          // desk347: the Main Admin may remove Lucky's edit at any stage (Approval & Review → Delete on the edit row).
          if (!actor.isOwner && item.status !== "editing" && item.status !== "post_review") return { error: "This cut is already with the creator and can't be removed", status: 409, code: "bad_state" };
          if (!actor.isOwner && latest.uploadedBy && latest.uploadedBy !== actor.email) return { error: "Forbidden", status: 403, code: "forbidden" };
          if (!actor.isOwner && !actor.isLucky && !actor.isEditor) return { error: "Forbidden", status: 403, code: "forbidden" };
          item.versions = item.versions.slice(0, -1);
          const prev = latestVersion(item);
          item.videoUrl = prev ? prev.videoUrl : "";
          item.status = "editing"; // desk342: Lucky withdrew the cut; still his to edit
          item.creatorApproval = null;
          item.creatorDenial = null;
          if (!item.raw && !item.versions.length) {
            // desk347: Lucky's own upload with nothing left — the row goes away.
            removedUrls = [latest.videoUrl];
            items.splice(idx, 1);
            return items;
          }
          item.updatedAt = new Date().toISOString();
          logEvent(item, actor, "final_removed", { version: latest.n });
          items[idx] = item;
          removedUrls = [latest.videoUrl];
          return items;
        }
        // Editors may delete only their own unlinked upload, and only before it reaches the creator.
        const allowed = actor.isOwner || (!item.raw && canMutateEditorUpload(actor, item) && (item.status === "editing" || item.status === "under_review"));
        if (!allowed) return { error: "Forbidden", status: 403, code: "forbidden" };
        removedUrls = (item.versions || []).map((v) => v.videoUrl);
        // Keep the backfill from bringing a deleted raw recording back.
        if (item.raw && item.raw.recordingId) doc.skipRaw = (doc.skipRaw || []).concat(item.raw.recordingId);
        rawToRemove = actor.isOwner && item.raw && item.raw.recordingId
          ? { creatorEmail: item.creatorEmail, recordingId: item.raw.recordingId }
          : null;
        items.splice(idx, 1);
        return items;
      });
      if (result.stop) {
        return socialJson(event, { ok: false, error: result.stop.error, code: result.stop.code }, result.stop.status || 400);
      }
      for (const url of removedUrls) {
        const mediaKey = finalVideoMediaKey(url);
        if (mediaKey) await deleteStudioMedia(event.env, mediaKey).catch(() => false);
      }
      // desk359: the Main Admin's Delete removes the video everywhere — also the creator's own raw
      // recording (their Recording Submissions list and the file in storage).
      let rawRemoved = false;
      if (rawToRemove) {
        try {
          let rec = null;
          const studio = await updateStudioDoc(event.env, rawToRemove.creatorEmail, actor.email, (current) => {
            const list = Array.isArray(current.recordings) ? current.recordings : [];
            rec = list.find((r) => r && r.id === rawToRemove.recordingId) || null;
            if (!rec) return { error: "gone", status: 404, code: "not_found" }; // already deleted by the creator
            return { ...current, recordings: list.filter((r) => r.id !== rawToRemove.recordingId) };
          });
          if (!studio.stop && rec) {
            if (rec.mediaKey) await deleteStudioMedia(event.env, rec.mediaKey).catch(() => false);
            rawRemoved = true;
          }
        } catch (err) {
          console.warn("[editor/workflow] raw recording not removed", rawToRemove.recordingId, err && err.message);
        }
      }
      return socialJson(event, { ok: true, deleted: id, rawRemoved, items: scopedItems(actor, result.saved.items, luckyView) });
    }

    return socialJson(event, { ok: false, error: "Method not allowed", code: "method" }, 405);
  } catch (err) {
    return socialJson(event, {
      ok: false,
      error: err.message || "error",
      code: err.code || ""
    }, err.status || 500);
  }
}

/** desk377: Auto Edit sends Lucky's approved cut through this same code. */
export { handler as workflowHandler };

export const onRequest = pagesHandler(handler);
