/* Editor CRM — desk304 light-only desk for video editors */
(function () {
  const NAV = [
    { id: "dashboard", label: "Dashboard" },
    { id: "creators", label: "Creators" },
    { id: "uploads", label: "Final Video Uploads" },
    { id: "review", label: "Approval & Review" }
  ];

  const STATUS_LABEL = {
    under_review: "Under Review",
    editing: "Editing",
    post_review: "Post Review", // desk345
    client_review: "Client Review",
    completed: "Completed"
  };

  let cache = { items: [], creators: [], stats: null, actor: null, loaded: false };
  let handlersBound = false;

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

  function isEditorStaff(s) {
    if (!s) return false;
    if (typeof AdminCore !== "undefined" && AdminCore.normalizeStaff) s = AdminCore.normalizeStaff(s);
    if (s.role === "editor") return true;
    if (s.role === "owner" || s.role === "superadmin") return true;
    return false;
  }

  function currentView() {
    const h = String(location.hash || "").replace(/^#/, "").trim();
    if (NAV.some((n) => n.id === h)) return h;
    return "dashboard";
  }

  function goView(id) {
    const next = String(id || "dashboard").replace(/^#/, "");
    if (next === "logout") {
      doLogout();
      return;
    }
    if (currentView() === next) {
      renderShell();
      return;
    }
    location.hash = next;
    renderShell();
  }

  function doLogout() {
    if (typeof AdminCore !== "undefined" && AdminCore.logout) AdminCore.logout();
    else if (typeof clearStaffSession === "function") clearStaffSession();
    location.hash = "";
    showLogin();
  }

  function showLogin(errMsg) {
    const login = $("#edLogin");
    const app = $("#edApp");
    if (login) login.classList.remove("crm-hidden");
    if (app) app.classList.add("crm-hidden");
    const email = $("#edEmail");
    const pass = $("#edPassword");
    if (email) email.value = "";
    if (pass) pass.value = "";
    const err = $("#edLoginErr");
    if (err) err.textContent = errMsg || "";
  }

  function showApp() {
    const login = $("#edLogin");
    const app = $("#edApp");
    if (login) login.classList.add("crm-hidden");
    if (app) app.classList.remove("crm-hidden");
    renderShell();
    refreshData().then(() => renderShell()).catch(() => {});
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

  async function refreshData() {
    const data = await api("GET");
    if (!data.ok) {
      cache.loaded = true;
      if (data.status === 401 || data.status === 403) {
        throw new Error(data.error || "Not authorized");
      }
      cache.items = [];
      cache.creators = [];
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
    const side = $("#edSideNav");
    if (!side) return;
    side.innerHTML = `<div class="crm-nav-section ed-nav-flat open">
      <div class="crm-nav-items">
        ${NAV.map((n) => `<button type="button" class="crm-nav-item ${n.id === view ? "on" : ""}" data-ed-nav="${esc(n.id)}">${esc(n.label)}</button>`).join("")}
        <button type="button" class="crm-nav-item" data-ed-nav="logout">Logout</button>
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
    return `<div class="crm-panel-view">
      <div class="editor-workspace-label">EDITOR WORKSPACE</div>
      <div class="ed-stat-grid">
        <article class="ed-stat-card blue"><b>${esc(d.totalCreators)}</b><span>Total Creators</span></article>
        <article class="ed-stat-card peach"><b>${esc(d.pendingEditing)}</b><span>Pending Editing</span></article>
        <article class="ed-stat-card green"><b>${esc(d.completed)}</b><span>Completed</span></article>
        <article class="ed-stat-card lavender"><b>${esc(d.underReview)}</b><span>Under Review</span></article>
      </div>
      <div class="ed-panel">
        <h3>Workflow snapshot</h3>
        <p class="ed-lead">Counts come from creator-enabled staff and live Editor workflow items in KV. Empty desks show 00 — never sample numbers.</p>
        <p class="muted" style="margin:0;color:var(--crm-muted)">${cache.loaded ? `${cache.items.length} item${cache.items.length === 1 ? "" : "s"} loaded` : "Loading…"}</p>
      </div>
    </div>`;
  }

  function renderCreators() {
    const rows = cache.creators || [];
    const body = rows.length
      ? rows.map((c) => `<tr>
          <td><strong>${esc(c.name || "Creator")}</strong><div class="muted" style="color:var(--crm-muted)">${esc(c.email)}</div></td>
          <td>${esc(pipelineLabel(c))}</td>
          <td>${esc(c.status || "active")}</td>
        </tr>`).join("")
      : `<tr><td colspan="3" class="ed-empty">No creators in the staff roster yet.</td></tr>`;
    return `<div class="crm-panel-view">
      <div class="ed-panel">
        <h3>Creators</h3>
        <p class="ed-lead">Creators you work with and their content pipeline status (read-only).</p>
        <div style="overflow:auto">
          <table class="ed-table">
            <thead><tr><th>Creator</th><th>Pipeline</th><th>Status</th></tr></thead>
            <tbody>${body}</tbody>
          </table>
        </div>
      </div>
    </div>`;
  }

  function renderUploads() {
    const creators = cache.creators || [];
    const options = creators.map((c) => `<option value="${esc(c.email)}">${esc(c.name || c.email)}</option>`).join("");
    const mine = (cache.items || []).slice().sort((a, b) => String(b.updatedAt || "").localeCompare(String(a.updatedAt || "")));
    const rows = mine.length
      ? mine.map((it) => `<tr>
          <td><strong>${esc(it.title)}</strong><div class="muted" style="color:var(--crm-muted)">${esc(it.creatorName || it.creatorEmail)}</div></td>
          <td>${it.videoUrl ? `<a href="${esc(it.videoUrl)}" target="_blank" rel="noopener">Open link</a>` : "—"}</td>
          <td>${statusBadge(it.status)}</td>
          <td class="ed-actions">
            ${it.status === "pending_editing" || it.status === "changes_requested"
              ? `<button type="button" class="crm-btn crm-btn-ghost crm-btn-sm" data-ed-submit="${esc(it.id)}">Submit for review</button>`
              : ""}
          </td>
        </tr>`).join("")
      : `<tr><td colspan="4" class="ed-empty">No final videos yet. Add a URL below.</td></tr>`;
    return `<div class="crm-panel-view">
      <div class="ed-panel">
        <h3>Final Video Uploads</h3>
        <p class="ed-lead">Store a final edited video as a URL plus title and note (no file hosting in v1).</p>
        <form id="edUploadForm" class="ed-form-grid" action="#" method="post" onsubmit="return false">
          <label>Creator
            <select name="creatorEmail" required>
              <option value="">Select creator</option>
              ${options || `<option value="" disabled>No creators yet</option>`}
            </select>
          </label>
          <label>Title
            <input name="title" required maxlength="200" placeholder="Episode / cut title">
          </label>
          <label class="wide">Video URL
            <input name="videoUrl" type="url" required maxlength="2000" placeholder="https://…">
          </label>
          <label class="wide">Note
            <textarea name="note" rows="2" maxlength="2000" placeholder="Optional note for reviewers"></textarea>
          </label>
          <div class="wide ed-actions">
            <button type="submit" class="crm-btn crm-btn-primary">Save &amp; submit for review</button>
            <button type="button" class="crm-btn crm-btn-ghost" id="edSaveDraft">Save as pending editing</button>
          </div>
          <p id="edUploadMsg" class="crm-err wide" role="alert"></p>
        </form>
      </div>
      <div class="ed-panel">
        <h3>Uploaded items</h3>
        <div style="overflow:auto">
          <table class="ed-table">
            <thead><tr><th>Title</th><th>Video</th><th>Status</th><th></th></tr></thead>
            <tbody>${rows}</tbody>
          </table>
        </div>
      </div>
    </div>`;
  }

  function renderReview() {
    const actor = cache.actor || {};
    const canReview = !!(actor.isOwner || actor.isCreator);
    const list = (cache.items || []).filter((x) => x.status === "under_review" || x.status === "changes_requested" || x.status === "completed" || x.status === "pending_editing");
    const rows = list.length
      ? list.map((it) => `<tr>
          <td><strong>${esc(it.title)}</strong><div class="muted" style="color:var(--crm-muted)">${esc(it.creatorName || it.creatorEmail)}</div>
            ${it.reviewNote ? `<div class="muted" style="margin-top:4px;color:var(--crm-muted)">Note: ${esc(it.reviewNote)}</div>` : ""}
          </td>
          <td>${it.videoUrl ? `<a href="${esc(it.videoUrl)}" target="_blank" rel="noopener">Open</a>` : "—"}</td>
          <td>${statusBadge(it.status)}</td>
          <td class="ed-actions">
            ${canReview && it.status === "under_review" ? `
              <button type="button" class="crm-btn crm-btn-primary crm-btn-sm" data-ed-approve="${esc(it.id)}">Approve</button>
              <button type="button" class="crm-btn crm-btn-ghost crm-btn-sm" data-ed-changes="${esc(it.id)}">Request changes</button>
            ` : ""}
            ${!canReview && (it.status === "changes_requested" || it.status === "pending_editing") ? `
              <button type="button" class="crm-btn crm-btn-ghost crm-btn-sm" data-ed-submit="${esc(it.id)}">Submit for review</button>
            ` : ""}
          </td>
        </tr>`).join("")
      : `<tr><td colspan="4" class="ed-empty">Nothing in review yet.</td></tr>`;
    return `<div class="crm-panel-view">
      <div class="ed-panel">
        <h3>Approval &amp; Review</h3>
        <p class="ed-lead">${canReview
          ? "Approve final cuts or request changes. Editors see the updated status on their desk."
          : "Track review status. Owners and creators approve or request changes from their side."}</p>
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
    const form = $("#edUploadForm");
    if (form) {
      form.addEventListener("submit", (e) => {
        e.preventDefault();
        submitUpload(form, true);
      });
    }
    $("#edSaveDraft")?.addEventListener("click", () => {
      const f = $("#edUploadForm");
      if (f) submitUpload(f, false);
    });
  }

  async function submitUpload(form, forReview) {
    const msg = $("#edUploadMsg");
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

  function renderShell() {
    const s = session();
    if (!s || !isEditorStaff(s)) {
      showLogin();
      return;
    }
    const view = currentView();
    const titles = {
      dashboard: ["Dashboard", "Editor workspace overview"],
      creators: ["Creators", "Creator list and pipeline status"],
      uploads: ["Final Video Uploads", "Link final edited videos"],
      review: ["Approval & Review", "Statuses across the edit → review loop"]
    };
    const meta = titles[view] || titles.dashboard;
    const title = $("#edPageTitle");
    const sub = $("#edPageSub");
    const who = $("#edWho");
    if (title) title.textContent = meta[0];
    if (sub) sub.textContent = meta[1];
    if (who) who.innerHTML = `${esc(s.name || "Editor")}<br><span style="opacity:.7">${esc(s.email || "")}</span>`;
    renderNav(view);
    const root = $("#edView");
    if (!root) return;
    if (view === "creators") root.innerHTML = renderCreators();
    else if (view === "uploads") root.innerHTML = renderUploads();
    else if (view === "review") root.innerHTML = renderReview();
    else root.innerHTML = renderDashboard();
    bindViewHandlers();
  }

  function ensureHandlers() {
    if (handlersBound) return;
    handlersBound = true;
    document.addEventListener("click", (e) => {
      const nav = e.target.closest("[data-ed-nav]");
      if (nav) {
        e.preventDefault();
        goView(nav.getAttribute("data-ed-nav"));
        document.body.classList.remove("crm-nav-open");
        return;
      }
      const submit = e.target.closest("[data-ed-submit]");
      if (submit) {
        e.preventDefault();
        patchItem(submit.getAttribute("data-ed-submit"), "submit_review");
        return;
      }
      const approve = e.target.closest("[data-ed-approve]");
      if (approve) {
        e.preventDefault();
        patchItem(approve.getAttribute("data-ed-approve"), "approve");
        return;
      }
      const changes = e.target.closest("[data-ed-changes]");
      if (changes) {
        e.preventDefault();
        const note = window.prompt("What should the editor change?", "") || "";
        patchItem(changes.getAttribute("data-ed-changes"), "request_changes", note);
        return;
      }
      if (e.target.id === "edMenuBtn" || e.target.closest("#edMenuBtn")) {
        document.body.classList.toggle("crm-nav-open");
        return;
      }
      if (e.target.id === "edScrim" || e.target.closest("#edScrim")) {
        document.body.classList.remove("crm-nav-open");
      }
    });
    $("#edPassBtn")?.addEventListener("click", tryLogin);
    $("#edLoginForm")?.addEventListener("submit", tryLogin);
    window.addEventListener("hashchange", () => {
      if (session()) renderShell();
    });
  }

  function tryLogin(e) {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    const email = ($("#edEmail")?.value || "").trim().toLowerCase();
    const password = $("#edPassword")?.value || "";
    const err = $("#edLoginErr");
    if (!email || !password) {
      if (err) err.textContent = "Enter your email and password";
      return false;
    }
    if (typeof AdminCore === "undefined" || !AdminCore.login) {
      if (err) err.textContent = "Auth is still loading — try again";
      return false;
    }
    if (err) err.textContent = "";
    Promise.resolve(AdminCore.login(email, password, "")).then((r) => {
      if (!r?.ok) {
        if (err) err.textContent = r?.error || "Wrong email or password";
        return;
      }
      const staff = AdminCore.normalizeStaff(r.staff || session());
      if (staff.role !== "editor" && staff.role !== "owner" && staff.role !== "superadmin") {
        AdminCore.logout();
        if (err) err.textContent = "This login is not an editor account";
        return;
      }
      showApp();
    });
    return false;
  }

  function boot() {
    ensureHandlers();
    document.documentElement.setAttribute("data-crm-theme", "light");
    document.documentElement.style.colorScheme = "light";
    document.documentElement.style.background = "#eef8ff";
    const s = session();
    if (s && isEditorStaff(s)) {
      // Confirm server session, then open desk.
      const ready = typeof AdminCore !== "undefined" && AdminCore.ensureServerSession
        ? AdminCore.ensureServerSession()
        : Promise.resolve(true);
      ready.then((ok) => {
        if (!ok) {
          showLogin("Session expired — sign in again");
          return;
        }
        const again = session();
        if (!again || !isEditorStaff(again)) {
          showLogin();
          return;
        }
        showApp();
      });
      return;
    }
    showLogin();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();

  window.EditorCrm = { refresh: refreshData, render: renderShell };
})();

/* cache-bust desk304: Editor CRM v1 */
/* cache-bust desk316: shared desk bump with Lucky Creator Studio (Editor CRM unchanged) */
/* cache-bust desk336: video editing workflow (Under Review → Editing → Client Review → Completed) */
/* cache-bust desk345 */
