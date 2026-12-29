/* Lucky Yadav Creator Studio — desk316. Editor CRM layout gated to Lucky only on /creator. */
(function () {
  const NAV = [
    { id: "dashboard", label: "Dashboard", icon: "dash" },
    { id: "creators", label: "Creators", icon: "users" },
    { id: "auto", label: "Auto Edit", icon: "spark" }, // desk377: js/lucky-auto-edit.js
    { id: "uploads", label: "Final Video Uploads", icon: "upload" },
    { id: "review", label: "Approval & Review", icon: "check" },
    { id: "theme", label: "Theme", action: "theme-sidebar", icon: "theme" }
  ];

  const NAV_ICONS = {
    dash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.5"/></svg>',
    users: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-1.2A3.8 3.8 0 0 0 12.2 16H7.8A3.8 3.8 0 0 0 4 19.8V21"/><circle cx="10" cy="8" r="3.2"/><path d="M20 21v-1.1a3.2 3.2 0 0 0-2.4-3.1"/><path d="M16.5 5.2a3.2 3.2 0 0 1 0 5.6"/></svg>',
    upload: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 16V5"/><path d="M8.5 8.5 12 5l3.5 3.5"/><path d="M5 19h14"/></svg>',
    spark: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4.5 12.7 9.3 17.5 11l-4.8 1.7L11 17.5l-1.7-4.8L4.5 11l4.8-1.7z"/><path d="M18.5 15.5v4M16.5 17.5h4"/></svg>',
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 11.5 11 14l4.5-5"/><circle cx="12" cy="12" r="8.25"/></svg>',
    theme: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2.8v2.2M12 19v2.2M4.9 4.9l1.6 1.6M17.5 17.5l1.6 1.6M2.8 12h2.2M19 12h2.2M4.9 19.1l1.6-1.6M17.5 6.5l1.6-1.6"/></svg>',
    logout: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M10 5H6.8A1.8 1.8 0 0 0 5 6.8v10.4A1.8 1.8 0 0 0 6.8 19H10"/><path d="M14 16l4-4-4-4"/><path d="M18 12H10"/></svg>'
  };

  function navIcon(key) {
    return NAV_ICONS[key] || NAV_ICONS.dash;
  }

  const STATUS_LABEL = {
    under_review: "Under Review",
    editing: "Editing",
    post_review: "Post Review", // desk345: your edit is with the Main Admin
    client_review: "Client Review",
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
      pack ? `${(pack.scripts || []).length}:${(pack.longScripts || []).length}:${(pack.recordings || []).length}:${pack.loaded ? 1 : 0}:${pack.error || ""}` : "",
      cache.loaded ? "1" : "0",
      cache.error || "",
      (cache.items || []).length,
      (cache.creators || []).length,
      d.totalCreators || stats.totalCreators || "",
      d.editing || stats.editing || "",
      stats.postReview || "",
      d.clientReview || stats.clientReview || "",
      d.completed || stats.completed || "",
      d.underReview || stats.underReview || "",
      (cache.items || []).map((it) => `${it.id}:${it.status}:${it.updatedAt || ""}`).join(","),
      view === "upload-detail" ? selectedTarget(currentUploadEmail()) : ""
    ].join("|");
  }

  const $ = (sel, root) => (root || (embed && embed.host) || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || (embed && embed.host) || document).querySelectorAll(sel));

  /* ---------- desk373: the same studio inside Control (Sub-admins → CRM → Lucky) ----------
   * Control owns the page's address (#crm/<email>) and theme, so while embedded the studio keeps
   * its own "hash" here, paints inside the host and asks the server for Lucky's own list. */
  let embed = null; // { host, staff, hash }
  const EMBED_HASH_KEY = "luckyOwnerDeskHash";
  const onControl = () => document.documentElement.classList.contains("control-html");

  function currentHash() {
    return String(embed ? embed.hash : location.hash || "").replace(/^#/, "").trim();
  }

  function setHash(next) {
    if (!embed) { location.hash = next; return; }
    embed.hash = String(next || "");
    try { sessionStorage.setItem(EMBED_HASH_KEY, embed.hash); } catch { /* private mode */ }
  }

  function mountOwner(host, staff) {
    if (!host || !onControl() || !isLucky(staff)) return false;
    let hash = "";
    try { hash = sessionStorage.getItem(EMBED_HASH_KEY) || ""; } catch { /* private mode */ }
    embed = { host, staff, hash };
    active = true;
    lastPaintKey = "";
    const desk = host.querySelector(".owner-crm-desk");
    if (desk) desk.classList.add("lucky-studio-desk");
    ensureHandlers();
    startLive();
    renderShell({ force: true });
    refreshData()
      .then(() => { if (active) renderShell({ force: true }); })
      .catch(() => {});
    return true;
  }

  function unmountOwner() {
    if (!embed) return;
    closeVideoPreview();
    embed = null;
    active = false;
    lastPaintKey = "";
  }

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
    if (embed) return embed.staff;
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
    if (onControl()) return document.documentElement.getAttribute("data-control-theme") === "dark" ? "dark" : "light";
    try {
      return localStorage.getItem(THEME_KEY) === "light" ? "light" : "dark";
    } catch {
      return "dark";
    }
  }

  function applyTheme(theme) {
    if (onControl()) return; // Control (and the CRM host) own the theme there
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
    return parseUploadHash(currentHash());
  }

  function openUploadCreator(email) {
    const mail = String(email || "").trim().toLowerCase();
    if (!mail) return;
    withHashRenderLock(() => {
      setHash("uploads/" + encodeURIComponent(mail));
      renderShell({ force: true });
    });
  }

  function currentView() {
    const h = currentHash();
    if (parseCreatorHash(h)) return "creator-detail";
    if (parseUploadHash(h)) return "upload-detail";
    if (NAV.some((n) => n.id === h && n.id !== "theme")) return h;
    return "dashboard";
  }

  function currentCreatorEmail() {
    return parseCreatorHash(currentHash());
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
      setHash(next);
      renderShell({ force: true });
    });
  }

  function openCreatorDetail(email) {
    const mail = String(email || "").trim().toLowerCase();
    if (!mail) return;
    withHashRenderLock(() => {
      setHash("creator/" + encodeURIComponent(mail));
      renderShell({ force: true });
    });
  }

  async function fetchCreatorStudio(email) {
    const mail = String(email || "").trim().toLowerCase();
    const res = await fetch(`/api/creator/studio?creatorEmail=${encodeURIComponent(mail)}${onControl() ? "&view=lucky" : ""}`, {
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
    const scripts = Array.isArray(data.scripts) ? data.scripts : [];
    const pack = {
      scripts: scripts.filter((r) => r.format !== "long"), // desk375: short video scripts
      longScripts: scripts.filter((r) => r.format === "long"),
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
  const RECORDINGS_LINE = "Raw videos the Main Admin moved to Editing — preview and download, then edit."; // desk342
  // UI state survives data refreshes; reset when Lucky opens a different creator.
  let detailUi = { email: "", tab: "scripts", q: "", limit: { scripts: DETAIL_PAGE, longScripts: DETAIL_PAGE, recordings: DETAIL_PAGE } };
  let detailSearchTimer = 0;

  function detailState(email) {
    if (detailUi.email !== email) {
      detailUi = { email, tab: "scripts", q: "", limit: { scripts: DETAIL_PAGE, longScripts: DETAIL_PAGE, recordings: DETAIL_PAGE } };
    }
    return detailUi;
  }

  function sortNewest(rows) {
    return rows.slice().sort((a, b) => String(b.uploadedAt || "").localeCompare(String(a.uploadedAt || "")));
  }

  function detailRows(pack, kind) {
    const all = (pack && pack[kind]) || [];
    if (kind === "recordings" || !detailUi.q) return all;
    const q = detailUi.q.toLowerCase();
    return all.filter((r) => String(r.name || "").toLowerCase().includes(q));
  }

  function withQuery(href, extra) {
    return href + (href.includes("?") ? "&" : "?") + extra;
  }

  /** Whose scripts are open: printed at the top of each page. */
  function luckyCreatorName() {
    const email = currentCreatorEmail();
    const creator = (cache.creators || []).find((c) => String(c.email || "").toLowerCase() === email);
    return (creator && creator.name) || email || "";
  }

  function luckyFileRowHTML(kind, r) {
    const href = r.downloadPath || "#";
    const badge = r.source === "control" || r.readOnly ? `<span class="lucky-file-badge">Control</span>` : "";
    const view = kind !== "recordings"
      ? `<button type="button" class="lucky-file-btn" data-lucky-script-view data-id="${esc(r.id)}" data-name="${esc(r.name)}" data-download-path="${esc(r.downloadPath || "")}" data-creator-name="${esc(luckyCreatorName())}">View</button>`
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
      return `<p class="ed-empty lucky-creator-empty">${kind !== "recordings" ? `No ${kind === "longScripts" ? "long" : "short"} video scripts for this creator yet.` : "No videos ready for editing yet. They appear here once the Main Admin moves them to Editing."}</p>`;
    }
    if (!rows.length) {
      return `<p class="ed-empty lucky-creator-empty">No scripts match “${esc(detailUi.q)}”.</p>`;
    }
    const limit = Math.min(detailUi.limit[kind] || DETAIL_PAGE, rows.length);
    const status = kind !== "recordings" && detailUi.q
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
    const search = (pack[tab] || []).length
      ? `<div class="lucky-search">
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4 4"/></svg>
          <input type="search" data-lucky-script-search placeholder="Search scripts by name" aria-label="Search scripts" value="${esc(detailUi.q)}" autocomplete="off">
        </div>`
      : "";
    return `<p class="ed-lead">${esc(SCRIPTS_LINE)}</p>
      ${search}
      <div data-lucky-list-wrap="${esc(tab)}">${luckyListHTML(tab, pack)}</div>`;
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
        ${tabBtn("scripts", "Short Video Scripts")}
        ${tabBtn("longScripts", "Long Video Scripts")}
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
    if (id !== "scripts" && id !== "longScripts" && id !== "recordings") return;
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
    // desk374: a load that hangs must not leave the page waiting for ever (saves are never cut off).
    if (opts.method === "GET" && typeof AbortSignal !== "undefined" && AbortSignal.timeout) opts.signal = AbortSignal.timeout(20000);
    const res = await fetch("/api/editor/workflow" + (onControl() ? "?view=lucky" : ""), opts);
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
    // desk374: the creator list comes from the quick public roster first, so the tiles never wait for
    // (or go missing with) the slower workflow request.
    if (!cache.loaded && !(cache.creators || []).length) {
      rosterCreators().then((rows) => {
        if (!rows.length || cache.loaded) return;
        cache.creators = rows;
        if (active) renderShell();
      });
    }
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
      cache.stats = null; // dashboard shows 00 for every status
      return cache;
    }
    // desk374: an empty list from the server is a failed staff read far more often than a real one.
    let creators = Array.isArray(data.creators) ? data.creators : [];
    if (!creators.length) creators = (cache.creators || []).length ? cache.creators : await rosterCreators();
    cache = {
      items: Array.isArray(data.items) ? data.items : [],
      creators,
      stats: data.stats || null,
      actor: data.actor || null,
      loaded: true
    };
    return cache;
  }

  function studioErrorHTML() {
    return cache.error ? `<p class="lucky-studio-error" role="alert">${esc(cache.error)}</p>` : "";
  }

  /** "post_review" → "Post Review" even if this page is older than the status. */
  function statusLabel(key) {
    return STATUS_LABEL[key] || String(key || "").replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
  }

  function statusBadge(st) {
    const key = String(st || "pending_editing");
    return `<span class="ed-status ${esc(key)}">${esc(statusLabel(key))}</span>`;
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
        <button type="button" class="lucky-nav-btn" ${embed ? "data-owner-crm-back" : `data-lucky-nav="logout"`}><span class="lucky-nav-ico" aria-hidden="true">${navIcon("logout")}</span><span class="lucky-nav-label">${embed ? "Back to list" : "Logout"}</span></button>
      </div>
    </div>`;
  }

  /* desk356: five status cards — icon, big count, label and one line on what it means. No snapshot panel. */
  const STAT_ICONS = {
    eye: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>',
    cut: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M20 4 8.1 15.9M14.5 14.5 20 20M8.1 8.1 12 12"/></svg>',
    inbox: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 12h-6l-2 3h-4l-2-3H2"/><path d="M5.5 5.1 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.5-6.9A2 2 0 0 0 16.8 4H7.2a2 2 0 0 0-1.7 1.1z"/></svg>',
    user: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="m16 11 2 2 4-4"/></svg>',
    done: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="m8 12 3 3 5-6"/></svg>'
  };
  const STAT_CARDS = [
    { key: "underReview", label: "Under Review", hint: "Main Admin is checking the raw video", icon: "eye", tone: "amber" },
    { key: "editing", label: "Editing", hint: "Yours to edit now", icon: "cut", tone: "sky" },
    { key: "postReview", label: "Post Review", hint: "Your edit is with the Main Admin", icon: "inbox", tone: "rose" },
    { key: "clientReview", label: "Client Review", hint: "The creator is checking it", icon: "user", tone: "violet" },
    { key: "completed", label: "Completed", hint: "In the creator's Content Library", icon: "done", tone: "emerald" }
  ];

  function renderDashboard() {
    const st = cache.stats || {};
    const d = st.display || {};
    const val = (k) => (cache.loaded ? d[k] || padStat(st[k]) : "··");
    const cards = STAT_CARDS.map((c) => `<button type="button" class="lucky-stat lucky-stat-${c.tone}" data-lucky-nav="review" title="Open Approval & Review">
        <span class="lucky-stat-top"><span class="lucky-stat-ico" aria-hidden="true">${STAT_ICONS[c.icon]}</span><span class="lucky-stat-label">${esc(c.label)}</span></span>
        <span class="lucky-stat-num">${esc(val(c.key))}</span>
        <span class="lucky-stat-hint">${esc(c.hint)}</span>
      </button>`).join("");
    return `<div class="crm-panel-view lucky-studio-view">
      <div class="lucky-stat-grid" aria-label="Studio stats">${cards}</div>
      ${studioErrorHTML()}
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
      : `<p class="ed-empty lucky-creator-empty">${cache.loaded ? "No creators in the staff roster yet." : "Loading creators…"}</p>`;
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
  /** desk339: every final-video upload in flight or finished, for any creator. */
  const finalQueue = []; // { id, email, file, name, size, loaded, state, error, linkId, ctrl }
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

  function myEmail() {
    return String((cache.actor && cache.actor.email) || (session() && session().email) || "").toLowerCase();
  }

  /* ---------- desk336: editing queue rows (raw video → final cut) ---------- */
  function latestCut(it) {
    const v = Array.isArray(it && it.versions) ? it.versions : [];
    return v[v.length - 1] || null;
  }

  function rawVideoUrl(it, download) {
    if (!it || !it.raw || it.raw.deleted || !it.raw.recordingId) return "";
    return `/api/creator/studio?action=download&kind=recordings&id=${encodeURIComponent(it.raw.recordingId)}&creatorEmail=${encodeURIComponent(it.creatorEmail || "")}${download ? "" : "&download=0"}`;
  }

  function canUploadCut(it) {
    return it && (it.status === "under_review" || it.status === "editing");
  }

  /** Lucky may pull back the last cut only before the admin has acted on it. */
  function canRemoveCut(it) {
    const cut = latestCut(it);
    if (!it || !it.raw || it.status !== "editing" || !cut) return false;
    return !cut.uploadedBy || String(cut.uploadedBy).toLowerCase() === myEmail();
  }

  /** Old final uploads that never had a raw recording can still be deleted outright. */
  function canDeleteItem(it) {
    if (!it || it.raw || (it.status !== "editing" && it.status !== "under_review")) return false;
    return !it.editorEmail || String(it.editorEmail).toLowerCase() === myEmail();
  }

  function feedbackHTML(it) {
    const fb = it && it.feedback;
    const denied = it && it.status === "client_review" && it.creatorDenial;
    if (denied) {
      // desk345: the creator pressed Deny — upload a new edit for it from Final Video Uploads.
      return `<div class="lucky-feedback" role="note"><b>Denied by the creator</b><span>Upload a new edit from Final Video Uploads.</span></div>`;
    }
    if (!fb || !fb.note) return "";
    return `<div class="lucky-feedback" role="note"><b>Changes required · from ${fb.from === "creator" ? "Creator" : "Admin"}</b><span>${esc(fb.note)}</span></div>`;
  }

  /** `where`: "upload" (creator upload page — picks the file here) or "queue" (opens the upload page). */
  /** desk340: Approval & Review rows show the video and its status only — no buttons. */
  function queueRowHTML(it) {
    const cut = latestCut(it);
    const raw = it.raw || null;
    const sub = [
      raw ? (raw.deleted ? "Raw video deleted by creator" : `Raw: ${raw.name || "recording"}`) : "Final upload",
      fmtWhen(it.createdAt || it.updatedAt),
      cut ? `Cut v${cut.n}` : ""
    ].filter(Boolean).map(esc).join(" · ");
    // desk346: never show an unknown status as "Under Review" — print its own name instead.
    const key = String(it.status || "under_review");
    // desk364: the creator's name sits in the middle of the row (title · creator · status).
    const mail = String(it.creatorEmail || "").toLowerCase();
    const who = ((cache.creators || []).find((c) => String(c.email || "").toLowerCase() === mail) || {}).name
      || it.creatorName || mail || "Creator";
    return `<li class="lucky-file-row lucky-queue-row">
        <div class="lucky-file-meta">
          <b title="${esc(it.title)}">${esc(it.title)}</b>
          <span>${sub}</span>
          ${feedbackHTML(it)}
        </div>
        <div class="lucky-queue-creator" title="${esc(mail)}"><small>Creator</small><b>${esc(who)}</b></div>
        <div class="lucky-file-actions"><span class="lucky-status lucky-status-${esc(key)}">${esc(statusLabel(key))}</span></div>
      </li>`;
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

  /* ---------- desk339: upload queue — add files any time, cancel any file ---------- */
  function finalEntriesFor(email) {
    return finalQueue.filter((e) => e.email === email);
  }

  function isActiveEntry(e) {
    return e.state === "queued" || e.state === "uploading" || e.state === "saving";
  }

  function anyFinalUploadActive() {
    return finalQueue.some(isActiveEntry);
  }

  function finalUploadRowHTML(f) {
    const pct = f.state === "done" || f.state === "saving" ? 100 : (f.size ? Math.min(100, Math.floor((f.loaded / f.size) * 100)) : 0);
    const label = f.state === "queued" ? "Waiting" : f.state === "saving" ? "Saving…" : f.state === "done" ? "Done"
      : f.state === "error" ? "Failed" : f.state === "cancelled" ? "Cancelled" : `${pct}%`;
    const meta = f.state === "error" ? esc(f.error || "Upload failed")
      : f.state === "cancelled" ? "Upload cancelled"
        : `${esc(fmtBytes(Math.min(f.loaded, f.size)))} of ${esc(fmtBytes(f.size))}`;
    const cancel = f.state === "queued" || f.state === "uploading"
      ? `<button type="button" class="lucky-file-btn lucky-file-btn-danger lucky-upload-cancel" data-lucky-upload-cancel="${esc(f.id)}">Cancel</button>`
      : "";
    return `<li class="crm-upload-row is-${esc(f.state)}">
      <div class="crm-upload-progress-head"><b title="${esc(f.name)}">${esc(f.name)}</b><span>${esc(label)}${cancel}</span></div>
      <div class="crm-upload-bar" role="progressbar" aria-label="${esc(f.name)}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}"><span style="width:${pct}%"></span></div>
      <div class="crm-upload-progress-meta">${meta}</div>
    </li>`;
  }

  function finalUploadHTML(email) {
    const list = finalEntriesFor(email);
    if (!list.length) return "";
    const total = list.length;
    const done = list.filter((f) => f.state === "done").length;
    const running = list.some(isActiveEntry);
    return `<div class="crm-upload-progress lucky-upload-progress">
      <div class="crm-upload-progress-head"><b>${running ? "Uploading" : "Uploaded"} ${total} video${total === 1 ? "" : "s"}</b>
        <span>${done} of ${total} done</span></div>
      <ul class="crm-upload-rows">${list.map(finalUploadRowHTML).join("")}</ul>
      ${running ? `<p class="crm-upload-progress-note">Keep this page open until the upload finishes. You can add more videos any time.</p>` : ""}
    </div>`;
  }

  function paintFinalUpload() {
    const box = document.getElementById("luckyFinalUpload");
    if (box) box.innerHTML = finalUploadHTML(currentUploadEmail());
  }

  let paintTrailing = null;
  let lastUploadPaint = 0;
  function tickFinalUpload(force) {
    const now = Date.now();
    if (force || now - lastUploadPaint > 150) {
      lastUploadPaint = now;
      if (paintTrailing) { clearTimeout(paintTrailing); paintTrailing = null; }
      paintFinalUpload();
    } else if (!paintTrailing) {
      paintTrailing = setTimeout(() => { paintTrailing = null; lastUploadPaint = Date.now(); paintFinalUpload(); }, 150);
    }
  }

  /** Raw videos a final cut can go to (Under Review, or Editing before the admin acts). */
  const NEW_VIDEO = "__new"; // desk338: final video with no raw recording to link
  const finalTargets = new Map(); // creator email -> queue item id (or NEW_VIDEO)
  function uploadTargets(email) {
    return creatorItems(email).filter((it) => it.raw && canUploadCut(it));
  }

  function selectedTarget(email) {
    const list = uploadTargets(email);
    const want = finalTargets.get(email);
    if (want === NEW_VIDEO) return "";
    if (want && list.some((it) => it.id === want)) return want;
    return ""; // desk338: only when picked from Approval & Review; otherwise a new video
  }

  /**
   * desk348: Lucky's saved edits for this creator — read from the database, so they stay after a
   * refresh. Newest first; the name is the file Lucky uploaded, the status is where it is now.
   */
  function savedEditsHTML(email) {
    const list = creatorItems(email)
      .filter((it) => latestCut(it))
      .sort((a, b) => String((latestCut(b) || {}).uploadedAt || b.updatedAt || "").localeCompare(String((latestCut(a) || {}).uploadedAt || a.updatedAt || "")));
    const rows = list.map((it) => {
      const cut = latestCut(it);
      const fileTitle = String(cut.name || "").replace(/\.[a-z0-9]{2,5}$/i, "").trim() || it.title;
      const sub = [
        it.raw && videoKey(it.title) !== videoKey(fileTitle) ? `For: ${it.title}` : "",
        `Edit v${cut.n}`,
        fmtWhen(cut.uploadedAt || it.updatedAt)
      ].filter(Boolean).map(esc).join(" · ");
      const key = String(it.status || "post_review");
      return `<li class="lucky-file-row lucky-queue-row">
          <div class="lucky-file-meta"><b title="${esc(fileTitle)}">${esc(fileTitle)}</b><span>${sub}</span>${feedbackHTML(it)}</div>
          <div class="lucky-file-actions"><span class="lucky-status lucky-status-${esc(key)}">${esc(statusLabel(key))}</span></div>
        </li>`;
    }).join("");
    return `<div class="lucky-saved-edits">
      <h4>Uploaded edits <span class="lucky-count">${list.length}</span></h4>
      ${rows ? `<ul class="lucky-file-list">${rows}</ul>` : `<p class="ed-lead">No edits uploaded for this creator yet.</p>`}
    </div>`;
  }

  function videoKey(s) {
    return String(s || "").toLowerCase().replace(/\.[a-z0-9]{2,5}$/i, "").replace(/[^a-z0-9]+/g, "");
  }

  function renderUploadDetail() {
    const email = currentUploadEmail();
    const creator = (cache.creators || []).find((c) => String(c.email || "").toLowerCase() === email) || { email, name: email };
    const name = creator.name || email || "Creator";
    const photo = resolveCreatorPhoto(creator);
    const face = photo ? `<img class="lucky-creator-photo" src="${esc(photo)}" alt="" loading="lazy" onerror="this.remove()">` : "";
    // desk338: this page is only for uploading. The video list lives in Approval & Review.
    const target = selectedTarget(email);
    const linked = target ? (cache.items || []).find((it) => it.id === target) : null;
    const linkNote = linked
      ? `<p class="ed-lead lucky-final-link">Next video goes to raw video: <b>${esc(linked.title)}</b> <button type="button" class="lucky-file-btn" data-lucky-final-unlink>Upload as a new video instead</button></p>`
      : "";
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
        ${linkNote}
        <label class="lucky-final-drop" data-lucky-final-drop>
          <input type="file" accept="video/*" multiple hidden data-lucky-final-input>
          <span class="lucky-final-drop-ico" aria-hidden="true">${navIcon("upload")}</span>
          <strong>Drag &amp; drop final videos here</strong>
          <span>or click to browse — add more any time, even while others upload. They go to the Main Admin for review; track them in Approval &amp; Review.</span>
        </label>
        <div id="luckyFinalUpload" aria-live="polite">${finalUploadHTML(email)}</div>
        ${savedEditsHTML(email)}
      </section>
    </div>`;
  }

  function warnLeaveFinalUpload(e) {
    if (!anyFinalUploadActive()) return;
    e.preventDefault();
    e.returnValue = "";
  }

  let finalWorkers = 0;
  let saveChain = Promise.resolve();
  const FINAL_CONCURRENCY = 2;

  /**
   * desk339: add files to the upload queue (any time, any creator). Uploads run two at a time,
   * saves one by one. From Approval & Review's "Upload final" the first file becomes the next
   * cut of that raw video; every other file starts its own queue item (Editing).
   */
  async function uploadFinalVideos(email, fileList) {
    const mail = String(email || "").toLowerCase();
    if (!mail) return;
    const all = Array.from(fileList || []);
    const files = all.filter(isFinalVideoFile);
    const skipped = all.length - files.length;
    if (!files.length) {
      alert("Final Video Uploads accept video files only.");
      return;
    }
    if (typeof putMediaRemote !== "function" || typeof mediaRemoteReady !== "function" || !(await mediaRemoteReady().catch(() => false))) {
      alert("Video storage is not available right now. Please try again later.");
      return;
    }
    // Drop finished rows of this creator before a new batch so the panel stays readable.
    if (!finalEntriesFor(mail).some(isActiveEntry)) {
      for (let i = finalQueue.length - 1; i >= 0; i -= 1) if (finalQueue[i].email === mail) finalQueue.splice(i, 1);
    }
    let linkId = selectedTarget(mail);
    for (const f of files) {
      finalQueue.push({
        id: finalUid(),
        email: mail,
        file: f,
        name: f.name || "video",
        size: Number(f.size) || 0,
        loaded: 0,
        state: "queued",
        error: "",
        linkId: linkId || "",
        ctrl: null
      });
      linkId = ""; // only one file can be the cut of a raw video
    }
    if (selectedTarget(mail)) {
      finalTargets.delete(mail);
      if (currentUploadEmail() === mail) renderShell({ force: true });
    }
    window.addEventListener("beforeunload", warnLeaveFinalUpload);
    tickFinalUpload(true);
    if (skipped) alert(`${skipped} file(s) skipped — video files only.`);
    while (finalWorkers < FINAL_CONCURRENCY && finalQueue.some((e) => e.state === "queued")) {
      finalWorkers += 1;
      finalWorker().finally(() => { finalWorkers -= 1; });
    }
  }

  async function finalWorker() {
    for (;;) {
      const entry = finalQueue.find((e) => e.state === "queued");
      if (!entry) break;
      await uploadOneFinal(entry);
    }
    if (!anyFinalUploadActive()) {
      window.removeEventListener("beforeunload", warnLeaveFinalUpload);
      await refreshData().catch(() => {});
      // desk348: saved edits now show in "Uploaded edits" below; keep only failed / cancelled rows here.
      for (let i = finalQueue.length - 1; i >= 0; i -= 1) if (finalQueue[i].state === "done") finalQueue.splice(i, 1);
      if (active) renderShell({ force: true });
      const failed = finalQueue.filter((e) => e.state === "error" && !e.reported);
      failed.forEach((e) => { e.reported = true; });
      if (failed.length) alert(`Some videos were not uploaded:\n${failed.map((e) => `• ${e.name}: ${e.error}`).join("\n")}`);
    }
  }

  async function uploadOneFinal(entry) {
    const mail = entry.email;
    const item = entry.linkId ? (cache.items || []).find((it) => it.id === entry.linkId && canUploadCut(it)) : null;
    entry.state = "uploading";
    entry.ctrl = typeof AbortController === "function" ? new AbortController() : null;
    tickFinalUpload(true);
    try {
      const f = entry.file;
      const key = finalMediaKey(mail, `${item ? item.id : entry.id}-v${Date.now().toString(36)}`, f.name);
      const typed = f.type ? f : new File([f], f.name || "video.mp4", { type: "video/mp4" });
      await putMediaRemote(key, typed, (frac) => {
        if (entry.state !== "uploading") return;
        entry.loaded = Math.round(entry.size * Math.max(0, Math.min(1, frac)));
        tickFinalUpload(frac >= 1);
      }, { signal: entry.ctrl ? entry.ctrl.signal : undefined });
      if (entry.state === "cancelled") return; // cancelled right as the last byte went up
      entry.state = "saving";
      entry.loaded = entry.size;
      tickFinalUpload(true);
      const body = item
        ? { id: item.id, videoUrl: mediaUrlFor(key), name: f.name || "" }
        : { creatorEmail: mail, title: titleFromFile(f.name), videoUrl: mediaUrlFor(key), name: f.name || "" };
      const save = saveChain.then(() => api("POST", body));
      saveChain = save.catch(() => {});
      const res = await save;
      if (!res.ok) throw new Error(res.error || "Could not save the video");
      if (Array.isArray(res.items)) cache.items = res.items;
      entry.state = "done";
    } catch (err) {
      if (entry.state !== "cancelled") {
        const cancelledNow = err && err.code === "MEDIA_CANCELLED";
        entry.state = cancelledNow ? "cancelled" : "error";
        entry.error = cancelledNow ? "" : String((err && err.message) || "Upload failed");
      }
    } finally {
      entry.file = null; // free the File once it is handled
      entry.ctrl = null;
      tickFinalUpload(true);
    }
  }

  function cancelFinalUpload(id) {
    const entry = finalQueue.find((e) => e.id === id);
    if (!entry) return;
    if (entry.state === "queued") {
      entry.state = "cancelled";
      entry.file = null;
    } else if (entry.state === "uploading") {
      entry.state = "cancelled";
      if (entry.ctrl) entry.ctrl.abort();
    }
    tickFinalUpload(true);
  }


  async function removeLatestCut(id, title) {
    if (!id) return;
    if (!window.confirm(`Remove the last final cut of "${title || "this video"}"?\n\nThe file is deleted and the video goes back to Under Review.`)) return;
    const res = await api("DELETE", { id, version: "latest" });
    if (!res.ok) {
      alert(res.error || "Could not remove the cut");
      return;
    }
    if (Array.isArray(res.items)) cache.items = res.items;
    await refreshData().catch(() => {});
    renderShell({ force: true });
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

  /** desk336: the editing queue — every video grouped under its creator, newest first. */
  function renderReview() {
    const items = (cache.items || []).slice()
      .sort((a, b) => String(b.updatedAt || b.createdAt || "").localeCompare(String(a.updatedAt || a.createdAt || "")));
    const order = [];
    const groups = new Map();
    for (const c of cache.creators || []) {
      const mail = String(c.email || "").toLowerCase();
      if (mail && !groups.has(mail)) { groups.set(mail, { name: c.name || mail, items: [] }); order.push(mail); }
    }
    for (const it of items) {
      const mail = String(it.creatorEmail || "").toLowerCase();
      if (!groups.has(mail)) { groups.set(mail, { name: it.creatorName || mail, items: [] }); order.push(mail); }
      groups.get(mail).items.push(it);
    }
    const sections = order
      .map((mail) => groups.get(mail))
      .filter((g) => g.items.length)
      .map((g) => `<section class="lucky-queue-group">
          <ul class="lucky-file-list">${g.items.map((it) => queueRowHTML(it, "queue")).join("")}</ul>
        </section>`)
      .join("");
    const body = !cache.loaded
      ? `<p class="muted" style="color:var(--crm-muted)">Loading the editing queue…</p>`
      : sections || `<p class="ed-empty">No videos yet. When a creator uploads a recording it shows up here as Under Review.</p>`;
    return `<div class="crm-panel-view lucky-studio-view">
      <div class="ed-panel">
        <h3>Editing Queue</h3>
        ${studioErrorHTML()}
        ${body}
      </div>
    </div>`;
  }

  function bindViewHandlers() { /* desk336: every control uses delegated handlers (ensureHandlers) */ }

  function renderShell(opts) {
    if (!active) return;
    const force = !!(opts && opts.force);
    const s = session();
    if (!s || !isLucky(s)) {
      deactivate();
      return;
    }
    applyTheme(getTheme());
    if (!embed) document.body.classList.add("lucky-studio-body");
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
      auto: ["Auto Edit", "Edited in each creator's style"],
      review: ["Approval & Review", "Editing queue · every video by creator"]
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
    else if (view === "auto" && window.LuckyAutoEdit) {
      window.LuckyAutoEdit.mount(root, {
        esc, fmtBytes, isVideo: isFinalVideoFile, openVideo: openVideoPreview, onOwnerDesk: onControl,
        creators: () => creatorsForTiles().map((c) => ({ email: String(c.email || "").toLowerCase(), name: c.name || "" }))
      });
    }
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
        if (viewer) viewer(scriptView.getAttribute("data-id"), scriptView.getAttribute("data-name"), path, scriptView.getAttribute("data-creator-name"));
        else if (path) window.open(path + (path.includes("?") ? "&" : "?") + "download=0", "_blank", "noopener");
        return;
      }
      const themeBtn = e.target.closest(".crm-theme-toggle");
      if (themeBtn && !embed && themeBtn.closest(".lucky-studio-nav")) {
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
      // desk336: "Upload final" on a row of the creator's upload page — pick that raw video, open the file picker.
      const finalFor = e.target.closest("[data-lucky-final-for]");
      if (finalFor) {
        e.preventDefault();
        const id = finalFor.getAttribute("data-lucky-final-for");
        finalTargets.set(currentUploadEmail(), id);
        const sel = document.querySelector("[data-lucky-final-target]");
        if (sel) sel.value = id;
        const input = document.querySelector("[data-lucky-final-input]");
        if (input && !input.disabled) input.click();
        return;
      }
      // "Upload final" in the Editing Queue — open that creator's upload page with the raw video picked.
      const uploadFor = e.target.closest("[data-lucky-upload-for]");
      if (uploadFor) {
        e.preventDefault();
        const mail = String(uploadFor.getAttribute("data-email") || "").toLowerCase();
        finalTargets.set(mail, uploadFor.getAttribute("data-lucky-upload-for"));
        openUploadCreator(mail);
        return;
      }
      const upCancel = e.target.closest("[data-lucky-upload-cancel]");
      if (upCancel) {
        e.preventDefault();
        e.stopPropagation();
        cancelFinalUpload(upCancel.getAttribute("data-lucky-upload-cancel"));
        return;
      }
      if (e.target.closest("[data-lucky-final-unlink]")) {
        e.preventDefault();
        finalTargets.set(currentUploadEmail(), NEW_VIDEO);
        renderShell({ force: true });
        return;
      }
      const cutRemove = e.target.closest("[data-lucky-cut-remove]");
      if (cutRemove) {
        e.preventDefault();
        removeLatestCut(cutRemove.getAttribute("data-lucky-cut-remove"), cutRemove.getAttribute("data-title"));
      }
    });
    document.addEventListener("change", (e) => {
      if (!active) return;
      const target = e.target instanceof Element ? e.target.closest("[data-lucky-final-target]") : null;
      if (target) {
        finalTargets.set(currentUploadEmail(), target.value);
        return;
      }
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
        detailUi.limit.longScripts = DETAIL_PAGE;
        refreshDetailList(detailUi.tab);
      }, 120);
    });
    document.addEventListener("keydown", (e) => {
      if (!active) return;
      const tab = e.target instanceof Element ? e.target.closest("[data-lucky-tab]") : null;
      if (!tab || !["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) return;
      e.preventDefault();
      const order = ["scripts", "longScripts", "recordings"];
      const cur = order.indexOf(tab.getAttribute("data-lucky-tab"));
      const next = e.key === "Home" ? 0 : e.key === "End" ? order.length - 1
        : (cur + (e.key === "ArrowRight" ? 1 : -1) + order.length) % order.length;
      selectDetailTab(order[next], true);
    });
    window.addEventListener("hashchange", () => {
      if (!active || embed || !session()) return; // Control owns the hash when embedded
      if (hashRenderLock) return; // goView already painted once
      renderShell({ force: true });
    });
  }

  /* desk336: keep the queue live — new raw videos, admin / creator decisions show without a refresh. */
  let liveTimer = null;
  let liveBusy = false;
  async function liveRefresh() {
    if (!active || liveBusy || document.hidden || anyFinalUploadActive()) return;
    const view = currentView();
    const focus = document.activeElement;
    if (document.querySelector(".lucky-video-viewer")) return; // a video is playing
    // desk342: a raw video the Main Admin just moved to Editing appears in Recording Submissions live.
    if (view === "creator-detail") {
      const email = detailUi.email;
      if (!email || (focus && focus.matches && focus.matches("[data-lucky-script-search]"))) return;
      const before = JSON.stringify(((creatorStudioCache.get(email) || {}).recordings || []).map((r) => r.id));
      liveBusy = true;
      try {
        const pack = await fetchCreatorStudio(email);
        if (!active || currentView() !== "creator-detail" || detailUi.email !== email) return;
        if (JSON.stringify(pack.recordings.map((r) => r.id)) !== before) selectDetailTab(detailUi.tab);
      } catch { /* keep the last good list */ } finally {
        liveBusy = false;
      }
      return;
    }
    if (!["dashboard", "review", "upload-detail", "uploads", "creators"].includes(view)) return; // "auto" keeps itself live
    if (focus && focus.matches && focus.matches("[data-lucky-final-target]")) return; // picking a raw video
    liveBusy = true;
    try {
      await refreshData();
      if (active && currentView() === view) renderShell();
    } catch { /* keep the last good view */ } finally {
      liveBusy = false;
    }
  }
  function startLive() {
    if (liveTimer) return;
    liveTimer = setInterval(liveRefresh, 6000); // desk342: faster, so Control's status changes land quickly
    document.addEventListener("visibilitychange", () => { if (!document.hidden) liveRefresh(); });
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
    startLive();
    if (!embed) document.body.classList.add("lucky-studio-body");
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
    mountOwner,
    unmountOwner,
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
/* cache-bust desk336: video editing workflow (Under Review → Editing → Client Review → Completed) */
/* cache-bust desk338: Lucky can always upload a final video (new item when no raw recording) */
/* cache-bust desk339: upload queue — add videos while uploading, cancel per file */
/* cache-bust desk340: Approval & Review rows show a coloured status instead of buttons */
/* cache-bust desk342: Approval & Review status menu; Lucky sees videos after Editing */
/* cache-bust desk345: Post Review */
/* cache-bust desk346: Post Review label never falls back to Under Review */
/* cache-bust desk348: saved edits list, no Clear */
/* cache-bust desk350: no intro line / creator heading in Editing Queue */
/* cache-bust desk355: Deny without a reason */
/* cache-bust desk356: new dashboard cards, no snapshot */
/* cache-bust desk363: creator name heading in Editing Queue */
/* cache-bust desk364: creator name in the middle of each Editing Queue row */
/* cache-bust desk373: the same studio opens inside Control → CRM → Lucky */
/* cache-bust desk377: Auto Edit page */
/* cache-bust desk374: creator list never stuck empty — roster first, loading text, retries */
/* cache-bust desk413: passes the creator's name to the script viewer */
