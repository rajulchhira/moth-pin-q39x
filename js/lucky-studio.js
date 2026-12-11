/* Lucky Yadav Creator Studio — desk316. Editor CRM layout gated to Lucky only on /creator. */
(function () {
  const NAV = [
    { id: "dashboard", label: "Dashboard", icon: "dash" },
    { id: "creators", label: "Creators", icon: "users" },
    { id: "uploads", label: "Final Video Uploads", icon: "upload" },
    { id: "review", label: "Approval & Review", icon: "check" },
    { id: "theme", label: "Theme", action: "theme-sidebar", icon: "theme" }
  ];

  const NAV_ICONS = {
    dash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.5"/></svg>',
    users: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-1.2A3.8 3.8 0 0 0 12.2 16H7.8A3.8 3.8 0 0 0 4 19.8V21"/><circle cx="10" cy="8" r="3.2"/><path d="M20 21v-1.1a3.2 3.2 0 0 0-2.4-3.1"/><path d="M16.5 5.2a3.2 3.2 0 0 1 0 5.6"/></svg>',
    upload: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 16V5"/><path d="M8.5 8.5 12 5l3.5 3.5"/><path d="M5 19h14"/></svg>',
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 11.5 11 14l4.5-5"/><circle cx="12" cy="12" r="8.25"/></svg>',
    theme: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2.8v2.2M12 19v2.2M4.9 4.9l1.6 1.6M17.5 17.5l1.6 1.6M2.8 12h2.2M19 12h2.2M4.9 19.1l1.6-1.6M17.5 6.5l1.6-1.6"/></svg>',
    logout: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M10 5H6.8A1.8 1.8 0 0 0 5 6.8v10.4A1.8 1.8 0 0 0 6.8 19H10"/><path d="M14 16l4-4-4-4"/><path d="M18 12H10"/></svg>'
  };

  function navIcon(key) {
    return NAV_ICONS[key] || NAV_ICONS.dash;
  }

  const STATUS_LABEL = {
    pending_editing: "Pending editing",
    under_review: "Under review",
    changes_requested: "Changes requested",
    completed: "Completed"
  };

  const THEME_KEY = "crmTheme";

  let active = false;
  let handlersBound = false;
  let cache = { items: [], creators: [], stats: null, actor: null, loaded: false };
  /** @type {Map<string, { scripts: any[], recordings: any[], loaded: boolean, error?: string }>} */
  const creatorStudioCache = new Map();
  let lastPaintKey = "";
  // Prevent goView + hashchange from painting twice (crm-panel-view fade flicker).
  let hashRenderLock = false;
  function withHashRenderLock(fn) {
    hashRenderLock = true;
    try { fn(); } finally {
      // Release after the hashchange macrotask (queueMicrotask was too early → double paint).
      setTimeout(() => { hashRenderLock = false; }, 0);
    }
  }

  function paintKey(view) {
    const stats = cache.stats || {};
    const d = stats.display || {};
    const detailEmail = view === "creator-detail" ? currentCreatorEmail() : "";
    const pack = detailEmail ? creatorStudioCache.get(detailEmail) : null;
    return [
      view || "",
      detailEmail,
      view === "upload-detail" ? currentUploadEmail() : "",
      pack ? `${(pack.scripts || []).length}:${(pack.recordings || []).length}:${pack.loaded ? 1 : 0}:${pack.error || ""}` : "",
      cache.loaded ? "1" : "0",
      cache.error || "",
      (cache.items || []).length,
      (cache.creators || []).length,
      d.totalCreators || stats.totalCreators || "",
      d.pendingEditing || stats.pendingEditing || "",
      d.completed || stats.completed || "",
      d.underReview || stats.underReview || "",
      (cache.items || []).map((it) => `${it.id}:${it.status}:${it.updatedAt || ""}`).join(",")
    ].join("|");
  }

  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function padStat(n) {
    const v = Math.max(0, Math.floor(Number(n) || 0));
    return v < 10 ? String(v).padStart(2, "0") : String(v);
  }

  function session() {
    if (typeof AdminCore !== "undefined" && AdminCore.session) return AdminCore.session();
    try { return JSON.parse(localStorage.getItem("tradeshalaStaffSession") || "null"); } catch { return null; }
  }

  function isLucky(s) {
    if (!s) return false;
    if (typeof AdminCore !== "undefined" && AdminCore.isLuckyYadavStaff) {
      return !!AdminCore.isLuckyYadavStaff(s);
    }
    const email = String(s.email || "").trim().toLowerCase();
    if (email === "lucky@bizgarh.in" || email === "luck@bizgarh.in") return true;
    return /lucky\s*yadav/i.test(String(s.name || "").trim());
  }

  function isLuckyCreatorRow(c) {
    if (!c) return false;
    return isLucky({ email: c.email, name: c.name });
  }

  function creatorInitials(name) {
    const parts = String(name || "").trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return "?";
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }

  function pickCreatorPhoto(raw) {
    const v = String(raw || "").trim();
    if (!v) return "";
    if (typeof AdminCore !== "undefined" && AdminCore.pickHostedPhoto) {
      try { return AdminCore.pickHostedPhoto(v) || ""; } catch { /* fall through */ }
    }
    if (v.startsWith("data:") && v.length > 200 * 1024) return "";
    if (/randomuser\.me/i.test(v)) return "";
    return v;
  }

  // desk334: stock instructor photos are cached for a year; a browser that once kept a cut-off
  // copy showed a mostly empty DP. A new version string makes every browser fetch them fresh.
  const STOCK_PHOTO_VERSION = "desk335";
  function freshStockPhoto(url) {
    const v = String(url || "");
    if (!/^\/img\/[^?#]+\.(jpe?g|png|webp|svg)/i.test(v)) return v;
    return v.split("?")[0] + "?v=" + STOCK_PHOTO_VERSION;
  }

  function resolveCreatorPhoto(creator) {
    return freshStockPhoto(resolveCreatorPhotoRaw(creator));
  }

  function resolveCreatorPhotoRaw(creator) {
    if (!creator) return "";
    // Live DP from the server's staff doc (workflow creators list) wins over local copies.
    const live = pickCreatorPhoto(creator.photo);
    if (live) return live;
    const mail = String(creator.email || "").trim().toLowerCase();
    let row = null;
    if (typeof AdminCore !== "undefined" && AdminCore.staffRow) {
      try { row = AdminCore.staffRow(mail) || AdminCore.staffRow(creator.email); } catch { row = null; }
    }
    if (!row && typeof staffList === "function") {
      try {
        row = (staffList() || []).find((x) => String(x?.email || "").trim().toLowerCase() === mail) || null;
      } catch { row = null; }
    }
    const fromStaff = pickCreatorPhoto(row?.photo || creator.photo);
    if (fromStaff) return fromStaff;
    const name = creator.name || row?.name || "";
    if (typeof photoFor === "function" && name) {
      const p = pickCreatorPhoto(photoFor(name));
      if (p) return p;
    }
    const face = row?.faceKey || (typeof instructorSlug === "function" ? instructorSlug(name) : "");
    if (face === "rehan-khan" || name === "Rehan Khan") return "/img/instructors/rehan-khan.jpg?v=desk218";
    if (face) return `/img/instructors/${face}.jpg`;
    return "";
  }

  function creatorsForTiles() {
    return (cache.creators || []).filter((c) => !isLuckyCreatorRow(c));
  }

  function getTheme() {
    try {
      return localStorage.getItem(THEME_KEY) === "light" ? "light" : "dark";
    } catch {
      return "dark";
    }
  }

  function applyTheme(theme) {
    const next = theme === "light" ? "light" : "dark";
    const bg = next === "light" ? "#eef8ff" : "#0c1834";
    try { localStorage.setItem(THEME_KEY, next); } catch { /* ignore */ }
    document.documentElement.setAttribute("data-crm-theme", next);
    document.documentElement.style.colorScheme = next;
    document.documentElement.style.background = bg;
    if (document.body) {
      document.body.style.background = bg;
      document.body.style.colorScheme = next;
    }
    $$(".crm-theme-toggle").forEach((el) => el.setAttribute("data-theme", next));
  }

  function themeToggleHTML(id) {
    const t = getTheme();
    return `<button type="button" class="crm-theme-toggle" id="${esc(id || "")}" data-theme="${t}" aria-label="Theme toggle" title="Switch theme">
      <span class="crm-theme-knob" aria-hidden="true"></span>
      <span class="crm-theme-opt" data-val="dark">DARK</span>
      <span class="crm-theme-opt" data-val="light">LIGHT</span>
    </button>`;
  }

  function parseCreatorHash(raw) {
    const h = String(raw || "").replace(/^#/, "").trim();
    const m = h.match(/^creator\/(.+)$/i);
    if (!m) return "";
    try { return decodeURIComponent(m[1]).trim().toLowerCase(); } catch { return String(m[1] || "").trim().toLowerCase(); }
  }

  // desk333: #uploads/<email> = Final Video Uploads for one creator.
  function parseUploadHash(raw) {
    const h = String(raw || "").replace(/^#/, "").trim();
    const m = h.match(/^uploads\/(.+)$/i);
    if (!m) return "";
    try { return decodeURIComponent(m[1]).trim().toLowerCase(); } catch { return String(m[1] || "").trim().toLowerCase(); }
  }

  function currentUploadEmail() {
    return parseUploadHash(location.hash);
  }

  function openUploadCreator(email) {
    const mail = String(email || "").trim().toLowerCase();
    if (!mail) return;
    withHashRenderLock(() => {
      location.hash = "uploads/" + encodeURIComponent(mail);
      renderShell({ force: true });
    });
  }

  function currentView() {
    const h = String(location.hash || "").replace(/^#/, "").trim();
    if (parseCreatorHash(h)) return "creator-detail";
    if (parseUploadHash(h)) return "upload-detail";
    if (NAV.some((n) => n.id === h && n.id !== "theme")) return h;
    return "dashboard";
  }

  function currentCreatorEmail() {
    return parseCreatorHash(location.hash);
  }

  function goView(id) {
    const next = String(id || "dashboard").replace(/^#/, "");
    if (next === "logout") {
      doLogout();
      return;
    }
    if (next === "theme") {
      renderShell({ force: true });
      return;
    }
    if (currentView() === next && next !== "creator-detail") {
      renderShell({ force: true });
      return;
    }
    withHashRenderLock(() => {
      location.hash = next;
      renderShell({ force: true });
    });
  }

  function openCreatorDetail(email) {
    const mail = String(email || "").trim().toLowerCase();
    if (!mail) return;
    withHashRenderLock(() => {
      location.hash = "creator/" + encodeURIComponent(mail);
      renderShell({ force: true });
    });
  }

  async function fetchCreatorStudio(email) {
    const mail = String(email || "").trim().toLowerCase();
    const res = await fetch(`/api/creator/studio?creatorEmail=${encodeURIComponent(mail)}`, {
      method: "GET",
      credentials: "same-origin",
      cache: "no-store",
      headers: { Accept: "application/json" }
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) {
      const err = new Error(data.error || "Could not load creator files");
      err.status = res.status;
      throw err;
    }
    const pack = {
      scripts: Array.isArray(data.scripts) ? data.scripts : [],
      recordings: Array.isArray(data.recordings) ? data.recordings : [],
      loaded: true
    };
    creatorStudioCache.set(mail, pack);
    return pack;
  }

  function fmtBytes(n) {
    const v = Number(n) || 0;
    if (v < 1024) return v + " B";
    if (v < 1024 * 1024) return (v / 1024).toFixed(1).replace(/\.0$/, "") + " KB";
    return (v / (1024 * 1024)).toFixed(1).replace(/\.0$/, "") + " MB";
  }

  function fmtWhen(iso) {
    try {
      const d = new Date(iso);
      if (Number.isNaN(d.getTime())) return "—";
      return d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
    } catch {
      return "—";
    }
  }

  /* ---------- Creator detail: Scripts / Recording Submissions tabs (desk327) ---------- */
  const DETAIL_PAGE = 50; // rows rendered per batch so large lists stay fast
  const SCRIPTS_LINE = "Scripts are provided by the Bizgarh team and are available for viewing and downloading only.";
  const RECORDINGS_LINE = "Raw takes the creator uploaded — preview and download only.";
  // UI state survives data refreshes; reset when Lucky opens a different creator.
  let detailUi = { email: "", tab: "scripts", q: "", limit: { scripts: DETAIL_PAGE, recordings: DETAIL_PAGE } };
  let detailSearchTimer = 0;

  function detailState(email) {
    if (detailUi.email !== email) {
      detailUi = { email, tab: "scripts", q: "", limit: { scripts: DETAIL_PAGE, recordings: DETAIL_PAGE } };
    }
    return detailUi;
  }

  function sortNewest(rows) {
    return rows.slice().sort((a, b) => String(b.uploadedAt || "").localeCompare(String(a.uploadedAt || "")));
  }

  function detailRows(pack, kind) {
    const all = (pack && pack[kind]) || [];
    if (kind !== "scripts" || !detailUi.q) return all;
    const q = detailUi.q.toLowerCase();
    return all.filter((r) => String(r.name || "").toLowerCase().includes(q));
  }

  function withQuery(href, extra) {
    return href + (href.includes("?") ? "&" : "?") + extra;
  }

  function luckyFileRowHTML(kind, r) {
    const href = r.downloadPath || "#";
    const badge = r.source === "control" || r.readOnly ? `<span class="lucky-file-badge">Control</span>` : "";
    const view = kind === "scripts"
      ? `<button type="button" class="lucky-file-btn" data-lucky-script-view data-id="${esc(r.id)}" data-name="${esc(r.name)}" data-download-path="${esc(r.downloadPath || "")}">View</button>`
      : `<button type="button" class="lucky-file-btn" data-lucky-video-view data-name="${esc(r.name)}" data-src="${esc(r.downloadPath ? withQuery(r.downloadPath, "download=0") : "")}">Preview</button>`;
    return `<li class="lucky-file-row">
        <div class="lucky-file-meta">
          <b title="${esc(r.name)}">${esc(r.name)}</b>
          <span>${esc(fmtBytes(r.size))} · ${esc(fmtWhen(r.uploadedAt))} ${badge}</span>
        </div>
        <div class="lucky-file-actions">
          ${view}
          <a class="lucky-file-btn" href="${esc(href)}" download="${esc(r.name || "download")}" rel="noopener">Download</a>
        </div>
      </li>`;
  }

  function moreButtonHTML(kind, shown, total) {
    if (shown >= total) return "";
    const next = Math.min(DETAIL_PAGE, total - shown);
    return `<button type="button" class="lucky-file-btn lucky-more-btn" data-lucky-more="${esc(kind)}">Show ${next} more · ${total - shown} remaining</button>`;
  }

  /** List body for one tab: newest first, first `limit` rows, then a Show more button. */
  function luckyListHTML(kind, pack) {
    const total = ((pack && pack[kind]) || []).length;
    const rows = sortNewest(detailRows(pack, kind));
    if (!total) {
      return `<p class="ed-empty lucky-creator-empty">${kind === "scripts" ? "No scripts for this creator yet." : "No recording submissions yet."}</p>`;
    }
    if (!rows.length) {
      return `<p class="ed-empty lucky-creator-empty">No scripts match “${esc(detailUi.q)}”.</p>`;
    }
    const limit = Math.min(detailUi.limit[kind] || DETAIL_PAGE, rows.length);
    const status = kind === "scripts" && detailUi.q
      ? `<p class="lucky-list-status">${rows.length} of ${total} scripts match</p>`
      : "";
    return `${status}<ul class="lucky-file-list" data-lucky-list="${esc(kind)}">${rows.slice(0, limit).map((r) => luckyFileRowHTML(kind, r)).join("")}</ul>
      <div class="lucky-more-wrap" data-lucky-more-wrap="${esc(kind)}">${moreButtonHTML(kind, limit, rows.length)}</div>`;
  }

  function luckyTabPanelHTML(pack) {
    const tab = detailUi.tab;
    if (tab === "recordings") {
      return `<p class="ed-lead">${esc(RECORDINGS_LINE)}</p>
        <div data-lucky-list-wrap="recordings">${luckyListHTML("recordings", pack)}</div>`;
    }
    const search = (pack.scripts || []).length
      ? `<div class="lucky-search">
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4 4"/></svg>
          <input type="search" data-lucky-script-search placeholder="Search scripts by name" aria-label="Search scripts" value="${esc(detailUi.q)}" autocomplete="off">
        </div>`
      : "";
    return `<p class="ed-lead">${esc(SCRIPTS_LINE)}</p>
      ${search}
      <div data-lucky-list-wrap="scripts">${luckyListHTML("scripts", pack)}</div>`;
  }

  function luckyTabsHTML(pack) {
    const tab = detailUi.tab;
    const tabBtn = (id, label) => {
      const on = tab === id;
      const count = ((pack && pack[id]) || []).length;
      return `<button type="button" role="tab" class="lucky-tab${on ? " on" : ""}" id="luckyTab-${id}" data-lucky-tab="${id}" aria-selected="${on ? "true" : "false"}" aria-controls="luckyTabPanel" tabindex="${on ? "0" : "-1"}">
        <span>${esc(label)}</span><span class="lucky-tab-count">${count.toLocaleString("en-IN")}</span>
      </button>`;
    };
    return `<section class="ed-panel lucky-creator-section lucky-creator-tabs">
      <div class="lucky-tablist" role="tablist" aria-label="Creator files">
        ${tabBtn("scripts", "Scripts")}
        ${tabBtn("recordings", "Recording Submissions")}
      </div>
      <div class="lucky-tabpanel" id="luckyTabPanel" role="tabpanel" aria-labelledby="luckyTab-${tab}">${luckyTabPanelHTML(pack)}</div>
    </section>`;
  }

  /** Repaint only the list area (search / show more) so the search box keeps focus. */
  function refreshDetailList(kind, opts) {
    const pack = creatorStudioCache.get(detailUi.email);
    const wrap = document.querySelector(`[data-lucky-list-wrap="${kind}"]`);
    if (!pack || !wrap) return;
    if (opts && opts.append) {
      const rows = sortNewest(detailRows(pack, kind));
      const list = wrap.querySelector(`[data-lucky-list="${kind}"]`);
      const from = opts.from;
      const to = Math.min(detailUi.limit[kind], rows.length);
      if (list) list.insertAdjacentHTML("beforeend", rows.slice(from, to).map((r) => luckyFileRowHTML(kind, r)).join(""));
      const more = wrap.querySelector(`[data-lucky-more-wrap="${kind}"]`);
      if (more) more.innerHTML = moreButtonHTML(kind, to, rows.length);
      return;
    }
    wrap.innerHTML = luckyListHTML(kind, pack);
  }

  function selectDetailTab(id, focus) {
    if (id !== "scripts" && id !== "recordings") return;
    const pack = creatorStudioCache.get(detailUi.email);
    const host = document.querySelector(".lucky-creator-tabs");
    if (!pack || !host) return;
    detailUi.tab = id;
    host.outerHTML = luckyTabsHTML(pack);
    if (focus) document.getElementById(`luckyTab-${id}`)?.focus();
  }

  function closeVideoPreview() {
    const el = document.getElementById("luckyVideoPreview");
    if (!el) return;
    const v = el.querySelector("video");
    if (v) { try { v.pause(); v.removeAttribute("src"); v.load(); } catch { /* ignore */ } }
    el.remove();
    document.removeEventListener("keydown", onVideoPreviewKey);
  }

  function onVideoPreviewKey(e) {
    if (e.key === "Escape") closeVideoPreview();
  }

  function openVideoPreview(name, src) {
    closeVideoPreview();
    if (!src) {
      alert("This recording is not available to preview.");
      return;
    }
    const dl = src.replace(/([?&])download=0(&|$)/, "$1").replace(/[?&]$/, "");
    const overlay = document.createElement("div");
    overlay.id = "luckyVideoPreview";
    overlay.className = "crm-course-overlay crm-script-viewer-overlay";
    overlay.innerHTML = `
      <div class="crm-course-popup crm-script-viewer lucky-video-viewer" role="dialog" aria-modal="true" aria-label="${esc(name || "Recording")}">
        <header class="crm-course-popup-head">
          <h2 title="${esc(name)}">${esc(name || "Recording")}</h2>
          <div class="crm-file-actions">
            <a class="crm-btn crm-btn-ghost crm-btn-sm" href="${esc(dl)}" download="${esc(name || "recording")}" rel="noopener" style="text-decoration:none">Download</a>
            <button type="button" class="crm-btn crm-btn-ghost crm-btn-sm" data-lucky-video-close>Close</button>
          </div>
        </header>
        <div class="crm-script-viewer-body lucky-video-body">
          <video controls autoplay playsinline preload="metadata" controlslist="nodownload" src="${esc(src)}"></video>
        </div>
      </div>`;
    overlay.addEventListener("click", (e) => {
      if (e.target === overlay || (e.target instanceof Element && e.target.closest("[data-lucky-video-close]"))) closeVideoPreview();
    });
    const video = overlay.querySelector("video");
    video.addEventListener("error", () => {
      const body = overlay.querySelector(".lucky-video-body");
      if (body) body.innerHTML = `<div class="crm-file-empty">This video can't be previewed in the browser. Use Download to watch it.</div>`;
    });
    document.body.appendChild(overlay);
    document.addEventListener("keydown", onVideoPreviewKey);
  }

  function renderCreatorDetail() {
    const email = currentCreatorEmail();
    const creator = (cache.creators || []).find((c) => String(c.email || "").toLowerCase() === email)
      || { email, name: email };
    const name = creator.name || email || "Creator";
    const pack = creatorStudioCache.get(email);
    detailState(email);
    const body = !pack
      ? `<p class="muted" style="color:var(--crm-muted)">Loading scripts and recordings…</p>`
      : pack.error
        ? `<p class="ed-empty lucky-creator-empty">${esc(pack.error)}</p>`
        : luckyTabsHTML(pack);
    if (!pack) {
      fetchCreatorStudio(email)
        .then(() => { if (active && currentCreatorEmail() === email) renderShell({ force: true }); })
        .catch((err) => {
          creatorStudioCache.set(email, { scripts: [], recordings: [], loaded: true, error: err.message || "Load failed" });
          if (active && currentCreatorEmail() === email) renderShell({ force: true });
        });
    }
    const photo = resolveCreatorPhoto(creator);
    const initials = creatorInitials(name);
    const face = photo
      ? `<img class="lucky-creator-photo" src="${esc(photo)}" alt="" loading="lazy" onerror="this.remove()">`
      : "";
    return `<div class="crm-panel-view lucky-studio-view lucky-creator-detail">
      <div class="lucky-creator-detail-head">
        <button type="button" class="lucky-back-btn" data-lucky-nav="creators">← Creators</button>
        <div class="lucky-creator-detail-who">
          <div class="lucky-creator-avatar" aria-hidden="true">
            <span class="lucky-creator-initials">${esc(initials)}</span>
            ${face}
          </div>
          <div>
            <h3>${esc(name)}</h3>
            <p class="ed-lead" style="margin:0">${esc(email)}</p>
          </div>
        </div>
      </div>
      ${body}
    </div>`;
  }

  function doLogout() {
    deactivate();
    if (typeof AdminCore !== "undefined" && AdminCore.logout) AdminCore.logout();
    else if (typeof clearStaffSession === "function") clearStaffSession();
    location.hash = "";
    if (typeof CreatorCrm !== "undefined" && CreatorCrm.renderShell) {
      // Creator CRM showLogin path
      try {
        const login = $("#crmLogin");
        const app = $("#crmApp");
        if (login) login.classList.remove("crm-hidden");
        if (app) app.classList.add("crm-hidden");
      } catch { /* ignore */ }
    }
    location.reload();
  }

  function setPublicSiteVisible(show) {
    $$("[data-crm-section='public-site']").forEach((el) => {
      el.classList.toggle("crm-hidden", !show);
      el.hidden = !show;
      el.style.display = show ? "" : "none";
    });
  }

  function setSideBrand() {
    const brand = $(".crm-side-brand span");
    if (brand) brand.textContent = "Creator Studio";
  }

  function restoreSideBrand() {
    const brand = $(".crm-side-brand span");
    if (brand) brand.textContent = "Bizgarh";
  }

  async function api(method, body) {
    const opts = {
      method: method || "GET",
      credentials: "same-origin",
      cache: "no-store",
      headers: { "Content-Type": "application/json", Accept: "application/json" }
    };
    if (body != null && method !== "GET") opts.body = JSON.stringify(body);
    const res = await fetch("/api/editor/workflow", opts);
    const data = await res.json().catch(() => ({}));
    data.status = res.status;
    return data;
  }

  /** desk335: public roster as a fallback creator list when the workflow API can't be reached. */
  async function rosterCreators() {
    try {
      const res = await fetch("/api/catalog/staff", { credentials: "same-origin", cache: "no-store", headers: { Accept: "application/json" } });
      const data = await res.json().catch(() => ({}));
      const rows = Array.isArray(data.roster) ? data.roster : [];
      return rows
        .filter((r) => {
          const role = String(r.role || "").toLowerCase();
          const status = String(r.status || "active").toLowerCase();
          return r.email && r.creatorEnabled && role !== "owner" && role !== "superadmin" && role !== "editor"
            && status !== "suspended" && status !== "inactive";
        })
        .map((r) => ({ email: String(r.email).toLowerCase(), name: String(r.name || ""), photo: String(r.photo || "") }));
    } catch {
      return [];
    }
  }

  async function refreshData() {
    let data;
    try {
      data = await api("GET");
    } catch (err) {
      data = { ok: false, status: 0, error: "Network error — check your internet and try again." };
    }
    if (!data.ok) {
      // Keep the creator tiles usable (public roster) and say what went wrong instead of
      // claiming the roster is empty.
      const fallback = (cache.creators && cache.creators.length) ? cache.creators : await rosterCreators();
      cache.loaded = true;
      cache.error = data.status === 401 || data.status === 403
        ? "Your session has expired — please log out and sign in again to see videos and statuses."
        : (data.error || "Could not load the studio data. Please refresh.");
      cache.creators = fallback;
      if (data.status === 401 || data.status === 403) return cache;
      cache.items = cache.items || [];
      cache.stats = {
        totalCreators: 0,
        pendingEditing: 0,
        underReview: 0,
        completed: 0,
        display: { totalCreators: "00", pendingEditing: "00", underReview: "00", completed: "00" }
      };
      return cache;
    }
    cache = {
      items: Array.isArray(data.items) ? data.items : [],
      creators: Array.isArray(data.creators) ? data.creators : [],
      stats: data.stats || null,
      actor: data.actor || null,
      loaded: true
    };
    return cache;
  }

  function studioErrorHTML() {
    return cache.error ? `<p class="lucky-studio-error" role="alert">${esc(cache.error)}</p>` : "";
  }

  function statusBadge(st) {
    const key = String(st || "pending_editing");
    return `<span class="ed-status ${esc(key)}">${esc(STATUS_LABEL[key] || key)}</span>`;
  }

  function pipelineLabel(creator) {
    const p = creator && creator.contentProduction ? creator.contentProduction : {};
    const parts = [];
    if (Number(p.inEditing) > 0) parts.push(`${p.inEditing} in editing`);
    if (Number(p.awaitingApproval) > 0) parts.push(`${p.awaitingApproval} awaiting approval`);
    if (Number(p.scriptsPending) > 0) parts.push(`${p.scriptsPending} scripts pending`);
    if (Number(p.videosDelivered) > 0) parts.push(`${p.videosDelivered} delivered`);
    const itemCount = cache.items.filter((x) => x.creatorEmail === creator.email).length;
    if (itemCount) parts.push(`${itemCount} editor item${itemCount === 1 ? "" : "s"}`);
    return parts.length ? parts.join(" · ") : "No pipeline activity yet";
  }

  function renderNav(view) {
    const side = $("#crmSideNav");
    if (!side) return;
    side.innerHTML = `<div class="lucky-studio-nav" role="navigation" aria-label="Creator Studio menu">
      <div class="lucky-nav-items">
        ${NAV.map((n) => {
          if (n.id === "theme" || n.action === "theme-sidebar") {
            return `<div class="lucky-nav-theme">
              <div class="lucky-nav-theme-label"><span class="lucky-nav-ico" aria-hidden="true">${navIcon(n.icon || "theme")}</span><span>${esc(n.label)}</span></div>
              <div class="lucky-nav-theme-row">${themeToggleHTML("luckyThemeSide")}</div>
            </div>`;
          }
          return `<button type="button" class="lucky-nav-btn ${n.id === view ? "on" : ""}" data-lucky-nav="${esc(n.id)}"><span class="lucky-nav-ico" aria-hidden="true">${navIcon(n.icon)}</span><span class="lucky-nav-label">${esc(n.label)}</span></button>`;
        }).join("")}
        <button type="button" class="lucky-nav-btn" data-lucky-nav="logout"><span class="lucky-nav-ico" aria-hidden="true">${navIcon("logout")}</span><span class="lucky-nav-label">Logout</span></button>
      </div>
    </div>`;
  }

  function renderDashboard() {
    const st = cache.stats || {
      totalCreators: 0,
      pendingEditing: 0,
      completed: 0,
      underReview: 0
    };
    const d = st.display || {
      totalCreators: padStat(st.totalCreators),
      pendingEditing: padStat(st.pendingEditing),
      completed: padStat(st.completed),
      underReview: padStat(st.underReview)
    };
    return `<div class="crm-panel-view lucky-studio-view">
      <div class="ed-stat-grid" aria-label="Studio stats">
        <article class="ed-stat-card blue"><b>${esc(d.totalCreators)}</b><span>Total Creators</span></article>
        <article class="ed-stat-card peach"><b>${esc(d.pendingEditing)}</b><span>Pending Editing</span></article>
        <article class="ed-stat-card green"><b>${esc(d.completed)}</b><span>Completed</span></article>
        <article class="ed-stat-card lavender"><b>${esc(d.underReview)}</b><span>Under Review</span></article>
      </div>
      <div class="ed-panel">
        <h3>Workflow snapshot</h3>
        <p class="ed-lead">Live counts from creator staff and Editor workflow items. Empty desks show 00 — never sample numbers.</p>
        <p class="muted" style="margin:0;color:var(--crm-muted)">${cache.loaded ? `${cache.items.length} item${cache.items.length === 1 ? "" : "s"} loaded` : "Loading…"}</p>
      </div>
    </div>`;
  }

  /** Photo tiles for every creator; `openAttr` is the click hook (creator files vs final uploads). */
  function creatorTilesHTML(openAttr) {
    const rows = creatorsForTiles();
    return rows.length
      ? rows.map((c) => {
          const name = c.name || "Creator";
          const photo = resolveCreatorPhoto(c);
          const initials = creatorInitials(name);
          const face = photo
            ? `<img class="lucky-creator-photo" src="${esc(photo)}" alt="" loading="lazy" onerror="this.remove()">`
            : "";
          return `<button type="button" class="lucky-creator-tile" ${openAttr}="${esc(c.email || "")}" role="listitem">
            <div class="lucky-creator-avatar" aria-hidden="true">
              <span class="lucky-creator-initials">${esc(initials)}</span>
              ${face}
            </div>
            <div class="lucky-creator-name">${esc(name)}</div>
          </button>`;
        }).join("")
      : `<p class="ed-empty lucky-creator-empty">No creators in the staff roster yet.</p>`;
  }

  function renderCreators() {
    const tiles = creatorTilesHTML("data-lucky-open-creator");
    return `<div class="crm-panel-view lucky-studio-view">
      <div class="ed-panel lucky-creators-panel">
        <h3>Creators</h3>
        <p class="ed-lead">Open a creator for scripts and recording submissions.</p>
        ${studioErrorHTML()}
        <div class="lucky-creator-grid" role="list">${tiles}</div>
      </div>
    </div>`;
  }

  /* ---------- Final Video Uploads: creator tiles → per-creator upload + list (desk333) ---------- */
  let finalUpload = null; // { email, files: [{ name, size, loaded, state, error }] }
  const FINAL_VIDEO_EXT = /\.(mp4|m4v|mov|webm|mkv|avi|wmv|mpe?g|3gp)$/i;

  function isFinalVideoFile(f) {
    return !!f && (String(f.type || "").startsWith("video/") || FINAL_VIDEO_EXT.test(String(f.name || "")));
  }

  function finalUid() {
    return `edv_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  }

  function finalMediaKey(email, id, filename) {
    const who = String(email || "creator").toLowerCase().replace(/[^a-z0-9._-]+/g, "-").slice(0, 80) || "creator";
    const base = String(filename || "video.mp4").replace(/[^A-Za-z0-9._-]+/g, "-").replace(/-+/g, "-").replace(/^\.+/, "").slice(0, 80) || "video.mp4";
    return `creator-studio/final/${who}/${id}/${base}`;
  }

  function mediaUrlFor(key) {
    return "/api/media/" + key.split("/").map(encodeURIComponent).join("/");
  }

  function isOwnMedia(url) {
    return /^\/api\/media\//.test(String(url || ""));
  }

  function titleFromFile(name) {
    return String(name || "Final video").replace(/\.[^.]+$/, "").replace(/[_]+/g, " ").trim().slice(0, 200) || "Final video";
  }

  function creatorItems(email) {
    const mail = String(email || "").toLowerCase();
    return (cache.items || [])
      .filter((it) => String(it.creatorEmail || "").toLowerCase() === mail)
      .sort((a, b) => String(b.createdAt || b.updatedAt || "").localeCompare(String(a.createdAt || a.updatedAt || "")));
  }

  function canDeleteItem(it) {
    const me = String((cache.actor && cache.actor.email) || (session() && session().email) || "").toLowerCase();
    return !it.editorEmail || String(it.editorEmail).toLowerCase() === me;
  }

  function renderUploads() {
    return `<div class="crm-panel-view lucky-studio-view">
      <div class="ed-panel lucky-creators-panel">
        <h3>Final Video Uploads</h3>
        <p class="ed-lead">Pick a creator to upload their final edited videos.</p>
        ${studioErrorHTML()}
        <div class="lucky-creator-grid" role="list">${creatorTilesHTML("data-lucky-open-upload")}</div>
      </div>
    </div>`;
  }

  function finalUploadRowHTML(f) {
    const pct = f.state === "done" || f.state === "saving" ? 100 : (f.size ? Math.min(100, Math.floor((f.loaded / f.size) * 100)) : 0);
    const label = f.state === "queued" ? "Waiting" : f.state === "saving" ? "Saving…" : f.state === "done" ? "Done" : f.state === "error" ? "Failed" : `${pct}%`;
    const meta = f.state === "error" ? esc(f.error || "Upload failed") : `${esc(fmtBytes(Math.min(f.loaded, f.size)))} of ${esc(fmtBytes(f.size))}`;
    return `<li class="crm-upload-row is-${esc(f.state)}">
      <div class="crm-upload-progress-head"><b title="${esc(f.name)}">${esc(f.name)}</b><span>${esc(label)}</span></div>
      <div class="crm-upload-bar" role="progressbar" aria-label="${esc(f.name)}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}"><span style="width:${pct}%"></span></div>
      <div class="crm-upload-progress-meta">${meta}</div>
    </li>`;
  }

  function finalUploadHTML(email) {
    if (!finalUpload || finalUpload.email !== email) return "";
    const total = finalUpload.files.length;
    const done = finalUpload.files.filter((f) => f.state === "done").length;
    return `<div class="crm-upload-progress lucky-upload-progress">
      <div class="crm-upload-progress-head"><b>Uploading ${total} video${total === 1 ? "" : "s"}</b><span>${done} of ${total} done</span></div>
      <ul class="crm-upload-rows">${finalUpload.files.map(finalUploadRowHTML).join("")}</ul>
      <p class="crm-upload-progress-note">Keep this page open until the upload finishes.</p>
    </div>`;
  }

  function paintFinalUpload() {
    const box = document.getElementById("luckyFinalUpload");
    if (box && finalUpload) box.innerHTML = finalUploadHTML(finalUpload.email);
    else if (box) box.innerHTML = "";
  }

  function finalItemRowHTML(it) {
    const url = it.videoUrl || "";
    const own = isOwnMedia(url);
    const view = url
      ? (own
        ? `<button type="button" class="lucky-file-btn" data-lucky-video-view data-name="${esc(it.title)}" data-src="${esc(withQuery(url, "download=0"))}">View</button>`
        : `<a class="lucky-file-btn" href="${esc(url)}" target="_blank" rel="noopener noreferrer">View</a>`)
      : "";
    const dl = url && own
      ? `<a class="lucky-file-btn" href="${esc(url)}" download="${esc(it.title || "video")}" rel="noopener">Download</a>`
      : "";
    const del = canDeleteItem(it)
      ? `<button type="button" class="lucky-file-btn lucky-file-btn-danger" data-lucky-final-delete="${esc(it.id)}" data-title="${esc(it.title)}">Delete</button>`
      : "";
    return `<li class="lucky-file-row">
        <div class="lucky-file-meta">
          <b title="${esc(it.title)}">${esc(it.title)}</b>
          <span>${esc(fmtWhen(it.createdAt || it.updatedAt))} · ${statusBadge(it.status)}</span>
        </div>
        <div class="lucky-file-actions">${view}${dl}${del}</div>
      </li>`;
  }

  function renderUploadDetail() {
    const email = currentUploadEmail();
    const creator = (cache.creators || []).find((c) => String(c.email || "").toLowerCase() === email) || { email, name: email };
    const name = creator.name || email || "Creator";
    const photo = resolveCreatorPhoto(creator);
    const face = photo ? `<img class="lucky-creator-photo" src="${esc(photo)}" alt="" loading="lazy" onerror="this.remove()">` : "";
    const items = creatorItems(email);
    const list = !cache.loaded
      ? `<p class="muted" style="color:var(--crm-muted)">Loading videos…</p>`
      : items.length
        ? `<ul class="lucky-file-list">${items.map(finalItemRowHTML).join("")}</ul>`
        : `<p class="ed-empty lucky-creator-empty">No final videos for ${esc(name)} yet.</p>`;
    return `<div class="crm-panel-view lucky-studio-view lucky-creator-detail">
      <div class="lucky-creator-detail-head">
        <button type="button" class="lucky-back-btn" data-lucky-nav="uploads">← Final Video Uploads</button>
        <div class="lucky-creator-detail-who">
          <div class="lucky-creator-avatar" aria-hidden="true">
            <span class="lucky-creator-initials">${esc(creatorInitials(name))}</span>
            ${face}
          </div>
          <div>
            <h3>${esc(name)}</h3>
            <p class="ed-lead" style="margin:0">${esc(email)}</p>
          </div>
        </div>
      </div>
      <section class="ed-panel lucky-creator-section">
        <label class="lucky-final-drop" data-lucky-final-drop>
          <input type="file" accept="video/*" multiple hidden data-lucky-final-input>
          <span class="lucky-final-drop-ico" aria-hidden="true">${navIcon("upload")}</span>
          <strong>Drag &amp; drop final videos here</strong>
          <span>or click to browse — they upload straight to ${esc(name)} and go to Approval &amp; Review</span>
        </label>
        <div id="luckyFinalUpload" aria-live="polite">${finalUploadHTML(email)}</div>
      </section>
      <section class="ed-panel lucky-creator-section">
        <h3>Final videos <span class="lucky-tab-count">${items.length.toLocaleString("en-IN")}</span></h3>
        ${list}
      </section>
    </div>`;
  }

  function warnLeaveFinalUpload(e) {
    if (!finalUpload) return;
    e.preventDefault();
    e.returnValue = "";
  }

  async function uploadFinalVideos(email, fileList) {
    const mail = String(email || "").toLowerCase();
    if (!mail) return;
    const all = Array.from(fileList || []);
    const files = all.filter(isFinalVideoFile);
    if (!files.length) {
      alert("Final Video Uploads accept video files only.");
      return;
    }
    if (finalUpload) {
      alert("Videos are already uploading. Please wait for them to finish.");
      return;
    }
    if (typeof putMediaRemote !== "function" || typeof mediaRemoteReady !== "function" || !(await mediaRemoteReady().catch(() => false))) {
      alert("Video storage is not available right now. Please try again later.");
      return;
    }
    const creator = (cache.creators || []).find((c) => String(c.email || "").toLowerCase() === mail);
    finalUpload = {
      email: mail,
      files: files.map((f) => ({ name: f.name || "video", size: Number(f.size) || 0, loaded: 0, state: "queued", error: "" }))
    };
    window.addEventListener("beforeunload", warnLeaveFinalUpload);
    paintFinalUpload();
    let lastPaint = 0;
    let trailing = null;
    const tick = (force) => {
      const now = Date.now();
      if (force || now - lastPaint > 150) {
        lastPaint = now;
        if (trailing) { clearTimeout(trailing); trailing = null; }
        paintFinalUpload();
      } else if (!trailing) {
        trailing = setTimeout(() => { trailing = null; lastPaint = Date.now(); paintFinalUpload(); }, 150);
      }
    };
    const entries = finalUpload.files;
    let saveChain = Promise.resolve();
    let next = 0;
    const worker = async () => {
      while (next < files.length) {
        const i = next++;
        const f = files[i];
        const entry = entries[i];
        entry.state = "uploading";
        tick(true);
        try {
          const id = finalUid();
          const key = finalMediaKey(mail, id, f.name);
          const typed = f.type ? f : new File([f], f.name || "video.mp4", { type: "video/mp4" });
          await putMediaRemote(key, typed, (frac) => {
            entry.loaded = Math.round(entry.size * Math.max(0, Math.min(1, frac)));
            if (frac >= 1) entry.state = "saving";
            tick(frac >= 1);
          });
          entry.state = "saving";
          tick(true);
          // Uploads run two at a time, but saves go one by one so they never race each other.
          const save = saveChain.then(() => api("POST", {
            id,
            creatorEmail: mail,
            creatorName: creator ? creator.name : "",
            title: titleFromFile(f.name),
            videoUrl: mediaUrlFor(key),
            note: "",
            submitForReview: true
          }));
          saveChain = save.catch(() => {});
          const res = await save;
          if (!res.ok) throw new Error(res.error || "Could not save the video");
          if (Array.isArray(res.items)) cache.items = res.items;
          entry.loaded = entry.size;
          entry.state = "done";
        } catch (err) {
          entry.state = "error";
          entry.error = String((err && err.message) || "Upload failed");
        }
        tick(true);
      }
    };
    try {
      await Promise.all(Array.from({ length: Math.min(2, files.length) }, worker));
    } finally {
      if (trailing) clearTimeout(trailing);
      finalUpload = null;
      window.removeEventListener("beforeunload", warnLeaveFinalUpload);
    }
    await refreshData().catch(() => {});
    if (active && currentUploadEmail() === mail) renderShell({ force: true });
    const failed = entries.filter((e) => e.state === "error");
    const skipped = all.length - files.length;
    if (failed.length || skipped) {
      const lines = failed.map((e) => `• ${e.name}: ${e.error}`);
      if (skipped) lines.push(`• ${skipped} file(s) skipped — video files only`);
      alert(`Some files were not uploaded:\n${lines.join("\n")}`);
    }
  }

  async function deleteFinalVideo(id, title) {
    if (!id) return;
    if (!window.confirm(`Delete "${title || "this video"}"?\n\nThe video file will be removed for everyone and this can't be undone.`)) return;
    const res = await api("DELETE", { id });
    if (!res.ok) {
      alert(res.error || "Delete failed");
      return;
    }
    if (Array.isArray(res.items)) cache.items = res.items;
    await refreshData().catch(() => {});
    renderShell({ force: true });
  }

  function renderReview() {
    const list = (cache.items || []).filter((x) =>
      x.status === "under_review" || x.status === "changes_requested" || x.status === "completed" || x.status === "pending_editing"
    );
    const rows = list.length
      ? list.map((it) => `<tr>
          <td><strong>${esc(it.title)}</strong><div class="muted" style="color:var(--crm-muted)">${esc(it.creatorName || it.creatorEmail)}</div>
            ${it.reviewNote ? `<div class="muted" style="margin-top:4px;color:var(--crm-muted)">Note: ${esc(it.reviewNote)}</div>` : ""}
          </td>
          <td>${it.videoUrl ? `<a href="${esc(it.videoUrl)}" target="_blank" rel="noopener">Open</a>` : "—"}</td>
          <td>${statusBadge(it.status)}</td>
          <td class="ed-actions">
            ${it.status === "under_review" ? `
              <button type="button" class="crm-btn crm-btn-primary crm-btn-sm" data-lucky-approve="${esc(it.id)}">Approve</button>
              <button type="button" class="crm-btn crm-btn-ghost crm-btn-sm" data-lucky-changes="${esc(it.id)}">Request changes</button>
            ` : ""}
            ${(it.status === "changes_requested" || it.status === "pending_editing") ? `
              <button type="button" class="crm-btn crm-btn-ghost crm-btn-sm" data-lucky-submit="${esc(it.id)}">Submit for review</button>
            ` : ""}
          </td>
        </tr>`).join("")
      : `<tr><td colspan="4" class="ed-empty">Nothing in review yet.</td></tr>`;
    return `<div class="crm-panel-view lucky-studio-view">
      <div class="ed-panel">
        <h3>Approval &amp; Review</h3>
        <p class="ed-lead">Approve final cuts or request changes. Editors see the updated status on their desk.</p>
        <div style="overflow:auto">
          <table class="ed-table">
            <thead><tr><th>Item</th><th>Video</th><th>Status</th><th>Actions</th></tr></thead>
            <tbody>${rows}</tbody>
          </table>
        </div>
      </div>
    </div>`;
  }

  function bindViewHandlers() {
    const form = $("#luckyUploadForm");
    if (form) {
      form.addEventListener("submit", (e) => {
        e.preventDefault();
        submitUpload(form, true);
      });
    }
    $("#luckySaveDraft")?.addEventListener("click", () => {
      const f = $("#luckyUploadForm");
      if (f) submitUpload(f, false);
    });
  }

  async function submitUpload(form, forReview) {
    const msg = $("#luckyUploadMsg");
    const fd = new FormData(form);
    const creatorEmail = String(fd.get("creatorEmail") || "").trim().toLowerCase();
    const creator = (cache.creators || []).find((c) => c.email === creatorEmail);
    const payload = {
      creatorEmail,
      creatorName: creator ? creator.name : "",
      title: String(fd.get("title") || "").trim(),
      videoUrl: String(fd.get("videoUrl") || "").trim(),
      note: String(fd.get("note") || "").trim(),
      status: forReview ? "under_review" : "pending_editing",
      submitForReview: !!forReview
    };
    if (!payload.creatorEmail || !payload.title || !payload.videoUrl) {
      if (msg) msg.textContent = "Creator, title, and video URL are required";
      return;
    }
    if (msg) msg.textContent = "Saving…";
    try {
      const res = await api("POST", payload);
      if (!res.ok) {
        if (msg) msg.textContent = res.error || "Save failed";
        return;
      }
      if (msg) {
        msg.style.color = "var(--crm-green)";
        msg.textContent = forReview ? "Submitted for review" : "Saved as pending editing";
      }
      form.reset();
      await refreshData();
      renderShell();
    } catch (err) {
      if (msg) msg.textContent = err.message || "Network error";
    }
  }

  async function patchItem(id, action, reviewNote) {
    const res = await api("PATCH", { id, action, reviewNote: reviewNote || "" });
    if (!res.ok) {
      window.alert(res.error || "Update failed");
      return;
    }
    await refreshData();
    renderShell();
  }

  function renderShell(opts) {
    if (!active) return;
    const force = !!(opts && opts.force);
    const s = session();
    if (!s || !isLucky(s)) {
      deactivate();
      return;
    }
    applyTheme(getTheme());
    document.body.classList.add("lucky-studio-body");
    setPublicSiteVisible(false);
    setSideBrand();
    const view = currentView();
    const key = paintKey(view);
    // Skip identical paints — live-sync / double hash listeners used to re-trigger crmFadeUp.
    if (!force && key && key === lastPaintKey && $("#crmView")?.querySelector(".lucky-studio-view")) {
      return;
    }
    lastPaintKey = key;
    const detailEmail = currentCreatorEmail();
    const detailCreator = detailEmail
      ? ((cache.creators || []).find((c) => String(c.email || "").toLowerCase() === detailEmail) || { name: detailEmail })
      : null;
    const uploadEmail = currentUploadEmail();
    const uploadCreator = uploadEmail
      ? ((cache.creators || []).find((c) => String(c.email || "").toLowerCase() === uploadEmail) || { name: uploadEmail })
      : null;
    const titles = {
      dashboard: ["Bizgarh Creator Studio", "EDITOR WORKSPACE · DASHBOARD"],
      creators: ["Creators", "Creators you work with"],
      "creator-detail": [detailCreator?.name || "Creator", "Scripts · Recording submissions"],
      uploads: ["Final Video Uploads", "Pick a creator to upload final videos"],
      "upload-detail": [uploadCreator?.name || "Final Video Uploads", "Final video uploads"],
      review: ["Approval & Review", "Statuses across the edit → review loop"]
    };
    const meta = titles[view] || titles.dashboard;
    const title = $("#crmPageTitle");
    const sub = $("#crmPageSub");
    const who = $("#crmWho");
    if (title) title.textContent = meta[0];
    if (sub) sub.textContent = meta[1];
    if (who) {
      who.removeAttribute("data-crm-open-profile");
      who.removeAttribute("role");
      who.removeAttribute("tabindex");
      const whoName = s.name || "Lucky Yadav";
      const whoPhoto = resolveCreatorPhoto({ email: s.email, name: whoName, photo: s.photo });
      // Same DP as the Control sub-admin profile; initials if none is set or it fails to load.
      const whoInitials = `<span class="lucky-who-initials" aria-hidden="true"${whoPhoto ? " hidden" : ""}>${esc(creatorInitials(whoName))}</span>`;
      const whoFace = whoPhoto
        ? `<img src="${esc(whoPhoto)}" alt="" onerror="this.remove();var n=document.querySelector('#crmWho .lucky-who-initials');if(n)n.hidden=false">${whoInitials}`
        : whoInitials;
      who.innerHTML = `${whoFace}<span><b>${esc(whoName)}</b><small>${esc(s.email || "")}</small></span>`;
    }
    renderNav(view === "creator-detail" ? "creators" : view === "upload-detail" ? "uploads" : view);
    const root = $("#crmView");
    if (!root) return;
    if (view === "creator-detail") root.innerHTML = renderCreatorDetail();
    else if (view === "upload-detail") root.innerHTML = renderUploadDetail();
    else if (view === "creators") root.innerHTML = renderCreators();
    else if (view === "uploads") root.innerHTML = renderUploads();
    else if (view === "review") root.innerHTML = renderReview();
    else root.innerHTML = renderDashboard();
    bindViewHandlers();
  }

  function ensureHandlers() {
    if (handlersBound) return;
    handlersBound = true;
    document.addEventListener("click", (e) => {
      if (!active) return;
      const scriptView = e.target.closest("[data-lucky-script-view]");
      if (scriptView) {
        e.preventDefault();
        const viewer = window.CreatorCrm && window.CreatorCrm.openScriptViewer;
        const path = scriptView.getAttribute("data-download-path") || "";
        if (viewer) viewer(scriptView.getAttribute("data-id"), scriptView.getAttribute("data-name"), path);
        else if (path) window.open(path + (path.includes("?") ? "&" : "?") + "download=0", "_blank", "noopener");
        return;
      }
      const themeBtn = e.target.closest(".crm-theme-toggle");
      if (themeBtn && themeBtn.closest(".lucky-studio-nav")) {
        e.preventDefault();
        e.stopPropagation();
        const opt = e.target.closest(".crm-theme-opt");
        let next = opt ? opt.getAttribute("data-val") : null;
        if (!next) next = themeBtn.getAttribute("data-theme") === "light" ? "dark" : "light";
        applyTheme(next);
        return;
      }
      const openUpload = e.target.closest("[data-lucky-open-upload]");
      if (openUpload) {
        e.preventDefault();
        openUploadCreator(openUpload.getAttribute("data-lucky-open-upload"));
        return;
      }
      const finalDelete = e.target.closest("[data-lucky-final-delete]");
      if (finalDelete) {
        e.preventDefault();
        deleteFinalVideo(finalDelete.getAttribute("data-lucky-final-delete"), finalDelete.getAttribute("data-title"));
        return;
      }
      const openCreator = e.target.closest("[data-lucky-open-creator]");
      if (openCreator) {
        e.preventDefault();
        openCreatorDetail(openCreator.getAttribute("data-lucky-open-creator"));
        return;
      }
      const tabBtn = e.target.closest("[data-lucky-tab]");
      if (tabBtn) {
        e.preventDefault();
        selectDetailTab(tabBtn.getAttribute("data-lucky-tab"), false);
        return;
      }
      const more = e.target.closest("[data-lucky-more]");
      if (more) {
        e.preventDefault();
        const kind = more.getAttribute("data-lucky-more");
        const from = detailUi.limit[kind] || DETAIL_PAGE;
        detailUi.limit[kind] = from + DETAIL_PAGE;
        refreshDetailList(kind, { append: true, from });
        return;
      }
      const videoView = e.target.closest("[data-lucky-video-view]");
      if (videoView) {
        e.preventDefault();
        openVideoPreview(videoView.getAttribute("data-name"), videoView.getAttribute("data-src"));
        return;
      }
      const nav = e.target.closest("[data-lucky-nav]");
      if (nav) {
        e.preventDefault();
        goView(nav.getAttribute("data-lucky-nav"));
        document.body.classList.remove("crm-nav-open");
        return;
      }
      const submit = e.target.closest("[data-lucky-submit]");
      if (submit) {
        e.preventDefault();
        patchItem(submit.getAttribute("data-lucky-submit"), "submit_review");
        return;
      }
      const approve = e.target.closest("[data-lucky-approve]");
      if (approve) {
        e.preventDefault();
        patchItem(approve.getAttribute("data-lucky-approve"), "approve");
        return;
      }
      const changes = e.target.closest("[data-lucky-changes]");
      if (changes) {
        e.preventDefault();
        const note = window.prompt("What should the editor change?", "") || "";
        patchItem(changes.getAttribute("data-lucky-changes"), "request_changes", note);
      }
    });
    document.addEventListener("change", (e) => {
      if (!active) return;
      const input = e.target instanceof Element ? e.target.closest("[data-lucky-final-input]") : null;
      if (!input) return;
      const files = Array.from(input.files || []);
      input.value = "";
      if (files.length) uploadFinalVideos(currentUploadEmail(), files);
    });
    const dropZoneFrom = (e) => (active && e.target instanceof Element ? e.target.closest("[data-lucky-final-drop]") : null);
    document.addEventListener("dragover", (e) => {
      const zone = dropZoneFrom(e);
      if (!zone) return;
      e.preventDefault();
      zone.classList.add("is-over");
    });
    document.addEventListener("dragleave", (e) => {
      const zone = dropZoneFrom(e);
      if (zone && !zone.contains(e.relatedTarget)) zone.classList.remove("is-over");
    });
    document.addEventListener("drop", (e) => {
      const zone = dropZoneFrom(e);
      if (!zone) return;
      e.preventDefault();
      zone.classList.remove("is-over");
      const files = Array.from((e.dataTransfer && e.dataTransfer.files) || []);
      if (files.length) uploadFinalVideos(currentUploadEmail(), files);
    });
    document.addEventListener("input", (e) => {
      if (!active) return;
      const input = e.target instanceof Element ? e.target.closest("[data-lucky-script-search]") : null;
      if (!input) return;
      clearTimeout(detailSearchTimer);
      detailSearchTimer = setTimeout(() => {
        const q = String(input.value || "").trim();
        if (q === detailUi.q) return;
        detailUi.q = q;
        detailUi.limit.scripts = DETAIL_PAGE;
        refreshDetailList("scripts");
      }, 120);
    });
    document.addEventListener("keydown", (e) => {
      if (!active) return;
      const tab = e.target instanceof Element ? e.target.closest("[data-lucky-tab]") : null;
      if (!tab || !["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) return;
      e.preventDefault();
      const order = ["scripts", "recordings"];
      const cur = order.indexOf(tab.getAttribute("data-lucky-tab"));
      const next = e.key === "Home" ? 0 : e.key === "End" ? order.length - 1
        : (cur + (e.key === "ArrowRight" ? 1 : -1) + order.length) % order.length;
      selectDetailTab(order[next], true);
    });
    window.addEventListener("hashchange", () => {
      if (!active || !session()) return;
      if (hashRenderLock) return; // goView already painted once
      renderShell({ force: true });
    });
  }

  function activate() {
    const s = session();
    if (!isLucky(s)) return false;
    // Never take over Control owner-desk embeds.
    if (document.documentElement.classList.contains("control-html")) return false;
    if (typeof CreatorCrm !== "undefined" && CreatorCrm.isOwnerMounted && CreatorCrm.isOwnerMounted()) return false;
    const already = active;
    active = true;
    ensureHandlers();
    document.body.classList.add("lucky-studio-body");
    setPublicSiteVisible(false);
    setSideBrand();
    // First mount: paint immediately, then refresh workflow once.
    // Re-activate while already live: only re-fetch; skip identical paint.
    if (!already) renderShell({ force: true });
    refreshData()
      .then(() => renderShell(already ? undefined : { force: true }))
      .catch(() => {});
    return true;
  }

  function deactivate() {
    if (!active) return;
    active = false;
    lastPaintKey = "";
    document.body.classList.remove("lucky-studio-body");
    setPublicSiteVisible(true);
    restoreSideBrand();
  }

  function shouldActivate(staff) {
    if (document.documentElement.classList.contains("control-html")) return false;
    if (typeof CreatorCrm !== "undefined" && CreatorCrm.isOwnerMounted && CreatorCrm.isOwnerMounted()) return false;
    return isLucky(staff || session());
  }

  window.LuckyStudio = {
    activate,
    deactivate,
    render: renderShell,
    refresh: refreshData,
    isActive: () => active,
    shouldActivate,
    isLucky
  };
})();

/* cache-bust desk316: Lucky Yadav Creator Studio on /creator */
/* cache-bust desk316: compact frosted stats + polished icon sidebar */
/* cache-bust desk316: Lucky Studio dark-theme contrast */
/* cache-bust desk316: Creators page photo tiles (exclude Lucky) */
/* cache-bust desk316: stop Creator Studio shell flicker (hash/live-sync) */
/* cache-bust desk316: per-creator Scripts + Recording Submissions (read-only) */
/* cache-bust desk323: Scripts line + View (shared viewer) in Lucky Studio */
/* cache-bust desk325: Lucky DP in the header chip */
/* cache-bust desk327: creator detail Scripts / Recording Submissions tabs + search + video preview */
/* cache-bust desk333: Final Video Uploads — creator tiles, direct upload, view/download/delete */
/* cache-bust desk334: creator DPs from the live staff doc + fresh stock photo URLs */
/* cache-bust desk335: fresh /img DP URLs + roster fallback and error note when studio data fails */
