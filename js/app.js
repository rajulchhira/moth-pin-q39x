/* Older-browser polyfills (iOS 15 / Safari < 16, Chrome < 103 and in-app WebViews).
   Without AbortSignal.timeout the boot fetches ran with no timeout at all, so one hung
   request could leave the page on its loader forever. Must stay first in app.js. */
(function () {
  try {
    if (typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout !== "function") {
      AbortSignal.timeout = function (ms) {
        var c = new AbortController();
        setTimeout(function () {
          try { c.abort(new DOMException("The operation timed out.", "TimeoutError")); } catch (e) { c.abort(); }
        }, ms);
        return c.signal;
      };
    }
    if (!Array.prototype.toSorted) {
      Object.defineProperty(Array.prototype, "toSorted", {
        value: function (cmp) { return Array.prototype.slice.call(this).sort(cmp); },
        writable: true, configurable: true
      });
    }
    if (typeof window.structuredClone !== "function") {
      window.structuredClone = function (v) { return v === undefined ? v : JSON.parse(JSON.stringify(v)); };
    }
  } catch (e) { /* never block boot */ }
})();

const BRAND = "Bizgarh";

let brandMarkSeq = 0;
function brandMarkSVG() {
  const n = ++brandMarkSeq;
  const g = "baurora" + n;
  const glass = "bglass" + n;
  const clip = "bdisc" + n;
  return `<span class="logo-mark" aria-hidden="true"><svg viewBox="0 0 48 48" fill="none">
    <defs>
      <linearGradient id="${g}" x1="8" y1="40" x2="38" y2="8" gradientUnits="userSpaceOnUse">
        <stop offset="0" stop-color="#4F46E5"/>
        <stop offset=".46" stop-color="#7C3AED"/>
        <stop offset="1" stop-color="#E11D74"/>
      </linearGradient>
      <linearGradient id="${glass}" x1="14" y1="12" x2="30" y2="36">
        <stop offset="0" stop-color="#fff" stop-opacity=".24"/>
        <stop offset="1" stop-color="#fff" stop-opacity="0"/>
      </linearGradient>
      <clipPath id="${clip}"><circle cx="23" cy="25.4" r="16.35"/></clipPath>
    </defs>
    <circle cx="23" cy="25.4" r="20.35" fill="#fff"/>
    <circle cx="23" cy="25.4" r="20.35" fill="none" stroke="url(#${g})" stroke-width="1.75"/>
    <circle cx="23" cy="25.4" r="16.55" fill="url(#${g})"/>
    <ellipse cx="18.4" cy="20" rx="8.4" ry="5.8" fill="url(#${glass})"/>
    <circle cx="23" cy="25.4" r="15.45" stroke="#fff" stroke-width="1" opacity=".32"/>
    <path fill="#fff" d="M14.35 35.05V21.15C14.35 15.2 18.15 11.85 23 11.85S31.65 15.2 31.65 21.15v13.9h-4.05V22.85c0-2.85-2-4.95-4.6-4.95s-4.6 2.1-4.6 4.95v12.2h-4.05Z"/>
    <g clip-path="url(#${clip})">
      <path d="M18.9 30.35 21.95 25.15 24.85 27.2 28.85 19.55" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
      <path fill="#fff" d="M27.55 18.05 31.35 17.35 29.55 21.45Z"/>
    </g>
    <circle cx="36.35" cy="9.85" r="3.55" fill="#fff"/>
    <circle cx="36.35" cy="9.85" r="2.55" fill="#E11D74"/>
    <circle cx="36.35" cy="9.85" r="1.05" fill="#fff"/>
  </svg></span>`;
}

const BRAND_MARK_SRC = "/img/bizgarh-mark.svg?v=logo5";

function brandLogoHTML() {
  // Same circular badge asset for header + footer (white underlay keeps ring gap solid on dark bg).
  return `<span class="logo-mark" aria-hidden="true"><img src="${BRAND_MARK_SRC}" width="40" height="40" alt=""></span><span class="logo-word">Bizgarh</span>`;
}

function currentPageName() {
  const p = String(location.pathname || "/").replace(/^\//, "").replace(/\.html$/i, "").split("/")[0];
  if (!p || p === "index") return "index";
  return p;
}

function prettyPath() {
  const name = currentPageName();
  return name === "index" ? "/" : "/" + name;
}

function stripHtmlUrl() {
  const path = location.pathname;
  let pretty = path;
  if (/^\/index(?:\.html)?$/i.test(path)) pretty = "/";
  else if (/\.html$/i.test(path)) pretty = path.replace(/\.html$/i, "");
  else return;
  if (pretty === path) return;
  history.replaceState(null, "", pretty + location.search + location.hash);
}

function ensureBrandFont() {
  if (!document.querySelector('link[rel="icon"]')) {
    const icon = document.createElement("link");
    icon.rel = "icon";
    icon.type = "image/png";
    icon.sizes = "48x48";
    icon.href = "img/favicon-48.png?v=logo2";
    document.head.appendChild(icon);
  }
}
const USER_KEY = "tradeshalaUser";
const SOCIAL_PROFILES_KEY = "tradeshalaSocialProfiles";
const ENROLL_KEY = "tradeshalaEnroll";
const USERS_KEY = "tradeshalaUsers";
const ALL_ENROLL_KEY = "tradeshalaAllEnrolls";
const REGS_KEY = "tradeshalaRegs";
const MENTOR_ENROLL_KEY = "tradeshalaMentorEnroll";
const TICKETS_KEY = "tradeshalaTickets";
const EXTRA_COURSES_KEY = "tradeshalaExtraCourses";
const HIDDEN_COURSES_KEY = "tradeshalaHiddenCourses";
const EXTRA_MENTORS_KEY = "tradeshalaExtraMentors";
const HIDDEN_MENTORS_KEY = "tradeshalaHiddenMentors";
const MENTOR_EDITS_KEY = "tradeshalaMentorEdits";
const INSTRUCTOR_EDITS_KEY = "tradeshalaInstructorEdits";
const MENTOR_ROOMS_KEY = "tradeshalaMentorRooms";
const WEBINAR_ROOMS_KEY = "tradeshalaWebinarRooms";
const STAFF_KEY = "tradeshalaStaff";
const STAFF_SESSION_KEY = "tradeshalaStaffSession";
const COURSE_OWNERS_KEY = "tradeshalaCourseOwners";
const FOOTER_SOCIAL_KEY = "tradeshalaFooterSocial";
const CREATOR_APPS_KEY = "tradeshalaCreatorApps";
const LEAD_STORE_KEY = "tradeshalaLeads";
const FOOTER_SOCIAL_DEFAULTS = {
  facebook: "https://www.facebook.com/profile.php?id=61596658659941",
  instagram: "https://www.instagram.com/bizgarh",
  youtube: "https://www.youtube.com/@bizgarh",
  x: "https://x.com/bizgarh",
  telegram: "https://t.me/bizgarh",
  linkedin: "https://www.linkedin.com/company/bizgarh"
};
const FOOTER_SOCIAL_FIELDS = [
  { id: "facebook", label: "Facebook", placeholder: "https://www.facebook.com/bizgarh" },
  { id: "instagram", label: "Instagram", placeholder: "https://www.instagram.com/bizgarh" },
  { id: "youtube", label: "YouTube", placeholder: "https://www.youtube.com/@bizgarh" },
  { id: "x", label: "X", placeholder: "https://x.com/bizgarh" },
  { id: "telegram", label: "Telegram", placeholder: "https://t.me/bizgarh" },
  { id: "linkedin", label: "LinkedIn", placeholder: "https://www.linkedin.com/company/bizgarh" }
];
function sanitizeSocialUrl(url) {
  let raw = String(url || "").trim();
  if (!raw) return "";
  if (!/^[a-z][a-z0-9+.-]*:/i.test(raw)) raw = "https://" + raw;
  try {
    const u = new URL(raw);
    if (u.protocol === "http:" || u.protocol === "https:") return u.href;
  } catch { /* ignore */ }
  return "";
}
function footerSocialLinks() {
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(FOOTER_SOCIAL_KEY) || "{}") || {}; } catch { saved = {}; }
  const out = {};
  FOOTER_SOCIAL_FIELDS.forEach((f) => {
    out[f.id] = sanitizeSocialUrl(saved[f.id]) || FOOTER_SOCIAL_DEFAULTS[f.id] || "";
  });
  return out;
}
function saveFooterSocialLinks(next) {
  const out = {};
  FOOTER_SOCIAL_FIELDS.forEach((f) => { out[f.id] = sanitizeSocialUrl(next && next[f.id]); });
  localStorage.setItem(FOOTER_SOCIAL_KEY, JSON.stringify(out));
  return out;
}
function footerSocialSvg(id) {
  const paths = {
    facebook: '<path d="M14.6 8.4h-1.5c-.6 0-.9.3-.9.9v1.5h2.3l-.3 2.4h-2V20H10v-6.8H8.2v-2.4H10V9c0-2 1.2-3.5 3.4-3.5.7 0 1.5.1 1.7.1v2.8z"/>',
    instagram: '<path d="M8.3 4h7.4A4.3 4.3 0 0 1 20 8.3v7.4A4.3 4.3 0 0 1 15.7 20H8.3A4.3 4.3 0 0 1 4 15.7V8.3A4.3 4.3 0 0 1 8.3 4zm7.4 1.6H8.3A2.7 2.7 0 0 0 5.6 8.3v7.4a2.7 2.7 0 0 0 2.7 2.7h7.4a2.7 2.7 0 0 0 2.7-2.7V8.3a2.7 2.7 0 0 0-2.7-2.7zM12 8.5A3.5 3.5 0 1 1 8.5 12 3.5 3.5 0 0 1 12 8.5zm0 1.5A2 2 0 1 0 14 12a2 2 0 0 0-2-2zm4.1-2.7a.85.85 0 1 1-.85.85.85.85 0 0 1 .85-.85z"/>',
    youtube: '<path d="M19.7 8.3a2.2 2.2 0 0 0-1.55-1.56C16.6 6.4 12 6.4 12 6.4s-4.6 0-6.15.34A2.2 2.2 0 0 0 4.3 8.3 22 22 0 0 0 4 12a22 22 0 0 0 .3 3.7 2.2 2.2 0 0 0 1.55 1.56C7.4 17.6 12 17.6 12 17.6s4.6 0 6.15-.34A2.2 2.2 0 0 0 19.7 15.7 22 22 0 0 0 20 12a22 22 0 0 0-.3-3.7zM10.5 14.6V9.4L15 12z"/>',
    x: '<path d="M16.9 4h2.5l-5.5 6.3L20.2 20h-4.6l-3.6-4.7L7.3 20H4.7l5.8-6.6L4.2 4h4.7l3.3 4.4zm-.8 14.3h1.4L8.1 5.6H6.6z"/>',
    telegram: '<path d="M19.8 5.3 4.1 11.3c-1 .4-1 1-.2 1.3l4 1.2 1.5 4.7c.2.5.6.6 1 .4l2.2-1.8 4.2 3.1c.8.4 1.3.2 1.5-.7l2.7-13c.3-1.1-.4-1.6-1.2-1.2zM8.8 13l8.2-5.2c.4-.2.7 0 .4.3l-7 6.4-.2 2.8z"/>',
    linkedin: '<path d="M7.3 9.2H4.9V19h2.4zM7.5 5.8a1.4 1.4 0 1 1-2.8 0 1.4 1.4 0 0 1 2.8 0zM19 13c0-2.8-1.5-4.1-3.5-4.1-1.6 0-2.3.9-2.7 1.5V9.2h-2.4V19h2.4v-5.3c0-.3 0-.6.1-.8.2-.6.9-1.2 1.8-1.2 1.3 0 1.8 1 1.8 2.4V19H19z"/>'
  };
  return `<svg viewBox="0 0 24 24" aria-hidden="true">${paths[id] || ""}</svg>`;
}
const DESK_ROOMS_KEY = "tradeshalaDeskRooms";
const COURSE_ROOMS_KEY = "tradeshalaCourseRooms";
const DESK_ROOM_TYPES = [
  { id: "whatsapp", label: "WhatsApp", blurb: "Student WhatsApp group", placeholder: "https://chat.whatsapp.com/...", icon: "wa" },
  { id: "discord", label: "Discord", blurb: "Discord server", placeholder: "https://discord.gg/...", icon: "discord" },
  { id: "youtube", label: "YouTube", blurb: "Classroom YouTube", placeholder: "https://www.youtube.com/@bizgarh", icon: "youtube" },
  { id: "telegram", label: "Telegram", blurb: "Telegram room", placeholder: "https://t.me/bizgarh", icon: "telegram" }
];
const DESK_ROOM_DEFAULTS = {
  whatsapp: { live: false, url: "" },
  discord: { live: false, url: "" },
  youtube: { live: true, url: "https://www.youtube.com/@bizgarh" },
  telegram: { live: true, url: "https://t.me/bizgarh" }
};
/** Per-course Community defaults (URLs + free-open). Control / KV can override. */
const COURSE_ROOM_SEEDS = {
  slingshot: {
    open: true,
    whatsapp: { live: false, url: "" },
    discord: { live: false, url: "" },
    youtube: { live: true, url: "https://youtube.com/@trading.house.official?si=j6Dbp6FqD3O5N2FO" },
    telegram: { live: true, url: "https://t.me/tradinghouseTH" }
  }
};
function deskRoomsMap() {
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(DESK_ROOMS_KEY) || "{}") || {}; } catch { saved = {}; }
  const out = {};
  DESK_ROOM_TYPES.forEach((t) => {
    const row = saved[t.id] || {};
    out[t.id] = {
      live: row.live === true || row.live === "1",
      url: sanitizeSocialUrl(row.url) || ""
    };
    if (saved[t.id] == null && DESK_ROOM_DEFAULTS[t.id]) {
      out[t.id] = {
        live: DESK_ROOM_DEFAULTS[t.id].live,
        url: sanitizeSocialUrl(DESK_ROOM_DEFAULTS[t.id].url)
      };
    }
  });
  return out;
}
function setDeskRoomsMap(next) {
  const out = {};
  DESK_ROOM_TYPES.forEach((t) => {
    const row = (next && next[t.id]) || {};
    out[t.id] = {
      live: row.live === true || row.live === "1",
      url: sanitizeSocialUrl(row.url)
    };
  });
  localStorage.setItem(DESK_ROOMS_KEY, JSON.stringify(out));
  return out;
}
function liveDeskRooms() {
  const map = deskRoomsMap();
  return DESK_ROOM_TYPES.map((t) => ({ ...t, ...map[t.id] })).filter((r) => r.live && r.url);
}
function primaryDeskRoomUrl() {
  const rooms = liveDeskRooms();
  const prefer = ["telegram", "whatsapp", "discord", "youtube"];
  for (const id of prefer) {
    const hit = rooms.find((r) => r.id === id);
    if (hit) return hit.url;
  }
  return rooms[0]?.url || "";
}
function communityRoomIcon(id) {
  if (id === "youtube" || id === "telegram") return footerSocialSvg(id);
  return iconSvg(id === "whatsapp" ? "wa" : id === "discord" ? "discord" : "chat");
}
function deskRoomCardHTML(room, canJoin) {
  const state = canJoin ? "Join" : (room.state || "Locked");
  const inner = `
    <span class="cd-room-ico cd-room-${escapeHtml(room.id)}">${communityRoomIcon(room.id)}</span>
    <span class="cd-room-copy"><b>${escapeHtml(room.label)}</b><small>${escapeHtml(room.blurb)}</small></span>
    <em>${escapeHtml(state)}</em>`;
  if (canJoin && room.url) {
    return `<a class="cd-room" href="${escapeHtml(room.url)}" target="_blank" rel="noopener noreferrer">${inner}</a>`;
  }
  return `<div class="cd-room is-off">${inner}</div>`;
}
function courseRoomsMap() {
  try { return JSON.parse(localStorage.getItem(COURSE_ROOMS_KEY) || "{}") || {}; } catch { return {}; }
}
function normalizeCourseRoomsRow(raw, fallbackOpen) {
  const src = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  const out = {};
  DESK_ROOM_TYPES.forEach((t) => {
    const row = src[t.id] || {};
    out[t.id] = {
      live: row.live === true || row.live === "1",
      url: typeof sanitizeSocialUrl === "function" ? sanitizeSocialUrl(row.url) : String(row.url || "").trim()
    };
  });
  if (src.open === true || src.open === "1" || src.open === false || src.open === "0") {
    out.open = src.open === true || src.open === "1";
  } else if (fallbackOpen === true || fallbackOpen === false) {
    out.open = fallbackOpen;
  }
  return out;
}
function setCourseRooms(courseId, next) {
  const all = courseRoomsMap();
  const prev = all[courseId];
  const out = normalizeCourseRoomsRow(next, typeof prev?.open === "boolean" ? prev.open : undefined);
  if (next && (next.open === true || next.open === "1" || next.open === false || next.open === "0")) {
    out.open = next.open === true || next.open === "1";
  }
  all[courseId] = out;
  localStorage.setItem(COURSE_ROOMS_KEY, JSON.stringify(all));
  // Any caller (builder or overlay) must reach public /course Community.
  if (typeof scheduleCatalogPush === "function") scheduleCatalogPush();
  return out;
}
function remoteRoomsMap() {
  try {
    const remote = typeof getRemoteCatalog === "function" ? getRemoteCatalog() : null;
    return remote && remote.rooms && typeof remote.rooms === "object" ? remote.rooms : {};
  } catch { return {}; }
}
function courseRoomSeed(courseId) {
  const seed = COURSE_ROOM_SEEDS[courseId];
  return seed ? normalizeCourseRoomsRow(seed, seed.open === true) : null;
}
function courseRoomsOf(courseId) {
  const local = courseRoomsMap()[courseId];
  const remote = remoteRoomsMap()[courseId];
  const seed = courseRoomSeed(courseId);
  const onAdmin = typeof isAdminPage === "function" && isAdminPage();
  let pick = null;
  if (onAdmin) {
    if (local && typeof local === "object") pick = local;
    else if (remote && typeof remote === "object") pick = remote;
    else if (seed) pick = seed;
  } else {
    if (remote && typeof remote === "object") pick = remote;
    else if (local && typeof local === "object") pick = local;
    else if (seed) pick = seed;
  }
  if (pick) {
    const openFallback = typeof pick.open === "boolean"
      ? pick.open
      : (typeof seed?.open === "boolean" ? seed.open : undefined);
    return normalizeCourseRoomsRow(pick, openFallback);
  }
  return deskRoomsMap();
}
/** Community links clickable without purchase when course rooms.open (Slingshot seed defaults true). */
function courseCommunityUnlocked(c, owned) {
  if (owned) return true;
  const id = typeof c === "string" ? c : c?.id;
  if (!id) return false;
  const rooms = courseRoomsOf(id);
  return rooms && rooms.open === true;
}
function mentorRoomsMap() {
  try { return JSON.parse(localStorage.getItem(MENTOR_ROOMS_KEY) || "{}") || {}; } catch { return {}; }
}
function setMentorRooms(programId, next) {
  const all = mentorRoomsMap();
  const out = {};
  DESK_ROOM_TYPES.forEach((t) => {
    const row = (next && next[t.id]) || {};
    out[t.id] = {
      live: row.live === true || row.live === "1",
      url: typeof sanitizeSocialUrl === "function" ? sanitizeSocialUrl(row.url) : String(row.url || "").trim()
    };
  });
  all[programId] = out;
  localStorage.setItem(MENTOR_ROOMS_KEY, JSON.stringify(all));
  return out;
}
function mentorRoomsOf(programId) {
  const own = mentorRoomsMap()[programId];
  if (own && typeof own === "object") return own;
  return deskRoomsMap();
}
function webinarRoomsMap() {
  try { return JSON.parse(localStorage.getItem(WEBINAR_ROOMS_KEY) || "{}") || {}; } catch { return {}; }
}
function setWebinarRooms(webinarId, next) {
  const all = webinarRoomsMap();
  const out = {};
  DESK_ROOM_TYPES.forEach((t) => {
    const row = (next && next[t.id]) || {};
    out[t.id] = {
      live: row.live === true || row.live === "1",
      url: typeof sanitizeSocialUrl === "function" ? sanitizeSocialUrl(row.url) : String(row.url || "").trim()
    };
  });
  all[webinarId] = out;
  localStorage.setItem(WEBINAR_ROOMS_KEY, JSON.stringify(all));
  if (typeof scheduleWebinarsPush === "function") scheduleWebinarsPush();
  return out;
}
function remoteWebinarRoomsMap() {
  try {
    const remote = typeof getRemoteWebinars === "function" ? getRemoteWebinars() : null;
    return remote && remote.rooms && typeof remote.rooms === "object" ? remote.rooms : {};
  } catch { return {}; }
}
function webinarRoomsOf(webinarId) {
  const local = webinarRoomsMap()[webinarId];
  const remote = remoteWebinarRoomsMap()[webinarId];
  const onAdmin = typeof isAdminPage === "function" && isAdminPage();
  if (onAdmin) {
    if (local && typeof local === "object") return local;
    if (remote && typeof remote === "object") return remote;
  } else {
    if (remote && typeof remote === "object") return remote;
    if (local && typeof local === "object") return local;
  }
  return deskRoomsMap();
}
function visibleDeskRooms(roomsMap) {
  const map = roomsMap || deskRoomsMap();
  return DESK_ROOM_TYPES.map((t) => ({ ...t, ...(map[t.id] || {}) })).filter((r) => r.live && r.url);
}
function deskRoomsGridHTML(open, lockCopy, roomsMap) {
  const rooms = visibleDeskRooms(roomsMap);
  if (!rooms.length) return "";
  const names = rooms.map((r) => r.label).join(", ");
  return `<div class="cd-rooms${open ? "" : " is-locked"}">${rooms.map((r) => deskRoomCardHTML(r, open)).join("")}</div>
    ${open ? "" : `<p class="cd-rooms-lock">${escapeHtml(lockCopy || ("Buy this classroom to open " + names + "."))}</p>`}`;
}

function footerSocialHTML() {
  const links = footerSocialLinks();
  return FOOTER_SOCIAL_FIELDS.map((f) => {
    const href = links[f.id];
    const icon = footerSocialSvg(f.id);
    if (href) {
      return `<a class="ft-soc" href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer" aria-label="${f.label}">${icon}</a>`;
    }
    return `<span class="ft-soc ft-soc-off" title="${f.label} link not set" aria-label="${f.label}">${icon}</span>`;
  }).join("");
}
const SUPER_ADMINS = [
  { email: "rajulchhira1@gmail.com", name: "Rajul Chhira" },
  { email: "bizgarh@gmail.com", name: "Bizgarh" }
];

/** Emails granted unlock of every public + Control catalog course (enroll ledger only — no fake PAID orders). */
const COURSE_ACCESS_GRANT_ALL = [
  { email: "bizgarh@gmail.com", name: "Bizgarh" }
];

/**
 * Shared case-insensitive exclusion list for Control/CRM counts & lists.
 * Add emails here only — one-line change. Keep in sync with HIDDEN_COUNT_EMAILS in
 * functions/_shared/commerce.js, js/admin-core.js, js/creator-crm.js.
 */
const HIDDEN_COUNT_EMAILS = [
  "saurabh.rajak.9@gmail.com",
  "rajulchhira1@gmail.com",
  "bizgarh@gmail.com",
  "anandbasu.official@gmail.com"
];

/** Internal QA unlock-all accounts (subset of HIDDEN_COUNT_EMAILS): local+cross-device unlock; never written to ALL_ENROLL_KEY / KV sale ledgers. */
const TEST_ACCESS_EMAILS = [];

/** Had every course unlocked before (desk410 took it back at the owner's request): login works as for
 *  anyone, but unlocks left on their phones and browsers are dropped, except courses they bought. */
const COURSE_ACCESS_REVOKED = [
  "saurabh.rajak.9@gmail.com"
];

function normEmail(email) {
  return String(email || "").trim().toLowerCase();
}
function isSuperAdminEmail(email) {
  const e = normEmail(email);
  return SUPER_ADMINS.some((s) => s.email === e);
}
function isHiddenCountEmail(email) {
  const e = normEmail(email);
  return HIDDEN_COUNT_EMAILS.includes(e);
}
function isTestAccessEmail(email) {
  const e = normEmail(email);
  return TEST_ACCESS_EMAILS.includes(e);
}
function isCourseAccessGrantAllEmail(email) {
  const e = normEmail(email);
  return TEST_ACCESS_EMAILS.includes(e) || COURSE_ACCESS_GRANT_ALL.some((g) => g.email === e);
}
function courseAccessGrantMeta(email) {
  const e = normEmail(email);
  return COURSE_ACCESS_GRANT_ALL.find((g) => g.email === e) || null;
}

/** Every course id across public keep/list + Control catalog (seed + extras), excluding deleted/retired. */
function allCatalogCourseIdsForGrant() {
  const ids = new Set();
  const add = (c) => {
    if (!c?.id || c.deleted) return;
    if (typeof isRetiredPublicCourseId === "function" && isRetiredPublicCourseId(c.id)) return;
    ids.add(String(c.id));
  };
  try {
    if (typeof CourseAdmin !== "undefined" && typeof CourseAdmin.catalog === "function") {
      CourseAdmin.catalog().forEach(add);
    }
  } catch { /* ignore */ }
  try {
    (typeof COURSES !== "undefined" ? COURSES : []).forEach(add);
  } catch { /* ignore */ }
  try {
    (typeof catalogExtraCourses === "function" ? catalogExtraCourses() : []).forEach(add);
  } catch { /* ignore */ }
  try {
    (typeof remoteExtraCourses === "function" ? remoteExtraCourses() : []).forEach(add);
  } catch { /* ignore */ }
  try {
    (typeof allCourses === "function" ? allCourses() : []).forEach(add);
  } catch { /* ignore */ }
  try {
    const remote = typeof getRemoteCatalog === "function" ? getRemoteCatalog() : null;
    Object.keys(remote?.edits || {}).forEach((id) => {
      if (remote.edits[id]?.deleted) return;
      if (typeof isRetiredPublicCourseId === "function" && isRetiredPublicCourseId(id)) return;
      ids.add(String(id));
    });
    (remote?.extras || []).forEach(add);
  } catch { /* ignore */ }
  return Array.from(ids);
}

/**
 * Sync local ENROLL_KEY from the commerce enroll ledger for the logged-in user.
 * Grant-all emails get every public + Control catalog course id (replace).
 * Everyone else unions ledger course ids into existing local unlocks (no wipe).
 */
function rebuildEnrolledForCurrentUser() {
  const u = typeof getUser === "function" ? getUser() : null;
  if (!u?.email) return false;
  const mail = normEmail(u.email);
  const fromLedger = isTestAccessEmail(mail)
    ? []
    : readList(typeof ALL_ENROLL_KEY !== "undefined" ? ALL_ENROLL_KEY : "tradeshalaAllEnrolls")
      .filter((e) => normEmail(e.email) === mail && e.courseId)
      .map((e) => String(e.courseId));
  const prev = (() => {
    try { return JSON.parse(localStorage.getItem(ENROLL_KEY) || "[]"); } catch { return []; }
  })();
  const prevIds = (Array.isArray(prev) ? prev : []).map(String);
  let next;
  if (isCourseAccessGrantAllEmail(mail)) {
    next = Array.from(new Set(fromLedger.concat(allCatalogCourseIdsForGrant())));
  } else if (COURSE_ACCESS_REVOKED.includes(mail)) {
    next = Array.from(new Set(fromLedger));
  } else {
    if (!fromLedger.length) return false;
    next = Array.from(new Set(prevIds.concat(fromLedger)));
  }
  const prevSet = new Set(prevIds);
  const same = next.length === prevSet.size && next.every((id) => prevSet.has(id));
  if (same) return false;
  setEnrolled(next);
  return true;
}

/**
 * Persist grant enrolls into ALL_ENROLL (commerce ledger) without creating PAID orders.
 * Writes ledger rows when a persistent grant user is logged in, or on Control/admin (so staff can KV-push).
 * Test-access emails (TEST_ACCESS_EMAILS) unlock ENROLL_KEY locally only — never written to ALL_ENROLL_KEY or KV.
 */
function ensureCourseAccessGrants() {
  const u = typeof getUser === "function" ? getUser() : null;
  const onControl = typeof isAdminPage === "function" && isAdminPage();
  const grantLoggedIn = Boolean(u && isCourseAccessGrantAllEmail(u.email));
  const persistentGrantLoggedIn = Boolean(u && COURSE_ACCESS_GRANT_ALL.some((g) => g.email === normEmail(u.email)));
  const ids = allCatalogCourseIdsForGrant();
  if (!ids.length) {
    if (grantLoggedIn) rebuildEnrolledForCurrentUser();
    return { changed: false, count: 0 };
  }
  let changed = false;
  let ledgerChanged = false;
  // Only seed the shared enroll ledger for persistent grant user session or Control (never test-access emails).
  if (persistentGrantLoggedIn || onControl) {
    const enrollKey = typeof ALL_ENROLL_KEY !== "undefined" ? ALL_ENROLL_KEY : "tradeshalaAllEnrolls";
    const list = readList(enrollKey);
    const at = new Date().toISOString();
    COURSE_ACCESS_GRANT_ALL.forEach((g) => {
      const mail = normEmail(g.email);
      if (isTestAccessEmail(mail)) return;
      ids.forEach((courseId) => {
        if (list.some((x) => normEmail(x.email) === mail && String(x.courseId) === String(courseId))) return;
        list.push({
          name: g.name || "Bizgarh",
          email: mail,
          courseId: String(courseId),
          at,
          source: "grant"
        });
        changed = true;
        ledgerChanged = true;
      });
    });
    if (ledgerChanged) writeList(enrollKey, list);
  }
  if (grantLoggedIn && rebuildEnrolledForCurrentUser()) changed = true;
  else if (u?.email && typeof rebuildEnrolledForCurrentUser === "function") {
    // Non-grant users: still rebuild unlocks from their own ledger after hydrate.
    if (rebuildEnrolledForCurrentUser()) changed = true;
  }
  // Staff Control session: push enroll ledger into shared commerce KV (no fake purchases).
  if (ledgerChanged && onControl && typeof scheduleCommercePush === "function") {
    try {
      const headers = typeof catalogStaffHeaders === "function" ? catalogStaffHeaders() : {};
      if (headers["X-Staff-Email"]) scheduleCommercePush();
    } catch { /* ignore */ }
  }
  return { changed, count: ids.length };
}
window.ensureCourseAccessGrants = ensureCourseAccessGrants;
window.rebuildEnrolledForCurrentUser = rebuildEnrolledForCurrentUser;
window.isCourseAccessGrantAllEmail = isCourseAccessGrantAllEmail;
window.isHiddenCountEmail = isHiddenCountEmail;
window.isTestAccessEmail = isTestAccessEmail;
function grantedAdminEmails() {
  try {
    return JSON.parse(localStorage.getItem("tradeshalaGrantedAdmins") || "[]").map(normEmail);
  } catch {
    return [];
  }
}
function setGrantedAdminEmails(list) {
  const next = Array.from(new Set((list || []).map(normEmail).filter((e) => e.includes("@"))));
  try { localStorage.setItem("tradeshalaGrantedAdmins", JSON.stringify(next)); } catch { /* ignore */ }
  return next;
}
function staffCoursePreview() {
  const qs = new URLSearchParams(location.search);
  if (qs.get("preview") !== "1") return "";
  const u = typeof getUser === "function" ? getUser() : null;
  if (!u || !staffAccessRole(u.email)) return "";
  return qs.get("view") === "owned" ? "owned" : "buy";
}
function courseOwnedForPage(c) {
  const preview = staffCoursePreview();
  if (preview === "owned") return true;
  if (preview === "buy") return false;
  const logged = Boolean(typeof getUser === "function" && getUser());
  return logged && typeof isEnrolled === "function" && isEnrolled(c.id);
}
function staffMentorPreview() {
  const qs = new URLSearchParams(location.search);
  if (qs.get("preview") !== "1") return "";
  const u = typeof getUser === "function" ? getUser() : null;
  if (!u || !staffAccessRole(u.email)) return "";
  return qs.get("view") === "owned" ? "owned" : "buy";
}
function mentorOwnedForPage(p) {
  const preview = staffMentorPreview();
  if (preview === "owned") return true;
  if (preview === "buy") return false;
  return typeof isMentorEnrolled === "function" && isMentorEnrolled(p.id);
}
function staffWebinarPreview() {
  const qs = new URLSearchParams(location.search);
  if (qs.get("preview") !== "1") return "";
  const u = typeof getUser === "function" ? getUser() : null;
  if (!u || !staffAccessRole(u.email)) return "";
  return qs.get("view") === "owned" ? "owned" : "buy";
}
function webinarOwnedForPage(w) {
  const preview = staffWebinarPreview();
  if (preview === "owned") return true;
  if (preview === "buy") return false;
  return typeof isWebinarRegistered === "function" && isWebinarRegistered(w.id);
}
function staffAccessRole(email) {
  const e = normEmail(email);
  if (!e) return "";
  if (isSuperAdminEmail(e)) return "superadmin";
  const row = staffList().find((s) => normEmail(s.email) === e);
  if (row && row.status !== "suspended" && row.status !== "inactive" && row.status !== "blocked") {
    if (row.role === "owner") return "owner";
    if (row.role === "superadmin") return "superadmin";
    // Editors use /editor only — never grant Control / public Admin panel.
    if (row.role === "editor") return "";
    if (row.role === "subadmin" || row.role === "admin" || row.role === "creator") return "admin";
  }
  if (grantedAdminEmails().includes(e)) return "admin";
  return "";
}
function openAdminDesk() {
  const user = getUser();
  const role = staffAccessRole(user?.email);
  if (!role) return;
  const named = SUPER_ADMINS.find((s) => s.email === normEmail(user.email));
  setStaffSession({
    name: user.name || named?.name || "Admin",
    email: normEmail(user.email),
    role: role === "admin" ? "subadmin" : role,
    status: "active"
  });
  location.href = adminHref();
}
const LIVE_KEY = "tradeshalaLives";
const DELETED_LIVES_KEY = "tradeshalaDeletedLives";
/** Retired demo webinar seeds — never rehydrate or push to KV. */
const DEMO_WEBINAR_IDS = ["w0", "w1", "w2", "w3", "w4"];
function isDemoWebinarId(id) {
  return DEMO_WEBINAR_IDS.includes(String(id || ""));
}
const COURSE_EDITS_KEY = "tradeshalaCourseEdits";
const COURSE_VIDEOS_KEY = "tradeshalaCourseVideos";
const COURSE_SYLLABUS_KEY = "tradeshalaCourseSyllabus";
const NEXT_PATH_KEY = "tradeshalaNextPath";
const MENTOR_LESSONS_KEY = "tradeshalaMentorLessons";
const LEARNER_REVIEWS_KEY = "tradeshalaLearnerReviews";

const DEFAULT_LESSONS = [
  { t: "Welcome & how this classroom works", dur: "00:15", src: "https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4" },
  { t: "Setup selection on a live chart", dur: "00:15", src: "https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4" },
  { t: "Entries, invalidation, targets", dur: "00:15", src: "https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4" },
  { t: "Position sizing you can follow", dur: "00:15", src: "https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4" },
  { t: "Journal template walkthrough", dur: "00:15", src: "https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4" }
];

function courseVideosMap() {
  try { return JSON.parse(localStorage.getItem(COURSE_VIDEOS_KEY) || "{}"); } catch { return {}; }
}
function setCourseVideosMap(map) { return saveJson(COURSE_VIDEOS_KEY, map); }

/** Inline data: URLs over these sizes are stripped before KV push (PDFs get a higher ceiling than video/notes). */
const CURRICULUM_INLINE_MAX = 200 * 1024;
const CURRICULUM_INLINE_PDF_MAX = 4 * 1024 * 1024;

function sanitizeLessonForRemote(lesson) {
  if (!lesson || typeof lesson !== "object" || Array.isArray(lesson)) return null;
  const out = { ...lesson };
  for (const key of ["src", "pdf", "notes"]) {
    const v = out[key];
    if (typeof v !== "string") continue;
    const limit = key === "pdf" ? CURRICULUM_INLINE_PDF_MAX : CURRICULUM_INLINE_MAX;
    if (v.startsWith("data:") && v.length > limit) {
      if (key === "pdf") out.pdfInline = true;
      out[key] = "";
    }
  }
  return out;
}

function sanitizeVideosMapForRemote(map) {
  const src = map && typeof map === "object" ? map : {};
  const out = {};
  Object.keys(src).forEach((courseId) => {
    const list = src[courseId];
    if (!Array.isArray(list)) return;
    out[courseId] = list.map(sanitizeLessonForRemote).filter(Boolean);
  });
  return out;
}

function sanitizeSyllabusMapForRemote(map) {
  const src = map && typeof map === "object" ? map : {};
  const out = {};
  Object.keys(src).forEach((courseId) => {
    const doc = src[courseId];
    if (!doc || typeof doc !== "object" || !Array.isArray(doc.sections)) return;
    out[courseId] = {
      sections: doc.sections.map((sec) => ({
        id: String(sec?.id || ("sec-" + courseId)),
        title: String(sec?.title || "Lessons"),
        items: Array.isArray(sec?.items)
          ? sec.items.filter((it) => it && it.lessonId).map((it) => ({
            lessonId: String(it.lessonId),
            kind: String(it.kind || "video"),
            published: it.published !== false
          }))
          : []
      }))
    };
  });
  return out;
}

function remoteVideosMap() {
  try {
    const remote = typeof getRemoteCatalog === "function" ? getRemoteCatalog() : null;
    return remote && remote.videos && typeof remote.videos === "object" ? remote.videos : {};
  } catch { return {}; }
}

function remoteSyllabusMap() {
  try {
    const remote = typeof getRemoteCatalog === "function" ? getRemoteCatalog() : null;
    return remote && remote.syllabus && typeof remote.syllabus === "object" ? remote.syllabus : {};
  } catch { return {}; }
}

/**
 * Resolve lesson list for a course.
 * Control: local wins (editor). Public: shared KV curriculum wins when present.
 */
function lessonsListForCourse(courseId) {
  const local = courseVideosMap()[courseId];
  const remote = remoteVideosMap()[courseId];
  const onAdmin = typeof isAdminPage === "function" && isAdminPage();
  if (onAdmin) {
    if (Array.isArray(local)) return local;
    if (Array.isArray(remote)) return remote;
    return null;
  }
  if (Array.isArray(remote)) return remote;
  if (Array.isArray(local)) return local;
  return null;
}

function lessonsAll(courseId) {
  const custom = lessonsListForCourse(courseId);
  const list = Array.isArray(custom) ? custom : DEFAULT_LESSONS.map((l) => ({ ...l }));
  return list.map((l, i) => ({
    ...l,
    id: l.id || (courseId + "-l" + i),
    kind: l.kind || ((l.src || l.vdoId || l.fileKey) ? "video" : ((l.pdf || l.pdfInline) ? "pdf" : (l.notes ? "article" : "video"))),
    published: l.published !== false,
    drm: (l.kind || "video") === "video" ? l.drm !== false : false
  }));
}
function lessonsFor(courseId, opts) {
  const list = lessonsAll(courseId);
  if (opts && opts.all) return list;
  return list.filter((l) => l.published !== false);
}
function setCourseLessons(courseId, lessons, keepEmpty) {
  const map = courseVideosMap();
  if (!lessons.length && !keepEmpty) delete map[courseId];
  else map[courseId] = lessons;
  setCourseVideosMap(map);
  applyCoursePatch(courseId, { lessons: lessons.length || 0 });
}
function courseSyllabusMap() {
  try { return JSON.parse(localStorage.getItem(COURSE_SYLLABUS_KEY) || "{}"); } catch { return {}; }
}
function derivedSyllabus(courseId) {
  const lessons = lessonsAll(courseId);
  const titles = ["Introduction", "Core ideas", "The setup", "Risk & journal", "Managing trades"];
  const sections = [];
  for (let i = 0; i < lessons.length; i += 3) {
    const slice = lessons.slice(i, i + 3);
    const gi = Math.floor(i / 3);
    sections.push({
      id: "sec-" + courseId + "-" + gi,
      title: titles[gi] || ("Section " + (gi + 1)),
      items: slice.map((l) => ({
        lessonId: l.id,
        kind: l.kind || "video",
        published: l.published !== false
      }))
    });
  }
  if (!sections.length) {
    sections.push({ id: "sec-" + courseId + "-0", title: "Introduction", items: [] });
  }
  return { sections };
}
function syllabusDocForCourse(courseId) {
  const local = courseSyllabusMap()[courseId];
  const remote = remoteSyllabusMap()[courseId];
  const onAdmin = typeof isAdminPage === "function" && isAdminPage();
  const usable = (doc) => doc && Array.isArray(doc.sections) && doc.sections.length;
  if (onAdmin) {
    if (usable(local)) return local;
    if (usable(remote)) return remote;
    return null;
  }
  if (usable(remote)) return remote;
  if (usable(local)) return local;
  return null;
}
/**
 * A saved syllabus can point at lesson ids that no longer exist (e.g. a lesson re-uploaded
 * to VdoCipher gets a new id). Re-attach those lessons by their own sectionId so every
 * lesson still shows in its section: a stale slot takes the section's next unlisted lesson
 * of the same kind, and any lesson left over joins its section (or the last one).
 */
function reconcileSyllabus(courseId, sy) {
  if (!sy || !Array.isArray(sy.sections) || !sy.sections.length) return sy;
  if (!Array.isArray(lessonsListForCourse(courseId))) return sy;
  const all = lessonsAll(courseId);
  if (!all.length) return sy;
  const known = new Set(all.map((l) => l.id));
  const used = new Set();
  sy.sections.forEach((sec) => (sec.items || []).forEach((it) => {
    if (it && known.has(it.lessonId)) used.add(it.lessonId);
  }));
  if (used.size >= all.length) return sy;
  const spare = all.filter((l) => !used.has(l.id));
  const take = (pred) => {
    const i = spare.findIndex(pred);
    return i < 0 ? null : spare.splice(i, 1)[0];
  };
  const asItem = (l, it) => ({
    ...(it || {}),
    lessonId: l.id,
    kind: l.kind || (it && it.kind) || "video",
    published: it && it.published === false ? false : l.published !== false
  });
  const sections = sy.sections.map((sec) => {
    const items = [];
    (sec.items || []).forEach((it) => {
      if (!it) return;
      if (known.has(it.lessonId)) { items.push(it); return; }
      const kind = it.kind || "video";
      const l = take((x) => x.sectionId === sec.id && (x.kind || "video") === kind);
      if (l) items.push(asItem(l, it));
    });
    let l;
    while ((l = take((x) => x.sectionId === sec.id))) items.push(asItem(l));
    return { ...sec, items };
  });
  if (spare.length) {
    const last = sections[sections.length - 1];
    last.items = last.items.concat(spare.map((x) => asItem(x)));
  }
  return { ...sy, sections };
}
function syllabusFor(courseId) {
  const stored = syllabusDocForCourse(courseId);
  if (stored) return reconcileSyllabus(courseId, stored);
  return derivedSyllabus(courseId);
}
function syncLessonsFromSyllabus(courseId, syllabus) {
  const all = lessonsAll(courseId);
  const byId = Object.fromEntries(all.map((l) => [l.id, l]));
  const ordered = [];
  (syllabus.sections || []).forEach((sec) => {
    (sec.items || []).forEach((it) => {
      const lesson = byId[it.lessonId];
      if (lesson) {
        ordered.push({
          ...lesson,
          kind: it.kind || lesson.kind || "video",
          published: it.published !== false,
          sectionId: sec.id
        });
      }
    });
  });
  setCourseLessons(courseId, ordered, true);
}
function setCourseSyllabus(courseId, syllabus) {
  const map = courseSyllabusMap();
  map[courseId] = syllabus;
  saveJson(COURSE_SYLLABUS_KEY, map);
  syncLessonsFromSyllabus(courseId, syllabus);
  if (typeof scheduleCatalogPush === "function") scheduleCatalogPush();
}
/** Suppress KV pushes while materializing local placeholder curriculum. */
let __suppressCatalogPush = 0;
function withoutCatalogPush(fn) {
  __suppressCatalogPush += 1;
  try { return fn(); }
  finally { __suppressCatalogPush -= 1; }
}

const PLACEHOLDER_SECTION_TITLES = new Set([
  "introduction", "core ideas", "the setup", "risk & journal", "managing trades", "lessons", "new chapter"
]);
const PLACEHOLDER_LESSON_TITLES = new Set(DEFAULT_LESSONS.map((l) => String(l.t || "").toLowerCase()));

function isSampleMediaUrl(url) {
  const s = String(url || "");
  return !s || /flower\.mp4/i.test(s) || /interactive-examples\.mdn\.mozilla\.net/i.test(s);
}

function isPlaceholderLessonList(list) {
  if (!Array.isArray(list) || !list.length) return true;
  return list.every((l) => {
    const title = String(l?.t || "").toLowerCase();
    const kind = String(l?.kind || "video").toLowerCase();
    if (kind === "pdf" || l?.pdf || l?.pdfInline) return false;
    if (l?.vdoId || l?.fileKey) return false;
    if (!PLACEHOLDER_LESSON_TITLES.has(title)) return false;
    return isSampleMediaUrl(l?.src);
  });
}

function isPlaceholderSyllabusDoc(doc) {
  const sections = doc && Array.isArray(doc.sections) ? doc.sections : [];
  if (!sections.length) return true;
  return sections.every((sec) => PLACEHOLDER_SECTION_TITLES.has(String(sec?.title || "").toLowerCase()));
}

function countLessonVdoIds(list) {
  if (!Array.isArray(list)) return 0;
  let n = 0;
  list.forEach((l) => {
    if (l && String(l.vdoId || "").trim()) n += 1;
  });
  return n;
}

/** Higher score = authored control curriculum (Lesson 2–4, PDFs, VdoCipher, …). */
function curriculumVideosScore(list) {
  if (!Array.isArray(list) || !list.length) return 0;
  if (isPlaceholderLessonList(list)) return 1;
  let score = list.length * 2;
  list.forEach((l) => {
    const title = String(l?.t || "").toLowerCase();
    if (!PLACEHOLDER_LESSON_TITLES.has(title)) score += 4;
    if (String(l?.kind || "") === "pdf" || l?.pdf || l?.pdfInline) score += 6;
    // VdoCipher DRM ids outrank IndexedDB/R2 fileKey for public play.
    if (l?.vdoId) score += 12;
    else if (l?.fileKey) score += 5;
    if (l?.src && !isSampleMediaUrl(l.src)) score += 3;
    if (String(l?.src || "").startsWith("/api/media/")) score += 4;
  });
  return score;
}

function curriculumSyllabusScore(doc) {
  const sections = doc && Array.isArray(doc.sections) ? doc.sections : [];
  if (!sections.length) return 0;
  if (isPlaceholderSyllabusDoc(doc)) return 1;
  let score = sections.length * 2;
  sections.forEach((sec) => {
    const title = String(sec?.title || "");
    if (/^lesson\s*\d+/i.test(title)) score += 8;
    if (!PLACEHOLDER_SECTION_TITLES.has(title.toLowerCase())) score += 4;
    score += (Array.isArray(sec?.items) ? sec.items.length : 0);
  });
  return score;
}

function pickRicherCourseVideos(localList, remoteList) {
  // Explicit local array wins (including [] on delete), except placeholders
  // must not wipe authored remote Intro / Lesson 2–4 maps.
  if (Array.isArray(localList)) {
    if (localList.length && isPlaceholderLessonList(localList) && curriculumVideosScore(remoteList) > 1) {
      return remoteList;
    }
    // Prefer the list with more playable VdoCipher ids (fileKey-only loses to DRM).
    if (
      countLessonVdoIds(remoteList) > countLessonVdoIds(localList)
      && curriculumVideosScore(remoteList) >= curriculumVideosScore(localList)
    ) {
      return remoteList;
    }
    return localList;
  }
  if (Array.isArray(remoteList)) return remoteList;
  return [];
}

function pickRicherCourseSyllabus(localDoc, remoteDoc) {
  if (localDoc && Array.isArray(localDoc.sections)) {
    const localEmpty = !localDoc.sections.length;
    if (!localEmpty && isPlaceholderSyllabusDoc(localDoc) && curriculumSyllabusScore(remoteDoc) > 1) {
      return remoteDoc;
    }
    return localDoc;
  }
  if (remoteDoc && Array.isArray(remoteDoc.sections)) return remoteDoc;
  return { sections: [] };
}

function localCurriculumRicherThanRemote() {
  const remote = typeof getRemoteCatalog === "function" ? getRemoteCatalog() : null;
  const remoteVideos = remote && remote.videos && typeof remote.videos === "object" ? remote.videos : {};
  const remoteSy = remote && remote.syllabus && typeof remote.syllabus === "object" ? remote.syllabus : {};
  const localVideos = courseVideosMap();
  const localSy = courseSyllabusMap();
  const ids = new Set([
    ...Object.keys(localVideos),
    ...Object.keys(localSy),
    ...Object.keys(remoteVideos),
    ...Object.keys(remoteSy)
  ]);
  for (const id of ids) {
    if (curriculumVideosScore(localVideos[id]) > curriculumVideosScore(remoteVideos[id])) return true;
    if (curriculumSyllabusScore(localSy[id]) > curriculumSyllabusScore(remoteSy[id])) return true;
  }
  return false;
}

function ensureCourseSyllabus(courseId) {
  // Materializing DEFAULT_LESSONS is editor UX only — never auto-push placeholders to KV
  // (a fresh control browser used to wipe authored Intro / Lesson 2–4 curriculum).
  withoutCatalogPush(() => {
    const lessons = lessonsAll(courseId);
    if (!courseVideosMap()[courseId]?.length) setCourseLessons(courseId, lessons, true);
    if (!courseSyllabusMap()[courseId]) {
      const map = courseSyllabusMap();
      map[courseId] = derivedSyllabus(courseId);
      saveJson(COURSE_SYLLABUS_KEY, map);
      syncLessonsFromSyllabus(courseId, map[courseId]);
    }
  });
  return syllabusFor(courseId);
}
function videoDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open("tradeshalaVideoFiles", 1);
    req.onupgradeneeded = () => req.result.createObjectStore("files");
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
async function putVideoBlob(key, blob) {
  const db = await videoDb();
  const typed = blob instanceof Blob
    ? (blob.type ? blob : new Blob([blob], { type: "video/mp4" }))
    : blob;
  await new Promise((resolve, reject) => {
    const tx = db.transaction("files", "readwrite");
    tx.objectStore("files").put(typed, key);
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
  });
}
async function getVideoBlob(key) {
  const db = await videoDb();
  return new Promise((resolve, reject) => {
    const r = db.transaction("files").objectStore("files").get(key);
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}
async function delVideoBlob(key) {
  const db = await videoDb();
  await new Promise((resolve, reject) => {
    const tx = db.transaction("files", "readwrite");
    tx.objectStore("files").delete(key);
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
  });
}

/** Public path for an R2 classroom media object (Pages Function streams it). */
function mediaUrlForKey(key) {
  const k = String(key || "").replace(/^\/+/, "");
  if (!k) return "";
  return "/api/media/" + k.split("/").map(encodeURIComponent).join("/");
}

function mediaStaffHeaders(contentType) {
  const base = typeof catalogStaffHeaders === "function" ? catalogStaffHeaders() : {};
  const out = { ...base };
  delete out["Content-Type"];
  if (contentType) out["Content-Type"] = contentType;
  return out;
}

async function mediaRemoteReady() {
  try {
    const res = await fetch("/api/media", { method: "GET", credentials: "same-origin", cache: "no-store" });
    const data = await res.json().catch(() => ({}));
    return Boolean(data && data.ready);
  } catch {
    return false;
  }
}

const MEDIA_STALLED = "The connection stopped responding";
let mediaLastProgress = 0;
let mediaLastHidden = 0;
if (typeof document !== "undefined" && document.addEventListener) {
  document.addEventListener("visibilitychange", () => { if (document.hidden) mediaLastHidden = Date.now(); });
}

function xhrPutMedia(url, blob, headers, onProgress, signal) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    Object.entries(headers || {}).forEach(([k, v]) => {
      if (v != null && v !== "") xhr.setRequestHeader(k, String(v));
    });
    /* desk381: after the phone sleeps or changes network a request can hang for ever with no error.
       Give up on it once nothing has moved, so the part is sent again on a fresh connection. */
    let moved = Date.now();
    let lastTick = Date.now();
    let stalled = false;
    const watch = setInterval(() => {
      const now = Date.now();
      // Timers stood still: the phone was asleep. Allow 12 more seconds, then call it dead.
      if (now - lastTick > 15000) moved = now - 33000;
      lastTick = now;
      const idle = now - moved;
      if (idle > 120000 || (idle > 45000 && now - mediaLastProgress > 15000)) {
        stalled = true;
        xhr.abort();
      }
    }, 3000);
    const cancel = () => xhr.abort();
    const settle = (fn, value) => {
      clearInterval(watch);
      if (signal) signal.removeEventListener("abort", cancel);
      fn(value);
    };
    xhr.onload = () => {
      let data = {};
      try { data = JSON.parse(xhr.responseText || "{}"); } catch { data = {}; }
      if (xhr.status >= 200 && xhr.status < 300 && data.ok !== false) {
        settle(resolve, data);
        return;
      }
      const err = new Error(data.error || ("Media upload failed (" + xhr.status + ")"));
      err.code = data.code || "MEDIA_UPLOAD";
      err.status = xhr.status;
      settle(reject, err);
    };
    xhr.onerror = () => settle(reject, new Error("Media upload failed. Check the network and try again."));
    xhr.onabort = () => {
      const err = new Error(stalled ? MEDIA_STALLED : "Media upload cancelled");
      err.code = stalled ? "MEDIA_STALLED" : "MEDIA_CANCELLED";
      settle(reject, err);
    };
    // desk339: callers may cancel with an AbortSignal.
    if (signal) {
      if (signal.aborted) { xhr.onabort(); return; }
      signal.addEventListener("abort", cancel, { once: true });
    }
    if (xhr.upload) {
      xhr.upload.onprogress = (e) => {
        moved = mediaLastProgress = Date.now();
        if (onProgress && e.lengthComputable) onProgress(e.loaded / e.total);
      };
    }
    xhr.send(blob);
  });
}

/* desk380: parts of every running upload share these slots, so two videos at once still leave
   room for the page's own requests. desk381: phones send smaller parts, so a sleeping screen or a
   dropped signal loses less. */
const MEDIA_ON_PHONE = typeof navigator !== "undefined" && /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || "");
const MEDIA_PART_SLOTS = MEDIA_ON_PHONE ? 4 : 5;
const MEDIA_PART_SIZE = (MEDIA_ON_PHONE ? 5 : 8) * 1024 * 1024; // R2 needs at least 5MB
let mediaPartsActive = 0;
const mediaPartQueue = [];
async function withMediaPartSlot(fn) {
  if (mediaPartsActive >= MEDIA_PART_SLOTS) await new Promise((go) => mediaPartQueue.push(go));
  else mediaPartsActive += 1;
  try {
    return await fn();
  } finally {
    const next = mediaPartQueue.shift();
    if (next) next(); // the slot passes straight to the next part
    else mediaPartsActive -= 1;
  }
}

/* desk381: from India www.bizgarh.com is answered in Europe, but the same site at its pages.dev
   address is answered in Mumbai. Parts go there with a short-lived token for that one upload;
   anything that fails there goes to www instead. */
const MEDIA_FAST_HOST = "https://bizgarh.pages.dev";
let mediaFastFails = 0;
function mediaFastHostOk() {
  return mediaFastFails < 3 && typeof location !== "undefined" && /(^|\.)bizgarh\.com$/.test(location.hostname);
}

/** Resolves when the phone is online (or on cancel). desk382: a dark screen is fine — if this runs, the page is awake. */
function mediaPageAwake(signal) {
  const ready = () => (signal && signal.aborted) || navigator.onLine !== false;
  if (ready()) return Promise.resolve();
  return new Promise((resolve) => {
    const timer = setInterval(check, 2000);
    function check() {
      if (!ready()) return;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("online", check);
      resolve();
    }
    document.addEventListener("visibilitychange", check);
    window.addEventListener("online", check);
  });
}

/**
 * Run `send(attempt)` until it works. Gives up on a cancel, a refusal, or 8 failures in a row with
 * the page on screen and online. Failures while the phone was asleep or offline don't count.
 */
async function mediaRetry(send, signal) {
  let fails = 0;
  for (let attempt = 0; ; attempt += 1) {
    const began = Date.now();
    try {
      return await send(attempt);
    } catch (err) {
      const status = Number(err && err.status) || 0;
      const temporary = !status || status === 408 || status === 429 || (status >= 500 && err.code !== "media_missing");
      if ((signal && signal.aborted) || (err && (err.code === "MEDIA_CANCELLED" || err.code === "MEDIA_FILE_GONE")) || !temporary) throw err;
      const asleep = document.hidden || navigator.onLine === false || mediaLastHidden >= began;
      if (!asleep) fails += 1;
      if (fails >= 8) throw err;
      await new Promise((r) => setTimeout(r, Math.min(15000, 1000 * 2 ** Math.max(0, fails - 1))));
      await mediaPageAwake(signal);
    }
  }
}

/** A phone can drop the picked file itself; retrying the network would never help then. */
async function assertMediaReadable(blob) {
  try {
    await new Response(blob.slice(0, 1)).arrayBuffer();
  } catch {
    const err = new Error("The phone can no longer read this video. Please choose it again.");
    err.code = "MEDIA_FILE_GONE";
    throw err;
  }
}

function putMediaWithRetry(url, blob, headers, onProgress, signal) {
  return mediaRetry(async () => {
    try {
      return await xhrPutMedia(url, blob, headers, onProgress, signal);
    } catch (err) {
      if (!err.status && err.code !== "MEDIA_CANCELLED") await assertMediaReadable(blob);
      throw err;
    }
  }, signal);
}

/** JSON call to /api/media that survives a dropped connection. */
function postMediaWithRetry(url, body, fallbackError, signal) {
  return mediaRetry(async () => {
    const res = await fetch(url, {
      method: "POST",
      credentials: "same-origin",
      headers: { ...mediaStaffHeaders("application/json"), "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(60000)
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data.ok) return data;
    const err = new Error(data.error || fallbackError);
    err.code = data.code || "MEDIA_UPLOAD";
    err.status = res.status;
    throw err;
  }, signal);
}

/* desk381: keep the screen on while anything uploads, so the phone doesn't lock by itself. */
let mediaUploadsRunning = 0;
let mediaWakeLock = null;
async function keepMediaScreenOn() {
  if (!mediaUploadsRunning || mediaWakeLock || document.hidden || !navigator.wakeLock) return;
  try {
    const lock = await navigator.wakeLock.request("screen");
    if (!mediaUploadsRunning || mediaWakeLock) { lock.release().catch(() => {}); return; }
    mediaWakeLock = lock;
    lock.addEventListener("release", () => { if (mediaWakeLock === lock) mediaWakeLock = null; });
  } catch { /* not allowed (e.g. battery saver) — the upload still resumes after a lock */ }
}

/* desk382: phones freeze a page when the screen goes off, unless it is playing sound. While
   something uploads, phones play a tone too quiet to hear, so the upload goes on in the dark.
   The browser only allows it after a tap: opening the file picker counts, and so does any later tap. */
let mediaAudio = null;
let mediaAudioOn = false;
function mediaAudioEl() {
  if (mediaAudio) return mediaAudio;
  const rate = 8000;
  const n = rate * 30;
  const v = new DataView(new ArrayBuffer(44 + n * 2));
  const text = (at, t) => { for (let i = 0; i < t.length; i += 1) v.setUint8(at + i, t.charCodeAt(i)); };
  text(0, "RIFF"); v.setUint32(4, 36 + n * 2, true); text(8, "WAVEfmt ");
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  text(36, "data"); v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i += 1) v.setInt16(44 + i * 2, Math.round(60 * Math.sin((2 * Math.PI * 40 * i) / rate)), true);
  mediaAudio = new Audio(URL.createObjectURL(new Blob([v.buffer], { type: "audio/wav" })));
  mediaAudio.loop = true;
  const changed = () => {
    const on = !mediaAudio.paused;
    if (on === mediaAudioOn) return;
    mediaAudioOn = on;
    mediaLockCard(on);
    if (!on) resumeMediaAudio();
    window.dispatchEvent(new Event("bizgarh:upload-awake"));
  };
  mediaAudio.addEventListener("playing", changed);
  mediaAudio.addEventListener("pause", changed);
  return mediaAudio;
}

/* desk419: the lock screen shows this sound with a pause button. Pressing it used to stop the
   upload; now the sound goes on until the upload is done. */
function mediaLockCard(on) {
  const ms = navigator.mediaSession;
  if (!ms) return;
  ["pause", "stop"].forEach((action) => {
    try { ms.setActionHandler(action, on ? () => { mediaAudio.play().catch(() => {}); } : null); } catch { /* not known here */ }
  });
  if (!on) { try { ms.metadata = null; } catch { /* fine */ } }
}

/* desk419: a call or another app can stop the sound while the phone is locked. Take it up again a
   few times, but don't fight an app the creator chose to listen to. */
let mediaAudioTries = 0;
let mediaAudioPlayedAt = 0;
function resumeMediaAudio() {
  if (!mediaUploadsRunning) return;
  if (Date.now() - mediaAudioPlayedAt > 60000) mediaAudioTries = 0;
  const wait = [2000, 10000, 30000][mediaAudioTries];
  if (!wait) return;
  mediaAudioTries += 1;
  setTimeout(() => { if (!mediaAudioOn) { keepMediaPageAwake(); setTimeout(() => { if (!mediaAudioOn) resumeMediaAudio(); }, 1000); } }, wait);
}

function keepMediaPageAwake() {
  if (!MEDIA_ON_PHONE || !mediaUploadsRunning) return;
  const el = mediaAudioEl();
  if (!el.paused) return;
  Promise.resolve(el.play()).then(() => {
    if (!mediaUploadsRunning) { el.pause(); return; }
    mediaAudioPlayedAt = Date.now();
    try {
      navigator.mediaSession.metadata = new MediaMetadata({ title: "Uploading videos — keep this on", artist: "Bizgarh" });
    } catch { /* no lock-screen card */ }
  }).catch(() => { /* needs a tap — see the click listener below */ });
}

/** Is the running upload safe with the screen off? */
function mediaUploadAwake() {
  return !MEDIA_ON_PHONE || mediaAudioOn;
}

if (typeof document !== "undefined" && document.addEventListener) {
  const again = () => { keepMediaScreenOn(); keepMediaPageAwake(); };
  document.addEventListener("visibilitychange", again);
  document.addEventListener("click", (e) => {
    again();
    const t = e.target;
    if (!MEDIA_ON_PHONE || mediaUploadsRunning || !t || !t.matches || !t.matches('input[type="file"][accept*="video"]')) return;
    // Opening the picker: play once under this tap, so the upload may play it later without one.
    const el = mediaAudioEl();
    Promise.resolve(el.play()).then(() => { if (!mediaUploadsRunning) el.pause(); }).catch(() => {});
  }, true);
}

/**
 * Upload a blob to R2 via /api/media. Larger files go up as parts, several at once.
 * opts.signal cancels. opts.resume ({ uploadId, partSize, etags }) continues an earlier upload and
 * opts.onState receives that record after every part; with onState a failed upload keeps its parts.
 * Returns { key, src }.
 */
async function putMediaRemote(key, blob, onProgress, opts) {
  mediaUploadsRunning += 1;
  keepMediaScreenOn();
  keepMediaPageAwake();
  try {
    return await sendMediaRemote(key, blob, onProgress, opts || {});
  } catch (err) {
    // The earlier upload has expired on the server: send the whole file again.
    if (!(opts && opts.resume) || !err || err.code !== "upload_gone") throw err;
    return await sendMediaRemote(key, blob, onProgress, { ...opts, resume: null });
  } finally {
    mediaUploadsRunning -= 1;
    setTimeout(() => {
      if (mediaUploadsRunning) return;
      if (mediaAudio) mediaAudio.pause();
      if (!mediaWakeLock) return;
      mediaWakeLock.release().catch(() => {});
      mediaWakeLock = null;
    }, 3000);
  }
}

async function sendMediaRemote(key, blob, onProgress, opts) {
  const signal = opts.signal || null;
  const cancelled = () => {
    const err = new Error("Media upload cancelled");
    err.code = "MEDIA_CANCELLED";
    return err;
  };
  if (signal && signal.aborted) throw cancelled();
  const k = String(key || "").trim();
  if (!k) throw new Error("Missing media key");
  const typed = blob instanceof Blob
    ? (blob.type ? blob : new Blob([blob], { type: "video/mp4" }))
    : new Blob([blob], { type: "video/mp4" });
  const contentType = typed.type || "video/mp4";
  const url = mediaUrlForKey(k);
  const size = typed.size || 0;
  const SINGLE_MAX = /^video\//.test(contentType) ? MEDIA_PART_SIZE : 16 * 1024 * 1024;

  if (size <= SINGLE_MAX) {
    const data = await putMediaWithRetry(url, typed, mediaStaffHeaders(contentType), onProgress, signal);
    return { key: k, src: data.src || url };
  }

  const resume = opts.resume && opts.resume.uploadId && opts.resume.partSize ? opts.resume : null;
  const CHUNK = resume ? resume.partSize : MEDIA_PART_SIZE;
  const init = resume
    ? await postMediaWithRetry(url + "?action=multipart-resume", { uploadId: resume.uploadId }, "Could not continue the upload", signal)
    : await postMediaWithRetry(url + "?action=multipart-init", { contentType }, "Could not start media upload", signal);
  const uploadId = String(init.uploadId || "");
  if (!uploadId) throw new Error("Could not start media upload");
  const token = String(init.uploadToken || "");
  const count = Math.ceil(size / CHUNK);
  const etags = Array.from({ length: count }, (_, i) => (resume && resume.etags && resume.etags[i]) || "");
  const sizeOf = (i) => Math.min(CHUNK, size - i * CHUNK);
  const sent = etags.map((tag, i) => (tag ? sizeOf(i) : 0));
  const saveState = () => { if (opts.onState) opts.onState({ uploadId, partSize: CHUNK, etags: etags.slice() }); };
  saveState();
  // One failed part (or Cancel) stops the others at once.
  const stop = new AbortController();
  const onCancel = () => stop.abort();
  if (signal && signal.aborted) onCancel(); // cancelled while the upload was being opened
  else if (signal) signal.addEventListener("abort", onCancel, { once: true });
  let best = 0;
  const report = () => {
    if (!onProgress || stop.signal.aborted) return;
    // Never back (a retried part restarts) and never 100% until the server has joined the parts.
    best = Math.max(best, Math.min(0.999, sent.reduce((a, b) => a + b, 0) / size));
    onProgress(best);
  };
  report();
  const sendPart = (i) => {
    const slice = typed.slice(i * CHUNK, i * CHUNK + sizeOf(i));
    const path = url + "?action=part&uploadId=" + encodeURIComponent(uploadId) + "&partNumber=" + (i + 1);
    const progress = (frac) => { sent[i] = slice.size * frac; report(); };
    let tryFast = !!token;
    return mediaRetry(async () => {
      const fast = tryFast && mediaFastHostOk();
      try {
        const data = fast
          ? await xhrPutMedia(MEDIA_FAST_HOST + path, slice, { "Content-Type": contentType, "X-Upload-Token": token }, progress, stop.signal)
          : await xhrPutMedia(path, slice, mediaStaffHeaders(contentType), progress, stop.signal);
        if (!data.etag) throw new Error("Media upload failed. Check the network and try again.");
        if (fast) mediaFastFails = 0;
        return data.etag;
      } catch (err) {
        if (err.code === "MEDIA_CANCELLED" || err.code === "upload_gone") throw err;
        if (!err.status) await assertMediaReadable(slice);
        if (fast) {
          tryFast = false; // this part goes to www from here on
          if (!document.hidden && navigator.onLine !== false) mediaFastFails += 1;
          delete err.status; // a refusal there is not final: www decides
        }
        throw err;
      }
    }, stop.signal);
  };
  let nextPart = 0;
  let failure = null;
  const sendParts = async () => {
    while (nextPart < count && !stop.signal.aborted) {
      const i = nextPart++;
      if (etags[i]) continue; // already on the server
      try {
        etags[i] = await withMediaPartSlot(() => {
          if (stop.signal.aborted) throw cancelled();
          return sendPart(i);
        });
        sent[i] = sizeOf(i);
        saveState();
        report();
      } catch (err) {
        if (!failure) failure = err;
        stop.abort();
      }
    }
  };
  try {
    await Promise.all(Array.from({ length: Math.min(MEDIA_PART_SLOTS, count) }, sendParts));
    if (signal && signal.aborted) throw cancelled();
    if (failure) throw failure;
    const parts = etags.map((etag, i) => ({ partNumber: i + 1, etag }));
    const done = await postMediaWithRetry(url + "?action=multipart-complete", { uploadId, parts, size }, "Could not finish media upload", signal);
    if (onProgress) onProgress(1);
    return { key: k, src: done.src || url };
  } catch (err) {
    // Keep the parts when the caller can continue later; otherwise (or on Cancel) drop them.
    if (!opts.onState || (signal && signal.aborted)) {
      try {
        await fetch(url + "?action=multipart-abort", {
          method: "POST",
          credentials: "same-origin",
          headers: { ...mediaStaffHeaders("application/json"), "Content-Type": "application/json" },
          body: JSON.stringify({ uploadId })
        });
      } catch { /* ignore abort errors */ }
    }
    throw err;
  } finally {
    if (signal) signal.removeEventListener("abort", onCancel);
  }
}

/**
 * Push IndexedDB-only lesson blobs to R2 and rewrite lesson.src so live learners can play.
 * Run from Control when staff still has the original browser files.
 */
async function syncLocalLessonMediaToRemote(opts) {
  const silent = !!(opts && opts.silent);
  const headers = typeof catalogStaffHeaders === "function" ? catalogStaffHeaders() : {};
  if (!headers["X-Staff-Email"]) return { synced: 0, skipped: "no_staff" };
  const ready = await mediaRemoteReady();
  if (!ready) return { synced: 0, skipped: "media_missing" };

  const map = courseVideosMap();
  const remote = typeof remoteVideosMap === "function" ? remoteVideosMap() : {};
  let synced = 0;
  const courseIds = new Set([...Object.keys(map), ...Object.keys(remote || {})]);
  for (const courseId of courseIds) {
    const localList = Array.isArray(map[courseId]) ? map[courseId] : null;
    const remoteList = Array.isArray(remote?.[courseId]) ? remote[courseId] : null;
    const lessons = (localList || remoteList || []).map((l) => (l && typeof l === "object" ? { ...l } : l));
    if (!lessons.length) continue;
    let touched = false;
    for (let i = 0; i < lessons.length; i += 1) {
      const l = lessons[i];
      if (!l || !l.fileKey) continue;
      if (l.vdoId) continue;
      const src = String(l.src || "");
      if (src && (/^https?:\/\//i.test(src) || src.startsWith("/api/media/"))) continue;
      let blob = null;
      try { blob = await getVideoBlob(l.fileKey); } catch { blob = null; }
      if (!blob) continue;
      try {
        const up = await putMediaRemote(l.fileKey, blob);
        lessons[i] = { ...l, src: up.src || mediaUrlForKey(l.fileKey), fileKey: l.fileKey };
        synced += 1;
        touched = true;
      } catch (err) {
        if (!silent && typeof toast === "function") {
          toast("Could not sync " + (l.t || l.fileKey) + ": " + (err.message || "upload failed"));
        }
      }
    }
    if (touched) map[courseId] = lessons;
  }
  if (synced) {
    setCourseVideosMap(map);
    // Also rewrite remote-only copies that staff mirrored into localStorage.
    try {
      if (typeof pushCatalogRemote === "function") await pushCatalogRemote({ silent: true });
    } catch { /* ignore */ }
    if (!silent && typeof toast === "function") {
      toast(synced === 1 ? "Synced 1 lesson video to live media" : ("Synced " + synced + " lesson videos to live media"));
    }
  }
  return { synced };
}

/** Resolve a playable URL for a lesson: remote src, else R2 by fileKey, else IndexedDB blob URL. */
async function resolveLessonPlayUrl(lesson) {
  if (!lesson) return { url: "", mode: "empty" };
  const src = String(lesson.src || "").trim();
  if (src && (/^https?:\/\//i.test(src) || src.startsWith("/api/media/") || src.startsWith("blob:"))) {
    return { url: src, mode: "src" };
  }
  const key = String(lesson.fileKey || "").trim();
  if (key) {
    const remote = mediaUrlForKey(key);
    try {
      const probe = await fetch(remote, { method: "HEAD", credentials: "same-origin", cache: "no-store" });
      if (probe.ok || probe.status === 206) return { url: remote, mode: "r2" };
    } catch { /* fall through to IndexedDB */ }
    try {
      const blob = await getVideoBlob(key);
      if (blob) {
        return { url: URL.createObjectURL(blob), mode: "idb", blobUrl: true };
      }
    } catch { /* missing locally */ }
    return { url: "", mode: "missing", key };
  }
  if (src) return { url: src, mode: "src" };
  return { url: "", mode: "empty" };
}

function parseVdoCipherId(value) {
  const s = String(value || "").trim();
  if (!s || /\.(mp4|webm|ogg|mov)(\?|#|$)/i.test(s)) return "";
  if (/^https?:\/\//i.test(s) && !/vdocipher\.com/i.test(s)) return "";
  const fromUrl = s.match(/vdocipher\.com\/(?:dashboard\/)?videos?\/([A-Za-z0-9_-]+)/i)
    || s.match(/[?&](?:videoId|id)=([A-Za-z0-9_-]{6,64})/i);
  const id = (fromUrl && fromUrl[1]) || (/^[A-Za-z0-9_-]{6,64}$/.test(s) ? s : "");
  if (!id || /^(watch|embed|shorts|http|https)$/i.test(id)) return "";
  return id;
}

function lessonMediaLabel(lesson) {
  if (lesson?.vdoId) return "VdoCipher DRM";
  if (lesson?.fileKey) return "uploaded file";
  return "link";
}

function ensureVdoPlayerApi() {
  if (window.VdoPlayer) return Promise.resolve();
  if (window.__vdoApiWait) return window.__vdoApiWait;
  window.__vdoApiWait = new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "https://player.vdocipher.com/v2/api.js";
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => {
      window.__vdoApiWait = null;
      reject(new Error("Could not load the DRM player"));
    };
    document.head.appendChild(s);
  });
  return window.__vdoApiWait;
}

async function fetchVdoOtp(videoId) {
  const u = typeof getUser === "function" ? getUser() : null;
  const res = await fetch("/api/video/otp", {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      videoId,
      email: u?.email || "",
      name: u?.name || ""
    })
  });
  const data = await res.json().catch(() => ({}));
  if (!data.ok || !data.otp || !data.playbackInfo) {
    const err = new Error(data.error || "Could not unlock this DRM lesson. Add VDOCIPHER_API_SECRET on the server.");
    err.code = String(data.code || "");
    if (res.status === 401 && err.code === "signed_out" && typeof forceRelogin === "function") {
      setTimeout(() => forceRelogin({ reload: true }), 2500);
    }
    throw err;
  }
  return data;
}

async function fetchVdoUpload(title) {
  let res;
  try {
    res = await fetch("/api/video/upload", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: title || "Lesson" })
    });
  } catch {
    const err = new Error("DRM upload needs the live Bizgarh server");
    err.code = "NO_DRM";
    throw err;
  }
  const data = await res.json().catch(() => ({}));
  if (!data.ok || !data.videoId || !data.clientPayload) {
    const err = new Error(data.error || "Could not start VdoCipher upload");
    const noDrm = data.ready === false || res.status === 404 || res.status === 503;
    const needUploader = res.status === 403 || data.code === "VDO_UPLOADER" || /Uploader permission/i.test(String(data.error || ""));
    err.code = needUploader ? "VDO_UPLOADER" : (noDrm ? "NO_DRM" : "UPLOAD");
    throw err;
  }
  return data;
}

function uploadFileToVdo(payload, file, onProgress) {
  const p = payload.clientPayload || {};
  if (!p.uploadLink) return Promise.reject(new Error("Missing VdoCipher upload link"));
  const fd = new FormData();
  const order = [
    "key",
    "policy",
    "x-amz-credential",
    "x-amz-algorithm",
    "x-amz-date",
    "x-amz-signature",
    "success_action_status",
    "success_action_redirect"
  ];
  order.forEach((k) => {
    if (k === "success_action_status") {
      fd.append(k, String(p[k] != null && p[k] !== "" ? p[k] : "201"));
      return;
    }
    if (k === "success_action_redirect") {
      fd.append(k, p[k] == null ? "" : String(p[k]));
      return;
    }
    if (p[k] == null || p[k] === "") return;
    fd.append(k, String(p[k]));
  });
  Object.keys(p).forEach((k) => {
    if (k === "uploadLink" || order.includes(k)) return;
    if (p[k] == null || p[k] === "" || typeof p[k] === "object") return;
    fd.append(k, String(p[k]));
  });
  const safeName = String(file.name || "lesson.mp4")
    .replace(/[^\w.\-]+/g, "_")
    .replace(/_+/g, "_")
    .slice(0, 80) || "lesson.mp4";
  fd.append("file", file, safeName);
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", p.uploadLink);
    xhr.onload = () => {
      if (xhr.status === 200 || xhr.status === 201 || xhr.status === 204) {
        resolve();
        return;
      }
      const tip = String(xhr.responseText || "")
        .replace(/<[^>]+>/g, " ")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 140);
      reject(new Error(tip || ("Could not upload this file to VdoCipher (" + xhr.status + ")")));
    };
    xhr.onerror = () => reject(new Error("Upload failed. Check the file and try again."));
    xhr.onabort = () => reject(new Error("Upload cancelled"));
    if (xhr.upload && onProgress) {
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable) onProgress(e.loaded / e.total);
      };
    }
    xhr.send(fd);
  });
}

function setAdminUploadProgress(form, fraction) {
  const bar = form.querySelector("[data-upload-bar]");
  const fill = form.querySelector("[data-upload-fill]");
  const btn = form.querySelector("button[type=submit]");
  const pct = Math.max(0, Math.min(100, Math.round(Number(fraction || 0) * 100)));
  if (bar) bar.hidden = pct <= 0;
  if (fill) fill.style.width = pct + "%";
  if (btn && pct > 0 && pct < 100) btn.textContent = "Uploading " + pct + "%";
  if (btn && pct >= 100) btn.textContent = "Saving…";
}

function normLessonTitleKey(s) {
  return String(s || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

async function fetchVdoLibrary(opts) {
  const headers = typeof catalogStaffHeaders === "function" ? catalogStaffHeaders() : { "Content-Type": "application/json" };
  const q = opts && opts.q ? ("&q=" + encodeURIComponent(opts.q)) : "";
  const res = await fetch("/api/video/list?limit=100" + q, {
    method: "GET",
    credentials: "same-origin",
    headers
  });
  const data = await res.json().catch(() => ({}));
  if (!data.ok) {
    const err = new Error(data.error || "Could not list VdoCipher videos");
    err.code = data.code || "";
    throw err;
  }
  return Array.isArray(data.videos) ? data.videos : [];
}

/**
 * Match classroom lessons missing vdoId to VdoCipher library titles (staff).
 * Sets vdoId + drm:true, clears fileKey/src for linked lessons, pushes KV.
 */
async function linkClassroomLessonsToVdoCipher(courseId, opts) {
  const silent = !!(opts && opts.silent);
  const headers = typeof catalogStaffHeaders === "function" ? catalogStaffHeaders() : {};
  if (!headers["X-Staff-Email"]) return { linked: 0, skipped: "no_staff" };
  const id = String(courseId || "").trim();
  if (!id) return { linked: 0, skipped: "no_course" };
  let library = [];
  try {
    library = await fetchVdoLibrary();
  } catch (err) {
    if (!silent && typeof toast === "function") toast(err.message || "Could not list DRM videos");
    return { linked: 0, skipped: "list_failed", error: err.message || "" };
  }
  if (!library.length) return { linked: 0, skipped: "empty_library" };

  const byTitle = new Map();
  library.forEach((v) => {
    const key = normLessonTitleKey(v.title);
    if (key && !byTitle.has(key)) byTitle.set(key, v);
  });

  const map = courseVideosMap();
  const remote = typeof remoteVideosMap === "function" ? remoteVideosMap() : {};
  const list = Array.isArray(map[id])
    ? map[id].map((l) => (l && typeof l === "object" ? { ...l } : l))
    : (Array.isArray(remote[id]) ? remote[id].map((l) => (l && typeof l === "object" ? { ...l } : l)) : []);
  if (!list.length) return { linked: 0, skipped: "no_lessons" };

  let linked = 0;
  const unmatched = [];
  list.forEach((l, i) => {
    if (!l || (l.kind && l.kind !== "video")) return;
    if (parseVdoCipherId(l.vdoId)) return;
    const key = normLessonTitleKey(l.t);
    const hit = key && byTitle.get(key);
    if (!hit || !hit.id) {
      unmatched.push(l.t || ("lesson-" + i));
      return;
    }
    list[i] = {
      ...l,
      vdoId: String(hit.id),
      drm: true,
      src: "",
      fileKey: ""
    };
    linked += 1;
  });
  if (linked) {
    map[id] = list;
    setCourseVideosMap(map);
    try {
      if (typeof pushCatalogRemote === "function") await pushCatalogRemote({ silent: true });
    } catch { /* ignore */ }
    if (!silent && typeof toast === "function") {
      toast(linked === 1 ? "Linked 1 lesson to VdoCipher DRM" : ("Linked " + linked + " lessons to VdoCipher DRM"));
    }
  } else if (!silent && typeof toast === "function") {
    toast(unmatched.length
      ? "No title matches in VdoCipher — re-upload with DRM or paste video IDs"
      : "Lessons already linked to VdoCipher");
  }
  return { linked, unmatched };
}

async function addClassroomLesson(courseId, fields, onProgress) {
  const vdoId = parseVdoCipherId(fields.vdoId || fields.src);
  const src = String(fields.src || "").trim();
  const file = fields.file;
  // Classroom videos are VdoCipher DRM by default (checkbox on). Never fall back to IndexedDB/R2.
  const wantDrm = fields.drm !== false;
  if (!file && !src && !vdoId) throw new Error("Choose a video file to upload");
  const lessonId = "v-" + Date.now();
  const lesson = {
    id: lessonId,
    t: String(fields.title || "").trim(),
    dur: String(fields.dur || "").trim() || "video",
    src: vdoId ? "" : (wantDrm ? "" : src),
    kind: fields.kind || "video",
    published: fields.published !== false,
    drm: wantDrm
  };
  if (vdoId) {
    lesson.vdoId = vdoId;
    lesson.drm = true;
    lesson.src = "";
  }
  if (file && !lesson.vdoId) {
    const kind = String(file.type || "").toLowerCase();
    const name = String(file.name || "").toLowerCase();
    if (kind && !kind.startsWith("video/") && !/\.(mp4|webm|mov|m4v|mkv)$/.test(name)) {
      throw new Error("Choose an MP4 or similar video file");
    }
    if (!wantDrm) {
      throw new Error("Turn on Protect this video (DRM) — classroom lessons stream via VdoCipher, not open files");
    }
    try {
      const up = await fetchVdoUpload(lesson.t || file.name);
      if (onProgress) onProgress(0.02);
      await uploadFileToVdo(up, file, onProgress);
      lesson.vdoId = String(up.videoId);
      lesson.src = "";
      lesson.fileKey = "";
      lesson.drm = true;
      if (onProgress) onProgress(1);
    } catch (err) {
      if (err && err.code === "VDO_UPLOADER") {
        throw new Error("VdoCipher Uploader permission missing. In VdoCipher → Config → API Keys enable Uploader (or Full Access), set VDOCIPHER_API_SECRET on Cloudflare Pages, redeploy, then upload again.");
      }
      throw err;
    }
  }
  if (fields.notes) lesson.notes = String(fields.notes || "").trim();
  if (fields.pdf) lesson.pdf = String(fields.pdf || "").trim();
  if (fields.pdfName) lesson.pdfName = String(fields.pdfName || "").trim();
  setCourseLessons(courseId, (courseVideosMap()[courseId] || []).concat(lesson));
  // Immediate KV flush so public classroom sees vdoId without waiting on debounce.
  if (typeof pushCatalogRemote === "function") {
    try { await pushCatalogRemote({ silent: true }); } catch { /* schedule still pending via applyCoursePatch */ }
  }
  return lesson;
}

function nextPathMap() {
  try { return JSON.parse(localStorage.getItem(NEXT_PATH_KEY) || "{}"); } catch { return {}; }
}
function setNextPathMap(map) { localStorage.setItem(NEXT_PATH_KEY, JSON.stringify(map)); }
function mentorLessonsMap() {
  try { return JSON.parse(localStorage.getItem(MENTOR_LESSONS_KEY) || "{}"); } catch { return {}; }
}
function setMentorLessons(programId, lessons) {
  const map = mentorLessonsMap();
  map[programId] = Array.isArray(lessons) ? lessons : [];
  localStorage.setItem(MENTOR_LESSONS_KEY, JSON.stringify(map));
}

const COURSES = [
  {
    id: "slingshot",
    title: "Slingshot: The 5-Minute Trading Edge",
    // Fallback shown only when the live catalog can't load — keep in step with Control.
    instructor: "Rehan Khan",
    learners: "1,240",
    rating: "4.9",
    price: 449,
    old: 999,
    cat: "trending",
    cover: "slingshot",
    hours: "5.0",
    lessons: 6,
    // Hindi is the original track; English is the translation (Original chip).
    languages: ["Hindi", "English"],
    description: "A focused 5-minute trading edge for Indian desks — written process, invalidation, and size. Education, not tips."
  }
];

const COVERS = {
  slingshot: { bg: "linear-gradient(135deg,#0b1220 0%,#1e3a5f 55%,#c2410c 100%)", title: "SLINGSHOT<br>5-MINUTE", sub: "Trading edge" }
};

const MENTORS = [
  { name: "Aarav Mehta", role: "Full-time trader", tag: "Intraday", img: "/img/instructors/aarav-mehta.jpg?v=8" },
  { name: "Neha Kapoor", role: "Options specialist", tag: "Income strategies", img: "/img/instructors/neha-kapoor.jpg?v=10" },
  { name: "Vikram Singh", role: "Price action coach", tag: "Swing trading", img: "/img/instructors/vikram-singh.jpg?v=1" },
  { name: "Ananya Rao", role: "Long-term investor", tag: "Portfolio", img: "/img/instructors/ananya-rao.jpg?v=3" },
  { name: "Kabir Joshi", role: "Index options", tag: "Bank Nifty", img: "/img/instructors/kabir-joshi.jpg?v=10" },
  { name: "Rohan Desai", role: "Fund researcher", tag: "Mutual funds", img: "/img/instructors/rohan-desai.jpg?v=14" },
  { name: "Priya Nair", role: "Asset allocation", tag: "SIP lab", img: "/img/instructors/priya-nair.jpg?v=4" },
  { name: "Meera Iyer", role: "Options coach", tag: "Defined risk", img: "/img/instructors/meera-iyer.jpg?v=2" }
];

function instructorEdits() {
  try { return JSON.parse(localStorage.getItem(INSTRUCTOR_EDITS_KEY) || "{}"); } catch { return {}; }
}
function setInstructorEdits(map) {
  saveJson(INSTRUCTOR_EDITS_KEY, map);
}

/** Shared KV instructor faces (control Staff → public /instructors). */
const INSTRUCTORS_API = "/api/catalog/instructors";
const INSTRUCTORS_CACHE_KEY = "tradeshalaInstructorsRemoteCache";
let __instructorsRemote = null;
let __instructorsPushTimer = null;
let __instructorsHydrated = false;

function emptyRemoteInstructors() {
  return { version: 1, updatedAt: null, updatedBy: "", edits: {} };
}

function getRemoteInstructors() {
  if (__instructorsRemote) return __instructorsRemote;
  try {
    const cached = JSON.parse(localStorage.getItem(INSTRUCTORS_CACHE_KEY) || "null");
    if (cached && typeof cached === "object") {
      __instructorsRemote = {
        version: cached.version || 1,
        updatedAt: cached.updatedAt || null,
        updatedBy: cached.updatedBy || "",
        edits: cached.edits && typeof cached.edits === "object" ? cached.edits : {}
      };
      return __instructorsRemote;
    }
  } catch { /* ignore */ }
  return emptyRemoteInstructors();
}

function setRemoteInstructors(doc) {
  const next = {
    version: doc?.version || 1,
    updatedAt: doc?.updatedAt || null,
    updatedBy: doc?.updatedBy || "",
    edits: doc?.edits && typeof doc.edits === "object" ? doc.edits : {}
  };
  __instructorsRemote = next;
  try { localStorage.setItem(INSTRUCTORS_CACHE_KEY, JSON.stringify(next)); } catch { /* ignore */ }
  return next;
}

function mergedInstructorEdits() {
  const remote = getRemoteInstructors().edits || {};
  const local = instructorEdits();
  // Public: after hydrate, remote is authoritative so control deletes/hides stick.
  if (__instructorsHydrated && typeof isAdminPage === "function" && !isAdminPage()) {
    return remote;
  }
  return { ...remote, ...local };
}

function buildInstructorsPushPayload() {
  return { edits: instructorEdits() };
}

async function pushInstructorsRemote(opts) {
  const silent = !opts || opts.silent !== false;
  if (__instructorsPushTimer) {
    clearTimeout(__instructorsPushTimer);
    __instructorsPushTimer = null;
  }
  const headers = typeof catalogStaffHeaders === "function"
    ? catalogStaffHeaders()
    : { "Content-Type": "application/json" };
  if (!headers["X-Staff-Email"]) {
    if (!silent) console.warn("[instructors] skip push — no staff session");
    return { ok: false, skipped: "no_staff" };
  }
  try {
    const payload = buildInstructorsPushPayload();
    if (typeof ensureInstructorEditPhotosFitBudget === "function") {
      const fitted = await ensureInstructorEditPhotosFitBudget(payload.edits);
      if (fitted.changed) {
        payload.edits = fitted.edits;
        setInstructorEdits(fitted.edits);
      }
    }
    const res = await fetch(INSTRUCTORS_API, {
      method: "PUT",
      headers,
      credentials: "same-origin",
      body: JSON.stringify(payload)
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) {
      if (!silent) console.warn("[instructors] push failed", data?.error || res.status);
      return { ok: false, error: data?.error || String(res.status) };
    }
    setRemoteInstructors(data);
    return { ok: true, data };
  } catch (err) {
    if (!silent) console.warn("[instructors] push error", err);
    return { ok: false, error: String(err?.message || err) };
  }
}

function scheduleInstructorsPush() {
  if (__instructorsPushTimer) clearTimeout(__instructorsPushTimer);
  __instructorsPushTimer = setTimeout(() => {
    __instructorsPushTimer = null;
    pushInstructorsRemote({ silent: true });
  }, 400);
}

async function hydrateInstructorsFromRemote() {
  try {
    const res = await fetch(INSTRUCTORS_API, {
      method: "GET",
      credentials: "same-origin",
      cache: "no-store",
      signal: typeof AbortSignal !== "undefined" && AbortSignal.timeout ? AbortSignal.timeout(8000) : undefined
    });
    if (!res.ok) {
      __instructorsHydrated = true;
      return getRemoteInstructors();
    }
    const data = await res.json().catch(() => null);
    if (!data || !data.ok) {
      __instructorsHydrated = true;
      return getRemoteInstructors();
    }
    const hasContent = data.edits && Object.keys(data.edits).length;
    if (!hasContent) {
      const localPayload = buildInstructorsPushPayload();
      const localHas = Object.keys(localPayload.edits || {}).length;
      const headers = typeof catalogStaffHeaders === "function" ? catalogStaffHeaders() : {};
      if (localHas && headers["X-Staff-Email"]) {
        await pushInstructorsRemote({ silent: true });
      }
      __instructorsHydrated = true;
      return getRemoteInstructors();
    }
    setRemoteInstructors(data);
    // Mirror into localStorage only on control/admin so staff devices stay in sync.
    if (typeof isAdminPage === "function" && isAdminPage()) {
      try {
        const local = instructorEdits();
        const remoteEdits = data.edits || {};
        Object.keys(remoteEdits).forEach((id) => {
          local[id] = { ...remoteEdits[id], ...(local[id] || {}) };
        });
        if (Object.keys(remoteEdits).length) setInstructorEdits(local);
      } catch { /* ignore mirror errors */ }
    }
    __instructorsHydrated = true;
    return getRemoteInstructors();
  } catch {
    __instructorsHydrated = true;
    return getRemoteInstructors();
  }
}

/** Shared KV staff / sub-admin roster (/control is source of truth). */
const STAFF_API = "/api/catalog/staff";
const STAFF_CACHE_KEY = "tradeshalaStaffRemoteCache";
let __staffRemote = null;
let __staffPushTimer = null;
let __staffHydrated = false;

function emptyRemoteStaff() {
  return { version: 1, updatedAt: null, updatedBy: "", staff: [], grantedEmails: [], roster: [] };
}

function getRemoteStaff() {
  if (__staffRemote) return __staffRemote;
  try {
    const cached = JSON.parse(localStorage.getItem(STAFF_CACHE_KEY) || "null");
    if (cached && typeof cached === "object") {
      __staffRemote = {
        version: cached.version || 1,
        updatedAt: cached.updatedAt || null,
        updatedBy: cached.updatedBy || "",
        staff: Array.isArray(cached.staff) ? cached.staff : [],
        grantedEmails: Array.isArray(cached.grantedEmails) ? cached.grantedEmails : [],
        roster: Array.isArray(cached.roster) ? cached.roster : []
      };
      return __staffRemote;
    }
  } catch { /* ignore */ }
  return emptyRemoteStaff();
}

function setRemoteStaff(doc) {
  const next = {
    version: doc?.version || 1,
    updatedAt: doc?.updatedAt || null,
    updatedBy: doc?.updatedBy || "",
    staff: Array.isArray(doc?.staff) ? doc.staff : [],
    grantedEmails: Array.isArray(doc?.grantedEmails) ? doc.grantedEmails : [],
    roster: Array.isArray(doc?.roster) ? doc.roster : []
  };
  __staffRemote = next;
  try { localStorage.setItem(STAFF_CACHE_KEY, JSON.stringify(next)); } catch { /* ignore */ }
  return next;
}

/* desk366: deletes are sent explicitly — the server never drops a row just because this
 * browser's roster doesn't have it, and never applies a password unless it is a typed reset. */
const STAFF_REMOVED_KEY = "tradeshalaStaffRemoved";
function staffRemovedQueue() {
  try { return JSON.parse(localStorage.getItem(STAFF_REMOVED_KEY) || "[]").map(normEmail).filter((e) => e.includes("@")); } catch { return []; }
}
function queueStaffRemoved(email) {
  const mail = normEmail(email);
  if (!mail.includes("@")) return;
  const next = Array.from(new Set(staffRemovedQueue().concat([mail])));
  try { localStorage.setItem(STAFF_REMOVED_KEY, JSON.stringify(next)); } catch { /* ignore */ }
}
function buildStaffPushPayload(savedRow) {
  let staff = typeof staffList === "function" ? staffList() : [];
  // desk423: the row just saved travels as typed, even when this browser's storage is full.
  if (savedRow && savedRow.email) {
    const mail = normEmail(savedRow.email);
    staff = staff.some((s) => normEmail(s?.email) === mail)
      ? staff.map((s) => (normEmail(s?.email) === mail ? savedRow : s))
      : staff.concat([savedRow]);
  }
  // Never write seeded MENTORS[] demo Sub-admins back to KV.
  const demo = [];
  if (typeof AdminCore !== "undefined" && AdminCore.isDemoMentorStaffEmail) {
    staff = staff.filter((s) => {
      if (!AdminCore.isDemoMentorStaffEmail(s?.email)) return true;
      demo.push(normEmail(s?.email));
      return false;
    });
  }
  // Only a password typed into Control (passwordReset) travels; any other copy stays home.
  staff = staff.map((s) => {
    if (!s || typeof s !== "object") return s;
    const { password, passwordReset, ...rest } = s;
    return passwordReset && password ? { ...rest, password, passwordReset: true } : rest;
  });
  const removed = Array.from(new Set(staffRemovedQueue().concat(demo.filter(Boolean))));
  return {
    staff,
    grantedEmails: grantedAdminEmails(),
    removed,
    grantedRemoved: removed
  };
}
/** After a successful push: forget sent deletes and drop typed passwords from this browser. */
function settleStaffPush(sent) {
  const sentRemoved = new Set((sent && sent.removed) || []);
  const left = staffRemovedQueue().filter((e) => !sentRemoved.has(e));
  try { localStorage.setItem(STAFF_REMOVED_KEY, JSON.stringify(left)); } catch { /* ignore */ }
  if (typeof staffList !== "function" || typeof writeList !== "function") return;
  const list = staffList();
  if (!list.some((s) => s && s.passwordReset)) return;
  // Only the row whose reset was just sent changes: the flag goes, so it is never re-sent.
  writeList(STAFF_KEY, list.map((s) => {
    if (!s || typeof s !== "object" || !s.passwordReset) return s;
    const { passwordReset, ...rest } = s;
    return rest;
  }));
}

function applyPublicStaffRoster(roster, granted) {
  if (Array.isArray(granted)) setGrantedAdminEmails(granted);
  if (!Array.isArray(roster) || !roster.length) return;
  const local = staffList();
  const byEmail = new Map(local.map((s) => [normEmail(s.email), s]));
  let changed = false;
  roster.forEach((row) => {
    const email = normEmail(row?.email);
    if (!email) return;
    // Never reintroduce seeded MENTORS[] Sub-admins from a stale public roster.
    if (typeof AdminCore !== "undefined" && AdminCore.isDemoMentorStaffEmail
      && AdminCore.isDemoMentorStaffEmail(email)) {
      if (byEmail.has(email)) {
        byEmail.delete(email);
        changed = true;
      }
      return;
    }
    const prev = byEmail.get(email);
    if (!prev) {
      byEmail.set(email, {
        name: row.name || email.split("@")[0],
        email,
        role: row.role || "subadmin",
        status: row.status || "active",
        googleAuth: !!row.googleAuth,
        creatorEnabled: !!row.creatorEnabled,
        showAsExpert: !!row.showAsExpert,
        photo: row.photo || "",
        referralCode: row.referralCode || "",
        creatorId: row.creatorId || ""
      });
      changed = true;
      return;
    }
    const next = {
      ...prev,
      name: row.name || prev.name,
      role: row.role || prev.role,
      status: row.status || prev.status,
      googleAuth: row.googleAuth != null ? !!row.googleAuth : prev.googleAuth,
      creatorEnabled: row.creatorEnabled != null ? !!row.creatorEnabled : prev.creatorEnabled,
      showAsExpert: row.showAsExpert != null ? !!row.showAsExpert : !!prev.showAsExpert
    };
    if (row.photo && !String(row.photo).startsWith("data:")) next.photo = row.photo;
    if (row.referralCode) next.referralCode = row.referralCode;
    if (row.creatorId) next.creatorId = row.creatorId;
    byEmail.set(email, next);
    changed = true;
  });
  if (changed) writeList(STAFF_KEY, Array.from(byEmail.values()));
}

function applyControlStaffDoc(data) {
  const remoteStaff = Array.isArray(data.staff) ? data.staff : [];
  // /control is source of truth: replace local roster when KV has rows.
  if (remoteStaff.length) {
    writeList(STAFF_KEY, remoteStaff);
    if (typeof AdminCore !== "undefined" && AdminCore.migrateStaff) {
      try { AdminCore.migrateStaff(); } catch { /* ignore */ }
    }
    // Strip seeded mentor demos even if KV still has them; push happens in hydrate.
    if (typeof AdminCore !== "undefined" && AdminCore.purgeDemoMentorStaff) {
      try { AdminCore.purgeDemoMentorStaff({ push: false }); } catch { /* ignore */ }
    }
  }
  if (Array.isArray(data.grantedEmails)) setGrantedAdminEmails(data.grantedEmails);
  else applyPublicStaffRoster(data.roster || [], data.grantedEmails);
}

async function pushStaffRemote(opts) {
  const silent = !opts || opts.silent !== false;
  if (__staffPushTimer) {
    clearTimeout(__staffPushTimer);
    __staffPushTimer = null;
  }
  const headers = typeof catalogStaffHeaders === "function"
    ? catalogStaffHeaders()
    : { "Content-Type": "application/json" };
  if (!headers["X-Staff-Email"]) {
    if (!silent) console.warn("[staff] skip push — no staff session");
    return { ok: false, skipped: "no_staff" };
  }
  try {
    const payload = buildStaffPushPayload(opts && opts.row);
    if (typeof ensureStaffPhotosFitBudget === "function") {
      const fitted = await ensureStaffPhotosFitBudget(payload.staff);
      if (fitted.changed) {
        payload.staff = fitted.staff;
        if (typeof writeList === "function") writeList(STAFF_KEY, fitted.staff);
      }
    }
    const res = await fetch(STAFF_API, {
      method: "PUT",
      headers,
      credentials: "same-origin",
      body: JSON.stringify(payload)
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) {
      if (!silent) console.warn("[staff] push failed", data?.error || res.status);
      return { ok: false, error: data?.error || String(res.status) };
    }
    settleStaffPush(payload);
    setRemoteStaff(data);
    const dropped = Array.isArray(data.staff)
      ? data.staff.filter((s) => s && s.photoInlineDropped).length
      : 0;
    if (dropped && typeof toast === "function") {
      toast("One or more staff photos were too large and could not be saved");
    }
    return { ok: true, data };
  } catch (err) {
    if (!silent) console.warn("[staff] push error", err);
    return { ok: false, error: String(err?.message || err) };
  }
}

function scheduleStaffPush() {
  if (__staffPushTimer) clearTimeout(__staffPushTimer);
  __staffPushTimer = setTimeout(() => {
    __staffPushTimer = null;
    pushStaffRemote({ silent: true });
  }, 400);
}

async function hydrateStaffFromRemote() {
  try {
    const headers = typeof catalogStaffHeaders === "function" ? catalogStaffHeaders() : {};
    const res = await fetch(STAFF_API, {
      method: "GET",
      headers,
      credentials: "same-origin",
      cache: "no-store",
      signal: typeof AbortSignal !== "undefined" && AbortSignal.timeout ? AbortSignal.timeout(8000) : undefined
    });
    if (!res.ok) {
      __staffHydrated = true;
      return getRemoteStaff();
    }
    const data = await res.json().catch(() => null);
    if (!data || !data.ok) {
      __staffHydrated = true;
      return getRemoteStaff();
    }
    const hasContent = (Array.isArray(data.staff) && data.staff.length)
      || (Array.isArray(data.roster) && data.roster.length)
      || (Array.isArray(data.grantedEmails) && data.grantedEmails.length);
    if (!hasContent) {
      if (typeof AdminCore !== "undefined" && AdminCore.purgeDemoMentorStaff) {
        try { AdminCore.purgeDemoMentorStaff({ push: false }); } catch { /* ignore */ }
      }
      if (typeof AdminCore !== "undefined" && AdminCore.ensureRehanCreator) {
        try { AdminCore.ensureRehanCreator(); } catch { /* ignore */ }
      }
      const localPayload = buildStaffPushPayload();
      const localHas = (localPayload.staff || []).some((s) => {
        const role = String(s?.role || "");
        return role === "subadmin" || role === "admin" || role === "creator" || s?.creatorEnabled;
      }) || (localPayload.grantedEmails || []).length;
      if (localHas && headers["X-Staff-Email"]) {
        await pushStaffRemote({ silent: true });
      }
      __staffHydrated = true;
      return getRemoteStaff();
    }
    setRemoteStaff(data);
    if (typeof isAdminPage === "function" && isAdminPage() && Array.isArray(data.staff) && data.staff.length) {
      applyControlStaffDoc(data);
    } else {
      applyPublicStaffRoster(data.roster || [], data.grantedEmails || []);
    }
    // After KV roster merge, restore Rehan CRM password on the same admin email.
    if (typeof AdminCore !== "undefined" && AdminCore.ensureRehanCreator) {
      try { AdminCore.ensureRehanCreator(); } catch { /* ignore */ }
    }
    // Drop seeded mentor Sub-admins; push cleaned list to KV when signed in as staff.
    if (typeof AdminCore !== "undefined" && AdminCore.purgeDemoMentorStaff) {
      try {
        const purged = AdminCore.purgeDemoMentorStaff({ push: false });
        if (purged && purged.changed && headers["X-Staff-Email"]) {
          await pushStaffRemote({ silent: true });
        }
      } catch { /* ignore */ }
    }
    __staffHydrated = true;
    return getRemoteStaff();
  } catch {
    __staffHydrated = true;
    return getRemoteStaff();
  }
}

/** Shared KV webinar catalog (control Live → public /live + /webinar). */
const WEBINARS_API = "/api/catalog/webinars";
const WEBINARS_CACHE_KEY = "tradeshalaWebinarsRemoteCache";
let __webinarsRemote = null;
let __webinarsPushTimer = null;
let __webinarsHydrated = false;

function emptyRemoteWebinars() {
  return { version: 1, updatedAt: null, updatedBy: "", webinars: [], deleted: DEMO_WEBINAR_IDS.slice(), rooms: {} };
}

function getRemoteWebinars() {
  if (__webinarsRemote) return __webinarsRemote;
  try {
    const cached = JSON.parse(localStorage.getItem(WEBINARS_CACHE_KEY) || "null");
    if (cached && typeof cached === "object") {
      __webinarsRemote = {
        version: cached.version || 1,
        updatedAt: cached.updatedAt || null,
        updatedBy: cached.updatedBy || "",
        webinars: Array.isArray(cached.webinars) ? cached.webinars : [],
        deleted: Array.isArray(cached.deleted) ? cached.deleted : DEMO_WEBINAR_IDS.slice(),
        rooms: cached.rooms && typeof cached.rooms === "object" ? cached.rooms : {}
      };
      return __webinarsRemote;
    }
  } catch { /* ignore */ }
  return emptyRemoteWebinars();
}

function setRemoteWebinars(doc) {
  const next = {
    version: doc?.version || 1,
    updatedAt: doc?.updatedAt || null,
    updatedBy: doc?.updatedBy || "",
    webinars: Array.isArray(doc?.webinars) ? doc.webinars.filter((w) => w && !isDemoWebinarId(w.id)) : [],
    deleted: Array.from(new Set([
      ...(Array.isArray(doc?.deleted) ? doc.deleted.map(String) : []),
      ...DEMO_WEBINAR_IDS
    ])),
    rooms: doc?.rooms && typeof doc.rooms === "object" ? doc.rooms : {}
  };
  __webinarsRemote = next;
  try { localStorage.setItem(WEBINARS_CACHE_KEY, JSON.stringify(next)); } catch { /* ignore */ }
  return next;
}

function localWebinarRows() {
  pruneDemoWebinarsLocal();
  return readList(LIVE_KEY).filter((w) => w && w.kind !== "class" && !isDemoWebinarId(w.id) && !w.deleted);
}

function buildWebinarsPushPayload() {
  const remote = getRemoteWebinars();
  const remoteRooms = remote.rooms && typeof remote.rooms === "object" ? remote.rooms : {};
  const localRooms = webinarRoomsMap();
  const roomIds = new Set([...Object.keys(remoteRooms), ...Object.keys(localRooms)]);
  const rooms = {};
  roomIds.forEach((id) => {
    if (localRooms[id] && typeof localRooms[id] === "object") rooms[id] = localRooms[id];
    else if (remoteRooms[id] && typeof remoteRooms[id] === "object") rooms[id] = remoteRooms[id];
  });
  return {
    webinars: localWebinarRows(),
    deleted: Array.from(new Set([
      ...readList(DELETED_LIVES_KEY).map(String),
      ...DEMO_WEBINAR_IDS
    ])),
    rooms
  };
}

function applyRemoteWebinarsToLocal(doc) {
  const remoteWebs = Array.isArray(doc?.webinars)
    ? doc.webinars.filter((w) => w && w.id && !isDemoWebinarId(w.id) && w.kind !== "class")
    : [];
  const remoteDeleted = Array.from(new Set([
    ...(Array.isArray(doc?.deleted) ? doc.deleted.map(String) : []),
    ...DEMO_WEBINAR_IDS
  ]));
  const local = readList(LIVE_KEY);
  const classes = local.filter((w) => w && w.kind === "class");
  // After hydrate, remote webinars are the shared source of truth (no demo seeds).
  writeList(LIVE_KEY, [...remoteWebs, ...classes]);
  writeList(DELETED_LIVES_KEY, remoteDeleted);
  // Mirror Community rooms into local so Control edits round-trip.
  if (doc?.rooms && typeof doc.rooms === "object") {
    try {
      const localRooms = webinarRoomsMap();
      let touched = false;
      Object.keys(doc.rooms).forEach((id) => {
        const rem = doc.rooms[id];
        if (!rem || typeof rem !== "object") return;
        if (!localRooms[id]) {
          localRooms[id] = rem;
          touched = true;
        }
      });
      if (touched) localStorage.setItem(WEBINAR_ROOMS_KEY, JSON.stringify(localRooms));
    } catch { /* ignore */ }
  }
}

async function pushWebinarsRemote(opts) {
  const silent = !opts || opts.silent !== false;
  if (__webinarsPushTimer) {
    clearTimeout(__webinarsPushTimer);
    __webinarsPushTimer = null;
  }
  const headers = typeof catalogStaffHeaders === "function"
    ? catalogStaffHeaders()
    : { "Content-Type": "application/json" };
  if (!headers["X-Staff-Email"]) {
    if (!silent) console.warn("[webinars] skip push — no staff session");
    return { ok: false, skipped: "no_staff" };
  }
  try {
    const payload = buildWebinarsPushPayload();
    const res = await fetch(WEBINARS_API, {
      method: "PUT",
      headers,
      credentials: "same-origin",
      body: JSON.stringify(payload)
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) {
      if (!silent) console.warn("[webinars] push failed", data?.error || res.status);
      return { ok: false, error: data?.error || String(res.status) };
    }
    setRemoteWebinars(data);
    return { ok: true, data };
  } catch (err) {
    if (!silent) console.warn("[webinars] push error", err);
    return { ok: false, error: String(err?.message || err) };
  }
}

function scheduleWebinarsPush() {
  if (__webinarsPushTimer) clearTimeout(__webinarsPushTimer);
  __webinarsPushTimer = setTimeout(() => {
    __webinarsPushTimer = null;
    pushWebinarsRemote({ silent: true });
  }, 400);
}

/** Flush every pending Control → public KV debounce (courses/staff/webinars/commerce/instructors). */
async function flushControlSync(opts) {
  const silent = !opts || opts.silent !== false;
  const out = {};
  if (typeof pushCatalogRemote === "function") {
    try { out.catalog = await pushCatalogRemote({ silent }); } catch (e) { out.catalog = { ok: false, error: String(e?.message || e) }; }
  }
  if (typeof pushInstructorsRemote === "function") {
    try { out.instructors = await pushInstructorsRemote({ silent }); } catch (e) { out.instructors = { ok: false, error: String(e?.message || e) }; }
  }
  if (typeof pushStaffRemote === "function") {
    try { out.staff = await pushStaffRemote({ silent }); } catch (e) { out.staff = { ok: false, error: String(e?.message || e) }; }
  }
  if (typeof pushWebinarsRemote === "function") {
    try { out.webinars = await pushWebinarsRemote({ silent }); } catch (e) { out.webinars = { ok: false, error: String(e?.message || e) }; }
  }
  if (typeof pushCommerceRemote === "function") {
    try { out.commerce = await pushCommerceRemote({ silent }); } catch (e) { out.commerce = { ok: false, error: String(e?.message || e) }; }
  }
  return out;
}

function bindControlSyncFlush() {
  if (typeof window === "undefined" || window.__bizgarhSyncFlushBound) return;
  window.__bizgarhSyncFlushBound = true;
  const kick = () => {
    try {
      if (typeof isAdminPage === "function" && !isAdminPage()) return;
      const headers = typeof catalogStaffHeaders === "function" ? catalogStaffHeaders() : {};
      if (!headers["X-Staff-Email"]) return;
      // Fire-and-forget so tab close does not block; debounce timers are cleared inside push*.
      flushControlSync({ silent: true });
    } catch { /* ignore */ }
  };
  window.addEventListener("pagehide", kick);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") kick();
  });
}

window.flushControlSync = flushControlSync;

async function hydrateWebinarsFromRemote() {
  pruneDemoWebinarsLocal();
  try {
    const res = await fetch(WEBINARS_API, {
      method: "GET",
      credentials: "same-origin",
      cache: "no-store",
      signal: typeof AbortSignal !== "undefined" && AbortSignal.timeout ? AbortSignal.timeout(8000) : undefined
    });
    if (!res.ok) {
      __webinarsHydrated = true;
      return getRemoteWebinars();
    }
    const data = await res.json().catch(() => null);
    if (!data || !data.ok) {
      __webinarsHydrated = true;
      return getRemoteWebinars();
    }
    const sourceEmpty = data.source === "empty";
    const headers = typeof catalogStaffHeaders === "function" ? catalogStaffHeaders() : {};
    if (sourceEmpty) {
      // First staff session after reset: push clean local (no demos) so KV is shared.
      if (headers["X-Staff-Email"]) {
        await pushWebinarsRemote({ silent: true });
      } else {
        // Public with empty KV: clear demos only — do not invent webinars.
        applyRemoteWebinarsToLocal({ webinars: [], deleted: DEMO_WEBINAR_IDS.slice() });
      }
      __webinarsHydrated = true;
      return getRemoteWebinars();
    }
    // KV document exists (even if webinars: []) — shared source of truth.
    setRemoteWebinars(data);
    applyRemoteWebinarsToLocal(data);
    __webinarsHydrated = true;
    return getRemoteWebinars();
  } catch {
    __webinarsHydrated = true;
    return getRemoteWebinars();
  }
}

/** Shared Control commerce ledger (orders / payments / enrolls) via KV. */
const COMMERCE_API = "/api/catalog/commerce";
const COMMERCE_CACHE_KEY = "tradeshalaCommerceRemoteCache";
const LEARNER_COUNTS_KEY = "tradeshalaLearnerCounts";
let __commerceRemote = null;
let __commercePushTimer = null;
let __commerceHydrated = false;
let __learnerCounts = null;
let __learnerCountsHydrated = false;

function formatLearnerCount(n) {
  const num = Math.max(0, Math.floor(Number(n) || 0));
  return num.toLocaleString("en-IN");
}

function getLearnerCountsDoc() {
  if (__learnerCounts) return __learnerCounts;
  try {
    const cached = JSON.parse(localStorage.getItem(LEARNER_COUNTS_KEY) || "null");
    if (cached && typeof cached === "object" && cached.counts && typeof cached.counts === "object") {
      __learnerCounts = {
        counts: cached.counts,
        totalLearners: Number(cached.totalLearners) || 0,
        updatedAt: cached.updatedAt || null
      };
      return __learnerCounts;
    }
  } catch { /* ignore */ }
  __learnerCounts = { counts: {}, totalLearners: 0, updatedAt: null };
  return __learnerCounts;
}

function setLearnerCountsDoc(doc) {
  __learnerCounts = {
    counts: doc?.counts && typeof doc.counts === "object" ? doc.counts : {},
    totalLearners: Number(doc?.totalLearners) || 0,
    updatedAt: doc?.updatedAt || null
  };
  __learnerCountsHydrated = true;
  try { localStorage.setItem(LEARNER_COUNTS_KEY, JSON.stringify(__learnerCounts)); } catch { /* ignore */ }
  return __learnerCounts;
}

/** Unique PAID/enroll count for a course — live KV when hydrated, else seed. */
function courseLearnerCount(c) {
  const id = String(c?.id || c || "");
  if (!id) return 0;
  const map = getLearnerCountsDoc().counts || {};
  const offline = courseOfflineLearners(c);
  if (Object.prototype.hasOwnProperty.call(map, id)) return Math.max(0, Number(map[id]) || 0) + offline;
  if (__learnerCountsHydrated || offline > 0) return offline;
  const seed = Number(String(c?.learners || "0").replace(/,/g, "")) || 0;
  return seed;
}

/** Learners who bought the course offline before it came online (Control, course page, More). */
function courseOfflineLearners(c) {
  if (!c || typeof c !== "object") return 0;
  const n = Math.floor(Number(String(c.offlineLearners ?? "0").replace(/,/g, "")) || 0);
  return Math.max(0, Math.min(n, 10000000));
}

function courseLearnersDisplay(c) {
  const id = String(c?.id || "");
  const map = getLearnerCountsDoc().counts || {};
  const hasLive = Object.prototype.hasOwnProperty.call(map, id) || __learnerCountsHydrated || courseOfflineLearners(c) > 0;
  const n = courseLearnerCount(c);
  if (hasLive) return n > 0 ? formatLearnerCount(n) : "New";
  return c?.learners || "New";
}

/** Count the "Learners Enrolled" figure up from 0, once per course per page load. */
const __countedUp = new Set();
function animateLearnerCounts(root) {
  // Count up only once the page loader is gone, so learners see it happen.
  if (window.BizgarhLoader?.revealed && !window.BizgarhLoader.revealed()) {
    window.addEventListener("bizgarh:revealed", () => animateLearnerCounts(root), { once: true });
    return;
  }
  const els = root ? root.querySelectorAll("[data-count-up]") : [];
  const still = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  els.forEach((el) => {
    const target = Math.floor(Number(el.getAttribute("data-count-up")) || 0);
    const key = el.getAttribute("data-count-key") || "";
    if (target < 2 || still || __countedUp.has(key)) return;
    __countedUp.add(key);
    const start = performance.now();
    const dur = Math.min(1600, 600 + target / 2);
    const step = (now) => {
      const t = Math.min(1, (now - start) / dur);
      el.textContent = formatLearnerCount(Math.round(target * (1 - Math.pow(1 - t, 3))));
      if (t < 1) requestAnimationFrame(step);
    };
    el.textContent = "0";
    requestAnimationFrame(step);
    // Background tabs pause animation frames: always land on the real figure.
    setTimeout(() => { el.textContent = formatLearnerCount(target); }, dur + 250);
  });
}

/** Optimistic +1 after a successful purchase on this device (until next hydrate). */
function bumpLearnerCountLocal(courseId, email) {
  const id = String(courseId || "");
  if (!id) return;
  if (typeof isTestAccessEmail === "function" && isTestAccessEmail(email)) return;
  const doc = getLearnerCountsDoc();
  const next = { ...doc, counts: { ...(doc.counts || {}) } };
  next.counts[id] = Math.max(0, Number(next.counts[id]) || 0) + 1;
  next.totalLearners = Math.max(Number(next.totalLearners) || 0, next.totalLearners + 1);
  setLearnerCountsDoc(next);
}

async function hydrateLearnerCountsFromRemote() {
  try {
    const res = await fetch(COMMERCE_API, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      cache: "no-store",
      body: JSON.stringify({ action: "learner_counts" }),
      signal: typeof AbortSignal !== "undefined" && AbortSignal.timeout ? AbortSignal.timeout(12000) : undefined
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data || !data.ok) {
      __learnerCountsHydrated = true;
      return getLearnerCountsDoc();
    }
    setLearnerCountsDoc({
      counts: data.counts || {},
      totalLearners: data.totalLearners || 0,
      updatedAt: data.updatedAt || null
    });
    try { window.dispatchEvent(new CustomEvent("bizgarh:learner-counts", { detail: getLearnerCountsDoc() })); } catch { /* ignore */ }
    return getLearnerCountsDoc();
  } catch {
    __learnerCountsHydrated = true;
    return getLearnerCountsDoc();
  }
}

window.hydrateLearnerCountsFromRemote = hydrateLearnerCountsFromRemote;
window.courseLearnersDisplay = courseLearnersDisplay;
window.courseLearnerCount = courseLearnerCount;

function emptyRemoteCommerce() {
  return {
    version: 1,
    updatedAt: null,
    updatedBy: "",
    orders: [],
    payments: [],
    enrolls: [],
    refunds: [],
    commissions: [],
    payouts: [],
    users: [],
    digestSummary: null
  };
}

function getRemoteCommerce() {
  if (__commerceRemote) return __commerceRemote;
  try {
    const cached = JSON.parse(localStorage.getItem(COMMERCE_CACHE_KEY) || "null");
    if (cached && typeof cached === "object") {
      __commerceRemote = {
        version: cached.version || 1,
        updatedAt: cached.updatedAt || null,
        updatedBy: cached.updatedBy || "",
        orders: Array.isArray(cached.orders) ? cached.orders : [],
        payments: Array.isArray(cached.payments) ? cached.payments : [],
        enrolls: Array.isArray(cached.enrolls) ? cached.enrolls : [],
        refunds: Array.isArray(cached.refunds) ? cached.refunds : [],
        commissions: Array.isArray(cached.commissions) ? cached.commissions : [],
        payouts: Array.isArray(cached.payouts) ? cached.payouts : [],
        users: Array.isArray(cached.users) ? cached.users : [],
        digestSummary: cached.digestSummary || null
      };
      return __commerceRemote;
    }
  } catch { /* ignore */ }
  return emptyRemoteCommerce();
}

function setRemoteCommerce(doc) {
  const next = {
    version: doc?.version || 1,
    updatedAt: doc?.updatedAt || null,
    updatedBy: doc?.updatedBy || "",
    orders: Array.isArray(doc?.orders) ? doc.orders : [],
    payments: Array.isArray(doc?.payments) ? doc.payments : [],
    enrolls: Array.isArray(doc?.enrolls) ? doc.enrolls : [],
    refunds: Array.isArray(doc?.refunds) ? doc.refunds : [],
    commissions: Array.isArray(doc?.commissions) ? doc.commissions : [],
    payouts: Array.isArray(doc?.payouts) ? doc.payouts : [],
    users: Array.isArray(doc?.users) ? doc.users : [],
    digestSummary: doc?.digestSummary || null
  };
  __commerceRemote = next;
  try { localStorage.setItem(COMMERCE_CACHE_KEY, JSON.stringify(next)); } catch { /* ignore */ }
  return next;
}

function mergeCommerceListsById(localList, remoteList, idKey) {
  const map = new Map();
  (Array.isArray(localList) ? localList : []).forEach((row) => {
    if (row && row[idKey]) map.set(String(row[idKey]), row);
  });
  (Array.isArray(remoteList) ? remoteList : []).forEach((row) => {
    if (!row || !row[idKey]) return;
    const id = String(row[idKey]);
    const prev = map.get(id);
    map.set(id, prev ? { ...prev, ...row } : row);
  });
  return Array.from(map.values());
}

function mergeCommerceEnrolls(localList, remoteList) {
  const map = new Map();
  const keyOf = (r) => String(r.email || "").toLowerCase() + "|" + String(r.courseId || "");
  (Array.isArray(localList) ? localList : []).forEach((row) => {
    if (row) map.set(keyOf(row), row);
  });
  (Array.isArray(remoteList) ? remoteList : []).forEach((row) => {
    if (!row) return;
    const k = keyOf(row);
    const prev = map.get(k);
    map.set(k, prev ? { ...prev, ...row } : row);
  });
  return Array.from(map.values());
}

function mergeCommerceUsers(localList, remoteList) {
  const map = new Map();
  (Array.isArray(localList) ? localList : []).forEach((row) => {
    if (row?.email) map.set(String(row.email).toLowerCase(), row);
  });
  (Array.isArray(remoteList) ? remoteList : []).forEach((row) => {
    if (!row?.email) return;
    const k = String(row.email).toLowerCase();
    const prev = map.get(k);
    if (!prev) {
      const phone = String(row.phone || row.profile?.phone || "").trim();
      map.set(k, phone
        ? { ...row, phone, profile: { ...(row.profile || {}), phone } }
        : row);
      return;
    }
    const phone = String(row.phone || row.profile?.phone || "").trim()
      || String(prev.phone || prev.profile?.phone || "").trim();
    map.set(k, {
      ...prev,
      ...row,
      phone: phone || undefined,
      profile: {
        ...(prev.profile || {}),
        ...(row.profile || {}),
        ...(phone ? { phone } : {})
      }
    });
  });
  return Array.from(map.values());
}

function dedupeLocalOrdersFallback(list) {
  if (typeof AdminCore !== "undefined" && typeof AdminCore.dedupeOrders === "function") {
    return AdminCore.dedupeOrders(list);
  }
  const byId = new Map();
  (Array.isArray(list) ? list : []).forEach((o) => {
    if (!o?.id) return;
    const prev = byId.get(String(o.id));
    byId.set(String(o.id), prev ? { ...prev, ...o } : o);
  });
  const byPair = new Map();
  const rest = [];
  byId.forEach((o) => {
    const st = String(o.status || "").toUpperCase();
    const active = st === "PAID" || st === "SUCCESS" || st === "CAPTURED";
    if (!active || !o.email || !o.courseId) {
      rest.push(o);
      return;
    }
    const k = String(o.email).trim().toLowerCase() + "|" + String(o.courseId).trim();
    const prev = byPair.get(k);
    if (!prev) { byPair.set(k, o); return; }
    const preferNew = (String(o.tx || "").startsWith("pay_") && !String(prev.tx || "").startsWith("pay_"))
      || (String(o.id || "").startsWith("ord-kv-") && !String(prev.id || "").startsWith("ord-kv-"));
    byPair.set(k, preferNew ? { ...prev, ...o } : { ...o, ...prev });
  });
  return [...Array.from(byPair.values()), ...rest];
}

function dedupeLocalCommissionsFallback(list, orders) {
  if (typeof AdminCore !== "undefined" && typeof AdminCore.dedupeCommissions === "function") {
    return AdminCore.dedupeCommissions(list, orders);
  }
  const byOrder = new Map();
  const byPair = new Map();
  const out = [];
  (Array.isArray(list) ? list : []).forEach((c) => {
    if (!c) return;
    const oid = String(c.orderId || "").trim();
    const st = String(c.status || "").toUpperCase();
    const creator = String(c.creatorEmail || "").trim().toLowerCase();
    const student = String(
      c.studentEmail || c.email || (String(c.student || "").includes("@") ? c.student : "")
    ).trim().toLowerCase();
    const cid = String(c.courseId || "").trim();
    const pk = (creator && student && cid && st !== "REVERSED") ? (creator + "|" + student + "|" + cid) : "";
    if ((oid && byOrder.has(oid)) || (pk && byPair.has(pk))) return;
    if (oid) byOrder.set(oid, c);
    if (pk) byPair.set(pk, c);
    out.push(c);
  });
  return out;
}

function applyCommerceDocToLocal(data) {
  if (!data || typeof data !== "object") return { changed: false };
  let changed = false;
  const orderKey = "tradeshalaOrders";
  const payKey = "tradeshalaPayments";
  const refundKey = "tradeshalaRefunds";
  const commissionKey = "tradeshalaCommissions";
  const payoutKey = typeof PAYOUT_KEY !== "undefined" ? PAYOUT_KEY : "tradeshalaPayouts";
  const enrollKey = typeof ALL_ENROLL_KEY !== "undefined" ? ALL_ENROLL_KEY : "tradeshalaAllEnrolls";
  const usersKey = typeof USERS_KEY !== "undefined" ? USERS_KEY : "tradeshalaUsers";

  const isTestRow = (row) => typeof isTestAccessEmail === "function"
    && isTestAccessEmail(row?.email || row?.studentEmail || row?.student);

  const prevOrders = readList(orderKey);
  const mergedOrders = mergeCommerceListsById(prevOrders, data.orders, "id").filter((o) => !isTestRow(o));
  const nextOrders = dedupeLocalOrdersFallback(mergedOrders);
  if (nextOrders.length !== prevOrders.length) changed = true;
  writeList(orderKey, nextOrders);

  const prevPays = readList(payKey);
  const mergedPays = mergeCommerceListsById(prevPays, data.payments, "id").filter((p) => !isTestRow(p));
  const nextPays = (typeof AdminCore !== "undefined" && typeof AdminCore.dedupePayments === "function")
    ? AdminCore.dedupePayments(mergedPays, nextOrders)
    : mergedPays;
  if (nextPays.length !== prevPays.length) changed = true;
  writeList(payKey, nextPays);

  writeList(refundKey, mergeCommerceListsById(readList(refundKey), data.refunds, "id").filter((r) => !isTestRow(r)));
  const prevComms = readList(commissionKey);
  const mergedComms = mergeCommerceListsById(prevComms, data.commissions, "id").filter((c) => !isTestRow(c));
  const nextComms = dedupeLocalCommissionsFallback(mergedComms, nextOrders);
  if (nextComms.length !== prevComms.length) changed = true;
  writeList(commissionKey, nextComms);

  if (Array.isArray(data.payouts)) {
    const prevPayouts = readList(payoutKey);
    const nextPayouts = mergeCommerceListsById(prevPayouts, data.payouts, "id");
    if (nextPayouts.length !== prevPayouts.length) changed = true;
    writeList(payoutKey, nextPayouts);
  }

  // Hydrate filter: seeded demos + unlock-all only. Team hide-count emails stay in local
  // ledgers so those learners can still use the site; counts/lists filter them at read time.
  const isDemoLearner = (row) => {
    const mail = row?.email || row?.studentEmail || row?.student;
    if (typeof isTestAccessEmail === "function" && isTestAccessEmail(mail)) return true;
    if (typeof AdminCore !== "undefined" && typeof AdminCore.isPurgeableDemoEmail === "function") {
      return AdminCore.isPurgeableDemoEmail(mail);
    }
    return false;
  };

  const prevEnrolls = readList(enrollKey);
  const nextEnrolls = mergeCommerceEnrolls(prevEnrolls, data.enrolls).filter((e) => !isDemoLearner(e));
  if (nextEnrolls.length !== prevEnrolls.length) changed = true;
  writeList(enrollKey, nextEnrolls);

  const prevUsers = readList(usersKey);
  const nextUsers = mergeCommerceUsers(prevUsers, data.users).filter((u) => !isDemoLearner(u));
  if (nextUsers.length !== prevUsers.length) changed = true;
  writeList(usersKey, nextUsers);

  // Re-apply grant-all enrolls + rebuild local unlocks after KV hydrate merge.
  try {
    if (typeof ensureCourseAccessGrants === "function") ensureCourseAccessGrants();
    else if (typeof rebuildEnrolledForCurrentUser === "function") rebuildEnrolledForCurrentUser();
  } catch { /* ignore */ }

  return { changed, digestSummary: data.digestSummary || null };
}

function buildCommercePushPayload() {
  // Push omits seeded demos + unlock-all only. Team hide-count rows stay pushable so KV is not wiped.
  const demo = (row) => {
    const mail = row?.email || row?.studentEmail || row?.student;
    if (typeof isTestAccessEmail === "function" && isTestAccessEmail(mail)) return true;
    if (typeof AdminCore !== "undefined" && typeof AdminCore.isPurgeableDemoEmail === "function") {
      return AdminCore.isPurgeableDemoEmail(mail);
    }
    if (!row || typeof row !== "object") return false;
    if (row.demo === true || row.sample === true) return true;
    const id = String(row.id || row.orderId || "");
    const tx = String(row.tx || row.transactionId || "");
    if (/^ord-demo/i.test(id) || /^pay-ord-demo/i.test(id) || /^out-/i.test(id)) return true;
    if (/^TXNDEMO/i.test(tx) || /^rf-demo/i.test(id) || /^crm-st-/i.test(id) || /^ld-demo/i.test(id)) return true;
    return false;
  };
  const isExcludedEmail = (mail) => {
    if (typeof isTestAccessEmail === "function" && isTestAccessEmail(mail)) return true;
    if (typeof AdminCore !== "undefined" && typeof AdminCore.isPurgeableDemoEmail === "function") {
      return AdminCore.isPurgeableDemoEmail(mail);
    }
    return false;
  };
  const orders = dedupeLocalOrdersFallback(readList("tradeshalaOrders").filter((o) => !demo(o)));
  const rawPays = readList("tradeshalaPayments").filter((p) => !demo(p));
  const payments = (typeof AdminCore !== "undefined" && typeof AdminCore.dedupePayments === "function")
    ? AdminCore.dedupePayments(rawPays, orders)
    : rawPays;
  const refunds = readList("tradeshalaRefunds").filter((r) => !demo(r));
  const commissions = dedupeLocalCommissionsFallback(readList("tradeshalaCommissions").filter((c) => !demo(c)), orders);
  const payoutKey = typeof PAYOUT_KEY !== "undefined" ? PAYOUT_KEY : "tradeshalaPayouts";
  const payoutsList = readList(payoutKey).filter((p) => !demo(p));
  const enrolls = readList(typeof ALL_ENROLL_KEY !== "undefined" ? ALL_ENROLL_KEY : "tradeshalaAllEnrolls")
    .filter((e) => !isExcludedEmail(e.email));
  const users = readList(typeof USERS_KEY !== "undefined" ? USERS_KEY : "tradeshalaUsers")
    .filter((u) => !isExcludedEmail(u.email))
    .map((u) => {
      const phone = String(u.profile?.phone || u.phone || "").trim();
      const row = { name: u.name, email: u.email, created: u.created, referredBy: u.referredBy || "" };
      if (phone) row.phone = phone;
      return row;
    });
  return { orders, payments, refunds, commissions, payouts: payoutsList, enrolls, users };
}

async function pushCommerceRemote(opts) {
  const silent = !opts || opts.silent !== false;
  if (__commercePushTimer) {
    clearTimeout(__commercePushTimer);
    __commercePushTimer = null;
  }
  const headers = typeof catalogStaffHeaders === "function"
    ? catalogStaffHeaders()
    : { "Content-Type": "application/json" };
  if (!headers["X-Staff-Email"]) {
    if (!silent) console.warn("[commerce] skip push — no staff session");
    return { ok: false, skipped: "no_staff" };
  }
  try {
    const payload = buildCommercePushPayload();
    const res = await fetch(COMMERCE_API, {
      method: "PUT",
      headers,
      credentials: "same-origin",
      body: JSON.stringify(payload)
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) {
      if (!silent) console.warn("[commerce] push failed", data?.error || res.status);
      return { ok: false, error: data?.error || String(res.status) };
    }
    setRemoteCommerce(data);
    return { ok: true, data };
  } catch (err) {
    if (!silent) console.warn("[commerce] push error", err);
    return { ok: false, error: String(err?.message || err) };
  }
}

function scheduleCommercePush() {
  if (__commercePushTimer) clearTimeout(__commercePushTimer);
  __commercePushTimer = setTimeout(() => {
    __commercePushTimer = null;
    pushCommerceRemote({ silent: true });
  }, 500);
}

/**
 * Public purchase beacon — appends one PAID sale to shared KV without a staff session.
 * Same trust model as /api/welcome creatorEmail (trusted browser origin).
 * Used so ANY sub-admin/creator course sale reaches Control across devices.
 */
async function pushCommerceSaleBeacon(sale) {
  if (!sale || !sale.email || !sale.courseId) return { ok: false, skipped: "incomplete" };
  if (typeof isTestAccessEmail === "function" && isTestAccessEmail(sale.email)) {
    return { ok: true, skipped: "test_access" };
  }
  try {
    const res = await fetch(COMMERCE_API, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify({
        sale: {
          id: sale.id,
          email: sale.email,
          studentEmail: sale.email,
          name: sale.name || "",
          studentName: sale.name || "",
          phone: sale.phone || "",
          courseId: sale.courseId,
          amount: sale.amount,
          net: sale.net != null ? sale.net : sale.amount,
          discount: sale.discount || 0,
          status: "PAID",
          creatorEmail: sale.creatorEmail || "",
          referralCode: sale.referralCode || "",
          creatorId: sale.creatorId || "",
          source: sale.source || "course_owner",
          tx: sale.tx || "",
          at: sale.at || new Date().toISOString()
        }
      })
    });
    const data = await res.json().catch(() => ({}));
    const ok = !!(res.ok && data.ok);
    if (ok) {
      try { bumpLearnerCountLocal(sale.courseId, sale.email); } catch { /* ignore */ }
      // Refresh authoritative unique counts from KV (dedupes same buyer).
      try { hydrateLearnerCountsFromRemote(); } catch { /* ignore */ }
    }
    return { ok, data };
  } catch (err) {
    return { ok: false, error: String(err?.message || err) };
  }
}

window.pushCommerceSaleBeacon = pushCommerceSaleBeacon;

async function hydrateCommerceFromRemote() {
  try {
    const headers = typeof catalogStaffHeaders === "function" ? catalogStaffHeaders() : {};
    if (!headers["X-Staff-Email"]) {
      __commerceHydrated = true;
      return getRemoteCommerce();
    }
    const res = await fetch(COMMERCE_API, {
      method: "GET",
      headers,
      credentials: "same-origin",
      cache: "no-store",
      signal: typeof AbortSignal !== "undefined" && AbortSignal.timeout ? AbortSignal.timeout(12000) : undefined
    });
    if (!res.ok) {
      __commerceHydrated = true;
      return getRemoteCommerce();
    }
    const data = await res.json().catch(() => null);
    if (!data || !data.ok) {
      __commerceHydrated = true;
      return getRemoteCommerce();
    }
    setRemoteCommerce(data);
    if (typeof isAdminPage === "function" && isAdminPage()) {
      applyCommerceDocToLocal(data);
      // If this Control browser has local PAID rows not yet in KV, push them up.
      const localPayload = buildCommercePushPayload();
      const remoteIds = new Set((data.orders || []).map((o) => o.id));
      const hasLocalOnly = (localPayload.orders || []).some((o) => o?.id && !remoteIds.has(o.id));
      if (hasLocalOnly) {
        await pushCommerceRemote({ silent: true });
      }
    }
    __commerceHydrated = true;
    return getRemoteCommerce();
  } catch {
    __commerceHydrated = true;
    return getRemoteCommerce();
  }
}

/**
 * The server no longer recognises this browser's login (no signed session cookie — e.g. it
 * logged in before secure sessions existed, or the 30-day session expired). Sign out locally
 * and ask for one fresh login. reload:true when the page is already drawn.
 */
function forceRelogin(opts = {}) {
  if (typeof isAdminPage === "function" && isAdminPage()) return;
  if (/oauth_ticket=/.test(String(location.search || ""))) return;
  globalThis.__bgMemUser = null;
  globalThis.__bgMemUserFallback = false;
  globalThis.__bgMemEnrolled = null;
  globalThis.__bgMemEnrolledFallback = false;
  try { safeStorageRemove(USER_KEY); safeStorageRemove(ENROLL_KEY); } catch { /* ignore */ }
  try { safeSessionRemove(USER_KEY); safeSessionRemove(ENROLL_KEY); } catch { /* ignore */ }
  try { sessionStorage.setItem("bgRelogin", "1"); } catch { /* ignore */ }
  if (opts.reload) location.reload();
}
window.forceRelogin = forceRelogin;

/** After boot: open the login box once if forceRelogin() signed this browser out. */
function promptReloginIfNeeded() {
  let flagged = false;
  try { flagged = sessionStorage.getItem("bgRelogin") === "1"; sessionStorage.removeItem("bgRelogin"); } catch { /* ignore */ }
  if (!flagged || (typeof getUser === "function" && getUser())) return;
  try { toast("Please log in again to continue"); } catch { /* ignore */ }
  try { if (document.getElementById("loginModal")) openModal("loginModal"); } catch { /* ignore */ }
}

/**
 * Public learner: pull this account's enrolls / PAID course ids from shared KV
 * so My Courses works on a second phone (not device-local storage only).
 */
async function hydrateMyEnrollsFromRemote() {
  const u = typeof getUser === "function" ? getUser() : null;
  if (!u?.email) return { ok: false, skipped: "no_user" };
  const mail = normEmail(u.email);
  try {
    const res = await fetch(COMMERCE_API, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      cache: "no-store",
      body: JSON.stringify({ action: "my_enrolls", email: mail }),
      signal: typeof AbortSignal !== "undefined" && AbortSignal.timeout ? AbortSignal.timeout(12000) : undefined
    });
    const data = await res.json().catch(() => null);
    if (res.status === 401 && data?.code === "signed_out") {
      forceRelogin();
      return { ok: false, error: "signed_out" };
    }
    if (!res.ok || !data || !data.ok) {
      return { ok: false, error: data?.error || String(res.status) };
    }
    const enrollKey = typeof ALL_ENROLL_KEY !== "undefined" ? ALL_ENROLL_KEY : "tradeshalaAllEnrolls";
    const remoteEnrolls = Array.isArray(data.enrolls) ? data.enrolls : [];
    const courseIds = Array.isArray(data.courseIds) ? data.courseIds.map(String) : [];
    // Test-access accounts unlock every catalog course locally without polluting ALL_ENROLL_KEY.
    if (typeof isTestAccessEmail === "function" && isTestAccessEmail(mail)) {
      const ids = Array.from(new Set(courseIds.concat(
        typeof allCatalogCourseIdsForGrant === "function" ? allCatalogCourseIdsForGrant() : []
      ).filter(Boolean)));
      if (ids.length) setEnrolled(ids);
      try { if (typeof renderDashboard === "function") renderDashboard(); } catch { /* ignore */ }
      try { if (typeof renderMyLearning === "function") renderMyLearning(); } catch { /* ignore */ }
      try {
        if (window.__bizgarhPublicBooted && typeof renderCoursePage === "function" && document.getElementById("courseDetail") && !document.getElementById("drmStage")) {
          renderCoursePage();
        }
      } catch { /* ignore */ }
      return { ok: true, count: ids.length, testAccess: true };
    }
    // Ensure every PAID course id has an enroll row for ownedCourses / rebuild.
    const byCourse = new Map();
    remoteEnrolls.forEach((row) => {
      if (!row?.courseId) return;
      byCourse.set(String(row.courseId), {
        name: row.name || u.name || "",
        email: mail,
        courseId: String(row.courseId),
        at: row.at || new Date().toISOString(),
        source: row.source || "remote"
      });
    });
    courseIds.forEach((courseId) => {
      if (!courseId || byCourse.has(courseId)) return;
      byCourse.set(courseId, {
        name: u.name || "",
        email: mail,
        courseId,
        at: new Date().toISOString(),
        source: "remote_order"
      });
    });
    const mergedRemote = Array.from(byCourse.values());
    if (!mergedRemote.length) {
      // Still rebuild (grant-all / local) and refresh UI.
      try {
        if (typeof ensureCourseAccessGrants === "function") ensureCourseAccessGrants();
        else if (typeof rebuildEnrolledForCurrentUser === "function") rebuildEnrolledForCurrentUser();
      } catch { /* ignore */ }
      return { ok: true, count: 0, empty: true };
    }
    const prev = readList(enrollKey);
    const next = mergeCommerceEnrolls(prev, mergedRemote);
    writeList(enrollKey, next);
    try {
      if (typeof ensureCourseAccessGrants === "function") ensureCourseAccessGrants();
      else if (typeof rebuildEnrolledForCurrentUser === "function") rebuildEnrolledForCurrentUser();
    } catch { /* ignore */ }
    try { if (typeof renderDashboard === "function") renderDashboard(); } catch { /* ignore */ }
    try { if (typeof renderMyLearning === "function") renderMyLearning(); } catch { /* ignore */ }
    return { ok: true, count: mergedRemote.length };
  } catch (err) {
    return { ok: false, error: String(err?.message || err) };
  }
}

/* desk269: watch progress is also saved on the server (/api/progress), so Control,
   Creator CRM and the learner's other devices see it — it used to live only here. */
const PROGRESS_API = "/api/progress";
const __progressQueue = new Map(); // courseId -> Map(idx -> lessonId)
let __progressTimer = 0;
function lessonIdAt(courseId, idx) {
  try {
    const l = (typeof lessonsFor === "function" ? lessonsFor(courseId) : [])[Number(idx)];
    return l && l.id ? String(l.id) : "";
  } catch { return ""; }
}
function flushProgressQueue() {
  __progressTimer = 0;
  for (const [courseId, items] of Array.from(__progressQueue.entries())) {
    __progressQueue.delete(courseId);
    const lessons = Array.from(items.entries()).map(([idx, lessonId]) => ({ idx: Number(idx), lessonId }));
    if (!lessons.length) continue;
    try {
      fetch(PROGRESS_API, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        keepalive: true,
        body: JSON.stringify({ courseId, lessons })
      }).catch(() => {});
    } catch { /* ignore */ }
  }
}
window.bizgarhProgressSync = function (email, courseId, idx) {
  const u = typeof getUser === "function" ? getUser() : null;
  if (!u?.email || !courseId || normEmail(u.email) !== normEmail(email)) return;
  if (typeof isAdminPage === "function" && isAdminPage()) return;
  const key = String(courseId);
  const m = __progressQueue.get(key) || new Map();
  m.set(String(idx), lessonIdAt(key, idx));
  __progressQueue.set(key, m);
  if (!__progressTimer) __progressTimer = setTimeout(flushProgressQueue, 600);
};
try {
  window.addEventListener("pagehide", () => {
    if (__progressTimer) { clearTimeout(__progressTimer); flushProgressQueue(); }
  });
} catch { /* ignore */ }

/** Merge one course's server progress into the local store. Lesson ids win; indexes are a fallback. */
function mergeServerProgress(email, courseId, c) {
  if (typeof learnerProgress !== "function" || typeof patchProgress !== "function" || !c) return false;
  const list = typeof lessonsFor === "function" ? lessonsFor(courseId) : [];
  const done = c.done && typeof c.done === "object" ? c.done : {};
  const doneIdx = c.doneIdx && typeof c.doneIdx === "object" ? c.doneIdx : {};
  const byId = Object.keys(done).length > 0;
  const cur = learnerProgress(email, courseId);
  const lessons = { ...(cur.lessons || {}) };
  let changed = false;
  list.forEach((l, i) => {
    const hit = byId ? Boolean(l && l.id && done[l.id]) : Boolean(doneIdx[String(i)]);
    if (hit && !lessons[i]) { lessons[i] = true; changed = true; }
  });
  if (changed) patchProgress(email, courseId, { lessons });
  return changed;
}
window.bizgarhMergeServerProgress = mergeServerProgress;

async function hydrateMyProgressFromRemote() {
  const u = typeof getUser === "function" ? getUser() : null;
  if (!u?.email) return { ok: false, skipped: "no_user" };
  if (typeof isAdminPage === "function" && isAdminPage()) return { ok: false, skipped: "admin" };
  try {
    const res = await fetch(PROGRESS_API, {
      credentials: "same-origin",
      cache: "no-store",
      signal: typeof AbortSignal !== "undefined" && AbortSignal.timeout ? AbortSignal.timeout(8000) : undefined
    });
    if (!res.ok) return { ok: false, status: res.status };
    const data = await res.json().catch(() => null);
    if (!data?.ok || !data.courses) return { ok: false };
    const mail = normEmail(u.email);
    let changed = 0;
    Object.entries(data.courses).forEach(([cid, c]) => { if (mergeServerProgress(mail, cid, c)) changed += 1; });
    // Upload lessons this device finished before progress was saved on the server.
    let uploaded = 0;
    try {
      const mine = (typeof progressStore === "function" ? progressStore() : {})[mail] || {};
      Object.entries(mine).forEach(([cid, p]) => {
        const server = data.courses[cid] || {};
        const list = typeof lessonsFor === "function" ? lessonsFor(cid) : [];
        Object.keys((p && p.lessons) || {}).forEach((i) => {
          if (!p.lessons[i]) return;
          const lid = list[Number(i)] && list[Number(i)].id;
          const known = (lid && server.done && server.done[lid]) || (server.doneIdx && server.doneIdx[i]);
          if (!known) { window.bizgarhProgressSync(mail, cid, Number(i)); uploaded += 1; }
        });
      });
    } catch { /* ignore */ }
    return { ok: true, changed, uploaded };
  } catch (err) {
    return { ok: false, error: String(err?.message || err) };
  }
}
window.hydrateMyProgressFromRemote = hydrateMyProgressFromRemote;

window.hydrateCommerceFromRemote = hydrateCommerceFromRemote;
window.hydrateMyEnrollsFromRemote = hydrateMyEnrollsFromRemote;
window.pushCommerceRemote = pushCommerceRemote;
window.scheduleCommercePush = scheduleCommercePush;
window.getRemoteCommerce = getRemoteCommerce;

const SUPPORT_API = "/api/support";
let __remoteSupport = { version: 1, updatedAt: null, tickets: [], mailConfig: null };
let __myTicketsHydratedEmail = "";

function getRemoteSupport() {
  return __remoteSupport;
}

function formatSupportBytes(bytes) {
  const n = Number(bytes) || 0;
  if (n < 1024) return n + " B";
  if (n < 1024 * 1024) return (n / 1024).toFixed(n < 10 * 1024 ? 1 : 0) + " KB";
  return (n / (1024 * 1024)).toFixed(1) + " MB";
}

function isSafeSupportUrl(url) {
  const s = String(url || "").trim();
  if (!s) return false;
  if (s.startsWith("/api/support/attachment/")) return true;
  if (/^https?:\/\//i.test(s)) return true;
  if (/^data:(image|video)\/[a-z0-9.+-]+;base64,/i.test(s)) return true;
  if (/^data:application\/pdf;base64,/i.test(s)) return true;
  return false;
}

function whatsappHref(raw) {
  const clean = String(raw || "").trim();
  if (!clean) return "";
  const digits = clean.replace(/\D/g, "");
  if (clean.startsWith("+")) return digits.length >= 7 && digits.length <= 15 ? "https://wa.me/" + digits : "";
  if (digits.length < 10) return "";
  const waNum = digits.length === 10 ? ("91" + digits) : digits;
  return "https://wa.me/" + waNum;
}

function mergeSupportTicketsLocal(incoming) {
  if (!Array.isArray(incoming)) return readList(TICKETS_KEY);
  const byId = new Map();
  readList(TICKETS_KEY).forEach((t) => {
    if (t && t.id) byId.set(String(t.id), t);
  });
  incoming.forEach((t) => {
    if (!t || !t.id) return;
    const prev = byId.get(String(t.id));
    byId.set(String(t.id), prev ? { ...prev, ...t } : t);
  });
  const merged = Array.from(byId.values()).sort((a, b) => Date.parse(b.at || 0) - Date.parse(a.at || 0));
  writeList(TICKETS_KEY, merged.slice(0, 1000));
  return merged;
}

async function hydrateSupportFromRemote() {
  try {
    const headers = typeof catalogStaffHeaders === "function" ? catalogStaffHeaders() : {};
    if (!headers["X-Staff-Email"]) return __remoteSupport;
    const res = await fetch(SUPPORT_API, {
      method: "GET",
      headers,
      credentials: "same-origin",
      cache: "no-store",
      signal: typeof AbortSignal !== "undefined" && AbortSignal.timeout ? AbortSignal.timeout(12000) : undefined
    });
    if (!res.ok) return __remoteSupport;
    const data = await res.json().catch(() => null);
    if (!data || !data.ok) return __remoteSupport;
    __remoteSupport = {
      version: data.version || 1,
      updatedAt: data.updatedAt || null,
      tickets: Array.isArray(data.tickets) ? data.tickets : [],
      mailConfig: data.mailConfig || __remoteSupport.mailConfig || null
    };
    mergeSupportTicketsLocal(__remoteSupport.tickets);
    return __remoteSupport;
  } catch {
    return __remoteSupport;
  }
}

async function hydrateMyTicketsFromRemote(email) {
  const mail = String(email || "").trim().toLowerCase();
  if (!mail || !mail.includes("@") || __myTicketsHydratedEmail === mail) return;
  __myTicketsHydratedEmail = mail;
  try {
    const res = await fetch(SUPPORT_API + "?email=" + encodeURIComponent(mail), {
      method: "GET",
      credentials: "same-origin",
      cache: "no-store"
    });
    if (!res.ok) return;
    const data = await res.json().catch(() => null);
    if (!data || !data.ok || !Array.isArray(data.tickets)) return;
    mergeSupportTicketsLocal(data.tickets);
    if (document.getElementById("accountRoot") && (location.hash || "").replace("#", "") === "tickets") {
      try { renderAccount(); } catch { /* ignore */ }
    }
  } catch { /* ignore */ }
}

async function updateSupportTicketRemote(payload) {
  const headers = typeof catalogStaffHeaders === "function"
    ? catalogStaffHeaders()
    : { "Content-Type": "application/json" };
  if (!headers["X-Staff-Email"]) return { ok: false, skipped: "no_staff" };
  try {
    const res = await fetch(SUPPORT_API, {
      method: "PATCH",
      headers,
      credentials: "same-origin",
      body: JSON.stringify(payload)
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) {
      return { ok: false, error: data?.error || String(res.status) };
    }
    if (Array.isArray(data.tickets)) {
      __remoteSupport = {
        version: 1,
        updatedAt: data.updatedAt || new Date().toISOString(),
        tickets: data.tickets,
        mailConfig: data.mailConfig || __remoteSupport.mailConfig || null
      };
      mergeSupportTicketsLocal(data.tickets);
      try { window.dispatchEvent(new CustomEvent("bizgarh:support", { detail: __remoteSupport })); } catch { /* ignore */ }
    }
    return { ok: true, delivered: data.delivered, ticket: data.ticket, emailDelivery: data.emailDelivery, data };
  } catch (err) {
    return { ok: false, error: String(err?.message || err) };
  }
}

window.hydrateSupportFromRemote = hydrateSupportFromRemote;
window.hydrateMyTicketsFromRemote = hydrateMyTicketsFromRemote;
window.updateSupportTicketRemote = updateSupportTicketRemote;
window.getRemoteSupport = getRemoteSupport;
window.formatSupportBytes = formatSupportBytes;
window.isSafeSupportUrl = isSafeSupportUrl;
window.whatsappHref = whatsappHref;

function instructorEditFor(name, email) {
  const map = mergedInstructorEdits();
  const mail = String(email || "").toLowerCase();
  if (mail) {
    const byMail = Object.values(map).find((e) => String(e.email || "").toLowerCase() === mail);
    if (byMail) return byMail;
  }
  const key = instructorSlug(name);
  if (map[key]) return map[key];
  return Object.values(map).find((e) => instructorSlug(e.name) === key) || {};
}
function applyInstructorEdit(name, fields, email) {
  const map = instructorEdits();
  const mail = String(email || fields.email || "").toLowerCase();
  let key = Object.keys(map).find((k) => mail && String(map[k].email || "").toLowerCase() === mail)
    || Object.keys(map).find((k) => instructorSlug(map[k].name) === instructorSlug(name))
    || instructorSlug(name);
  if (!key) return null;
  map[key] = { ...(map[key] || {}), ...fields, name: fields.name || name, email: mail || map[key]?.email || "" };
  setInstructorEdits(map);
  scheduleInstructorsPush();
  return map[key];
}
function photoFor(name) {
  const pick = (raw) => {
    const v = String(raw || "").trim();
    if (!v) return "";
    // Allow Control inline DPs under KV budget; oversized data: never render.
    if (v.startsWith("data:") && v.length > 200 * 1024) return "";
    return v;
  };
  const edit = instructorEditFor(name);
  const fromEdit = pick(edit && edit.photo);
  if (fromEdit) return fromEdit;
  const stock = MENTORS.find((m) => m.name === name)?.img;
  if (stock) return stock;
  try {
    const row = (typeof staffList === "function" ? staffList() : []).find((s) => s && s.name === name && s.photo);
    const fromStaff = pick(row && row.photo);
    if (fromStaff) return fromStaff;
  } catch {}
  const slug = typeof instructorSlug === "function" ? instructorSlug(name) : "";
  if (slug === "rehan-khan" || name === "Rehan Khan") return "/img/instructors/rehan-khan.jpg?v=desk218";
  return "/img/bizgarh-avatar.png";
}
function instructorSlug(name) {
  return String(name || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}
function instructorHref(name) {
  const list = typeof allMentors === "function" ? allMentors() : MENTORS;
  const hit = list.find((m) => m.name === name);
  const slug = (hit && hit._slug) || instructorSlug(name);
  return slug ? "/instructor?id=" + encodeURIComponent(slug) : "/instructors";
}
function instructorSlugFromLocation() {
  const qs = new URLSearchParams(location.search);
  const q = qs.get("id") || qs.get("slug") || qs.get("name") || "";
  if (q) return instructorSlug(q);
  const parts = String(location.pathname || "").replace(/\.html$/i, "").split("/").filter(Boolean);
  if (parts[0] === "instructor" && parts[1]) return instructorSlug(decodeURIComponent(parts[1]));
  return "";
}
const INSTRUCTOR_PACKS = {
  "aarav-mehta": {
    title: "Full-time trader, Bizgarh desk",
    company: "Bizgarh",
    years: "12+",
    learners: "50,483",
    topRated: true,
    languages: ["Hindi", "English"],
    tags: ["Intraday", "Nifty options", "Gap & go"],
    bio: "Aarav Mehta is a full-time trader. He teaches process: locate the gap, wait for acceptance, and leave if the level fails. Journals first. No tip feed.",
    quote: "Write the invalidation before the first click. Size is a decision. The open is not a suggestion to chase.",
    pillars: [
      { t: "Process over tips", d: "One written setup for the first hour. If the level fails, you are out." },
      { t: "Size before entry", d: "Risk is decided before the candle prints, not after it runs." },
      { t: "Journal every session", d: "What you saw, what you did, and what you will skip tomorrow." },
      { t: "Stand aside is a trade", d: "The best open is often no trade. Waiting is part of the desk." }
    ]
  },
  "neha-kapoor": {
    title: "Options specialist, defined risk",
    company: "Bizgarh",
    years: "10+",
    learners: "36,800",
    topRated: true,
    languages: ["English", "Hindi"],
    tags: ["Credit spreads", "Weekly income", "Defined risk"],
    bio: "Neha Kapoor teaches options as risk first. Spreads, adjustments, and a weekly review you can keep after the premium looks tempting.",
    quote: "Premium is not income until the trade is closed. Defined risk is the product. Hope is not an adjustment.",
    pillars: [
      { t: "Defined risk only", d: "Every structure has a written max loss before you click sell." },
      { t: "Adjustments are rules", d: "You do not turn a losing spread into a bigger hope trade." },
      { t: "Weekly review", d: "One page: what paid, what decayed, what you will not repeat." },
      { t: "Size stays small", d: "Income-style size is smaller than the premium looks." }
    ]
  },
  "vikram-singh": {
    title: "Price action coach",
    company: "Bizgarh",
    years: "14+",
    learners: "28,220",
    topRated: true,
    languages: ["English", "Hindi"],
    tags: ["Swing", "Structure", "Charts"],
    bio: "Vikram Singh reads weekly structure without the indicator pile. One chart, one invalidation, levels that are real.",
    quote: "If the level is decoration, skip it. Structure first. Then size. The indicator stack can wait.",
    pillars: [
      { t: "Structure first", d: "Last week's high, low, and the level that cancels the idea." },
      { t: "Fewer names", d: "A journal of three charts beats a watchlist of forty." },
      { t: "Weekend process", d: "Mark the week before Monday. Do not discover it on the open." },
      { t: "No pile of tools", d: "Price and context. Indicators are optional, not the desk." }
    ]
  },
  "ananya-rao": {
    title: "Long-term investor",
    company: "Bizgarh",
    years: "11+",
    learners: "33,650",
    topRated: true,
    languages: ["English", "Hindi"],
    tags: ["Portfolio", "SIP", "Investing"],
    bio: "Ananya Rao builds 10-year books: allocation, review, and what not to chase. Patient process for working professionals.",
    quote: "A portfolio is a system. SIP is a habit. Chasing last quarter's winner is not a plan.",
    pillars: [
      { t: "Horizon first", d: "Ten years, not ten days. The review matches the horizon." },
      { t: "Allocation on paper", d: "Equity, debt, and cash written before you add a name." },
      { t: "Quarterly review", d: "Rebalance on a calendar. Not on a headline." },
      { t: "Skip the noise", d: "Tips and IPO chatter stay off the book." }
    ]
  },
  "kabir-joshi": {
    title: "Index options, first hour",
    company: "Bizgarh",
    years: "9+",
    learners: "16,352",
    topRated: false,
    languages: ["Hindi", "English"],
    tags: ["Bank Nifty", "Opening range", "Index options"],
    bio: "Kabir Joshi teaches the opening-range playbook on index options. First hour only. A clock, a range, and a stop.",
    quote: "The first 15 minutes are for marking, not clicking. If the range fails, you are done for the open.",
    pillars: [
      { t: "Clock first", d: "The open has a window. After it, the desk is closed." },
      { t: "Range then wait", d: "Mark it. Wait for acceptance. Do not fade the first spike." },
      { t: "One invalidation", d: "If the range fails, stand aside. No afternoon revenge." },
      { t: "Size for speed", d: "Index tape is fast. Size is smaller than it feels." }
    ]
  },
  "rohan-desai": {
    title: "Fund researcher",
    company: "Bizgarh",
    years: "8+",
    learners: "24,884",
    topRated: false,
    languages: ["English", "Hindi"],
    tags: ["Mutual funds", "Swing", "Research"],
    bio: "Rohan Desai teaches funds and swing in plain language. Categories, costs, and a review you can keep.",
    quote: "A fund is a product with a cost. Read the category before the return. Hindi or English — same rule.",
    pillars: [
      { t: "Category before return", d: "Know what you own. Then look at the year." },
      { t: "Cost is a drag", d: "Expense and exit load sit on the same page as return." },
      { t: "Simple Hindi, same desk", d: "The process does not change when the language does." },
      { t: "Review, do not chase", d: "Last year's top fund is a headline, not a plan." }
    ]
  },
  "priya-nair": {
    title: "Asset allocation",
    company: "Bizgarh",
    years: "9+",
    learners: "15,300",
    topRated: false,
    languages: ["English", "Hindi"],
    tags: ["SIP", "Allocation", "Crypto risk"],
    bio: "Priya Nair runs the SIP and allocation lab. Rebalance, patience, and risk in spot crypto without a signal feed.",
    quote: "SIP works because you repeat it. Allocation works because you write it. Crypto is a size problem first.",
    pillars: [
      { t: "Habit over timing", d: "The SIP date is the strategy. Not the headline." },
      { t: "Write the mix", d: "Equity, debt, and satellite size stay on one page." },
      { t: "Crypto is satellite", d: "Spot only. Size you can explain. No leverage story." },
      { t: "Rebalance on a calendar", d: "Not when the chart looks exciting." }
    ]
  },
  "meera-iyer": {
    title: "Options coach, from zero",
    company: "Bizgarh",
    years: "8+",
    learners: "30,568",
    topRated: true,
    languages: ["English", "Hindi"],
    tags: ["Options", "Defined risk", "Levels"],
    bio: "Meera Iyer starts people from zero: calls, puts, expiry, then defined risk. Structure on the chart, size on paper.",
    quote: "Learn the contract before the strategy. Expiry is a clock. Defined risk is how you stay in the game.",
    pillars: [
      { t: "Contract first", d: "Call, put, and expiry before any spread story." },
      { t: "Defined risk next", d: "You do not sell naked while you are still learning." },
      { t: "Levels you can defend", d: "Support and resistance that survive a second look." },
      { t: "Size stays beginner", d: "Small until the journal is boring and clean." }
    ]
  }
};
/**
 * Collapse Rehan CRM alias emails onto the Control canonical address so local
 * staff leftovers (rehan@bizgarh.in + rrehann3377@gmail.com) cannot become two cards.
 */
function normalizeMentorEmail(email) {
  let e = String(email || "").trim().toLowerCase();
  if (!e) return "";
  if (typeof AdminCore !== "undefined" && AdminCore.brandEmail) {
    try { e = String(AdminCore.brandEmail(e) || e).trim().toLowerCase(); } catch { /* keep e */ }
  }
  if (e === "rehan@bizgarh.in" || e === "rehan" || e === "rehan.khan") {
    e = "rrehann3377@gmail.com";
  }
  return e;
}

/**
 * Public mentor faces = Control staff/sub-admins (shared KV roster).
 * After hydrate, public pages use ONLY the remote roster — never polluted local staffList
 * (CRM aliases / leftover demos). Control may fall back to local staffList.
 */
function staffRosterForMentors() {
  let remote = null;
  try { remote = typeof getRemoteStaff === "function" ? getRemoteStaff() : null; } catch { remote = null; }
  if (__staffHydrated) {
    if (remote && Array.isArray(remote.roster) && remote.roster.length) {
      return remote.roster.slice();
    }
    if (typeof isAdminPage === "function" && isAdminPage()) {
      try { if (typeof staffList === "function") return staffList() || []; } catch { /* ignore */ }
    }
    return [];
  }
  if (remote && Array.isArray(remote.roster) && remote.roster.length) {
    return remote.roster.slice();
  }
  try { if (typeof staffList === "function") return staffList() || []; } catch { /* ignore */ }
  return [];
}

/** Soft-deleted MENTORS[] seed Sub-admins — never list them as public faces. */
function isDemoMentorEmail(email) {
  const canon = normalizeMentorEmail(email);
  if (typeof AdminCore !== "undefined" && AdminCore.isDemoMentorStaffEmail) {
    try { return !!AdminCore.isDemoMentorStaffEmail(canon || email); } catch { /* fall through */ }
  }
  const e = canon || String(email || "").trim().toLowerCase();
  if (!e) return false;
  if (e === "rrehann3377@gmail.com" || e === "admin@bizgarh.in") return false;
  if (typeof isSuperAdminEmail === "function" && isSuperAdminEmail(e)) return false;
  const DEMO = new Set([
    "aarav@bizgarh.in",
    "neha@bizgarh.in",
    "vikram@bizgarh.in",
    "ananya@bizgarh.in",
    "kabir@bizgarh.in",
    "rohan@bizgarh.in",
    "priya@bizgarh.in",
    "meera@bizgarh.in"
  ]);
  if (DEMO.has(e)) return true;
  if (typeof MENTORS !== "undefined" && Array.isArray(MENTORS)) {
    for (let i = 0; i < MENTORS.length; i++) {
      const first = String(MENTORS[i]?.name || "").trim().split(/\s+/)[0];
      if (first && e === first.toLowerCase() + "@bizgarh.in") return true;
    }
  }
  return false;
}

/**
 * True when this staff name is the instructor on at least one publicly listed course.
 * Grandfathers existing experts (e.g. Rehan / Slingshot) without requiring the opt-in toggle.
 */
function staffHasPublishedInstructorCourses(raw) {
  const names = new Set();
  const display = String(raw?.name || "").trim();
  if (display) names.add(display);
  try {
    const edit = typeof instructorEditFor === "function"
      ? instructorEditFor(raw.name, raw.email)
      : null;
    const editName = String(edit?.name || "").trim();
    if (editName) names.add(editName);
  } catch { /* ignore */ }
  if (!names.size) return false;
  const courses = typeof allCourses === "function" ? allCourses() : [];
  return courses.some((c) => {
    if (!c) return false;
    if (typeof isCoursePubliclyListed === "function" && !isCoursePubliclyListed(c)) return false;
    if (c.unpublished || c.status === "unlisted" || c.deleted) return false;
    return names.has(String(c.instructor || "").trim());
  });
}

/**
 * Public experts strip follows Control's existing "Show on the public Instructors page"
 * checkbox (`showPublic` → instructor edit `hidden`, mirrored to staff `showAsExpert`).
 * Staff with published courses as instructor still show (keeps Rehan / Slingshot).
 * Editors never show.
 */
function staffShowsOnPublicExperts(raw) {
  if (!raw || !raw.name) return false;
  const role = String(raw.role || "");
  if (role === "owner" || role === "superadmin" || role === "editor") return false;
  if (!(role === "subadmin" || role === "admin" || role === "creator" || raw.creatorEnabled)) return false;
  if (raw.status === "suspended" || raw.status === "inactive") return false;
  const mail = typeof normalizeMentorEmail === "function"
    ? normalizeMentorEmail(raw.email)
    : String(raw.email || "").trim().toLowerCase();
  if (typeof isDemoMentorEmail === "function" && isDemoMentorEmail(mail || raw.email)) return false;
  if (staffHasPublishedInstructorCourses(raw)) return true;
  if (raw.showAsExpert) return true;
  try {
    const edit = typeof instructorEditFor === "function"
      ? instructorEditFor(raw.name, mail || raw.email)
      : null;
    // showPublic checkbox writes boolean `hidden` on the instructor face pack.
    if (edit && typeof edit.hidden === "boolean") return !edit.hidden;
  } catch { /* ignore */ }
  return false;
}

/**
 * Homepage /instructors mentor list: opt-in experts + published-course instructors.
 * Dedupes by canonical email, faceKey, and display-name slug so alias rows
 * (e.g. Rehan CRM login + Control email) never render twice.
 * Does not seed from MENTORS[] — purged demo mentors stay gone.
 */
function allMentors() {
  const out = [];
  const seen = new Set();
  const claim = (...keys) => {
    const clean = keys.map((k) => String(k || "").trim().toLowerCase()).filter(Boolean);
    if (!clean.length) return false;
    if (clean.some((k) => seen.has(k))) return false;
    clean.forEach((k) => seen.add(k));
    return true;
  };
  staffRosterForMentors().forEach((raw) => {
    if (!staffShowsOnPublicExperts(raw)) return;
    const mail = normalizeMentorEmail(raw.email);
    const e = instructorEditFor(raw.name, mail || raw.email);
    const displayName = e.name || raw.name;
    const nameSlug = instructorSlug(displayName);
    const slug = String(raw.faceKey || nameSlug || "").trim();
    if (!claim(
      mail && ("mail:" + mail),
      slug && ("slug:" + slug),
      nameSlug && ("name:" + nameSlug)
    )) return;
    out.push({
      name: displayName,
      email: mail || raw.email || e.email || "",
      role: e.title || e.role || "Mentor",
      tag: e.tag || (Array.isArray(e.tags) && e.tags[0]) || "Desk",
      img: e.photo || raw.photo || photoFor(displayName),
      _slug: slug || nameSlug
    });
  });
  return out;
}
function instructorBySlug(slug) {
  const key = instructorSlug(slug);
  const live = allMentors().find((m) => (m._slug || instructorSlug(m.name)) === key)
    || allMentors().find((m) => instructorSlug(m.name) === key);
  if (live) return live;
  const stock = MENTORS.find((m) => instructorSlug(m.name) === key)
    || MENTORS.find((m) => m.name.toLowerCase() === String(slug || "").toLowerCase());
  if (stock && instructorEditFor(stock.name).hidden) return null;
  return stock || null;
}
/* desk371: "Learners taught" starting figures set at the owner's request. `base` is what showed when
 * `from` learners were enrolled; every enrolment in their courses after that adds one.
 * Same figures as INSTRUCTOR_LEARNERS_TAUGHT in functions/_shared/commerce.js, which the app reads.
 * Only these instructors; everyone else, and course learner counts, stay purely live. */
const INSTRUCTOR_LEARNERS_TAUGHT = {
  // desk409
  "rehan-khan": { base: 480012, from: 12 },
  "anand-basu": { base: 2003104, from: 0 },
  "sheliee-soni": { base: 105010, from: 0 }
};
function instructorLearnersTaught(slug, courses) {
  const start = INSTRUCTOR_LEARNERS_TAUGHT[slug];
  if (!start) return "";
  // Real enrolments only: never the placeholder count a course shows before live counts load.
  const counts = getLearnerCountsDoc().counts || {};
  const live = courses.reduce((n, c) => n + Math.max(0, Number(counts[c.id]) || 0), 0);
  return formatLearnerCount(start.base + Math.max(0, live - start.from)) + "+";
}
function instructorPack(name) {
  const list = typeof allMentors === "function" ? allMentors() : MENTORS;
  const m = list.find((x) => x.name === name) || MENTORS.find((x) => x.name === name) || { name, role: "Mentor", tag: "Desk" };
  const stock = INSTRUCTOR_PACKS[m._slug || instructorSlug(name)] || INSTRUCTOR_PACKS[instructorSlug(m.name)] || {};
  const saved = { ...stock, ...instructorEditFor(name, m.email) };
  const courses = (typeof allCourses === "function" ? allCourses() : []).filter((c) => c.instructor === name || c.instructor === (saved.name || name));
  const fromCourses = courses.reduce((n, c) => {
    if (typeof courseLearnerCount === "function") return n + courseLearnerCount(c);
    return n + Number(String(c.learners || "0").replace(/,/g, "") || 0);
  }, 0);
  const langs = Array.isArray(saved.languages) ? saved.languages.filter(Boolean) : [];
  const tags = Array.isArray(saved.tags) ? saved.tags.filter(Boolean) : [];
  const pillars = Array.isArray(saved.pillars) ? saved.pillars.filter((p) => p && (p.t || p.d)) : [];
  const liveLearners = typeof formatLearnerCount === "function" ? formatLearnerCount(fromCourses) : String(fromCourses);
  return {
    title: saved.title || m.role,
    company: saved.company || "Bizgarh",
    years: saved.years || "8+",
    // Prefer live PAID/enroll sum once KV counts hydrated; else seed pack / course seed.
    learners: instructorLearnersTaught(m._slug, courses) || instructorLearnersTaught(instructorSlug(m.name), courses) || ((__learnerCountsHydrated || fromCourses > 0)
      ? (fromCourses > 0 ? liveLearners : (__learnerCountsHydrated ? "0" : (saved.learners || "1,200")))
      : (saved.learners || (fromCourses ? liveLearners : "1,200"))),
    topRated: Object.prototype.hasOwnProperty.call(saved, "topRated") ? !!saved.topRated : fromCourses > 20000,
    languages: langs.length ? langs : ["English", "Hindi"],
    tags: tags.length ? tags : [m.tag].filter(Boolean),
    bio: saved.bio || `${name} teaches a written process on the Bizgarh desk — setups, invalidation, and a journal. Education only.`,
    quote: saved.quote || "Write the process. Size the risk. Review the week. That is the desk.",
    pillars: pillars.length ? pillars : [
      { t: "Process over noise", d: "One setup you can explain, not a feed of calls." },
      { t: "Risk on paper", d: "Invalidation and size before the first click." },
      { t: "Journal the session", d: "What worked, what you skip next time." },
      { t: "Education only", d: "You make the decision. We teach the checklist." }
    ],
    hidden: !!saved.hidden,
    tag: saved.tag || m.tag
  };
}

function iconSvg(name) {
  const paths = {
    wifi: '<path d="M5 12.5a9 9 0 0 1 14 0"/><path d="M8.5 15.5a5 5 0 0 1 7 0"/><circle cx="12" cy="19" r="1.2" fill="currentColor" stroke="none"/>',
    users: '<circle cx="9" cy="8" r="3"/><circle cx="16" cy="9" r="2.4"/><path d="M4 19c.4-3 2.4-5 5-5s4.6 2 5 5"/><path d="M14 19c.2-2 1.4-3.4 3.4-3.6 1.8.1 3.2 1.4 3.6 3.6"/>',
    headset: '<path d="M4 13v-1a8 8 0 0 1 16 0v1"/><rect x="3" y="12" width="4" height="7" rx="1.5"/><rect x="17" y="12" width="4" height="7" rx="1.5"/><path d="M17 19v1a3 3 0 0 1-3 3h-2"/>',
    chart: '<path d="M4 19V9"/><path d="M10 19V5"/><path d="M16 19v-7"/><path d="M20 19H3"/>',
    layers: '<path d="M12 4 4 8l8 4 8-4-8-4Z"/><path d="M4 12l8 4 8-4"/><path d="M4 16l8 4 8-4"/>',
    bars: '<path d="M5 19V10"/><path d="M10 19V6"/><path d="M15 19v-5"/><path d="M20 19V8"/>',
    candle: '<path d="M8 4v4"/><rect x="6" y="8" width="4" height="9" rx="1"/><path d="M8 17v3"/><path d="M16 3v3"/><rect x="14" y="6" width="4" height="10" rx="1"/><path d="M16 16v4"/>',
    chat: '<path d="M5 17.5 3 21l4-1.2A9 9 0 1 0 5 17.5Z"/>',
    coin: '<circle cx="12" cy="12" r="8"/><path d="M12 7v10"/><path d="M9.5 9.2c.7-1 2.6-1.4 3.8-.4 1.1.9.7 2.4-.8 2.8-1.7.5-2.4 1.5-1.5 2.7 1 1.3 3.2.9 4-.3"/>',
    target: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r="1" fill="currentColor" stroke="none"/>',
    badge: '<path d="M8 3h8l1 4H7L8 3Z"/><path d="M7 7h10v4a5 5 0 0 1-10 0V7Z"/><path d="M9 19 8 22l4-1 4 1-1-3"/>',
    share: '<circle cx="18" cy="5" r="2.5"/><circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="19" r="2.5"/><path d="m8.2 13.4 7.6 4.2M15.8 6.4 8.2 10.6"/>',
    lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
    cal: '<rect x="4" y="5" width="16" height="16" rx="2"/><path d="M8 3v4M16 3v4M4 10h16"/>',
    globe: '<circle cx="12" cy="12" r="8"/><path d="M4 12h16M12 4a12 12 0 0 1 0 16M12 4a12 12 0 0 0 0 16"/>',
    wa: '<path d="M12 4a8 8 0 0 0-6.9 12L4 20l4.1-1.1A8 8 0 1 0 12 4Z"/><path d="M9.2 9.4c.2-.4.4-.4.6-.4h.5c.2 0 .3.1.4.3l.6 1.4c.1.2 0 .4-.1.5l-.4.4c-.1.1-.1.3 0 .5.3.5.8 1 1.3 1.3.2.1.4.1.5 0l.4-.4c.2-.2.4-.2.5-.1l1.4.6c.2.1.3.2.3.4v.5c0 .2 0 .4-.4.6A5.2 5.2 0 0 1 9.2 9.4Z"/>',
    discord: '<path d="M8.2 8.4c1.7-.8 3.3-1 3.3-1l.2.3A11 11 0 0 0 8 9s.8-.4 2.5-.8C12 7.8 13.6 8 13.6 8A12 12 0 0 1 16 9s.4 4.2-.8 6.4c-1.3 2.3-3.4 2.4-3.4 2.4l-.5-.7c1 .3 2.2.4 3.3-.3.3-.2.5-.4.5-.4a6.6 6.6 0 0 1-5.5 0s.2.2.5.4c1.1.7 2.3.6 3.3.3l-.5.7s-2.1-.1-3.4-2.4C7.6 13.2 8 9 8 9c.7-.4 1.5-.7 2.3-.9L10 7.8s1.6.2 3.3 1C8.8 8.4 8.2 8.4 8.2 8.4ZM10 13.2c.5 0 .9-.4.9-1s-.4-1-.9-1-.9.4-.9 1 .4 1 .9 1Zm4 0c.5 0 .9-.4.9-1s-.4-1-.9-1-.9.4-.9 1 .4 1 .9 1Z"/>',
    download: '<path d="M12 4v10"/><path d="m8 10 4 4 4-4"/><path d="M5 18h14"/>',
    flag: '<path d="M5 21V4"/><path d="M5 4h12l-2.2 4L17 12H5"/>',
    play: '<circle cx="12" cy="12" r="9"/><path d="M10 8.5v7l6-3.5-6-3.5Z" fill="currentColor" stroke="none"/>',
    video: '<rect x="3" y="6.5" width="13" height="11" rx="2.2"/><path d="m16 10.4 4.2-2.5a.5.5 0 0 1 .8.4v7.4a.5.5 0 0 1-.8.4L16 13.6Z"/><path d="M8.2 9.6v4.8l3.9-2.4-3.9-2.4Z" fill="currentColor" stroke="none"/>',
    pdf: '<path d="M7 3h7l5 5v13a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Z"/><path d="M14 3v5h5"/><text x="12.4" y="17.6" text-anchor="middle" font-family="Arial, sans-serif" font-size="5.6" font-weight="800" fill="currentColor" stroke="none">PDF</text>',
    clock: '<circle cx="12" cy="12" r="8"/><path d="M12 8v4.2l2.4 1.6"/>',
    check: '<path d="m6.5 12.2 3.4 3.4 7.6-7.6"/>',
    gift: '<rect x="3" y="10" width="18" height="11" rx="2"/><path d="M12 7v14"/><path d="M3 10h18"/><path d="M12 7c-2.2-3.4-5.5-1.4-4.2 1.2C9.2 10 12 7 12 7Z"/><path d="M12 7c2.2-3.4 5.5-1.4 4.2 1.2C14.8 10 12 7 12 7Z"/>',
    bell: '<path d="M6.4 16h11.2"/><path d="M7 16v-5.1a5 5 0 0 1 10 0V16"/><path d="M10.2 16.2a1.8 1.8 0 0 0 3.6 0"/><path d="M12 4.2V6"/>',
    file: '<path d="M7 3h7l5 5v13a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Z"/><path d="M14 3v5h5"/>',
    building: '<rect x="5" y="4" width="14" height="16" rx="1.5"/><path d="M9 8h.01M12 8h.01M15 8h.01M9 12h.01M12 12h.01M15 12h.01M9 20v-3h6v3"/>',
    star: '<path d="m12 3.6 2.4 4.9 5.4.8-3.9 3.8.9 5.4L12 16l-4.8 2.5.9-5.4L4.2 9.3l5.4-.8Z"/>',
    moon: '<path d="M19 14.5A7.5 7.5 0 0 1 9.5 5 7.5 7.5 0 1 0 19 14.5Z"/>'
  };
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${paths[name] || paths.chart}</svg>`;
}

const SITE_THEME_KEY = "bizgarhTheme";
/** Public site is light-only — clear any leftover dark preference. */
function forceSiteLightTheme() {
  try { localStorage.removeItem(SITE_THEME_KEY); } catch { /* ignore */ }
  document.documentElement.removeAttribute("data-theme");
  document.documentElement.style.colorScheme = "light";
  const meta = document.querySelector('meta[name="color-scheme"]');
  if (meta) meta.setAttribute("content", "light");
}

const CATEGORIES = [
  { id: "investing", title: "Stock Market Investing", desc: "Learn the principles of investing in the stock market. Patient, long-term courses.", icon: "chart", tint: "#eef2ff", color: "#4f46e5" },
  { id: "options", title: "Option Trading", desc: "Defined-risk option courses designed for all levels of traders.", icon: "layers", tint: "#f5f3ff", color: "#7c3aed" },
  { id: "beginners", title: "Stock Market Basics", desc: "Begin your market journey with our beginner-friendly courses.", icon: "bars", color: "#0284c7", tint: "#e0f2fe" },
  { id: "ta", title: "Technical Analysis", desc: "Learn candlestick context, levels, and clean chart structure.", icon: "candle", color: "#16a34a", tint: "#dcfce7" },
  { id: "crypto", title: "Crypto", desc: "Learn how to analyse, trade, and size risk in cryptocurrency.", icon: "coin", color: "#ca8a04", tint: "#fef9c3" },
  { id: "strategy", title: "Trading Strategies", desc: "From simple checklists to advanced options trading systems.", icon: "target", color: "#db2777", tint: "#fce7f3" }
];

const WEB_BANNERS = [
  "linear-gradient(135deg,#4f46e5,#1e1b4b)",
  "linear-gradient(135deg,#e11d74,#9f1239)",
  "linear-gradient(135deg,#0f766e,#115e59)",
  "linear-gradient(135deg,#1d4ed8,#1e3a8a)"
];

const CERT_COURSE_IDS = ["slingshot"];
function courseFilterFromCat(id) {
  return id || "all";
}
function courseMatchesFilter(c, filter) {
  if (!filter || filter === "all") return true;
  if (filter === "cert") return CERT_COURSE_IDS.includes(c.id);
  // Popular / home trending rail: keep-course stays visible even if control
  // retagged its category (e.g. strategy) away from "trending".
  if (filter === "trending") {
    return c.cat === "trending" || (typeof isPublicKeepCourse === "function" && isPublicKeepCourse(c));
  }
  return c.cat === filter;
}

/** Friendly empty-list card (instead of a bare grey line) — links somewhere useful. */
function emptyCardHTML(title, sub, href, cta) {
  const inner = `<span class="hle-pulse" aria-hidden="true"></span><span class="hle-copy"><b>${escapeHtml(title)}</b><em>${escapeHtml(sub)}</em></span>${href ? `<span class="hle-go" aria-hidden="true">→</span>` : ""}`;
  return href
    ? `<a class="home-live-empty bg-empty-card" href="${escapeHtml(href)}"${cta ? ` aria-label="${escapeHtml(cta)}"` : ""}>${inner}</a>`
    : `<div class="home-live-empty bg-empty-card">${inner}</div>`;
}

function categoryCardsHTML(active) {
  return CATEGORIES.map((c) => {
    const filter = courseFilterFromCat(c.id);
    const on = active && (c.id === active || filter === active) ? " on" : "";
    return `
    <a class="cat-card${on}" data-cat="${c.id}" href="/courses?cat=${filter}#library">
      <div class="cat-icon" style="background:${c.tint};color:${c.color}">${iconSvg(c.icon)}</div>
      <h3>${c.title}</h3>
      <p>${c.desc}</p>
    </a>`;
  }).join("");
}

function webinarBannerOf(w) {
  return String(w?.banner || "").trim();
}
function webinarBannerHTML(w, i) {
  const pic = webinarBannerOf(w);
  if (pic) {
    return `<div class="web-banner has-banner" style="background-image:url('${escapeHtml(pic)}')"></div>`;
  }
  const catalog = typeof webinarCatalogAll === "function" ? webinarCatalogAll() : allWebinars();
  const idx = catalog.findIndex((x) => x.id === w.id);
  const tint = String(w.tint || "").trim();
  const bg = /^#/.test(tint)
    ? `linear-gradient(135deg,${tint},#0f172a)`
    : (/^linear-gradient/i.test(tint) ? tint : WEB_BANNERS[(i ?? (idx < 0 ? 0 : idx)) % WEB_BANNERS.length]);
  return `<div class="web-banner" style="background:${bg}">
    <span class="wb-chip">Bizgarh</span>
    <div class="web-banner-copy"><small>${escapeHtml(webinarProfile(w).tag)}</small><b>${escapeHtml(w.title)}</b></div>
    <img src="${photoFor(w.by)}" alt="${escapeHtml(w.by)}">
  </div>`;
}

/** Legacy marketing stub — live catalog comes from KV / local authored rows. */
const WEBINARS = [];

function safeStorageGet(key) {
  try { return localStorage.getItem(key); } catch { return null; }
}
function safeStorageRemove(key) {
  try { localStorage.removeItem(key); } catch { /* ignore */ }
}
function safeSessionGet(key) {
  try { return sessionStorage.getItem(key); } catch { return null; }
}
function safeSessionSet(key, val) {
  try { sessionStorage.setItem(key, val); return true; } catch { return false; }
}
function safeSessionRemove(key) {
  try { sessionStorage.removeItem(key); } catch { /* ignore */ }
}
function safeStorageSet(key, val) {
  try {
    localStorage.setItem(key, val);
    return true;
  } catch (err) {
    if (isQuotaError(err)) {
      const expendable = [
        "tradeshalaCatalogRemote",
        "tradeshalaInstructorsRemote",
        "tradeshalaStaffRemote",
        "tradeshalaWebinarsRemote",
        "tradeshalaCommerceRemote",
        "tradeshalaLearnerCountsRemote"
      ];
      expendable.forEach((k) => { if (k !== key) safeStorageRemove(k); });
      try {
        localStorage.setItem(key, val);
        return true;
      } catch { /* fall through */ }
    }
    return false;
  }
}

function getUser() {
  let raw = null;
  let storageBlocked = false;
  try {
    raw = localStorage.getItem(USER_KEY);
  } catch {
    storageBlocked = true;
  }
  if (!raw && typeof sessionStorage !== "undefined") {
    try { raw = sessionStorage.getItem(USER_KEY); } catch { /* ignore */ }
  }
  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      if (parsed) {
        globalThis.__bgMemUser = parsed;
        return parsed;
      }
    } catch { /* ignore */ }
  }
  if (storageBlocked || globalThis.__bgMemUserFallback) {
    return globalThis.__bgMemUser || null;
  }
  return null;
}
function setUser(user) {
  const prev = getUser();
  if (prev?.email && user?.email && normEmail(prev.email) !== normEmail(user.email)) {
    globalThis.__bgMemEnrolled = null;
    globalThis.__bgMemEnrolledFallback = false;
    try { localStorage.removeItem(ENROLL_KEY); } catch { /* ignore */ }
    if (typeof sessionStorage !== "undefined") {
      try { sessionStorage.removeItem(ENROLL_KEY); } catch { /* ignore */ }
    }
  }
  globalThis.__bgMemUser = user || null;
  const raw = JSON.stringify(user);
  let saved = false;
  try {
    localStorage.setItem(USER_KEY, raw);
    saved = true;
  } catch (err) {
    if (typeof isQuotaError === "function" && isQuotaError(err)) {
      [
        "tradeshalaCatalogRemote",
        "tradeshalaInstructorsRemote",
        "tradeshalaStaffRemote",
        "tradeshalaWebinarsRemote",
        "tradeshalaCommerceRemote",
        "tradeshalaLearnerCountsRemote"
      ].forEach((k) => { try { localStorage.removeItem(k); } catch { /* ignore */ } });
      try {
        localStorage.setItem(USER_KEY, raw);
        saved = true;
      } catch { /* fall through */ }
    }
  }
  let sessionSaved = false;
  if (typeof sessionStorage !== "undefined") {
    try {
      if (!saved) {
        sessionStorage.setItem(USER_KEY, raw);
        sessionSaved = true;
      } else {
        sessionStorage.removeItem(USER_KEY);
      }
    } catch { /* ignore */ }
  }
  globalThis.__bgMemUserFallback = !saved && !sessionSaved;
}
function enrolled() {
  let raw = null;
  let storageBlocked = false;
  try {
    raw = localStorage.getItem(ENROLL_KEY);
  } catch {
    storageBlocked = true;
  }
  if (!raw && typeof sessionStorage !== "undefined") {
    try { raw = sessionStorage.getItem(ENROLL_KEY); } catch { /* ignore */ }
  }
  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        globalThis.__bgMemEnrolled = parsed;
        return parsed;
      }
    } catch { /* ignore */ }
  }
  if ((storageBlocked || globalThis.__bgMemEnrolledFallback) && Array.isArray(globalThis.__bgMemEnrolled)) {
    return globalThis.__bgMemEnrolled.slice();
  }
  return JSON.parse("[]");
}
function setEnrolled(ids) {
  const list = Array.isArray(ids) ? ids : [];
  globalThis.__bgMemEnrolled = list.slice();
  const raw = JSON.stringify(list);
  let saved = false;
  try {
    localStorage.setItem(ENROLL_KEY, raw);
    saved = true;
  } catch { /* fall through */ }
  let sessionSaved = false;
  if (typeof sessionStorage !== "undefined") {
    try {
      if (!saved) {
        sessionStorage.setItem(ENROLL_KEY, raw);
        sessionSaved = true;
      } else {
        sessionStorage.removeItem(ENROLL_KEY);
      }
    } catch { /* ignore */ }
  }
  globalThis.__bgMemEnrolledFallback = !saved && !sessionSaved;
}
function isEnrolled(id) {
  const courseId = String(id || "");
  if (!courseId) return false;
  if (enrolled().includes(courseId) || enrolled().includes(id)) return true;
  const u = typeof getUser === "function" ? getUser() : null;
  if (!u?.email) return false;
  if (typeof isCourseAccessGrantAllEmail === "function" && isCourseAccessGrantAllEmail(u.email)) return true;
  const mail = normEmail(u.email);
  return readList(typeof ALL_ENROLL_KEY !== "undefined" ? ALL_ENROLL_KEY : "tradeshalaAllEnrolls")
    .some((e) => normEmail(e.email) === mail && String(e.courseId) === courseId);
}
function readList(key) { try { return JSON.parse(localStorage.getItem(key) || "[]"); } catch { return []; } }
function isQuotaError(err) {
  return Boolean(err) && (err.name === "QuotaExceededError" || err.name === "NS_ERROR_DOM_QUOTA_REACHED" || err.code === 22);
}
// Banners are kept as data URLs, so the 5 MB localStorage cap is reachable. Without this
// the write throws, the admin screen still shows the change, and it is gone on next load.
function saveJson(key, val) {
  try {
    localStorage.setItem(key, JSON.stringify(val));
    return true;
  } catch (err) {
    console.error("[bizgarh] could not save " + key, err);
    if (typeof toast === "function") {
      toast(isQuotaError(err)
        ? "Browser storage is full — this change was NOT saved. Delete an old course banner, then retry."
        : "This change could not be saved in the browser.");
    }
    return false;
  }
}
function writeList(key, val) { return saveJson(key, val); }
// Run bizgarhStorage() in the console to see what is filling the 5 MB budget.
function bizgarhStorage() {
  let total = 0;
  const rows = Object.keys(localStorage).map((k) => {
    const bytes = (k.length + String(localStorage.getItem(k) || "").length) * 2;
    total += bytes;
    return { key: k, kb: Math.round(bytes / 1024) };
  }).sort((a, b) => b.kb - a.kb);
  return { usedKB: Math.round(total / 1024), capApproxKB: 5120, biggest: rows.slice(0, 12) };
}
window.bizgarhStorage = bizgarhStorage;

const NOTE_KEY = "tradeshalaNotes";
function notesAll() { return readList(NOTE_KEY); }
function notesSave(list) { writeList(NOTE_KEY, list.slice(0, 100)); }
function myNotes(email) {
  const mail = email || getUser()?.email;
  if (!mail) return [];
  return notesAll().filter((n) => n.email === mail).sort((a, b) => new Date(b.at) - new Date(a.at));
}
function noteWhen(at) {
  const t = new Date(at).getTime();
  if (!Number.isFinite(t)) return "";
  const d = Date.now() - t;
  if (d < 45000) return "Just now";
  if (d < 3600000) return Math.max(1, Math.floor(d / 60000)) + "m ago";
  if (d < 86400000) return Math.max(1, Math.floor(d / 3600000)) + "h ago";
  return new Date(at).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}
function pushNote(note) {
  const mail = note.email || getUser()?.email;
  if (!mail || !note.title) return null;
  const list = notesAll();
  if (note.key && list.some((n) => n.email === mail && n.key === note.key)) return null;
  const row = {
    id: "nt-" + Date.now() + "-" + Math.random().toString(36).slice(2, 6),
    email: mail,
    key: note.key || ("nt-" + Date.now()),
    kind: note.kind || "desk",
    title: note.title,
    body: note.body || "",
    href: note.href || "/dashboard",
    at: note.at || new Date().toISOString(),
    read: !!note.read
  };
  list.unshift(row);
  notesSave(list);
  if (!note.silent) paintNoteBell(true);
  else paintNoteBell(false);
  return row;
}
function markNotesRead(email) {
  const mail = email || getUser()?.email;
  if (!mail) return;
  notesSave(notesAll().map((n) => n.email === mail ? { ...n, read: true } : n));
  paintNoteBell(false);
}
function noteBellHTML() {
  if (!getUser()) return "";
  return `<div class="note-wrap">
    <button class="note-btn" type="button" aria-label="Notifications" aria-expanded="false">${iconSvg("bell")}<em class="note-dot" hidden>0</em></button>
    <div class="note-panel" role="menu">
      <div class="note-head"><b>Notifications</b><button type="button" data-note-read>Mark all read</button></div>
      <div class="note-list"></div>
    </div>
  </div>`;
}
function paintNoteBell(ring) {
  const wrap = document.querySelector(".note-wrap");
  if (!wrap) return;
  const user = getUser();
  if (!user) return;
  const rows = myNotes(user.email);
  const unread = rows.filter((n) => !n.read).length;
  const dot = wrap.querySelector(".note-dot");
  const btn = wrap.querySelector(".note-btn");
  const list = wrap.querySelector(".note-list");
  if (dot) {
    dot.hidden = !unread;
    dot.textContent = unread > 9 ? "9+" : String(unread);
  }
  btn?.classList.toggle("has-unread", !!unread);
  if (ring && unread) {
    wrap.classList.remove("is-ring");
    void wrap.offsetWidth;
    wrap.classList.add("is-ring");
    setTimeout(() => wrap.classList.remove("is-ring"), 1400);
  }
  if (list) {
    list.innerHTML = rows.length
      ? rows.slice(0, 16).map((n) => `
        <a class="note-item${n.read ? "" : " is-new"}" href="${escapeHtml(n.href)}" data-note-id="${n.id}">
          <span class="note-ico ${n.kind}">${iconSvg(n.kind === "cert" ? "badge" : n.kind === "live" || n.kind === "webinar" ? "wifi" : n.kind === "mentor" ? "users" : n.kind === "call" ? "headset" : n.kind === "course" ? "play" : n.kind === "ticket" ? "chat" : "bell")}</span>
          <span>
            <b>${escapeHtml(n.title)}</b>
            <small>${escapeHtml(n.body)}</small>
            <em>${escapeHtml(noteWhen(n.at))}</em>
          </span>
        </a>`).join("")
      : `<p class="note-empty">No notifications yet. Enroll, join a desk, or finish a classroom and they appear here.</p>`;
  }
}
function syncNotesFromAccount() {
  const u = getUser();
  if (!u) return;
  pushNote({ key: "welcome:" + u.email, kind: "welcome", title: "Welcome to Bizgarh", body: "Your dashboard, classrooms, and live desks are ready.", href: "/dashboard", silent: true });
  if (typeof ownedCourses === "function") {
    ownedCourses(u.email).forEach((x) => {
      pushNote({ key: "course:" + x.c.id, kind: "course", title: "Classroom unlocked", body: x.c.title + " is in My Learning.", href: "/course?id=" + encodeURIComponent(x.c.id), at: x.c.at, read: true, silent: true });
      if (x.stats?.cert || (typeof certFor === "function" && certFor(u.email, x.c.id))) {
        pushNote({ key: "cert:" + x.c.id, kind: "cert", title: "Certificate ready", body: x.c.title + " is ready to download.", href: "/certificate?course=" + encodeURIComponent(x.c.id), read: true, silent: true });
      }
    });
  }
  if (typeof myWebinars === "function") {
    myWebinars(u.email).forEach((row) => {
      const w = row.w;
      pushNote({ key: "webinar:" + w.id, kind: "webinar", title: "Webinar enrolled", body: w.title + " · " + (w.when || "See details"), href: webinarHref(w.id), read: true, silent: true });
      const start = typeof webinarStart === "function" ? webinarStart(w) : null;
      const soon = start && start.getTime() - Date.now() < 36 * 3600000 && start.getTime() > Date.now() - 3600000;
      if (w.status === "live") {
        pushNote({ key: "livenow:" + w.id, kind: "live", title: "Live now", body: w.title + " is in session. Join the room.", href: "/live-room?id=" + encodeURIComponent(w.id), silent: true });
      } else if (soon && w.status !== "ended") {
        pushNote({ key: "livesoon:" + w.id, kind: "live", title: "Live session soon", body: w.title + " starts " + (w.when || "soon") + ".", href: webinarHref(w.id), silent: true });
      }
    });
  }
  if (typeof myMentorships === "function") {
    myMentorships(u.email).forEach((p) => {
      pushNote({ key: "mentor:" + p.id, kind: "mentor", title: "Mentorship enrolled", body: p.title + " by " + p.by + ".", href: mentorHref(p.id), read: true, silent: true });
      if (mentorPhase(p) === "upcoming") {
        pushNote({ key: "mentorsoon:" + p.id, kind: "live", title: "First session coming up", body: p.title + " starts " + webinarDateLabel(p) + ".", href: mentorHref(p.id), silent: true });
      }
    });
  }
  paintNoteBell(false);
}
function upsertUser(user) {
  const list = readList(USERS_KEY);
  const norm = String(user?.email || "").trim().toLowerCase();
  const i = list.findIndex((x) => String(x?.email || "").trim().toLowerCase() === norm);
  const prev = i >= 0 ? list[i] : {};
  const row = {
    name: user.name || prev.name,
    email: user.email,
    created: prev.created || user.created || new Date().toISOString(),
    status: user.status || prev.status || "active",
    password: user.password || prev.password || "",
    referredBy: user.referredBy || prev.referredBy || "",
    invitedBy: user.invitedBy || prev.invitedBy || "",
    inviteCode: user.inviteCode || prev.inviteCode || "",
    providers: user.providers || prev.providers || [],
    emailVerified: user.emailVerified != null ? user.emailVerified : prev.emailVerified,
    providerId: user.providerId || prev.providerId || "",
    profile: { ...(prev.profile || {}), ...(user.profile || {}) }
  };
  if (i >= 0) list[i] = { ...prev, ...row };
  else list.push(row);
  writeList(USERS_KEY, list);
}

let AuthPending = null;
function socialProfiles() {
  try { return JSON.parse(localStorage.getItem(SOCIAL_PROFILES_KEY) || "{}"); } catch { return {}; }
}
function saveSocialProfile(provider, profile) {
  const all = socialProfiles();
  all[provider] = profile;
  localStorage.setItem(SOCIAL_PROFILES_KEY, JSON.stringify(all));
}
function findStudent(email) {
  if (!email) return null;
  return readList(USERS_KEY).find((u) => u.email.toLowerCase() === email.toLowerCase()) || null;
}
function authSocialHTML() {
  return `<div class="auth-social">
    <button type="button" class="auth-sbtn" data-social="google" aria-label="Continue with Google">${authIcon("google")}<span>Google</span></button>
    <button type="button" class="auth-sbtn" data-social="telegram" aria-label="Continue with Telegram">${authIcon("telegram")}<span>Telegram</span></button>
  </div>
  <p class="auth-or"><span>or</span></p>`;
}
function authIcon(kind) {
  if (kind === "google") return `<svg class="auth-sico" viewBox="0 0 24 24" aria-hidden="true"><path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/><path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/><path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/></svg>`;
  if (kind === "facebook") return `<svg class="auth-sico" viewBox="0 0 24 24" aria-hidden="true"><path fill="#1877F2" d="M24 12.07C24 5.4 18.63 0 12 0S0 5.4 0 12.07C0 18.1 4.39 23.09 10.13 24v-8.44H7.08v-3.49h3.05V9.41c0-3.02 1.8-4.7 4.54-4.7 1.32 0 2.7.24 2.7.24v2.97h-1.52c-1.5 0-1.96.93-1.96 1.89v2.27h3.34l-.53 3.49h-2.81V24C19.61 23.09 24 18.1 24 12.07z"/></svg>`;
  return `<svg class="auth-sico" viewBox="0 0 24 24" aria-hidden="true"><path fill="#229ED9" d="M12 0C5.37 0 0 5.37 0 12s5.37 12 12 12 12-5.37 12-12S18.63 0 12 0zm5.5 8.2l-1.65 7.78c-.12.55-.45.68-.9.42l-2.5-1.84-1.2 1.16c-.14.14-.25.25-.51.25l.18-2.54 4.63-4.18c.2-.18-.05-.28-.31-.1l-5.73 3.6-2.47-.77c-.54-.17-.55-.54.11-.8l9.66-3.72c.45-.16.84.11.7.74z"/></svg>`;
}
function referralBits(code) {
  const cookieRef = safeStorageGet("tradeshalaPendingRef") || "";
  const codeLooksLikeRef = code && (
    (typeof affiliates === "function" && affiliates().some((a) => a.code.toLowerCase() === code.toLowerCase())) ||
    staffList().some((s) => s.referralCode && s.referralCode.toLowerCase() === code.toLowerCase())
  );
  return cookieRef || (codeLooksLikeRef ? code : "");
}
function completeStudentSession(user, message) {
  if (isSuperAdminEmail(user.email)) user.status = "active";
  if (user.status === "pending") {
    toast("Account created. Wait for admin approval before login.");
    closeModals();
    return;
  }
  if (user.status === "blocked" || user.status === "suspended") {
    toast("This account is blocked");
    return;
  }
  setUser({
    name: user.name,
    email: user.email,
    password: user.password || "",
    referredBy: user.referredBy || "",
    providers: user.providers || []
  });
  upsertUser(user);
  try {
    if (typeof ensureCourseAccessGrants === "function") ensureCourseAccessGrants();
    else if (typeof rebuildEnrolledForCurrentUser === "function") rebuildEnrolledForCurrentUser();
  } catch { /* ignore */ }
  closeModals();
  toast(message || "Logged in");
  afterAuthArrive();
  // Second device: pull purchases/enrolls from shared KV after login.
  try {
    if (typeof hydrateMyEnrollsFromRemote === "function") {
      hydrateMyEnrollsFromRemote().then(() => {
        try { if (typeof afterAuthArrive === "function") afterAuthArrive(); } catch { /* ignore */ }
      }).catch(() => {});
    }
  } catch { /* ignore */ }
}

function pagePath() {
  return (location.pathname || "/").replace(/\.html$/i, "").replace(/\/$/, "") || "/";
}

function isAdminPage() {
  const p = pagePath();
  return p === "/admin" || p === "/control" || p === "/creator";
}

function isLiveRoomPage() {
  return pagePath() === "/live-room";
}

function adminHref(hash) {
  return "/control" + (hash ? (hash.charAt(0) === "#" ? hash : "#" + hash) : "");
}

let pendingAuthNext = null;
function runPendingAuthNext() {
  const fn = pendingAuthNext;
  pendingAuthNext = null;
  if (typeof fn !== "function" || !getUser()) return false;
  try { fn(); } catch { /* keep the desk usable */ }
  return true;
}

/* A Buy click waits for login at most 30 minutes; after that a later login in the same tab
   must not jump into checkout on its own. Old plain-id values (no timestamp) still work. */
const PENDING_BUY_KEY = "tradeshalaPendingBuy";
const PENDING_BUY_TTL_MS = 30 * 60 * 1000;

function setPendingBuy(id) {
  try { sessionStorage.setItem(PENDING_BUY_KEY, JSON.stringify({ id: String(id), at: Date.now() })); } catch { /* ignore */ }
}

function pendingBuyId() {
  const raw = safeSessionGet(PENDING_BUY_KEY);
  if (!raw) return "";
  let id = raw;
  let at = Date.now();
  if (raw.charAt(0) === "{") {
    try {
      const p = JSON.parse(raw);
      id = String(p && p.id || "");
      at = Number(p && p.at) || 0;
    } catch { id = ""; }
  }
  if (!id || Date.now() - at > PENDING_BUY_TTL_MS) {
    safeSessionRemove(PENDING_BUY_KEY);
    return "";
  }
  return id;
}

function afterAuthArrive() {
  const pending = pendingBuyId();
  if (pending) {
    pendingAuthNext = null;
    location.href = "/course?id=" + encodeURIComponent(pending);
    return;
  }
  const pendingWeb = safeSessionGet("tradeshalaPendingWebinar");
  if (pendingWeb) {
    pendingAuthNext = null;
    location.href = "/webinar?id=" + encodeURIComponent(pendingWeb);
    return;
  }
  const pendingMentor = safeSessionGet("tradeshalaPendingMentor");
  if (pendingMentor) {
    pendingAuthNext = null;
    location.href = "/program?id=" + encodeURIComponent(pendingMentor);
    return;
  }
  const pendingCall = safeSessionGet("tradeshalaPendingMentorCall");
  if (pendingCall) {
    pendingAuthNext = null;
    const here = new URLSearchParams(location.search).get("id");
    if (pagePath() === "/program" && here === pendingCall) consumePendingMentorCall();
    else location.href = "/program?id=" + encodeURIComponent(pendingCall);
    return;
  }
  const pendingIns = safeSessionGet("tradeshalaPendingInstructorCall");
  if (pendingIns) {
    pendingAuthNext = null;
    const here = instructorSlugFromLocation();
    const slug = (typeof instructorSlug === "function" ? instructorSlug(pendingIns) : "") || pendingIns;
    if (pagePath() === "/instructor" && (here === pendingIns || here === slug)) consumePendingInstructorCall();
    else location.href = typeof instructorHref === "function" ? instructorHref(pendingIns) : "/instructor?id=" + encodeURIComponent(pendingIns);
    return;
  }
  if (safeSessionGet("tradeshalaPendingReview")) {
    pendingAuthNext = null;
    consumePendingReview();
    return;
  }
  if (safeSessionGet("tradeshalaPendingCallForm")) {
    pendingAuthNext = null;
    consumePendingCallForm();
    return;
  }
  if (isAdminPage()) {
    pendingAuthNext = null;
    if (typeof AdminCore !== "undefined" && typeof showAdmin === "function") {
      try {
        if (AdminCore.session() || AdminCore.adoptPublicUser()) showAdmin();
      } catch (e) { /* keep the login card visible */ }
    }
    return;
  }
  if (pagePath() === "/dashboard") {
    if (typeof bindChrome === "function") {
      const mountH = document.getElementById("site-header");
      const mountF = document.getElementById("site-footer");
      if (mountH) mountH.innerHTML = headerHTML();
      if (mountF) mountF.innerHTML = footerHTML();
      bindChrome();
    }
    if (typeof renderDashboard === "function") renderDashboard();
    maybeShowPhonePrompt();
    runPendingAuthNext();
    return;
  }
  if (isLiveRoomPage()) {
    runPendingAuthNext();
    if (typeof renderLiveRoom === "function") renderLiveRoom();
    return;
  }
  if (runPendingAuthNext()) return;
  if (pagePath() !== "/" && pagePath() !== "/index") return;
  location.href = "/dashboard";
}

function homeHref() {
  return "/";
}

function userInitials(name) {
  const parts = String(name || "").trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "BG";
  const a = parts[0][0] || "B";
  const b = parts.length > 1 ? (parts[parts.length - 1][0] || "") : (parts[0][1] || "");
  return (a + b).toUpperCase();
}

function learnerPhotoUrl(userOrEmail) {
  const email = typeof userOrEmail === "string"
    ? userOrEmail
    : (userOrEmail && userOrEmail.email) || "";
  const session = getUser();
  if (session && session.photo) {
    if (!email || String(session.email || "").toLowerCase() === String(email).toLowerCase()) {
      return String(session.photo);
    }
  }
  const row = email && typeof findStudent === "function" ? findStudent(email) : null;
  return String((row && (row.profile?.photo || row.photo)) || "");
}

function saveLearnerPhoto(dataUrl) {
  const user = getUser();
  if (!user || !dataUrl) return false;
  const row = (typeof findStudent === "function" ? findStudent(user.email) : null) || user;
  const profile = { ...(row.profile || {}), photo: dataUrl };
  upsertUser({ ...row, email: user.email, name: row.name || user.name, profile });
  setUser({ ...user, photo: dataUrl });
  return true;
}

function readProfilePhotoFile(file) {
  return new Promise((resolve, reject) => {
    if (!file || !String(file.type || "").startsWith("image/")) {
      reject(new Error("Pick an image file"));
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      reject(new Error("Image is too large (max 8 MB)"));
      return;
    }
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const max = 320;
      let w = img.naturalWidth || img.width || 1;
      let h = img.naturalHeight || img.height || 1;
      const scale = Math.min(1, max / Math.max(w, h));
      w = Math.max(1, Math.round(w * scale));
      h = Math.max(1, Math.round(h * scale));
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      ctx.drawImage(img, 0, 0, w, h);
      URL.revokeObjectURL(url);
      let out = canvas.toDataURL("image/jpeg", 0.82);
      if (out.length > 180000) out = canvas.toDataURL("image/jpeg", 0.7);
      resolve(out);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Could not read image"));
    };
    img.src = url;
  });
}

function paintHeaderAvatar() {
  const btn = document.querySelector(".hdr-avatar.acct-btn");
  if (!btn) return;
  const user = getUser();
  if (!user) return;
  const photo = learnerPhotoUrl(user);
  const first = escapeHtml(String(user.name || "").split(" ")[0] || "Account");
  btn.setAttribute("aria-label", first);
  if (photo) {
    btn.classList.add("has-photo");
    btn.innerHTML = `<img src="${escapeHtml(photo)}" alt="">`;
  } else {
    btn.classList.remove("has-photo");
    btn.textContent = userInitials(user.name);
  }
}

function profileDpButtonHTML(photo) {
  if (photo) {
    return `<button type="button" class="profile-dp-btn has-photo" id="profileDpBtn" aria-label="Change profile photo">
      <img src="${escapeHtml(photo)}" alt="">
      <span class="profile-dp-change">Change</span>
    </button>`;
  }
  return `<button type="button" class="profile-dp-btn" id="profileDpBtn" aria-label="Upload profile photo">
    <span class="profile-dp-ph" aria-hidden="true">
      <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="5" width="18" height="14" rx="3"/><circle cx="12" cy="12" r="3.2"/><path d="M8 5l1.2-1.5h5.6L16 5"/></svg>
      <span>Add photo</span>
    </span>
  </button>`;
}
let __otpResendTimer = null;
let __otpResendUntil = 0;
let __otpSending = false;
let __otpVerifying = false;

function isValidAuthEmail(email) {
  const clean = String(email || "").trim().toLowerCase();
  return Boolean(clean && clean.length <= 254 && /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]{2,}$/.test(clean));
}
function otpDigits() {
  return [...document.querySelectorAll("#otpInputs input")].map((i) => i.value).join("");
}
function clearOtpInputs() {
  document.querySelectorAll("#otpInputs input").forEach((i) => { i.value = ""; });
}
function setAuthStatus(id, msg, isError) {
  const el = typeof id === "string" ? document.getElementById(id) : id;
  if (!el) return;
  if (!msg) {
    el.textContent = "";
    el.className = "auth-status hidden";
    return;
  }
  el.textContent = msg;
  el.className = "auth-status " + (isError ? "is-error" : "is-info");
  document.getElementById("toast")?.classList.remove("show");
}
function clearAllAuthStatuses() {
  ["loginStatus", "emailOtpLoginStatus", "signupStatus", "forgotStatus", "otpResetStatus"].forEach((id) => setAuthStatus(id, "", false));
}
function submitFormSafe(form) {
  if (!form) return;
  if (typeof form.requestSubmit === "function") {
    try {
      form.requestSubmit();
      return;
    } catch { /* fall back below */ }
  }
  form.dispatchEvent(new Event("submit", { cancelable: true, bubbles: true }));
}
function setOtpStatus(msg, isError) {
  const el = document.getElementById("otpStatus");
  if (!el) return;
  if (!msg) {
    el.textContent = "";
    el.className = "otp-status hidden";
    return;
  }
  el.textContent = msg;
  el.className = "otp-status " + (isError ? "is-error" : "is-info");
  document.getElementById("toast")?.classList.remove("show");
}
async function syncLocalPasswordToServer(user, passwordOverride) {
  const email = normEmail(user?.email || "");
  if (!isValidAuthEmail(email)) return false;
  const syncKey = "tradeshalaAuthSynced:" + email;
  if (safeStorageGet(syncKey) === "1") return true;
  const localRow = typeof findStudent === "function" ? findStudent(email) : null;
  const password = String(passwordOverride || user?.password || localRow?.password || "");
  if (password.length < 4) return false;
  try {
    const res = await fetch("/api/auth/migrate-local", {
      method: "POST",
      credentials: "same-origin",
      keepalive: true,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email,
        password,
        name: String(user?.name || localRow?.name || "").trim(),
        phone: String(user?.profile?.phone || localRow?.profile?.phone || "").trim()
      })
    });
    if (res.status === 201 || res.status === 200 || res.status === 409) {
      safeStorageSet(syncKey, "1");
      return true;
    }
  } catch { /* retry on a later boot */ }
  return false;
}
function maybeMigrateLocalPasswordAccount() {
  const seen = new Set();
  const candidates = [];
  const u = getUser();
  if (u?.email) candidates.push(u);
  try {
    readList(USERS_KEY).forEach((row) => {
      if (row && row.email) candidates.push(row);
    });
  } catch { /* ignore */ }
  candidates.forEach((row) => {
    const email = normEmail(row.email);
    if (!isValidAuthEmail(email) || seen.has(email)) return;
    seen.add(email);
    if (row.demo || email.endsWith("@bizgarh.in")) return;
    if (typeof isDemoMentorEmail === "function" && isDemoMentorEmail(email)) return;
    if (typeof AdminCore !== "undefined" && typeof AdminCore.isDemoLearnerEmail === "function" && AdminCore.isDemoLearnerEmail(email)) return;
    const localRow = typeof findStudent === "function" ? findStudent(email) : null;
    const pass = String(row.password || localRow?.password || "");
    if (pass.length >= 4) {
      syncLocalPasswordToServer(row, pass).catch(() => {});
    }
  });
}
async function registerServerAuthAccount(user) {
  const email = normEmail(user?.email || "");
  const password = String(user?.password || "");
  if (!isValidAuthEmail(email) || password.length < 4) return { ok: false, status: 400, data: {} };
  try {
    const res = await fetch("/api/auth/register", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email,
        password,
        name: String(user?.name || "").trim(),
        phone: String(user?.profile?.phone || "").trim(),
        emailVerified: Boolean(user?.emailVerified)
      })
    });
    const data = await res.json().catch(() => ({}));
    if (res.status === 201 || res.status === 200) {
      safeStorageSet("tradeshalaAuthSynced:" + email, "1");
      return { ok: true, status: res.status, data };
    }
    return { ok: false, status: res.status, data };
  } catch {
    return { ok: false, status: 0, data: {} };
  }
}
function stopOtpResendTimer() {
  if (__otpResendTimer) {
    clearInterval(__otpResendTimer);
    __otpResendTimer = null;
  }
  __otpResendUntil = 0;
}
function renderOtpResendButton() {
  const btn = document.getElementById("otpResend");
  if (!btn) return;
  const remaining = Math.ceil((__otpResendUntil - Date.now()) / 1000);
  if (remaining > 0) {
    btn.disabled = true;
    btn.textContent = `Resend code in ${remaining}s`;
  } else {
    stopOtpResendTimer();
    btn.disabled = false;
    btn.textContent = "Resend code";
  }
}
function startOtpResendTimer(seconds) {
  stopOtpResendTimer();
  const secs = Math.max(1, Number(seconds) || 45);
  __otpResendUntil = Date.now() + secs * 1000;
  renderOtpResendButton();
  __otpResendTimer = setInterval(renderOtpResendButton, 500);
}
async function requestEmailOtp(email, purpose, opts = {}) {
  const cleanEmail = String(email || "").trim().toLowerCase();
  const statusEl = opts.statusEl || null;
  if (!isValidAuthEmail(cleanEmail)) {
    const errMsg = "Please enter a valid email address.";
    if (statusEl) setAuthStatus(statusEl, errMsg, true);
    else toast(errMsg);
    return false;
  }
  if (__otpSending) return false;
  __otpSending = true;

  const triggerBtn = opts.triggerBtn || null;
  const origLabel = triggerBtn ? triggerBtn.textContent : "";
  if (triggerBtn) {
    triggerBtn.disabled = true;
    triggerBtn.textContent = opts.isResend ? "Sending…" : "Sending code…";
  }
  if (opts.isResend) setOtpStatus("Sending a new 6-digit code…", false);
  else if (statusEl) setAuthStatus(statusEl, "Sending verification code…", false);

  try {
    safeSessionRemove("tradeshalaEmailOtp");
    const res = await fetch("/api/auth/send-otp", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: cleanEmail,
        purpose: purpose || "signup",
        name: opts.name || ""
      })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) {
      if (data.retryAfterSeconds && Number(data.retryAfterSeconds) > 0) {
        startOtpResendTimer(Number(data.retryAfterSeconds));
      }
      const errMsg = data.error || "Could not send verification email right now. Please try again shortly or continue with Google.";
      if (opts.isResend) setOtpStatus(errMsg, true);
      else if (statusEl) setAuthStatus(statusEl, errMsg, true);
      else toast(errMsg);
      return false;
    }

    if (statusEl) setAuthStatus(statusEl, "", false);
    const labelEl = document.getElementById("otpEmailLabel");
    if (labelEl) labelEl.textContent = cleanEmail;
    document.getElementById("otpStepCode")?.classList.remove("hidden");
    document.getElementById("otpStepReset")?.classList.add("hidden");
    clearOtpInputs();
    if (!opts.isResend) openModal("otpModal");
    setOtpStatus(opts.isResend ? `New 6-digit code sent to ${cleanEmail}.` : `We sent a 6-digit code to ${cleanEmail}.`, false);
    startOtpResendTimer(data.cooldownSeconds || 45);
    setTimeout(() => document.querySelector("#otpInputs input")?.focus(), 80);
    return true;
  } catch {
    const errMsg = "Could not reach verification server. Please check your connection and try again.";
    if (opts.isResend) setOtpStatus(errMsg, true);
    else if (statusEl) setAuthStatus(statusEl, errMsg, true);
    else toast(errMsg);
    return false;
  } finally {
    __otpSending = false;
    if (triggerBtn) {
      if (triggerBtn.id === "otpResend") {
        renderOtpResendButton();
      } else {
        triggerBtn.disabled = false;
        triggerBtn.textContent = origLabel;
      }
    }
  }
}
async function verifyOtpCode() {
  const email = (AuthPending?.email || AuthPending?.user?.email || document.getElementById("otpEmailLabel")?.textContent || "").trim().toLowerCase();
  const purpose = AuthPending?.kind || "signup";
  const typed = otpDigits();
  if (!email) {
    setOtpStatus("Session expired. Please start again.", true);
    return false;
  }
  if (!/^\d{6}$/.test(typed)) {
    setOtpStatus("Enter all 6 digits from the email.", true);
    return false;
  }
  if (__otpVerifying) return false;
  __otpVerifying = true;

  const submitBtn = document.getElementById("otpSubmitBtn");
  const origLabel = submitBtn ? submitBtn.textContent : "";
  if (submitBtn) {
    submitBtn.disabled = true;
    submitBtn.textContent = "Verifying…";
  }
  setOtpStatus("Verifying code…", false);

  try {
    const res = await fetch("/api/auth/verify-otp", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, code: typed, purpose })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok || !data.verified) {
      const errMsg = data.error || "Incorrect or expired verification code.";
      setOtpStatus(errMsg, true);
      clearOtpInputs();
      setTimeout(() => document.querySelector("#otpInputs input")?.focus(), 40);
      return false;
    }
    if (data.resetToken && AuthPending) {
      AuthPending.resetToken = String(data.resetToken);
    }
    stopOtpResendTimer();
    setOtpStatus("", false);
    return true;
  } catch {
    const errMsg = "Could not verify code right now. Please try again.";
    setOtpStatus(errMsg, true);
    return false;
  } finally {
    __otpVerifying = false;
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.textContent = origLabel;
    }
  }
}

const OAUTH_NEXT_KEY = "tradeshalaOAuthNext";
function rememberAuthReturn() {
  try {
    sessionStorage.setItem(OAUTH_NEXT_KEY, location.pathname + location.search + location.hash);
  } catch { /* ignore */ }
}
function takeAuthReturn() {
  try {
    const raw = sessionStorage.getItem(OAUTH_NEXT_KEY) || "";
    sessionStorage.removeItem(OAUTH_NEXT_KEY);
    if (!raw.startsWith("/") || raw.startsWith("//")) return "";
    if (/oauth_ticket|oauth_error/.test(raw)) return "";
    return raw;
  } catch { return ""; }
}

function startSocial(provider) {
  if (provider === "facebook") {
    toast("Facebook login is not available. Use Google or Telegram.");
    return;
  }
  rememberAuthReturn();
  const next = currentPageName();
  window.BizgarhLoader?.show?.();
  location.href = "/auth/" + encodeURIComponent(provider) + "?next=" + encodeURIComponent(next);
}

function oauthUser(row) {
  if (!row) return null;
  const providers = Array.isArray(row.providers) ? row.providers : (row.providers ? [row.providers] : []);
  return {
    name: row.name,
    email: row.email,
    password: "",
    providers,
    providerId: row.providerId || "",
    emailVerified: true,
    status: row.status || "active",
    created: row.created,
    referredBy: row.referredBy || ""
  };
}

async function consumeOAuth() {
  const params = new URLSearchParams(location.search);
  const err = params.get("oauth_error");
  const ticket = params.get("oauth_ticket");
  const dest = takeAuthReturn();
  const stripTo = dest || prettyPath();
  if (err) {
    toast(err.replace(/\+/g, " "));
    history.replaceState({}, "", stripTo);
  }
  if (!ticket) return false;
  history.replaceState({}, "", stripTo);
  try {
    const res = await fetch("/api/auth/ticket/" + encodeURIComponent(ticket), { credentials: "same-origin" });
    const data = await res.json();
    const user = oauthUser(data.user);
    if (!user) {
      toast(data.error || "OAuth login failed");
      return true;
    }
    let otherPage = false;
    try {
      otherPage = dest && new URL(dest, location.origin).pathname !== location.pathname;
    } catch { otherPage = false; }
    if (otherPage) {
      setUser({
        name: user.name,
        email: user.email,
        password: user.password || "",
        referredBy: user.referredBy || "",
        providers: user.providers || []
      });
      upsertUser(user);
      try {
        if (typeof ensureCourseAccessGrants === "function") ensureCourseAccessGrants();
        else if (typeof rebuildEnrolledForCurrentUser === "function") rebuildEnrolledForCurrentUser();
      } catch { /* ignore */ }
      closeModals();
      location.replace(dest);
      return true;
    }
    completeStudentSession(user, "Logged in with " + (data.provider || providersLabel(user)));
    return true;
  } catch {
    toast("Login could not finish. Try again.");
    return true;
  }
}
function providersLabel(user) {
  return (user.providers && user.providers[0]) || "OAuth";
}
async function restoreOAuthSession() {
  if (getUser()) return;
  if (!/(?:^|;\s*)(bg_session|oauth_session)=/.test(document.cookie || "")) return;
  try {
    const signal = (typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function")
      ? AbortSignal.timeout(800)
      : undefined;
    const res = await fetch("/api/me", { credentials: "same-origin", signal });
    if (!res.ok) return;
    const type = res.headers.get("content-type") || "";
    if (!type.includes("application/json")) return;
    const data = await res.json();
    const user = oauthUser(data.user);
    if (!user) return;
    setUser({ name: user.name, email: user.email, password: "", referredBy: user.referredBy || "", providers: user.providers || [] });
    upsertUser(user);
    try {
      if (typeof ensureCourseAccessGrants === "function") ensureCourseAccessGrants();
      else if (typeof rebuildEnrolledForCurrentUser === "function") rebuildEnrolledForCurrentUser();
    } catch { /* ignore */ }
    afterAuthArrive();
  } catch { /* no session API on this host */ }
}

function finishSocial(provider, profile) {
  const st = typeof platformSettings === "function" ? platformSettings() : { publicSignup: true };
  let email = (profile.email || "").trim().toLowerCase();
  const name = (profile.name || "").trim();
  let providerId = profile.id || email;
  if (provider === "telegram") {
    const handle = (profile.username || profile.id || "").replace(/^@/, "").trim().toLowerCase();
    if (!handle) { toast("Enter your Telegram username"); return; }
    email = handle + "@telegram.user";
    providerId = handle;
    profile = { ...profile, email, id: handle, username: handle };
  }
  if (!email || !name) { toast("Name and account are required"); return; }
  if (provider === "google" && !email.endsWith("@gmail.com")) {
    toast("Google login needs a Gmail address");
    return;
  }
  saveSocialProfile(provider, { ...profile, email, name, id: providerId });
  const existing = findStudent(email);
  if (existing) {
    const providers = Array.from(new Set([...(existing.providers || []), provider]));
    completeStudentSession({ ...existing, providers, providerId, emailVerified: true }, "Logged in");
    return;
  }
  if (!st.publicSignup && !st.inviteOnly) {
    toast("Public registration is closed. Login if you already have an account.");
    return;
  }
  const code = (document.querySelector("#signupForm [name=code]")?.value || "").trim();
  if (st.inviteOnly || !st.publicSignup) {
    const invite = typeof invites === "function" ? invites().find((i) => i.code.toLowerCase() === code.toLowerCase() && !i.used) : null;
    if (!invite) { toast("A valid invite code is required on the signup form first"); return; }
  }
  const pendingRef = pendingRefSafe(referralBits(code), email);
  const user = {
    name,
    email,
    password: "",
    providers: [provider],
    providerId,
    emailVerified: provider !== "google",
    referredBy: pendingRef,
    referredAt: pendingRef ? new Date().toISOString() : "",
    referralSource: "social_" + provider,
    status: st.requireApproval ? "pending" : "active",
    created: new Date().toISOString()
  };
  if (provider === "google") {
    AuthPending = { kind: "google", email, user };
    requestEmailOtp(email, "google", { name });
    return;
  }
  completeStudentSession(user, "Welcome to Bizgarh");
}
function pendingRefSafe(pendingRef, email) {
  const selfStaff = staffList().find((s) => s.email === email);
  if (selfStaff && pendingRef && selfStaff.referralCode && selfStaff.referralCode.toLowerCase() === pendingRef.toLowerCase()) return "";
  const existing = findStudent(email);
  if (existing?.referredBy) return existing.referredBy;
  return pendingRef;
}

function logEnroll(courseId, opts = {}) {
  const u = getUser();
  if (!u) return;
  const mail = normEmail(u.email);
  if (typeof isTestAccessEmail === "function" && isTestAccessEmail(mail)) return;
  const paidSale = opts && opts.paidSale && typeof opts.paidSale === "object" ? opts.paidSale : null;
  const list = readList(ALL_ENROLL_KEY);
  const alreadyLocal = list.some((x) => normEmail(x.email) === mail && String(x.courseId) === String(courseId));
  const enrollPhone = learnerSavedPhone(u);
  if (!alreadyLocal) {
    list.push({
      name: u.name,
      email: mail || u.email,
      courseId,
      phone: enrollPhone || undefined,
      at: new Date().toISOString()
    });
    writeList(ALL_ENROLL_KEY, list);
  } else if (!paidSale) {
    return;
  }
  const course = allCourses().find((c) => c.id === courseId);
  if (course && !alreadyLocal && typeof creditReferral === "function") creditReferral(u, course);
  // Grant-all auto-unlocks are enroll-ledger only — skip fake PAID purchase rows.
  // Genuine Razorpay checkouts (paidSale) ALWAYS record, even for sub-admin / owner accounts.
  if (!paidSale && typeof isCourseAccessGrantAllEmail === "function" && isCourseAccessGrantAllEmail(mail)) {
    if (typeof scheduleCommercePush === "function") {
      try {
        const headers = typeof catalogStaffHeaders === "function" ? catalogStaffHeaders() : {};
        if (headers["X-Staff-Email"]) scheduleCommercePush();
      } catch { /* ignore */ }
    }
    return;
  }
  if (typeof commerceOnEnroll === "function") {
    commerceOnEnroll(u, courseId);
  } else if (typeof pushCommerceSaleBeacon === "function" && course) {
    // Public pages (/course) do not load admin-core.js — always mirror PAID sale to commerce:v1 KV.
    const share = typeof creatorShareFor === "function" ? creatorShareFor(course) : null;
    const creatorEmail = (paidSale && paidSale.creatorEmail) || share?.creatorEmail || (typeof ownerEmailOf === "function" ? ownerEmailOf(course) : "") || "";
    const amount = Number(paidSale?.amount != null ? paidSale.amount : (course.price || 0));
    if (paidSale?.recorded) {
      try { bumpLearnerCountLocal(courseId, mail); } catch { /* ignore */ }
      try { hydrateLearnerCountsFromRemote(); } catch { /* ignore */ }
    } else {
      pushCommerceSaleBeacon({
        email: mail || u.email,
        name: u.name || "",
        phone: learnerSavedPhone(u),
        courseId,
        amount,
        net: amount,
        creatorEmail,
        referralCode: paidSale?.referralCode || u.referredBy || "",
        creatorId: paidSale?.creatorId || "",
        source: paidSale ? "razorpay" : (creatorEmail ? "course_owner" : "checkout"),
        tx: paidSale?.paymentId || paidSale?.tx || "",
        at: new Date().toISOString()
      }).catch(() => {});
    }
    try {
      window.dispatchEvent(new CustomEvent("bizgarh:commerce", { detail: { courseId, email: mail } }));
    } catch { /* ignore */ }
  }
  sendWelcomeMail(courseId);
}

function mailEndpoint(path) {
  return /(?:^|\.)bizgarh\.com$/i.test(location.hostname)
    ? path
    : "https://bizgarh.com" + path;
}

function creatorShareFor(course) {
  // Any course with an owner (sub-admin upload or seed edit) — not Rehan/slingshot-only.
  const ownerEmail = typeof ownerEmailOf === "function" ? ownerEmailOf(course) : "";
  if (!ownerEmail) return null;
  const staff = (typeof staffList === "function" ? staffList() : []).find((s) => String(s.email || "").toLowerCase() === String(ownerEmail).toLowerCase());
  const rule = staff?.commission || { type: "percent", newSale: 20 };
  const courseRule = (rule.courses || []).find((x) => x.courseId === course.id);
  const shareType = courseRule?.type || rule.type || "percent";
  const shareRate = courseRule ? Number(courseRule.value) : Number(rule.newSale || 20);
  return {
    creatorEmail: ownerEmail,
    creatorName: staff?.name || course.instructor || "",
    shareType,
    shareRate
  };
}

function pingCreatorDigest() {
  // Only signed-in visitors nudge the day-close flush (server also runs it once a day max).
  if (typeof getUser !== "function" || !getUser()) return;
  const key = "tradeshalaDigestPing";
  const last = safeStorageGet(key) || "";
  const now = Date.now();
  if (last && now - Number(last) < 6 * 60 * 60 * 1000) return;
  fetch(mailEndpoint("/api/digest"), { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" })
    .then(() => safeStorageSet(key, String(now)))
    .catch(() => {});
}

function sendWelcomeMail(courseId) {
  const u = getUser();
  const course = allCourses().find((c) => c.id === courseId);
  if (!u?.email || !course) return;
  if (typeof isTestAccessEmail === "function" && isTestAccessEmail(u.email)) return;
  const key = "tradeshalaWelcome:" + String(u.email).toLowerCase() + ":" + courseId;
  if (safeStorageGet(key) === "1") return;
  const share = creatorShareFor(course);
  const amount = Number(course.price || 0);
  fetch(mailEndpoint("/api/welcome"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name: u.name,
      email: u.email,
      phone: learnerSavedPhone(u),
      courseId: course.id,
      title: course.title,
      instructor: course.instructor,
      hours: course.hours,
      lessons: course.lessons,
      amount,
      ...(share || {})
    })
  }).then((r) => {
    if (r.ok) localStorage.setItem(key, "1");
  }).catch(() => {});
}

function extraCourses() { return readList(EXTRA_COURSES_KEY); }
function hiddenCourseIds() { return readList(HIDDEN_COURSES_KEY); }
function courseEdits() {
  try { return JSON.parse(localStorage.getItem(COURSE_EDITS_KEY) || "{}"); } catch { return {}; }
}
function setCourseEdits(map) { return saveJson(COURSE_EDITS_KEY, map); }

/** Shared KV catalog mirror (control writes → public reads). */
const CATALOG_API = "/api/catalog/courses";
const CATALOG_CACHE_KEY = "tradeshalaCatalogRemoteCache";
let __catalogRemote = null;
let __catalogPushTimer = null;
let __catalogHydrated = false;

function emptyRemoteCatalog() {
  return {
    version: 1,
    updatedAt: null,
    updatedBy: "",
    edits: {},
    extras: [],
    hidden: [],
    videos: {},
    syllabus: {},
    rooms: {}
  };
}

function getRemoteCatalog() {
  if (__catalogRemote) return __catalogRemote;
  try {
    const cached = JSON.parse(localStorage.getItem(CATALOG_CACHE_KEY) || "null");
    if (cached && typeof cached === "object") {
      __catalogRemote = {
        version: cached.version || 1,
        updatedAt: cached.updatedAt || null,
        updatedBy: cached.updatedBy || "",
        edits: cached.edits && typeof cached.edits === "object" ? cached.edits : {},
        extras: Array.isArray(cached.extras) ? cached.extras : [],
        hidden: Array.isArray(cached.hidden) ? cached.hidden : [],
        videos: cached.videos && typeof cached.videos === "object" ? cached.videos : {},
        syllabus: cached.syllabus && typeof cached.syllabus === "object" ? cached.syllabus : {},
        rooms: cached.rooms && typeof cached.rooms === "object" ? cached.rooms : {}
      };
      return __catalogRemote;
    }
  } catch { /* ignore */ }
  return emptyRemoteCatalog();
}

function setRemoteCatalog(doc) {
  const next = {
    version: doc?.version || 1,
    updatedAt: doc?.updatedAt || null,
    updatedBy: doc?.updatedBy || "",
    edits: doc?.edits && typeof doc.edits === "object" ? doc.edits : {},
    extras: Array.isArray(doc?.extras) ? doc.extras : [],
    hidden: Array.isArray(doc?.hidden) ? doc.hidden : [],
    videos: doc?.videos && typeof doc.videos === "object" ? doc.videos : {},
    syllabus: doc?.syllabus && typeof doc.syllabus === "object" ? doc.syllabus : {},
    rooms: doc?.rooms && typeof doc.rooms === "object" ? doc.rooms : {}
  };
  __catalogRemote = next;
  try { localStorage.setItem(CATALOG_CACHE_KEY, JSON.stringify(next)); } catch { /* ignore */ }
  return next;
}

function mergedCourseEdits() {
  const remote = getRemoteCatalog().edits || {};
  const local = courseEdits();
  return { ...remote, ...local };
}

function mergedHiddenCourseIds() {
  const remote = (getRemoteCatalog().hidden || []).map(String);
  // Public site: after KV hydrate, remote hidden is authoritative. Stale local
  // hides (from an older soft-delete on this browser) must not blank /courses
  // while control shows the same course Live.
  if (__catalogHydrated && typeof isAdminPage === "function" && !isAdminPage()) {
    return remote;
  }
  const local = hiddenCourseIds();
  return Array.from(new Set([].concat(remote, local).map(String)));
}

/** True when a merged course row should appear on the public catalog. */
function isCoursePubliclyListed(c) {
  if (!c || c.deleted) return false;
  if (c.unpublished || c.status === "unlisted") return false;
  return true;
}

function remoteExtraCourses() {
  const seedIds = seedCourseIds();
  return (getRemoteCatalog().extras || []).filter((c) => {
    if (!c || c.deleted) return false;
    if (isRetiredPublicCourseId(c.id)) return false;
    if (seedIds.has(c.id)) return false;
    // Only hide keep-title shadows while the seed course is still alive.
    if (shadowsAliveKeepCourse(c)) return false;
    return true;
  });
}

function catalogStaffHeaders() {
  try {
    if (typeof AdminCore !== "undefined" && AdminCore.session) {
      const s = AdminCore.session();
      if (s?.email) {
        return {
          "Content-Type": "application/json",
          "X-Staff-Email": s.email,
          "X-Staff-Role": s.role || (AdminCore.isOwner && AdminCore.isOwner() ? "owner" : "subadmin"),
          "X-Staff-Creator": s.creatorEnabled ? "1" : "0"
        };
      }
    }
  } catch { /* ignore */ }
  try {
    const raw = localStorage.getItem(STAFF_SESSION_KEY);
    const s = raw ? JSON.parse(raw) : null;
    if (s?.email) {
      return {
        "Content-Type": "application/json",
        "X-Staff-Email": s.email,
        "X-Staff-Role": s.role || "subadmin",
        "X-Staff-Creator": s.creatorEnabled ? "1" : "0"
      };
    }
  } catch { /* ignore */ }
  return { "Content-Type": "application/json" };
}

function buildCatalogPushPayload() {
  // Per-course richer-wins merge: authored local (Intro / Lesson 2–4, PDFs, Vdo)
  // beats placeholder DEFAULT; richer remote is preserved when this tab only has defaults.
  const remote = getRemoteCatalog();
  const remoteVideos = sanitizeVideosMapForRemote(remote.videos || {});
  const localVideos = sanitizeVideosMapForRemote(courseVideosMap());
  const remoteSy = sanitizeSyllabusMapForRemote(remote.syllabus || {});
  const localSy = sanitizeSyllabusMapForRemote(courseSyllabusMap());
  const videoIds = new Set([...Object.keys(remoteVideos), ...Object.keys(localVideos)]);
  const videos = {};
  videoIds.forEach((id) => {
    const picked = pickRicherCourseVideos(localVideos[id], remoteVideos[id]);
    if (Array.isArray(picked)) videos[id] = picked;
  });
  const syIds = new Set([...Object.keys(remoteSy), ...Object.keys(localSy)]);
  const syllabus = {};
  syIds.forEach((id) => {
    const picked = pickRicherCourseSyllabus(localSy[id], remoteSy[id]);
    if (picked && Array.isArray(picked.sections)) syllabus[id] = picked;
  });
  const remoteRooms = remote.rooms && typeof remote.rooms === "object" ? remote.rooms : {};
  const localRooms = courseRoomsMap();
  const roomIds = new Set([...Object.keys(remoteRooms), ...Object.keys(localRooms), ...Object.keys(COURSE_ROOM_SEEDS)]);
  const rooms = {};
  roomIds.forEach((id) => {
    const local = localRooms[id];
    const rem = remoteRooms[id];
    const seed = COURSE_ROOM_SEEDS[id];
    if (local && typeof local === "object") rooms[id] = normalizeCourseRoomsRow(local, local.open);
    else if (rem && typeof rem === "object") rooms[id] = normalizeCourseRoomsRow(rem, rem.open);
    else if (seed) rooms[id] = normalizeCourseRoomsRow(seed, seed.open === true);
  });
  return {
    edits: courseEdits(),
    extras: extraCourses(),
    hidden: hiddenCourseIds(),
    videos,
    syllabus,
    rooms
  };
}

function catalogHasCurriculum(doc) {
  const videos = doc?.videos && typeof doc.videos === "object" ? doc.videos : {};
  const syllabus = doc?.syllabus && typeof doc.syllabus === "object" ? doc.syllabus : {};
  return Object.keys(videos).some((id) => Array.isArray(videos[id]) && videos[id].length)
    || Object.keys(syllabus).some((id) => Array.isArray(syllabus[id]?.sections) && syllabus[id].sections.length);
}

function catalogHasAuthoredCurriculum(doc) {
  const videos = doc?.videos && typeof doc.videos === "object" ? doc.videos : {};
  const syllabus = doc?.syllabus && typeof doc.syllabus === "object" ? doc.syllabus : {};
  return Object.keys(videos).some((id) => curriculumVideosScore(videos[id]) > 1)
    || Object.keys(syllabus).some((id) => curriculumSyllabusScore(syllabus[id]) > 1);
}

function localHasCurriculumPayload(payload) {
  return catalogHasCurriculum(payload || buildCatalogPushPayload());
}

async function pushCatalogRemote(opts) {
  const silent = !opts || opts.silent !== false;
  if (__catalogPushTimer) {
    clearTimeout(__catalogPushTimer);
    __catalogPushTimer = null;
  }
  const headers = catalogStaffHeaders();
  if (!headers["X-Staff-Email"]) {
    if (!silent) console.warn("[catalog] skip push — no staff session");
    return { ok: false, skipped: "no_staff" };
  }
  try {
    const res = await fetch(CATALOG_API, {
      method: "PUT",
      headers,
      credentials: "same-origin",
      body: JSON.stringify(buildCatalogPushPayload())
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) {
      if (!silent) console.warn("[catalog] push failed", data?.error || res.status);
      return { ok: false, error: data?.error || String(res.status) };
    }
    setRemoteCatalog(data);
    return { ok: true, data };
  } catch (err) {
    if (!silent) console.warn("[catalog] push error", err);
    return { ok: false, error: String(err?.message || err) };
  }
}

/** Push when this control browser holds authored curriculum richer than KV. */
async function syncRicherCurriculumToRemote(opts) {
  const silent = !opts || opts.silent !== false;
  if (!catalogStaffHeaders()["X-Staff-Email"]) {
    return { ok: false, skipped: "no_staff" };
  }
  const localDoc = { videos: courseVideosMap(), syllabus: courseSyllabusMap() };
  // Never auto-seed DEFAULT_LESSONS / flower.mp4 placeholders into KV.
  if (!catalogHasAuthoredCurriculum(localDoc)) {
    return { ok: true, skipped: "local_placeholder_only" };
  }
  if (!localCurriculumRicherThanRemote()) {
    return { ok: true, skipped: "local_not_richer" };
  }
  return pushCatalogRemote({ silent });
}

function scheduleCatalogPush() {
  if (__suppressCatalogPush > 0) return;
  if (__catalogPushTimer) clearTimeout(__catalogPushTimer);
  __catalogPushTimer = setTimeout(() => {
    __catalogPushTimer = null;
    pushCatalogRemote({ silent: true });
  }, 400);
}

function healPublicHiddenFromRemoteDoc(doc) {
  if (typeof isAdminPage === "function" && isAdminPage()) return;
  if (!doc) return;
  try {
    const remoteHidden = new Set((doc.hidden || []).map(String));
    const remoteEdits = doc.edits || {};
    const nextHidden = hiddenCourseIds().filter((id) => {
      if (remoteHidden.has(String(id))) return true;
      const edit = remoteEdits[id];
      if (edit && (edit.deleted || edit.unpublished || edit.status === "unlisted")) return true;
      if (edit && edit.deleted === false && edit.unpublished === false && edit.status === "published") return false;
      if (String(id) === "slingshot" && !remoteHidden.has("slingshot")) return false;
      return true;
    });
    if (nextHidden.length !== hiddenCourseIds().length) writeList(HIDDEN_COURSES_KEY, nextHidden);
  } catch { /* ignore */ }
}

async function hydrateCatalogFromRemote() {
  try {
    const res = await fetch(CATALOG_API, {
      method: "GET",
      credentials: "same-origin",
      cache: "no-store",
      signal: typeof AbortSignal !== "undefined" && AbortSignal.timeout ? AbortSignal.timeout(8000) : undefined
    });
    if (!res.ok) {
      // Prefer cached remote (if any) over stale local hides when API is down.
      healPublicHiddenFromRemoteDoc(getRemoteCatalog());
      __catalogHydrated = true;
      return getRemoteCatalog();
    }
    const data = await res.json().catch(() => null);
    if (!data || !data.ok) {
      healPublicHiddenFromRemoteDoc(getRemoteCatalog());
      __catalogHydrated = true;
      return getRemoteCatalog();
    }
    const hasContent = (data.edits && Object.keys(data.edits).length)
      || (Array.isArray(data.extras) && data.extras.length)
      || (Array.isArray(data.hidden) && data.hidden.length)
      || catalogHasCurriculum(data)
      || (data.rooms && typeof data.rooms === "object" && Object.keys(data.rooms).length);
    // Empty KV: if this browser has control edits/curriculum, seed the shared store once.
    if (!hasContent) {
      const localPayload = buildCatalogPushPayload();
      const localHas = Object.keys(localPayload.edits || {}).length
        || (localPayload.extras || []).length
        || (localPayload.hidden || []).length
        || localHasCurriculumPayload(localPayload);
      if (localHas && catalogStaffHeaders()["X-Staff-Email"]) {
        await pushCatalogRemote({ silent: true });
      }
      __catalogHydrated = true;
      return getRemoteCatalog();
    }
    setRemoteCatalog(data);
    // Pin course ownership from KV edits + extras so ANY sub-admin/creator course
    // attributes correctly on public checkout (not only seed edits like slingshot).
    try {
      if (typeof courseOwners === "function" && typeof setCourseOwners === "function") {
        const owners = courseOwners();
        let dirty = false;
        const pin = (id, oe) => {
          if (!id || !oe) return;
          const mail = String(oe).trim().toLowerCase();
          if (mail && owners[id] !== mail) {
            owners[id] = mail;
            dirty = true;
          }
        };
        Object.keys(data.edits || {}).forEach((id) => {
          pin(id, data.edits[id] && data.edits[id].ownerEmail);
        });
        (data.extras || []).forEach((c) => {
          if (c?.id) pin(c.id, c.ownerEmail);
        });
        if (dirty) setCourseOwners(owners);
      }
    } catch { /* ignore */ }
    // Mirror into localStorage only on control/admin so staff devices stay in sync.
    // Public visitors apply remote via mergedCourseEdits() / remote curriculum maps
    // without writing local keys.
    if (typeof isAdminPage === "function" && isAdminPage()) {
      try {
        const local = courseEdits();
        const remoteEdits = data.edits || {};
        Object.keys(remoteEdits).forEach((id) => {
          local[id] = { ...remoteEdits[id], ...(local[id] || {}) };
        });
        if (Object.keys(remoteEdits).length) setCourseEdits(local);
        const extras = extraCourses();
        const byId = new Map(extras.map((c) => [c.id, c]));
        (data.extras || []).forEach((c) => {
          if (!c?.id || isRetiredPublicCourseId(c.id)) return;
          if (!byId.has(c.id)) byId.set(c.id, c);
        });
        writeList(EXTRA_COURSES_KEY, Array.from(byId.values()));
        const hidden = Array.from(new Set([].concat(hiddenCourseIds(), data.hidden || []).map(String)));
        writeList(HIDDEN_COURSES_KEY, hidden.filter((id) => !isRetiredPublicCourseId(id)));
        // Fill missing/empty OR placeholder local from richer KV; never clobber authored local.
        const localVideos = courseVideosMap();
        const remoteVideos = data.videos && typeof data.videos === "object" ? data.videos : {};
        let videosTouched = false;
        Object.keys(remoteVideos).forEach((id) => {
          if (!Array.isArray(remoteVideos[id]) || !remoteVideos[id].length) return;
          const localList = localVideos[id];
          const localEmpty = !Array.isArray(localList) || !localList.length;
          const remoteRicher = curriculumVideosScore(remoteVideos[id]) > curriculumVideosScore(localList);
          const remoteMoreVdo = countLessonVdoIds(remoteVideos[id]) > countLessonVdoIds(localList);
          if (localEmpty || (isPlaceholderLessonList(localList) && remoteRicher) || remoteMoreVdo) {
            localVideos[id] = remoteVideos[id];
            videosTouched = true;
          }
        });
        if (videosTouched) setCourseVideosMap(localVideos);
        const localSy = courseSyllabusMap();
        const remoteSy = data.syllabus && typeof data.syllabus === "object" ? data.syllabus : {};
        let syTouched = false;
        Object.keys(remoteSy).forEach((id) => {
          const doc = remoteSy[id];
          if (!doc || !Array.isArray(doc.sections) || !doc.sections.length) return;
          const localDoc = localSy[id];
          const localEmpty = !localDoc || !Array.isArray(localDoc.sections) || !localDoc.sections.length;
          const remoteRicher = curriculumSyllabusScore(doc) > curriculumSyllabusScore(localDoc);
          if (localEmpty || (isPlaceholderSyllabusDoc(localDoc) && remoteRicher)) {
            localSy[id] = doc;
            syTouched = true;
          }
        });
        if (syTouched) saveJson(COURSE_SYLLABUS_KEY, localSy);
        // Fill missing local course Community rooms from KV (control tab sync).
        const localRooms = courseRoomsMap();
        const remoteRooms = data.rooms && typeof data.rooms === "object" ? data.rooms : {};
        let roomsTouched = false;
        Object.keys(remoteRooms).forEach((id) => {
          const rem = remoteRooms[id];
          if (!rem || typeof rem !== "object") return;
          if (!localRooms[id]) {
            localRooms[id] = normalizeCourseRoomsRow(rem, rem.open);
            roomsTouched = true;
          }
        });
        if (roomsTouched) localStorage.setItem(COURSE_ROOMS_KEY, JSON.stringify(localRooms));
        // Authored local (Intro / Lesson 2–4) always wins over empty or placeholder KV.
        await syncRicherCurriculumToRemote({ silent: true });
        // Link fileKey-only lessons to VdoCipher by title when the DRM library has matches.
        try {
          if (typeof linkClassroomLessonsToVdoCipher === "function") {
            await linkClassroomLessonsToVdoCipher("slingshot", { silent: true });
          }
        } catch { /* ignore */ }
        // Pin Slingshot Hindi-as-Original into catalog edits + KV when staff is signed in.
        try { ensureSlingshotHindiOriginal({ push: true }); } catch { /* ignore */ }
      } catch { /* ignore mirror errors */ }
    } else {
      // Public: drop stale local hides for courses KV marks live (same browser may have
      // soft-deleted earlier; mergedHiddenCourseIds already prefers remote after hydrate).
      healPublicHiddenFromRemoteDoc(data);
    }
    __catalogHydrated = true;
    try {
      if (typeof rebuildEnrolledForCurrentUser === "function") rebuildEnrolledForCurrentUser();
    } catch { /* ignore */ }
    return getRemoteCatalog();
  } catch {
    healPublicHiddenFromRemoteDoc(getRemoteCatalog());
    __catalogHydrated = true;
    return getRemoteCatalog();
  }
}

/**
 * Slingshot’s original classroom language is Hindi (English is the translation).
 * Pins languages on the local catalog edit; optionally pushes to KV for all clients.
 */
function ensureSlingshotHindiOriginal(opts) {
  const push = !opts || opts.push !== false;
  if (typeof courseEdits !== "function" || typeof setCourseEdits !== "function") return false;
  const edits = courseEdits();
  const prev = edits.slingshot && typeof edits.slingshot === "object" ? edits.slingshot : {};
  const langs = Array.isArray(prev.languages)
    ? prev.languages.map((x) => String(x || "").trim()).filter(Boolean)
    : [];
  const hindiFirst = langs.length >= 1 && String(langs[0]).toLowerCase() === "hindi";
  const hasEnglish = langs.some((l) => String(l).toLowerCase() === "english");
  if (hindiFirst && (langs.length === 1 || hasEnglish)) return false;
  edits.slingshot = { ...prev, languages: ["Hindi", "English"] };
  setCourseEdits(edits);
  // Keep merged remote cache in sync so public mergedCourseEdits sees Hindi first.
  try {
    const remote = typeof getRemoteCatalog === "function" ? getRemoteCatalog() : null;
    if (remote && remote.edits && typeof remote.edits === "object") {
      const nextEdits = {
        ...remote.edits,
        slingshot: { ...(remote.edits.slingshot || {}), languages: ["Hindi", "English"] }
      };
      if (typeof setRemoteCatalog === "function") {
        setRemoteCatalog({ ...remote, edits: nextEdits });
      }
    }
  } catch { /* ignore */ }
  if (push) {
    if (typeof scheduleCatalogPush === "function") scheduleCatalogPush();
    else if (typeof pushCatalogRemote === "function") {
      try { pushCatalogRemote({ silent: true }); } catch { /* ignore */ }
    }
  }
  return true;
}

function applyCoursePatch(id, fields) {
  const extra = extraCourses();
  const i = extra.findIndex((c) => c.id === id);
  if (i >= 0) {
    extra[i] = { ...extra[i], ...fields };
    writeList(EXTRA_COURSES_KEY, extra);
  } else {
    const edits = courseEdits();
    edits[id] = { ...(edits[id] || {}), ...fields };
    setCourseEdits(edits);
  }
  // Keep ownership map in sync for any sub-admin/creator course (commerce attribution).
  if (fields && fields.ownerEmail && typeof courseOwners === "function" && typeof setCourseOwners === "function") {
    try {
      const map = courseOwners();
      const mail = String(fields.ownerEmail).trim().toLowerCase();
      if (mail && map[id] !== mail) {
        map[id] = mail;
        setCourseOwners(map);
      }
    } catch { /* ignore */ }
  }
  scheduleCatalogPush();
}
function courseBannerOf(c) {
  return String(c?.banner || "").trim();
}
function readImageAsBanner(file) {
  return new Promise((resolve, reject) => {
    if (!file || !String(file.type || "").startsWith("image/")) {
      reject(new Error("Pick a banner image"));
      return;
    }
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      // Data URLs live in localStorage (5 MB for the whole site), so keep each banner
      // under ~120 KB by stepping the size and quality down until it fits.
      const BUDGET = 120 * 1024;
      const draw = (w, h, q) => {
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        canvas.getContext("2d").drawImage(img, 0, 0, w, h);
        return canvas.toDataURL("image/jpeg", q);
      };
      const ratio = (img.naturalHeight || img.height) / (img.naturalWidth || img.width || 1);
      let out = "";
      for (const [max, q] of [[1280, 0.78], [1024, 0.72], [860, 0.68], [720, 0.62], [560, 0.55]]) {
        const w = Math.min(max, img.naturalWidth || img.width || max);
        out = draw(w, Math.round(w * ratio), q);
        if (out.length <= BUDGET) break;
      }
      URL.revokeObjectURL(url);
      resolve(out);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Could not read that image"));
    };
    img.src = url;
  });
}

/**
 * Staff / instructor DPs are stored as data: URLs in KV. Server sanitize drops any
 * data: photo longer than INLINE_MEDIA_MAX (200 KB string) — which made Control
 * "Save" look like it reset the DP after the next hydrate. Stay under ~180 KB.
 */
const STAFF_PHOTO_INLINE_BUDGET = 180 * 1024;
const STAFF_PHOTO_INLINE_HARD_MAX = 200 * 1024;

function compressImageElementToDataUrl(img, budget) {
  const BUDGET = budget || STAFF_PHOTO_INLINE_BUDGET;
  const draw = (w, h, q) => {
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    canvas.getContext("2d").drawImage(img, 0, 0, w, h);
    return canvas.toDataURL("image/jpeg", q);
  };
  const nw = img.naturalWidth || img.width || 1;
  const nh = img.naturalHeight || img.height || 1;
  const ratio = nh / nw;
  let out = "";
  for (const [max, q] of [
    [720, 0.82], [560, 0.76], [480, 0.7], [360, 0.64], [280, 0.58], [220, 0.52], [160, 0.45]
  ]) {
    const w = Math.min(max, nw);
    out = draw(w, Math.max(1, Math.round(w * ratio)), q);
    if (out.length <= BUDGET) break;
  }
  return out;
}

function readImageAsStaffPhoto(file) {
  return new Promise((resolve, reject) => {
    if (!file || !String(file.type || "").startsWith("image/")) {
      reject(new Error("Pick a photo image"));
      return;
    }
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const out = compressImageElementToDataUrl(img, STAFF_PHOTO_INLINE_BUDGET);
        URL.revokeObjectURL(url);
        if (!out || out.length > STAFF_PHOTO_INLINE_HARD_MAX) {
          reject(new Error("Photo is too large to save — try a smaller image"));
          return;
        }
        resolve(out);
      } catch (err) {
        URL.revokeObjectURL(url);
        reject(err);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Could not read that image"));
    };
    img.src = url;
  });
}

function compressInlineStaffPhoto(src) {
  const s = String(src || "").trim();
  if (!s) return Promise.resolve("");
  if (!s.startsWith("data:")) return Promise.resolve(s);
  if (s.length <= STAFF_PHOTO_INLINE_BUDGET) return Promise.resolve(s);
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const out = compressImageElementToDataUrl(img, STAFF_PHOTO_INLINE_BUDGET);
        if (out && out.length <= STAFF_PHOTO_INLINE_HARD_MAX) resolve(out);
        else resolve("");
      } catch {
        resolve("");
      }
    };
    img.onerror = () => resolve("");
    img.src = s;
  });
}

async function ensureStaffPhotosFitBudget(staffRows) {
  const rows = Array.isArray(staffRows) ? staffRows : [];
  const out = [];
  let changed = false;
  for (const row of rows) {
    if (!row || typeof row !== "object") {
      out.push(row);
      continue;
    }
    const photo = String(row.photo || "");
    if (!photo.startsWith("data:") || photo.length <= STAFF_PHOTO_INLINE_BUDGET) {
      out.push(row);
      continue;
    }
    const nextPhoto = await compressInlineStaffPhoto(photo);
    changed = true;
    if (nextPhoto) {
      out.push({ ...row, photo: nextPhoto, photoInlineDropped: false });
    } else {
      out.push({ ...row, photo: "", photoInlineDropped: true });
    }
  }
  return { staff: out, changed };
}

async function ensureInstructorEditPhotosFitBudget(editsMap) {
  const src = editsMap && typeof editsMap === "object" ? editsMap : {};
  const out = {};
  let changed = false;
  for (const [key, patch] of Object.entries(src)) {
    if (!patch || typeof patch !== "object") {
      out[key] = patch;
      continue;
    }
    const photo = String(patch.photo || "");
    if (!photo.startsWith("data:") || photo.length <= STAFF_PHOTO_INLINE_BUDGET) {
      out[key] = patch;
      continue;
    }
    const nextPhoto = await compressInlineStaffPhoto(photo);
    changed = true;
    if (nextPhoto) {
      out[key] = { ...patch, photo: nextPhoto, photoInlineDropped: false };
    } else {
      out[key] = { ...patch, photo: "", photoInlineDropped: true };
    }
  }
  return { edits: out, changed };
}
async function resolveCourseBanner(form, current) {
  if (form?.bannerClear?.checked) return "";
  const file = form?.bannerFile?.files?.[0];
  if (file) return readImageAsBanner(file);
  const url = String(form?.banner?.value || "").trim();
  if (url) return url;
  return current || "";
}
function isPublicKeepCourse(c) {
  if (!c) return false;
  if (c.id === "slingshot") return true;
  const t = String(c.title || "").replace(/\s+/g, " ").trim();
  return /^slingshot:\s*the\s*5[- ]?minute\s+trading\s+edge$/i.test(t);
}
/** Demo classrooms removed from the public seed in #155 — drop leftover localStorage ghosts. */
const RETIRED_PUBLIC_COURSE_IDS = [
  "breakout", "income", "price-action", "opening-range", "long-term", "mf-guide", "sip",
  "opt-start", "spreads", "first-month", "charts-101", "candles", "levels", "hindi-ta",
  "hindi-swing", "crypto-lab", "ema-swing", "vwap"
];
function courseTitleKey(title) {
  return String(title || "").toLowerCase().replace(/\s+/g, " ").trim();
}
function isRetiredPublicCourseId(id) {
  return RETIRED_PUBLIC_COURSE_IDS.includes(String(id || ""));
}
function seedCourseIds() {
  return new Set((typeof COURSES !== "undefined" ? COURSES : []).map((c) => c.id));
}
function seedCourseTitleKeys() {
  return new Set((typeof COURSES !== "undefined" ? COURSES : []).map((c) => courseTitleKey(c.title)));
}
/** Seed course matching a keep-course title (or slingshot id). */
function findKeepSeedCourse(titleOrCourse) {
  const title = typeof titleOrCourse === "string" ? titleOrCourse : (titleOrCourse?.title || "");
  const key = courseTitleKey(title);
  const list = typeof COURSES !== "undefined" ? COURSES : [];
  if (key) {
    const byTitle = list.find((c) => courseTitleKey(c.title) === key);
    if (byTitle) return byTitle;
  }
  if (isPublicKeepCourse(typeof titleOrCourse === "string" ? { title } : titleOrCourse)) {
    return list.find((c) => c.id === "slingshot") || null;
  }
  return null;
}
/** True when merged edits mark a seed id as soft-deleted. */
function isSeedCourseDeleted(id) {
  if (!id) return false;
  try {
    const edits = typeof mergedCourseEdits === "function" ? mergedCourseEdits() : courseEdits();
    return Boolean(edits?.[id]?.deleted);
  } catch {
    return false;
  }
}
/**
 * Keep-title extras must not shadow a live seed. After a soft-delete of the seed,
 * allow the extra through so control can open drafts (desk186).
 */
function shadowsAliveKeepCourse(c) {
  if (!c || !isPublicKeepCourse(c)) return false;
  const seed = findKeepSeedCourse(c);
  if (!seed) return false;
  if (isSeedCourseDeleted(seed.id)) return false;
  return seedCourseTitleKeys().has(courseTitleKey(c.title)) || seed.id === "slingshot";
}
/** Drop keep-title ghost extras once the seed is alive again. */
function purgeKeepTitleGhostExtras() {
  const next = extraCourses().filter((c) => !shadowsAliveKeepCourse(c));
  if (next.length !== extraCourses().length) writeList(EXTRA_COURSES_KEY, next);
  return next;
}
/**
 * Restore a soft-deleted keep seed so control can edit it again.
 * Clears deleted/hidden and leaves it as a draft until staff go live.
 */
function restoreKeepSeedCourse(seed, actor) {
  if (!seed?.id) return null;
  const edits = courseEdits();
  const prev = { ...(edits[seed.id] || {}) };
  // Explicit false so hydrate merge (remote deleted:true ← local) cannot revive soft-delete.
  prev.deleted = false;
  prev.unpublished = true;
  prev.status = "unlisted";
  if (actor?.name) prev.instructor = actor.name;
  edits[seed.id] = prev;
  setCourseEdits(edits);
  // Keep draft off the public catalog (hidden + unpublished), same as setVisibility(true).
  const hidden = hiddenCourseIds();
  if (!hidden.includes(seed.id)) {
    hidden.push(seed.id);
    writeList(HIDDEN_COURSES_KEY, hidden);
  }
  purgeKeepTitleGhostExtras();
  if (typeof scheduleCatalogPush === "function") scheduleCatalogPush();
  return seed;
}
/**
 * Admin extras that must not shadow the live public seed (title/price/cover).
 * Keeps unique drafts; drops retired demo ids and duplicates of alive keep-courses.
 */
function catalogExtraCourses() {
  const seedIds = seedCourseIds();
  return extraCourses().filter((c) => {
    if (!c || c.deleted) return false;
    if (isRetiredPublicCourseId(c.id)) return false;
    if (seedIds.has(c.id)) return false;
    if (shadowsAliveKeepCourse(c)) return false;
    return true;
  });
}
/**
 * One-shot: purge retired / duplicate localStorage ghosts.
 * desk186+: keep-title extras only drop while the seed course is still alive
 * (soft-deleted slingshot no longer blocks + New course).
 */
function pruneStaleCatalogLocal() {
  const FLAG = "tradeshalaCatalogPruneDesk186";
  try {
    if (localStorage.getItem(FLAG)) return;
  } catch { return; }
  // Drop prior prune flags so desk186 rules re-apply once.
  try { localStorage.removeItem("tradeshalaCatalogPruneDesk184"); } catch { /* ignore */ }
  try { localStorage.removeItem("tradeshalaCatalogPruneDesk185"); } catch { /* ignore */ }
  const nextExtras = catalogExtraCourses();
  writeList(EXTRA_COURSES_KEY, nextExtras);
  const edits = courseEdits();
  let editsDirty = false;
  Object.keys(edits).forEach((id) => {
    if (isRetiredPublicCourseId(id)) {
      delete edits[id];
      editsDirty = true;
    }
  });
  if (editsDirty) setCourseEdits(edits);
  const hidden = hiddenCourseIds().filter((id) => !isRetiredPublicCourseId(id));
  writeList(HIDDEN_COURSES_KEY, hidden);
  try {
    const owners = typeof courseOwners === "function" ? courseOwners() : {};
    let ownersDirty = false;
    Object.keys(owners || {}).forEach((id) => {
      if (isRetiredPublicCourseId(id)) {
        delete owners[id];
        ownersDirty = true;
      }
    });
    if (ownersDirty && typeof setCourseOwners === "function") setCourseOwners(owners);
  } catch { /* ignore */ }
  try { localStorage.setItem(FLAG, "1"); } catch { /* ignore */ }
}
function allCourses() {
  pruneStaleCatalogLocal();
  const hidden = mergedHiddenCourseIds();
  const edits = mergedCourseEdits();
  const u = typeof getUser === "function" ? getUser() : null;
  const preview = /(?:\?|&)preview=1(?:&|$)/.test(location.search)
    && u
    && typeof staffAccessRole === "function"
    && staffAccessRole(u.email);
  // Local extras + shared KV extras (dedupe by id); seed keep-courses never shadowed by extras.
  const localExtras = catalogExtraCourses();
  const remoteExtras = remoteExtraCourses();
  const extraById = new Map();
  remoteExtras.forEach((c) => { if (c?.id) extraById.set(c.id, c); });
  localExtras.forEach((c) => { if (c?.id) extraById.set(c.id, { ...(extraById.get(c.id) || {}), ...c }); });
  const extras = Array.from(extraById.values()).filter((c) => preview || isCoursePubliclyListed(c));
  let list = COURSES
    .map((c) => ({ ...c, ...(edits[c.id] || {}) }))
    .filter((c) => {
      if (preview) return !c.deleted;
      if (hidden.includes(c.id)) return false;
      return isCoursePubliclyListed(c);
    })
    .concat(extras);
  // Learners only see keep-courses (Slingshot by id) + live extras; preview=1 keeps drafts.
  if (!preview) {
    list = list.filter((c) => isPublicKeepCourse(c) || (!isRetiredPublicCourseId(c.id) && !seedCourseIds().has(c.id)));
    const seen = new Set();
    list = list.filter((c) => {
      const key = (isPublicKeepCourse(c) ? "keep:" + (seedCourseIds().has(c.id) ? c.id : courseTitleKey(c.title)) : null)
        || courseTitleKey(c.title)
        || c.id;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }
  return list;
}
function formatLiveWhen(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" });
}
/**
 * One-shot: drop retired demo webinars (w0–w4) from localStorage.
 * Does not invent replacements — clean live state is empty until staff publishes.
 */
function pruneDemoWebinarsLocal() {
  const FLAG = "tradeshalaWebinarPruneDesk240";
  try {
    if (localStorage.getItem(FLAG)) {
      // Still strip any demo ghosts that reappeared (old tabs / stale caches).
      const list = readList(LIVE_KEY);
      const next = list.filter((w) => !isDemoWebinarId(w?.id));
      if (next.length !== list.length) writeList(LIVE_KEY, next);
      return;
    }
  } catch { return; }
  try { localStorage.removeItem("tradeshalaLivesSeeded"); } catch { /* ignore */ }
  const list = readList(LIVE_KEY).filter((w) => !isDemoWebinarId(w?.id));
  writeList(LIVE_KEY, list);
  const deleted = Array.from(new Set([
    ...readList(DELETED_LIVES_KEY).map(String),
    ...DEMO_WEBINAR_IDS
  ]));
  writeList(DELETED_LIVES_KEY, deleted);
  try {
    const rooms = webinarRoomsMap();
    let roomsDirty = false;
    DEMO_WEBINAR_IDS.forEach((id) => {
      if (rooms[id]) { delete rooms[id]; roomsDirty = true; }
    });
    if (roomsDirty) localStorage.setItem(WEBINAR_ROOMS_KEY, JSON.stringify(rooms));
  } catch { /* ignore */ }
  try { localStorage.setItem(FLAG, "1"); } catch { /* ignore */ }
}
/** @deprecated Demo seeds retired — no-op kept for call sites. */
function seedLiveClasses() {
  pruneDemoWebinarsLocal();
}
function rawLives() {
  pruneDemoWebinarsLocal();
  return readList(LIVE_KEY);
}
function deletedLiveIds() { return readList(DELETED_LIVES_KEY); }
function markLiveDeleted(id) {
  const ids = deletedLiveIds();
  if (!ids.includes(id)) {
    ids.push(id);
    writeList(DELETED_LIVES_KEY, ids);
  }
  if (typeof scheduleWebinarsPush === "function") scheduleWebinarsPush();
}
function allWebinars() {
  return rawLives().map((w) => {
    const phase = webinarPhase(w);
    if (phase === "ended" && w.status !== "ended") return { ...w, status: "ended" };
    if (phase === "live" && w.status !== "live") return { ...w, status: "live" };
    return w;
  });
}
function webinarRoomState(w) {
  if (!w) return "scheduled";
  if (typeof webinarPhase === "function" && webinarPhase(w) === "ended") return "ended";
  if (w.status === "ended") return "ended";
  const raw = rawLives().find((x) => x.id === w.id);
  const status = raw?.status || w.status || "scheduled";
  if (status === "live" || status === "ended") return status;
  return "scheduled";
}
function webinarCatalogAll() {
  const gone = deletedLiveIds();
  return allWebinars().filter((w) => w.kind !== "class" && !w.deleted && !gone.includes(w.id));
}
function webinarById(id) {
  return allWebinars().find((w) => w.id === id) || null;
}
function listedWebinars() {
  const preview = typeof staffWebinarPreview === "function" && staffWebinarPreview();
  return webinarCatalogAll().filter((w) => preview || !w.unpublished);
}
/** @deprecated Demo catalog seeds retired — no-op kept for call sites. */
function ensureCatalogWebinars() {
  pruneDemoWebinarsLocal();
}
function webinarHref(id) {
  return "/webinar?id=" + encodeURIComponent(id);
}
function webinarHostRoomHref(id) {
  return "/live-room?id=" + encodeURIComponent(id) + "&host=1";
}
function isWebinarHost(w) {
  const staff = typeof getStaffSession === "function" ? getStaffSession() : null;
  if (!staff?.email || !w) return false;
  if (staff.status === "suspended" || staff.status === "inactive") return false;
  const mail = normEmail(staff.email);
  if (w.hostEmail && normEmail(w.hostEmail) === mail) return true;
  if (w.ownerEmail && normEmail(w.ownerEmail) === mail) return true;
  if (w.by && staff.name && String(w.by) === String(staff.name)) return true;
  if (typeof isSuperAdminEmail === "function" && isSuperAdminEmail(mail)) return true;
  const role = staff.role || (typeof staffAccessRole === "function" ? staffAccessRole(mail) : "");
  if (role === "owner" || role === "superadmin") return true;
  try {
    const qs = new URLSearchParams(location.search);
    if (qs.get("host") === "1" && qs.get("id") === w.id && staffAccessRole(mail)) return true;
  } catch {}
  return false;
}
function startWebinarAsHost(id, goRoom) {
  const w = typeof webinarById === "function" ? webinarById(id) : allWebinars().find((x) => x.id === id);
  if (!w || !isWebinarHost(w)) {
    toast("Only the host can start this webinar");
    return null;
  }
  if (typeof webinarPhase === "function" && webinarPhase(w) === "ended") {
    toast("This webinar has ended");
    return null;
  }
  const staff = getStaffSession();
  const patch = { status: "live" };
  if (staff?.email && !w.hostEmail) patch.hostEmail = staff.email;
  const next = updateLive(id, patch);
  toast("Webinar is live · enrolled students can join now");
  if (goRoom !== false) location.href = webinarHostRoomHref(id);
  return next;
}
async function endWebinarAsHost(id) {
  const w = typeof webinarById === "function" ? webinarById(id) : allWebinars().find((x) => x.id === id);
  if (!w || !isWebinarHost(w)) {
    toast("Only the host can end this webinar");
    return;
  }
  updateLive(id, { status: "ended" });
  try {
    await fetch(hmsApiUrl("/api/live/end"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: liveKindOf(w), id })
    });
  } catch {}
  toast("Webinar ended · everyone is out of the room");
}
function webinarStart(w) {
  const raw = w?.at || w?.when || "";
  let d = new Date(raw);
  if (!Number.isNaN(d.getTime())) return d;
  const cleaned = String(raw).replace(/[•·]/g, " ").replace(/\s+/g, " ").trim();
  d = new Date(cleaned);
  return Number.isNaN(d.getTime()) ? null : d;
}
function webinarMins(w) {
  return Number(w.durationMinutes || String(w.duration || "60").replace(/\D/g, "") || 60);
}
function webinarPhase(w) {
  if (w?.unpublished) return "draft";
  if (w?.status === "ended") return "ended";
  const end = webinarEnd(w);
  const start = webinarStart(w);
  if (end && Date.now() > end.getTime()) return "ended";
  if (w?.status === "live") return "live";
  if (start && Date.now() >= start.getTime()) return "live";
  return "upcoming";
}
function webinarEnd(w) {
  const start = webinarStart(w);
  return start ? new Date(start.getTime() + webinarMins(w) * 60000) : null;
}
function ordinalDay(n) {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}
function webinarDateLabel(w) {
  const d = webinarStart(w);
  if (!d) return w.when || "";
  return `${ordinalDay(d.getDate())} ${d.toLocaleString("en-IN", { month: "long" })}, ${d.getFullYear()}`;
}
function webinarTimeLabel(w) {
  const a = webinarStart(w);
  const b = webinarEnd(w);
  const fmt = (x) => x.toLocaleString("en-IN", { hour: "numeric", minute: "2-digit" }).toLowerCase();
  if (!a) return w.when || "";
  return b ? `${fmt(a)} - ${fmt(b)}` : fmt(a);
}
function webinarWhenShort(w) {
  const d = webinarStart(w);
  if (!d) return w.when || "";
  return `${d.getDate()} ${d.toLocaleString("en-IN", { month: "long" })}, ${d.getFullYear()} · ${d.toLocaleString("en-IN", { hour: "numeric", minute: "2-digit" }).toLowerCase()}`;
}
function countdownParts(msTarget) {
  const ms = Math.max(0, Number(msTarget) - Date.now());
  const s = Math.floor(ms / 1000);
  return {
    days: String(Math.floor(s / 86400)).padStart(2, "0"),
    hours: String(Math.floor((s % 86400) / 3600)).padStart(2, "0"),
    mins: String(Math.floor((s % 3600) / 60)).padStart(2, "0"),
    secs: String(s % 60).padStart(2, "0"),
    done: ms <= 0
  };
}
function countdownHTML(target, label) {
  const t = target ? target.getTime() : 0;
  const p = countdownParts(t);
  return `<div class="wb-count" data-count="${t}" aria-label="${escapeHtml(label || "Starts in")}">
    <span><b data-k="days">${p.days}</b><small>Days</small></span>
    <span><b data-k="hours">${p.hours}</b><small>Hours</small></span>
    <span><b data-k="mins">${p.mins}</b><small>Min</small></span>
    <span><b data-k="secs">${p.secs}</b><small>Sec</small></span>
  </div>`;
}
function countdownLineHTML(target) {
  const t = target ? target.getTime() : 0;
  const p = countdownParts(t);
  return `<em class="ld-uplive-cd" data-count="${t}" data-line="1">Starts in ${p.days}d : ${p.hours}h : ${p.mins}m : ${p.secs}s</em>`;
}
function startWbCountdown(root = document) {
  if (window.__wbTick) clearInterval(window.__wbTick);
  const boxes = root.querySelectorAll("[data-count]");
  if (!boxes.length) return;
  const tick = () => {
    boxes.forEach((el) => {
      const p = countdownParts(el.dataset.count);
      if (el.dataset.line) {
        el.textContent = `Starts in ${p.days}d : ${p.hours}h : ${p.mins}m : ${p.secs}s`;
        return;
      }
      const set = (k, v) => { const n = el.querySelector(`[data-k="${k}"]`); if (n) n.textContent = v; };
      set("days", p.days);
      set("hours", p.hours);
      set("mins", p.mins);
      set("secs", p.secs);
      el.classList.toggle("is-live", p.done);
    });
  };
  tick();
  window.__wbTick = setInterval(tick, 1000);
}
function bindWbMotion(root) {
  const reveal = () => root?.querySelectorAll("[data-wb]")?.forEach((el) => el.classList.add("wb-on"));
  if (!root || !("IntersectionObserver" in window)) {
    reveal();
    return;
  }
  const io = new IntersectionObserver((ents) => {
    ents.forEach((e) => {
      if (!e.isIntersecting) return;
      e.target.classList.add("wb-on");
      io.unobserve(e.target);
    });
  }, { threshold: 0.01, rootMargin: "120px 0px 80px" });
  root.querySelectorAll("[data-wb]").forEach((el) => io.observe(el));
  requestAnimationFrame(() => {
    root.querySelectorAll("[data-wb]").forEach((el) => {
      const r = el.getBoundingClientRect();
      if (r.top < window.innerHeight + 80) el.classList.add("wb-on");
    });
  });
  setTimeout(reveal, 160);
}

function faqSectionHTML(items, title) {
  if (!items || !items.length) return "";
  return `<section class="wb-block faq-block">
    <h2>${escapeHtml(title || "Frequently Asked Questions")}</h2>
    <div class="wb-faqs">${items.map((f, i) => `
      <article class="wb-faq${i === 0 ? " open" : ""}">
        <button type="button" data-faq>${escapeHtml(f.q)}<i></i></button>
        <div class="ans"><p>${escapeHtml(f.a)}</p></div>
      </article>`).join("")}</div>
  </section>`;
}
function bindFaqs(root) {
  (root || document).querySelectorAll("[data-faq]").forEach((btn) => {
    if (btn.dataset.boundFaq) return;
    btn.dataset.boundFaq = "1";
    btn.addEventListener("click", () => btn.closest(".wb-faq")?.classList.toggle("open"));
  });
}
function mountStaticFaqs() {
  document.querySelectorAll("[data-faq-set]").forEach((el) => {
    const items = FAQ_SETS[el.dataset.faqSet];
    if (!items) return;
    el.innerHTML = faqSectionHTML(items, el.dataset.faqTitle || "Frequently Asked Questions");
    bindFaqs(el);
    bindWbMotion(el);
  });
}

function helpFaqItems() {
  return Array.isArray(window.HELP_FAQS) ? window.HELP_FAQS : [];
}

function renderHelpPage() {
  const root = document.getElementById("helpFaqRoot");
  if (!root) return;
  const all = helpFaqItems();
  const input = document.getElementById("helpFaqQ");
  const q = (input?.value || "").trim().toLowerCase();
  const matched = all.filter((f) => !q || f.q.toLowerCase().includes(q) || f.a.toLowerCase().includes(q));
  const topN = 8;
  const items = q ? matched : matched.slice(0, topN);
  const list = root.querySelector("[data-help-list]");
  const count = root.querySelector("[data-help-count]");
  if (count) {
    count.textContent = q
      ? (matched.length ? `${matched.length} match${matched.length === 1 ? "" : "es"}` : "No match")
      : `Top ${Math.min(topN, all.length)} of ${all.length}`;
  }
  if (list) {
    const hint = !q && all.length > topN
      ? `<p class="help-faq-hint">Showing the top ${topN}. Type above to find the rest.</p>`
      : "";
    list.innerHTML = items.length
      ? items.map((f, i) => `
        <article class="wb-faq${q && i === 0 ? " open" : ""}">
          <button type="button" data-faq>${escapeHtml(f.q)}<i></i></button>
          <div class="ans"><p>${escapeHtml(f.a)}</p></div>
        </article>`).join("") + hint
      : `<p class="muted help-faq-empty">No FAQ matches that search. Try enroll, live desk, certificate, or journal.</p>`;
  }
  bindFaqs(root);
}

function bindHelpFaqSearch() {
  const input = document.getElementById("helpFaqQ");
  if (!input) return;
  input.addEventListener("input", () => renderHelpPage());
  input.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      input.value = "";
      renderHelpPage();
    }
  });
  renderHelpPage();
}

const FAQ_SETS = {
  home: [
    { q: "What is Bizgarh?", a: "Bizgarh is an education classroom for Indian traders and long-term investors. You get recorded courses, live webinars, mentorship desks, and optional 1:1 calls. We teach process, risk, and journals — not tips." },
    { q: "Is this investment advice or portfolio management?", a: "No. Everything on Bizgarh is education. You write your own process and size. We do not give buy/sell calls or manage money." },
    { q: "What is the difference between a course, a webinar, and a mentorship?", a: "A course is a recorded classroom you can finish at your pace. A webinar is a single live session. A mentorship is a multi-week live desk with the same mentor, a community room, and recordings when they are uploaded." },
    { q: "Do I need an account?", a: "Yes. Login to enroll, join a live room, continue a classroom, or see certificates. After login you land on your dashboard." },
    { q: "How do I start if I am new?", a: "Open Courses, pick a beginner or Hindi classroom, or sit in a live webinar first. Mentorships are better once you already have a journal." },
    { q: "Can I learn on my phone?", a: "Yes. The site, classroom player, mentorship pages, and live rooms are built for mobile browsers." },
    { q: "What language are the classrooms in?", a: "Most desks run in English and Hindi. Each course or live page lists the language." },
    { q: "Where do I get help?", a: "Open Help and search the FAQ, or write to desk@bizgarh.com. For a program you already joined, use the community room for follow-ups." }
  ],
  about: [
    { q: "Forgot password?", a: "Open Sign in, then Forgot password. Enter the email on your Bizgarh account and follow the reset steps in that email. If nothing arrives, check spam, wait a few minutes, and try again — or write to desk@bizgarh.com with the same email." },
    { q: "Where can I see my purchased course?", a: "After you sign in, open My Learning. Your owned classrooms appear there on the website and in the Bizgarh app, with progress saved to the same account." },
    { q: "Do I need an account?", a: "Yes, if you want to buy, enroll, keep progress, join live rooms, or open certificates. You can browse courses and About without signing in." },
    { q: "What is Bizgarh?", a: "Bizgarh is a creator-driven learning platform that brings India's educators together for practical, process-driven classrooms. We teach how to learn markets with journals and risk — not tip groups, tip feeds, or guaranteed returns." },
    { q: "Can I learn on my phone?", a: "Yes, you can download the official Bizgarh app from the Play Store and sign in. You can also use the mobile website in your phone browser; progress stays on the same account wherever you continue." },
    { q: "Can I download the course videos?", a: "No, you can only access the course videos online. After purchase, stream lessons in the Bizgarh classroom player on the site or app. We do not provide offline video files." },
    { q: "Is this investment advice or portfolio management?", a: "No. Bizgarh is education only. We do not give buy/sell tips, run tip groups, offer portfolio management (PMS), or provide personalized investment advice. You write your own process and size." },
    { q: "What is the difference between a course, a webinar, and a mentorship?", a: "A course is a self-paced recorded classroom of lessons. A webinar is a live or scheduled single session in the Bizgarh room. A mentorship is a multi-week guided desk with the same mentor, live sessions, and a community room — still education, not a signals service." },
    { q: "What language are the classrooms in?", a: "Classrooms run in English and Hindi. Check the language chips on each course, webinar, or mentorship page before you enroll." }
  ],
  mentorList: [
    { q: "What is a live mentorship program?", a: "A guided multi-week desk with a working trader. You enroll, join live sessions inside Bizgarh, use the community room, and review recordings when they are uploaded." },
    { q: "How is this different from a webinar?", a: "A webinar is one session. A mentorship runs for several weeks with a fixed curriculum, weekly reviews, and a seat in the desk community." },
    { q: "How do I enroll?", a: "Open any program card, then tap Enroll Now. You need to be logged in. After enroll, the same page shows Join desk and Join community." },
    { q: "Where do enrolled programs appear?", a: "On your dashboard under My Mentorship, and in My Learning → My Mentorship." },
    { q: "Is the listed price a one-time fee?", a: "Yes. The price on the card is for that program. The struck-through amount is the listed full price." },
    { q: "Do I get a certificate?", a: "Mentorships are live desks. Course-completion certificates are issued when you finish a recorded classroom. Ask the mentor during the program if they issue a participation note." },
    { q: "Is this investment advice?", a: "No. Bizgarh does not give investment advice or manage portfolios. You write your own process and size." },
    { q: "Can I request a callback before I enroll?", a: "Yes. Open the program and tap Request a callback. The desk will reach you on the email on your account." }
  ],
  mentorship: [
    { q: "Will the sessions be live?", a: "Yes. Sessions run inside the Bizgarh classroom. After you enroll, use Join desk on this page, or open the program from My Learning." },
    { q: "How do I enroll?", a: "Tap Enroll Now and log in if asked. You will see Already enrolled, Join desk, and Join community on this same page." },
    { q: "What happens after I enroll?", a: "The program is saved to My Mentorship on your dashboard and My Learning. You can join the desk and the Telegram community from this page." },
    { q: "How do I join the live desk?", a: "Tap Join desk when you are enrolled. The room opens in Bizgarh. You can also reach it from My Learning → My Mentorship." },
    { q: "Can I skip a session?", a: "Prefer not to. If you miss one, the recording — when the mentor uploads it — stays on this page for enrolled learners." },
    { q: "How long do I have access to recordings?", a: "One year from the day you enroll, on this same program page, whenever a recording is uploaded." },
    { q: "Will I get to ask doubts?", a: "Yes. Live Q&A is part of each session. The community room is for short follow-ups, not for personal trading calls." },
    { q: "What is the community room?", a: "An exclusive Telegram room for this desk: session notes, reminders, and follow-up questions. It is not a tip channel." },
    { q: "What does Request a callback do?", a: "It sends your name and email to the desk. Someone from Bizgarh will contact you about this program. It does not enroll you." },
    { q: "Is this investment advice?", a: "No. Ideas shared on this desk are education only. You write your own process and size. Bizgarh does not manage portfolios." },
    { q: "Who is this program for?", a: "Traders and learners who want a written process they can run after the live desk closes. Beginners can join if they are willing to journal. It is not a signals service." },
    { q: "What should I prepare before the first session?", a: "Bring the broker you already use, a journal, and the basics listed under Key concepts on this page. You do not need a new platform." },
    { q: "Can I attend on mobile?", a: "Yes. Enroll, join the desk, and watch recordings in your mobile browser. Keep the phone charged for live sessions." },
    { q: "What language is the desk in?", a: "Mentors teach in English and Hindi as needed. Curriculum text on this page is in English." },
    { q: "What if seats are full?", a: "The page shows seats left. If a batch is full, request a callback and we will tell you about the next desk." },
    { q: "Who do I write to for access issues?", a: "Email desk@bizgarh.com or use Help. Mention this program title and the email on your account." }
  ],
  webinarList: [
    { q: "Are webinars free?", a: "Most Bizgarh webinars are listed as free for registered learners. The detail page shows the price if a session is paid." },
    { q: "How do I enroll in a webinar?", a: "Open the webinar card and tap Enroll Now. Login is required. You then see Join Now and the community link." },
    { q: "Where do I join when it goes live?", a: "From the webinar page or from your dashboard under upcoming live sessions. Join Now opens the Bizgarh live room." },
    { q: "Will I get a recording?", a: "If the mentor uploads one, registered learners see it on the same webinar page." },
    { q: "Is there a certificate?", a: "Yes. Registered learners get a certificate of participation after the session." },
    { q: "How is a live class different from a webinar?", a: "Both run in the Bizgarh room. Webinars are public sessions. Live classes may be tied to a classroom or mentorship desk." }
  ],
  webinar: [
    { q: "Will this webinar be conducted live?", a: "Yes. Registered learners join the Bizgarh room from this page when the teacher starts the session." },
    { q: "How do I enroll?", a: "Tap Enroll Now and log in. The page then shows Already enrolled, Join Now, and Join community." },
    { q: "How do I join at start time?", a: "Stay on this page or open it from your dashboard. Tap Join Now. The countdown shows when the room opens." },
    { q: "Will I have access to the recording?", a: "If the mentor uploads a recording after class, it appears on this same page for registered learners." },
    { q: "Is there a certificate?", a: "Yes. Registered learners receive a certificate of participation after the session." },
    { q: "Do I need a paid course first?", a: "No. A webinar stands on its own. A related classroom is useful but not required." },
    { q: "What should I bring?", a: "A journal and one question you already have. This is not a tip feed — you write the process as the mentor works." },
    { q: "Is this investment advice?", a: "No. The session is education. You make your own decisions and size." },
    { q: "Can I join from my phone?", a: "Yes. Use your mobile browser. Allow camera or mic only if the room asks and you want to speak." },
    { q: "What is Join community?", a: "A Telegram room for reminders and follow-ups for this session. It is not a WhatsApp broadcast or a calls channel." },
    { q: "What if I miss the live time?", a: "Register anyway. If a recording is uploaded, you can watch it here. The certificate still applies if you registered." },
    { q: "Who can I contact if I cannot join?", a: "Write to desk@bizgarh.com with the webinar title and your login email." }
  ],
  courseList: [
    { q: "How do I buy a course?", a: "Open a course card and complete enroll while logged in. Owned classrooms then appear on your dashboard and in My Learning." },
    { q: "Can I watch at my own pace?", a: "Yes. Courses are recorded classrooms. Your progress and last lesson are saved to your account." },
    { q: "When do I get a certificate?", a: "After you finish every lesson in that classroom. View and download it from My Learning → My Certificates." },
    { q: "Is the community included?", a: "Yes, after you own the course. The Telegram room on the course page unlocks for students of that classroom." },
    { q: "Are courses investment advice?", a: "No. Classrooms teach process and risk. They are not recommendations or portfolio management." },
    { q: "Can I filter Hindi or beginner classrooms?", a: "Yes. Use the chips on this page: Beginners, Hindi, Options, Investing, Charts, and more." }
  ],
  course: [
    { q: "How do I start this classroom?", a: "Enroll while logged in. The preview becomes the full player and you can continue from any lesson." },
    { q: "Will my progress be saved?", a: "Yes. The last lesson and completion percent stay on your dashboard and in My Learning." },
    { q: "When is the certificate issued?", a: "When every lesson is complete. You can view and download it from this course and from My Certificates." },
    { q: "What is in Bonus resources?", a: "Student access to the practice desk and community for this course, after you own it." },
    { q: "Why is Community locked?", a: "The room opens only after you enroll in this course. It is for students, not a public tip feed." },
    { q: "Can I watch on mobile?", a: "Yes. The player stays on screen on a phone. Use play, next, mute, and fullscreen from the bar." },
    { q: "Which language is original?", a: "The first language chip is the original track. On Slingshot that is Hindi; English is the translation. You can switch labels on the preview; the classroom follows the course language." },
    { q: "Is this investment advice?", a: "No. This classroom is education. You write your own process and size." },
    { q: "How long do I keep access?", a: "As long as the course stays on your Bizgarh account. Certificates remain available after you finish." },
    { q: "Who do I contact for playback issues?", a: "Use Contact or desk@bizgarh.com. Mention the course title, lesson name, and your login email." }
  ],
  live: [
    { q: "What can I join from this page?", a: "Live webinars, live classes, mentorship desks, and 1:1 call requests. Each card opens a detail page before you enter the room." },
    { q: "Do I need to register before joining?", a: "Yes. Enroll or register on the detail page while logged in. Join Now then opens the Bizgarh room." },
    { q: "Where does the live video run?", a: "Inside Bizgarh, not on Zoom. Use Join desk or Join Now from the program or webinar page." },
    { q: "Can I book a 1:1 from here?", a: "Yes. Scroll to Book a 1:1 call, pick a topic and time, and submit while logged in. After approval you join inside Bizgarh." }
  ],
  call: [
    { q: "How long is a 1:1 call?", a: "45 minutes on your journal, risk, or a stuck setup. It is not a live trading call service." },
    { q: "When do I get the room?", a: "After the desk approves your slot. You will join from Bizgarh using the same account email." },
    { q: "What should I write in Notes?", a: "What is stuck: a setup, a size rule, or a journal week. Bring that to the call." },
    { q: "Can I pick a mentor?", a: "Yes, or leave Any available. We assign someone who teaches that topic." },
    { q: "Is a 1:1 investment advice?", a: "No. The mentor reviews your process. You still make your own decisions." }
  ],
  dashboard: [
    { q: "What is Continue learning?", a: "The classroom you last opened that is not finished. Tap it to resume the same lesson." },
    { q: "Where are my live sessions?", a: "Your upcoming webinar and mentorship desk appear under Your upcoming live sessions. Open My Learning for the full list." },
    { q: "How do I open My Mentorship?", a: "Use the mentorship card under Your upcoming live sessions, or open My Learning → My Mentorship." },
    { q: "Where are my certificates?", a: "Quick Actions → My Certificates, or My Learning → My Certificates. Finish every lesson in a course to issue one." },
    { q: "Why did I land here after login?", a: "Logged-in learners open the dashboard so you can continue, instead of the public homepage." }
  ],
  learning: [
    { q: "What is in My Courses?", a: "Classrooms you own. Ongoing is not finished yet. Completed is 100% watched." },
    { q: "What is in Webinars?", a: "Sessions you enrolled in. Ongoing is still scheduled or live. Completed has ended." },
    { q: "What is in My Mentorship?", a: "Programs you enrolled in. Open a card to join the desk, read the curriculum, or enter the community." },
    { q: "How do certificates work?", a: "Finish every lesson in a course. Then open My Certificates to view or download the PNG." },
    { q: "I enrolled but I do not see the tab count go up.", a: "Refresh the page after login. Mentorship and webinar lists are stored on this browser for your account email." },
    { q: "Can I switch between Ongoing and Completed?", a: "Yes. The chips under each tab filter that list only." }
  ],
  cert: [
    { q: "When is a certificate issued?", a: "After you complete every lesson in that classroom. It then appears here and in My Certificates." },
    { q: "How do I download it?", a: "Tap Download PNG. Your name and the course title are printed on the certificate." },
    { q: "Can I print a PDF?", a: "Yes. Use Print / PDF and save from the browser print dialog." },
    { q: "The page says it is not issued yet.", a: "Finish the remaining lessons, then return. Certificates are not issued for webinars or mentorships unless a classroom is completed." },
    { q: "Whose name is on the certificate?", a: "The name on your Bizgarh account. Update it in My Profile before you download if you need a correction." }
  ],
  contact: [
    { q: "How fast will you reply?", a: "We reply to desk@bizgarh.com and this form within 3-4 working days." },
    { q: "What should I include?", a: "Your login email, the course or program title, and what is broken: enroll, player, live room, or certificate. Do not send passwords or OTPs." },
    { q: "Can I ask a trading doubt here?", a: "Use the community room or a 1:1 for process questions. This form is for access and account help." }
  ]
};

function isWebinarRegistered(id, email) {
  const mail = email || getUser()?.email;
  if (!mail) return false;
  return readList(REGS_KEY).some((r) => r.id === id && r.email === mail);
}
function webinarCommunityUrl(w) {
  const rooms = webinarLiveRooms(w);
  return rooms[0]?.url || "";
}
function webinarLiveRooms(w) {
  return visibleDeskRooms(typeof webinarRoomsOf === "function" && w ? webinarRoomsOf(w.id) : deskRoomsMap());
}
function webinarProfile(w) {
  const mentor = allMentors().find((m) => m.name === w.by) || MENTORS.find((m) => m.name === w.by) || {};
  const pack = {
    w1: {
      tag: "Nifty options",
      listPrice: 2999,
      seats: 80,
      lang: "Hindi, English",
      exp: "10+ Years of Experience",
      learners: "12,480 Learners",
      learn: [
        "The 60-minute theory and the right trading mindset",
        "Gap selection and how to mark the opening range",
        "Step-by-step execution with a written invalidation",
        "Risk and trade management to protect your capital"
      ],
      about: "A live desk on gap-and-go for Nifty options. You will write the setup, the invalidation, and the size before the first candle of the session.",
      aboutMore: "This is not a tip feed. Aarav walks one process: locate the gap, wait for acceptance, and leave the trade if the level fails. Bring a journal.",
      audience: [
        { t: "Intraday traders", d: "Get a written process for the first hour instead of chasing the open." },
        { t: "Working professionals", d: "Learn a checklist you can run before the office day starts." },
        { t: "Serious beginners", d: "See how a working desk sizes risk on index options." }
      ],
      bio: "Aarav Mehta is a full-time trader. He teaches process, invalidation, and journal work — not calls."
    },
    w2: {
      tag: "Defined risk",
      listPrice: 2499,
      seats: 70,
      lang: "English, Hindi",
      exp: "8+ Years of Experience",
      learners: "7,890 Learners",
      learn: [
        "How a credit spread is built before you click buy",
        "Adjustment rules that do not turn into hope",
        "Defined risk vs undefined size on weekly options",
        "A journal template for income-style trades"
      ],
      about: "Neha walks defined-risk credit spreads for weekly income. You leave with a written risk, not a target.",
      aboutMore: "We cover which strikes to skip, when to take the loss, and why size is smaller than the premium looks.",
      audience: [
        { t: "Options traders", d: "Replace naked selling with a defined-risk structure." },
        { t: "Income seekers", d: "See why premium is not income until the trade is closed." },
        { t: "Course students", d: "A live lab for the income playbook classroom." }
      ],
      bio: "Neha Kapoor teaches options as risk first. Spreads, adjustments, and weekly review."
    },
    w3: {
      tag: "Price action",
      listPrice: 1999,
      seats: 90,
      lang: "English, Hindi",
      exp: "12+ Years of Experience",
      learners: "9,340 Learners",
      learn: [
        "How weekly structure is marked before Monday",
        "Which levels are real and which are decoration",
        "A swing journal you can keep after the call",
        "Common mistakes when a level is taken out"
      ],
      about: "Vikram reads weekly structure live. One chart, one invalidation, no indicator stack.",
      aboutMore: "You will mark last week's high, low, and the level that would cancel the idea.",
      audience: [
        { t: "Swing traders", d: "Get a weekend process before the next week opens." },
        { t: "Chart readers", d: "Learn what to ignore on a busy chart." },
        { t: "Desk builders", d: "Leave with a journal, not a watchlist of 40 names." }
      ],
      bio: "Vikram Singh coaches price action without the indicator pile. Structure, then size."
    },
    w4: {
      tag: "Index open",
      listPrice: 1999,
      seats: 75,
      lang: "Hindi, English",
      exp: "9+ Years of Experience",
      learners: "6,112 Learners",
      learn: [
        "How the opening range is defined on index options",
        "When to stand aside in the first 15 minutes",
        "A written invalidation for Bank Nifty opens",
        "Size rules that survive a fast tape"
      ],
      about: "Kabir runs the opening-range playbook on index options. First hour only. No afternoon noise.",
      aboutMore: "We mark the range, wait for acceptance, and leave if the range fails. Bring yesterday's journal.",
      audience: [
        { t: "Index traders", d: "A process for the open instead of chasing the first spike." },
        { t: "Working desks", d: "A checklist you can finish before 10:15." },
        { t: "Students", d: "Live lab for the opening-range classroom." }
      ],
      bio: "Kabir Joshi teaches index options with a clock. Opening range, then stop."
    }
  }[w.id] || {};
  const learn = Array.isArray(w.learn) ? w.learn.filter((x) => String(x || "").trim()) : [];
  const audience = Array.isArray(w.audience) ? w.audience.filter((a) => a && (a.t || a.d)) : [];
  const paid = w.free !== true && Number(w.price) > 0;
  return {
    tag: w.tag || pack.tag || (w.status === "ended" ? "Replay" : liveKindOf(w) === "class" ? "Live class" : "Live webinar"),
    listPrice: Number(w.listPrice || pack.listPrice || 1999),
    price: paid ? Number(w.price || 0) : 0,
    seats: Number(w.seats || pack.seats || 80),
    lang: w.lang || pack.lang || "Hindi, English",
    exp: w.exp || pack.exp || mentor.tag || "Working trader",
    learners: w.learners || pack.learners || "",
    learn: learn.length ? learn : (pack.learn || [
      "A written setup you can run after the session",
      "Invalidation and size before the first click",
      "Live Q&A with the mentor",
      "A journal prompt for the next trading day"
    ]),
    about: w.about || w.blurb || pack.about || w.notes || `${w.title} is a live Bizgarh classroom with ${w.by}.`,
    aboutMore: w.aboutMore || pack.aboutMore || "Register to get the room link on this page. Recording, if any, stays here.",
    audience: audience.length ? audience : (pack.audience || [
      { t: "Active traders", d: "Sit with a working desk and write the process." },
      { t: "Working professionals", d: "A focused session you can finish the same evening." },
      { t: "Learners", d: "See how the mentor thinks, then journal it." }
    ]),
    bio: w.bio || pack.bio || `${w.by} hosts this live room on Bizgarh.`,
    faqs: FAQ_SETS.webinar
  };
}

const MENTOR_PROGRAMS = [
  { id: "mp-income", title: "Options Income Mentorship", by: "Neha Kapoor", at: "2026-09-22T18:00:00", weeks: 3, sessions: 10, hours: 12, price: 14999, old: 29999, seats: 18, tint: "#FDE68A", tag: "Defined risk", blurb: "Build a written income process: spreads, adjustments, and a weekly review you can keep after the desk closes." },
  { id: "mp-gap", title: "Gap & Go Mentorship", by: "Aarav Mehta", at: "2026-09-28T19:00:00", weeks: 4, sessions: 12, hours: 14, price: 12999, old: 24999, seats: 16, tint: "#C7D2FE", tag: "Intraday", blurb: "A four-week desk on gap selection, opening acceptance, and size you can defend." },
  { id: "mp-or", title: "Opening Range Mentorship", by: "Kabir Joshi", at: "2026-10-01T20:15:00", weeks: 3, sessions: 9, hours: 10, price: 11999, old: 19999, seats: 20, tint: "#FBCFE8", tag: "Index open", blurb: "First-hour process for index options. Mark the range, wait, or stand aside." },
  { id: "mp-breakout", title: "Intraday Desk Mentorship", by: "Aarav Mehta", at: "2026-09-08T19:00:00", weeks: 4, sessions: 12, hours: 14, price: 15999, old: 29999, seats: 14, tint: "#DDD6FE", tag: "Breakout", blurb: "Live tape, written invalidation, and a journal check every week." },
  { id: "mp-swing", title: "Swing Structure Mentorship", by: "Vikram Singh", at: "2026-09-01T11:00:00", weeks: 6, sessions: 12, hours: 16, price: 13999, old: 24999, seats: 22, tint: "#BBF7D0", tag: "Price action", blurb: "Weekly structure, real levels, and a weekend recap with Vikram." },
  { id: "mp-port", title: "Portfolio Construction Lab", by: "Ananya Rao", at: "2026-09-02T10:00:00", weeks: 4, sessions: 8, hours: 10, price: 9999, old: 18999, seats: 24, tint: "#BAE6FD", tag: "Investing", blurb: "Build a 10-year book: SIP, allocation, and a review you can run each quarter." },
  { id: "mp-opt0", title: "Options from Zero Mentorship", by: "Meera Iyer", at: "2026-08-18T19:30:00", weeks: 6, sessions: 14, hours: 16, price: 11999, old: 21999, seats: 20, tint: "#FED7AA", tag: "Options", blurb: "Calls, puts, expiry, and defined risk before you size up." },
  { id: "mp-sip", title: "SIP & Allocation Mentorship", by: "Priya Nair", at: "2026-08-04T19:30:00", weeks: 8, sessions: 12, hours: 14, price: 8999, old: 16999, seats: 25, tint: "#FECACA", tag: "Long-term", blurb: "A patient desk for SIP, rebalance, and what not to chase." },
  { id: "mp-pa", title: "Price Action Mentorship", by: "Vikram Singh", at: "2026-08-20T19:00:00", weeks: 5, sessions: 10, hours: 12, price: 10999, old: 19999, seats: 18, tint: "#A5F3FC", tag: "Charts", blurb: "Read the chart without the indicator pile. Structure, then size." },
  { id: "mp-closed", title: "Intraday Journal Cohort", by: "Aarav Mehta", at: "2026-06-02T19:00:00", weeks: 4, sessions: 12, hours: 14, price: 12999, old: 22999, seats: 16, tint: "#E0E7FF", tag: "Closed", blurb: "A finished batch of the journal desk. Recordings stay open for members who sat through it." }
];

function mentorEdits() {
  try { return JSON.parse(localStorage.getItem(MENTOR_EDITS_KEY) || "{}"); } catch { return {}; }
}
function setMentorEdits(map) { return saveJson(MENTOR_EDITS_KEY, map); }
function extraMentorPrograms() { return readList(EXTRA_MENTORS_KEY); }
function hiddenMentorIds() { return readList(HIDDEN_MENTORS_KEY); }
function applyMentorPatch(id, fields) {
  const extra = extraMentorPrograms();
  const i = extra.findIndex((p) => p.id === id);
  if (i >= 0) {
    extra[i] = { ...extra[i], ...fields };
    writeList(EXTRA_MENTORS_KEY, extra);
    return extra[i];
  }
  const edits = mentorEdits();
  edits[id] = { ...(edits[id] || {}), ...fields };
  setMentorEdits(edits);
  return edits[id];
}
function mentorCatalogAll() {
  const hidden = hiddenMentorIds();
  const edits = mentorEdits();
  return MENTOR_PROGRAMS.map((p) => ({
    ...p,
    ...(edits[p.id] || {}),
    unpublished: hidden.includes(p.id) || Boolean((edits[p.id] || {}).unpublished)
  })).concat(extraMentorPrograms().map((p) => ({
    ...p,
    unpublished: Boolean(p.unpublished || p.status === "unlisted")
  }))).filter((p) => !p.deleted);
}
function mentorProgramById(id) {
  return mentorCatalogAll().find((p) => p.id === id) || null;
}
function allMentorPrograms() {
  const u = typeof getUser === "function" ? getUser() : null;
  const preview = (typeof staffMentorPreview === "function" && staffMentorPreview())
    || (/(?:\?|&)preview=1(?:&|$)/.test(location.search) && u && typeof staffAccessRole === "function" && staffAccessRole(u.email));
  return mentorCatalogAll().filter((p) => preview || !p.unpublished);
}
function mentorHref(id) { return "/program?id=" + encodeURIComponent(id); }
function mentorEnrolls() { return readList(MENTOR_ENROLL_KEY); }
function isMentorEnrolled(id, email) {
  const mail = email || getUser()?.email;
  return !!mail && mentorEnrolls().some((r) => r.id === id && r.email === mail);
}
function myMentorships(email) {
  return allMentorPrograms().filter((p) => isMentorEnrolled(p.id, email));
}
function mentorEnd(p) {
  return new Date(new Date(p.at).getTime() + (p.weeks || 4) * 7 * 86400000);
}
function mentorPhase(p) {
  const start = new Date(p.at);
  const end = mentorEnd(p);
  if (Number.isNaN(start.getTime())) return "upcoming";
  if (Date.now() > end.getTime()) return "ended";
  if (Date.now() >= start.getTime()) return "ongoing";
  return "upcoming";
}
function mentorSavePct(p) {
  return Math.max(0, Math.round((1 - Number(p.price) / Number(p.old || p.price)) * 100));
}
function mentorSeatsLeft(p) {
  return Math.max(0, (p.seats || 20) - mentorEnrolls().filter((r) => r.id === p.id).length);
}
function mentorCommunityUrl(p) {
  const rooms = typeof mentorRoomsOf === "function" ? mentorRoomsOf(p.id) : null;
  const live = visibleDeskRooms(rooms);
  return live[0]?.url || primaryDeskRoomUrl() || "https://t.me/bizgarh";
}
function mentorLiveRooms(p) {
  return visibleDeskRooms(typeof mentorRoomsOf === "function" ? mentorRoomsOf(p.id) : deskRoomsMap());
}
function mentorBannerOf(p) {
  return String(p?.banner || "").trim();
}
function mentorShotHTML(p, extraClass) {
  const banner = mentorBannerOf(p);
  const hero = extraClass && /mp-hero-shot/.test(extraClass);
  const cls = `${hero ? extraClass : ("mp-shot" + (extraClass ? " " + extraClass : ""))}${banner ? " has-banner" : ""}`;
  if (banner) {
    return `<div class="${cls}" style="background-image:url('${String(banner).replace(/'/g, "%27")}')">
      <span class="mp-live"><i></i> Live on Bizgarh</span>
      <span class="wb-chip">Bizgarh</span>
    </div>`;
  }
  return `<div class="${cls}" style="--mp:${escapeHtml(p.tint || "#C7D2FE")}">
    <span class="mp-live"><i></i> Live on Bizgarh</span>
    <span class="wb-chip">Bizgarh</span>
    <h3>${escapeHtml(p.title)}</h3>
    <p>by ${escapeHtml(p.by)}</p>
    <img src="${photoFor(p.by)}" alt="">
  </div>`;
}
function mentorPack(p) {
  const packs = {
    "mp-income": {
      learn: ["How a credit spread is built before you click", "Adjustment rules that do not become hope", "A weekly income journal", "When to skip the week entirely"],
      curriculum: ["Defined-risk structure on weekly options", "Strike choice and what to ignore", "Adjustment vs hope", "Size that survives a fast week", "Journal template for income trades", "Live review of student books", "When premium is not income"],
      outcomes: ["Spot defined-risk income setups", "Read option chain context", "Use time decay with a written plan", "Manage risk without averaging down"]
    },
    "mp-gap": {
      learn: ["Gap selection before the open", "Acceptance vs fade", "A size rule for the first hour", "A journal you can keep after class"],
      curriculum: ["Pre-open checklist", "Gap quality vs noise", "Opening acceptance", "Invalidation you can write", "Size for the first hour", "When to stand aside", "Weekend recap"],
      outcomes: ["Choose which gaps to skip", "Write invalidation before entry", "Size without chasing", "Keep a first-hour journal"]
    }
  }[p.id] || {};
  const mentor = allMentors().find((m) => m.name === p.by) || MENTORS.find((m) => m.name === p.by) || {};
  const clean = (arr) => (Array.isArray(arr) ? arr.map((x) => String(x || "").trim()).filter(Boolean) : []);
  const whoOf = (arr) => (Array.isArray(arr) ? arr.map((x) => ({ t: String(x.t || "").trim(), d: String(x.d || "").trim() })).filter((x) => x.t) : []);
  const stepsOf = (arr) => (Array.isArray(arr) ? arr.map((x, i) => ({ n: String(x.n || String(i + 1).padStart(2, "0")), t: String(x.t || "").trim(), d: String(x.d || "").trim() })).filter((x) => x.t) : []);
  return {
    learn: clean(p.learn).length ? clean(p.learn) : (packs.learn || [
      "A written setup you can run after each live desk",
      "Invalidation and size before the first click",
      "Weekly review with the mentor",
      "A journal that survives a bad week"
    ]),
    curriculum: clean(p.curriculum).length ? clean(p.curriculum) : (packs.curriculum || [
      "How the desk is run each week",
      "Setup selection on a live chart",
      "Entry, invalidation, targets",
      "Position sizing you can follow",
      "Journal template walkthrough",
      "Common mistakes to skip",
      "A process you can repeat"
    ]),
    outcomes: clean(p.outcomes).length ? clean(p.outcomes) : (packs.outcomes || [
      "Identify high-probability setups",
      "Read the chart or chain with context",
      "Use time and size with a plan",
      "Manage risk without copying trades"
    ]),
    prep: clean(p.prep).length ? clean(p.prep) : [
      "Familiarity with stocks or indices helps",
      "Know calls, puts, and expiry if this is an options desk",
      "A basic read of OI or volume is useful, not required",
      "Bring a journal and the broker you already use"
    ],
    who: whoOf(p.who).length ? whoOf(p.who) : [
      { t: "Beginners who want a desk", d: "Sit with a process instead of a tip feed." },
      { t: "Working professionals", d: "A timed program you can finish around work." },
      { t: "Traders adding a new book", d: "Learn one process, then journal it." },
      { t: "Long-term learners", d: "Use the recordings and the weekly review." }
    ],
    steps: stepsOf(p.steps).length ? stepsOf(p.steps) : [
      { n: "01", t: "Join the desk community", d: "You get the Telegram room for program notes and session reminders." },
      { n: "02", t: "Attend live inside Bizgarh", d: "Sessions run in the Bizgarh classroom. Join from this page or My Learning." },
      { n: "03", t: "Review the recording", d: "If a recording is uploaded, registered learners see it here within a day." }
    ],
    faqs: [
      { q: "Can I skip a session?", a: "Prefer not to. If you miss one, the recording — when uploaded — stays on this page for registered learners." },
      { q: "How long do I have access to recordings?", a: "One year from the day you enroll, on this same program page." },
      { q: "Will I get to ask doubts?", a: "Yes. Live Q&A is part of each session. The community room is for follow-ups, not for calls." },
      { q: "Is this investment advice?", a: "No. Bizgarh classrooms are education. You write your own process and size." }
    ],
    bio: String(p.bio || "").trim() || `${p.by} hosts this mentorship on Bizgarh. ${mentor.role || "Working trader"}. The desk is process, invalidation, and journal work — not a tip feed.`,
    role: String(p.role || "").trim() || mentor.tag || mentor.role || "Mentor"
  };
}

function mentorPriceHTML(p) {
  return `<div class="mp-price"><b>₹${Number(p.price).toLocaleString("en-IN")}</b><s>₹${Number(p.old).toLocaleString("en-IN")}</s><em>SAVE ${mentorSavePct(p)}%</em></div>`;
}

function mentorCardHTML(p) {
  const enrolled = isMentorEnrolled(p.id);
  return `<a class="mp-card wb-in" href="${mentorHref(p.id)}">
    ${mentorShotHTML(p)}
    <div class="mp-body">
      <small>${escapeHtml(webinarWhenShort(p))}</small>
      <h3>${escapeHtml(p.title)}</h3>
      <p>by ${escapeHtml(p.by)}</p>
      ${mentorPriceHTML(p)}
      ${enrolled ? `<em class="mp-in-pill">Enrolled</em>` : ""}
    </div>
  </a>`;
}

function mentorCtaHTML(p, enrolled) {
  const hasComm = mentorLiveRooms(p).length > 0;
  if (enrolled) {
    return `<a class="btn btn-primary wb-cta" href="${mentorJoinHref(p)}">Join desk ›</a>
      ${hasComm ? `<a class="btn btn-ghost wb-cta wb-wa" href="${escapeHtml(mentorCommunityUrl(p))}" target="_blank" rel="noopener">${iconSvg("chat")} Join community</a>` : ""}`;
  }
  if (mentorPhase(p) === "ended") {
    return `<span class="btn btn-ghost wb-cta is-off">This desk has ended</span>
      <button type="button" class="btn btn-ghost wb-cta" data-mentor-call="${p.id}">Request a callback</button>`;
  }
  return `<button type="button" class="btn btn-primary wb-cta" data-mentor-enroll="${p.id}">Enroll Now ›</button>
    <button type="button" class="btn btn-ghost wb-cta" data-mentor-call="${p.id}">Request a callback</button>`;
}

function enrollMentorProgram(id) {
  const desk = allMentorPrograms().find((x) => x.id === id);
  if (desk && mentorPhase(desk) === "ended") {
    sessionStorage.removeItem("tradeshalaPendingMentor");
    toast("This mentorship desk has ended");
    return;
  }
  sessionStorage.setItem("tradeshalaPendingMentor", id);
  requireAuth(() => {
    sessionStorage.removeItem("tradeshalaPendingMentor");
    const u = getUser();
    const list = mentorEnrolls();
    if (list.some((r) => r.id === id && r.email === u.email)) {
      toast("Already enrolled");
      renderMentorProgramPage();
      return;
    }
    list.push({ id, name: u.name, email: u.email, at: new Date().toISOString() });
    writeList(MENTOR_ENROLL_KEY, list);
    const p = allMentorPrograms().find((x) => x.id === id);
    pushNote({ key: "mentor:" + id, kind: "mentor", title: "You're in the mentorship desk", body: (p?.title || "Mentorship") + " is now in My Mentorship.", href: mentorHref(id) });
    sessionStorage.setItem("tradeshalaMentorPop", "1");
    toast("You're in the mentorship desk");
    if (document.getElementById("programRoot")) renderMentorProgramPage();
    else location.href = mentorHref(id);
    renderMentorListing();
    renderLive();
    renderDashboard();
    renderMyLearning();
  });
}

function requestMentorCallback(id) {
  try { sessionStorage.setItem("tradeshalaPendingMentorCall", id); } catch { /* ignore */ }
  requireAuth(() => {
    sessionStorage.removeItem("tradeshalaPendingMentorCall");
    const u = getUser();
    const p = allMentorPrograms().find((x) => x.id === id);
    const key = typeof CALL_KEY === "string" ? CALL_KEY : "tradeshalaCalls";
    const list = readList(key);
    list.push({
      id: "call-" + Date.now(),
      name: u.name,
      email: u.email,
      topic: "Mentorship · " + (p?.title || id),
      date: "",
      time: "",
      mentor: p?.by || "",
      status: "pending",
      notes: "Callback requested from mentorship page",
      at: new Date().toISOString()
    });
    writeList(key, list);
    pushNote({ key: "callback:" + id + ":" + Date.now(), kind: "call", title: "Callback requested", body: "The desk will reach you about " + (p?.title || "this mentorship") + ".", href: mentorHref(id) });
    toast("Callback requested · the desk will reach you");
  });
}

function consumePendingMentor() {
  const id = sessionStorage.getItem("tradeshalaPendingMentor");
  if (!id || !getUser()) return;
  sessionStorage.removeItem("tradeshalaPendingMentor");
  enrollMentorProgram(id);
}
function consumePendingMentorCall() {
  const id = sessionStorage.getItem("tradeshalaPendingMentorCall");
  if (!id || !getUser()) return;
  requestMentorCallback(id);
}
function consumePendingInstructorCall() {
  const name = sessionStorage.getItem("tradeshalaPendingInstructorCall");
  if (!name || !getUser()) return;
  requestInstructorCallback(name);
}
function consumePendingReview() {
  if (!getUser()) return;
  let data;
  try { data = JSON.parse(sessionStorage.getItem("tradeshalaPendingReview") || "null"); } catch { data = null; }
  if (!data?.kind || !data.id) return;
  sessionStorage.removeItem("tradeshalaPendingReview");
  const row = typeof submitLearnerReview === "function" ? submitLearnerReview(data.kind, data.id, {
    stars: data.stars,
    text: data.text,
    city: data.city
  }) : null;
  if (!row) return;
  toast("Review is live");
  if (typeof refreshDeskReviews === "function") refreshDeskReviews(data.kind, data.id);
}
function consumePendingCallForm() {
  if (!getUser()) return;
  let data;
  try { data = JSON.parse(sessionStorage.getItem("tradeshalaPendingCallForm") || "null"); } catch { data = null; }
  if (!data) return;
  sessionStorage.removeItem("tradeshalaPendingCallForm");
  const u = getUser();
  const mentorName = data.mentor || "";
  const mentor = typeof staffList === "function" ? staffList().find((s) => s.name === mentorName) : null;
  const list = typeof callRequests === "function" ? callRequests() : readList(CALL_KEY);
  list.push({
    id: "call-" + Date.now(),
    name: u.name,
    email: u.email,
    topic: data.topic || "",
    date: data.date || "",
    time: data.time || "18:00",
    mentor: mentorName,
    mentorEmail: mentor?.email || "",
    status: "pending",
    meetUrl: "",
    notes: data.notes || "",
    at: new Date().toISOString()
  });
  writeList(CALL_KEY, list);
  pushNote({ key: "call:" + list[list.length - 1].id, kind: "call", title: "1:1 call requested", body: (data.topic || "Guidance") + " is with the desk for approval.", href: "/live#call" });
  toast("1:1 call request sent to the mentor");
}

function instructorCourses(name) {
  return (typeof allCourses === "function" ? allCourses() : []).filter((c) => c.instructor === name);
}
function instructorMentorships(name) {
  return (typeof allMentorPrograms === "function" ? allMentorPrograms() : []).filter((p) => p.by === name);
}
function instructorReviews(name) {
  const courses = instructorCourses(name).map((c) => c.id);
  const desks = instructorMentorships(name).map((p) => p.id);
  const webs = (typeof listedWebinars === "function" ? listedWebinars() : []).filter((w) => w.by === name).map((w) => w.id);
  return (typeof allReviews === "function" ? allReviews() : []).filter((r) => {
    const id = r.targetId || r.courseId;
    if ((r.kind || "course") === "course") return courses.includes(id);
    if (r.kind === "mentor") return desks.includes(id);
    if (r.kind === "webinar") return webs.includes(id);
    return r.name === name;
  });
}
function requestInstructorCallback(name) {
  try { sessionStorage.setItem("tradeshalaPendingInstructorCall", name); } catch { /* ignore */ }
  requireAuth(() => {
    sessionStorage.removeItem("tradeshalaPendingInstructorCall");
    const u = getUser();
    const key = typeof CALL_KEY === "string" ? CALL_KEY : "tradeshalaCalls";
    const list = readList(key);
    list.push({
      id: "call-" + Date.now(),
      name: u.name,
      email: u.email,
      topic: "Guidance · " + name,
      date: "",
      time: "",
      mentor: name,
      status: "pending",
      notes: "Callback requested from instructor page",
      at: new Date().toISOString()
    });
    writeList(key, list);
    pushNote({ key: "callback:ins:" + name + ":" + Date.now(), kind: "call", title: "Callback requested", body: "The desk will reach you about a 1:1 with " + name + ".", href: instructorHref(name) });
    toast("Callback requested · the desk will reach you");
  });
}
function instructorMentorCardHTML(p) {
  return String(mentorCardHTML(p) || "").replace('class="mp-card wb-in"', 'class="mp-card wb-in ip-reveal"');
}
function bindInstructorReveal(root) {
  const nodes = [...(root || document).querySelectorAll(".ip-reveal")];
  if (!nodes.length) return;
  if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    nodes.forEach((n) => n.classList.add("in"));
    return;
  }
  if (!("IntersectionObserver" in window)) {
    nodes.forEach((n) => n.classList.add("in"));
    return;
  }
  const io = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      if (!e.isIntersecting) return;
      e.target.classList.add("in");
      io.unobserve(e.target);
    });
  }, { threshold: 0.12, rootMargin: "0px 0px -6% 0px" });
  nodes.forEach((n, i) => {
    n.style.setProperty("--ip-delay", (i % 6) * 70 + "ms");
    io.observe(n);
  });
}
function renderInstructorListing() {
  const root = document.getElementById("instructorsRoot");
  if (!root) return;
  if (window.BizgarhSeo) window.BizgarhSeo.apply();
  else document.title = `Instructors | ${BRAND}`;
  root.innerHTML = `<div class="ip-list-stage">
    <div class="ip-aurora" aria-hidden="true"><i></i><i></i><i></i></div>
    <div class="container">
      <div class="ip-crumb"><a href="${homeHref()}">Home</a><span>/</span><b>Instructors</b></div>
      <header class="ip-list-head">
        <p class="ip-kicker"><span class="ip-pulse"></span> The Bizgarh desk</p>
        <h1>Instructors who trade the process</h1>
        <p>Working traders and investors. Courses, live mentorship, and 1:1 guidance — not a tip feed.</p>
      </header>
    </div>
  </div>
  <div class="container ip-list-body">
    <div class="ip-list-grid">
      ${allMentors().map((m, i) => {
        const pack = instructorPack(m.name);
        const n = instructorCourses(m.name).length;
        const desks = instructorMentorships(m.name).length;
        const face = typeof traderFace === "function" ? traderFace(m) : { badge: "Expert", tone: "violet", exp: "star", years: pack.years || "8+" };
        const badgeIcon = face.badge === "Specialist" ? "specialist" : face.badge === "Coach" ? "coach" : face.badge === "Investor" ? "investor" : "expert";
        const tagIcon = face.tone === "amber" ? "clock" : face.tone === "orange" || face.tone === "teal" ? "bag" : face.tone === "blue" ? "pulse" : face.badge === "Coach" ? "bolt" : "pulse";
        return `<a class="ip-list-card tone-${escapeHtml(face.tone)} ip-reveal" href="${instructorHref(m.name)}" style="--ip-delay:${i * 70}ms">
          <span class="ip-list-shot">
            <img src="${escapeHtml(m.img)}" alt="${escapeHtml(m.name)}">
            <span class="tr-badge">${typeof traderIcon === "function" ? traderIcon(badgeIcon) : ""} ${escapeHtml(face.badge)}</span>
            ${pack.topRated ? `<span class="ip-rated">${iconSvg("star")} Top rated</span>` : ""}
            <i class="ip-list-shine" aria-hidden="true"></i>
          </span>
          <span class="ip-list-copy">
            <strong>${escapeHtml(m.name)} <i class="tr-check" aria-hidden="true"><svg viewBox="0 0 16 16"><circle cx="8" cy="8" r="8"/><path d="M4.6 8.2 7 10.5l4.5-5"/></svg></i></strong>
            <em>${escapeHtml(pack.title)}</em>
            <span class="tr-tag">${typeof traderIcon === "function" ? traderIcon(tagIcon) : ""} ${escapeHtml(m.tag)}</span>
            <span class="tr-years">${typeof traderIcon === "function" ? traderIcon(face.exp) : ""} ${escapeHtml(face.years)} Years Experience</span>
            <small>${escapeHtml(pack.learners)} learners · ${n} course${n === 1 ? "" : "s"}${desks ? ` · ${desks} desk${desks === 1 ? "" : "s"}` : ""}</small>
            <div class="ip-list-tags">${pack.tags.slice(0, 3).map((t) => `<span>${escapeHtml(t)}</span>`).join("")}</div>
          </span>
        </a>`;
      }).join("")}
    </div>
  </div>`;
  bindInstructorReveal(root);
}
function renderInstructorPage() {
  const root = document.getElementById("instructorRoot");
  if (!root) return;
  const slug = instructorSlugFromLocation();
  if (!slug) { location.replace("/instructors"); return; } // no instructor in the link: never leave the loader spinning
  const mentor = instructorBySlug(slug);
  if (!mentor) {
    root.innerHTML = `<div class="container"><div class="empty"><h3>Instructor not found</h3><a class="btn btn-primary" href="/instructors" style="margin-top:12px">All instructors</a></div></div>`;
    return;
  }
  const pack = instructorPack(mentor.name);
  const courses = instructorCourses(mentor.name);
  const desks = instructorMentorships(mentor.name);
  const reviews = instructorReviews(mentor.name);
  const lives = (typeof listedWebinars === "function" ? listedWebinars() : []).filter((w) => w.by === mentor.name);
  const stats = reviews.length
    ? { avg: (reviews.reduce((s, r) => s + Number(r.stars || 0), 0) / reviews.length).toFixed(1), count: reviews.length }
    : { avg: "4.9", count: 0 };
  const shown = courses.slice(0, 3);
  const more = courses.length > 3;
  if (window.BizgarhSeo) window.BizgarhSeo.apply();
  else document.title = `${mentor.name} | Instructor | ${BRAND}`;
  const tabs = [
    ["courses", "Courses", courses.length],
    ["mentorship", "Mentorship", desks.length],
    ["guidance", "Guidance", 1],
    ["style", "Trading style", 1]
  ].filter((t) => t[0] === "guidance" || t[0] === "style" || t[2] > 0 || t[0] === "courses");
  root.innerHTML = `<div class="ip-stage">
    <div class="ip-aurora" aria-hidden="true"><i></i><i></i><i></i></div>
    <div class="container">
      <nav class="ip-crumb">
        <a href="${homeHref()}">Home</a><span>/</span>
        <a href="/instructors">Instructors</a><span>/</span>
        <b>${escapeHtml(mentor.name)}</b>
      </nav>
      <section class="ip-hero">
        <div class="ip-hero-photo">
          <div class="ip-frame">
            <span class="ip-ring" aria-hidden="true"></span>
            <img src="${escapeHtml(mentor.img)}" alt="${escapeHtml(mentor.name)}">
          </div>
          ${pack.topRated ? `<span class="ip-rated">${iconSvg("star")} Top rated mentor</span>` : ""}
        </div>
        <div class="ip-hero-copy">
          <p class="ip-kicker"><span class="ip-pulse"></span> ${escapeHtml(pack.company)} instructor</p>
          <h1>${escapeHtml(mentor.name)}</h1>
          <p class="ip-role">${escapeHtml(pack.title)} · ${escapeHtml(pack.languages.join(" · "))}</p>
          <p class="ip-bio">${escapeHtml(pack.bio)}</p>
          <div class="ip-hero-tags">${pack.tags.map((t) => `<span>${escapeHtml(t)}</span>`).join("")}</div>
          <div class="ip-hero-actions">
            <a class="btn btn-primary" href="#ip-courses">See classrooms</a>
            <button type="button" class="btn btn-ghost ip-ghost" data-instructor-call="${escapeHtml(mentor.name)}">Request a callback</button>
          </div>
        </div>
      </section>
      <ul class="ip-stats">
        <li><b>${escapeHtml(pack.years)}</b><span>Years on the desk</span></li>
        <li><b>${escapeHtml(pack.learners)}</b><span>Learners taught</span></li>
        <li><b>${courses.length || "—"}</b><span>Classrooms</span></li>
        <li><b>${desks.length || lives.length || "—"}</b><span>Live desks</span></li>
      </ul>
    </div>
  </div>
  <div class="ip-tabs-wrap">
    <div class="container">
      <nav class="ip-tabs" aria-label="Instructor sections">
        ${tabs.map(([id, label, n], i) => `<button type="button" data-ip-tab="${id}" class="${i === 0 ? "on" : ""}">${escapeHtml(label)}${n > 1 || id === "courses" || id === "mentorship" ? `<em>${n}</em>` : ""}</button>`).join("")}
      </nav>
    </div>
  </div>
  <div class="container ip-sections">
    <section class="ip-block" id="ip-courses">
      <div class="ip-block-head ip-reveal">
        <h2>Classrooms by ${escapeHtml(mentor.name)}</h2>
        <p>Self-paced courses from this desk. Process first. Education only.</p>
      </div>
      <div class="ip-course-grid" id="ipCourseGrid">
        ${(shown.length ? shown : []).map((c) => courseCard(c, "grid-card ip-reveal")).join("") || `<p class="ip-empty">No classrooms yet.</p>`}
      </div>
      ${more ? `<button type="button" class="ip-more" data-ip-more>View more classrooms</button>` : ""}
    </section>
    ${desks.length ? `<section class="ip-block" id="ip-mentorship">
      <div class="ip-block-head ip-reveal">
        <h2>Live mentorship</h2>
        <p>Multi-week desks. Show up live. Journal after.</p>
      </div>
      <div class="mp-grid ip-mp-grid">
        ${desks.map(instructorMentorCardHTML).join("")}
      </div>
    </section>` : ""}
    <section class="ip-block" id="ip-guidance">
      <div class="ip-guide ip-reveal">
        <div class="ip-guide-copy">
          <p class="ip-kicker ip-kicker-ink"><span class="ip-pulse"></span> 1:1 desk time</p>
          <h2>Book personal guidance</h2>
          <p>A callback for your journal, risk, or a stuck setup. ${escapeHtml(mentor.name)} reviews the process — not a signal feed.</p>
          <button type="button" class="btn btn-primary" data-instructor-call="${escapeHtml(mentor.name)}">Request a callback</button>
        </div>
        <article class="ip-guide-card">
          <div class="ip-guide-photo"><img src="${escapeHtml(mentor.img)}" alt="${escapeHtml(mentor.name)}"></div>
          <p class="ip-guide-stars">★ ${escapeHtml(stats.avg)}</p>
          <h3>${escapeHtml(mentor.name)}</h3>
          <p>${escapeHtml(pack.years)} years · ${escapeHtml(pack.languages.join(" · "))}</p>
          <div class="ip-guide-tags">${pack.tags.map((t) => `<span>${escapeHtml(t)}</span>`).join("")}</div>
        </article>
      </div>
    </section>
    <section class="ip-block" id="ip-style">
      <div class="ip-block-head ip-reveal">
        <h2>Teaching style &amp; philosophy</h2>
        <p>How this desk thinks about risk, size, and the week.</p>
      </div>
      <div class="ip-style">
        <blockquote class="ip-style-board ip-reveal">
          <i class="ip-style-glow" aria-hidden="true"></i>
          <span class="ip-style-mark" aria-hidden="true">“</span>
          <p>${escapeHtml(pack.quote)}</p>
          <footer>
            <img src="${escapeHtml(mentor.img)}" alt="">
            <div>
              <b>${escapeHtml(mentor.name)}</b>
              <small>${escapeHtml(pack.title)}</small>
            </div>
          </footer>
        </blockquote>
        <ol class="ip-pillars">
          ${pack.pillars.map((p, i) => `<li class="ip-reveal">
            <em>${String(i + 1).padStart(2, "0")}</em>
            <h3>${escapeHtml(p.t)}</h3>
            <p>${escapeHtml(p.d)}</p>
          </li>`).join("")}
        </ol>
      </div>
    </section>
  </div>`;

  const moreBtn = root.querySelector("[data-ip-more]");
  moreBtn?.addEventListener("click", () => {
    const grid = document.getElementById("ipCourseGrid");
    if (grid) {
      grid.innerHTML = courses.map((c) => courseCard(c, "grid-card ip-reveal")).join("");
      bindInstructorReveal(grid);
    }
    moreBtn.remove();
  });
  const tabBtns = [...root.querySelectorAll("[data-ip-tab]")];
  const setTab = (id) => {
    tabBtns.forEach((b) => b.classList.toggle("on", b.dataset.ipTab === id));
    const el = document.getElementById("ip-" + id);
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  tabBtns.forEach((btn) => btn.addEventListener("click", () => setTab(btn.dataset.ipTab)));
  root.querySelectorAll('a[href^="#ip-"]').forEach((a) => {
    a.addEventListener("click", (e) => {
      const id = a.getAttribute("href").slice(1);
      const el = document.getElementById(id);
      if (!el) return;
      e.preventDefault();
      setTab(id.replace(/^ip-/, ""));
    });
  });
  const io = "IntersectionObserver" in window
    ? new IntersectionObserver((entries) => {
      const vis = entries.filter((e) => e.isIntersecting).sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
      if (!vis) return;
      const id = vis.target.id.replace(/^ip-/, "");
      tabBtns.forEach((b) => b.classList.toggle("on", b.dataset.ipTab === id));
    }, { rootMargin: "-35% 0px -50% 0px", threshold: [0.15, 0.4] })
    : null;
  if (io) tabs.forEach(([id]) => {
    const el = document.getElementById("ip-" + id);
    if (el) io.observe(el);
  });
  bindInstructorReveal(root);
}

function ensureMentorLive(p) {
  const list = rawLives();
  if (list.some((x) => x.id === p.id)) return p.id;
  list.push({
    id: p.id,
    title: p.title,
    by: p.by,
    at: p.at,
    when: formatLiveWhen(p.at),
    duration: "90 min",
    kind: "class",
    hostEmail: p.ownerEmail || "",
    mentorId: p.id,
    notes: p.blurb,
    status: "scheduled",
    joinUrl: ""
  });
  saveWebinars(list);
  return p.id;
}

function mentorSessionLiveId(p, lesson, index) {
  return (lesson && lesson.id) || (p.id + "-l" + index);
}

function ensureMentorSessionLive(p, lesson, index) {
  const id = mentorSessionLiveId(p, lesson, index);
  const list = rawLives();
  const staff = typeof getStaffSession === "function" ? getStaffSession() : null;
  const i = list.findIndex((x) => x.id === id);
  const row = {
    id,
    title: (p.title || "Mentorship") + " · " + (lesson?.t || "Live session"),
    by: p.by,
    at: lesson?.at || p.at,
    when: formatLiveWhen(lesson?.at || p.at),
    duration: lesson?.dur || "60 min",
    kind: "class",
    hostEmail: p.ownerEmail || staff?.email || "",
    ownerEmail: p.ownerEmail || "",
    mentorId: p.id,
    sessionIndex: index,
    notes: lesson?.notes || p.blurb || "",
    status: lesson?.status || (i >= 0 ? list[i].status : "scheduled"),
    joinUrl: ""
  };
  if (i >= 0) list[i] = { ...list[i], ...row, status: list[i].status || row.status };
  else list.push(row);
  saveWebinars(list);
  return id;
}

function mentorJoinHref(p, sessionIndex) {
  const lessons = typeof mentorLessonsFor === "function" ? mentorLessonsFor(p.id) : [];
  const idx = Number.isInteger(sessionIndex)
    ? sessionIndex
    : lessons.findIndex((l) => (l.mode || "live") === "live" && l.status === "live");
  if (idx >= 0 && lessons[idx] && (lessons[idx].mode || "live") === "live") {
    return "/live-room?id=" + encodeURIComponent(mentorSessionLiveId(p, lessons[idx], idx));
  }
  return "/live-room?id=" + encodeURIComponent(p.id);
}

function startMentorSessionAsHost(programId, index, goRoom) {
  const p = (typeof mentorProgramById === "function" ? mentorProgramById(programId) : null)
    || allMentorPrograms().find((x) => x.id === programId);
  if (!p) {
    toast("Mentorship not found");
    return null;
  }
  const lessons = mentorLessonsFor(p.id);
  const lesson = lessons[index];
  if (!lesson || (lesson.mode || "live") === "recorded") {
    toast("This session is a recording");
    return null;
  }
  const id = ensureMentorSessionLive(p, lesson, index);
  lessons[index] = { ...lesson, id, status: "live", mode: "live" };
  setMentorLessons(p.id, lessons);
  const staff = getStaffSession();
  updateLive(id, { status: "live", hostEmail: p.ownerEmail || staff?.email || "" });
  toast("Session is live · students can join now");
  if (goRoom !== false) location.href = webinarHostRoomHref(id);
  return id;
}

function downloadMentorCurriculum(id) {
  const p = allMentorPrograms().find((x) => x.id === id);
  if (!p) return;
  const pack = mentorPack(p);
  const text = [p.title, "by " + p.by, "", "Live curriculum", ...pack.curriculum.map((x, i) => `${i + 1}. ${x}`)].join("\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type: "text/plain" }));
  a.download = p.id + "-curriculum.txt";
  a.click();
}

function renderMentorListing() {
  const root = document.getElementById("mentorRoot");
  const strip = document.getElementById("mentorHomeList");
  const programs = allMentorPrograms();
  const upcoming = programs.filter((p) => mentorPhase(p) === "upcoming");
  const ongoing = programs.filter((p) => mentorPhase(p) === "ongoing");
  const listHTML = (rows, none) => rows.map(mentorCardHTML).join("") || emptyCardHTML(none, "New desks are announced here first. Book a 1:1 call meanwhile.", "/live#call", "Book a 1:1 call");
  if (root) {
    if (window.BizgarhSeo) window.BizgarhSeo.apply();
    else document.title = `Mentorship Programs | ${BRAND}`;
    root.innerHTML = `<div class="container">
      <div class="wb-crumb wb-in"><a href="${homeHref()}">Home</a> · Mentorship Programs</div>
      <div class="mp-head wb-in">
        <h1>Live Mentorship Programs</h1>
        <p>${iconSvg("wifi")} ${upcoming.length} upcoming · ${iconSvg("users")} ${ongoing.length} ongoing</p>
        <small>Education only. Bizgarh does not give investment advice or manage portfolios.</small>
      </div>
      <h2 class="wb-list-kicker" data-wb>Upcoming Mentorship Programs</h2>
      <div class="mp-grid">${listHTML(upcoming, "No upcoming programs right now")}</div>
      <h2 class="wb-list-kicker" data-wb>Ongoing Mentorship Programs</h2>
      <div class="mp-grid">${listHTML(ongoing, "No programs running right now")}</div>
      ${faqSectionHTML(FAQ_SETS.mentorList)}
    </div>`;
    bindWbMotion(root);
    bindFaqs(root);
  }
  if (strip) {
    const stripRows = upcoming.concat(ongoing);
    // Nothing to show: drop the whole block instead of leaving a heading over a blank gap.
    const stripSec = strip.closest("section");
    if (stripSec) stripSec.hidden = !stripRows.length;
    strip.innerHTML = `<div class="row-between">
      <div><h2>Mentorship programs</h2><p class="muted">Guided desks with working traders. Enroll, then join live inside Bizgarh.</p></div>
      <a class="btn btn-ghost" href="/mentorship">View all →</a>
    </div>
    <div class="mp-grid" style="margin-top:18px">${upcoming.concat(ongoing).slice(0, 3).map(mentorCardHTML).join("")}</div>`;
  }
}

function renderMentorProgramPage() {
  const root = document.getElementById("programRoot");
  if (!root) return;
  const id = new URLSearchParams(location.search).get("id");
  const preview = typeof staffMentorPreview === "function" ? staffMentorPreview() : "";
  if (!id && !preview) { location.replace("/mentorship"); return; }
  const p = (typeof mentorProgramById === "function" ? mentorProgramById(id) : null)
    || allMentorPrograms().find((x) => x.id === id)
    || (preview ? allMentorPrograms()[0] : null);
  if (!p || (p.unpublished && !preview)) {
    root.innerHTML = `<div class="container"><div class="empty"><h3>Program not found</h3><a class="btn btn-primary" href="/mentorship" style="margin-top:12px">All programs</a></div></div>`;
    return;
  }
  const pack = mentorPack(p);
  const enrolled = typeof mentorOwnedForPage === "function" ? mentorOwnedForPage(p) : isMentorEnrolled(p.id);
  const ended = mentorPhase(p) === "ended";
  const liveRooms = mentorLiveRooms(p);
  const just = sessionStorage.getItem("tradeshalaMentorPop") === "1";
  if (just) sessionStorage.removeItem("tradeshalaMentorPop");
  const seats = mentorSeatsLeft(p);
  const start = webinarStart(p);
  if (window.BizgarhSeo) window.BizgarhSeo.apply();
  else document.title = `${p.title} | Mentorship | ${BRAND}`;
  root.innerHTML = `<div class="container">
    <div class="wb-crumb wb-in"><a href="${homeHref()}">Home</a> · <a href="/mentorship">Mentorship Programs</a> · ${escapeHtml(p.title)}</div>
    <section class="mp-hero${just ? " wb-just-in" : ""}">
      <div class="mp-hero-copy wb-in">
        ${enrolled ? `<span class="wb-pill in">Already enrolled</span>` : `<span class="wb-pill">${escapeHtml(p.tag)} mentorship</span>`}
        <h1>${escapeHtml(p.title)}</h1>
        <p class="wb-by">${escapeHtml(p.blurb)}</p>
        <div class="mp-when">
          <b>${new Date(p.at).toLocaleString("en-IN", { month: "short" }).toUpperCase()}<span>${new Date(p.at).getDate()}</span></b>
          <div>
            <strong>${ended ? "Started on" : "Starts on"} ${escapeHtml(webinarDateLabel(p))}</strong>
            <small>${escapeHtml(webinarTimeLabel({ ...p, durationMinutes: 60 }))}</small>
          </div>
        </div>
        ${mentorPriceHTML(p)}
        <div class="wb-hero-ctas">${mentorCtaHTML(p, enrolled)}</div>
      </div>
      ${mentorShotHTML(p, "mp-hero-shot wb-in")}
    </section>
    <div class="mp-strip" data-wb>
      <span>${iconSvg("clock")} ${p.hours}+ hours of teaching</span>
      <span>${iconSvg("headset")} Doubt solving live on Bizgarh</span>
      <span>${iconSvg("chat")} Exclusive desk community</span>
      <span>${iconSvg("play")} 1 year access to recordings</span>
    </div>
    <div id="mpPlayer" class="mp-player" hidden></div>
    ${mentorOverviewCardHTML(p, enrolled)}
    ${liveRooms.length ? `<section class="cd-card cd-community-card cd-community ${enrolled ? "is-open" : "is-locked"}" id="deskRooms">
      <div class="cd-ov-head">
        <h2>Community</h2>
        <p class="cd-ov-meta">${enrolled ? `<span class="cd-comm-open">Members only</span>` : `<span class="cd-lock-badge">${iconSvg("lock")} Locked</span>`}</p>
      </div>
      ${deskRoomsGridHTML(enrolled, "Enroll to open " + liveRooms.map((r) => r.label).join(", ") + ".", mentorRoomsOf(p.id))}
    </section>` : ""}
    ${itemReviewsBlockHTML("mentor", p.id)}
    ${mentorPhase(p) === "ended" ? pathNudgeHTML(p.title, "mentor", p.id, "live-end") : ""}
    <section class="wb-block" data-wb>
      <h2>What you will learn</h2>
      <div class="mp-learn">${pack.learn.map((x) => `<p>${iconSvg("check")} <span>${escapeHtml(x)}</span></p>`).join("")}</div>
    </section>
    <section class="mp-overview" data-wb>
      <h2>Program overview</h2>
      <div class="mp-ov-facts">
        <div><small>${ended ? "Started" : "Starts on"}</small><b>${escapeHtml(webinarDateLabel(p))}</b></div>
        <div><small>Duration</small><b>${p.weeks} weeks</b></div>
        <div><small>Sessions</small><b>${p.sessions} live sessions</b></div>
      </div>
      <div class="mp-curr-h">
        <h3>Live curriculum</h3>
        <button type="button" class="btn btn-ghost" data-curr="${p.id}">${iconSvg("download")} Download curriculum</button>
      </div>
      <ul class="mp-curr">${pack.curriculum.map((x) => `<li>${iconSvg("check")} ${escapeHtml(x)}</li>`).join("")}</ul>
    </section>
    <section class="wb-block" data-wb>
      <h2>What you will be able to do after this program</h2>
      <div class="mp-out">${pack.outcomes.map((x, i) => `<article><b>${iconSvg(["target", "bars", "clock", "flag"][i] || "check")}</b><p>${escapeHtml(x)}</p></article>`).join("")}</div>
    </section>
    <section class="wb-block mp-instructor" data-wb>
      <h2>Know your instructor</h2>
      <div class="mp-ins">
        <img src="${photoFor(p.by)}" alt="">
        <div>
          <h3><a href="${instructorHref(p.by)}">${escapeHtml(p.by)}</a></h3>
          <p>${escapeHtml(pack.bio)}</p>
          <div class="mp-ins-tags"><span>${escapeHtml(pack.role)}</span><span>Full-time desk</span><span>Bizgarh mentor</span></div>
          <a class="btn btn-ghost" href="${instructorHref(p.by)}">View instructor profile</a>
        </div>
      </div>
    </section>
    <section class="wb-block" data-wb>
      <h2>Key concepts you should know before joining</h2>
      <div class="mp-prep">${pack.prep.map((x) => `<p>${iconSvg("check")} <span>${escapeHtml(x)}</span></p>`).join("")}</div>
    </section>
    <section class="wb-block" data-wb>
      <h2>Who is this program for</h2>
      <div class="mp-who">${pack.who.map((x) => `<article><b>${iconSvg("users")}</b><strong>${escapeHtml(x.t)}</strong><p>${escapeHtml(x.d)}</p></article>`).join("")}</div>
    </section>
    <section class="wb-block" data-wb>
      <h2>How will this program work?</h2>
      <div class="mp-steps">${pack.steps.map((s) => `<article><em>${s.n}</em><h3>${escapeHtml(s.t)}</h3><p>${escapeHtml(s.d)}</p></article>`).join("")}</div>
      <p class="mp-note">The ideas shared on this desk are education only — not investment advice. You write your own process and size.</p>
    </section>
    <section class="mp-seats" data-wb>
      <div>
        <b>${ended ? "This desk has ended" : "First session starts on " + escapeHtml(webinarDateLabel(p))}</b>
        <small>${ended ? "Recordings stay open for enrolled learners" : "Only " + seats + " seats left"}</small>
      </div>
      ${enrolled ? `<a class="btn btn-primary" href="${mentorJoinHref(p)}">Join desk ›</a>` : ended ? `<span class="btn btn-ghost is-off">Enrollment closed</span>` : `<button type="button" class="btn btn-primary" data-mentor-enroll="${p.id}">Enroll Now ›</button>`}
    </section>
    <section class="wb-block" data-wb>
      <h2>Frequently Asked Questions</h2>
      <div class="wb-faqs">${FAQ_SETS.mentorship.map((f, i) => `
        <article class="wb-faq${i === 0 ? " open" : ""}">
          <button type="button" data-faq>${escapeHtml(f.q)}<i></i></button>
          <div class="ans"><p>${escapeHtml(f.a)}</p></div>
        </article>`).join("")}</div>
    </section>
  </div>
  <div class="mp-stick">
    <div class="mp-stick-in">
      <span>${ended ? "Started on" : "Starts on"} <b>${escapeHtml(webinarDateLabel(p))}</b></span>
      <span>Duration <b>${p.weeks} weeks</b></span>
      <span>Price <b>₹${Number(p.price).toLocaleString("en-IN")}</b> <s>₹${Number(p.old).toLocaleString("en-IN")}</s></span>
      <div class="mp-stick-cta">${mentorCtaHTML(p, enrolled)}</div>
    </div>
  </div>`;
  bindWbMotion(root);
  startWbCountdown(root);
  bindFaqs(root);
  bindOverviewExtras(root);
  root.querySelectorAll(".cd-sec-h").forEach((btn) => {
    btn.addEventListener("click", () => {
      const sec = btn.parentElement;
      const open = !sec.classList.contains("open");
      sec.classList.toggle("open", open);
      btn.setAttribute("aria-expanded", open ? "true" : "false");
    });
  });
  root.querySelectorAll("[data-mp-lesson]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const lesson = mentorLessonsFor(p.id)[Number(btn.dataset.mpLesson)];
      if (!lesson) return;
      if ((lesson.mode || "live") === "live") {
        location.href = mentorJoinHref(p, Number(btn.dataset.mpLesson));
        return;
      }
      playMentorRecording(lesson);
    });
  });
  root.querySelector("[data-curr]")?.addEventListener("click", () => downloadMentorCurriculum(p.id));
}

function saveWebinars(list) {
  const cleaned = (Array.isArray(list) ? list : []).filter((w) => !isDemoWebinarId(w?.id));
  writeList(LIVE_KEY, cleaned);
  // Mentorship class rows stay local; webinar rows sync via shared KV.
  if (typeof scheduleWebinarsPush === "function") scheduleWebinarsPush();
}
function updateLive(id, patch) {
  const list = rawLives();
  const i = list.findIndex((x) => x.id === id);
  if (i < 0) return null;
  list[i] = { ...list[i], ...patch };
  saveWebinars(list);
  return list[i];
}
function getStaffSession() {
  try { return JSON.parse(localStorage.getItem(STAFF_SESSION_KEY) || "null"); } catch { return null; }
}
function setStaffSession(staff) { localStorage.setItem(STAFF_SESSION_KEY, JSON.stringify(staff)); }
function clearStaffSession() { localStorage.removeItem(STAFF_SESSION_KEY); }
function staffList() { return readList(STAFF_KEY); }
function courseOwners() {
  try { return JSON.parse(localStorage.getItem(COURSE_OWNERS_KEY) || "{}"); } catch { return {}; }
}
function setCourseOwners(map) { localStorage.setItem(COURSE_OWNERS_KEY, JSON.stringify(map)); }
function ownerEmailOf(course) {
  if (course.ownerEmail) return course.ownerEmail;
  const map = courseOwners();
  if (map[course.id]) return map[course.id];
  const staff = staffList().find((s) => s.name === course.instructor && (s.role === "creator" || s.creatorEnabled || s.role === "subadmin"));
  return staff?.email || "";
}
(function mergeExtraCovers() {
  extraCourses().forEach((c) => {
    if (!COVERS[c.cover]) COVERS[c.cover] = { bg: "linear-gradient(135deg,#4f46e5,#1e1b4b)", title: (c.title || "COURSE").slice(0, 14).toUpperCase(), sub: c.instructor || "Bizgarh" };
  });
})();

let __toastTimer = null;
function toast(text) {
  let el = document.getElementById("toast");
  if (!el) {
    el = document.createElement("div");
    el.id = "toast";
    el.className = "toast";
    el.setAttribute("role", "status");
    el.setAttribute("aria-live", "polite");
    document.body.appendChild(el);
  }
  el.textContent = text;
  el.classList.add("show");
  clearTimeout(__toastTimer);
  __toastTimer = setTimeout(() => el.classList.remove("show"), 3800);
}


/* desk379: every paid course costs base price + 18% GST + 2% platform fee. The catalog keeps
   the base price; listings show the final price and checkout shows the breakdown.
   Keep in sync with functions/_shared/pricing.js (the server charges this total). */
const COURSE_GST_PERCENT = 18;
const COURSE_PLATFORM_FEE_PERCENT = 2;
function coursePriceBreakdown(basePrice) {
  const basePaise = Math.max(0, Math.round((Number(basePrice) || 0) * 100));
  const gstPaise = Math.round(basePaise * COURSE_GST_PERCENT / 100);
  const feePaise = Math.round(basePaise * COURSE_PLATFORM_FEE_PERCENT / 100);
  return {
    base: basePaise / 100,
    gst: gstPaise / 100,
    platformFee: feePaise / 100,
    total: (basePaise + gstPaise + feePaise) / 100
  };
}
function courseFinalPrice(basePrice) {
  return coursePriceBreakdown(basePrice).total;
}
/** ₹538.80 for paise amounts, ₹1,200 for whole rupees. */
function rupeeAmount(n) {
  const v = Math.round((Number(n) || 0) * 100) / 100;
  const frac = Math.round(v * 100) % 100 !== 0;
  return "₹" + v.toLocaleString("en-IN", { minimumFractionDigits: frac ? 2 : 0, maximumFractionDigits: 2 });
}
function coursePriceBreakdownHTML(basePrice) {
  const b = coursePriceBreakdown(basePrice);
  return `<dl class="price-breakdown">
      <div><dt>Course price</dt><dd>${rupeeAmount(b.base)}</dd></div>
      <div><dt>GST (${COURSE_GST_PERCENT}%)</dt><dd>${rupeeAmount(b.gst)}</dd></div>
      <div><dt>Platform fee (${COURSE_PLATFORM_FEE_PERCENT}%)</dt><dd>${rupeeAmount(b.platformFee)}</dd></div>
      <div class="price-breakdown-total"><dt>Total payable</dt><dd>${rupeeAmount(b.total)}</dd></div>
    </dl>`;
}
window.coursePriceBreakdown = coursePriceBreakdown;
window.courseFinalPrice = courseFinalPrice;
function savePct(c) {
  const price = courseFinalPrice(c.price);
  const old = Number(c.old);
  if (!old || !price || old <= price) return 0;
  return Math.round((1 - price / old) * 100);
}

function courseCard(c, extra = "") {
  const href = `/course?id=${c.id}`;
  const pct = savePct(c);
  const rupee = (n) => `₹${Number(n).toLocaleString("en-IN")}`;
  const oldN = Number(c.old) || 0;
  const priceRow = `<div class="price">${rupeeAmount(courseFinalPrice(c.price))}${oldN > courseFinalPrice(c.price) ? ` <s>${rupee(oldN)}</s>` : ""}${pct ? ` <span class="save">SAVE ${pct}%</span>` : ""}</div>`;
  return `<a class="course-card ${extra}" href="${href}">
    ${courseThumbHTML(c)}
    <div class="course-body">
      <div class="course-head">
        <div class="course-title">${escapeHtml(c.title)}</div>
        <span class="star">★ ${escapeHtml(c.rating || "4.8")}</span>
      </div>
      <div class="meta">${escapeHtml(typeof courseLearnersDisplay === "function" ? courseLearnersDisplay(c) : (c.learners || "New"))} learners • by ${escapeHtml(c.instructor)}</div>
      ${priceRow}
    </div>
  </a>`;
}

function courseSearchHay(c) {
  const pack = typeof instructorPack === "function" ? instructorPack(c.instructor) : {};
  const cover = (typeof COVERS === "object" && COVERS[c.cover]) || {};
  const catTitle = typeof catLabel === "function" ? catLabel(c.cat) : c.cat;
  return [
    c.title, c.instructor, c.id, c.cat, catTitle, c.cover, c.tag, c.blurb,
    pack.title, pack.tag, Array.isArray(pack.tags) ? pack.tags.join(" ") : "",
    pack.bio, String(cover.title || "").replace(/<br\/?>/gi, " "), cover.sub,
    "share market stock market",
    c.cat === "hindi" ? "hindi हिंदी शेयर मार्केट share market hindi" : "",
    CERT_COURSE_IDS.includes(c.id) ? "finance certification exam" : ""
  ].join(" ").toLowerCase();
}
function courseMatchesQuery(c, query) {
  const q = String(query || "").trim().toLowerCase();
  return !q || courseSearchHay(c).includes(q);
}
function renderCourses(target, filter = "trending", asGrid = false, query = "") {
  const el = document.querySelector(target);
  if (!el) return;
  const list = allCourses().filter((c) => courseMatchesQuery(c, query) && courseMatchesFilter(c, filter));
  el.innerHTML = list.length
    ? list.map((c) => courseCard(c, asGrid ? "grid-card" : "")).join("")
    : `<div class="empty"><h3>No courses match this search</h3><p class="muted">Try options, Hindi, Nifty, or a mentor name.</p><a class="btn btn-primary" href="/courses" style="margin-top:12px">All courses</a></div>`;
}

function liveMegaHTML() {
  const cards = (typeof listedWebinars === "function" ? listedWebinars() : allWebinars()).filter((w) => w.status !== "ended").slice(0, 3).map((w, i) => `
    <a class="mega-web" href="${webinarHref(w.id)}">
      ${webinarBannerHTML(w, i)}
      <div class="mega-web-meta">
        <small>${escapeHtml(w.when || webinarWhenShort(w))}</small>
        <b>${escapeHtml(w.title)}</b>
        <span>by ${escapeHtml(w.by)}</span>
      </div>
    </a>`).join("");
  return `
    <div class="dropdown mega-live">
      <div class="mega-left">
        <a href="/live#webinars">
          <span class="mega-ico">${iconSvg("wifi")}</span>
          <span><strong>Webinars</strong><em>Value packed interactive sessions led by expert traders</em></span>
        </a>
        <a href="/mentorship">
          <span class="mega-ico">${iconSvg("users")}</span>
          <span><strong>Mentorship Programs</strong><em>Learn from training and online sessions with stock market experts</em></span>
        </a>
        <a href="/live#call">
          <span class="mega-ico">${iconSvg("headset")}</span>
          <span><strong>1:1 Guidance</strong><em>Guidance calls with experts to discuss strategy, setups, and risk</em></span>
        </a>
      </div>
      <div class="mega-right">
        <div class="mega-kicker">Upcoming live webinars</div>
        <div class="mega-webs">${cards}</div>
        <a class="btn btn-primary" href="/live">View All Webinars →</a>
      </div>
    </div>`;
}

function headerAuthHTML(place) {
  const user = getUser();
  if (!user) {
    return `<button class="btn btn-ghost" type="button" data-open="loginModal">Login</button><button class="btn btn-primary" type="button" data-open="signupModal">Sign Up</button>`;
  }
  const first = escapeHtml(user.name.split(" ")[0]);
  const role = staffAccessRole(user.email);
  const initials = escapeHtml(userInitials(user.name));
  const photo = learnerPhotoUrl(user);
  const avatarInner = photo
    ? `<img src="${escapeHtml(photo)}" alt="">`
    : initials;
  const avatarClass = photo ? "hdr-avatar acct-btn has-photo" : "hdr-avatar acct-btn";
  if (place === "mobile") {
    return `<a class="btn btn-ghost" href="/dashboard">My Dashboard</a>
      <a class="btn btn-primary" href="/learning">My Learning</a>
      <a class="btn btn-ghost" href="/account">My Profile</a>
      ${role ? `<a class="btn btn-primary js-open-admin" href="/control">Admin panel</a>` : ""}
      <button class="btn btn-ghost js-logout" type="button">Logout</button>`;
  }
  return `${noteBellHTML()}
    <div class="acct-wrap">
      <button class="${avatarClass}" type="button" aria-haspopup="true" aria-expanded="false" aria-label="${first}">${avatarInner}</button>
      <div class="acct-menu" role="menu">
        <a href="/dashboard">${iconSvg("chart")} My Dashboard</a>
        <a href="/learning">${iconSvg("play")} My Learning</a>
        <a href="/account">${iconSvg("users")} My Profile</a>
        ${role ? `<a class="js-open-admin" href="/control">${iconSvg("lock")} Admin panel</a>` : ""}
        <a href="/contact">${iconSvg("headset")} Help</a>
        <button type="button" class="js-logout">${iconSvg("share")} Logout</button>
      </div>
    </div>`;
}

function headerHTML() {
  const authDesk = headerAuthHTML("desk");
  const authMobile = headerAuthHTML("mobile");
  const courseLinks = CATEGORIES.map((c) => `
    <a href="/courses?cat=${courseFilterFromCat(c.id)}#library">
      <span class="mega-ico" style="background:${c.tint};color:${c.color}">${iconSvg(c.icon)}</span>
      ${c.title}
    </a>`).join("");
  return `
  <header class="header">
    <div class="container header-inner">
      <a class="logo" href="${homeHref()}">${brandLogoHTML("h")}</a>
      <nav class="nav">
        <div class="nav-item mega">
          <a class="nav-link" href="/courses">Courses</a>
          <div class="dropdown mega-courses">${courseLinks}</div>
        </div>
        <div class="nav-item mega">
          <a class="nav-link" href="/live">Live <i class="live-dot-nav"></i></a>
          ${liveMegaHTML()}
        </div>
        <a class="nav-link" href="/about">About</a>
      </nav>
      <form class="search-wrap" id="searchForm" action="/courses" method="get" role="search">
        <input id="searchInput" name="q" type="search" placeholder="Search courses, mentors..." autocomplete="off" enterkeyhint="search">
        <button class="search-btn" type="submit" aria-label="Search">⌕</button>
        <div class="search-panel" id="searchPanel"><div id="searchResults"></div></div>
      </form>
      <div class="header-actions" id="headerActions">${authDesk}</div>
      <button class="menu-toggle" id="menuToggle" type="button" aria-label="Open menu" aria-expanded="false" aria-controls="mobileNav">
        <span></span><span></span><span></span>
      </button>
    </div>
  </header>
  <div class="nav-scrim" id="navScrim"></div>
  <nav class="mobile-nav" id="mobileNav" aria-label="Menu">
    <form class="mnav-search" id="mobileSearchForm">
      <input id="mobileSearchInput" type="search" placeholder="Search courses, mentors..." autocomplete="off" enterkeyhint="search">
      <button type="submit" aria-label="Search">⌕</button>
    </form>
    <a href="/courses">Courses</a>
    <a href="/live">Live classes</a>
    <a href="/about">About</a>
    ${getUser() ? "" : `<a href="/dashboard">My Dashboard</a>
    <a href="/learning">My Learning</a>`}
    <a href="/contact">Help</a>
    <a href="${PLAY_STORE_URL}" target="_blank" rel="noopener noreferrer">Get the app</a>
    <div class="mnav-auth">${authMobile}</div>
  </nav>`;
}

const PLAY_STORE_URL = "https://play.google.com/store/apps/details?id=com.bizgarh.bizgarh_mobile"; // desk400: also in links.html and rehan.html

function footerHTML() {
  return `
  <footer class="footer">
    <div class="container">
      <div class="footer-main">
        <div class="footer-brand">
          <a class="logo" href="${homeHref()}">${brandLogoHTML()}</a>
          <p>A learning platform for aspiring traders and investors. Learn from top market experts, build practical skills, and understand the market beyond tips.</p>
          <a class="footer-mail" href="mailto:desk@bizgarh.com">desk@bizgarh.com</a>
          <a class="footer-app" href="${PLAY_STORE_URL}" target="_blank" rel="noopener noreferrer"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#00a0ff" d="M4.2 2.6a1.6 1.6 0 0 0-.5 1.2v16.4c0 .5.2.9.5 1.2L13.4 12z"/><path fill="#00d76a" d="M4.2 2.6 13.4 12l3-3L6 2.8c-.7-.4-1.3-.5-1.8-.2z"/><path fill="#ff3a44" d="M4.2 21.4c.5.3 1.1.2 1.8-.2L16.4 15l-3-3z"/><path fill="#ffc900" d="m13.4 12 3 3 3.6-2.1c1-.6 1-1.4 0-1.9L16.4 9z"/></svg><span>Get the app on<b>Google Play</b></span></a>
        </div>
        <nav class="footer-nav" aria-label="Footer">
          <div>
            <h2>Classroom</h2>
            <a href="/courses">All Courses</a>
            <a href="/option-trading-course">Option trading course</a>
            <a href="/technical-analysis-course">Technical analysis Courses</a>
            <a href="/live">Live webinars</a>
            <a href="/mentorship">Trading mentorship</a>
          </div>
          <div>
            <h2>Company</h2>
            <a href="/about">About Us</a>
            <a href="/become-a-creator">Become a Creator</a>
            <a href="/instructors">Instructors</a>
            <a href="/reviews">Reviews</a>
            <a href="/contact">Help &amp; Support</a>
            <a href="/terms">Terms of Usage</a>
            <a href="/privacy">Privacy Policy</a>
            <a href="/data-deletion">Data deletion</a>
            <a href="/refund">Refund Policy</a>
          </div>
        </nav>
      </div>
      <div class="footer-bar">
        <div class="footer-bottom">
          <p>© 2026 Bizgarh Media Ventures Pvt. Ltd</p>
          <p>Educational content only. Not investment advice.</p>
        </div>
        <div class="footer-follow">
          <span>Follow us</span>
          <nav class="footer-soc" aria-label="Social">${footerSocialHTML()}</nav>
        </div>
      </div>
    </div>
  </footer>
  ${authOverlaysHTML()}
  <button class="to-top" id="toTop">↑</button>`;
}

function authOverlaysHTML() {
  return `
  <div class="overlay" id="loginModal">
    <form class="modal auth-modal" id="loginForm">
      <button type="button" class="close-x" data-close>×</button>
      <h3>Welcome back</h3>
      <p class="muted">Login to continue your lessons.</p>
      ${authSocialHTML()}
      <div class="field"><label>Email</label><input name="email" type="email" inputmode="email" autocomplete="email" autocapitalize="none" autocorrect="off" spellcheck="false" required placeholder="you@example.com"></div>
      <div class="field"><label>Password</label><input name="password" type="password" autocomplete="current-password" required minlength="4"></div>
      <div class="auth-forgot-row">
        <button type="button" data-open="emailOtpLoginModal">Login with Email OTP</button>
        <button type="button" data-open="forgotModal">Forgot password?</button>
      </div>
      <p class="auth-status hidden" id="loginStatus" role="alert" aria-live="polite"></p>
      <button class="btn btn-primary btn-block btn-shine" type="submit">Login</button>
      <div class="switch">New here? <button type="button" data-open="signupModal">Create account</button></div>
    </form>
  </div>
  <div class="overlay" id="emailOtpLoginModal">
    <form class="modal auth-modal" id="emailOtpLoginForm">
      <button type="button" class="close-x" data-close>×</button>
      <h3>Login with Email OTP</h3>
      <p class="muted">We will email a 6-digit verification code to your inbox.</p>
      ${authSocialHTML()}
      <div class="field"><label>Email</label><input name="email" type="email" inputmode="email" autocomplete="email" autocapitalize="none" autocorrect="off" spellcheck="false" required placeholder="you@example.com"></div>
      <p class="auth-status hidden" id="emailOtpLoginStatus" role="alert" aria-live="polite"></p>
      <button class="btn btn-primary btn-block btn-shine" type="submit">Send verification code</button>
      <div class="switch"><button type="button" data-open="loginModal">Back to password login</button></div>
    </form>
  </div>
  <div class="overlay" id="signupModal">
    <form class="modal auth-modal" id="signupForm">
      <button type="button" class="close-x" data-close>×</button>
      <h3>Join Bizgarh</h3>
      <p class="muted">Create an account to enroll and track progress.</p>
      ${authSocialHTML()}
      <div class="field"><label>Name</label><input name="name" autocomplete="name" required></div>
      <div class="field"><label>Email</label><input name="email" type="email" inputmode="email" autocomplete="email" autocapitalize="none" autocorrect="off" spellcheck="false" required placeholder="you@example.com"></div>
      <div class="field"><label>Mobile <span class="muted">(optional)</span></label><input name="phone" type="tel" inputmode="tel" autocomplete="tel" placeholder="+91…"></div>
      <div class="field"><label>Password</label><input name="password" type="password" autocomplete="new-password" required minlength="4"></div>
      <div class="field" id="inviteFieldWrap"><label>Invite / affiliate code</label><input name="code" autocapitalize="none" autocorrect="off" spellcheck="false" placeholder="Optional unless invite-only"></div>
      <p class="muted" id="signupNote"></p>
      <p class="auth-status hidden" id="signupStatus" role="alert" aria-live="polite"></p>
      <button class="btn btn-primary btn-block btn-shine" type="submit">Create account</button>
      <div class="switch">Already have an account? <button type="button" data-open="loginModal">Login</button></div>
    </form>
  </div>
  <div class="overlay" id="forgotModal">
    <form class="modal auth-modal" id="forgotForm">
      <button type="button" class="close-x" data-close>×</button>
      <h3>Forgot password</h3>
      <p class="muted">We will send a 6-digit verification code to your email.</p>
      <div class="field"><label>Email</label><input name="email" type="email" inputmode="email" autocomplete="email" autocapitalize="none" autocorrect="off" spellcheck="false" required placeholder="you@example.com"></div>
      <p class="auth-status hidden" id="forgotStatus" role="alert" aria-live="polite"></p>
      <button class="btn btn-primary btn-block" type="submit">Send verification code</button>
      <div class="switch"><button type="button" data-open="loginModal">Back to login</button></div>
    </form>
  </div>
  <div class="overlay" id="otpModal">
    <form class="modal auth-modal" id="otpForm">
      <button type="button" class="close-x" data-close>×</button>
      <div id="otpStepCode">
        <h3>Verify your email</h3>
        <p class="muted">We sent a 6-digit code to <strong id="otpEmailLabel"></strong></p>
        <p class="otp-hint">Check your inbox (and spam folder if needed). This code expires in 10 minutes.</p>
        <div class="otp-row" id="otpInputs">
          <input type="text" maxlength="6" inputmode="numeric" pattern="[0-9]*" autocomplete="one-time-code" aria-label="Digit 1">
          <input type="text" maxlength="6" inputmode="numeric" pattern="[0-9]*" autocomplete="off" aria-label="Digit 2">
          <input type="text" maxlength="6" inputmode="numeric" pattern="[0-9]*" autocomplete="off" aria-label="Digit 3">
          <input type="text" maxlength="6" inputmode="numeric" pattern="[0-9]*" autocomplete="off" aria-label="Digit 4">
          <input type="text" maxlength="6" inputmode="numeric" pattern="[0-9]*" autocomplete="off" aria-label="Digit 5">
          <input type="text" maxlength="6" inputmode="numeric" pattern="[0-9]*" autocomplete="off" aria-label="Digit 6">
        </div>
        <p class="otp-status hidden" id="otpStatus" role="status" aria-live="polite"></p>
        <button class="btn btn-primary btn-block" id="otpSubmitBtn" type="submit">Verify &amp; continue</button>
        <div class="auth-otp-actions">
          <button type="button" id="otpResend">Resend code</button>
        </div>
      </div>
      <div id="otpStepReset" class="hidden">
        <h3>Set a new password</h3>
        <div class="field"><label>New password</label><input name="password" type="password" autocomplete="new-password" minlength="4"></div>
        <p class="auth-status hidden" id="otpResetStatus" role="alert" aria-live="polite"></p>
        <button class="btn btn-primary btn-block" type="button" id="otpSavePass">Update password</button>
      </div>
    </form>
  </div>
  <div class="overlay" id="socialModal">
    <form class="modal auth-modal" id="socialForm">
      <button type="button" class="close-x" data-close>×</button>
      <h3 id="socialTitle">Continue</h3>
      <p class="muted" id="socialEmailHint"></p>
      <input type="hidden" name="provider">
      <div class="field"><label>Name</label><input name="name" autocomplete="name" required></div>
      <div class="field" id="socialEmailWrap"><label>Email</label><input name="email" type="email" inputmode="email" autocomplete="email" autocapitalize="none" autocorrect="off" spellcheck="false" placeholder="you@gmail.com"></div>
      <div class="field hidden" id="socialUserWrap"><label>Telegram username</label><input name="username" autocapitalize="none" autocorrect="off" spellcheck="false" placeholder="@yourid"></div>
      <button class="btn btn-primary btn-block" type="submit">Continue</button>
    </form>
  </div>`;
}

function setMobileNav(open) {
  const nav = document.getElementById("mobileNav");
  const btn = document.getElementById("menuToggle");
  const scrim = document.getElementById("navScrim");
  nav?.classList.toggle("open", open);
  scrim?.classList.toggle("open", open);
  btn?.classList.toggle("open", open);
  btn?.setAttribute("aria-expanded", open ? "true" : "false");
  btn?.setAttribute("aria-label", open ? "Close menu" : "Open menu");
  document.body.classList.toggle("nav-open", open);
}

let chromeDocBound = false;
function bindChromeOnce(el, type, fn, opts) {
  if (!el) return;
  const flag = "__bg_" + type;
  if (el[flag]) return;
  el[flag] = true;
  el.addEventListener(type, fn, opts);
}

function bindChrome() {
  forceSiteLightTheme();
  bindChromeOnce(document.getElementById("menuToggle"), "click", () => {
    setMobileNav(!document.getElementById("mobileNav")?.classList.contains("open"));
  });
  bindChromeOnce(document.getElementById("navScrim"), "click", () => setMobileNav(false));
  bindChromeOnce(document.getElementById("mobileNav"), "click", (e) => {
    if (e.target.closest("a, [data-open], .js-logout, .js-open-admin, button[type=submit]")) {
      setMobileNav(false);
    }
  });
  const finePointer = () => window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  const blurIfInside = (el) => {
    const active = document.activeElement;
    if (active && el.contains(active) && typeof active.blur === "function") active.blur();
  };
  const closeDeskMenus = (except) => {
    document.querySelectorAll(".nav-item.mega, .acct-wrap, .note-wrap").forEach((el) => {
      if (el === except) return;
      clearTimeout(el._deskT);
      el.classList.remove("open", "is-closing");
      el.querySelector(".acct-btn, .note-btn")?.setAttribute("aria-expanded", "false");
      // Live mega stays painted via :focus-within after a click/focus and covers Courses.
      blurIfInside(el);
    });
    if (!except?.classList.contains("mega")) document.body.classList.remove("nav-dim");
  };
  const armHoverDesk = (el, onOpen) => {
    if (!el || el.__bgHover) return;
    el.__bgHover = true;
    const openNow = () => {
      clearTimeout(el._deskT);
      closeDeskMenus(el);
      el.classList.remove("is-closing");
      el.classList.add("open");
      el.querySelector(".acct-btn, .note-btn")?.setAttribute("aria-expanded", "true");
      onOpen?.(el);
    };
    const closeSoon = () => {
      clearTimeout(el._deskT);
      // Drop hit-testing immediately so the wide Live panel cannot steal Courses
      // during the close delay or while :focus-within would otherwise linger.
      el.classList.add("is-closing");
      blurIfInside(el);
      el._deskT = setTimeout(() => {
        el.classList.remove("open", "is-closing");
        el.querySelector(".acct-btn, .note-btn")?.setAttribute("aria-expanded", "false");
        if (el.classList.contains("mega")) document.body.classList.remove("nav-dim");
      }, 280);
    };
    el.addEventListener("mouseenter", () => {
      if (finePointer()) openNow();
    });
    el.addEventListener("mouseleave", () => {
      if (finePointer()) closeSoon();
    });
  };
  document.querySelectorAll(".nav-item.mega").forEach((item) => {
    armHoverDesk(item, () => document.body.classList.add("nav-dim"));
  });
  armHoverDesk(document.querySelector(".note-wrap"), () => paintNoteBell(false));
  armHoverDesk(document.querySelector(".acct-wrap"));
  if (!chromeDocBound) {
    chromeDocBound = true;
    document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      setMobileNav(false);
      if (document.body.classList.contains("modal-open")) dismissAuthModals();
      else closeModals();
      document.querySelectorAll(".acct-wrap, .note-wrap, .nav-item.mega").forEach((el) => {
        el.classList.remove("open", "is-closing");
        const active = document.activeElement;
        if (active && el.contains(active) && typeof active.blur === "function") active.blur();
      });
      document.body.classList.remove("nav-dim");
    }
    });
    window.addEventListener("resize", () => {
      if (window.innerWidth > 980) setMobileNav(false);
      syncAuthViewport();
    });
    window.addEventListener("pageshow", () => {
      try { window.BizgarhLoader?.hide?.(); } catch { /* ignore */ }
      try { window.BizgarhLoader?.done?.(); } catch { /* ignore */ }
    });
    if (window.visualViewport) {
      window.visualViewport.addEventListener("resize", syncAuthViewport);
      window.visualViewport.addEventListener("scroll", syncAuthViewport);
    }
    document.addEventListener("focusin", (e) => {
      if (!document.body.classList.contains("modal-open")) return;
      const target = e.target;
      if (!(target instanceof HTMLElement) || !target.closest(".overlay.open .modal")) return;
      setTimeout(() => {
        syncAuthViewport();
        try { target.scrollIntoView({ block: "nearest", behavior: "smooth" }); } catch { /* ignore */ }
      }, 220);
    });
    document.body.addEventListener("click", (e) => {
    const opener = e.target.closest("[data-open]");
    if (opener) {
      e.preventDefault();
      const targetId = opener.dataset.open;
      const typedEmail = (opener.closest("form")?.querySelector("input[name=email]")?.value || "").trim();
      openModal(targetId);
      if (typedEmail) {
        const destEmail = document.querySelector(`#${targetId} input[name=email]`);
        if (destEmail && !destEmail.value.trim()) destEmail.value = typedEmail;
      }
      return;
    }
    if (e.target.closest("[data-close]")) {
      e.preventDefault();
      dismissAuthModals();
      return;
    }
    const social = e.target.closest("[data-social]");
    if (social) {
      e.preventDefault();
      startSocial(social.dataset.social);
      return;
    }
    if (e.target.closest(".js-open-admin")) {
      e.preventDefault();
      openAdminDesk();
      return;
    }
    const noteBtn = e.target.closest(".note-btn");
    if (noteBtn) {
      if (finePointer()) return;
      const wrap = noteBtn.closest(".note-wrap");
      const open = !wrap.classList.contains("open");
      closeDeskMenus(open ? wrap : null);
      wrap.classList.toggle("open", open);
      noteBtn.setAttribute("aria-expanded", open ? "true" : "false");
      if (open) paintNoteBell(false);
      return;
    }
    if (e.target.closest("[data-note-read]")) {
      markNotesRead();
      return;
    }
    const noteItem = e.target.closest("[data-note-id]");
    if (noteItem) {
      const id = noteItem.getAttribute("data-note-id");
      notesSave(notesAll().map((n) => n.id === id ? { ...n, read: true } : n));
    }
    const acctBtn = e.target.closest(".acct-btn");
    if (acctBtn) {
      if (finePointer()) return;
      const wrap = acctBtn.closest(".acct-wrap");
      const open = !wrap.classList.contains("open");
      closeDeskMenus(open ? wrap : null);
      wrap.classList.toggle("open", open);
      acctBtn.setAttribute("aria-expanded", open ? "true" : "false");
      return;
    }
    if (!e.target.closest(".acct-wrap") && !e.target.closest(".note-wrap") && !e.target.closest(".nav-item.mega")) {
      closeDeskMenus(null);
    }
    if (e.target.closest(".js-logout")) {
      globalThis.__bgMemUser = null;
      globalThis.__bgMemUserFallback = false;
      globalThis.__bgMemEnrolled = null;
      globalThis.__bgMemEnrolledFallback = false;
      safeStorageRemove(USER_KEY);
      safeStorageRemove(ENROLL_KEY);
      safeSessionRemove(USER_KEY);
      safeSessionRemove(ENROLL_KEY);
      fetch("/api/auth/logout", { method: "POST", credentials: "same-origin" }).catch(() => {});
      toast("Logged out");
      location.href = "/";
    }
  });
    document.addEventListener("click", (e) => {
      if (!e.target.closest(".search-wrap")) document.getElementById("searchPanel")?.classList.remove("open");
    });
    window.addEventListener("scroll", () => document.getElementById("toTop")?.classList.toggle("show", window.scrollY > 500));
  }
  document.querySelectorAll(".overlay").forEach((o) => bindChromeOnce(o, "click", (e) => { if (e.target === o) dismissAuthModals(); }));

  const search = document.getElementById("searchInput");
  const panel = document.getElementById("searchPanel");
  const liveSearchQ = () => (document.getElementById("searchInput")?.value || "").trim();
  const goSearch = (q) => { location.href = q ? `/courses?q=${encodeURIComponent(q)}` : "/courses"; };
  bindChromeOnce(document.getElementById("searchForm"), "submit", (e) => {
    e.preventDefault();
    goSearch(liveSearchQ());
  });
  bindChromeOnce(document.getElementById("mobileSearchForm"), "submit", (e) => {
    e.preventDefault();
    setMobileNav(false);
    goSearch((document.getElementById("mobileSearchInput")?.value || "").trim());
  });
  bindChromeOnce(search, "keydown", (e) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    goSearch(liveSearchQ());
  });
  bindChromeOnce(search, "focus", () => panel?.classList.add("open"));
  bindChromeOnce(search, "input", () => {
    const q = search.value.toLowerCase();
    const courseHits = allCourses().filter((c) => courseMatchesQuery(c, q)).slice(0, 4);
    const mentorHits = allMentors().filter((m) => m.name.toLowerCase().includes(q) || (m.role || "").toLowerCase().includes(q) || (m.tag || "").toLowerCase().includes(q)).slice(0, 2);
    const liveHits = (typeof listedWebinars === "function" ? listedWebinars() : []).filter((w) => `${w.title} ${w.by}`.toLowerCase().includes(q)).slice(0, 2);
    const deskHits = (typeof allMentorPrograms === "function" ? allMentorPrograms() : []).filter((p) => `${p.title} ${p.by} ${p.tag || ""} ${p.blurb || ""}`.toLowerCase().includes(q)).slice(0, 2);
    const rows = mentorHits.map((m) => `<a href="${instructorHref(m.name)}">${escapeHtml(m.name)} · instructor</a>`)
      .concat(courseHits.map((c) => `<a href="/course?id=${encodeURIComponent(c.id)}">${escapeHtml(c.title)}</a>`))
      .concat(liveHits.map((w) => `<a href="${webinarHref(w.id)}">${escapeHtml(w.title)} · webinar${w.status === "ended" ? " · ended" : ""}</a>`))
      .concat(deskHits.map((p) => `<a href="${mentorHref(p.id)}">${escapeHtml(p.title)} · mentorship${(typeof mentorPhase === "function" && mentorPhase(p) === "ended") ? " · ended" : ""}</a>`));
    document.getElementById("searchResults").innerHTML = rows.join("") || "<span class=\"muted\">No matches</span>";
  });

  bindChromeOnce(document.getElementById("loginForm"), "input", () => setAuthStatus("loginStatus", "", false));
  bindChromeOnce(document.getElementById("loginForm"), "submit", async (e) => {
    e.preventDefault();
    const form = e.target;
    const email = form.email.value.trim().toLowerCase();
    const password = form.password.value;
    if (!isValidAuthEmail(email)) {
      setAuthStatus("loginStatus", "Please enter a valid email address.", true);
      return;
    }
    if (!password || password.length < 4) {
      setAuthStatus("loginStatus", "Password must be at least 4 characters.", true);
      return;
    }

    const submitBtn = form.querySelector("button[type=submit]");
    const origLabel = submitBtn ? submitBtn.textContent : "";
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = "Signing in…";
    }
    setAuthStatus("loginStatus", "", false);

    try {
      let serverStatus = 0;
      let serverData = {};
      try {
        const res = await fetch("/api/auth/login", {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email, password })
        });
        serverStatus = res.status;
        serverData = await res.json().catch(() => ({}));
      } catch {
        serverStatus = 0;
        serverData = {};
      }

      if (serverStatus === 200 && serverData.ok && serverData.user) {
        safeStorageSet("tradeshalaAuthSynced:" + email, "1");
        const localRow = findStudent(email) || {};
        const merged = {
          ...localRow,
          name: serverData.user.name || localRow.name || email.split("@")[0],
          email: serverData.user.email || email,
          password,
          referredBy: localRow.referredBy || "",
          providers: Array.from(new Set([...(localRow.providers || []), ...(serverData.user.providers || ["email"])])),
          emailVerified: Boolean(serverData.user.emailVerified ?? true),
          status: serverData.user.status || localRow.status || "active",
          profile: {
            ...(localRow.profile || {}),
            ...(serverData.user.phone ? { phone: serverData.user.phone } : {})
          },
          photo: localRow.profile?.photo || localRow.photo || ""
        };
        completeStudentSession(merged, "Logged in");
        return;
      }

      if (serverStatus === 401 || serverStatus === 403 || serverStatus === 429) {
        setAuthStatus("loginStatus", serverData.error || "Incorrect email or password.", true);
        return;
      }

      // 404 account_not_found or offline fallback: check legacy browser-local password account.
      const users = readList(USERS_KEY);
      const emailRow = users.find((u) => String(u.email || "").toLowerCase() === email);
      const found = users.find((u) => String(u.email || "").toLowerCase() === email && u.password && u.password === password);
      const saved = getUser();
      const match = found || (saved && String(saved.email || "").toLowerCase() === email && saved.password === password ? saved : null);

      if (!match) {
        const msg = emailRow && emailRow.password
          ? "Incorrect email or password."
          : "No account found for this email. Please create an account.";
        setAuthStatus("loginStatus", msg, true);
        return;
      }
      if (match.status === "pending") {
        setAuthStatus("loginStatus", "This account is waiting for admin approval.", true);
        return;
      }
      if (match.status === "blocked" || match.status === "suspended") {
        setAuthStatus("loginStatus", "This account is blocked.", true);
        return;
      }

      // Local-only legacy account matched: sync password to server KV BEFORE navigating away.
      try {
        await Promise.race([
          syncLocalPasswordToServer(match, password),
          new Promise((resolve) => setTimeout(resolve, 2500))
        ]);
      } catch { /* retry on next boot */ }
      completeStudentSession({
        ...match,
        password: match.password || password,
        photo: match.profile?.photo || match.photo || ""
      }, "Logged in");
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = origLabel;
      }
    }
  });
  bindChromeOnce(document.getElementById("emailOtpLoginForm"), "input", () => setAuthStatus("emailOtpLoginStatus", "", false));
  bindChromeOnce(document.getElementById("emailOtpLoginForm"), "submit", async (e) => {
    e.preventDefault();
    const email = e.target.email.value.trim().toLowerCase();
    if (!isValidAuthEmail(email)) {
      setAuthStatus("emailOtpLoginStatus", "Please enter a valid email address.", true);
      return;
    }
    const existing = findStudent(email);
    if (existing?.status === "pending") {
      setAuthStatus("emailOtpLoginStatus", "This account is waiting for admin approval.", true);
      return;
    }
    if (existing?.status === "blocked" || existing?.status === "suspended") {
      setAuthStatus("emailOtpLoginStatus", "This account is blocked.", true);
      return;
    }
    const submitBtn = e.target.querySelector("button[type=submit]");
    AuthPending = { kind: "login", email };
    const sent = await requestEmailOtp(email, "login", {
      name: existing?.name || "",
      triggerBtn: submitBtn,
      statusEl: "emailOtpLoginStatus"
    });
    if (!sent) AuthPending = null;
  });

  bindChromeOnce(document.getElementById("signupForm"), "input", () => setAuthStatus("signupStatus", "", false));
  bindChromeOnce(document.getElementById("signupForm"), "submit", async (e) => {
    e.preventDefault();
    const form = e.target;
    const st = typeof platformSettings === "function" ? platformSettings() : { publicSignup: true };
    const code = (form.code?.value || "").trim();
    if (!st.publicSignup && !st.inviteOnly) {
      setAuthStatus("signupStatus", "Public registration is closed. Ask an admin for an invite.", true);
      return;
    }
    let invite = null;
    if (st.inviteOnly || (!st.publicSignup)) {
      invite = typeof invites === "function" ? invites().find((i) => i.code.toLowerCase() === code.toLowerCase() && !i.used) : null;
      if (!invite) {
        setAuthStatus("signupStatus", "A valid invite code is required.", true);
        return;
      }
      if (invite.email && invite.email.toLowerCase() !== form.email.value.trim().toLowerCase()) {
        setAuthStatus("signupStatus", "This invite is locked to another email.", true);
        return;
      }
    }
    const name = (form.name?.value || "").trim();
    const email = (form.email?.value || "").trim().toLowerCase();
    const phone = (form.phone?.value || "").trim();
    const password = form.password?.value || "";
    if (!name) {
      setAuthStatus("signupStatus", "Please enter your name.", true);
      return;
    }
    if (!isValidAuthEmail(email)) {
      setAuthStatus("signupStatus", "Please enter a valid email address.", true);
      return;
    }
    if (password.length < 4) {
      setAuthStatus("signupStatus", "Password must be at least 4 characters.", true);
      return;
    }

    const submitBtn = form.querySelector("button[type=submit]");
    const origLabel = submitBtn ? submitBtn.textContent : "";
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = "Creating account…";
    }
    setAuthStatus("signupStatus", "", false);

    try {
      const existingLocal = findStudent(email) || {};
      const pendingRef = pendingRefSafe(referralBits(code), email);
      const draftUser = {
        ...existingLocal,
        name: name || existingLocal.name || email.split("@")[0],
        email,
        password,
        referredBy: existingLocal.referredBy || pendingRef,
        referredAt: existingLocal.referredAt || (pendingRef ? new Date().toISOString() : ""),
        referralSource: existingLocal.referralSource || (pendingRef ? "signup" : "direct"),
        inviteCode: invite?.code || existingLocal.inviteCode || "",
        invitedBy: invite?.createdBy || existingLocal.invitedBy || "",
        providers: Array.from(new Set([...(existingLocal.providers || []), "email"])),
        emailVerified: Boolean(existingLocal.emailVerified),
        status: st.requireApproval ? "pending" : (existingLocal.status || "active"),
        profile: { ...(existingLocal.profile || {}), ...(phone ? { phone } : {}) }
      };

      const reg = await registerServerAuthAccount(draftUser);
      if (reg.status === 409) {
        openModal("loginModal");
        const loginEmail = document.querySelector("#loginForm input[name=email]");
        if (loginEmail) loginEmail.value = email;
        setAuthStatus("loginStatus", "An account with this email already exists. Please log in.", false);
        return;
      }
      if (!reg.ok) {
        setAuthStatus("signupStatus", reg.data?.error || "Could not create account. Please try again.", true);
        return;
      }

      if (invite && typeof invites === "function") {
        writeList(INVITE_KEY, invites().map((i) => i.code === invite.code ? { ...i, used: true } : i));
      }
      const createdUser = {
        ...draftUser,
        name: reg.data?.user?.name || draftUser.name,
        email: reg.data?.user?.email || email,
        status: reg.data?.user?.status || draftUser.status
      };
      completeStudentSession(createdUser, "Welcome to Bizgarh");
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = origLabel;
      }
    }
  });

  bindChromeOnce(document.getElementById("forgotForm"), "input", () => setAuthStatus("forgotStatus", "", false));
  bindChromeOnce(document.getElementById("forgotForm"), "submit", async (e) => {
    e.preventDefault();
    const email = e.target.email.value.trim().toLowerCase();
    if (!isValidAuthEmail(email)) {
      setAuthStatus("forgotStatus", "Please enter a valid email address.", true);
      return;
    }
    const user = findStudent(email);
    AuthPending = { kind: "reset", email, resetToken: "" };
    const submitBtn = e.target.querySelector("button[type=submit]");
    const sent = await requestEmailOtp(email, "reset", { name: user?.name || "", triggerBtn: submitBtn, statusEl: "forgotStatus" });
    if (!sent) AuthPending = null;
  });

  bindChromeOnce(document.getElementById("otpForm"), "submit", async (e) => {
    e.preventDefault();
    if (AuthPending?.kind === "reset" && !document.getElementById("otpStepReset")?.classList.contains("hidden")) {
      document.getElementById("otpSavePass")?.click();
      return;
    }
    if (!AuthPending) { setOtpStatus("Session expired. Please start again.", true); return; }
    const ok = await verifyOtpCode();
    if (!ok) return;
    if (!AuthPending) { setOtpStatus("Session expired. Please start again.", true); return; }
    if (AuthPending.kind === "reset") {
      document.getElementById("otpStepCode").classList.add("hidden");
      document.getElementById("otpStepReset").classList.remove("hidden");
      setAuthStatus("otpResetStatus", "", false);
      document.querySelector("#otpStepReset [name=password]")?.focus();
      return;
    }
    if (AuthPending.kind === "login") {
      const email = AuthPending.email;
      const existing = findStudent(email);
      const fallbackName = email.split("@")[0].replace(/[._-]+/g, " ").trim() || "Learner";
      const user = existing
        ? {
            ...existing,
            email,
            providers: Array.from(new Set([...(existing.providers || []), "email"])),
            emailVerified: true
          }
        : {
            name: fallbackName,
            email,
            password: "",
            providers: ["email"],
            emailVerified: true,
            status: "active",
            created: new Date().toISOString()
          };
      AuthPending = null;
      completeStudentSession(user, "Logged in");
      return;
    }
    const user = { ...AuthPending.user, emailVerified: true };
    await registerServerAuthAccount(user);
    if (AuthPending.invite && typeof invites === "function") {
      writeList(INVITE_KEY, invites().map((i) => i.code === AuthPending.invite.code ? { ...i, used: true } : i));
    }
    AuthPending = null;
    completeStudentSession(user, user.providers?.includes("google") ? "Google account verified" : "Welcome to Bizgarh");
  });

  bindChromeOnce(document.getElementById("otpSavePass"), "click", async (e) => {
    const pass = document.querySelector("#otpStepReset [name=password]")?.value || "";
    if (pass.length < 4) {
      setAuthStatus("otpResetStatus", "Password must be at least 4 characters.", true);
      return;
    }
    const email = normEmail(AuthPending?.email || "");
    const resetToken = String(AuthPending?.resetToken || "");
    if (!email || !resetToken) {
      setAuthStatus("otpResetStatus", "Reset session expired. Please request a new code.", true);
      return;
    }
    const btn = e.currentTarget;
    const origLabel = btn.textContent;
    btn.disabled = true;
    btn.textContent = "Updating…";
    setAuthStatus("otpResetStatus", "", false);
    try {
      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, resetToken, password: pass, name: findStudent(email)?.name || "" })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        setAuthStatus("otpResetStatus", data.error || "Could not update password. Please request a new code.", true);
        return;
      }
      safeStorageSet("tradeshalaAuthSynced:" + email, "1");
      const existing = findStudent(email);
      const fallbackName = email.split("@")[0].replace(/[._-]+/g, " ").trim() || "Learner";
      const nextUser = {
        ...(existing || {}),
        name: data.user?.name || existing?.name || fallbackName,
        email,
        password: pass,
        providers: Array.from(new Set([...(existing?.providers || []), "email"])),
        emailVerified: true,
        status: data.user?.status || existing?.status || "active"
      };
      upsertUser(nextUser);
      AuthPending = null;
      completeStudentSession(nextUser, "Password updated");
    } catch {
      setAuthStatus("otpResetStatus", "Could not reach server. Please check your connection and try again.", true);
    } finally {
      btn.disabled = false;
      btn.textContent = origLabel;
    }
  });

  bindChromeOnce(document.getElementById("otpResend"), "click", async (e) => {
    const email = (AuthPending?.email || AuthPending?.user?.email || document.getElementById("otpEmailLabel")?.textContent || "").trim().toLowerCase();
    if (!email) return;
    const purpose = AuthPending?.kind || "signup";
    const name = AuthPending?.user?.name || findStudent(email)?.name || "";
    await requestEmailOtp(email, purpose, { name, triggerBtn: e.currentTarget, isResend: true });
  });

  const otpBox = document.getElementById("otpInputs");
  const fillOtpFromIndex = (startIdx, digits) => {
    const inputs = [...otpBox.querySelectorAll("input")];
    if (!inputs.length) return;
    const base = digits.length >= inputs.length ? 0 : Math.max(0, startIdx);
    digits.slice(0, inputs.length - base).split("").forEach((ch, offset) => {
      inputs[base + offset].value = ch;
    });
    const nextIdx = Math.min(inputs.length - 1, base + digits.length);
    if (otpDigits().length === inputs.length) {
      submitFormSafe(document.getElementById("otpForm"));
    } else if (inputs[nextIdx]) {
      inputs[nextIdx].focus();
    }
  };
  bindChromeOnce(otpBox, "input", (e) => {
    const input = e.target;
    if (!(input instanceof HTMLInputElement)) return;
    const inputs = [...otpBox.querySelectorAll("input")];
    const idx = inputs.indexOf(input);
    const digits = input.value.replace(/\D/g, "");
    if (digits.length > 1) {
      fillOtpFromIndex(idx, digits.slice(0, inputs.length));
      return;
    }
    input.value = digits.slice(0, 1);
    if (input.value && input.nextElementSibling) input.nextElementSibling.focus();
    if (otpDigits().length === inputs.length) submitFormSafe(document.getElementById("otpForm"));
  });
  bindChromeOnce(otpBox, "keydown", (e) => {
    const input = e.target;
    if (e.key === "Backspace" && input instanceof HTMLInputElement && !input.value && input.previousElementSibling) {
      input.previousElementSibling.focus();
    }
  });
  bindChromeOnce(otpBox, "paste", (e) => {
    const text = (e.clipboardData?.getData("text") || "").replace(/\D/g, "").slice(0, 6);
    if (!text) return;
    e.preventDefault();
    fillOtpFromIndex(0, text);
  });

  bindChromeOnce(document.getElementById("socialForm"), "submit", (e) => {
    e.preventDefault();
    const f = e.target;
    finishSocial(f.provider.value, {
      name: f.name.value.trim(),
      email: f.email.value.trim().toLowerCase(),
      username: f.username.value.trim(),
      id: f.username.value.replace(/^@/, "").trim().toLowerCase() || f.email.value.trim().toLowerCase()
    });
  });

  bindChromeOnce(document.getElementById("toTop"), "click", () => window.scrollTo({ top: 0, behavior: "smooth" }));
}

function syncAuthViewport() {
  const root = document.documentElement;
  if (!document.body.classList.contains("modal-open")) {
    root.style.removeProperty("--vv-height");
    root.style.removeProperty("--vv-top");
    return;
  }
  const vv = window.visualViewport;
  const h = Math.round(vv?.height || window.innerHeight || 0);
  const top = Math.max(0, Math.round(vv?.offsetTop || 0));
  if (h > 0) root.style.setProperty("--vv-height", h + "px");
  root.style.setProperty("--vv-top", top + "px");
}

function openModal(id) {
  closeModals();
  setMobileNav(false);
  clearAllAuthStatuses();
  document.getElementById("toast")?.classList.remove("show");
  document.getElementById(id)?.classList.add("open");
  document.body.classList.add("modal-open");
  syncAuthViewport();
}
function clearPendingEnroll() {
  safeSessionRemove("tradeshalaPendingBuy");
  safeSessionRemove("tradeshalaPendingWebinar");
  safeSessionRemove("tradeshalaPendingMentor");
  safeSessionRemove("tradeshalaPendingMentorCall");
  safeSessionRemove("tradeshalaPendingInstructorCall");
  safeSessionRemove("tradeshalaPendingReview");
  safeSessionRemove("tradeshalaPendingCallForm");
  safeSessionRemove(OAUTH_NEXT_KEY);
}
function closeModals() {
  stopOtpResendTimer();
  document.querySelectorAll(".overlay").forEach((o) => o.classList.remove("open"));
  document.body.classList.remove("modal-open");
  syncAuthViewport();
}
function dismissAuthModals() {
  closeModals();
  clearPendingEnroll();
  pendingAuthNext = null;
}

function requireAuth(next) {
  if (getUser()) return next();
  pendingAuthNext = typeof next === "function" ? next : null;
  rememberAuthReturn();
  const st = typeof platformSettings === "function" ? platformSettings() : { publicSignup: true };
  if (!st.publicSignup) {
    openModal("loginModal");
    setAuthStatus("loginStatus", "Registration is invite-only. Log in if you already have an account.", false);
    return;
  }
  openModal("signupModal");
  setAuthStatus("signupStatus", "Create an account or log in to continue.", false);
}

function unlockCourse(id, opts = {}) {
  const ids = enrolled();
  const isNew = !ids.includes(id);
  if (isNew) {
    ids.push(id);
    setEnrolled(ids);
  }
  if (isNew || opts.paidSale) {
    logEnroll(id, opts);
  }
  if (isNew) {
    const c = allCourses().find((x) => x.id === id);
    pushNote({ key: "course:" + id, kind: "course", title: "Classroom unlocked", body: (c?.title || "Course") + " is now in My Learning.", href: "/course?id=" + encodeURIComponent(id) });
  }
  if (!opts.silent) toast("Classroom unlocked on this page");
  const here = document.getElementById("courseDetail");
  const current = new URLSearchParams(location.search).get("id");
  if (here && current === id) {
    if (!opts.skipRender) {
      renderCoursePage();
      document.getElementById("learnRoot")?.scrollIntoView({ behavior: "smooth", block: "start" });
    } else {
      sessionStorage.setItem("tradeshalaScrollPlayer", "1");
    }
    return;
  }
  location.href = `/course?id=${id}`;
}

/** India mobile: accept +91 / spaces / leading 0; normalize to +91XXXXXXXXXX. */
function normalizeIndiaMobileClient(raw) {
  let digits = String(raw || "").replace(/\D/g, "");
  if (!digits) {
    return { ok: false, code: "phone_required", error: "Mobile number is required." };
  }
  if (digits.length === 12 && digits.startsWith("91")) digits = digits.slice(2);
  else if (digits.length === 11 && digits.startsWith("0")) digits = digits.slice(1);
  if (digits.length !== 10) {
    return { ok: false, code: "phone_invalid", error: "Enter a valid 10-digit Indian mobile number." };
  }
  if (!/^[6-9]\d{9}$/.test(digits)) {
    return { ok: false, code: "phone_invalid", error: "Enter a valid Indian mobile number starting with 6–9." };
  }
  return { ok: true, national: digits, e164: "+91" + digits, phone: "+91" + digits };
}

function phoneQualityClient(raw) {
  const s = String(raw || "").trim();
  if (!s) return 0;
  if (normalizeIndiaMobileClient(s).ok) return 3;
  const d = s.replace(/\D/g, "");
  if (d.length >= 10) return 2;
  if (d.length > 0) return 1;
  return 0;
}

function preferPhoneClient(existing, incoming) {
  const a = String(existing || "").trim();
  const b = String(incoming || "").trim();
  if (!b) return a;
  if (!a) {
    const n = normalizeIndiaMobileClient(b);
    return n.ok ? n.e164 : b;
  }
  const qa = phoneQualityClient(a);
  const qb = phoneQualityClient(b);
  if (qb > qa) {
    const n = normalizeIndiaMobileClient(b);
    return n.ok ? n.e164 : b;
  }
  if (qb === qa) {
    const na = normalizeIndiaMobileClient(a);
    const nb = normalizeIndiaMobileClient(b);
    if (nb.ok && !na.ok) return nb.e164;
    if (na.ok) return na.e164;
  }
  const na = normalizeIndiaMobileClient(a);
  return na.ok ? na.e164 : a;
}

function learnerSavedPhone(user) {
  const u = user || getUser();
  if (!u) return "";
  const row = typeof findStudent === "function" ? findStudent(u.email) : null;
  return String(
    u.profile?.phone || u.phone || row?.profile?.phone || row?.phone || ""
  ).trim();
}

function ensureCheckoutContactOverlay() {
  let overlay = document.getElementById("checkoutContactModal");
  if (overlay) return overlay;
  overlay = document.createElement("div");
  overlay.className = "overlay";
  overlay.id = "checkoutContactModal";
  overlay.innerHTML = `<form class="modal auth-modal checkout-contact-modal" id="checkoutContactForm" novalidate>
      <button type="button" class="close-x" data-close aria-label="Close">×</button>
      <h3 id="checkoutContactTitle">Before you enroll</h3>
      <p class="muted" id="checkoutContactLead">We need your name and mobile so the desk can reach you.</p>
      <div class="field">
        <label for="checkoutContactName">Name</label>
        <input id="checkoutContactName" name="name" autocomplete="name" required maxlength="100" aria-describedby="checkoutContactNameErr">
        <p class="field-error hidden" id="checkoutContactNameErr" role="alert"></p>
      </div>
      <div class="field">
        <label for="checkoutContactPhone">Mobile</label>
        <input id="checkoutContactPhone" name="phone" type="tel" inputmode="numeric" autocomplete="tel" required maxlength="20" placeholder="10-digit Indian mobile" aria-describedby="checkoutContactPhoneErr">
        <p class="field-error hidden" id="checkoutContactPhoneErr" role="alert"></p>
      </div>
      <div id="checkoutContactBill" class="hidden"></div>
      <p class="auth-status hidden" id="checkoutContactStatus" role="alert" aria-live="polite"></p>
      <button class="btn btn-primary btn-block btn-shine" type="submit" id="checkoutContactSubmit">Continue</button>
    </form>`;
  document.body.appendChild(overlay);
  // Prevent bindChrome's dismissAuthModals binder from stealing backdrop clicks.
  overlay.__bg_click = true;
  overlay.addEventListener("click", (e) => {
    if (e.target === overlay) {
      overlay.classList.remove("open");
      document.body.classList.remove("modal-open");
      syncAuthViewport();
      const reject = overlay._reject;
      overlay._reject = null;
      overlay._resolve = null;
      if (typeof reject === "function") reject(new Error("cancelled"));
    }
  });
  overlay.querySelector("[data-close]")?.addEventListener("click", () => {
    overlay.classList.remove("open");
    document.body.classList.remove("modal-open");
    syncAuthViewport();
    const reject = overlay._reject;
    overlay._reject = null;
    overlay._resolve = null;
    if (typeof reject === "function") reject(new Error("cancelled"));
  });
  document.getElementById("checkoutContactForm")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const form = e.target;
    const nameEl = form.name;
    const phoneEl = form.phone;
    const nameErr = document.getElementById("checkoutContactNameErr");
    const phoneErr = document.getElementById("checkoutContactPhoneErr");
    const status = document.getElementById("checkoutContactStatus");
    const name = String(nameEl?.value || "").trim();
    const phoneRaw = String(phoneEl?.value || "").trim();
    let ok = true;
    if (nameErr) { nameErr.textContent = ""; nameErr.classList.add("hidden"); }
    if (phoneErr) { phoneErr.textContent = ""; phoneErr.classList.add("hidden"); }
    if (status) { status.textContent = ""; status.className = "auth-status hidden"; }
    nameEl?.removeAttribute("aria-invalid");
    phoneEl?.removeAttribute("aria-invalid");
    if (!name) {
      ok = false;
      if (nameErr) {
        nameErr.textContent = "Name is required.";
        nameErr.classList.remove("hidden");
      }
      nameEl?.setAttribute("aria-invalid", "true");
    }
    const phoneCheck = normalizeIndiaMobileClient(phoneRaw);
    if (!phoneCheck.ok) {
      ok = false;
      if (phoneErr) {
        phoneErr.textContent = phoneCheck.error;
        phoneErr.classList.remove("hidden");
      }
      phoneEl?.setAttribute("aria-invalid", "true");
    }
    if (!ok) return;
    const resolve = overlay._resolve;
    overlay._resolve = null;
    overlay._reject = null;
    overlay.classList.remove("open");
    document.body.classList.remove("modal-open");
    syncAuthViewport();
    if (typeof resolve === "function") resolve({ name, phone: phoneCheck.e164 });
  });
  return overlay;
}

function collectCheckoutContact(opts = {}) {
  const u = getUser();
  const savedPhone = learnerSavedPhone(u);
  const savedNorm = normalizeIndiaMobileClient(savedPhone);
  const savedName = String(u?.name || "").trim();
  // desk379: a paid checkout always stops here once, so the learner sees the price breakdown.
  if (savedNorm.ok && savedName && !opts.force && !opts.billHTML) {
    return Promise.resolve({ name: savedName, phone: savedNorm.e164, fromProfile: true });
  }
  const overlay = ensureCheckoutContactOverlay();
  const form = document.getElementById("checkoutContactForm");
  const title = document.getElementById("checkoutContactTitle");
  const lead = document.getElementById("checkoutContactLead");
  const submit = document.getElementById("checkoutContactSubmit");
  if (title) title.textContent = opts.title || "Before you enroll";
  if (lead) {
    lead.textContent = opts.lead
      || "We need your name and mobile so the desk can reach you about this classroom.";
  }
  if (submit) submit.textContent = opts.submitLabel || "Continue";
  const bill = document.getElementById("checkoutContactBill");
  if (bill) {
    bill.innerHTML = opts.billHTML || "";
    bill.classList.toggle("hidden", !opts.billHTML);
  }
  if (form) {
    form.name.value = savedName;
    form.phone.value = savedNorm.ok ? savedNorm.national : (savedPhone.replace(/^\+91/, "").replace(/\D/g, "").slice(-10) || "");
  }
  const nameErr = document.getElementById("checkoutContactNameErr");
  const phoneErr = document.getElementById("checkoutContactPhoneErr");
  if (nameErr) { nameErr.textContent = ""; nameErr.classList.add("hidden"); }
  if (phoneErr) { phoneErr.textContent = ""; phoneErr.classList.add("hidden"); }
  closeModals();
  overlay.classList.add("open");
  document.body.classList.add("modal-open");
  syncAuthViewport();
  requestAnimationFrame(() => {
    const focusEl = !savedName ? form?.name : form?.phone;
    focusEl?.focus();
  });
  return new Promise((resolve, reject) => {
    overlay._resolve = resolve;
    overlay._reject = reject;
  });
}

function persistCheckoutContact(contact) {
  const u = getUser();
  if (!u || !contact) return;
  const name = String(contact.name || "").trim();
  const phone = String(contact.phone || "").trim();
  const row = (typeof findStudent === "function" ? findStudent(u.email) : null) || {};
  const prevPhone = String(row.profile?.phone || row.phone || u.profile?.phone || "").trim();
  const nextPhone = preferPhoneClient(prevPhone, phone);
  if (name) {
    setUser({ ...u, name });
  }
  upsertUser({
    ...row,
    email: u.email,
    name: name || row.name || u.name,
    phone: nextPhone,
    profile: { ...(row.profile || {}), ...(u.profile || {}), phone: nextPhone }
  });
  // CRM lead so Control / Creator CRM can show the number.
  try {
    const leads = readList(LEAD_STORE_KEY);
    const mail = normEmail(u.email);
    const idx = leads.findIndex((l) => normEmail(l.email) === mail);
    const leadPhone = preferPhoneClient(idx >= 0 ? leads[idx].phone : "", nextPhone);
    const lead = {
      id: idx >= 0 ? leads[idx].id : ("ld-" + Date.now()),
      name: name || row.name || u.name || "",
      email: mail,
      phone: leadPhone,
      source: idx >= 0 ? (leads[idx].source || "checkout") : "checkout",
      creatorEmail: idx >= 0 ? (leads[idx].creatorEmail || "") : "",
      status: idx >= 0 ? (leads[idx].status || "NEW") : "NEW",
      notes: idx >= 0 ? (leads[idx].notes || "") : "Mobile captured at course checkout",
      followUp: idx >= 0 ? (leads[idx].followUp || "") : "",
      history: Array.isArray(leads[idx]?.history) ? leads[idx].history : [],
      at: idx >= 0 ? (leads[idx].at || new Date().toISOString()) : new Date().toISOString()
    };
    if (idx >= 0) leads[idx] = { ...leads[idx], ...lead };
    else leads.unshift(lead);
    writeList(LEAD_STORE_KEY, leads.slice(0, 1000));
  } catch { /* ignore */ }
  fetch("/api/auth/profile", {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: name || u.name || "", phone: nextPhone })
  }).catch(() => {});
  return { name: name || u.name || "", phone: nextPhone };
}

const PHONE_PROMPT_DISMISS_KEY = "tradeshalaPhonePromptDismissUntil";
const PHONE_PROMPT_TTL_MS = 3 * 24 * 60 * 60 * 1000;

function phonePromptDismissed() {
  const until = Number(safeStorageGet(PHONE_PROMPT_DISMISS_KEY) || 0);
  return Number.isFinite(until) && until > Date.now();
}

function dismissPhonePrompt() {
  safeStorageSet(PHONE_PROMPT_DISMISS_KEY, String(Date.now() + PHONE_PROMPT_TTL_MS));
}

function ensurePhonePromptBanner() {
  let el = document.getElementById("phonePromptBanner");
  if (el) return el;
  el = document.createElement("div");
  el.id = "phonePromptBanner";
  el.className = "phone-prompt-banner hidden";
  el.setAttribute("role", "region");
  el.setAttribute("aria-label", "Add your mobile number");
  el.innerHTML = `<div class="phone-prompt-inner">
      <div class="phone-prompt-copy">
        <strong>Add your mobile number</strong>
        <p>So the desk can reach you about your classrooms. Takes a few seconds.</p>
      </div>
      <div class="phone-prompt-actions">
        <button type="button" class="btn btn-primary" id="phonePromptAdd">Add mobile</button>
        <button type="button" class="btn btn-ghost" id="phonePromptDismiss">Not now</button>
      </div>
    </div>`;
  document.body.appendChild(el);
  el.querySelector("#phonePromptDismiss")?.addEventListener("click", () => {
    dismissPhonePrompt();
    el.classList.add("hidden");
  });
  el.querySelector("#phonePromptAdd")?.addEventListener("click", () => {
    collectCheckoutContact({
      force: true,
      title: "Add your mobile number",
      lead: "We’ll save this on your account for the desk and your classrooms.",
      submitLabel: "Save mobile"
    }).then((contact) => {
      persistCheckoutContact(contact);
      safeStorageRemove(PHONE_PROMPT_DISMISS_KEY);
      el.classList.add("hidden");
      toast("Mobile number saved");
    }).catch(() => {});
  });
  return el;
}

function maybeShowPhonePrompt() {
  const u = getUser();
  if (!u) return;
  if (typeof isTestAccessEmail === "function" && isTestAccessEmail(u.email)) return;
  if (isAdminPage() || isLiveRoomPage()) return;
  const owned = typeof ownedCourses === "function"
    ? ownedCourses(u.email)
    : (enrolled() || []).map((id) => ({ c: { id } }));
  if (!owned || !owned.length) return;
  const phone = learnerSavedPhone(u);
  if (normalizeIndiaMobileClient(phone).ok) return;
  if (phonePromptDismissed()) return;
  const path = pagePath();
  if (path !== "/dashboard" && path !== "/learning" && path !== "/account") return;
  const banner = ensurePhonePromptBanner();
  banner.classList.remove("hidden");
}

let razorpayScriptPromise = null;

function loadRazorpayScript() {
  if (window.Razorpay) return Promise.resolve();
  if (razorpayScriptPromise) return razorpayScriptPromise;
  razorpayScriptPromise = new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "https://checkout.razorpay.com/v1/checkout.js";
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => {
      razorpayScriptPromise = null;
      reject(new Error("Could not load Razorpay Checkout"));
    };
    document.head.appendChild(s);
  });
  return razorpayScriptPromise;
}

function payApi(path) {
  return path;
}

async function startCourseCheckout(id) {
  const course = allCourses().find((x) => x.id === id);
  if (!course) {
    toast("Classroom not found");
    return;
  }
  if (isEnrolled(id)) {
    const here = document.getElementById("courseDetail");
    const current = new URLSearchParams(location.search).get("id");
    if (here && current === id) {
      unlockCourse(id, { silent: true, skipRender: true });
      return;
    }
    unlockCourse(id, { silent: true });
    return;
  }

  // Opened from the Android app (/app-lesson): paid courses are bought in the app itself.
  let fromApp = false;
  try { fromApp = sessionStorage.getItem("bgFromApp") === "1"; } catch { /* ignore */ }
  if (fromApp && Number(course.price || 0) > 0) {
    toast("Close this page and buy the course in the Bizgarh app");
    return;
  }

  let contact;
  try {
    contact = await collectCheckoutContact({
      title: Number(course.price || 0) > 0 ? "Before you pay" : "Before you enroll",
      billHTML: Number(course.price || 0) > 0 ? coursePriceBreakdownHTML(course.price) : "",
      submitLabel: Number(course.price || 0) > 0 ? `Pay ${rupeeAmount(courseFinalPrice(course.price))}` : "Enroll now"
    });
  } catch {
    toast("Checkout cancelled");
    return;
  }
  contact = persistCheckoutContact(contact) || contact;

  const rupees = Number(course.price || 0);
  if (!Number.isFinite(rupees) || rupees <= 0) {
    // Free / ₹0 classroom — server records enroll with required phone.
    try {
      const res = await fetch(payApi("/api/free-enroll"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          courseId: id,
          email: String(getUser()?.email || "").toLowerCase(),
          name: contact.name,
          phone: contact.phone
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        toast(data.error || "Could not enroll. Please check your mobile number.");
        return;
      }
    } catch {
      toast("Could not enroll right now. Please try again.");
      return;
    }
    unlockCourse(id);
    return;
  }
  const amountPaise = Math.round(rupees * 100);
  if (!Number.isInteger(amountPaise) || amountPaise < 100) {
    toast("Invalid course price");
    return;
  }

  const u = getUser();
  const buyBtns = [...document.querySelectorAll(".js-enroll")];
  buyBtns.forEach((btn) => {
    btn.disabled = true;
    btn.dataset.prevLabel = btn.textContent || "";
    btn.textContent = "Opening payment…";
  });

  const restoreBuyBtns = () => {
    buyBtns.forEach((btn) => {
      btn.disabled = false;
      if (btn.dataset.prevLabel) btn.textContent = btn.dataset.prevLabel;
      delete btn.dataset.prevLabel;
    });
  };

  try {
    await loadRazorpayScript();
    const orderRes = await fetch(payApi("/api/create-order"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      // Server prices the order from the live catalog (amount here is only a hint).
      body: JSON.stringify({
        courseId: id,
        email: String(u?.email || "").toLowerCase(),
        name: contact.name || u?.name || "",
        phone: contact.phone,
        amount: amountPaise,
        currency: "INR",
        receipt: (`course_${id}`).slice(0, 40),
        notes: {
          courseId: id,
          email: String(u?.email || "").toLowerCase(),
          name: contact.name || u?.name || "",
          phone: contact.phone
        }
      })
    });
    const order = await orderRes.json().catch(() => ({}));
    if (!orderRes.ok || !order.order_id || !order.key_id) {
      restoreBuyBtns();
      toast(order.error || "Could not start payment. Check Razorpay env on Cloudflare Pages.");
      return;
    }

    const rzp = new window.Razorpay({
      key: order.key_id,
      amount: order.amount,
      currency: order.currency || "INR",
      name: BRAND,
      description: course.title,
      order_id: order.order_id,
      prefill: {
        name: contact.name || u?.name || "",
        email: u?.email || "",
        contact: String(contact.phone || "").replace(/^\+/, "")
      },
      notes: { courseId: id, phone: contact.phone },
      theme: { color: "#4F46E5" },
      handler: async function (response) {
        try {
          const share = typeof creatorShareFor === "function" ? creatorShareFor(course) : null;
          const creatorEmail = share?.creatorEmail || (typeof ownerEmailOf === "function" ? ownerEmailOf(course) : "") || "";
          const verifyRes = await fetch(payApi("/api/verify-payment"), {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
              courseId: id,
              title: course.title,
              email: u?.email || "",
              name: contact.name || u?.name || "",
              phone: contact.phone,
              amount: Number(course.price || 0),
              creatorEmail,
              referralCode: u?.referredBy || "",
              source: creatorEmail ? "course_owner" : "razorpay"
            })
          });
          const verify = await verifyRes.json().catch(() => ({}));
          if (!verifyRes.ok || !verify.ok) {
            restoreBuyBtns();
            toast(verify.error || "Payment could not be verified");
            return;
          }
          unlockCourse(id, {
            paidSale: {
              orderId: response.razorpay_order_id,
              paymentId: response.razorpay_payment_id,
              // desk379: the ledger keeps the base price; GST + platform fee are not sales revenue.
              amount: Number(order.breakdown && order.breakdown.base) > 0 ? Number(order.breakdown.base) : Number(course.price || 0),
              creatorEmail,
              referralCode: u?.referredBy || "",
              recorded: !!verify.recorded
            }
          });
        } catch {
          restoreBuyBtns();
          toast("Payment verification failed");
        }
      },
      modal: {
        ondismiss: function () {
          restoreBuyBtns();
          toast("Payment cancelled");
        }
      }
    });
    rzp.on("payment.failed", function (resp) {
      restoreBuyBtns();
      const msg = resp?.error?.description || resp?.error?.reason || "Payment failed";
      toast(msg);
    });
    rzp.open();
    restoreBuyBtns();
  } catch (err) {
    restoreBuyBtns();
    toast(err?.message || "Could not open checkout");
  }
}

function consumePendingBuy() {
  if (!getUser()) return;
  const id = pendingBuyId();
  if (!id) return;
  safeSessionRemove(PENDING_BUY_KEY);
  startCourseCheckout(id);
}

function enroll(id) {
  setPendingBuy(id);
  requireAuth(() => {
    safeSessionRemove(PENDING_BUY_KEY);
    startCourseCheckout(id);
  });
}

const COURSE_NEXT = {
};

function resolveNextTarget(kind, id) {
  if (kind === "webinar") {
    const w = allWebinars().find((x) => x.id === id);
    if (!w) return null;
    return { kind, id, title: w.title, by: w.by, price: 0, old: 0, href: webinarHref(w.id), label: "Enroll next webinar →", owned: isWebinarRegistered(w.id) };
  }
  if (kind === "mentor") {
    const p = allMentorPrograms().find((x) => x.id === id);
    if (!p) return null;
    return { kind, id, title: p.title, by: p.by, price: p.price, old: p.old, href: mentorHref(p.id), label: "Enroll next desk →", owned: isMentorEnrolled(p.id) };
  }
  const c = allCourses().find((x) => x.id === id);
  if (!c) return null;
  return { kind: "course", id, title: c.title, by: c.instructor, price: c.price, old: c.old, href: "/course?id=" + encodeURIComponent(c.id), learners: typeof courseLearnersDisplay === "function" ? courseLearnersDisplay(c) : c.learners, owned: enrolled().includes(c.id), label: "Enroll next classroom →" };
}

function defaultNextCourseId(fromId) {
  const own = new Set(enrolled());
  const catalog = allCourses();
  const from = catalog.find((c) => c.id === fromId);
  for (const id of (COURSE_NEXT[fromId] || [])) {
    const hit = catalog.find((c) => c.id === id);
    if (hit && !own.has(hit.id)) return { kind: "course", id: hit.id };
  }
  const pool = catalog.filter((c) => c.id !== fromId && !own.has(c.id));
  if (!pool.length) return null;
  const related = pool.filter((c) => from && c.cat === from.cat && Number(c.price) >= Number(from.price || 0));
  const pick = (related.length ? related : pool).slice().sort((a, b) => Number(a.price) - Number(b.price))[0];
  return pick ? { kind: "course", id: pick.id } : null;
}

function nextOffer(kind, fromId) {
  const saved = nextPathMap()[kind + ":" + fromId];
  const mapped = saved?.id ? resolveNextTarget(saved.kind || "course", saved.id) : null;
  if (mapped && !mapped.owned) return mapped;
  if (kind === "course") {
    const fb = defaultNextCourseId(fromId);
    return fb ? resolveNextTarget(fb.kind, fb.id) : null;
  }
  if (kind === "webinar" || kind === "mentor") {
    const host = kind === "webinar"
      ? allWebinars().find((w) => w.id === fromId)?.by
      : allMentorPrograms().find((p) => p.id === fromId)?.by;
    const pool = allCourses().filter((c) => !enrolled().includes(c.id));
    const same = pool.find((c) => c.instructor === host);
    const fallback = same || pool.slice().sort((a, b) => Number(a.price) - Number(b.price))[0];
    return fallback ? resolveNextTarget("course", fallback.id) : null;
  }
  return null;
}

function nextCourseOffer(fromId) {
  const offer = nextOffer("course", fromId);
  if (!offer || offer.kind !== "course") return offer ? { title: offer.title, instructor: offer.by, price: offer.price, old: offer.old, id: offer.id, learners: offer.learners || "", _offer: offer } : null;
  return allCourses().find((c) => c.id === offer.id) || null;
}

function takeNextOffer(kind, id) {
  if (kind === "webinar") registerForWebinar(id);
  else if (kind === "mentor") enrollMentorProgram(id);
  else enroll(id);
}

function courseNudgeCopy(fromTitle, next, reason) {
  if (reason === "done" || reason === "live-end") {
    return {
      kicker: reason === "live-end" ? "Session ended. The next desk is open." : "Certificate unlocked. Momentum is rare.",
      title: "Don't stop at the finish line",
      body: `You just finished ${fromTitle}. ${next.title} is the next written process — same desk language, next setup.`
    };
  }
  if (reason === "dash") {
    return {
      kicker: "You bought the first classroom. Most people stall here.",
      title: "Open the next desk before the first one goes cold",
      body: `${next.title} is the step learners take after ${fromTitle}, so the first buy turns into a process — not a one-off video.`
    };
  }
  return {
    kicker: "You opened the door. Keep the chain.",
    title: "This one got you in. The next one makes it stick.",
    body: `You started with ${fromTitle}. ${next.title} is the natural next setup, so you do not leave the first step unused.`
  };
}

function pathNudgeHTML(fromTitle, fromKind, fromId, reason) {
  const next = nextOffer(fromKind, fromId);
  if (!next) return "";
  const copy = courseNudgeCopy(fromTitle, next, reason);
  const nextPrice = next.kind === "course" ? courseFinalPrice(next.price) : Number(next.price || 0);
  const save = next.old && nextPrice ? Math.max(0, Math.round((1 - nextPrice / Number(next.old)) * 100)) : 0;
  return `<section class="cd-nudge" data-nudge="${escapeHtml(next.id)}">
    <div class="cd-nudge-copy">
      <span class="cd-nudge-kicker">${escapeHtml(copy.kicker)}</span>
      <h3>${escapeHtml(copy.title)}</h3>
      <p>${escapeHtml(copy.body)}</p>
      <div class="cd-nudge-path" aria-hidden="true">
        <em>You have</em><b>${escapeHtml(fromTitle)}</b>
        <i>→</i>
        <em>Next</em><strong>${escapeHtml(next.title)}</strong>
      </div>
    </div>
    <div class="cd-nudge-offer">
      <small>by ${escapeHtml(next.by || "")}${next.learners ? ` · ${escapeHtml(next.learners)} learners` : ""}</small>
      <div class="cd-nudge-price">${nextPrice ? rupeeAmount(nextPrice) : "Free"}${Number(next.old) > nextPrice ? ` <s>₹${Number(next.old).toLocaleString("en-IN")}</s>` : ""}${save ? ` <span>SAVE ${save}%</span>` : ""}</div>
      <div class="cd-nudge-actions">
        <button type="button" class="btn btn-primary" data-nudge-kind="${escapeHtml(next.kind)}" data-nudge-id="${escapeHtml(next.id)}">${escapeHtml(next.label)}</button>
        <a class="btn btn-ghost" href="${escapeHtml(next.href)}">See the syllabus</a>
      </div>
    </div>
  </section>`;
}

function courseNudgeHTML(from, reason) {
  return pathNudgeHTML(from.title, "course", from.id, reason);
}

function offerBannerHTML(next) {
  if (!next?.id) return "";
  if (next.kind === "webinar") {
    const w = allWebinars().find((x) => x.id === next.id);
    return w ? `<div class="yt-upsell-banner">${webinarBannerHTML(w)}</div>` : "";
  }
  if (next.kind === "mentor") {
    const p = allMentorPrograms().find((x) => x.id === next.id);
    if (!p) return "";
    return `<div class="yt-upsell-banner yt-upsell-mentor" style="--mp:${p.tint || "#4f46e5"}">
      <span class="wb-chip">Bizgarh</span>
      <div class="web-banner-copy"><small>Mentorship</small><b>${escapeHtml(p.title)}</b></div>
      <img src="${photoFor(p.by)}" alt="">
    </div>`;
  }
  const c = allCourses().find((x) => x.id === next.id);
  if (!c) return "";
  return courseThumbHTML(c);
}

function courseNudgePlayerHTML(from, nextCourse, awarded) {
  const next = nextOffer("course", from.id) || (nextCourse ? resolveNextTarget("course", nextCourse.id) : null);
  if (next) {
    const copy = courseNudgeCopy(from.title, next, awarded ? "done" : "buy");
    return `<div class="yt-upsell">
      <span class="yt-upsell-pill">${awarded ? "Classroom complete" : "Keep the streak"}</span>
      <h3>${escapeHtml(copy.title)}</h3>
      <p>${escapeHtml(copy.body)}</p>
      <div class="yt-upsell-next">
        ${offerBannerHTML(next)}
        <div class="yt-upsell-meta">
          <b>${escapeHtml(next.title)}</b>
          <small>${next.price ? rupeeAmount(next.kind === "course" || !next.kind ? courseFinalPrice(next.price) : next.price) : "Free"} · by ${escapeHtml(next.by || "")}</small>
        </div>
      </div>
      <div class="yt-end-actions">
        ${awarded ? `<button type="button" class="yt-end-play" data-cert-download="${escapeHtml(from.id)}">Download certificate</button>` : ""}
        <button type="button" class="${awarded ? "" : "yt-end-play"}" data-nudge-kind="${escapeHtml(next.kind)}" data-nudge-id="${escapeHtml(next.id)}">Enroll next →</button>
        <a href="${escapeHtml(next.href)}">See syllabus</a>
        <button type="button" id="endCancel">Close</button>
      </div>
    </div>`;
  }
  return `<div class="yt-upsell">
    <span class="yt-upsell-pill">${awarded ? "Classroom complete" : "Finished"}</span>
    <h3>${awarded ? "Certificate unlocked" : "You reached the last lesson"}</h3>
    <p>${awarded ? "Download it, then open another classroom so the finish does not go cold." : "Browse the next classroom while this one is still fresh."}</p>
    <div class="yt-end-actions">
      ${awarded ? `<button type="button" class="yt-end-play" data-cert-download="${escapeHtml(from.id)}">Download certificate</button>` : ""}
      <a class="yt-end-play" href="/courses">Browse classrooms</a>
      <button type="button" id="endCancel">Close</button>
    </div>
  </div>`;
}

function bindCourseNudge(root = document) {
  root.querySelectorAll("[data-nudge-id]").forEach((btn) => {
    if (btn.dataset.boundNudge) return;
    btn.dataset.boundNudge = "1";
    btn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      takeNextOffer(btn.dataset.nudgeKind || "course", btn.dataset.nudgeId);
    });
  });
  root.querySelectorAll("[data-nudge-buy]").forEach((btn) => {
    if (btn.dataset.boundNudge) return;
    btn.dataset.boundNudge = "1";
    btn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      enroll(btn.dataset.nudgeBuy);
    });
  });
}

function dashboardPathNudgeHTML(user) {
  const mine = ownedCourses(user.email);
  if (!mine.length) return "";
  const cheapest = mine.slice().sort((a, b) => Number(a.c.price) - Number(b.c.price))[0];
  const onlyStarter = mine.length === 1 || mine.every((x) => Number(x.c.price) <= 499);
  if (!onlyStarter && mine.length > 2) return "";
  return courseNudgeHTML(cheapest.c, "dash");
}

function webinarCardHTML(w, i) {
  const meta = webinarProfile(w);
  const enrolled = isWebinarRegistered(w.id);
  return `
    <a class="wb-card webinar-card" href="${webinarHref(w.id)}">
      <div class="wb-card-shot">${webinarBannerHTML(w, i)}</div>
      <div class="wb-card-body">
        <span class="wb-card-when">${escapeHtml(webinarWhenShort(w))}</span>
        <h3>${escapeHtml(w.title)}</h3>
        <p>by ${escapeHtml(w.by)}</p>
        <div class="wb-card-foot">
          ${meta.price ? `<b>₹${Number(meta.price).toLocaleString("en-IN")}</b>` : `<b>FREE</b><s>₹${Number(meta.listPrice).toLocaleString("en-IN")}</s>`}
          ${enrolled ? `<em>Enrolled</em>` : ""}
        </div>
      </div>
    </a>`;
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (ch) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[ch]));
}

function learnerReviews() {
  return readList(LEARNER_REVIEWS_KEY);
}
function setLearnerReviews(list) { writeList(LEARNER_REVIEWS_KEY, list); }
function reviewTargetTitle(kind, id) {
  if (kind === "webinar") return allWebinars().find((x) => x.id === id)?.title || id;
  if (kind === "mentor") return allMentorPrograms().find((x) => x.id === id)?.title || id;
  return allCourses().find((x) => x.id === id)?.title || id;
}
function canReview(kind, id) {
  const u = getUser();
  if (!u) return false;
  if (kind === "course") return isEnrolled(id) && typeof certFor === "function" && !!certFor(u.email, id);
  if (kind === "webinar") {
    const w = allWebinars().find((x) => x.id === id);
    return isWebinarRegistered(id) && w && w.status === "ended";
  }
  if (kind === "mentor") {
    const p = allMentorPrograms().find((x) => x.id === id);
    return isMentorEnrolled(id) && p && mentorPhase(p) === "ended";
  }
  return false;
}
function myReview(kind, id) {
  const u = getUser();
  if (!u) return null;
  return learnerReviews().find((r) => r.email === u.email && r.kind === kind && r.targetId === id) || null;
}
function reviewsFor(kind, id) {
  return allReviews().filter((r) => (r.kind || "course") === kind && (r.targetId === id || r.courseId === id));
}
function ratingStats(kind, id) {
  const list = reviewsFor(kind, id);
  const count = list.length;
  const avg = count ? (list.reduce((s, r) => s + Number(r.stars || 0), 0) / count).toFixed(1) : "0.0";
  return { count, avg };
}
function submitLearnerReview(kind, id, fields) {
  const u = getUser();
  if (!u || !canReview(kind, id)) return null;
  const text = String(fields.text || "").trim();
  if (!text) return null;
  const stars = Math.min(5, Math.max(1, Number(fields.stars) || 5));
  const title = reviewTargetTitle(kind, id);
  const row = {
    id: "lr-" + Date.now(),
    kind,
    targetId: id,
    name: u.name || "Learner",
    email: u.email,
    city: String(fields.city || "").trim() || "India",
    photo: `https://ui-avatars.com/api/?name=${encodeURIComponent(u.name || "Learner")}&background=eef2ff&color=4f46e5&size=128`,
    stars,
    text,
    course: title,
    courseId: kind === "course" ? id : "",
    when: "Just now",
    lang: /[\u0900-\u097F]/.test(text) ? "hi" : "en",
    at: new Date().toISOString(),
    source: "learner"
  };
  setLearnerReviews([row, ...learnerReviews().filter((r) => !(r.email === u.email && r.kind === kind && r.targetId === id))]);
  return row;
}
function reviewFormHTML(kind, id) {
  const mine = myReview(kind, id);
  const ready = canReview(kind, id);
  const user = getUser();
  const label = kind === "webinar" ? "webinar" : kind === "mentor" ? "desk" : "classroom";
  const stars = mine ? Number(mine.stars) : 5;
  let gate = "";
  if (!user) gate = "Login to put your name on this review.";
  else if (!ready) gate = kind === "course" ? "Finish the last lesson, then this note goes live." : "Reviews open after this desk ends.";
  return `<form class="desk-review${gate ? " is-gated" : ""}" data-review-kind="${escapeHtml(kind)}" data-review-id="${escapeHtml(id)}">
    <span class="desk-review-kicker">Write a review</span>
    <h3>How did this ${label} sit with you?</h3>
    <p class="desk-review-sub">A star rating and a few honest lines. It publishes on Reviews as soon as you submit.</p>
    <div class="desk-stars" role="radiogroup" aria-label="Stars">
      ${[1, 2, 3, 4, 5].map((n) => `<button type="button" data-star="${n}" class="${n <= stars ? "on" : ""}" style="--s:${n}">★</button>`).join("")}
    </div>
    <input type="hidden" name="stars" value="${stars}">
    <textarea name="text" required maxlength="400" placeholder="What stayed with you after you finished?">${mine ? escapeHtml(mine.text) : ""}</textarea>
    <div class="desk-review-row">
      <input name="city" maxlength="40" placeholder="City (optional)" value="${mine ? escapeHtml(mine.city || "") : ""}">
      <button class="btn btn-primary desk-review-go" type="submit">${mine ? "Update review" : "Submit review"}</button>
    </div>
    ${gate ? `<p class="desk-review-gate">${gate}</p>` : mine ? `<p class="desk-review-thanks">You rated this ${mine.stars}★. Edit and submit again anytime.</p>` : ""}
  </form>`;
}
function itemReviewsBlockHTML(kind, id) {
  const stats = ratingStats(kind, id);
  const list = reviewsFor(kind, id);
  return `<section class="cd-card desk-reviews-card" id="deskReviews" data-review-block="${escapeHtml(kind)}" data-review-target="${escapeHtml(id)}">
    <div class="cd-ov-head">
      <h2>Reviews</h2>
      <p class="cd-ov-meta">${stats.count ? `<span>★ ${stats.avg}</span><span>${stats.count} review${stats.count === 1 ? "" : "s"}</span>` : `<span>Be the first to review</span>`}</p>
    </div>
    ${reviewFormHTML(kind, id)}
    <div class="desk-review-list">${list.slice(0, 8).map(reviewCardHTML).join("")}</div>
  </section>`;
}
function refreshDeskReviews(kind, id) {
  const host = document.getElementById("deskReviews");
  if (!host) return;
  const parent = host.parentElement;
  host.outerHTML = itemReviewsBlockHTML(kind, id);
  bindReviewForm(parent || document);
}
function bindReviewForm(root = document) {
  root.querySelectorAll("[data-review-kind]").forEach((form) => {
    if (form.dataset.boundReview) return;
    form.dataset.boundReview = "1";
    form.querySelectorAll("[data-star]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        const n = Number(btn.dataset.star);
        form.stars.value = String(n);
        form.querySelectorAll("[data-star]").forEach((x) => x.classList.toggle("on", Number(x.dataset.star) <= n));
      });
    });
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      e.stopPropagation();
      const kind = form.dataset.reviewKind;
      const id = form.dataset.reviewId;
      if (!getUser()) {
        try {
          sessionStorage.setItem("tradeshalaPendingReview", JSON.stringify({
            kind, id,
            stars: form.stars.value,
            text: form.text.value,
            city: form.city?.value || ""
          }));
        } catch { /* ignore */ }
        if (typeof requireAuth === "function") requireAuth(() => consumePendingReview());
        else toast("Login to submit a review");
        return;
      }
      const row = submitLearnerReview(kind, id, {
        stars: form.stars.value,
        text: form.text.value,
        city: form.city?.value
      });
      if (!row) {
        toast(canReview(kind, id) ? "Write a short review first" : "Finish this desk first, then review");
        return;
      }
      toast("Review is live");
      refreshDeskReviews(kind, id);
      if (typeof paintReviewMarquee === "function") {
        paintReviewMarquee(document.getElementById("reviewMarquee"));
        paintReviewMarquee(document.getElementById("learnReviews"), true);
      }
    });
  });
}

function deskReviewSeeds() {
  return [
    { id: "seed-w1", kind: "webinar", targetId: "w1", name: "Isha Verma", city: "Delhi", photo: "/img/reviews/isha-verma-2.jpg", stars: 5, text: "Mujhe live classes kaafi useful lagi. Concepts clear hue aur doubts solve karne se bhi achha support mila", course: "Gap & Go for Nifty Options", courseId: "", when: "1 week ago", lang: "hi", source: "seed" },
    { id: "seed-w0", kind: "webinar", targetId: "w0", name: "Rohit Nair", city: "Kochi", photo: "/img/reviews/rohit-nair.jpg", stars: 4, text: "I walked in knowing absolutely nothing about financial markets and walked out building my own diversified long-term portfolio. The step-by-step roadmap makes complex market jargon remarkably easy to digest.", course: "Gap & Go Replay Desk", courseId: "", when: "3 weeks ago", lang: "en", source: "seed" },
    { id: "seed-m1", kind: "mentor", targetId: "mp-breakout", name: "Sana Qureshi", city: "Hyderabad", photo: "/img/reviews/sana-qureshi.jpg", stars: 5, text: "Mera overall experience kaafi achha raha hai. Classes mein concepts ko simple aur practical way mein explain kiya jata hai. Doubts clear karne ka bhi achha support milta hai.", course: "Intraday Desk Mentorship", courseId: "", when: "4 days ago", lang: "hi", source: "seed" },
    { id: "seed-m2", kind: "mentor", targetId: "mp-closed", name: "Kabir Shah", city: "Ahmedabad", photo: "/img/reviews/kabir-shah-4.jpg", stars: 4, text: "The live classes are really helpful. Concepts are explained clearly, and the overall learning experience has been excellent.", course: "Intraday Journal Cohort", courseId: "", when: "1 month ago", lang: "en", source: "seed" }
  ];
}
let reviewsDataP = null;
function ensureReviewsData() {
  if (Array.isArray(window.REVIEWS)) return Promise.resolve();
  if (reviewsDataP) return reviewsDataP;
  reviewsDataP = new Promise((resolve) => {
    const s = document.createElement("script");
    s.src = "/js/reviews-data.js?v=77";
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => resolve();
    document.head.appendChild(s);
  });
  return reviewsDataP;
}
function allReviews() {
  const seed = (Array.isArray(window.REVIEWS) ? window.REVIEWS : []).map((r) => ({
    ...r,
    kind: r.kind || "course",
    targetId: r.targetId || r.courseId || ""
  }));
  const merged = learnerReviews().concat(deskReviewSeeds(), seed);
  const seen = new Set();
  return merged.filter((r) => {
    const key = `${String(r.name || "").toLowerCase()}|${String(r.course || "").toLowerCase()}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function reviewCardHTML(r) {
  const starVal = Math.max(0, Math.min(5, Number(r.stars) || 0));
  const starFull = Math.floor(starVal + 1e-9);
  const starHalf = starVal - starFull >= 0.5 - 1e-9 && starFull < 5;
  const stars = "★".repeat(starFull) + (starHalf ? "½" : "") + "☆".repeat(Math.max(0, 5 - starFull - (starHalf ? 1 : 0)));
  const fb = `https://ui-avatars.com/api/?name=${encodeURIComponent(r.name)}&background=eef2ff&color=4f46e5&size=128`;
  return `<article class="review-card">
    <div class="review-top"><span class="review-stars">${stars}</span><small>${escapeHtml(r.when || "")}</small></div>
    <p>${escapeHtml(r.text).replace(/\n/g, "<br>")}</p>
    <div class="reviewer">
      <img src="${r.photo}" alt="" loading="lazy" onerror="this.onerror=null;this.src='${fb}'">
      <div><strong>${escapeHtml(r.name)}</strong><span class="muted">${escapeHtml(r.city)} · ${escapeHtml(r.course)}</span></div>
    </div>
  </article>`;
}

function paintReviewMarquee(host, single) {
  if (!host) return;
  const list = allReviews();
  if (!list.length) return;
  const row1 = list.slice(0, 8);
  const row2 = list.slice(8, 16);
  const paint = (rows) => rows.concat(rows).map(reviewCardHTML).join("");
  host.innerHTML = single
    ? `<div class="review-row"><div class="review-track">${paint(row1)}</div></div>`
    : `<div class="review-row"><div class="review-track">${paint(row1)}</div></div>
    <div class="review-row reverse"><div class="review-track">${paint(row2)}</div></div>`;
}
function renderHomeReviews() {
  const host = document.getElementById("reviewMarquee");
  if (!host) return;
  ensureReviewsData().then(() => {
    paintReviewMarquee(host);
    const n = allReviews().length;
    if (!n) return;
    const sec = host.closest("section");
    const blurb = sec?.querySelector(".row-between .muted");
    const link = sec?.querySelector('a[href="/reviews"]');
    if (blurb) blurb.textContent = `${n} honest notes from desks across India — not a highlight reel.`;
    if (link) link.textContent = `Read all ${n} →`;
  });
}

function renderReviewsPage() {
  const grid = document.getElementById("reviewsGrid");
  if (!grid) return;
  ensureReviewsData().then(() => paintReviewsPage(grid));
}
function paintReviewsPage(grid) {
  const list = allReviews();
  const summary = document.getElementById("reviewsSummary");
  const avg = list.length ? (list.reduce((s, r) => s + r.stars, 0) / list.length).toFixed(1) : "0";
  if (summary) summary.textContent = `${list.length} reviews · ${avg} average from desks across India.`;
  let filter = "all";
  let q = "";
  let shown = 18;
  const filtered = () => list.filter((r) => {
    if (filter === "5" && r.stars !== 5) return false;
    if (filter === "4" && r.stars !== 4) return false;
    if (filter === "3" && r.stars > 3) return false;
    if (filter === "hi" && r.lang === "en") return false;
    if (filter === "en" && r.lang !== "en") return false;
    if (filter === "course" && (r.kind || "course") !== "course") return false;
    if (filter === "webinar" && r.kind !== "webinar") return false;
    if (filter === "mentor" && r.kind !== "mentor") return false;
    if (q) {
      const hay = `${r.name} ${r.city} ${r.course} ${r.text}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
  const paint = () => {
    const rows = filtered();
    grid.innerHTML = rows.slice(0, shown).map(reviewCardHTML).join("") || `<div class="empty">No reviews match that filter.</div>`;
    const more = document.getElementById("loadMoreReviews");
    if (more) more.style.display = shown >= rows.length ? "none" : "inline-flex";
  };
  document.getElementById("reviewFilters")?.addEventListener("click", (e) => {
    const chip = e.target.closest("[data-rev]");
    if (!chip) return;
    document.querySelectorAll("#reviewFilters .chip").forEach((c) => c.classList.remove("active"));
    chip.classList.add("active");
    filter = chip.dataset.rev;
    shown = 18;
    paint();
  });
  document.getElementById("reviewSearch")?.addEventListener("input", (e) => {
    q = e.target.value.trim().toLowerCase();
    shown = 18;
    paint();
  });
  document.getElementById("loadMoreReviews")?.addEventListener("click", () => {
    shown += 18;
    paint();
  });
  paint();
}

function bindExploreTiles() {
  /* Hover motion is CSS-only so the homepage stays light. */
}

function applyCourseFilter(cat, query, scroll) {
  const filter = courseFilterFromCat(cat);
  document.querySelectorAll(".filters .chip").forEach((c) => c.classList.toggle("active", c.dataset.filter === filter));
  document.querySelectorAll(".cat-card").forEach((a) => {
    a.classList.toggle("on", a.dataset.cat === cat || (filter !== "all" && courseFilterFromCat(a.dataset.cat) === filter));
  });
  renderCourses("#allCoursesGrid", filter, true, query || "");
  if (scroll) document.getElementById("courseLibrary")?.scrollIntoView({ behavior: "smooth", block: "start" });
}

function bindCourseLibrary() {
  const grid = document.getElementById("allCoursesGrid");
  if (!grid) return;
  const libraryQuery = () => new URLSearchParams(location.search).get("q") || "";
  const params = new URLSearchParams(location.search);
  const q = libraryQuery();
  const cat = params.get("cat") || "all";
  if (q) {
    const si = document.getElementById("searchInput");
    if (si) si.value = q;
  }
  applyCourseFilter(cat, q, false);
  const pushLibrary = (next, query) => {
    const keepQ = query ? `&q=${encodeURIComponent(query)}` : "";
    history.pushState({ cat: next }, "", `/courses?cat=${encodeURIComponent(next)}${keepQ}#library`);
  };
  document.querySelector("[data-cat-grid]")?.addEventListener("click", (e) => {
    const a = e.target.closest("a.cat-card");
    if (!a) return;
    e.preventDefault();
    const next = courseFilterFromCat(a.dataset.cat);
    const query = libraryQuery();
    pushLibrary(next, query);
    applyCourseFilter(next, query, true);
  });
  document.querySelectorAll(".filters .chip").forEach((chip) => {
    chip.addEventListener("click", () => {
      const next = chip.dataset.filter;
      const query = libraryQuery();
      pushLibrary(next, query);
      applyCourseFilter(next, query, true);
    });
  });
  window.addEventListener("popstate", () => {
    const p = new URLSearchParams(location.search);
    applyCourseFilter(p.get("cat") || "all", p.get("q") || "", false);
  });
  if (params.get("cat") || location.hash === "#library") {
    document.getElementById("courseLibrary")?.scrollIntoView({ behavior: "auto", block: "start" });
  }
}

function traderFace(m) {
  const pack = typeof instructorPack === "function" ? instructorPack(m.name) : {};
  const faces = {
    "Aarav Mehta": { badge: "Expert", tone: "violet", exp: "star" },
    "Neha Kapoor": { badge: "Specialist", tone: "amber", exp: "trophy" },
    "Vikram Singh": { badge: "Coach", tone: "purple", exp: "cap" },
    "Ananya Rao": { badge: "Investor", tone: "orange", exp: "chart" },
    "Kabir Joshi": { badge: "Expert", tone: "blue", exp: "shield" },
    "Rohan Desai": { badge: "Specialist", tone: "amber", exp: "trophy" },
    "Priya Nair": { badge: "Investor", tone: "teal", exp: "chart" },
    "Meera Iyer": { badge: "Coach", tone: "purple", exp: "cap" }
  };
  return Object.assign({ badge: "Expert", tone: "violet", exp: "star", years: "8+" }, faces[m.name] || {}, { years: pack.years || "8+" });
}

function traderIcon(kind) {
  const icons = {
    expert: '<path d="M4 15.2 9 10.8l3.2 3L20 7"/><path d="M14.2 7H20v5.6"/>',
    specialist: '<circle cx="12" cy="12" r="7.2"/><path d="M12 8.2V12l2.6 1.6"/>',
    coach: '<path d="M11 4.6 6.6 13h4.2l-.8 6.4L17.6 11h-4.1L14.4 4.6H11Z"/>',
    investor: '<path d="M8 8.2V6.8A4 4 0 0 1 16 6.8v1.4"/><rect x="5.2" y="8.2" width="13.6" height="10.4" rx="2"/><path d="M5.2 12.4h13.6"/>',
    pulse: '<path d="M3.6 13h3.2l1.8-4.4 2.6 8.2 2-3.8H20"/>',
    clock: '<circle cx="12" cy="12" r="7.2"/><path d="M12 8.2V12l2.6 1.6"/>',
    bolt: '<path d="M11 4.6 6.6 13h4.2l-.8 6.4L17.6 11h-4.1L14.4 4.6H11Z"/>',
    bag: '<path d="M8 8.2V6.8A4 4 0 0 1 16 6.8v1.4"/><rect x="5.2" y="8.2" width="13.6" height="10.4" rx="2"/>',
    leaf: '<path d="M6.4 15.2c2.8 2.8 8.8 2.2 10.8-2.2 0-6-4.6-8.8-8.8-8.6-1.8 3.4-.8 8.2-2 10.8Z"/><path d="M8.4 14.8c1.8-2 3.2-5 3.6-8"/>',
    star: '<path d="m12 3.6 2.1 4.3 4.7.7-3.4 3.3.8 4.7L12 14.4 7.8 16.6l.8-4.7-3.4-3.3 4.7-.7Z"/>',
    trophy: '<path d="M8 20h8M12 16.6V20M7.4 4.6h9.2v4.2c0 3.2-2 5.8-4.6 5.8S7.4 12 7.4 8.8V4.6Z"/><path d="M7.4 6.6H5.2A2.4 2.4 0 0 0 5.2 11h2M16.6 6.6h2.2a2.4 2.4 0 0 1 0 4.4h-2"/>',
    cap: '<path d="M3 10.2 12 5.2l9 5-9 5-9-5Z"/><path d="M7 12.4v4.2c0 .6 2.2 2 5 2s5-1.4 5-2v-4.2"/><path d="M21 11.2v5.2"/>',
    chart: '<path d="M4 16.4 9 11.8l3.3 3.1L20 7.4"/><path d="M14.4 7.4H20V13"/>',
    shield: '<path d="M12 3.5 5 6.2v5.6c0 4.2 2.9 7.3 7 8.7 4.1-1.4 7-4.5 7-8.7V6.2L12 3.5Z"/>'
  };
  return `<svg viewBox="0 0 24 24" fill="none" aria-hidden="true">${icons[kind] || icons.expert}</svg>`;
}

/* cache-bust desk87: Rashmi Baruah rangoli-2 phone photo + reviews-data v=63 */
/* cache-bust desk90: Navya Pandey + Abhishek Sen reviews + reviews-data v=66 */
/* cache-bust desk91: Abhishek Sen back/side lakeside DP abhishek-sen-3 + reviews-data v=67 */
/* cache-bust desk93: live edge purge after poisoned desk91/v67 + reviews-data v=68 */
/* cache-bust desk94: Kavitha Ghosh review English text + reviews-data v=69 */
/* cache-bust desk95: Sunita Vyas review English text + DP sunita-vyas-2 + reviews-data v=70 */
/* cache-bust desk96: Sunita Vyas DP sunita-vyas-3 candid balcony + reviews-data v=71 */
/* cache-bust desk97: Sunita Vyas DP sunita-vyas-4 restaurant half-body + reviews-data v=72 */
/* cache-bust desk98: Sunita Vyas fresh DP sunita-vyas-5 restaurant half-body + reviews-data v=73 */
/* cache-bust desk99: Sunita Vyas DP sunita-vyas-6 pink dhaba half-body + reviews-data v=74 */
/* cache-bust desk100: Sunita Vyas DP sunita-vyas-7 modern restaurant half-body + reviews-data v=75 */
/* cache-bust desk101: Sunita Vyas DP sunita-vyas-8 Indian-face restaurant + reviews-data v=76 */
/* cache-bust desk102: Manoj Dutta EN 4-things list + DP manoj-dutta-2 + reviews-data v=77 */
/* cache-bust desk104: Aarav Mehta instructor DP /img/instructors/aarav-mehta.jpg?v=1 */
/* cache-bust desk105: Aarav Mehta DP redo candidate-6 phone realism /img/instructors/aarav-mehta.jpg?v=2 */
/* cache-bust desk106: Aarav Mehta DP beard+blackboard candidate-7 /img/instructors/aarav-mehta.jpg?v=3 */
/* cache-bust desk107: Aarav Mehta DP inspo-vibe non-clone candidate-10 /img/instructors/aarav-mehta.jpg?v=4 */
/* cache-bust desk108: Neha Kapoor instructor DP outdoor teal /img/instructors/neha-kapoor.jpg?v=1 */
/* cache-bust desk109: Neha Kapoor DP redo indoor classroom phone-real r2-c5 /img/instructors/neha-kapoor.jpg?v=2 */
/* cache-bust desk110: Neha Kapoor DP phone-grain pass indoor r2-c5 /img/instructors/neha-kapoor.jpg?v=3 */
/* cache-bust desk111: Neha+Aarav instructor DPs Isha/ref phone realism /img/instructors/neha-kapoor.jpg?v=4 /img/instructors/aarav-mehta.jpg?v=5 */
/* cache-bust desk112: edge purge after CF miss on #68 merge /img/instructors/neha-kapoor.jpg?v=5 /img/instructors/aarav-mehta.jpg?v=6 */
/* cache-bust desk113: restore Aarav Mehta DP to pre-#68 live (7c4053f / desk107 / candidate-10) /img/instructors/aarav-mehta.jpg?v=7; Neha kept */
/* cache-bust desk114: Neha Kapoor DP Isha-look compose (pose/cloth/bg + phone realism) /img/instructors/neha-kapoor.jpg?v=6; Aarav unchanged */
/* cache-bust desk115: edge purge after CF poison on #71 (?v=6 held old JPEG; app.js?v=desk114 held pre-merge) /img/instructors/neha-kapoor.jpg?v=8 */
/* cache-bust desk116: Kabir Joshi instructor DP chalkboard check shirt /img/instructors/kabir-joshi.jpg?v=1 */
/* cache-bust desk117: Kabir Joshi DP skin tone warm medium-tan golden-olive /img/instructors/kabir-joshi.jpg?v=2 */
/* cache-bust desk118: Kabir Joshi DP phone-realism redo natural medium Indian skin /img/instructors/kabir-joshi.jpg?v=3 */
/* cache-bust desk119: Kabir Joshi DP Facebook/phone candid pores grain natural light /img/instructors/kabir-joshi.jpg?v=4 */
/* cache-bust desk120: edge purge after CF poison on #75 (app.js?v=desk119 held pre-merge desk118; Kabir JPEG ?v=4 OK) /img/instructors/kabir-joshi.jpg?v=4 */
/* cache-bust desk121: Kabir Joshi DP outdoor park path phone-candid blur /img/instructors/kabir-joshi.jpg?v=5 */
/* cache-bust desk122: Kabir Joshi DP outdoor + Isha phone-face pores/flyaways grain /img/instructors/kabir-joshi.jpg?v=6 */
/* cache-bust desk123: Kabir Joshi DP user phone-ref skin/beard grain outdoor /img/instructors/kabir-joshi.jpg?v=7 */
/* cache-bust desk124: Kabir Joshi DP remove Royal Enfield neck watermark bleed /img/instructors/kabir-joshi.jpg?v=8 */
/* cache-bust desk125: Rohan Desai instructor DP user-ref face/style copy /img/instructors/rohan-desai.jpg?v=1 */
/* cache-bust desk126: Rohan Desai DP face identity shift (keep outfit/corridor) /img/instructors/rohan-desai.jpg?v=2 */
/* cache-bust desk127: restore Rohan Desai DP to desk125 ref-match phone look /img/instructors/rohan-desai.jpg?v=3 */
/* cache-bust desk129: Rohan Desai DP second-user-ref vibe, copyright-safe face, no dreamstime /img/instructors/rohan-desai.jpg?v=4 */
/* cache-bust desk130: Kabir Joshi DP laptop khaki studio vibe natural face /img/instructors/kabir-joshi.jpg?v=9 */
/* cache-bust desk131: edge purge after CF poison on #83 (app.js?v=desk130 held pre-merge desk129; Kabir JPEG ?v=9 OK) /img/instructors/kabir-joshi.jpg?v=9 */
/* cache-bust desk132: Rohan Desai DP gallery hallway user-ref vibe, no Gemini watermark /img/instructors/rohan-desai.jpg?v=5 */
/* cache-bust desk133: Rohan Desai DP scrub Gemini BR star (crop-only) /img/instructors/rohan-desai.jpg?v=6 */
/* cache-bust desk134: Rohan Desai DP center face for circle/avatar crop /img/instructors/rohan-desai.jpg?v=7 */
/* cache-bust desk135: edge purge after CF poison on #86 (app.js?v=desk134 held desk133; Rohan JPEG ?v=7 held v6) /img/instructors/rohan-desai.jpg?v=8 */
/* cache-bust desk136: Rohan Desai DP widen framing (crop-only from desk133 flutter) /img/instructors/rohan-desai.jpg?v=9 */
/* cache-bust desk138: Rohan Desai DP zoom-out extend gallery half-body /img/instructors/rohan-desai.jpg?v=11 */
/* cache-bust desk138b: center face for circle (same zoom, right gallery extend) /img/instructors/rohan-desai.jpg?v=12 */
/* cache-bust desk139: complete right hand on midriff (same zoom/center) /img/instructors/rohan-desai.jpg?v=13 */
/* cache-bust desk140: Neha Kapoor DP from user photo ref (site 640x860 + flutter 864x1152) /img/instructors/neha-kapoor.jpg?v=8 */
/* cache-bust desk141: Vikram Singh DP from user photo ref (site 640x860 + flutter 864x1152) /img/instructors/vikram-singh.jpg?v=1 */
/* cache-bust desk142: Neha Kapoor DP from user photo ref-2 (site 640x860 + flutter 864x1152) /img/instructors/neha-kapoor.jpg?v=9 */
/* cache-bust desk143: Ananya Rao DP from user photo ref (site 640x860 + flutter 864x1152) /img/instructors/ananya-rao.jpg?v=1 */
/* cache-bust desk144: Ananya Rao DP zoom-out half-body (site 640x860 + flutter 864x1152) /img/instructors/ananya-rao.jpg?v=2 */
/* cache-bust desk145: Meera Iyer DP from user photo ref (site 640x860 + flutter 864x1152) /img/instructors/meera-iyer.jpg?v=1 */
/* cache-bust desk146: Kabir Joshi DP from user photo ref (scrub sparkle; site 640x860 + flutter 864x1152) /img/instructors/kabir-joshi.jpg?v=10 */
/* cache-bust desk147: Priya Nair DP from user photo ref (site 640x860 + flutter 864x1152) /img/instructors/priya-nair.jpg?v=1 */
/* cache-bust desk148: Priya Nair DP zoom-out half-body Neha-scale (site 640x860 + flutter 864x1152) /img/instructors/priya-nair.jpg?v=2 */
/* cache-bust desk149: Priya Nair DP mid framing faceH~0.31 (site 640x860 + flutter 864x1152) /img/instructors/priya-nair.jpg?v=3 */
/* cache-bust desk150: Priya Nair DP larger full frame faceH~0.35 (site 640x860 + flutter 864x1152) /img/instructors/priya-nair.jpg?v=4 */
/* cache-bust desk151: Aarav Mehta user-photo DP half-body crop (site 640x860 + flutter 864x1152) /img/instructors/aarav-mehta.jpg?v=8 */
/* cache-bust desk152: Meera Iyer DP from user photo ref-2 (site 640x860 + flutter 864x1152) /img/instructors/meera-iyer.jpg?v=2 */
/* cache-bust desk153: Ananya Rao DP from user photo ref-2 (site 640x860 + flutter 864x1152) /img/instructors/ananya-rao.jpg?v=3 */
/* cache-bust desk154: Rohan Desai DP from B&W user photo (scrub sparkle, site 640x860 + flutter 864x1152) /img/instructors/rohan-desai.jpg?v=14 */
/* cache-bust desk155: Neha Kapoor DP from user photo ref-3 (scrub sparkle, site 640x860 + flutter 864x1152) /img/instructors/neha-kapoor.jpg?v=10 */
/* cache-bust desk156: About Us redesign — evening desk + Our Vision frosted overlap /css/about.css?v=desk156 /img/about/desk-evening.jpg?v=desk156 */
/* cache-bust desk157: About Us polish — simple intro + wide Vision card /css/about.css?v=desk157 */
/* cache-bust desk158: About Us Vision layout — left photo / right box, short crop /css/about.css?v=desk158 */
/* cache-bust desk159: About Us FAQ set — data-faq-set=about (9 Q&As) */
/* cache-bust desk193: Creator CRM Students sheet + profiles */
/* cache-bust desk192: Creator CRM analytics — nested View detail sheets */
/* cache-bust desk193: Creator CRM white light + dual-layer transform mesh motion */
/* cache-bust desk194: Creator CRM Studio — scripts / recordings / editing queue / content library */
/* cache-bust desk194: Creator CRM mesh behind post-login desk shell (.crm-mesh) */
/* cache-bust desk195: Creator Studio — scripts no-upload for creators; editing queue read-only badges */
/* cache-bust desk196: Creator CRM obvious viewport-travel mesh (vw/vh) + translucent panels */
/* cache-bust desk196: Creator Studio Content Library — fix caption empty box under cells */
/* cache-bust desk196b: Content Library — top-align rows + inline actions so caption has no empty box */
/* cache-bust desk197: Content Library caption empty-box polish */
/* cache-bust desk198: Creator CRM Students sheet + profiles */
/* cache-bust desk164: Razorpay Standard Checkout — create-order + verify-payment + Buy Now */
function traderCardHTML(m, i, opts = {}) {
  const title = String(m.role || m.tag || "Mentor").trim();
  const cloneAttrs = opts.clone ? ' tabindex="-1" aria-hidden="true"' : "";
  const alt = opts.clone ? "" : escapeHtml(m.name);
  return `
      <a class="tr-card" href="${instructorHref(m.name)}"${cloneAttrs} style="--d:${0.08 + i * 0.06}s">
        <span class="tr-shot">
          <img src="${escapeHtml(m.img)}" alt="${alt}" loading="lazy" decoding="async">
        </span>
        <span class="tr-overlay">
          <strong>${escapeHtml(m.name)}</strong>
          <em>${escapeHtml(title)}</em>
        </span>
      </a>`;
}

let _traderMotion = null;

/** Where card i sits on the moving strip. It re-enters on the right only once it has fully left on the left. */
function traderStripX(i, offset, spacing, count, cardWidth) {
  const loop = spacing * count;
  return ((((i * spacing - offset + cardWidth) % loop) + loop) % loop) - cardWidth;
}

/** Cards keep their normal gap; with few experts they spread out so nobody has to show twice. */
function traderStripSpacing(trackWidth, cardWidth, gap, count) {
  return Math.max(cardWidth + gap, (trackWidth + cardWidth) / count);
}

function bindTraderCarousel(sec, opts = {}) {
  const track = sec.querySelector("#mentorTrack");
  if (!track || track.dataset.bound === "1") return;
  track.dataset.bound = "1";
  const stage = sec.querySelector(".tr-stage");
  const count = Number(opts.count || 0);
  const rail = track.querySelector(".tr-rail");
  if (!rail) return;
  // The strip is painted again when the roster loads: stop the old one, go on from the same place.
  const startAt = _traderMotion ? _traderMotion.position() : 0;
  if (_traderMotion) _traderMotion.stop();
  _traderMotion = null;
  // Never use DOM-cloned marquee rails — clones read as duplicate people.
  track.classList.add("is-static");
  track.classList.remove("is-moving");
  if (stage) {
    stage.classList.remove("is-marquee");
    stage.classList.toggle("is-single", count < 2);
    stage.classList.add("is-start", "is-end");
  }
  const pager = sec.querySelector("#traderPager");
  if (pager) pager.hidden = count < 2;
  if (count < 2) return;

  const ctl = new AbortController();
  const on = (el, type, fn, o = {}) => { if (el) el.addEventListener(type, fn, { ...o, signal: ctl.signal }); };
  const reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduce || !("translate" in rail.style)) {
    const scrollByCard = (dir) => {
      const card = rail.querySelector(".tr-card");
      const step = card ? card.getBoundingClientRect().width + 18 : 240;
      track.scrollBy({ left: dir * step, behavior: "smooth" });
    };
    on(sec.querySelector("[data-tr-prev]"), "click", () => scrollByCard(-1));
    on(sec.querySelector("[data-tr-next]"), "click", () => scrollByCard(1));
    _traderMotion = { stop: () => ctl.abort(), position: () => 0 };
    return;
  }

  const PX_PER_SEC = 42;
  const cards = [...rail.querySelectorAll(".tr-card")];
  let cardWidth = 0, step = 0, spacing = 0;
  let turns = startAt; // measured in cards, so it survives a resize or a repaint
  let glide = 0;       // cards still to move after an arrow press
  let frame = 0, last = 0, seen = true, hover = false, focus = false, drag = null, dragged = false;

  const place = () => {
    if (!spacing) return;
    cards.forEach((card, i) => {
      const x = traderStripX(i, turns * spacing, spacing, cards.length, cardWidth);
      card.style.translate = `${(x - i * step).toFixed(2)}px 0`;
    });
  };
  const measure = () => {
    if (!cards[0] || !cards[0].offsetWidth) return;
    const gap = parseFloat(getComputedStyle(rail).columnGap) || 0;
    cardWidth = cards[0].offsetWidth;
    step = cardWidth + gap;
    spacing = traderStripSpacing(track.clientWidth, cardWidth, gap, cards.length);
    place();
  };
  const tick = (now) => {
    frame = requestAnimationFrame(tick);
    const dt = Math.min(64, now - (last || now)) / 1000;
    last = now;
    if (!spacing || drag) return;
    if (glide) {
      const move = Math.abs(glide) < 0.004 ? glide : glide * Math.min(1, dt * 7);
      turns += move;
      glide -= move;
    } else if (!hover && !focus) {
      turns += (PX_PER_SEC * dt) / spacing;
    } else return;
    place();
  };
  const run = () => {
    const go = seen && !document.hidden;
    if (go && !frame) { last = 0; frame = requestAnimationFrame(tick); }
    if (!go && frame) { cancelAnimationFrame(frame); frame = 0; }
  };

  track.classList.add("is-moving");
  track.scrollLeft = 0;
  // Cards wait outside the strip, so their photos must be there before they come in.
  cards.forEach((card) => {
    card.draggable = false;
    const img = card.querySelector("img");
    if (img) { img.loading = "eager"; img.draggable = false; }
  });

  on(sec.querySelector("[data-tr-prev]"), "click", () => { glide = Math.round(glide) - 1; });
  on(sec.querySelector("[data-tr-next]"), "click", () => { glide = Math.round(glide) + 1; });
  on(track, "pointerenter", (e) => { if (e.pointerType === "mouse") hover = true; });
  on(track, "pointerleave", () => { hover = false; });
  on(track, "focusin", (e) => {
    const card = e.target.closest(".tr-card");
    if (!card || !card.matches(":focus-visible")) return;
    focus = true;
    glide = 0;
    turns = cards.indexOf(card);
    track.scrollLeft = 0;
    place();
  });
  on(track, "focusout", () => { focus = false; });
  on(track, "scroll", () => { if (track.scrollLeft) track.scrollLeft = 0; });

  // Swipe or drag by hand; up and down still scrolls the page.
  on(track, "pointerdown", (e) => {
    if (e.button) return;
    dragged = false;
    drag = { id: e.pointerId, x: e.clientX, from: turns };
    glide = 0;
  });
  on(window, "pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x;
    if (Math.abs(dx) > 6) dragged = true;
    if (!dragged || !spacing) return;
    turns = drag.from - dx / spacing;
    place();
  });
  const drop = (e) => { if (drag && e.pointerId === drag.id) drag = null; };
  on(window, "pointerup", drop);
  on(window, "pointercancel", drop);
  on(track, "click", (e) => {
    if (!dragged) return;
    dragged = false;
    e.preventDefault();
    e.stopPropagation();
  }, { capture: true });

  on(window, "resize", measure);
  on(document, "visibilitychange", run);
  let ro = null, io = null;
  if ("ResizeObserver" in window) { ro = new ResizeObserver(measure); ro.observe(track); }
  if ("IntersectionObserver" in window) {
    io = new IntersectionObserver((entries) => {
      seen = entries[entries.length - 1].isIntersecting;
      run();
    });
    io.observe(track);
  }
  measure();
  run();
  _traderMotion = {
    position: () => turns,
    stop: () => {
      ctl.abort();
      if (frame) cancelAnimationFrame(frame);
      if (ro) ro.disconnect();
      if (io) io.disconnect();
    }
  };
}

function bindTradersReveal(sec) {
  const show = () => {
    sec.classList.add("is-in");
    setTimeout(() => sec.classList.add("is-ready"), 900);
  };
  if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) { show(); return; }
  if (!("IntersectionObserver" in window)) { show(); return; }
  const io = new IntersectionObserver((entries) => {
    if (!entries[0] || !entries[0].isIntersecting) return;
    show();
    io.disconnect();
  }, { threshold: 0.16, rootMargin: "0px 0px -6% 0px" });
  io.observe(sec);
}

function renderHomeExtras() {
  const mentorTrack = document.getElementById("mentorTrack");
  if (mentorTrack) {
    const mentors = allMentors();
    // One DOM node per unique mentor — never clone for marquee.
    const cards = mentors.map((m, i) => traderCardHTML(m, i)).join("");
    mentorTrack.dataset.bound = "";
    mentorTrack.innerHTML = `<div class="tr-rail">${cards}</div>`;
    const sec = document.getElementById("workingTraders");
    if (sec) {
      bindTraderCarousel(sec, { count: mentors.length });
      bindTradersReveal(sec);
    }
  }
  const web = document.getElementById("webinarTrack");
  if (web) {
    const upcomingWebs = (typeof listedWebinars === "function" ? listedWebinars() : allWebinars()).filter((w) => w.status !== "ended");
    web.innerHTML = upcomingWebs.length
      ? upcomingWebs.map((w, i) => webinarCardHTML(w, i)).join("")
      : `<a class="home-live-empty" href="/live"><span class="hle-pulse" aria-hidden="true"></span><span class="hle-copy"><b>New live classes coming soon</b><em>Open the live room to see the schedule</em></span><span class="hle-go" aria-hidden="true">→</span></a>`;
  }
  document.querySelectorAll("[data-cat-grid]").forEach((el) => { el.innerHTML = categoryCardsHTML(); });
  const pageWeb = document.getElementById("courseWebinars");
  if (pageWeb) {
    const pageWebs = (typeof listedWebinars === "function" ? listedWebinars() : allWebinars()).filter((w) => w.status !== "ended").slice(0, 3);
    pageWeb.innerHTML = pageWebs.length ? pageWebs.map((w, i) => webinarCardHTML(w, i)).join("") : emptyCardHTML("New live classes coming soon", "Open the live room to see the schedule", "/live", "Open the live room");
  }
}

function catLabel(cat) {
  return CATEGORIES.find((x) => x.id === cat)?.title || (cat === "trending" ? "Popular" : "Course");
}

function courseLevel(c) {
  if (c.cat === "beginners" || c.cat === "hindi") return "Beginner Level";
  if (c.cat === "options" || c.cat === "strategy" || c.cat === "ta") return "Intermediate Level";
  return "All Levels";
}

/** Normalize course language chips. First entry is marked Original in the UI. */
function courseLangs(c) {
  const seen = new Set();
  const fromField = [];
  const raw = Array.isArray(c?.languages) ? c.languages : [];
  raw.forEach((item) => {
    const label = String(item || "").trim();
    if (!label) return;
    const key = label.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    // Canonical casing for the two desk languages.
    if (key === "hindi") fromField.push("Hindi");
    else if (key === "english") fromField.push("English");
    else fromField.push(label);
  });
  if (fromField.length) return fromField;
  // Slingshot is a Hindi-original classroom (even when cat is strategy/trending).
  if (c?.id === "slingshot") return ["Hindi", "English"];
  return c?.cat === "hindi" ? ["Hindi", "English"] : ["English", "Hindi"];
}

function learnPoints(c) {
  const custom = Array.isArray(c?.learn) ? c.learn.map((s) => String(s || "").trim()).filter(Boolean) : [];
  if (custom.length) return custom;
  const pack = {
    options: ["A complete map of option buying vs selling", "How to pick strikes without guessing", "Defined invalidation before you click buy", "Risk and capital rules for weekly trading", "The psychology to skip a weak setup"],
    investing: ["How to think in years, not tips", "A simple SIP and allocation routine", "How to judge a fund or stock without noise", "Rebalancing without over-trading", "A journal for long-term decisions"],
    beginners: ["How Indian markets actually work", "What to ignore in your first 30 days", "How to read a basic chart", "Position size that will not wreck you", "A weekly review you can keep"],
    ta: ["Candlesticks in context, not isolation", "Support, resistance and market structure", "When a level is real vs wishful", "A checklist before you trade the chart", "Common indicator clutter to drop"],
    hindi: ["चार्ट पढ़ने की साफ भाषा", "सेटअप चुनने का छोटा चेकलिस्ट", "जोखिम और साइज़ की आसान रीत", "इंडिकेटर के बिना लेवल देखना", "हफ्ते का रिव्यु कैसे लिखें"],
    crypto: ["Spot vs leverage — what to skip", "Position size on a volatile book", "How to read a crypto chart without hype", "A simple invalidation rule", "Keeping a journal when feeds are loud"],
    strategy: ["A written system you can repeat", "Entry, stop and target in one page", "When the setup is absent", "How to review a week of trades", "Keeping size boring on purpose"],
    trending: ["How the setup is chosen on a live tape", "Entry, invalidation and targets", "Position sizing you can actually follow", "A simple journal template", "Common mistakes to skip this week"]
  };
  return pack[c.cat] || pack.trending;
}
function bonusResourcesOf(c) {
  if (Array.isArray(c?.bonus)) {
    return c.bonus.map((b) => {
      if (typeof b === "string") return { title: b.trim(), note: "" };
      return { title: String(b?.title || "").trim(), note: String(b?.note || "").trim() };
    }).filter((b) => b.title).slice(0, 5);
  }
  return [{ title: `Access to the Bizgarh practice desk with ${c.instructor}`, note: "FREE" }];
}

const _pdfDownloadStore = new Map();
let _pdfDownloadSeq = 0;

function sanitizePdfFilename(rawName, fallbackTitle) {
  const base = String(rawName || "").trim() || String(fallbackTitle || "").trim() || "study-material";
  let cleaned = base
    .replace(/[\r\n\t\0-\x1f\x7f]/g, " ")
    .replace(/[\\/:*?"<>|]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned) cleaned = "study-material";
  if (!/\.pdf$/i.test(cleaned)) cleaned += ".pdf";
  return cleaned;
}

function dataUrlToPdfBlob(dataUrl) {
  const raw = String(dataUrl || "").trim();
  const comma = raw.indexOf(",");
  if (!raw.startsWith("data:") || comma < 0) return null;
  const meta = raw.slice(5, comma);
  const payload = raw.slice(comma + 1);
  let bytes;
  if (/;base64/i.test(meta)) {
    const b64 = payload.replace(/\s+/g, "");
    const bin = atob(b64);
    bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  } else {
    const decoded = decodeURIComponent(payload);
    bytes = new Uint8Array(decoded.length);
    for (let i = 0; i < decoded.length; i++) bytes[i] = decoded.charCodeAt(i) & 0xff;
  }
  return new Blob([bytes], { type: "application/pdf" });
}

function buildPdfDownloadUrl(rawUrl, filename) {
  const s = String(rawUrl || "").trim();
  if (!s) return "";
  if (s.startsWith("/api/media/")) {
    const sep = s.includes("?") ? "&" : "?";
    return s + sep + "download=1&filename=" + encodeURIComponent(sanitizePdfFilename(filename));
  }
  return s;
}

function triggerAnchorDownload(href, filename, { newTab = false } = {}) {
  if (typeof document === "undefined" || !document.body) return false;
  const a = document.createElement("a");
  a.href = href;
  a.download = filename;
  if (newTab) {
    a.target = "_blank";
    a.rel = "noopener noreferrer";
  }
  a.style.display = "none";
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    try { a.remove(); } catch { /* ignore */ }
  }, 150);
  return true;
}

async function downloadStudyPdf(material) {
  const href = String(material?.pdf || material?.url || "").trim();
  const filename = sanitizePdfFilename(material?.pdfName, material?.title || "study-material");
  if (!href) {
    if (typeof toast === "function") toast("PDF file sync pending — please check back shortly");
    return { ok: false, reason: "missing_file", filename };
  }
  if (href.startsWith("data:")) {
    try {
      const blob = dataUrlToPdfBlob(href);
      if (!blob) throw new Error("Invalid PDF data");
      const blobUrl = URL.createObjectURL(blob);
      triggerAnchorDownload(blobUrl, filename, { newTab: false });
      setTimeout(() => {
        try { URL.revokeObjectURL(blobUrl); } catch { /* ignore */ }
      }, 60000);
      if (typeof toast === "function") toast(`Downloading ${filename}`);
      return { ok: true, method: "blob", filename };
    } catch {
      if (typeof toast === "function") toast("Could not prepare PDF download");
      return { ok: false, reason: "decode_failed", filename };
    }
  }
  if (href.startsWith("/api/media/")) {
    const dlUrl = buildPdfDownloadUrl(href, filename);
    triggerAnchorDownload(dlUrl, filename, { newTab: false });
    if (typeof toast === "function") toast(`Downloading ${filename}`);
    return { ok: true, method: "attachment", filename, url: dlUrl };
  }
  try {
    const res = await fetch(href, { credentials: "same-origin" });
    if (!res.ok) throw new Error("HTTP " + res.status);
    const rawBlob = await res.blob();
    const pdfBlob = rawBlob.type === "application/pdf"
      ? rawBlob
      : new Blob([rawBlob], { type: "application/pdf" });
    const blobUrl = URL.createObjectURL(pdfBlob);
    triggerAnchorDownload(blobUrl, filename, { newTab: false });
    setTimeout(() => {
      try { URL.revokeObjectURL(blobUrl); } catch { /* ignore */ }
    }, 60000);
    if (typeof toast === "function") toast(`Downloading ${filename}`);
    return { ok: true, method: "fetch_blob", filename };
  } catch {
    triggerAnchorDownload(href, filename, { newTab: true });
    if (typeof toast === "function") toast(`Opening ${filename}`);
    return { ok: true, method: "direct_fallback", filename, url: href };
  }
}

function registerPdfDownload(material) {
  const href = String(material?.pdf || material?.url || "").trim();
  if (!href) return "";
  const token = "pdf-" + (++_pdfDownloadSeq);
  _pdfDownloadStore.set(token, {
    pdf: href,
    pdfName: String(material?.pdfName || "").trim(),
    title: String(material?.title || material?.t || "").trim()
  });
  return token;
}

if (typeof window !== "undefined") {
  window.BizgarhPdf = {
    sanitizePdfFilename,
    dataUrlToPdfBlob,
    buildPdfDownloadUrl,
    downloadStudyPdf,
    registerPdfDownload
  };
}

function topicResHTML(it, playable) {
  const notes = String(it.notes || "").trim();
  const pdf = String(it.pdf || "").trim();
  const hasPdfMeta = Boolean(pdf || it.pdfInline);
  if (!notes && !hasPdfMeta) return "";
  const token = pdf && playable ? registerPdfDownload({ pdf, pdfName: it.pdfName, title: it.t }) : "";
  return `<div class="cd-topic-res">
    ${notes ? `<button type="button" class="cd-res" data-open-notes="${escapeHtml(it.t)}" data-notes="${encodeURIComponent(notes)}" ${playable ? "" : "disabled"}>Notes</button>` : ""}
    ${hasPdfMeta ? (playable && token
      ? `<button type="button" class="cd-res cd-res-pdf" data-pdf-token="${escapeHtml(token)}">${iconSvg("pdf")} <span>Download PDF</span></button>`
      : (playable
        ? `<span class="cd-res cd-res-pending" title="PDF file sync pending">PDF Study Material · Sync pending</span>`
        : `<button type="button" class="cd-res cd-res-pdf" disabled>${iconSvg("pdf")} <span>PDF Study Material</span></button>`)) : ""}
  </div>`;
}

function topicRowHTML(it, playable) {
  const mode = it.mode || "";
  const live = mode === "live" || it.kind === "live";
  const rec = mode === "recorded";
  const ended = mode === "ended" || it.status === "ended";
  if (it.kind === "pdf") {
    const href = String(it.pdf || "").trim();
    const token = href && playable ? registerPdfDownload({ pdf: href, pdfName: it.pdfName, title: it.t }) : "";
    return `<div class="cd-topic-row cd-topic-row--pdf">
      <div class="cd-topic cd-topic--pdf">
        <span class="cd-topic-ico">${iconSvg("pdf")}</span>
        <span class="cd-topic-label">${escapeHtml(it.t)} <span class="cd-pdf-badge">PDF Study Material</span></span>
        ${it.dur ? `<em>${escapeHtml(it.dur)}</em>` : `<em>PDF</em>`}
      </div>
      <div class="cd-topic-res">
        ${token
          ? `<button type="button" class="cd-res cd-res-pdf" data-pdf-token="${escapeHtml(token)}">${iconSvg("pdf")} <span>Download PDF</span></button>`
          : (playable
            ? `<span class="cd-res cd-res-pending" title="PDF file sync pending">Sync pending</span>`
            : `<button type="button" class="cd-res cd-res-pdf" disabled>${iconSvg("pdf")} <span>Download PDF</span></button>`)}
      </div>
    </div>`;
  }
  if (it.kind === "article") {
    return `<div class="cd-topic-row">
      <div class="cd-topic">
        <span class="cd-topic-ico">${iconSvg("file")}</span>
        <span>${escapeHtml(it.t)}</span>
        ${it.dur ? `<em>${escapeHtml(it.dur)}</em>` : ""}
      </div>
      ${topicResHTML(it, playable)}
    </div>`;
  }
  if (playable && it.lesson != null && !live && !rec) {
    const pdfCue = (it.hasSectionPdf || it.pdf || it.pdfInline)
      ? `<span class="cd-pdf-badge">PDF Study Material</span>`
      : "";
    return `<div class="cd-topic-row">
      <button type="button" class="cd-topic playable${it.lesson === 0 ? " active" : ""}" data-lesson="${it.lesson}">
        <span class="cd-topic-ico">${iconSvg("video")}</span>
        <span class="cd-topic-label">${escapeHtml(it.t)} ${pdfCue}</span>
        ${it.dur ? `<em>${escapeHtml(it.dur)}</em>` : ""}
      </button>
      ${topicResHTML(it, true)}
    </div>`;
  }
  if (playable && (live || rec || ended)) {
    return `<div class="cd-topic-row">
      <button type="button" class="cd-topic playable" data-mp-lesson="${escapeHtml(String(it.i ?? ""))}" data-mp-mode="${escapeHtml(ended ? "ended" : mode)}">
        <span class="cd-topic-ico">${iconSvg(rec ? "play" : "wifi")}</span>
        <span>${escapeHtml(it.t)}</span>
        <em>${ended ? "Ended" : live ? "Live" : "Recorded"}${it.dur ? " · " + escapeHtml(it.dur) : ""}</em>
      </button>
      ${topicResHTML(it, true)}
    </div>`;
  }
  const lockedPdfCue = (it.hasSectionPdf || it.pdf || it.pdfInline)
    ? `<span class="cd-pdf-badge">PDF Study Material</span>`
    : "";
  return `<div class="cd-topic-row">
    <div class="cd-topic">
      <span class="cd-topic-ico">${iconSvg(mode ? (rec ? "video" : "wifi") : (live ? "wifi" : "video"))}</span>
      <span class="cd-topic-label">${escapeHtml(it.t)} ${lockedPdfCue}</span>
      ${mode ? `<em>${ended ? "Ended" : live ? "Live" : rec ? "Recorded" : ""}</em>` : ""}
    </div>
    ${topicResHTML(it, false)}
  </div>`;
}

function mentorLessonsFor(programId) {
  const map = mentorLessonsMap();
  if (Object.prototype.hasOwnProperty.call(map, programId)) return map[programId] || [];
  const p = (typeof mentorProgramById === "function" ? mentorProgramById(programId) : null)
    || allMentorPrograms().find((x) => x.id === programId);
  const pack = p && typeof mentorPack === "function" ? mentorPack(p) : { curriculum: [] };
  return (pack.curriculum || ["Live desk session"]).map((t, i) => ({
    id: programId + "-l" + i,
    t,
    dur: "60 min",
    mode: "live",
    notes: "",
    pdf: "",
    src: "",
    vdoId: "",
    at: p?.at || ""
  }));
}

function mentorOverviewCardHTML(p, playable) {
  const lessons = mentorLessonsFor(p.id);
  const liveN = lessons.filter((l) => (l.mode || "live") === "live").length;
  const recN = lessons.length - liveN;
  const sections = [];
  for (let i = 0; i < lessons.length; i += 3) {
    const slice = lessons.slice(i, i + 3);
    sections.push({
      t: i === 0 ? "Desk sessions" : `Section ${String(Math.floor(i / 3) + 1).padStart(2, "0")}`,
      m: `${slice.length} session${slice.length === 1 ? "" : "s"}`,
      items: slice.map((l, j) => ({ ...l, i: i + j, lesson: null, mode: l.mode || "live" }))
    });
  }
  return `
        <section class="cd-card cd-overview-card" id="mentorOverview">
          <div class="cd-ov-head">
            <h2>Your Course Overview</h2>
            <p class="cd-ov-meta">
              <span>${sections.length} sections</span>
              <span>${lessons.length} sessions</span>
              <span>${liveN} live · ${recN} recorded</span>
            </p>
          </div>
          <div class="cd-overview">
            ${sections.map((s, i) => `
              <div class="cd-sec ${playable || i === 0 ? "open" : ""}" style="--i:${i}">
                <button type="button" class="cd-sec-h" aria-expanded="${playable || i === 0 ? "true" : "false"}">
                  <span class="cd-sec-num">${String(i + 1).padStart(2, "0")}</span>
                  <span class="cd-sec-title">${escapeHtml(s.t)}</span>
                  <em class="cd-sec-dur">${iconSvg("clock")} ${escapeHtml(s.m)}</em>
                  <i class="cd-sec-arrow" aria-hidden="true"></i>
                </button>
                <div class="cd-topics">
                  <div class="cd-topics-inner">
                    ${s.items.map((it) => topicRowHTML(it, playable)).join("")}
                  </div>
                </div>
              </div>`).join("")}
          </div>
        </section>`;
}

function webinarOverviewCardHTML(w) {
  const playable = (typeof webinarOwnedForPage === "function" ? webinarOwnedForPage(w) : isWebinarRegistered(w.id)) || w.status === "ended";
  const item = { t: w.title, dur: w.duration || "60 min", notes: w.notes || "", pdf: w.pdf || "", mode: w.status === "ended" ? (w.recordUrl ? "recorded" : "ended") : "live" };
  return `
        <section class="cd-card cd-overview-card" id="webinarOverview">
          <div class="cd-ov-head">
            <h2>Your Course Overview</h2>
            <p class="cd-ov-meta"><span>1 session</span><span>${w.status === "ended" ? "Ended" : "Live webinar"}</span></p>
          </div>
          <div class="cd-overview">
            <div class="cd-sec open">
              <button type="button" class="cd-sec-h" aria-expanded="true">
                <span class="cd-sec-num">01</span>
                <span class="cd-sec-title">${w.status === "ended" ? "Session" : "Live session"}</span>
                <em class="cd-sec-dur">${iconSvg("clock")} ${escapeHtml(w.duration || "60 min")}</em>
                <i class="cd-sec-arrow" aria-hidden="true"></i>
              </button>
              <div class="cd-topics"><div class="cd-topics-inner">${topicRowHTML({ ...item, i: 0 }, playable)}</div></div>
            </div>
          </div>
        </section>`;
}

function openDeskNotes(title, body) {
  let pop = document.getElementById("deskNotePop");
  if (!pop) {
    pop = document.createElement("div");
    pop.id = "deskNotePop";
    pop.className = "desk-note-pop";
    document.body.appendChild(pop);
  }
  pop.innerHTML = `<div class="desk-note-card">
    <button type="button" class="desk-note-x" aria-label="Close">Close</button>
    <h3>${escapeHtml(title || "Lesson notes")}</h3>
    <div class="desk-note-body">${escapeHtml(body || "").replace(/\n/g, "<br>")}</div>
  </div>`;
  pop.hidden = false;
  pop.querySelector(".desk-note-x").addEventListener("click", () => { pop.hidden = true; });
  pop.addEventListener("click", (e) => { if (e.target === pop) pop.hidden = true; });
}

async function playMentorRecording(lesson) {
  const host = document.getElementById("mpPlayer");
  if (!host) { toast("Open the program page to watch the recording"); return; }
  host.hidden = false;
  host.innerHTML = `<p class="muted">Loading recording…</p>`;
  host.scrollIntoView({ behavior: "smooth", block: "start" });
  if (lesson.vdoId && typeof fetchVdoOtp === "function") {
    try {
      const data = await fetchVdoOtp(lesson.vdoId);
      host.innerHTML = `<iframe class="mp-frame" title="Recorded session" src="https://player.vdocipher.com/v2/?otp=${encodeURIComponent(data.otp)}&playbackInfo=${encodeURIComponent(data.playbackInfo)}" allow="encrypted-media; autoplay; fullscreen" allowfullscreen></iframe>`;
      return;
    } catch {
      host.innerHTML = `<p class="muted">Could not start the DRM recording. Try the MP4 link or join the live desk.</p>`;
      return;
    }
  }
  if (typeof resolveLessonPlayUrl === "function") {
    try {
      const resolved = await resolveLessonPlayUrl(lesson);
      if (resolved.url) {
        host.innerHTML = `<video class="mp-frame" src="${escapeHtml(resolved.url)}" controls playsinline></video>`;
        return;
      }
    } catch { /* fall through */ }
  } else {
    if (lesson.fileKey && typeof getVideoBlob === "function") {
      try {
        const blob = await getVideoBlob(lesson.fileKey);
        if (blob) {
          host.innerHTML = `<video class="mp-frame" src="${URL.createObjectURL(blob)}" controls playsinline></video>`;
          return;
        }
      } catch {}
    }
    if (lesson.src) {
      host.innerHTML = `<video class="mp-frame" src="${escapeHtml(lesson.src)}" controls playsinline></video>`;
      return;
    }
  }
  host.innerHTML = `<p class="muted">No recording uploaded yet. Join the live desk, or wait for the mentor to add the file in admin.</p>`;
}

function bindOverviewExtras(root = document) {
  bindCourseNudge(root);
  bindReviewForm(root);
  root.querySelectorAll("[data-open-notes]").forEach((btn) => {
    if (btn.dataset.boundNotes) return;
    btn.dataset.boundNotes = "1";
    btn.addEventListener("click", () => {
      let body = btn.dataset.notes || "";
      try { body = decodeURIComponent(body); } catch {}
      openDeskNotes(btn.dataset.openNotes, body);
    });
  });
  root.querySelectorAll("[data-pdf-token]").forEach((btn) => {
    if (btn.dataset.boundPdf) return;
    btn.dataset.boundPdf = "1";
    btn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      const entry = _pdfDownloadStore.get(btn.dataset.pdfToken);
      if (entry) downloadStudyPdf(entry);
    });
  });
}

function courseOverview(c) {
  return [
    { t: "Introduction", m: "4 min", items: [`Meet ${c.instructor}`, "How this classroom is structured"] },
    { t: "Core ideas", m: "12 min", items: ["What we will practise this week", "What we will not do"] },
    { t: "The setup", m: "18 min", items: ["Selection checklist on a chart", "Entry, invalidation, targets"] },
    { t: "Risk & journal", m: "10 min", items: ["Position sizing you can follow", "A journal template walkthrough"] },
    { t: "Managing trades", m: "8 min", items: ["When to hold, cut, or skip", "A weekly review"] }
  ];
}

function curriculumFromLessons(c) {
  const sy = typeof syllabusFor === "function" ? syllabusFor(c.id) : null;
  const publicLessons = lessonsFor(c.id);
  const localRaw = courseVideosMap()[c.id];
  const localById = Array.isArray(localRaw)
    ? Object.fromEntries(localRaw.filter((x) => x && x.id).map((x) => [x.id, x]))
    : {};
  const resolvePdf = (l) => String(l?.pdf || localById[l?.id]?.pdf || "").trim();
  if (!sy || !sy.sections) {
    const titles = ["Introduction", "Core ideas", "The setup", "Risk & journal", "Managing trades"];
    const sections = [];
    for (let i = 0; i < publicLessons.length; i += 3) {
      const slice = publicLessons.slice(i, i + 3);
      const gi = Math.floor(i / 3);
      const items = slice.map((l, j) => ({
        id: l.id || "",
        sectionId: l.sectionId || "",
        t: l.t,
        dur: l.dur,
        lesson: i + j,
        notes: l.notes || "",
        pdf: resolvePdf(l),
        pdfName: l.pdfName || "",
        pdfInline: Boolean(l.pdfInline),
        kind: l.kind || "video"
      }));
      const secHasPdf = items.some((it) => it.kind === "pdf" || Boolean(it.pdf || it.pdfInline));
      items.forEach((it) => { if (it.kind !== "pdf") it.hasSectionPdf = secHasPdf; });
      sections.push({
        id: `sec-${c.id}-${gi}`,
        t: titles[gi] || `Section ${String(gi + 1).padStart(2, "0")}`,
        m: `${slice.length} lesson${slice.length === 1 ? "" : "s"}`,
        items
      });
    }
    return sections;
  }
  const all = lessonsAll(c.id);
  const byId = Object.fromEntries(all.map((l) => [l.id, l]));
  return sy.sections.map((sec) => {
    const items = (sec.items || []).map((it) => {
      const l = byId[it.lessonId];
      if (!l || l.published === false || it.published === false) return null;
      const lesson = publicLessons.findIndex((x) => x.id === l.id);
      return {
        id: l.id || "",
        sectionId: sec.id || l.sectionId || "",
        t: l.t,
        dur: l.dur || "",
        lesson: lesson >= 0 ? lesson : null,
        notes: l.notes || "",
        pdf: resolvePdf(l),
        pdfName: l.pdfName || "",
        pdfInline: Boolean(l.pdfInline),
        kind: it.kind || l.kind || "video"
      };
    }).filter(Boolean);
    const secHasPdf = items.some((it) => it.kind === "pdf" || Boolean(it.pdf || it.pdfInline));
    items.forEach((it) => { if (it.kind !== "pdf") it.hasSectionPdf = secHasPdf; });
    return {
      id: sec.id || "",
      t: sec.title,
      m: `${items.length} lesson${items.length === 1 ? "" : "s"}`,
      items
    };
  }).filter((s) => s.items.length);
}

function courseOverviewCardHTML(c, playable) {
  const sections = curriculumFromLessons(c).map((s) => ({
    ...s,
    items: playable ? s.items : s.items.map((it) => ({ ...it, lesson: null }))
  }));
  const topicCount = playable ? lessonsFor(c.id).length : c.lessons;
  return `
        <section class="cd-card cd-overview-card" id="courseOverview">
          <div class="cd-ov-head">
            <h2>Your Course Overview</h2>
            <p class="cd-ov-meta">
              <span>${sections.length} sections</span>
              <span>${topicCount} topics</span>
              <span>${c.hours} hrs content</span>
            </p>
          </div>
          <div class="cd-overview">
            ${sections.map((s, i) => `
              <div class="cd-sec ${playable || i === 0 ? "open" : ""}" style="--i:${i}">
                <button type="button" class="cd-sec-h" aria-expanded="${playable || i === 0 ? "true" : "false"}">
                  <span class="cd-sec-num">${String(i + 1).padStart(2, "0")}</span>
                  <span class="cd-sec-title">${escapeHtml(s.t)}</span>
                  <em class="cd-sec-dur">${iconSvg("clock")} ${escapeHtml(s.m)}</em>
                  <i class="cd-sec-arrow" aria-hidden="true"></i>
                </button>
                <div class="cd-topics">
                  <div class="cd-topics-inner">
                    ${s.items.map((it) => topicRowHTML(it, playable)).join("")}
                  </div>
                </div>
              </div>`).join("")}
            ${awardedCertFooterHTML(c, playable)}
          </div>
        </section>
        ${playable ? courseNudgeHTML(c, (typeof certFor === "function" && getUser() && certFor(getUser().email, c.id)) ? "done" : "buy") : ""}`;
}

function courseAbout(c) {
  if (c.description) return escapeHtml(String(c.description));
  return escapeHtml(`${c.title} is taught by ${c.instructor}. The classroom is built around a written setup, a clear invalidation, and a journal you can keep after the video ends. You will learn how to choose the trade, size it, and review the week — not a list of tips. The lessons are short, practical, and meant to be replayed before the next session.`);
}

function courseLiveRooms(c) {
  return visibleDeskRooms(typeof courseRoomsOf === "function" ? courseRoomsOf(c.id) : deskRoomsMap());
}
function courseCommunityBodyHTML(c, unlocked) {
  const rooms = typeof courseRoomsOf === "function" ? courseRoomsOf(c.id) : null;
  const live = visibleDeskRooms(rooms);
  if (!live.length) return "";
  const names = live.map((r) => r.label).join(", ");
  return `<div class="course-comm-body">${deskRoomsGridHTML(unlocked, "Buy this classroom to open " + names + ".", rooms)}</div>`;
}

function courseBuyBoxHTML(c, langs, watchers, extraClass) {
  const hasComm = courseLiveRooms(c).length > 0;
  const commOpen = typeof courseCommunityUnlocked === "function" ? courseCommunityUnlocked(c, false) : false;
  return `<aside class="cd-buy${extraClass ? ` ${extraClass}` : ""}">
        <ul class="cd-facts">
          <li>${iconSvg("badge")} <span><span data-count-up="${courseLearnerCount(c)}" data-count-key="${escapeHtml(String(c.id || ""))}">${courseLearnersDisplay(c)}</span> Learners Enrolled</span></li>
          <li>${iconSvg("bars")} <span>${courseLevel(c)}</span></li>
          <li>${iconSvg("wifi")} <span>${c.hours} hrs of Content</span></li>
          <li>${iconSvg("chat")} <span>${langs.join(", ")}</span></li>
          <li>${iconSvg("target")} <span>1 Year Access</span></li>
          <li>${iconSvg("badge")} <span>Earn a Certificate</span></li>
        </ul>
        <div class="cd-price">${rupeeAmount(courseFinalPrice(c.price))}</div>
        <button class="btn btn-primary btn-block cd-cta js-enroll">Buy Now →</button>
        ${hasComm ? (commOpen
          ? `<a class="btn btn-ghost btn-block cd-comm-cta" href="#courseCommunity">Community</a>`
          : `<button type="button" class="btn btn-ghost btn-block cd-comm-cta locked js-comm-lock">
          <span class="cd-lock-on" aria-hidden="true">${iconSvg("lock")}</span>
          Community
        </button>`) : ""}
        <p class="cd-watch"><i></i> ${watchers} learners watching right now</p>
      </aside>`;
}

/** Phones: once the Buy button scrolls away, a slim bar keeps price + Buy one tap away. Same button underneath. */
function mountCourseBuyBar(box, c) {
  document.querySelectorAll(".cd-mbar").forEach((el) => el.remove());
  const buy = box.querySelector(".cd-buy");
  const cta = buy && buy.querySelector(".cd-cta.js-enroll");
  if (!cta || !("IntersectionObserver" in window)) return;
  const price = (buy.querySelector(".cd-price")?.textContent || "").trim();
  const oldN = Number(c.old) || 0;
  const old = oldN > courseFinalPrice(c.price) ? `<s>₹${oldN.toLocaleString("en-IN")}</s>` : "";
  const bar = document.createElement("div");
  bar.className = "cd-mbar";
  bar.innerHTML = `<div class="cd-mbar-price"><b>${escapeHtml(price)}</b>${old}</div><button class="btn btn-primary cd-mbar-cta" type="button">${escapeHtml(cta.textContent.trim())}</button>`;
  bar.querySelector("button").addEventListener("click", () => cta.click());
  document.body.appendChild(bar);
  new IntersectionObserver(([e]) => {
    bar.classList.toggle("show", !e.isIntersecting && e.boundingClientRect.top < 0);
  }).observe(cta);
}

function renderCoursePage() {
  const box = document.getElementById("courseDetail");
  if (!box) return;
  const id = new URLSearchParams(location.search).get("id");
  if (!id) { location.replace("/courses"); return; }
  const c = allCourses().find((x) => x.id === id);
  if (!c) {
    box.innerHTML = `<div class="empty"><h3>Classroom not found</h3><a class="btn btn-primary" href="/courses" style="margin-top:12px">All courses</a></div>`;
    return;
  }
  const art = COVERS[c.cover] || { bg: "linear-gradient(135deg,#4f46e5,#1e1b4b)", title: c.title, sub: c.instructor };
  const logged = Boolean(getUser());
  const previewMode = typeof staffCoursePreview === "function" ? staffCoursePreview() : "";
  const owned = typeof courseOwnedForPage === "function" ? courseOwnedForPage(c) : (logged && isEnrolled(c.id));
  const langs = courseLangs(c);
  const points = learnPoints(c);
  const bonuses = bonusResourcesOf(c);
  const liveRooms = courseLiveRooms(c);
  const commOpen = typeof courseCommunityUnlocked === "function" ? courseCommunityUnlocked(c, owned) : owned;
  const watchers = 11 + (c.title.length * 3) % 37;
  const photo = photoFor(c.instructor);
  if (window.BizgarhSeo) window.BizgarhSeo.apply();
  else document.title = `${c.title} | ${BRAND}`;

  box.innerHTML = `
    <div class="cd-layout${owned ? " is-owned" : ""}">
      <div class="cd-head">
        <nav class="cd-crumb">
          <a href="${homeHref()}">Home</a><span>/</span>
          <a href="/courses">All Courses</a><span>/</span>
          <b>${escapeHtml(c.title)}</b>
        </nav>
        <span class="cd-pill">${escapeHtml(catLabel(c.cat).toUpperCase())}</span>
        <h1 class="cd-title">${escapeHtml(c.title)}</h1>
      </div>

      ${owned
        ? `<div id="learnRoot" class="cd-classroom"></div>`
        : `<div class="cd-preview${courseBannerOf(c) ? " has-banner" : ""}" style="${courseBannerOf(c) ? `background-image:url('${String(courseBannerOf(c)).replace(/'/g, "%27")}')` : `--cover:${art.bg}`}">
          <div class="cd-preview-art">
            <img class="cd-preview-person" src="${escapeHtml(photo)}" alt="${escapeHtml(c.instructor)}">
            <div class="cd-preview-copy"><small>${BRAND}</small><b>${escapeHtml(art.title)}</b></div>
          </div>
          <div class="cd-preview-top">
            <button type="button" class="cd-icon-btn" id="cdShare" title="Share" aria-label="Share">${iconSvg("share")}</button>
          </div>
          <div class="cd-langs">${langs.map((l, i) => `<button type="button" class="cd-lang ${i === 0 ? "on" : ""}">${escapeHtml(l)}${i === 0 ? " <em>Original</em>" : ""}</button>`).join("")}</div>
          <div class="cd-stars">★ ${c.rating} <span>★★★★★</span></div>
        </div>
        ${courseBuyBoxHTML(c, langs, watchers)}`}

      <div class="cd-body">
        ${owned ? `<div id="certAward"></div>${courseOverviewCardHTML(c, true)}` : ""}
        ${previewMode ? `<p class="cd-admin-preview">${previewMode === "owned" ? "Admin view · after the student buys" : "Admin view · before the student buys"}</p>` : ""}
        ${bonuses.length ? `<div class="cd-bonus cd-bonus-card">
          <div class="cd-ov-head">
            <h2>Bonus resources included</h2>
            <p class="cd-ov-meta"><span class="cd-free">FREE</span></p>
          </div>
          ${bonuses.map((b) => `<div class="cd-bonus-row">
            <span class="cd-learn-ico">${iconSvg("gift")}</span>
            <span>${escapeHtml(b.title)}</span>
            ${b.note ? `<em>${escapeHtml(b.note)}</em>` : ""}
          </div>`).join("")}
        </div>` : ""}

        <section class="cd-card cd-learn-card">
          <div class="cd-ov-head">
            <h2>What You Will Learn</h2>
            <p class="cd-ov-meta">
              <span>${points.length} outcomes</span>
              <span>Practical skills</span>
            </p>
          </div>
          <ul class="cd-learn">
            ${points.map((p, i) => `<li style="--i:${i}"><span class="cd-learn-ico">${iconSvg("check")}</span><span>${escapeHtml(p)}</span></li>`).join("")}
          </ul>
        </section>

        ${owned ? "" : courseOverviewCardHTML(c, false)}

        <section class="cd-card cd-about-card" id="cdAbout">
          <div class="cd-ov-head">
            <h2>About The Course</h2>
            <p class="cd-ov-meta">
              <span>By <a href="${instructorHref(c.instructor)}">${escapeHtml(c.instructor)}</a></span>
              <span>${c.hours} hrs</span>
            </p>
          </div>
          <div class="cd-about-body">
            <p class="cd-about-text">${courseAbout(c)}</p>
          </div>
          <button type="button" class="cd-more" id="cdMore">See more</button>
        </section>

        ${liveRooms.length ? `<section class="cd-card cd-community-card cd-community ${commOpen ? "is-open" : "is-locked"}" id="courseCommunity">
          <div class="cd-ov-head">
            <h2>Community</h2>
            <p class="cd-ov-meta">
              ${commOpen
                ? `<span class="cd-comm-open">${owned ? "Members only" : "Open"}</span>`
                : `<span class="cd-lock-badge">${iconSvg("lock")} Locked</span>`}
            </p>
          </div>
          <div id="courseCommInner">${courseCommunityBodyHTML(c, commOpen)}</div>
          ${commOpen ? "" : `<button type="button" class="cd-comm-cta locked" id="commLockedBtn">
            <span class="cd-lock-on" aria-hidden="true">${iconSvg("lock")}</span>
            Community
          </button>`}
        </section>` : ""}
        ${itemReviewsBlockHTML("course", c.id)}
        ${faqSectionHTML(FAQ_SETS.course)}
      </div>
    </div>`;

  document.querySelectorAll(".js-enroll").forEach((btn) => {
    btn.addEventListener("click", () => enroll(c.id));
  });
  const lockCommunity = () => {
    toast("Buy this course to unlock the community");
    document.querySelector(".js-enroll")?.focus();
  };
  document.querySelectorAll(".js-comm-lock").forEach((btn) => {
    btn.addEventListener("click", lockCommunity);
  });
  document.getElementById("commLockedBtn")?.addEventListener("click", lockCommunity);
  document.querySelectorAll(".cd-sec-h").forEach((btn) => {
    btn.addEventListener("click", () => {
      const sec = btn.parentElement;
      const playable = Boolean(document.querySelector("#courseOverview .cd-topic.playable"));
      if (playable) {
        const open = !sec.classList.contains("open");
        sec.classList.toggle("open", open);
        btn.setAttribute("aria-expanded", open ? "true" : "false");
        return;
      }
      const open = sec.classList.contains("open");
      document.querySelectorAll(".cd-sec").forEach((s) => {
        s.classList.remove("open");
        s.querySelector(".cd-sec-h")?.setAttribute("aria-expanded", "false");
      });
      if (!open) {
        sec.classList.add("open");
        btn.setAttribute("aria-expanded", "true");
      }
    });
  });
  document.getElementById("cdMore")?.addEventListener("click", (e) => {
    const wrap = document.getElementById("cdAbout");
    wrap.classList.toggle("open");
    e.target.textContent = wrap.classList.contains("open") ? "See less" : "See more";
  });
  document.querySelectorAll(".cd-lang").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".cd-lang").forEach((x) => x.classList.remove("on"));
      btn.classList.add("on");
    });
  });
  document.getElementById("cdShare")?.addEventListener("click", () => {
    navigator.clipboard?.writeText(location.href);
    toast("Course link copied");
  });
  const vid = document.getElementById("cdPreview");
  if (vid) {
    const preview = document.querySelector(".cd-preview");
    vid.muted = true;
    vid.addEventListener("playing", () => preview?.classList.add("playing"));
    const start = () => vid.play().catch(() => {});
    if (vid.readyState >= 2) start();
    else vid.addEventListener("canplay", start, { once: true });
  }
  if (owned && typeof renderLearnPage === "function") renderLearnPage();
  if (owned && typeof maybeIssueCert === "function") {
    const cert = maybeIssueCert(getUser().email, c.id);
    if (cert) renderCertAward(document.getElementById("certAward"), c, cert);
  }
  bindFaqs(box);
  bindOverviewExtras(box);
  if (typeof bindWbMotion === "function") bindWbMotion(box);
  animateLearnerCounts(box);
  mountCourseBuyBar(box, c);
}

function courseThumbHTML(c) {
  const banner = courseBannerOf(c);
  if (banner) {
    return `<div class="thumb has-banner">
      <img class="thumb-banner" src="${escapeHtml(banner)}" alt="">
      <span class="brand-badge" aria-hidden="true">${brandMarkSVG()}</span>
    </div>`;
  }
  const art = COVERS[c.cover] || { bg: "linear-gradient(135deg,#4f46e5,#1e1b4b)", title: c.title };
  const photo = photoFor(c.instructor);
  return `<div class="thumb" style="background:${art.bg}">
    <img class="person" src="${photo}" alt="">
    <div class="cover-copy"><h3>${art.title}</h3></div>
    <span class="brand-badge" aria-hidden="true">${brandMarkSVG()}</span>
  </div>`;
}

function resumeFor(email, courseId) {
  const lessons = lessonsFor(courseId);
  const p = typeof learnerProgress === "function" ? learnerProgress(email, courseId) : { lessons: {} };
  const last = Number(p.lastIdx);
  let i = Number.isInteger(last) && last >= 0 && last < lessons.length ? last : lessons.findIndex((_, n) => !p.lessons?.[n]);
  if (i < 0) i = 0;
  return { i, lesson: lessons[i] || lessons[0], done: Object.keys(p.lessons || {}).filter((k) => p.lessons[k]).length };
}

function timeLeftLabel(c, pct) {
  const hours = Number(c.hours) || 0;
  const left = Math.max(0, hours * (1 - (Number(pct) || 0) / 100));
  if (left >= 1) return Math.round(left) + "h 00m left";
  const mins = Math.max(1, Math.round(left * 60));
  return mins + "m left";
}

function ownedCourses(email) {
  const mail = normEmail(email);
  let ids = enrolled().map(String);
  if (mail) {
    const fromLedger = readList(typeof ALL_ENROLL_KEY !== "undefined" ? ALL_ENROLL_KEY : "tradeshalaAllEnrolls")
      .filter((e) => normEmail(e.email) === mail && e.courseId)
      .map((e) => String(e.courseId));
    ids = Array.from(new Set(ids.concat(fromLedger)));
    // PAID orders (local mirror after Control / sale beacon) also count as owned.
    try {
      readList("tradeshalaOrders")
        .filter((o) => normEmail(o.email) === mail && o.courseId
          && String(o.status || "").toUpperCase() !== "REFUNDED")
        .forEach((o) => ids.push(String(o.courseId)));
      ids = Array.from(new Set(ids));
    } catch { /* ignore */ }
    if (typeof isCourseAccessGrantAllEmail === "function" && isCourseAccessGrantAllEmail(mail)) {
      ids = Array.from(new Set(ids.concat(allCatalogCourseIdsForGrant())));
    }
  }
  const idSet = new Set(ids);
  return allCourses().filter((c) => idSet.has(String(c.id))).map((c) => {
    const stats = typeof courseCompletion === "function" ? courseCompletion(email, c.id) : { pct: 0, cert: false };
    return { c, stats, resume: resumeFor(email, c.id) };
  });
}

function learnerGateHTML() {
  return `<div class="ld"><div class="empty"><h3>Login to see your classroom</h3><p class="muted">Purchased courses appear here after login.</p><button class="btn btn-primary" data-open="loginModal" style="margin-top:12px">Login</button></div></div>`;
}

function bindSlideFades(root = document) {
  root.querySelectorAll(".carousel, .slide-fade").forEach((el) => {
    if (el.querySelector(".review-marquee") || el.classList.contains("slide-fade-always")) return;
    const track = el.querySelector(".track, .ld-rec") || el;
    const sync = () => {
      const max = track.scrollWidth - track.clientWidth - 4;
      el.classList.toggle("is-start", track.scrollLeft <= 4);
      el.classList.toggle("is-end", max <= 0 || track.scrollLeft >= max);
    };
    if (el.dataset.fadeBound) {
      sync();
      return;
    }
    el.dataset.fadeBound = "1";
    track.addEventListener("scroll", sync, { passive: true });
    window.addEventListener("resize", sync);
    requestAnimationFrame(sync);
  });
}

function renderDashboard() {
  const root = document.getElementById("learnerHome") || document.getElementById("myCourses");
  if (!root) return;
  const user = getUser();
  if (!user) {
    root.innerHTML = learnerGateHTML();
    return;
  }
  const mine = ownedCourses(user.email);
  const cont = mine.find((x) => x.stats.pct < 100) || mine[0];
  const rec = allCourses().filter((c) => !isEnrolled(c.id)).slice(0, 8);
  const nextLive = myWebinars(user.email)
    .map((x) => x.w)
    .filter((w) => w.status !== "ended")
    .sort((a, b) => (webinarStart(a)?.getTime() || 0) - (webinarStart(b)?.getTime() || 0))[0];
  const mineMentors = myMentorships(user.email);
  const nextMentor = mineMentors.filter((p) => mentorPhase(p) !== "ended")[0] || null;
  const sessionCards = [];
  if (nextLive) {
    sessionCards.push(`<article class="ld-sess ld-sess-web">
        <i class="ld-sess-sheen" aria-hidden="true"></i>
        <div class="ld-sess-copy">
          <div class="ld-sess-meta"><span class="ld-live-pill"><b></b> Live webinar</span></div>
          <h3>${escapeHtml(nextLive.title)}</h3>
          <p>by ${escapeHtml(nextLive.by)}</p>
          <small>${iconSvg("cal")} ${escapeHtml(webinarDateLabel(nextLive))} · ${escapeHtml(webinarTimeLabel(nextLive))}</small>
          ${countdownHTML(webinarStart(nextLive), "Starts in")}
          <a class="ld-sess-cta" href="${webinarHref(nextLive.id)}">View details ›</a>
        </div>
        <div class="ld-sess-photo"><img src="${photoFor(nextLive.by)}" alt=""></div>
      </article>`);
  }
  if (nextMentor) {
    sessionCards.push(`<article class="ld-sess ld-sess-ment">
        <div class="ld-sess-copy">
          <div class="ld-sess-meta">
            <span class="ld-desk-pill">1:1 Mentorship</span>
            <em class="ld-uplive-cd">${mentorPhase(nextMentor) === "upcoming" ? "Upcoming desk" : "Ongoing desk"}</em>
          </div>
          <h3>${escapeHtml(nextMentor.title)}</h3>
          <p>by ${escapeHtml(nextMentor.by)}</p>
          <small>${iconSvg("cal")} ${escapeHtml(webinarDateLabel(nextMentor))} · ${escapeHtml(String(nextMentor.weeks || ""))} weeks</small>
          <a class="ld-sess-cta" href="${mentorHref(nextMentor.id)}">Open program ›</a>
        </div>
        <div class="ld-sess-photo"><img src="${photoFor(nextMentor.by)}" alt=""></div>
      </article>`);
  }
  const sessionsHTML = sessionCards.join("") || `<article class="ld-sess ld-sess-empty">
        <div class="ld-sess-copy">
          <div class="ld-sess-meta"><span class="ld-desk-pill">Live desk</span></div>
          <h3>No live session on your book</h3>
          <p>Register for a webinar or join a mentorship desk.</p>
          <a class="ld-sess-cta" href="/live">Browse live ›</a>
        </div>
      </article>`;
  const promoHTML = `<div class="ld-promo">
          <div class="ld-promo-top">
            <span class="ld-promo-kicker">This week</span>
            <h3>Live rooms and 1:1 desks</h3>
            <p>Sit with a working trader. Process and risk — not a tip feed.</p>
          </div>
          <div class="ld-promo-pills" aria-hidden="true"><em>Webinar</em><em>1:1 desk</em><em>Live room</em></div>
          <a class="btn btn-primary" href="/live">Join live</a>
        </div>`;
  const upLiveHTML = `<div class="ld-uplive">
      <h2>Your upcoming live sessions</h2>
      ${sessionsHTML}
    </div>`;
  const continueHTML = cont
    ? `<a class="ld-resume" href="/course?id=${encodeURIComponent(cont.c.id)}&lesson=${cont.resume.i}">
        <div class="ld-shot">${courseThumbHTML(cont.c)}<span class="ld-mark" aria-hidden="true">${brandMarkSVG()}</span><span class="ld-play"><i><svg viewBox="0 0 10 10"><path d="M2 1.2v7.6L8.5 5Z"/></svg></i> Continue learning</span></div>
        <h3>${escapeHtml(cont.c.title)}</h3>
        <div class="ld-from">Resume from: ${escapeHtml(cont.resume.lesson?.t || "Lesson 1")}</div>
        <div class="ld-meter"><div class="ld-track"><i style="width:${cont.stats.pct}%"></i></div><b>${cont.stats.pct}% · ${timeLeftLabel(cont.c, cont.stats.pct)}</b></div>
      </a>`
    : `<div class="ld-resume ld-resume-empty">
        <div class="ld-shot ld-shot-empty"><span class="ld-play"><i><svg viewBox="0 0 10 10"><path d="M2 1.2v7.6L8.5 5Z"/></svg></i> Start learning</span></div>
        <h3>No classroom yet</h3>
        <div class="ld-from">Pick a course and it will sit here to resume.</div>
        <a class="ld-ghost" href="/courses">Browse courses ›</a>
      </div>`;
  root.innerHTML = `<div class="ld ld-home">
    <div class="ld-welcome">
      <h1>Welcome back, ${escapeHtml(user.name)} 👋</h1>
      <p>Continue where you left off.</p>
    </div>
    <div class="ld-continue">${continueHTML}</div>
    ${dashboardPathNudgeHTML(user)}
    <div class="ld-split ld-home-split">
      <div class="ld-main">
        ${upLiveHTML}
        <div class="ld-row-h"><h2>Recommended courses for you</h2><a href="/courses">View All ›</a></div>
        <div class="slide-fade"><div class="ld-rec">${rec.map((c) => courseCard(c, "grid-card")).join("") || `<p class="muted">You already own the library.</p>`}</div></div>
        ${faqSectionHTML(FAQ_SETS.dashboard)}
      </div>
      <aside class="ld-side">
        ${promoHTML}
        <div class="ld-quick">
          <h3>Quick Actions</h3>
          <a href="/learning" style="--i:1"><span class="ld-q-ico">${iconSvg("play")}</span><span>My Learning</span><i>›</i></a>
          <a href="/learning#certs" style="--i:2"><span class="ld-q-ico">${iconSvg("badge")}</span><span>My Certificates</span><i>›</i></a>
          <a href="/live" style="--i:3"><span class="ld-q-ico">${iconSvg("wifi")}</span><span>Live rooms</span><i>›</i></a>
          <a href="/mentorship" style="--i:4"><span class="ld-q-ico">${iconSvg("users")}</span><span>1:1 desk</span><i>›</i></a>
        </div>
      </aside>
    </div>
  </div>`;
  startWbCountdown(root);
  bindWbMotion(root);
  bindFaqs(root);
  bindSlideFades(root);
  bindCourseNudge(root);
  maybeShowPhonePrompt();
}

function myWebinars(email) {
  const regs = readList(REGS_KEY).filter((r) => r.email === email);
  return allWebinars().filter((w) => regs.some((r) => r.id === w.id)).map((w) => ({
    w,
    registered: true
  }));
}

function renderMyLearning() {
  const root = document.getElementById("myLearning");
  if (!root) return;
  const user = getUser();
  if (!user) {
    root.innerHTML = learnerGateHTML();
    return;
  }
  const tab = (location.hash || "#courses").replace("#", "");
  const chip = (root.dataset.chip || "ongoing");
  const mine = ownedCourses(user.email);
  const ongoing = mine.filter((x) => x.stats.pct < 100);
  const done = mine.filter((x) => x.stats.pct >= 100);
  const shown = tab === "webinars" || tab === "certs" || tab === "mentors" ? [] : (chip === "completed" ? done : ongoing);
  const webs = myWebinars(user.email);
  const webChip = chip === "completed";
  const webShown = webs.filter((x) => webChip ? x.w.status === "ended" : x.w.status !== "ended");
  const mentors = myMentorships(user.email);
  const mentorChip = chip === "completed";
  const mentorShown = mentors.filter((p) => mentorChip ? mentorPhase(p) === "ended" : mentorPhase(p) !== "ended");
  const certRows = mine.filter((x) => x.stats.cert || (typeof certFor === "function" && certFor(user.email, x.c.id)));
  root.innerHTML = `<div class="ld">
    <div class="ld-crumb"><a href="${homeHref()}">Home</a> · My Learning</div>
    <h1 class="ld-title">My Learning</h1>
    <div class="ld-tabs">
      <button type="button" data-ltab="courses" class="${tab !== "webinars" && tab !== "certs" && tab !== "mentors" ? "on" : ""}">${iconSvg("layers")} My Courses <b>${mine.length}</b></button>
      <button type="button" data-ltab="webinars" class="${tab === "webinars" ? "on" : ""}">${iconSvg("wifi")} Webinars <b>${webs.length}</b></button>
      <button type="button" data-ltab="mentors" class="${tab === "mentors" ? "on" : ""}">${iconSvg("users")} My Mentorship <b>${mentors.length}</b></button>
      <button type="button" data-ltab="certs" class="${tab === "certs" ? "on" : ""}">${iconSvg("badge")} My Certificates <b>${certRows.length}</b></button>
    </div>
    ${tab === "mentors" ? `
      <button class="ld-chip ${mentorChip ? "off" : ""}" data-lchip="ongoing" type="button">Ongoing</button>
      <button class="ld-chip ${mentorChip ? "" : "off"}" data-lchip="completed" type="button">Completed</button>
      <div class="mp-grid ld-mp">${mentorShown.length ? mentorShown.map(mentorCardHTML).join("") : `<div class="ld-empty"><p>No mentorship desks in this list.</p><a class="btn btn-primary" href="/mentorship">Browse programs</a></div>`}</div>
    ` : tab === "certs" ? `
      <div class="ld-cert-grid">${certRows.length ? certRows.map((x) => `
        <article class="ld-cert">
          <div class="ld-shot">${courseThumbHTML(x.c)}</div>
          <div class="ld-cert-body">
            <h3>${escapeHtml(x.c.title)}</h3>
            <small>by ${escapeHtml(x.c.instructor)}</small>
            <div class="ld-cert-actions">
              <a class="btn btn-ghost" href="/certificate?course=${encodeURIComponent(x.c.id)}">View</a>
              <button type="button" class="btn btn-primary" data-cert-download="${x.c.id}">Download</button>
            </div>
          </div>
        </article>`).join("") : `<div class="ld-empty"><p>Finish a classroom to earn a certificate.</p><a class="btn btn-primary" href="/courses">Browse courses</a></div>`}</div>
    ` : tab === "webinars" ? `
      <button class="ld-chip ${webChip ? "off" : ""}" data-lchip="ongoing" type="button">Ongoing</button>
      <button class="ld-chip ${webChip ? "" : "off"}" data-lchip="completed" type="button">Completed</button>
      <div class="ld-web">${webShown.length ? webShown.map((row, i) => `
        <a href="${webinarHref(row.w.id)}">
          ${webinarBannerHTML(row.w, i)}
          <div class="body">
            <small class="${row.w.status === "ended" ? "ended" : ""}">${row.w.status === "ended" ? "Ended" : (row.w.when || "Upcoming")}</small>
            <h3>${escapeHtml(row.w.title)}</h3>
            <p class="muted">by ${escapeHtml(row.w.by)}</p>
          </div>
        </a>`).join("") : `<div class="ld-empty"><p>No webinars in this list yet.</p><a class="btn btn-primary" href="/live">Browse live classes</a></div>`}</div>
    ` : `
      <button class="ld-chip ${chip === "completed" ? "off" : ""}" data-lchip="ongoing" type="button">Ongoing</button>
      <button class="ld-chip ${chip === "completed" ? "" : "off"}" data-lchip="completed" type="button">Completed</button>
      <div class="ld-learn-grid">${shown.length ? shown.map((x) => `
        <a class="ld-own" href="/course?id=${encodeURIComponent(x.c.id)}&lesson=${x.resume.i}">
          <div class="ld-shot">${courseThumbHTML(x.c)}
            <span class="ld-own-meta">${x.stats.pct}% · ${timeLeftLabel(x.c, x.stats.pct)}</span>
            <span class="ld-own-bar"><i style="width:${x.stats.pct}%"></i></span>
          </div>
          <h3>${escapeHtml(x.c.title)}</h3>
          <small>by ${escapeHtml(x.c.instructor)}</small>
          <span class="go">Continue watching ›</span>
        </a>`).join("") : `<div class="ld-empty"><p>${chip === "completed" ? "No completed classrooms yet." : "No ongoing classrooms. Buy a course to start."}</p>        <a class="btn btn-primary" href="/courses">Browse courses</a></div>`}</div>
    `}
    <div class="ld-rev">
      <div class="ld-row-h"><h2>Experiences shared by learners</h2><a href="/reviews">Read all ›</a></div>
    </div>
    <div class="slide-fade ld-rev-fade"><div class="review-marquee" id="learnReviews"></div></div>
  </div>`;
  root.dataset.chip = chip;
  root.querySelectorAll("[data-ltab]").forEach((btn) => {
    btn.addEventListener("click", () => {
      history.replaceState({}, "", "/learning#" + btn.dataset.ltab);
      renderMyLearning();
    });
  });
  root.querySelectorAll("[data-lchip]").forEach((btn) => {
    btn.addEventListener("click", () => {
      root.dataset.chip = btn.dataset.lchip;
      renderMyLearning();
    });
  });
  paintReviewMarquee(document.getElementById("learnReviews"), true);
  bindSlideFades(root);
  maybeShowPhonePrompt();
}

/** Display DOB as dd-mm-yyyy. Accepts stored YYYY-MM-DD or already-formatted dd-mm-yyyy. */
function dobToDisplay(raw) {
  const s = String(raw || "").trim();
  if (!s) return "";
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (iso) return `${iso[3]}-${iso[2]}-${iso[1]}`;
  const dmy = /^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})$/.exec(s);
  if (dmy) {
    return `${String(dmy[1]).padStart(2, "0")}-${String(dmy[2]).padStart(2, "0")}-${dmy[3]}`;
  }
  return s;
}

/** Mask typed digits into dd-mm-yyyy while typing. */
function maskDobDigits(raw) {
  const digits = String(raw || "").replace(/\D/g, "").slice(0, 8);
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) return `${digits.slice(0, 2)}-${digits.slice(2)}`;
  return `${digits.slice(0, 2)}-${digits.slice(2, 4)}-${digits.slice(4)}`;
}

/**
 * Parse visible dd-mm-yyyy into YYYY-MM-DD for storage.
 * Empty → ""; invalid → null (caller should toast).
 */
function dobDisplayToIso(display) {
  const s = String(display || "").trim();
  if (!s) return "";
  const m = /^(\d{2})-(\d{2})-(\d{4})$/.exec(s);
  if (!m) return null;
  const day = +m[1];
  const month = +m[2];
  const year = +m[3];
  if (month < 1 || month > 12 || day < 1 || day > 31 || year < 1900 || year > 2100) return null;
  const dt = new Date(Date.UTC(year, month - 1, day));
  if (dt.getUTCFullYear() !== year || dt.getUTCMonth() !== month - 1 || dt.getUTCDate() !== day) return null;
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function bindDobField(form) {
  const text = form?.querySelector('input[name="dob"]');
  const picker = form?.querySelector("#dobPicker");
  if (!text) return;
  text.addEventListener("input", () => {
    const start = text.selectionStart;
    const before = text.value;
    const next = maskDobDigits(before);
    if (next !== before) {
      text.value = next;
      const delta = next.length - before.length;
      const pos = Math.max(0, (start || next.length) + delta);
      try { text.setSelectionRange(pos, pos); } catch {}
    }
  });
  text.addEventListener("blur", () => {
    const v = text.value.trim();
    if (!v) return;
    if (dobDisplayToIso(v) === null) {
      text.setCustomValidity("Use dd-mm-yyyy (e.g. 15-07-1998)");
      text.reportValidity();
    } else {
      text.setCustomValidity("");
    }
  });
  picker?.addEventListener("change", () => {
    if (!picker.value) return;
    text.value = dobToDisplay(picker.value);
    text.setCustomValidity("");
  });
  form.querySelector("[data-dob-pick]")?.addEventListener("click", () => {
    const iso = dobDisplayToIso(text.value.trim());
    if (iso) picker.value = iso;
    if (typeof picker.showPicker === "function") {
      try { picker.showPicker(); return; } catch {}
    }
    picker.click();
  });
}

function renderAccountPage() {
  const root = document.getElementById("accountRoot");
  if (!root) return;
  const user = getUser();
  if (!user) {
    root.innerHTML = learnerGateHTML();
    return;
  }
  const row = (typeof findStudent === "function" ? findStudent(user.email) : null) || user;
  const p = row.profile || {};
  const hash = (location.hash || "#edit").replace("#", "") || "edit";
  const mine = ownedCourses(user.email);
  const certRows = mine.filter((x) => x.stats.cert || (typeof certFor === "function" && certFor(user.email, x.c.id)));
  const purchaseRows = purchaseRowsFor(user.email);
  const openPurchase = root.dataset.purchaseOpen || "";
  const tickets = readList(TICKETS_KEY).filter((t) => t.email === user.email);
  const tkTab = root.dataset.tk || "open";
  const tkMap = {
    open: tickets.filter((t) => t.status === "OPEN"),
    progress: tickets.filter((t) => t.status === "PENDING" || t.status === "IN_PROGRESS"),
    closed: tickets.filter((t) => t.status === "CLOSED" || t.status === "RESOLVED")
  };
  const genderVal = p.gender === "Prefer not to say" ? "" : (p.gender || "");
  const dpPhoto = learnerPhotoUrl(row.email || user.email) || p.photo || "";
  const dobDisplay = dobToDisplay(p.dob || "");
  const panes = {
    edit: `<h2>Account info</h2>
      <form id="profileForm" class="form-card" style="max-width:none;box-shadow:none;border:0;padding:0">
        <div class="profile-top">
          <div class="profile-top-fields">
            <div class="field"><label>Name</label><input name="name" required value="${escapeHtml(row.name || "")}"></div>
            <div class="field"><label>Phone number</label><input name="phone" value="${escapeHtml(p.phone || "")}"></div>
          </div>
          <div class="profile-dp">
            <input type="file" id="profileDpInput" accept="image/*" hidden>
            ${profileDpButtonHTML(dpPhoto)}
          </div>
        </div>
        <div class="field"><label>Email ID</label><input name="email" value="${escapeHtml(row.email || "")}" disabled></div>
        <div class="field"><label>Gender</label><div class="radios">
          ${["Male", "Female"].map((g) => `<label><input type="radio" name="gender" value="${g}" ${genderVal === g ? "checked" : ""}> ${g}</label>`).join("")}
        </div></div>
        <div class="field"><label>Date of birth</label>
          <div class="dob-row">
            <input name="dob" type="text" inputmode="numeric" autocomplete="bday" placeholder="dd-mm-yyyy" maxlength="10" pattern="\\d{2}-\\d{2}-\\d{4}" title="Use dd-mm-yyyy" value="${escapeHtml(dobDisplay)}">
            <button type="button" class="dob-pick" data-dob-pick aria-label="Open calendar">${iconSvg("cal")}</button>
            <input id="dobPicker" type="date" class="dob-native" tabindex="-1" aria-hidden="true">
          </div>
        </div>
        <div class="field"><label>Country</label><input name="country" value="${escapeHtml(p.country || "India")}"></div>
        <div class="field"><label>State</label><input name="state" value="${escapeHtml(p.state || "")}"></div>
        <div class="field"><label>City</label><input name="city" value="${escapeHtml(p.city || "")}"></div>
        <div class="field"><label>Pin code</label><input name="pin" value="${escapeHtml(p.pin || "")}"></div>
        <button class="btn btn-primary btn-block">Save changes</button>
      </form>
      <div class="info-card" style="margin-top:20px">
        <h3 style="margin:0 0 6px;font-size:17px">Password &amp; cross-device login</h3>
        <p class="muted" style="margin:0 0 12px;font-size:13px">Set or update your password so you can sign in with email + password on iPhone, Android, and desktop.</p>
        <form id="accountPasswordForm" style="display:grid;gap:10px">
          <div class="field" style="margin:0"><label>Current password <span class="muted">(leave blank if setting for the first time)</span></label><input name="currentPassword" type="password" autocomplete="current-password"></div>
          <div class="field" style="margin:0"><label>New password</label><input name="newPassword" type="password" autocomplete="new-password" required minlength="4" placeholder="At least 4 characters"></div>
          <p class="auth-status hidden" id="accountPasswordStatus" role="alert" aria-live="polite"></p>
          <button class="btn btn-primary" type="submit">Save password</button>
        </form>
      </div>`,
    certs: `<h2>My certificates</h2>${certRows.length ? certRows.map((x) => `<div class="info-card" style="margin-bottom:12px"><strong>${escapeHtml(x.c.title)}</strong><div class="cert-mini-links" style="margin-top:8px"><a href="/certificate?course=${x.c.id}">View certificate</a> <button type="button" class="btn btn-primary" data-cert-download="${x.c.id}">Download</button></div></div>`).join("") : `<div class="ld-empty"><p>Finish a classroom to earn a certificate.</p><a class="btn btn-primary" href="/learning">My Learning</a></div>`}`,
    purchases: `<h2>My purchases</h2>${purchaseRows.length ? purchaseRows.map((b) => {
      const open = openPurchase === b.key;
      const summaryAmt = Number.isFinite(b.amount) && b.amount ? "₹" + Number(b.amount).toLocaleString("en-IN") : "";
      const summaryDate = b.at ? new Date(b.at).toLocaleDateString("en-IN") : "";
      return `<div class="info-card purchase-row${open ? " is-open" : ""}" style="margin-bottom:12px" data-purchase-key="${escapeHtml(b.key)}">
        <button type="button" class="purchase-row-head" data-purchase-toggle="${escapeHtml(b.key)}" aria-expanded="${open ? "true" : "false"}">
          <span class="purchase-row-title"><strong>${escapeHtml(b.title)}</strong><span class="purchase-chev" aria-hidden="true"></span></span>
          <p class="muted">${escapeHtml([summaryAmt, summaryDate].filter(Boolean).join(" · "))}</p>
        </button>
        <div class="purchase-detail"${open ? "" : " hidden"}>${purchaseDetailHTML(b)}</div>
      </div>`;
    }).join("") : `<div class="ld-empty"><p>No purchases yet.</p><a class="btn btn-primary" href="/courses">Browse courses</a></div>`}`,
    tickets: `<div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap">
        <div class="tk-tabs">
          <button type="button" data-tk="open" class="${tkTab === "open" ? "on" : ""}">Open</button>
          <button type="button" data-tk="progress" class="${tkTab === "progress" ? "on" : ""}">In Progress</button>
          <button type="button" data-tk="closed" class="${tkTab === "closed" ? "on" : ""}">Closed</button>
        </div>
        <a class="btn btn-ghost" href="/contact">Raise a Ticket</a>
      </div>
      ${tkMap[tkTab]?.length ? tkMap[tkTab].map((t) => {
        const atts = Array.isArray(t.attachments) ? t.attachments.filter((a) => a && isSafeSupportUrl(a.url)) : [];
        const waLine = t.whatsapp ? `<div class="muted" style="font-size:12.5px;margin-top:4px">WhatsApp: ${escapeHtml(t.whatsapp)}</div>` : "";
        const attHtml = atts.length ? `<div class="tk-att-chips">${atts.map((a) => `<a class="tk-att-chip" href="${escapeHtml(a.url)}" target="_blank" rel="noopener">${escapeHtml(a.name || "Attachment")}${a.size ? " · " + escapeHtml(formatSupportBytes(a.size)) : ""}</a>`).join("")}</div>` : "";
        const repliesHtml = Array.isArray(t.replies) && t.replies.length
          ? t.replies.map((r) => `<p class="muted" style="margin-top:6px;font-size:13px"><strong>Desk:</strong> ${escapeHtml(r.body || "")}</p>`).join("")
          : "";
        return `<div class="info-card" style="margin:12px 0"><strong>${escapeHtml(t.title)}</strong><p class="muted" style="white-space:pre-wrap">${escapeHtml(t.body || "")}</p>${waLine}${attHtml}${repliesHtml}</div>`;
      }).join("") : `<div class="ld-empty"><p>No queries yet</p><a class="btn btn-primary" href="/contact">Raise a Ticket</a></div>`}`
  };
  const pane = panes[hash] || panes.edit;
  if (hash === "tickets" && user?.email) {
    hydrateMyTicketsFromRemote(user.email);
  }

  root.innerHTML = `<div class="ld-acct">
    <nav>
      <a href="/account#edit" class="${hash === "edit" ? "on" : ""}">Edit Profile</a>
      <a href="/account#certs" class="${hash === "certs" ? "on" : ""}">My Certificates</a>
      <a href="/account#purchases" class="${hash === "purchases" ? "on" : ""}">My Purchases</a>
      <a href="/account#tickets" class="${hash === "tickets" ? "on" : ""}">My Tickets</a>
    </nav>
    <section>${pane}</section>
  </div>`;
  root.dataset.tk = tkTab;
  const profileForm = document.getElementById("profileForm");
  if (profileForm) bindDobField(profileForm);
  profileForm?.addEventListener("submit", (e) => {
    e.preventDefault();
    const f = e.target;
    const pickedGender = f.gender?.value || "";
    const keptPhoto = learnerPhotoUrl(row.email || user.email) || p.photo || "";
    const dobRaw = f.dob.value.trim();
    const dobIso = dobDisplayToIso(dobRaw);
    if (dobRaw && dobIso === null) {
      f.dob.setCustomValidity("Use dd-mm-yyyy (e.g. 15-07-1998)");
      f.dob.reportValidity();
      return;
    }
    f.dob.setCustomValidity("");
    const profile = {
      phone: f.phone.value.trim(),
      gender: pickedGender === "Prefer not to say" ? "" : (pickedGender || (genderVal || "")),
      dob: dobIso || "",
      country: f.country.value.trim(),
      state: f.state.value.trim(),
      city: f.city.value.trim(),
      pin: f.pin.value.trim(),
      photo: keptPhoto
    };
    const next = { ...row, name: f.name.value.trim(), phone: profile.phone || "", profile };
    upsertUser(next);
    // Drop retired profile fields so they cannot linger via upsert merge.
    const list = readList(USERS_KEY);
    const idx = list.findIndex((u) => String(u.email || "").toLowerCase() === String(next.email || "").toLowerCase());
    if (idx >= 0 && list[idx].profile) {
      delete list[idx].profile.interest;
      delete list[idx].profile.marketExp;
      if (list[idx].profile.gender === "Prefer not to say") list[idx].profile.gender = "";
      writeList(USERS_KEY, list);
    }
    setUser({ ...getUser(), name: next.name, photo: keptPhoto || "" });
    // Sync name + mobile to auth_user KV so Control Students can show Mobile.
    fetch("/api/auth/profile", {
      method: "POST",
      credentials: "same-origin",
      keepalive: true,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: next.name, phone: profile.phone || "" })
    }).catch(() => {});
    toast("Profile saved");
    paintHeaderAvatar();
    renderAccountPage();
  });
  const accPassForm = document.getElementById("accountPasswordForm");
  accPassForm?.addEventListener("input", () => setAuthStatus("accountPasswordStatus", "", false));
  accPassForm?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const f = e.target;
    const currentPassword = f.currentPassword?.value || "";
    const newPassword = f.newPassword?.value || "";
    if (newPassword.length < 4) {
      setAuthStatus("accountPasswordStatus", "New password must be at least 4 characters.", true);
      return;
    }
    const btn = f.querySelector("button[type=submit]");
    const orig = btn ? btn.textContent : "";
    if (btn) { btn.disabled = true; btn.textContent = "Saving…"; }
    try {
      const res = await fetch("/api/auth/change-password", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: user.email,
          currentPassword,
          newPassword,
          name: row.name || user.name || "",
          phone: p.phone || ""
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        setAuthStatus("accountPasswordStatus", data.error || "Could not update password.", true);
        return;
      }
      safeStorageSet("tradeshalaAuthSynced:" + normEmail(user.email), "1");
      upsertUser({ ...row, password: newPassword });
      setUser({ ...getUser(), password: newPassword });
      f.reset();
      setAuthStatus("accountPasswordStatus", "Password saved. You can now log in with this email and password on any device.", false);
    } catch {
      setAuthStatus("accountPasswordStatus", "Could not reach server. Please try again.", true);
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = orig; }
    }
  });
  const dpBtn = document.getElementById("profileDpBtn");
  const dpInput = document.getElementById("profileDpInput");
  dpBtn?.addEventListener("click", () => dpInput?.click());
  dpInput?.addEventListener("change", async () => {
    const file = dpInput.files && dpInput.files[0];
    if (!file) return;
    try {
      const dataUrl = await readProfilePhotoFile(file);
      if (!saveLearnerPhoto(dataUrl)) {
        toast("Could not save photo");
        return;
      }
      paintHeaderAvatar();
      toast("Photo updated");
      renderAccountPage();
    } catch (err) {
      toast((err && err.message) || "Could not upload photo");
    } finally {
      dpInput.value = "";
    }
  });
  root.querySelectorAll("[data-tk]").forEach((btn) => {
    btn.addEventListener("click", () => {
      root.dataset.tk = btn.dataset.tk;
      renderAccountPage();
    });
  });
  root.querySelectorAll(".purchase-row").forEach((card) => {
    card.addEventListener("click", (e) => {
      if (e.target.closest("a")) return;
      const key = card.dataset.purchaseKey || "";
      if (!key) return;
      root.dataset.purchaseOpen = root.dataset.purchaseOpen === key ? "" : key;
      renderAccountPage();
    });
  });
  maybeShowPhonePrompt();
}

function liveActionBtn(w) {
  if (typeof isWebinarHost === "function" && isWebinarHost(w)) {
    if (w.status === "ended") return `<span class="muted" style="display:block;margin:8px 14px 14px">This webinar has ended.</span>`;
    if (w.status === "live") return `<a class="btn btn-primary" style="margin:8px 14px 14px" href="${webinarHostRoomHref(w.id)}">Enter as host</a>`;
    return `<button class="btn btn-primary" style="margin:8px 14px 14px" data-wb-host-start="${w.id}">Start webinar</button>`;
  }
  if (w.status === "ended") return `<span class="muted" style="display:block;margin:8px 14px 14px">This class has ended.</span>`;
  if (w.status === "live") return `<a class="btn btn-primary" style="margin:8px 14px 14px" href="/live-room?id=${w.id}">Join now</a>`;
  return `<button class="btn btn-primary" style="margin:8px 14px 14px" data-register="${w.id}">Register free</button>`;
}

function liveKindOf(w) {
  return w && w.kind === "class" ? "class" : "webinar";
}

function callJoinPath(id) {
  return "/live-room?type=call&id=" + encodeURIComponent(id);
}

function hmsApiUrl(path) {
  return path;
}

function safeMediaUrl(url) {
  try {
    const u = new URL(String(url || "").trim());
    if (u.protocol !== "http:" && u.protocol !== "https:") return "";
    return u.href;
  } catch {
    return "";
  }
}

function youtubeIdFromUrl(url) {
  const u = safeMediaUrl(url);
  if (!u) return "";
  const m = u.match(/(?:youtu\.be\/|v=|embed\/|shorts\/)([A-Za-z0-9_-]{11})/);
  return m ? m[1] : "";
}

function introPlayerHTML(url) {
  const raw = safeMediaUrl(url);
  if (!raw) return `<div class="live-cam">Class starts soon. Stay on this page — the teacher will go live here.</div>`;
  const yt = youtubeIdFromUrl(raw);
  if (yt) {
    return `<iframe class="hms-frame" title="Intro video" src="https://www.youtube.com/embed/${yt}?rel=0&modestbranding=1" allow="autoplay; encrypted-media; fullscreen" allowfullscreen></iframe>`;
  }
  if (/\.(mp4|webm|ogg)(\?|#|$)/i.test(raw)) {
    return `<video class="hms-frame" src="${escapeHtml(raw)}" controls playsinline preload="metadata"></video>`;
  }
  return `<iframe class="hms-frame" title="Intro video" src="${escapeHtml(raw)}" allow="autoplay; fullscreen" allowfullscreen></iframe>`;
}

async function mountHmsFrame(el, opts) {
  if (!el) return;
  el.innerHTML = `<div class="live-cam">Connecting classroom…</div>`;
  try {
    const res = await fetch(hmsApiUrl("/api/live/room"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: opts.kind,
        id: opts.id,
        title: opts.title,
        duration: opts.duration,
        asHost: !!opts.asHost
      })
    });
    const data = await res.json().catch(() => ({}));
    if (!data.ok || !data.joinUrl) throw new Error(data.error || "Could not open the live room");
    const join = String(data.joinUrl || "").replace("/meeting/", "/preview/");
    const src = join + (join.includes("?") ? "&" : "?") + "userName=" + encodeURIComponent(opts.userName || "Guest");
    el.innerHTML = `<iframe class="hms-frame" title="Live classroom" src="${src}" allow="camera *; microphone *; fullscreen *; display-capture *; autoplay *; clipboard-write *" allowfullscreen></iframe>`;
  } catch (err) {
    el.innerHTML = `<div class="live-cam">${escapeHtml(err.message || "Live room unavailable")}</div>`;
  }
}

function renderLive() {
  const webinars = (typeof listedWebinars === "function" ? listedWebinars() : allWebinars().filter((w) => liveKindOf(w) === "webinar"));
  const classes = allWebinars().filter((w) => liveKindOf(w) === "class" && !w.unpublished && w.status !== "ended");
  const upcoming = webinars.filter((w) => w.status !== "ended");
  const catalog = document.getElementById("liveCatalog");
  if (catalog) {
    catalog.innerHTML = `<section class="wb-list" id="webinars">
      <div class="container">
        <div class="wb-crumb wb-in"><a href="${homeHref()}">Home</a> · Live Webinars</div>
        <div class="wb-list-head wb-in">
          <h1>Live stock market webinars</h1>
          <p>${iconSvg("wifi")} ${upcoming.length} webinar${upcoming.length === 1 ? "" : "s"}</p>
        </div>
        <h2 class="wb-list-kicker wb-in" data-wb>Upcoming Webinars</h2>
        <div class="wb-grid">${upcoming.length ? upcoming.map((w, i) => webinarCardHTML(w, i)).join("") : emptyCardHTML("No webinars scheduled right now", "Book a 1:1 call while the next one is planned.", "/live#call", "Book a 1:1 call")}</div>
        ${faqSectionHTML(FAQ_SETS.webinarList)}
      </div>
    </section>`;
    bindWbMotion(catalog);
    bindFaqs(catalog);
  }
  const classList = document.getElementById("classList");
  if (classList) {
    const box = classList.closest("section");
    if (!classes.length) {
      if (box) box.hidden = true;
    } else {
      if (box) box.hidden = false;
      classList.innerHTML = classes.map((w, i) => webinarCardHTML(w, i)).join("");
    }
  }
}

function registerForWebinar(id) {
  sessionStorage.setItem("tradeshalaPendingWebinar", id);
  requireAuth(() => {
    sessionStorage.removeItem("tradeshalaPendingWebinar");
    const u = getUser();
    const regs = readList(REGS_KEY);
    if (regs.some((r) => r.id === id && r.email === u.email)) {
      toast("Already registered");
      renderWebinarPage();
      renderLive();
      return;
    }
    regs.push({ id, name: u.name, email: u.email, at: new Date().toISOString() });
    writeList(REGS_KEY, regs);
    const w = allWebinars().find((x) => x.id === id);
    pushNote({ key: "webinar:" + id, kind: "webinar", title: "Webinar enrolled", body: (w?.title || "Live session") + " · Join from the webinar page.", href: webinarHref(id) });
    sessionStorage.setItem("tradeshalaWebinarPop", "1");
    toast("You're enrolled");
    if (document.getElementById("webinarRoot")) renderWebinarPage();
    else location.href = webinarHref(id);
    renderLive();
    renderHomeExtras();
    renderDashboard();
    renderMyLearning();
    renderLiveRoom();
  });
}

function consumePendingWebinar() {
  const id = sessionStorage.getItem("tradeshalaPendingWebinar");
  if (!id || !getUser()) return;
  sessionStorage.removeItem("tradeshalaPendingWebinar");
  registerForWebinar(id);
}

function webinarCtaHTML(w, registered) {
  const room = typeof webinarRoomState === "function" ? webinarRoomState(w) : (w.status || "scheduled");
  if (typeof isWebinarHost === "function" && isWebinarHost(w)) {
    if (room === "ended") {
      return w.recordUrl
        ? `<a class="btn btn-primary wb-cta" href="${escapeHtml(w.recordUrl)}" target="_blank" rel="noopener">Watch recording</a>`
        : `<span class="btn btn-ghost wb-cta is-off">This webinar has ended</span>`;
    }
    if (room === "live") {
      return `<a class="btn btn-primary wb-cta" href="${webinarHostRoomHref(w.id)}">Enter as host ›</a>
        <button type="button" class="btn btn-ghost wb-cta" data-wb-host-end="${w.id}">End webinar</button>`;
    }
    return `<button type="button" class="btn btn-primary wb-cta" data-wb-host-start="${w.id}">Start webinar ›</button>
      <a class="btn btn-ghost wb-cta" href="${webinarHostRoomHref(w.id)}">Open room</a>`;
  }
  if (room === "ended") {
    if (w.recordUrl) {
      return `<a class="btn btn-primary wb-cta" href="${escapeHtml(w.recordUrl)}" target="_blank" rel="noopener">Watch recording</a>`;
    }
    if (registered) {
      return `<span class="btn btn-ghost wb-cta is-off">Recording will appear here when the mentor uploads it</span>`;
    }
    return `<button type="button" class="btn btn-primary wb-cta" data-register="${w.id}">Enroll for replay ›</button>`;
  }
  if (registered) {
    const join = `<a class="btn btn-primary wb-cta" href="/live-room?id=${encodeURIComponent(w.id)}">Join Now ›</a>`;
    const rooms = typeof webinarLiveRooms === "function" ? webinarLiveRooms(w) : [];
    const comm = rooms.length
      ? `<a class="btn btn-ghost wb-cta wb-wa" href="${escapeHtml(webinarCommunityUrl(w))}" target="_blank" rel="noopener">${iconSvg("wa")} Join community</a>`
      : "";
    return `${join}${comm}`;
  }
  return `<button type="button" class="btn btn-primary wb-cta" data-register="${w.id}">Enroll Now ›</button>`;
}

function renderWebinarPage() {
  const root = document.getElementById("webinarRoot");
  if (!root) return;
  const id = new URLSearchParams(location.search).get("id");
  const preview = typeof staffWebinarPreview === "function" ? staffWebinarPreview() : "";
  if (!id && !preview) { location.replace("/live#webinars"); return; }
  const list = typeof webinarCatalogAll === "function" ? webinarCatalogAll() : allWebinars().filter((x) => x.kind !== "class");
  const w = (id && list.find((x) => x.id === id))
    || (preview ? list.find((x) => !x.unpublished) || list[0] : null);
  if (!w || (w.unpublished && !preview && !isWebinarRegistered(w.id))) {
    root.innerHTML = `<div class="container"><div class="empty"><h3>Webinar not found</h3><a class="btn btn-primary" href="/live" style="margin-top:12px">All webinars</a></div></div>`;
    return;
  }
  const meta = webinarProfile(w);
  const user = getUser();
  const regs = readList(REGS_KEY).filter((r) => r.id === w.id);
  const registered = typeof webinarOwnedForPage === "function" ? webinarOwnedForPage(w) : isWebinarRegistered(w.id);
  const liveRooms = typeof webinarLiveRooms === "function" ? webinarLiveRooms(w) : [];
  const justIn = sessionStorage.getItem("tradeshalaWebinarPop") === "1";
  if (justIn) sessionStorage.removeItem("tradeshalaWebinarPop");
  const seatsLeft = Math.max(0, meta.seats - regs.length);
  const faces = regs.slice(0, 3).map((r) => `https://ui-avatars.com/api/?name=${encodeURIComponent(r.name)}&background=eef2ff&color=4f46e5&size=64`);
  while (faces.length < 3) faces.push(photoFor(w.by));
  const start = webinarStart(w);
  const idx = list.findIndex((x) => x.id === w.id);
  if (window.BizgarhSeo) window.BizgarhSeo.apply();
  else document.title = `${w.title} | Webinar | ${BRAND}`;
  const priceHTML = meta.price
    ? `<div class="wb-price"><b>₹${Number(meta.price).toLocaleString("en-IN")}</b></div>`
    : `<div class="wb-price"><b>FREE</b><s>₹${Number(meta.listPrice).toLocaleString("en-IN")}</s><em>100% OFF</em></div>`;
  const facts = `
    <ul class="wb-facts">
      <li>${iconSvg("cal")} ${escapeHtml(webinarDateLabel(w))}</li>
      <li>${iconSvg("clock")} ${escapeHtml(webinarTimeLabel(w))}</li>
      <li>${iconSvg("globe")} ${escapeHtml(meta.lang)}</li>
      <li>${iconSvg("badge")} Certificate of Participation</li>
    </ul>`;
  const sideCard = `
    <aside class="wb-side" data-wb>
      ${registered ? `<div class="wb-mini">${webinarBannerHTML(w, idx)}${webinarCtaHTML(w, true)}</div>` : ""}
      ${facts}
      ${registered ? "" : webinarCtaHTML(w, false)}
      <p class="wb-or">or</p>
      <a class="btn btn-ghost wb-soft" href="/courses">Browse classrooms after this session</a>
      ${w.status === "ended" ? "" : `<div class="wb-starts">
        <small>Webinar Starts In</small>
        ${countdownHTML(start, "Webinar starts in")}
      </div>`}
    </aside>`;

  const hero = registered ? `
    <section class="wb-hero is-in${justIn ? " wb-just-in" : ""}">
      <div class="wb-hero-copy wb-in">
        <span class="wb-pill in">Already enrolled</span>
        <h1>${escapeHtml(w.title)}</h1>
        <p class="wb-by">by ${escapeHtml(w.by)}</p>
        <div class="wb-meta-row">
          <span>${iconSvg("cal")} Date: ${escapeHtml(webinarDateLabel(w))}</span>
          <span>${iconSvg("clock")} Time: ${escapeHtml(webinarTimeLabel(w))}</span>
        </div>
        <div class="wb-hero-ctas">${webinarCtaHTML(w, true)}</div>
      </div>
      <div class="wb-hero-shot wb-in">
        ${webinarBannerHTML(w, idx)}
        <div class="wb-hero-count${w.status === "ended" ? " is-ended" : ""}">
          <small>${w.status === "ended" ? "This session has ended" : "Starts in"}</small>
          ${w.status === "ended" ? "" : countdownHTML(start, "Starts in")}
        </div>
      </div>
    </section>` : `
    <section class="wb-hero">
      <div class="wb-hero-shot wb-in">
        ${webinarBannerHTML(w, idx)}
        <div class="wb-hero-count${w.status === "ended" ? " is-ended" : ""}">
          <small>${w.status === "ended" ? "This session has ended" : "Starts in"}</small>
          ${w.status === "ended" ? "" : countdownHTML(start, "Starts in")}
        </div>
      </div>
      <div class="wb-hero-copy wb-in">
        <span class="wb-pill">${w.status === "ended" ? "Ended" : w.status === "live" ? "Live now" : "Live webinar"}</span>
        <h1>${escapeHtml(w.title)}</h1>
        <div class="wb-meta-row">
          <span>${iconSvg("cal")} ${escapeHtml(webinarDateLabel(w))}</span>
          <span>${iconSvg("clock")} ${escapeHtml(webinarTimeLabel(w))}</span>
        </div>
        ${priceHTML}
        ${webinarCtaHTML(w, false)}
        ${w.status === "ended" ? "" : `<div class="wb-seats">
          <div class="wb-faces">${faces.map((src) => `<img src="${src}" alt="">`).join("")}</div>
          <small>Limited seats · ${seatsLeft} left</small>
        </div>`}
      </div>
    </section>`;

  root.innerHTML = `
    <div class="container">
      <div class="wb-crumb wb-in"><a href="${homeHref()}">Home</a> · <a href="/live#webinars">Webinars</a> · ${escapeHtml(w.title)}</div>
      ${hero}
      <div class="wb-split">
        <div>
          ${webinarOverviewCardHTML(w)}
          ${liveRooms.length ? `<section class="cd-card cd-community-card cd-community ${registered ? "is-open" : "is-locked"}" id="deskRooms">
            <div class="cd-ov-head">
              <h2>Community</h2>
              <p class="cd-ov-meta">${registered ? `<span class="cd-comm-open">Members only</span>` : `<span class="cd-lock-badge">${iconSvg("lock")} Locked</span>`}</p>
            </div>
            ${deskRoomsGridHTML(registered, "Enroll to open " + liveRooms.map((r) => r.label).join(", ") + ".", typeof webinarRoomsOf === "function" ? webinarRoomsOf(w.id) : null)}
          </section>` : ""}
          ${itemReviewsBlockHTML("webinar", w.id)}
          ${w.status === "ended" ? pathNudgeHTML(w.title, "webinar", w.id, "live-end") : ""}
          <section class="wb-block" data-wb>
            <h2>What You Will Learn</h2>
            <div class="wb-learn">${meta.learn.map((x) => `<p>${iconSvg("check")} <span>${escapeHtml(x)}</span></p>`).join("")}</div>
          </section>
          ${registered ? "" : `<section class="wb-block" data-wb>
            <h2>About The Webinar</h2>
            <div class="wb-about">
              <p>${escapeHtml(meta.about)}</p>
              <p class="wb-more">${escapeHtml(meta.aboutMore)}</p>
            </div>
            <button type="button" class="wb-more-btn" data-more>show more</button>
          </section>`}
          <section class="wb-block" data-wb>
            <h2>Who Is This Webinar For</h2>
            <div class="wb-who">${meta.audience.map((a) => `
              <article>
                <b>${iconSvg("users")} ${escapeHtml(a.t)}</b>
                <p>${escapeHtml(a.d)}</p>
              </article>`).join("")}</div>
          </section>
          <section class="wb-block wb-mentor" data-wb>
            <h2>Meet Your Instructor</h2>
            <div class="wb-mentor-card">
              <div class="wb-mentor-top">
                <img src="${photoFor(w.by)}" alt="">
                <div>
                  <small>Learn From · ${escapeHtml(w.by)}</small>
                  <p>${escapeHtml(meta.exp)}${meta.learners ? ` · ${escapeHtml(meta.learners)}` : ""}</p>
                </div>
              </div>
              <h3>${escapeHtml(w.by)}</h3>
              <p>${escapeHtml(meta.bio)}</p>
            </div>
          </section>
          <section class="wb-block" data-wb>
            <h2>Frequently Asked Questions</h2>
            <div class="wb-faqs">${meta.faqs.map((f, i) => `
              <article class="wb-faq${i === 0 ? " open" : ""}">
                <button type="button" data-faq>${escapeHtml(f.q)}<i></i></button>
                <div class="ans"><p>${escapeHtml(f.a)}</p></div>
              </article>`).join("")}</div>
          </section>
        </div>
        ${sideCard}
      </div>
    </div>
    <div class="wb-dock">${webinarCtaHTML(w, registered)}</div>`;

  bindWbMotion(root);
  startWbCountdown(root);
  root.querySelector("[data-more]")?.addEventListener("click", (e) => {
    root.querySelector(".wb-about")?.classList.toggle("open");
    e.currentTarget.textContent = root.querySelector(".wb-about")?.classList.contains("open") ? "show less" : "show more";
  });
  bindFaqs(root);
  bindOverviewExtras(root);
  root.querySelectorAll(".wb-split .cd-sec-h").forEach((btn) => {
    btn.addEventListener("click", () => {
      const sec = btn.parentElement;
      const open = !sec.classList.contains("open");
      sec.classList.toggle("open", open);
      btn.setAttribute("aria-expanded", open ? "true" : "false");
    });
  });
  root.querySelectorAll("[data-mp-lesson]").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (w.status === "ended") {
        if (w.recordUrl) location.href = w.recordUrl;
        else toast("This webinar has ended");
        return;
      }
      location.href = "/live-room?id=" + encodeURIComponent(w.id);
    });
  });
}

function liveBoardHref(id) {
  const key = String(id || "desk").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);
  return "https://wbo.ophir.dev/boards/bizgarh-" + (key || "desk");
}

function liveMeetShellHTML(opts) {
  const board = liveBoardHref(opts.boardId || "desk");
  return `<div class="live-room live-meet">
    <header class="live-meet-bar">
      <a class="live-meet-leave" href="${escapeHtml(opts.backHref || "/live")}">Leave</a>
      <div class="live-meet-copy">
        <strong>${escapeHtml(opts.title || "Live classroom")}</strong>
        <span>${escapeHtml(opts.sub || "")}</span>
      </div>
      <span class="live-dot ${escapeHtml(opts.status || "scheduled")}">${escapeHtml(opts.statusLabel || "")}</span>
      <div class="live-meet-bar-actions">
        <button type="button" class="btn btn-ghost live-meet-wb" id="wbToggle" aria-pressed="false">Whiteboard</button>
        ${opts.hostDock ? `<button type="button" class="btn btn-ghost live-meet-people" id="hostPeopleBtn" aria-pressed="false">People</button>` : ""}
        ${opts.barActions || ""}
      </div>
    </header>
    <div class="live-meet-stage">
      <div id="hmsMount">${opts.mount || ""}</div>
      <div class="live-wb-mount" id="wbMount" hidden>
        <iframe class="live-wb-frame" title="Classroom whiteboard" src="${escapeHtml(board)}" allow="clipboard-write *; fullscreen *" allowfullscreen></iframe>
      </div>
      ${opts.actions ? `<div class="live-meet-actions">${opts.actions}</div>` : ""}
      ${opts.hostDock || ""}
    </div>
  </div>`;
}

function liveHostDockHTML() {
  return `<aside class="live-host-dock" id="hostDock" hidden>
    <header>
      <strong>People</strong>
      <span>Mute, remove, keep the room</span>
    </header>
    <div class="live-host-tools">
      <button type="button" class="btn btn-ghost" id="hostMuteAll">Mute all mics</button>
      <button type="button" class="btn btn-ghost" id="hostRefresh">Refresh</button>
    </div>
    <p class="live-host-hint">Screen share is in the classroom bar. Whiteboard is next to People. You can keep or remove anyone here.</p>
    <ul class="live-host-list" id="hostPeerList"><li>Loading people…</li></ul>
  </aside>`;
}

async function hostRoomAction(kind, id, action, peerId) {
  const res = await fetch(hmsApiUrl("/api/live/host"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ kind, id, action, peerId, asHost: true })
  });
  return res.json().catch(() => ({}));
}

function bindLiveHostDock(kind, id) {
  const btn = document.getElementById("hostPeopleBtn");
  const dock = document.getElementById("hostDock");
  const list = document.getElementById("hostPeerList");
  if (!btn || !dock || !list) return;
  const paintPeers = async () => {
    list.innerHTML = `<li>Loading people…</li>`;
    const data = await hostRoomAction(kind, id, "list");
    const peers = Array.isArray(data.peers) ? data.peers : [];
    if (!peers.length) {
      list.innerHTML = `<li>No one else is in the room yet.</li>`;
      return;
    }
    list.innerHTML = peers.map((p) => `<li>
      <div>
        <strong>${escapeHtml(p.name || "Guest")}</strong>
        <span>${p.host ? "Host" : escapeHtml(p.role || "Student")}</span>
      </div>
      ${p.host ? "" : `<span class="live-host-actions">
        <button type="button" data-host-mute="${escapeHtml(p.id)}">Mute mic</button>
        <button type="button" data-host-kick="${escapeHtml(p.id)}">Remove</button>
      </span>`}
    </li>`).join("");
  };
  btn.addEventListener("click", () => {
    const open = dock.hasAttribute("hidden");
    dock.toggleAttribute("hidden", !open);
    btn.setAttribute("aria-pressed", open ? "true" : "false");
    if (open) paintPeers();
  });
  document.getElementById("hostMuteAll")?.addEventListener("click", async () => {
    await hostRoomAction(kind, id, "muteall");
    toast("All student mics muted");
    paintPeers();
  });
  document.getElementById("hostRefresh")?.addEventListener("click", paintPeers);
  list.addEventListener("click", async (e) => {
    const mute = e.target.closest("[data-host-mute]");
    const kick = e.target.closest("[data-host-kick]");
    if (mute) {
      await hostRoomAction(kind, id, "mute", mute.dataset.hostMute);
      toast("Mic muted");
      paintPeers();
    }
    if (kick) {
      await hostRoomAction(kind, id, "kick", kick.dataset.hostKick);
      toast("Removed from the room");
      paintPeers();
    }
  });
}

function bindLiveMeetChrome() {
  const root = document.querySelector(".live-meet");
  const btn = document.getElementById("wbToggle");
  const board = document.getElementById("wbMount");
  if (!root || !btn || !board) return;
  btn.addEventListener("click", () => {
    const open = board.hasAttribute("hidden");
    board.toggleAttribute("hidden", !open);
    root.classList.toggle("is-board", open);
    btn.setAttribute("aria-pressed", open ? "true" : "false");
    btn.textContent = open ? "Back to video" : "Whiteboard";
  });
}

function renderLiveRoom() {
  const root = document.getElementById("liveRoom");
  if (!root) return;
  const qs = new URLSearchParams(location.search);
  const type = qs.get("type") === "call" ? "call" : "live";
  const id = qs.get("id");
  const user = getUser();
  const staff = getStaffSession();

  if (type === "call") {
    const session = typeof callRequests === "function" ? callRequests().find((c) => c.id === id) : null;
    if (!session) {
      root.innerHTML = `<div class="empty"><h3>Call not found</h3><a class="btn btn-primary" href="/live#call" style="margin-top:12px">Book a 1:1</a></div>`;
      return;
    }
    const isHost = staff && (staff.email === session.mentorEmail || staff.name === session.mentor);
    const isGuest = user && user.email === session.email;
    document.title = `${session.topic} | 1:1 | ${BRAND}`;
    const canJoin = session.status === "approved" && (isHost || isGuest);
    root.innerHTML = liveMeetShellHTML({
      status: session.status === "approved" ? "live" : "scheduled",
      statusLabel: (session.status || "pending").toUpperCase(),
      title: session.topic,
      sub: `${session.date} ${session.time || ""} • ${session.mentor || "Mentor"}`,
      backHref: isHost ? "/control" : "/live#call",
      boardId: "call-" + session.id,
      hostDock: isHost ? liveHostDockHTML() : "",
      mount: canJoin
        ? `<div class="live-cam">Connecting 1:1 room…</div>`
        : `<div class="live-cam">${session.status === "pending" ? "Waiting for mentor approval" : "This 1:1 is private to the booked student and mentor"}</div>`,
      actions: !canJoin
        ? `${!user ? `<button class="btn btn-primary" data-open="loginModal">Login to join</button>` : ""}`
        : ""
    });
    bindLiveMeetChrome();
    if (isHost) bindLiveHostDock("call", session.id);
    if (canJoin) {
      mountHmsFrame(document.getElementById("hmsMount"), {
        kind: "call",
        id: session.id,
        title: session.topic,
        duration: "60 min",
        asHost: isHost,
        userName: (isHost ? (staff.name || session.mentor) : (user && user.name)) || "Guest"
      });
    }
    return;
  }

  let session = allWebinars().find((w) => w.id === id);
  if (!session) {
    const program = (typeof mentorProgramById === "function" ? mentorProgramById(id) : null)
      || allMentorPrograms().find((x) => x.id === id);
    if (program) {
      ensureMentorLive(program);
      const liveIdx = mentorLessonsFor(program.id).findIndex((l) => (l.mode || "live") === "live" && l.status === "live");
      if (liveIdx >= 0) {
        const lesson = mentorLessonsFor(program.id)[liveIdx];
        ensureMentorSessionLive(program, lesson, liveIdx);
        session = allWebinars().find((w) => w.id === mentorSessionLiveId(program, lesson, liveIdx));
      } else {
        session = allWebinars().find((w) => w.id === program.id);
      }
    }
  }
  if (!session) {
    root.innerHTML = `<div class="empty"><h3>Class not found</h3><a class="btn btn-primary" href="/live" style="margin-top:12px">All live classes</a></div>`;
    return;
  }
  const live = session;
  const isHost = typeof isWebinarHost === "function" ? isWebinarHost(live) : (staff && staff.email === live.hostEmail);
  const regs = readList(REGS_KEY).filter((r) => r.id === live.id || r.id === live.mentorId);
  const programId = live.mentorId || (allMentorPrograms().some((p) => p.id === live.id) ? live.id : "");
  const mentorOk = programId && user && typeof isMentorEnrolled === "function" && isMentorEnrolled(programId);
  const registered = (user && regs.some((r) => r.email === user.email)) || mentorOk;
  document.title = `${live.title} | Live | ${BRAND}`;
  const noun = liveKindOf(live) === "class" ? "class" : "webinar";
  const room = typeof webinarRoomState === "function" ? webinarRoomState(live) : (live.status || "scheduled");
  const showIntro = !isHost && registered && room === "scheduled";
  const canJoinHms = room !== "ended" && (isHost || (registered && room === "live"));

  const barActions = isHost
    ? `${room === "scheduled" ? `<button class="btn btn-primary" id="startLiveBtn">Go live</button>` : ""}
       ${room === "live" ? `<button class="btn btn-primary" id="endLiveBtn">End ${noun}</button>` : ""}`
    : "";
  const waitActions = !isHost && !canJoinHms
    ? `${!user ? `<button class="btn btn-primary" data-open="loginModal">Login to join</button>` : ""}
       ${user && !registered && room !== "ended" ? `<button class="btn btn-primary" data-register="${live.id}">Register & stay</button>` : ""}`
    : "";

  root.innerHTML = liveMeetShellHTML({
    status: room || "scheduled",
    statusLabel: (room || "scheduled").toUpperCase(),
    title: live.title,
    sub: `${live.when} • ${live.by}`,
    boardId: live.id,
    hostDock: isHost ? liveHostDockHTML() : "",
    backHref: live.mentorId
      ? (isHost ? `/control#mentor/${encodeURIComponent(live.mentorId)}/sessions` : mentorHref(live.mentorId))
      : (isHost ? `/control#webinar/${encodeURIComponent(live.id)}/session` : "/live"),
    mount: canJoinHms
      ? `<div class="live-cam">Connecting classroom…</div>`
      : showIntro
        ? introPlayerHTML(live.introUrl)
        : `<div class="live-cam">${room === "ended" ? "This class has ended" : "Register, then wait here. The teacher will start the class in this room."}</div>`,
    barActions,
    actions: waitActions
  });
  bindLiveMeetChrome();
  if (isHost) bindLiveHostDock(liveKindOf(live), live.id);

  if (canJoinHms) {
    const host = typeof AdminCore !== "undefined" && AdminCore.hostProfile
      ? AdminCore.hostProfile(live.hostEmail || staff?.email, live.by || staff?.name)
      : null;
    mountHmsFrame(document.getElementById("hmsMount"), {
      kind: liveKindOf(live),
      id: live.id,
      title: live.title,
      duration: live.duration,
      asHost: isHost,
      userName: (isHost ? (host?.name || staff?.name || live.by) : (user && user.name)) || "Guest"
    });
  }
  document.getElementById("startLiveBtn")?.addEventListener("click", () => {
    const staffNow = getStaffSession();
    const patch = { status: "live" };
    if (staffNow?.email && !live.hostEmail) patch.hostEmail = staffNow.email;
    updateLive(live.id, patch);
    if (live.mentorId && typeof setMentorLessons === "function") {
      const lessons = mentorLessonsFor(live.mentorId);
      const idx = Number.isInteger(live.sessionIndex) ? live.sessionIndex : lessons.findIndex((l) => (l.id || "") === live.id);
      if (idx >= 0 && lessons[idx]) {
        lessons[idx] = { ...lessons[idx], status: "live" };
        setMentorLessons(live.mentorId, lessons);
      }
    }
    toast(noun === "class" ? "Class is live · registered students can join now" : "Webinar is live · enrolled students can join now");
    renderLiveRoom();
  });
  document.getElementById("endLiveBtn")?.addEventListener("click", async () => {
    updateLive(live.id, { status: "ended" });
    if (live.mentorId && typeof setMentorLessons === "function") {
      const lessons = mentorLessonsFor(live.mentorId);
      const idx = Number.isInteger(live.sessionIndex) ? live.sessionIndex : lessons.findIndex((l) => (l.id || "") === live.id);
      if (idx >= 0 && lessons[idx]) {
        lessons[idx] = { ...lessons[idx], status: "ended" };
        setMentorLessons(live.mentorId, lessons);
      }
    }
    try {
      await fetch(hmsApiUrl("/api/live/end"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind: liveKindOf(live), id: live.id })
      });
    } catch {}
    toast(noun === "class" ? "Class ended · everyone is kicked from the room" : "Webinar ended · everyone is out of the room");
    renderLiveRoom();
  });
}

function applySignupGate() {
  const st = typeof platformSettings === "function" ? platformSettings() : { publicSignup: true, inviteOnly: false };
  const note = document.getElementById("signupNote");
  const wrap = document.getElementById("inviteFieldWrap");
  if (note) {
    if (!st.publicSignup && !st.inviteOnly) note.textContent = "Public registration is closed. Use an invite from admin.";
    else if (st.inviteOnly) note.textContent = "This classroom is invite-only. Enter a code from your admin.";
    else if (st.requireApproval) note.textContent = "New accounts wait for admin approval.";
    else note.textContent = "";
  }
  if (wrap && (st.inviteOnly || !st.publicSignup)) {
    const input = wrap.querySelector("input");
    if (input) input.required = true;
  }
  const pending = localStorage.getItem("tradeshalaPendingRef");
  const code = document.querySelector("#signupForm [name=code]");
  if (code && pending && !code.value) code.value = pending;
}

function renderCommunityPage() {
  if (!document.getElementById("tgList") && !document.getElementById("forumList")) return;
  location.replace("/courses");
}

function awardedCertFooterHTML(c, playable) {
  const u = getUser();
  const row = playable && u && typeof certFor === "function" ? certFor(u.email, c.id) : null;
  if (row) {
    return `<div class="cd-cert is-awarded">
      <span class="cd-cert-ico">${iconSvg("badge")}</span>
      <div>
        <b>Certificate ready</b>
        <p>Classroom complete</p>
      </div>
      <button type="button" class="btn btn-primary" data-cert-download="${c.id}">Download</button>
    </div>`;
  }
  return `<div class="cd-cert">
    <span class="cd-cert-ico">${iconSvg("badge")}</span>
    <div>
      <b>Earn a Certificate</b>
      <p>Finish every lesson and your Bizgarh certificate unlocks here.</p>
    </div>
  </div>`;
}

function renderCertAward(host, course, row) {
  if (!host || !course || !row) return;
  host.innerHTML = `
    <div class="cert-award">
      <div class="cert-award-copy">
        <span class="cert-award-pill">Classroom complete</span>
        <b>Your certificate is ready</b>
        <p>Finish line crossed. Download it for LinkedIn or print a copy for your desk.</p>
      </div>
      <div class="cert-award-actions">
        <button type="button" class="btn btn-primary" data-cert-download="${course.id}">Download certificate</button>
        <a class="btn btn-ghost" href="/certificate?course=${encodeURIComponent(course.id)}">View certificate</a>
      </div>
    </div>`;
  host.hidden = false;
}

function certRoundRect(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function drawBizgarhMark(ctx, cx, cy, size) {
  const s = size / 48;
  ctx.save();
  ctx.translate(cx - 24 * s, cy - 24 * s);
  ctx.scale(s, s);
  const g = ctx.createLinearGradient(8, 40, 38, 8);
  g.addColorStop(0, "#4F46E5");
  g.addColorStop(0.46, "#7C3AED");
  g.addColorStop(1, "#E11D74");
  ctx.beginPath();
  ctx.arc(23, 25.4, 20.35, 0, Math.PI * 2);
  ctx.strokeStyle = g;
  ctx.lineWidth = 1.75;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(23, 25.4, 16.55, 0, Math.PI * 2);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,.22)";
  ctx.beginPath();
  ctx.ellipse(18.4, 20, 8.4, 5.8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(23, 25.4, 15.45, 0, Math.PI * 2);
  ctx.strokeStyle = "rgba(255,255,255,.32)";
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = "#fff";
  ctx.fill(new Path2D("M14.35 35.05V21.15C14.35 15.2 18.15 11.85 23 11.85S31.65 15.2 31.65 21.15v13.9h-4.05V22.85c0-2.85-2-4.95-4.6-4.95s-4.6 2.1-4.6 4.95v12.2h-4.05Z"));
  ctx.strokeStyle = "#fff";
  ctx.lineWidth = 2;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(18.9, 30.35);
  ctx.lineTo(21.95, 25.15);
  ctx.lineTo(24.85, 27.2);
  ctx.lineTo(28.85, 19.55);
  ctx.stroke();
  ctx.fillStyle = "#fff";
  ctx.beginPath();
  ctx.moveTo(27.55, 18.05);
  ctx.lineTo(31.35, 17.35);
  ctx.lineTo(29.55, 21.45);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.arc(36.35, 9.85, 3.55, 0, Math.PI * 2);
  ctx.fillStyle = "#fff";
  ctx.fill();
  ctx.beginPath();
  ctx.arc(36.35, 9.85, 2.55, 0, Math.PI * 2);
  ctx.fillStyle = "#E11D74";
  ctx.fill();
  ctx.beginPath();
  ctx.arc(36.35, 9.85, 1.05, 0, Math.PI * 2);
  ctx.fillStyle = "#fff";
  ctx.fill();
  ctx.restore();
}

function fitCertText(ctx, text, maxW, maxSize, minSize, font) {
  let size = maxSize;
  ctx.font = font.replace("SIZE", size);
  while (size > minSize && ctx.measureText(text).width > maxW) {
    size -= 2;
    ctx.font = font.replace("SIZE", size);
  }
  return size;
}

function ensureCertFonts() {
  /* Faces live in css/fonts.css — do not hit fonts.googleapis.com */
  const ready = document.fonts?.ready ? document.fonts.ready.catch(() => {}) : Promise.resolve();
  return ready.then(() => Promise.all([
    document.fonts?.load("80px Great Vibes").catch(() => {}),
    document.fonts?.load("700 72px 'Playfair Display'").catch(() => {}),
    document.fonts?.load("italic 700 28px 'Playfair Display'").catch(() => {})
  ]));
}

function fillTracked(ctx, text, cx, y, tracking) {
  const prev = ctx.textAlign;
  ctx.textAlign = "left";
  const chars = Array.from(text);
  const widths = chars.map((ch) => ctx.measureText(ch).width);
  const total = widths.reduce((a, b) => a + b, 0) + tracking * Math.max(0, chars.length - 1);
  let x = cx - total / 2;
  chars.forEach((ch, i) => {
    ctx.fillText(ch, x, y);
    x += widths[i] + tracking;
  });
  ctx.textAlign = prev;
}

function wrapCertLines(ctx, text, maxW) {
  const words = String(text).split(/\s+/);
  const lines = [];
  let line = "";
  words.forEach((word) => {
    const next = line ? line + " " + word : word;
    if (ctx.measureText(next).width > maxW && line) {
      lines.push(line);
      line = word;
    } else line = next;
  });
  if (line) lines.push(line);
  return lines;
}

function drawCertSeal(ctx, x, y, r) {
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  const spikes = 20;
  for (let i = 0; i <= spikes; i++) {
    const a = (i / spikes) * Math.PI * 2 - Math.PI / 2;
    const rad = i % 2 === 0 ? r : r * 0.78;
    const px = Math.cos(a) * rad;
    const py = Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  const g = ctx.createLinearGradient(-r, -r, r, r);
  g.addColorStop(0, "#4F46E5");
  g.addColorStop(0.5, "#7C3AED");
  g.addColorStop(1, "#E11D74");
  ctx.fillStyle = g;
  ctx.shadowColor = "rgba(79,70,229,.28)";
  ctx.shadowBlur = 18;
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.62, 0, Math.PI * 2);
  ctx.fillStyle = "#1e1b4b";
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.54, 0, Math.PI * 2);
  ctx.strokeStyle = "rgba(255,255,255,.35)";
  ctx.lineWidth = 1.4;
  ctx.stroke();
  drawBizgarhMark(ctx, 0, 2, r * 1.05);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(-18, r * 0.72);
  ctx.quadraticCurveTo(-28, r * 1.35, -8, r * 1.55);
  ctx.lineTo(4, r * 0.78);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(18, r * 0.72);
  ctx.quadraticCurveTo(30, r * 1.38, 10, r * 1.58);
  ctx.lineTo(-2, r * 0.78);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawCertCornerWaves(ctx, W, H, layer) {
  ctx.save();
  if (layer === "dark") {
    ctx.fillStyle = "#1e1b4b";
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(260, 0);
    ctx.bezierCurveTo(120, 12, 28, 80, 0, 210);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(W, H);
    ctx.lineTo(W - 260, H);
    ctx.bezierCurveTo(W - 120, H - 12, W - 28, H - 80, W, H - 210);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    return;
  }
  const ribbon = (flip) => {
    ctx.save();
    if (flip) {
      ctx.translate(W, H);
      ctx.rotate(Math.PI);
    }
    const g = ctx.createLinearGradient(0, 20, 520, 240);
    g.addColorStop(0, "rgba(225,29,116,.95)");
    g.addColorStop(0.45, "rgba(124,58,237,.92)");
    g.addColorStop(1, "rgba(79,70,229,.55)");
    ctx.strokeStyle = g;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    const paths = [
      [[16, 28], [190, 12, 340, 62, 470, 34], [580, 12, 640, 86, 500, 138]],
      [[6, 62], [160, 42, 280, 98, 430, 78], [560, 54, 630, 128, 470, 172]],
      [[36, 98], [180, 78, 310, 136, 430, 112]]
    ];
    const widths = [22, 11, 6];
    paths.forEach((p, i) => {
      ctx.lineWidth = widths[i];
      ctx.beginPath();
      ctx.moveTo(p[0][0], p[0][1]);
      p.slice(1).forEach((c) => ctx.bezierCurveTo(c[0], c[1], c[2], c[3], c[4], c[5]));
      ctx.stroke();
    });
    ctx.restore();
  };
  ribbon(false);
  ribbon(true);
  ctx.restore();
}

function auroraStroke(ctx, x1, y1, x2, y2) {
  const g = ctx.createLinearGradient(x1, y1, x2, y2);
  g.addColorStop(0, "#4F46E5");
  g.addColorStop(0.5, "#7C3AED");
  g.addColorStop(1, "#E11D74");
  return g;
}

function drawCertCrest(ctx, cx, cy, r) {
  const g = auroraStroke(ctx, cx - r, cy + r, cx + r, cy - r);
  ctx.save();
  ctx.strokeStyle = g;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = 1.15;
  ctx.beginPath();
  ctx.arc(cx, cy, r - 8, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = "#7C3AED";
  [0, Math.PI / 2, Math.PI, Math.PI * 1.5].forEach((a) => {
    ctx.beginPath();
    ctx.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 2.4, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.fillStyle = "#4F46E5";
  ctx.font = `700 ${Math.round(r * 0.92)}px 'Playfair Display', Georgia, serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("B", cx, cy + 1);
  ctx.restore();
}

function drawCertBackdrop(ctx, W, H) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(150, 96, 1300, 908);
  ctx.clip();

  ctx.globalAlpha = 0.1;
  drawBizgarhMark(ctx, W / 2, 560, 520);
  ctx.globalAlpha = 1;

  ctx.setLineDash([8, 12]);
  ctx.strokeStyle = "rgba(79,70,229,.18)";
  ctx.lineWidth = 1.7;
  ctx.beginPath();
  ctx.ellipse(W / 2, 560, 460, 268, -0.16, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = "rgba(124,58,237,.16)";
  ctx.beginPath();
  ctx.ellipse(W / 2, 560, 352, 198, 0.24, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.strokeStyle = "rgba(225,29,116,.14)";
  ctx.lineWidth = 1.35;
  ctx.beginPath();
  ctx.ellipse(W / 2, 560, 248, 132, -0.08, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = "rgba(79,70,229,.11)";
  ctx.beginPath();
  ctx.ellipse(390, 280, 168, 108, 0.55, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = "rgba(225,29,116,.11)";
  ctx.beginPath();
  ctx.ellipse(1210, 840, 188, 118, -0.38, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = auroraStroke(ctx, 220, 200, 1380, 900);
  ctx.globalAlpha = 0.22;
  ctx.lineWidth = 2.4;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(240, 740);
  ctx.bezierCurveTo(470, 610, 700, 880, 980, 690);
  ctx.bezierCurveTo(1160, 580, 1300, 800, 1400, 770);
  ctx.stroke();
  ctx.globalAlpha = 0.16;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(220, 320);
  ctx.bezierCurveTo(420, 180, 780, 260, 1120, 210);
  ctx.bezierCurveTo(1280, 180, 1360, 280, 1420, 250);
  ctx.stroke();
  ctx.globalAlpha = 1;

  const ornaments = [
    [210, 160],
    [1390, 160],
    [210, 940],
    [1390, 940]
  ];
  ornaments.forEach(([x, y]) => {
    ctx.strokeStyle = "rgba(124,58,237,.18)";
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(x - 16, y);
    ctx.lineTo(x, y - 16);
    ctx.lineTo(x + 16, y);
    ctx.lineTo(x, y + 16);
    ctx.closePath();
    ctx.stroke();
  });
  ctx.restore();
}

async function paintBizgarhCertificate(canvas, { row, course }) {
  await ensureCertFonts();
  const W = 1600;
  const H = 1100;
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  const name = String(row.name || "Learner");
  const title = String(course.title || "Classroom");
  const instructor = String(course.instructor || "Bizgarh");
  const when = new Date(row.at || Date.now()).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "long",
    year: "numeric"
  });
  const aurora = ctx.createLinearGradient(140, 90, 1460, 1010);
  aurora.addColorStop(0, "#4F46E5");
  aurora.addColorStop(0.46, "#7C3AED");
  aurora.addColorStop(1, "#E11D74");

  ctx.fillStyle = "#fbf7f1";
  ctx.fillRect(0, 0, W, H);
  const washA = ctx.createRadialGradient(1280, 180, 40, 1280, 180, 520);
  washA.addColorStop(0, "rgba(79,70,229,.12)");
  washA.addColorStop(1, "rgba(79,70,229,0)");
  ctx.fillStyle = washA;
  ctx.fillRect(0, 0, W, H);
  const washB = ctx.createRadialGradient(280, 940, 20, 280, 940, 460);
  washB.addColorStop(0, "rgba(225,29,116,.12)");
  washB.addColorStop(1, "rgba(225,29,116,0)");
  ctx.fillStyle = washB;
  ctx.fillRect(0, 0, W, H);

  drawCertCornerWaves(ctx, W, H, "dark");
  drawCertCornerWaves(ctx, W, H, "ribbons");

  ctx.strokeStyle = aurora;
  ctx.lineWidth = 7;
  ctx.strokeRect(132, 78, 1336, 944);
  ctx.lineWidth = 2.2;
  ctx.strokeRect(150, 96, 1300, 908);

  drawCertBackdrop(ctx, W, H);

  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  drawBizgarhMark(ctx, 1396, 178, 86);

  ctx.fillStyle = "#4F46E5";
  ctx.font = "700 86px 'Playfair Display', Georgia, serif";
  fillTracked(ctx, "CERTIFICATE", W / 2, 268, 12);
  ctx.fillStyle = "#E11D74";
  ctx.font = "800 28px Nunito, Segoe UI, sans-serif";
  fillTracked(ctx, "OF COMPLETION", W / 2, 316, 12);

  ctx.fillStyle = "#7C3AED";
  ctx.font = "800 18px Nunito, Segoe UI, sans-serif";
  ctx.fillText("A classroom, not a tip desk", W / 2, 372);

  ctx.fillStyle = "#475569";
  ctx.font = "22px Nunito, Segoe UI, sans-serif";
  ctx.fillText("This certificate is proudly presented to", W / 2, 430);

  ctx.fillStyle = "#E11D74";
  const nameSize = fitCertText(ctx, name, 1080, 108, 56, "SIZEpx Great Vibes, 'Playfair Display', cursive");
  ctx.font = `${nameSize}px Great Vibes, 'Playfair Display', cursive`;
  ctx.fillText(name, W / 2, 548);

  ctx.strokeStyle = aurora;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(W / 2 - 280, 576);
  ctx.lineTo(W / 2 + 280, 576);
  ctx.stroke();
  ctx.fillStyle = "#7C3AED";
  ctx.beginPath();
  ctx.arc(W / 2 - 280, 576, 4.5, 0, Math.PI * 2);
  ctx.arc(W / 2 + 280, 576, 4.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#4F46E5";
  const titleSize = fitCertText(ctx, title, 1100, 42, 28, "800 SIZEpx Nunito, Segoe UI, sans-serif");
  ctx.font = `800 ${titleSize}px Nunito, Segoe UI, sans-serif`;
  ctx.fillText(title, W / 2, 648);

  ctx.fillStyle = "#334155";
  ctx.font = "22px Nunito, Segoe UI, sans-serif";
  ctx.fillText("taught by " + instructor + "  ·  " + when, W / 2, 702);

  ctx.fillStyle = "#7C3AED";
  ctx.font = "52px Great Vibes, 'Playfair Display', cursive";
  ctx.fillText(instructor, W / 2, 790);

  ctx.strokeStyle = aurora;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(W / 2 - 110, 808);
  ctx.lineTo(W / 2 + 110, 808);
  ctx.stroke();

  ctx.fillStyle = "#1e1b4b";
  ctx.font = "800 18px Nunito, Segoe UI, sans-serif";
  fillTracked(ctx, "BIZGARH MEDIA VENTURES", W / 2, 848, 6);
  ctx.fillStyle = "#E11D74";
  ctx.font = "700 16px Nunito, Segoe UI, sans-serif";
  ctx.fillText("Classroom instructor", W / 2, 878);

  ctx.fillStyle = "#7C3AED";
  ctx.font = "700 15px Nunito, Segoe UI, sans-serif";
  ctx.fillText("bizgarh.com   ·   desk@bizgarh.com", W / 2, 980);
}

async function downloadBizgarhCertificate(row, course) {
  const canvas = document.createElement("canvas");
  await paintBizgarhCertificate(canvas, { row, course });
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!blob) return;
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `Bizgarh-Certificate-${course.id}.png`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1500);
  toast("Certificate downloaded");
}

async function renderCertificatePage() {
  const root = document.getElementById("certRoot");
  if (!root) return;
  const q = new URLSearchParams(location.search);
  const courseId = q.get("course");
  const email = q.get("email") || getUser()?.email;
  const course = allCourses().find((c) => c.id === courseId);
  const row = typeof certs === "function" ? certs().find((c) => c.courseId === courseId && c.email === email) : null;
  if (!course || !row) {
    root.innerHTML = `<div class="empty"><h3>Certificate not issued yet</h3><p class="muted">Finish every lesson in the classroom and it appears here.</p><a class="btn btn-primary" href="/learning" style="margin-top:12px">My learning</a></div>${faqSectionHTML(FAQ_SETS.cert)}`;
    bindFaqs(root);
    return;
  }
  document.title = `Certificate · ${course.title} | ${BRAND}`;
  root.innerHTML = `
    <div class="cert-stage">
      <p class="cert-stage-kicker">Certificate of completion</p>
      <h1 class="cert-stage-title">Your classroom certificate</h1>
      <canvas class="biz-cert-canvas" id="bizCertCanvas" aria-label="Certificate of completion"></canvas>
      <div class="cert-actions">
        <button type="button" class="btn btn-primary" data-cert-download="${course.id}">Download PNG</button>
        <button type="button" class="btn btn-ghost" id="certPrintBtn">Print / PDF</button>
      </div>
    </div>`;
  await paintBizgarhCertificate(document.getElementById("bizCertCanvas"), { row, course });
  document.getElementById("certPrintBtn")?.addEventListener("click", () => {
    const canvas = document.getElementById("bizCertCanvas");
    const win = window.open("", "_blank");
    if (!win) {
      window.print();
      return;
    }
    win.document.write(`<!DOCTYPE html><title>Certificate</title><img src="${canvas.toDataURL("image/png")}" style="width:100%;display:block">`);
    win.document.close();
    win.focus();
    win.print();
  });
  root.insertAdjacentHTML("beforeend", faqSectionHTML(FAQ_SETS.cert));
  bindFaqs(root);
}

/**
 * Public demo learner/purchase seeds removed — Control Overview + Analytics
 * must not be inflated by sample students/orders. Real signups + Razorpay only.
 */
function ensurePublicDemoUsers() {
  try { localStorage.setItem("tradeshalaPublicPurchaseSeed", "1"); } catch { /* ignore */ }
}

function ensurePublicDemoPurchases() {
  try { localStorage.setItem("tradeshalaPublicPurchaseSeed", "1"); } catch { /* ignore */ }
}

function readCommerceList(key) {
  try { return JSON.parse(localStorage.getItem(key) || "[]"); } catch { return []; }
}

function purchaseRowsFor(email) {
  const mail = String(email || "").toLowerCase();
  const buys = readList(ALL_ENROLL_KEY).filter((e) => String(e.email || "").toLowerCase() === mail);
  const mine = typeof ownedCourses === "function" ? ownedCourses(email) : [];
  const base = buys.length
    ? buys
    : mine.map((x) => ({ courseId: x.c.id, at: "", email, name: "" }));
  const orders = readCommerceList("tradeshalaOrders");
  const pays = readCommerceList("tradeshalaPayments");
  return base.map((b, i) => {
    const c = allCourses().find((x) => x.id === b.courseId);
    const order = orders.find((o) => String(o.email || "").toLowerCase() === mail && o.courseId === b.courseId && String(o.status || "").toUpperCase() !== "REFUNDED")
      || orders.find((o) => String(o.email || "").toLowerCase() === mail && o.courseId === b.courseId);
    const pay = order
      ? pays.find((p) => p.orderId === order.id)
      : null;
    const amount = order
      ? Number(order.net != null ? order.net : order.amount || 0)
      : Number(c?.price || 0);
    const at = order?.at || b.at || "";
    const tx = order?.tx || pay?.tx || "";
    const method = pay?.method || order?.method || "";
    const status = order?.status || (at || amount ? "PAID" : "—");
    return {
      key: (b.courseId || "row") + "|" + (at || i),
      courseId: b.courseId,
      title: c?.title || b.courseId,
      amount,
      at,
      tx,
      orderId: order?.id || "",
      status,
      method: method ? String(method).toUpperCase() : ""
    };
  });
}

function purchaseDetailHTML(row) {
  const when = row.at ? new Date(row.at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }) : "—";
  const amt = Number.isFinite(row.amount) ? "₹" + Number(row.amount).toLocaleString("en-IN") : "—";
  const core = [
    ["Item", row.title || "—"],
    ["Transaction ID", row.tx || "—"],
    ["Date of purchase", when],
    ["Amount", amt],
    ["Status", row.status || "—"]
  ];
  if (row.orderId) core.splice(2, 0, ["Order ID", row.orderId]);
  if (row.method) core.push(["Payment method", row.method]);
  return `<dl class="purchase-detail-grid">${core.map(([k, v]) => `<div><dt>${escapeHtml(k)}</dt><dd>${escapeHtml(String(v))}</dd></div>`).join("")}</dl>
    <a class="purchase-open-link" href="/course?id=${encodeURIComponent(row.courseId)}">Open classroom ›</a>`;
}

async function startPublicBoot() {
  const adminPage = isAdminPage();
  // Immediately sync any legacy local-only password accounts to server KV (non-blocking, keepalive)
  // so Android/desktop accounts are available cross-device without waiting for catalog fetches.
  try { maybeMigrateLocalPasswordAccount(); } catch { /* ignore */ }
  if (!adminPage) pingCreatorDigest();
  stripHtmlUrl();
  const ref = new URLSearchParams(location.search).get("ref");
  if (ref) {
    safeStorageSet("tradeshalaPendingRef", ref);
    if (typeof AdminCore !== "undefined") AdminCore.trackRefClick(ref);
    else {
      try {
        const clicks = JSON.parse(localStorage.getItem("tradeshalaRefClicks") || "[]");
        clicks.push({ code: ref, at: new Date().toISOString() });
        localStorage.setItem("tradeshalaRefClicks", JSON.stringify(clicks.slice(-2000)));
      } catch { /* ignore */ }
    }
  }
  // Storage can throw (cookies/site data blocked, private mode quotas) — never stop boot for it.
  try { if (typeof seedLms === "function") seedLms(); } catch { /* ignore */ }
  try { ensurePublicDemoUsers(); } catch { /* ignore */ }
  // Shared KV catalog: public + control both hydrate before painting courses.
  // The four reads are independent, so fetch them together (was ~3s back-to-back on mobile).
  // Control / Creator keep the old order: staff hydrate (ensureRehanCreator) and catalog
  // hydrate both write course owners there.
  const settle = (fn) => Promise.resolve().then(fn).catch(() => { /* seed / local fallback */ });
  const catalogReads = [hydrateCatalogFromRemote, hydrateInstructorsFromRemote, hydrateStaffFromRemote, hydrateWebinarsFromRemote];
  if (adminPage) {
    for (const fn of catalogReads) await settle(fn);
  } else {
    await Promise.all(catalogReads.map(settle));
  }
  try { bindControlSyncFlush(); } catch { /* ignore */ }
  // Grant-all enrolls (bizgarh@gmail.com → every public + Control catalog course).
  try { if (typeof ensureCourseAccessGrants === "function") ensureCourseAccessGrants(); } catch { /* ignore */ }
  // Cross-device My Courses (this login's enrolls) + public learner counts — also independent.
  await Promise.all([
    settle(hydrateMyEnrollsFromRemote),
    settle(hydrateLearnerCountsFromRemote),
    settle(hydrateMyProgressFromRemote)
  ]);
  try {
    window.addEventListener("bizgarh:learner-counts", () => {
      try {
        if (document.getElementById("courseDetail") && !document.getElementById("drmStage") && typeof renderCoursePage === "function") {
          renderCoursePage();
        }
      } catch { /* ignore */ }
      try {
        const track = document.getElementById("courseTrack");
        if (track && typeof renderCourses === "function") {
          const on = document.querySelector(".tabs .tab.on,[data-filter].on");
          renderCourses("#courseTrack", on?.dataset?.filter || "trending");
        }
      } catch { /* ignore */ }
      try {
        if (document.getElementById("allCoursesGrid") && typeof renderCourses === "function") {
          renderCourses("#allCoursesGrid", "all", true, "");
        }
      } catch { /* ignore */ }
    });
  } catch { /* ignore */ }

  const mountH = document.getElementById("site-header");
  const mountF = document.getElementById("site-footer");
  ensureBrandFont();
  if (isLiveRoomPage()) {
    document.body.classList.add("live-room-page");
    if (!document.getElementById("loginModal")) document.body.insertAdjacentHTML("beforeend", authOverlaysHTML());
  } else {
    if (mountH) mountH.innerHTML = headerHTML();
    if (mountF) mountF.innerHTML = footerHTML();
  }
  window.BizgarhLoader?.done?.();
  if (adminPage) {
    const bootQ = new URLSearchParams(location.search);
    if (bootQ.get("oauth_ticket") || bootQ.get("oauth_error")) await consumeOAuth();
    return;
  }
  bindChrome();
  syncNotesFromAccount();
  paintNoteBell(false);
  applySignupGate();
  try { promptReloginIfNeeded(); } catch { /* ignore */ }
  const bootQ = new URLSearchParams(location.search);
  if (bootQ.get("oauth_ticket") || bootQ.get("oauth_error")) await consumeOAuth();
  else restoreOAuthSession();

  const typedEl = document.getElementById("typed");
  if (typedEl) {
    const words = [
      "Nifty",
      "Bank Nifty",
      "Sensex",
      "Options Trading",
      "Option Selling",
      "Option Buying",
      "Index Options",
      "Credit Spreads",
      "Expiry Day Setups",
      "Intraday Trading",
      "Swing Trading",
      "Price Action",
      "Technical Analysis",
      "Candlestick Charts",
      "Support & Resistance",
      "VWAP Setups",
      "Futures Trading",
      "F&O Hedging",
      "Forex Trading",
      "Currency Pairs",
      "Gold Trading",
      "Silver Trading",
      "Crude Oil",
      "Commodities",
      "MCX Commodities",
      "Crypto Markets",
      "Mutual Funds",
      "SIP Investing",
      "ETF Investing",
      "Portfolio Building",
      "Long-term Investing",
      "Risk Management",
      "Market Psychology",
      "Stock Market"
    ];
    let wi = 0;
    // Phone: the word sits on one line, so long ones ("Support & Resistance") shrink to fit.
    const fitTyped = () => {
      typedEl.style.fontSize = "";
      if (!window.matchMedia("(max-width: 640px)").matches) return;
      const room = typedEl.clientWidth;
      const range = document.createRange();
      range.selectNodeContents(typedEl);
      const need = range.getBoundingClientRect().width;
      if (room > 0 && need > room) {
        typedEl.style.fontSize = (parseFloat(getComputedStyle(typedEl).fontSize) * room / need * 0.97).toFixed(1) + "px";
      }
    };
    fitTyped();
    window.addEventListener("resize", fitTyped, { passive: true });
    const swap = () => {
      typedEl.classList.remove("in");
      typedEl.classList.add("out");
      setTimeout(() => {
        wi = (wi + 1) % words.length;
        typedEl.textContent = words[wi];
        fitTyped();
        typedEl.classList.remove("out");
        typedEl.classList.add("in");
      }, 420);
    };
    setInterval(swap, 3200);
  }
  const dust = document.getElementById("heroDust");
  if (dust) {
    dust.innerHTML = Array.from({ length: 28 }, (_, i) =>
      `<span style="--x:${6 + (i * 3.4) % 88}%;--y:${12 + (i * 13) % 70}%;--d:${(i * 0.22).toFixed(1)}s;--s:${0.4 + (i % 6) * 0.16}"></span>`
    ).join("");
  }
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!reduceMotion) {
    document.querySelectorAll("[data-count]").forEach((el) => {
      const target = parseFloat(el.dataset.count);
      const suffix = el.dataset.suffix || "";
      const decimals = parseInt(el.dataset.decimals || "0", 10);
      const start = performance.now();
      const duration = 1400;
      const tick = (now) => {
        const t = Math.min(1, (now - start) / duration);
        const eased = 1 - Math.pow(1 - t, 3);
        const val = target * eased;
        const shown = decimals ? val.toFixed(decimals) : Math.round(val).toLocaleString("en-IN");
        el.textContent = shown + suffix;
        if (t < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
  }
  const trustRow = document.querySelector(".trust-row");
  if (trustRow) {
    const runTrust = () => {
      trustRow.classList.add("is-in");
      if (reduceMotion) return;
      trustRow.querySelectorAll("[data-trust-n]").forEach((el) => {
        const target = parseFloat(el.dataset.trustN);
        const suffix = el.dataset.suffix || "";
        const start = performance.now();
        const tick = (now) => {
          const t = Math.min(1, (now - start) / 1400);
          const eased = 1 - Math.pow(1 - t, 3);
          el.textContent = Math.round(target * eased).toLocaleString("en-IN") + suffix;
          if (t < 1) requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      });
    };
    if ("IntersectionObserver" in window) {
      const tio = new IntersectionObserver((entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        runTrust();
        tio.disconnect();
      }, { threshold: 0.35 });
      tio.observe(trustRow);
    } else runTrust();
  }

  if ("IntersectionObserver" in window) {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => { if (e.isIntersecting) e.target.classList.add("in"); });
    }, { threshold: 0.12 });
    document.querySelectorAll(".reveal").forEach((el) => io.observe(el));
  } else {
    document.querySelectorAll(".reveal").forEach((el) => { el.style.opacity = 1; el.style.transform = "none"; });
  }

  if (document.getElementById("courseTrack")) renderCourses("#courseTrack", "trending");
  if (document.getElementById("strategyTrack")) renderCourses("#strategyTrack", "strategy");

  document.querySelectorAll(".tab").forEach((tab) => {
    tab.addEventListener("click", () => {
      document.querySelectorAll(".tab").forEach((t) => t.classList.remove("active"));
      tab.classList.add("active");
      renderCourses("#courseTrack", tab.dataset.filter);
    });
  });

  document.querySelectorAll("[data-carousel]").forEach((wrap) => {
    const track = wrap.querySelector(".track");
    wrap.querySelector(".prev")?.addEventListener("click", () => track.scrollBy({ left: -300, behavior: "smooth" }));
    wrap.querySelector(".next")?.addEventListener("click", () => track.scrollBy({ left: 300, behavior: "smooth" }));
  });
  bindSlideFades(document);

  try {
    seedLiveClasses();
    renderHomeExtras();
    bindCourseLibrary();
    bindExploreTiles();
    renderHomeReviews();
    renderReviewsPage();
    consumePendingBuy();
    renderCoursePage();
    window.__bizgarhPublicBooted = true;
    if (sessionStorage.getItem("tradeshalaScrollPlayer")) {
      sessionStorage.removeItem("tradeshalaScrollPlayer");
      document.getElementById("learnRoot")?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
    renderDashboard();
    renderMyLearning();
    renderAccountPage();
    window.addEventListener("hashchange", () => {
      renderMyLearning();
      renderAccountPage();
    });
    renderLive();
    renderWebinarPage();
    consumePendingWebinar();
    renderMentorListing();
    renderMentorProgramPage();
    consumePendingMentor();
    consumePendingMentorCall();
    consumePendingInstructorCall();
    consumePendingReview();
    consumePendingCallForm();
    renderInstructorListing();
    renderInstructorPage();
    ensureReviewsData().then(() => {
      const host = document.getElementById("deskReviews");
      if (host) refreshDeskReviews(host.dataset.reviewBlock, host.dataset.reviewTarget);
      if (document.getElementById("instructorRoot")) renderInstructorPage();
    });
    renderLiveRoom();
    renderCommunityPage();
    renderCertificatePage();
    mountStaticFaqs();
    bindHelpFaqSearch();
  } finally {
    window.BizgarhLoader?.done?.();
  }

  document.body.addEventListener("click", (e) => {
    const hostStart = e.target.closest("[data-wb-host-start]");
    if (hostStart) {
      startWebinarAsHost(hostStart.dataset.wbHostStart);
      return;
    }
    const hostEnd = e.target.closest("[data-wb-host-end]");
    if (hostEnd) {
      endWebinarAsHost(hostEnd.dataset.wbHostEnd).then(() => {
        if (document.getElementById("webinarRoot")) renderWebinarPage();
        if (document.getElementById("liveRoom")) renderLiveRoom();
        if (document.getElementById("liveCatalog")) renderLive();
      });
      return;
    }
    const reg = e.target.closest("[data-register]");
    if (reg) registerForWebinar(reg.dataset.register);
    const men = e.target.closest("[data-mentor-enroll]");
    if (men) enrollMentorProgram(men.dataset.mentorEnroll);
    const call = e.target.closest("[data-mentor-call]");
    if (call) requestMentorCallback(call.dataset.mentorCall);
    const icall = e.target.closest("[data-instructor-call]");
    if (icall) requestInstructorCallback(icall.dataset.instructorCall);
  });

  (function bindContactForm() {
    const form = document.getElementById("contactForm");
    if (!form) return;

    const MAX_FILES = 5;
    const MAX_IMAGE_DOC_BYTES = 10 * 1024 * 1024;
    const MAX_VIDEO_BYTES = 15 * 1024 * 1024;
    const MAX_TOTAL_BYTES = 25 * 1024 * 1024;
    const ALLOWED_EXTS = new Set([
      "jpg", "jpeg", "png", "webp", "gif", "heic", "heif", "avif",
      "mp4", "webm", "mov", "3gp", "m4v",
      "pdf", "doc", "docx", "txt", "csv", "xls", "xlsx"
    ]);
    const BLOCKED_EXTS = new Set(["html", "htm", "svg", "svgz", "js", "mjs", "cjs", "exe", "sh", "bat", "cmd", "php"]);
    const VIDEO_EXTS = new Set(["mp4", "webm", "mov", "3gp", "m4v"]);
    const IMAGE_EXTS = new Set(["jpg", "jpeg", "png", "webp", "gif", "heic", "heif", "avif"]);

    const fileInput = document.getElementById("contactFiles");
    const attachBtn = document.getElementById("contactAttachBtn");
    const attachHint = document.getElementById("contactAttachHint");
    const attachErr = document.getElementById("contactAttachErr");
    const fileListEl = document.getElementById("contactFileList");
    const composer = document.getElementById("contactComposer");
    const msgEl = document.getElementById("contactMsg");
    const submitBtn = document.getElementById("contactSubmitBtn") || form.querySelector("button[type='submit'], button:not([type])");

    /** @type {Array<{ id: string, file: File, kind: string, ext: string, previewUrl: string }>} */
    let selectedFiles = [];

    function fileExt(name) {
      const s = String(name || "").trim();
      const dot = s.lastIndexOf(".");
      if (dot < 1 || dot === s.length - 1) return "";
      return s.slice(dot + 1).toLowerCase().replace(/[^a-z0-9]/g, "");
    }

    function classifyClientFile(file) {
      const ext = fileExt(file.name);
      const mime = String(file.type || "").toLowerCase();
      if (ext && BLOCKED_EXTS.has(ext)) {
        return { ok: false, error: `${file.name}: unsupported file type.` };
      }
      const isImage = (mime.startsWith("image/") && !mime.includes("svg")) || IMAGE_EXTS.has(ext);
      const isVideo = mime.startsWith("video/") || VIDEO_EXTS.has(ext);
      const isAllowedDoc = ALLOWED_EXTS.has(ext)
        || mime === "application/pdf"
        || mime === "text/plain"
        || mime === "text/csv"
        || mime === "application/msword"
        || mime === "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        || mime === "application/vnd.ms-excel"
        || mime === "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
      if (!isImage && !isVideo && !isAllowedDoc) {
        return { ok: false, error: `${file.name}: unsupported file type. Use images, videos, PDF, or docs.` };
      }
      const kind = isImage ? "image" : isVideo ? "video" : "doc";
      const maxBytes = kind === "video" ? MAX_VIDEO_BYTES : MAX_IMAGE_DOC_BYTES;
      if (file.size > maxBytes) {
        const capMb = Math.round(maxBytes / (1024 * 1024));
        return { ok: false, error: `${file.name} is too large (max ${capMb} MB for ${kind === "video" ? "videos" : "images & docs"}).` };
      }
      return { ok: true, kind, ext: ext || (kind === "image" ? "img" : kind === "video" ? "vid" : "file") };
    }

    function setAttachError(text) {
      if (!attachErr) return;
      attachErr.textContent = text || "";
      attachErr.hidden = !text;
    }

    function setFormMessage(text, isErr) {
      if (!msgEl) return;
      msgEl.textContent = text || "";
      msgEl.classList.toggle("is-error", !!isErr);
    }

    function totalSelectedBytes() {
      return selectedFiles.reduce((sum, item) => sum + (item.file?.size || 0), 0);
    }

    function revokeAllPreviews() {
      selectedFiles.forEach((item) => {
        if (item.previewUrl) {
          try { URL.revokeObjectURL(item.previewUrl); } catch { /* ignore */ }
        }
      });
    }

    function renderFileList() {
      if (attachBtn) attachBtn.disabled = selectedFiles.length >= MAX_FILES;
      if (attachHint) {
        attachHint.textContent = selectedFiles.length
          ? `${selectedFiles.length}/${MAX_FILES} attached (${formatSupportBytes(totalSelectedBytes())} / 25 MB)`
          : "Images, videos, PDF or docs · max 5 files (10 MB each, videos 15 MB)";
      }
      if (!fileListEl) return;
      if (!selectedFiles.length) {
        fileListEl.innerHTML = "";
        fileListEl.hidden = true;
        return;
      }
      fileListEl.hidden = false;
      fileListEl.innerHTML = selectedFiles.map((item) => {
        let thumbHtml = `<span class="contact-file-badge">${escapeHtml((item.ext || "FILE").slice(0, 4).toUpperCase())}</span>`;
        if (item.kind === "image" && item.previewUrl) {
          thumbHtml = `<img src="${escapeHtml(item.previewUrl)}" alt="">`;
        } else if (item.kind === "video" && item.previewUrl) {
          thumbHtml = `<video src="${escapeHtml(item.previewUrl)}" muted playsinline preload="metadata"></video><span class="contact-file-play" aria-hidden="true">▶</span>`;
        }
        return `<li class="contact-file-item">
          <div class="contact-file-thumb">${thumbHtml}</div>
          <div class="contact-file-meta">
            <span class="contact-file-name" title="${escapeHtml(item.file.name)}">${escapeHtml(item.file.name)}</span>
            <span class="contact-file-size">${escapeHtml(formatSupportBytes(item.file.size))}</span>
          </div>
          <button type="button" class="contact-file-remove" data-remove-att="${escapeHtml(item.id)}" aria-label="Remove ${escapeHtml(item.file.name)}">&times;</button>
        </li>`;
      }).join("");
    }

    function addFiles(fileList) {
      const incoming = Array.from(fileList || []).filter(Boolean);
      if (!incoming.length) return;
      const errors = [];
      let curBytes = totalSelectedBytes();

      for (const file of incoming) {
        if (selectedFiles.length >= MAX_FILES) {
          errors.push(`You can attach up to ${MAX_FILES} files per message.`);
          break;
        }
        const isDup = selectedFiles.some(
          (x) => x.file.name === file.name && x.file.size === file.size && x.file.lastModified === file.lastModified
        );
        if (isDup) continue;

        const cls = classifyClientFile(file);
        if (!cls.ok) {
          errors.push(cls.error);
          continue;
        }
        if (curBytes + file.size > MAX_TOTAL_BYTES) {
          errors.push(`Total attachments cannot exceed 25 MB (${file.name} skipped).`);
          continue;
        }
        curBytes += file.size;
        const previewUrl = (cls.kind === "image" || cls.kind === "video") ? URL.createObjectURL(file) : "";
        selectedFiles.push({
          id: "f-" + Date.now() + "-" + Math.random().toString(36).slice(2, 7),
          file,
          kind: cls.kind,
          ext: cls.ext,
          previewUrl
        });
      }

      setAttachError(errors[0] || "");
      renderFileList();
    }

    function clearFiles() {
      revokeAllPreviews();
      selectedFiles = [];
      if (fileInput) fileInput.value = "";
      setAttachError("");
      renderFileList();
    }

    const BZC = window.BZ_COUNTRIES;
    const waInput = form.whatsapp;
    const ccWrap = document.getElementById("contactCc");
    const ccBtn = document.getElementById("contactCcBtn");
    const ccPanel = document.getElementById("contactCcPanel");
    const ccSearch = document.getElementById("contactCcSearch");
    const ccList = document.getElementById("contactCcList");
    let waCountry = BZC ? BZC.byIso("IN") : null;

    function setCountry(c) {
      if (!c || !ccBtn) return;
      waCountry = c;
      ccBtn.querySelector(".wa-cc-flag").textContent = BZC.flag(c.iso);
      ccBtn.querySelector(".wa-cc-dial").textContent = "+" + c.dial;
      ccBtn.setAttribute("aria-label", "Country code: " + c.name + " +" + c.dial);
    }

    function renderCountryList(q) {
      if (!ccList || !BZC) return;
      const term = String(q || "").trim().toLowerCase().replace(/^\+/, "");
      const rows = BZC.sorted.filter((c) => !term
        || c.name.toLowerCase().includes(term)
        || c.iso.toLowerCase() === term
        || c.dial.indexOf(term) === 0);
      ccList.innerHTML = rows.length ? rows.map((c) => (
        '<li role="option" tabindex="-1" data-iso="' + c.iso + '"' + (waCountry && c.iso === waCountry.iso ? ' aria-selected="true"' : "") + ">"
        + '<span class="wa-cc-flag" aria-hidden="true">' + BZC.flag(c.iso) + "</span>"
        + '<span class="wa-cc-name">' + escapeHtml(c.name) + "</span>"
        + '<span class="wa-cc-code">+' + c.dial + "</span></li>"
      )).join("") : '<li class="wa-cc-empty">No match</li>';
    }

    function closeCountryPanel(refocus) {
      if (!ccPanel || ccPanel.hidden) return;
      ccPanel.hidden = true;
      ccBtn.setAttribute("aria-expanded", "false");
      if (refocus) ccBtn.focus();
    }

    function openCountryPanel() {
      if (!ccPanel) return;
      ccPanel.hidden = false;
      ccBtn.setAttribute("aria-expanded", "true");
      ccSearch.value = "";
      renderCountryList("");
      const sel = ccList.querySelector('[aria-selected="true"]');
      if (sel) ccList.scrollTop = Math.max(0, sel.offsetTop - 60);
      ccSearch.focus({ preventScroll: true });
      ccPanel.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }

    function pickCountry(iso) {
      const c = BZC.byIso(iso);
      if (!c) return;
      setCountry(c);
      closeCountryPanel(false);
      waInput.focus();
    }

    function absorbInternationalPrefix() {
      const v = String(waInput.value || "").trim();
      if (!/^(\+|00)/.test(v)) return;
      const digits = v.replace(/\D/g, "").replace(/^00/, "");
      const c = BZC.matchDial(digits);
      if (!c) return;
      setCountry(c);
      waInput.value = digits.slice(c.dial.length);
    }

    if (BZC && ccBtn && ccPanel) {
      ccBtn.addEventListener("click", () => { ccPanel.hidden ? openCountryPanel() : closeCountryPanel(false); });
      ccSearch.addEventListener("input", () => renderCountryList(ccSearch.value));
      ccSearch.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          const first = ccList.querySelector("[data-iso]");
          if (first) pickCountry(first.dataset.iso);
        } else if (e.key === "ArrowDown") {
          e.preventDefault();
          const first = ccList.querySelector("[data-iso]");
          if (first) first.focus();
        }
      });
      ccList.addEventListener("click", (e) => {
        const li = e.target.closest("[data-iso]");
        if (li) pickCountry(li.dataset.iso);
      });
      ccList.addEventListener("keydown", (e) => {
        const li = e.target.closest("[data-iso]");
        if (!li) return;
        if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pickCountry(li.dataset.iso); }
        else if (e.key === "ArrowDown" && li.nextElementSibling) { e.preventDefault(); li.nextElementSibling.focus(); }
        else if (e.key === "ArrowUp") { e.preventDefault(); (li.previousElementSibling || ccSearch).focus(); }
      });
      ccWrap.addEventListener("keydown", (e) => { if (e.key === "Escape") closeCountryPanel(true); });
      document.addEventListener("click", (e) => { if (!ccWrap.contains(e.target)) closeCountryPanel(false); });
      waInput.addEventListener("input", () => {
        const v = waInput.value;
        if (/^\s*(\+|00)/.test(v)) absorbInternationalPrefix();
        else if (/[^\d\s\-()]/.test(v)) waInput.value = v.replace(/[^\d\s\-()]/g, "");
      });
      waInput.addEventListener("paste", () => setTimeout(absorbInternationalPrefix, 0));
    }

    function validateWhatsappClient(raw) {
      if (!BZC || !waCountry) return { ok: false, error: "Country codes failed to load. Please refresh the page." };
      let v = String(raw || "").trim();
      if (/^(\+|00)/.test(v)) {
        absorbInternationalPrefix();
        v = String(waInput.value || "");
      }
      const r = BZC.build(waCountry, v);
      return r.ok ? { ok: true, normalized: r.e164 } : { ok: false, error: r.error };
    }

    function readSmallDataUrl(file) {
      return new Promise((resolve) => {
        if (!file || file.size > 350 * 1024) { resolve(""); return; }
        const r = new FileReader();
        r.onload = () => resolve(typeof r.result === "string" ? r.result : "");
        r.onerror = () => resolve("");
        r.readAsDataURL(file);
      });
    }

    attachBtn?.addEventListener("click", () => {
      if (selectedFiles.length >= MAX_FILES) {
        setAttachError(`You can attach up to ${MAX_FILES} files per message.`);
        return;
      }
      fileInput?.click();
    });

    fileInput?.addEventListener("change", () => {
      if (fileInput.files?.length) addFiles(fileInput.files);
      fileInput.value = "";
    });

    fileListEl?.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-remove-att]");
      if (!btn) return;
      const id = btn.getAttribute("data-remove-att");
      const idx = selectedFiles.findIndex((x) => x.id === id);
      if (idx === -1) return;
      const [removed] = selectedFiles.splice(idx, 1);
      if (removed?.previewUrl) {
        try { URL.revokeObjectURL(removed.previewUrl); } catch { /* ignore */ }
      }
      setAttachError("");
      renderFileList();
    });

    if (composer) {
      ["dragenter", "dragover"].forEach((evt) => {
        composer.addEventListener(evt, (e) => {
          e.preventDefault();
          composer.classList.add("is-dragover");
        });
      });
      ["dragleave", "drop"].forEach((evt) => {
        composer.addEventListener(evt, (e) => {
          e.preventDefault();
          composer.classList.remove("is-dragover");
        });
      });
      composer.addEventListener("drop", (e) => {
        if (e.dataTransfer?.files?.length) addFiles(e.dataTransfer.files);
      });
    }

    form.addEventListener("input", () => {
      if (msgEl?.classList.contains("is-error")) setFormMessage("", false);
    });

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      setFormMessage("", false);
      setAttachError("");

      const u = getUser();
      const name = String(form.name?.value || "").trim() || String(u?.name || "").trim();
      const email = String(form.email?.value || "").trim().toLowerCase() || String(u?.email || "").trim().toLowerCase();
      const whatsappRaw = String(form.whatsapp?.value || "").trim();
      const message = String(form.message?.value || "").trim();

      if (!name) {
        setFormMessage("Please enter your name.", true);
        form.name?.focus();
        return;
      }
      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        setFormMessage("Please enter a valid email address.", true);
        form.email?.focus();
        return;
      }
      const wa = validateWhatsappClient(whatsappRaw);
      if (!wa.ok) {
        setFormMessage(wa.error, true);
        form.whatsapp?.focus();
        return;
      }
      if (!message) {
        setFormMessage("Please enter a message.", true);
        form.message?.focus();
        return;
      }
      if (selectedFiles.length > MAX_FILES) {
        setAttachError(`You can attach up to ${MAX_FILES} files per message.`);
        return;
      }
      if (totalSelectedBytes() > MAX_TOTAL_BYTES) {
        setAttachError("Total attachments cannot exceed 25 MB.");
        return;
      }

      const prevBtnText = submitBtn ? submitBtn.textContent : "Send message";
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = selectedFiles.length ? "Uploading & sending…" : "Sending…";
      }

      const isLocalHost = location.hostname === "127.0.0.1" || location.hostname === "localhost";
      let savedTicket = null;

      try {
        const fd = new FormData();
        fd.append("name", name);
        fd.append("email", email);
        fd.append("whatsapp", wa.normalized);
        fd.append("message", message);
        selectedFiles.forEach((item) => fd.append("attachments", item.file, item.file.name));

        const res = await fetch(SUPPORT_API, {
          method: "POST",
          credentials: "same-origin",
          body: fd
        });
        const data = await res.json().catch(() => ({}));

        if (res.ok && data && data.ok && data.ticket) {
          savedTicket = data.ticket;
          const deliveryFailed = data.delivered === false
            || data.emailDelivery?.status === "failed";
          if (deliveryFailed) {
            mergeSupportTicketsLocal([savedTicket]);
            form.reset();
            clearFiles();
            setFormMessage(
              data.error
                || "Your message was saved, but we could not email the desk right now. Please also write to desk@bizgarh.com.",
              true
            );
            return;
          }
        } else if (res.status >= 400 && res.status < 500 && res.status !== 404 && res.status !== 405) {
          setFormMessage(data?.error || "Please check your details and attachments.", true);
          return;
        } else if (isLocalHost && (res.status === 404 || res.status === 405 || res.status === 501)) {
          // Local static server without Pages Functions: keep local fallback working.
          savedTicket = null;
        } else {
          setFormMessage(data?.error || "Could not send your message right now. Please try again or email desk@bizgarh.com.", true);
          return;
        }
      } catch {
        if (!isLocalHost) {
          setFormMessage("Network error while sending your message. Please try again or email desk@bizgarh.com.", true);
          return;
        }
      } finally {
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.textContent = prevBtnText;
        }
      }

      if (!savedTicket) {
        const localAtts = await Promise.all(selectedFiles.map(async (item) => {
          const url = await readSmallDataUrl(item.file);
          return {
            id: "local-" + item.id,
            name: item.file.name,
            type: item.file.type || "application/octet-stream",
            kind: item.kind,
            size: item.file.size,
            storage: "local",
            url
          };
        }));
        savedTicket = {
          id: "tk-" + Date.now(),
          title: message.slice(0, 80) || "Support",
          body: message,
          email,
          name,
          whatsapp: wa.normalized,
          courseId: "",
          status: "OPEN",
          assignee: "",
          attachments: localAtts,
          replies: [],
          at: new Date().toISOString()
        };
      }

      mergeSupportTicketsLocal([savedTicket]);
      if (u?.email) {
        pushNote({
          key: "ticket:" + savedTicket.id,
          kind: "ticket",
          title: "Help note sent",
          body: "The desk will reply within 3-4 working days.",
          href: "/contact",
          email: u.email
        });
      }
      form.reset();
      clearFiles();
      setFormMessage("Thanks. We'll reply at your email within 3-4 working days.", false);
    });
  })();

  (function bindBecomeCreatorForm() {
    const form = document.getElementById("becomeCreatorForm");
    if (!form) return;
    const multi = document.getElementById("bcExpertiseMulti");
    const trigger = document.getElementById("bcExpertiseTrigger");
    const panel = document.getElementById("bcExpertisePanel");
    const summary = document.getElementById("bcExpertiseSummary");
    const otherWrap = document.getElementById("bcOtherWrap");
    const otherInput = document.getElementById("bcMarketOther");

    function selectedExpertise() {
      return [...form.querySelectorAll('input[name="expertise"]:checked')].map((el) => el.value);
    }
    function syncExpertiseUI() {
      const selected = selectedExpertise();
      const hasOther = selected.includes("Other");
      if (summary) {
        if (!selected.length) {
          summary.textContent = "Select segments";
          summary.classList.add("is-placeholder");
        } else {
          summary.textContent = selected.join(", ");
          summary.classList.remove("is-placeholder");
        }
      }
      if (otherWrap) {
        otherWrap.hidden = !hasOther;
        otherWrap.classList.toggle("hidden", !hasOther);
      }
      if (!hasOther && otherInput) otherInput.value = "";
    }
    function setMultiOpen(open) {
      if (!multi || !trigger || !panel) return;
      multi.classList.toggle("open", open);
      trigger.setAttribute("aria-expanded", open ? "true" : "false");
      panel.hidden = !open;
    }

    syncExpertiseUI();
    trigger?.addEventListener("click", (e) => {
      e.preventDefault();
      setMultiOpen(!multi?.classList.contains("open"));
    });
    panel?.addEventListener("change", syncExpertiseUI);
    panel?.addEventListener("click", (e) => e.stopPropagation());
    document.addEventListener("click", (e) => {
      if (!multi || multi.contains(e.target)) return;
      setMultiOpen(false);
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") setMultiOpen(false);
    });

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const msg = document.getElementById("becomeCreatorMsg");
      const fullName = String(form.fullName?.value || "").trim();
      const mobile = String(form.mobile?.value || "").trim();
      const email = String(form.email?.value || "").trim().toLowerCase();
      const city = String(form.city?.value || "").trim();
      const years = String(form.years?.value || "").trim();
      const expertise = selectedExpertise();
      const hasOther = expertise.includes("Other");
      const marketOther = String(form.marketOther?.value || "").trim();
      const about = String(form.about?.value || "").trim();
      if (!fullName || !mobile || !email || !city || !years || !expertise.length || !about) {
        if (msg) msg.textContent = "Please fill every required field.";
        toast("Please fill every required field.");
        return;
      }
      if (hasOther && !marketOther) {
        if (msg) msg.textContent = "Please specify the Other segment.";
        toast("Please specify the Other segment.");
        otherInput?.focus();
        return;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        if (msg) msg.textContent = "Enter a valid email address.";
        toast("Enter a valid email address.");
        return;
      }
      const digits = mobile.replace(/\D/g, "");
      if (digits.length < 10) {
        if (msg) msg.textContent = "Enter a valid mobile number.";
        toast("Enter a valid mobile number.");
        return;
      }
      const segmentsLabel = expertise.join(", ") + (hasOther && marketOther ? ` (${marketOther})` : "");
      const submitBtn = form.querySelector("button[type='submit']");
      const origLabel = submitBtn ? submitBtn.textContent : "";
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = "Submitting…";
      }
      const formattedWa = mobile.startsWith("+")
        ? ("+" + digits)
        : (digits.length === 10 ? ("+91" + digits) : ("+" + digits));
      const summaryMsg = [
        `City: ${city}`,
        `Experience: ${years} yrs`,
        `Segments: ${segmentsLabel}`,
        "",
        about
      ].join("\n");
      const canRemote = location.protocol === "http:" || location.protocol === "https:";
      if (canRemote) {
        try {
          const res = await fetch(SUPPORT_API, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            credentials: "same-origin",
            body: JSON.stringify({
              source: "become-a-creator",
              name: fullName,
              email,
              whatsapp: formattedWa,
              message: summaryMsg
            })
          });
          const data = await res.json().catch(() => null);
          if (!res.ok || !data?.ok) {
            if (submitBtn) { submitBtn.disabled = false; submitBtn.textContent = origLabel; }
            const errTxt = data?.error || "Could not submit your application right now. Please try again or email desk@bizgarh.com.";
            if (msg) msg.textContent = errTxt;
            toast(errTxt);
            return;
          }
          const deliveryFailed = data.delivered === false
            || data.emailDelivery?.status === "failed";
          if (deliveryFailed) {
            if (submitBtn) { submitBtn.disabled = false; submitBtn.textContent = origLabel; }
            const errTxt = data.error
              || "Your application was saved, but we could not email the desk right now. Please also write to desk@bizgarh.com.";
            if (msg) msg.textContent = errTxt;
            toast(errTxt);
            // Keep a local copy so the application is not lost on this device.
            try {
              const apps = readList(CREATOR_APPS_KEY);
              apps.unshift({
                id: "ca-" + Date.now(),
                fullName,
                mobile: digits,
                email,
                city,
                years,
                expertise,
                marketOther: hasOther ? marketOther : "",
                about,
                status: "NEW",
                source: "become-a-creator",
                at: new Date().toISOString(),
                deskMailFailed: true
              });
              writeList(CREATOR_APPS_KEY, apps.slice(0, 500));
            } catch { /* ignore */ }
            form.reset();
            syncExpertiseUI();
            setMultiOpen(false);
            return;
          }
        } catch {
          if (submitBtn) { submitBtn.disabled = false; submitBtn.textContent = origLabel; }
          const errTxt = "Network error while submitting your application. Please try again or email desk@bizgarh.com.";
          if (msg) msg.textContent = errTxt;
          toast(errTxt);
          return;
        }
      }
      const app = {
        id: "ca-" + Date.now(),
        fullName,
        mobile: digits,
        email,
        city,
        years,
        expertise,
        marketOther: hasOther ? marketOther : "",
        about,
        status: "NEW",
        source: "become-a-creator",
        at: new Date().toISOString()
      };
      const apps = readList(CREATOR_APPS_KEY);
      apps.unshift(app);
      writeList(CREATOR_APPS_KEY, apps.slice(0, 500));
      try {
        const leads = readList(LEAD_STORE_KEY);
        leads.unshift({
          id: "ld-" + Date.now(),
          name: fullName,
          email,
          phone: digits,
          source: "become-creator",
          creatorEmail: "",
          status: "NEW",
          notes: `Creator application · ${years} yrs · ${segmentsLabel} · ${city}\n\n${about}`,
          followUp: "",
          history: [{ at: new Date().toISOString(), note: "Submitted Become a Creator form" }],
          at: new Date().toISOString()
        });
        writeList(LEAD_STORE_KEY, leads.slice(0, 1000));
      } catch { /* ignore */ }
      if (submitBtn) { submitBtn.disabled = false; submitBtn.textContent = origLabel; }
      form.reset();
      syncExpertiseUI();
      setMultiOpen(false);
      if (msg) msg.textContent = "Thanks — your creator application is in. We’ll email you within 3-4 working days.";
      toast("Application submitted");
    });
  })();

  document.getElementById("callForm")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const f = e.target;
    try {
      sessionStorage.setItem("tradeshalaPendingCallForm", JSON.stringify({
        mentor: f.mentor?.value || "",
        topic: f.topic.value,
        date: f.date.value,
        time: f.time?.value || "18:00",
        notes: f.notes?.value || ""
      }));
    } catch { /* ignore */ }
    requireAuth(() => {
      consumePendingCallForm();
      f.reset();
    });
  });
  document.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-cert-download]");
    if (!btn) return;
    const u = getUser();
    const course = allCourses().find((c) => c.id === btn.dataset.certDownload);
    const email = (new URLSearchParams(location.search).get("email") || u?.email || "").trim().toLowerCase();
    const row = email && course && typeof certFor === "function" ? certFor(email, course.id) : null;
    if (row && course) downloadBizgarhCertificate(row, course);
    else toast("Certificate is not ready to download yet");
  });
  window.BizgarhLoader?.done?.();
}
/* Accessibility without visual change: tie each `.field` label to its control, name the
   placeholder-only inputs for screen readers, and add a skip link that shows only on keyboard focus. */
let __a11ySeq = 0;
function bizgarhA11yPass(root) {
  const scope = root && root.querySelectorAll ? root : document;
  scope.querySelectorAll(".field > label:not([for])").forEach((label) => {
    if (label.querySelector("input,select,textarea")) return;
    let ctl = label.nextElementSibling;
    if (ctl && !/^(INPUT|SELECT|TEXTAREA)$/.test(ctl.tagName)) ctl = ctl.querySelector("input,select,textarea");
    if (!ctl || ctl.type === "hidden") return;
    if (!ctl.id) ctl.id = "bg-f" + (++__a11ySeq);
    label.htmlFor = ctl.id;
  });
  scope.querySelectorAll("input[placeholder]:not([aria-label]):not([type=hidden]), textarea[placeholder]:not([aria-label])").forEach((el) => {
    if ((el.labels && el.labels.length) || el.getAttribute("aria-labelledby")) return;
    el.setAttribute("aria-label", el.getAttribute("placeholder"));
  });
}
function bizgarhSkipLink() {
  const main = document.querySelector("main");
  if (!main || document.querySelector(".bg-skip-link")) return;
  if (!main.id) main.id = "main-content";
  if (!main.hasAttribute("tabindex")) main.setAttribute("tabindex", "-1");
  const style = document.createElement("style");
  style.textContent = ".bg-skip-link{position:absolute;left:-9999px;top:8px;z-index:100000;padding:10px 16px;border-radius:10px;background:#111827;color:#fff;font-weight:700;text-decoration:none}.bg-skip-link:focus{left:12px}#" + main.id + ":focus{outline:none}";
  document.head.appendChild(style);
  const a = document.createElement("a");
  a.className = "bg-skip-link";
  a.href = "#" + main.id;
  a.textContent = "Skip to content";
  document.body.insertBefore(a, document.body.firstChild);
}
function startA11y() {
  try {
    bizgarhSkipLink();
    bizgarhA11yPass(document);
    let queued = false;
    new MutationObserver(() => {
      if (queued) return;
      queued = true;
      setTimeout(() => { queued = false; bizgarhA11yPass(document); }, 600);
    }).observe(document.body, { childList: true, subtree: true });
  } catch { /* never block the page */ }
}
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", startA11y);
else setTimeout(startA11y, 0);

// desk281: the page loader stays up until boot has rendered everything, then all of it appears at once.
function startPublicBootThenReveal() {
  Promise.resolve()
    .then(startPublicBoot)
    .catch((err) => { try { console.error(err); } catch { /* ignore */ } })
    .finally(() => { try { window.BizgarhLoader?.ready?.(); } catch { /* ignore */ } });
}
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", startPublicBootThenReveal);
else setTimeout(startPublicBootThenReveal, 0);
/* cache-bust desk200: Creator CRM finance/learning/support + pic4 mesh + profile API connect */
/* cache-bust desk201: Creator CRM full-bleed pastel mesh (no circle blobs) */
/* cache-bust desk201: Creator CRM full-bleed pastel mesh (no circle blobs) */
/* cache-bust desk202: Creator CRM mesh motion + Public Site box + no demo login hint */
/* cache-bust desk207: Control staff/sub-admin DP compress under KV 200KB so Save+hydrate keeps photo */
/* cache-bust desk193: Rehan Khan instructor CRM seed linked to admin staff KV */
/* cache-bust desk194: Rehan CRM login/DP/admin-link fix */
/* cache-bust desk165: Become a Creator form + public demo learner seed */
/* cache-bust desk167: Become a Creator segment multi-select + free years */
/* cache-bust desk167: CF edge purge after desk166 app.js poison on www */
/* cache-bust desk168: Remove Become a Creator → Creator CRM teaser */
/* cache-bust desk169: Profile menu Theme Light/Dark switch */
/* cache-bust desk170: Fix theme toggle size + account light/dark surfaces */
/* cache-bust desk171: Edit Profile trim + My Purchases expandable detail */
/* cache-bust desk172: Edit Profile DP upload + header avatar photo */
/* cache-bust desk173: Soften public site dark theme (charcoal / light black) /css/style.css?v=desk53 */

/* cache-bust desk177: CDN re-bust after desk56 immutable poison /css/style.css?v=desk57 */
/* cache-bust desk178: light-only site — remove Theme menu + header My Learning /css/style.css?v=desk58 */
/* cache-bust desk179: Edit Profile DOB dd-mm-yyyy + footer/header shared mark img /css/style.css?v=desk59 */
/* cache-bust desk180: circular badge mark white underlay so footer matches header /css/style.css?v=desk228 */
/* cache-bust desk181: CDN re-bust after desk180/logo4 immutable poison (desk181 itself got poisoned) */
/* cache-bust desk183: CDN re-bust after desk181 immutable poison on www /css/style.css?v=desk228 mark?v=logo5 */
/* cache-bust desk183: public catalog keep only Slingshot: The 5-Minute Trading Edge */
/* cache-bust desk184: control/CRM course list matches live public Slingshot seed (prune ghosts) */

/* cache-bust desk185: control course edits (pic/price) sync via KV /api/catalog/courses */
/* cache-bust desk186: soft-deleted keep seed no longer blocks + New course (shadow filter) */
/* cache-bust desk187: public lists live control courses (remote hidden + unpublished/deleted; Popular keeps slingshot) */
/* cache-bust desk189: richer-wins curriculum sync — placeholders never wipe Lesson 2–4 */
/* cache-bust desk192: Slingshot Community unlock — YouTube + Telegram open links + KV rooms */
/* cache-bust desk207: Rehan CRM control-sync (read-only production, real thumbs, no demo fill) */

/* cache-bust desk208: CRM header DP from Control staff + empty Editing Queue (purge V1 demo seeds) */

/* cache-bust desk210: Creator CRM Profile change password + show toggles */

/* cache-bust desk210: CF Pages re-deploy after desk209 main build failed */

/* cache-bust desk212: Slingshot Hindi as Original language chip */

/* cache-bust desk213: Bizgarh /links Linktree-style hub page */
/* cache-bust desk214: /links richer atmospheric background motion */
/* cache-bust desk215: /links continuous canvas 3D backdrop (blurred) */
/* cache-bust desk216: /links dark nebula + crystals (user reference) */
/* cache-bust desk217: Rehan Khan /rehan Liquid Aurora course catalog */
/* cache-bust desk218: /rehan DP = Control instructors KV Rehan face */
/* cache-bust desk219: /rehan dynamic Control courses + socials + 16:9 thumbs */
/* cache-bust desk220: /rehan full-width course banners (Slingshot title readable) */
/* cache-bust desk221: /rehan Course accordion + remove bizgarh footer */
/* cache-bust desk222: /rehan in-page Course listing view (no accordion) */
/* cache-bust desk223: /rehan course cards show full official title */
/* cache-bust desk224: /rehan keep hyphenated title tokens together on wrap */

/* cache-bust desk226: legal entity Bizgarh Media Ventures Pvt. Ltd */
/* cache-bust desk227: homepage mentors from Control staff/sub-admins; no marquee clone dup */
/* cache-bust desk228: Rehan email alias dedupe + never DOM-clone mentor strip */
/* cache-bust desk229: logged-in logo/Home → public site /; dashboard only via profile menu */
/* cache-bust desk230: /rehan link order Course → Community → Instagram → YouTube → Facebook */
/* cache-bust desk231: Control Overview/Analytics live commerce only — no demo KPI seeds */
/* cache-bust desk232: shared KV commerce ledger — Rehan digests → Control Overview */
/* cache-bust desk233: Control Settings → Theme light/dark + mesh Ken Burns */
/* cache-bust desk233b: all sub-admin course sales → shared commerce KV */
/* cache-bust desk234: Control theme BGs from user light/dark refs (atmosphere only) */
/* cache-bust desk235: Control dark BG re-extract — pure starry+aurora, no Astro UI */
/* cache-bust desk236: merge sub-admin commerce sync onto theme desk */
/* cache-bust desk237: Control dark theme BG v2 — indigo/magenta/orange + stars */
/* cache-bust desk238: Control dark BG cleaner — fewer gradients + ~15% blur */
/* cache-bust desk239: Control sidebar scroll preserve across nav/paint remounts */
/* cache-bust desk241: grant bizgarh@gmail.com enroll/unlock all public+Control courses */
/* cache-bust desk242: Slingshot/classroom videos via R2 /api/media (fix IndexedDB-only fileKey) */
/* cache-bust desk244: classroom videos = VdoCipher DRM only (no R2/IndexedDB fallback) */
/* cache-bust desk246: mobile DRM — empty Widevine robustness + in-app Open in Chrome/Safari */
/* cache-bust desk247: My Courses cross-device hydrate via commerce my_enrolls */
/* cache-bust desk248: live learner counts from PAID commerce on course cards */
/* cache-bust desk249: Control saves auto-flush to public KV (courses/videos/webinars/staff/commerce) */
/* cache-bust desk250: atomic purchase write path (verify-payment + commerce:v1) & always-live Control + CRM sync */
/* cache-bust desk251: Help/Contact required WhatsApp + multi-file attachments (R2/KV) + Control support inbox + 3-4 working days copy */
/* cache-bust desk252: Help/Contact WhatsApp country-code selector (default India +91) + separate number input, E.164 submit */
/* cache-bust desk253: Support/Contact + Creator desk@bizgarh.com email delivery, tracking & Control retry */
/* cache-bust desk254: unify Control & Creator CRM sales/commission counting + dedupe commerce:v1 */
/* cache-bust desk255: fix mobile DRM playback (Apple FairPlay on iOS/macOS, single multi-config Widevine probe on Android, platform-consistent Safari/Chrome fallback) */
/* cache-bust desk256: all-course unlocked test access for saurabh.rajak.9@gmail.com with zero count/KV pollution */
/* cache-bust desk257: server-side email OTP delivery & anti-spam hardening (no browser OTP display) */
/* cache-bust desk258: fix mobile VdoCipher double-iframe race, clean single moving watermark, add 5-button classroom playback & lesson controls */
/* cache-bust desk262: cross-device server-side PBKDF2 password auth in SALES KV, safe one-time local password migration, and remove duplicate overlapping toast in auth modals */
/* cache-bust desk263: direct Create account without forced Email OTP, standard login error copy, and eager keepalive legacy local password migration */
/* cache-bust desk265: end-of-lesson PDF Study Material popup (stops silent auto-advance), genuine cross-platform PDF downloads, and curriculum/player PDF badges */

/* cache-bust desk266: server-side course pricing, Razorpay webhook backup, verified-only paid sales, pending-buy expiry */

/* cache-bust desk284: Help Center desk email — link-first notifications, SMTP host fallback (GoDaddy/Titan), Resend-prefer, OTP 503 */

/* cache-bust desk291: required Name + India mobile at course checkout/enroll + soft phone prompt */
/* cache-bust desk293: CRM Overview>Students hides student email/mobile; Control Users>Students keeps them */

/* cache-bust desk294: unify Control+CRM student progress via AdminCore.learnerCourseProgress (My Learning courseCompletion) */

/* cache-bust desk295: CDN re-bust after desk294 immutable poison on /js/* ?v=desk294 */

/* cache-bust desk297: Help Center — no fake success when desk email fails; clear error + KV-saved notice */
/* cache-bust desk300: hide team test emails (rajul/bizgarh) from Control/CRM counts & lists */
/* cache-bust desk303: hide anandbasu.official@gmail.com from Control/CRM counts & lists */

/* cache-bust desk305: public experts opt-in (showAsExpert); hide new sub-admins/editors from homepage strip */

/* cache-bust desk306: follow-up — create-form photo removed (admin-app); shared desk bump */

/* cache-bust desk307: shared desk bump with Admins create-form simplify */

/* cache-bust desk316: restore Admins create form to main; keep experts opt-in filter */

/* cache-bust desk316: experts strip honors Show on the public Instructors page (showPublic→hidden/showAsExpert) */

/* cache-bust desk316: remove editor create form from Control > Admins */

/* cache-bust desk316: Lucky Yadav Creator Studio (Lucky-only desk) */
/* cache-bust desk339: putMediaRemote accepts { signal } to cancel an upload */
/* cache-bust desk366: staff saves never reset passwords or drop admins */
/* cache-bust desk371: Rehan Khan learners taught 15,000+ and growing with enrolments */
/* cache-bust desk372: Anand Basu learners taught 2,00,200+ and growing with enrolments */
/* cache-bust desk379: course price = base + 18% GST + 2% platform fee, breakdown at checkout */
/* cache-bust desk380: faster video uploads — parts go up in parallel, dropped parts retry */
/* cache-bust desk381: uploads survive a sleeping phone, resume, and use the Mumbai address */
/* cache-bust desk382: uploads go on with the screen off */
/* cache-bust desk389: no GST / platform fee line under the course price; the breakdown shows at payment */
/* cache-bust desk410: test access of one account taken back */
/* cache-bust desk419: an upload survives the lock-screen pause button, calls and other sounds */
/* cache-bust desk423: the admin just saved is sent as typed */
/* cache-bust desk427: the experts strip moves right to left again, each expert only once */
