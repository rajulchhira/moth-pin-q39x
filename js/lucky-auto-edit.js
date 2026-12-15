/* Auto Edit page of Lucky's studio — desk377. Upload a trimmed video, get it back edited in that
 * creator's style, check it, then send it to the Main Admin. lucky-studio.js mounts it. */
(function () {
  const API = "/api/editor/auto-edit";
  const POLL_MS = 15000;
  const STATE = {
    waiting: "In line",
    editing: "Editing",
    ready: "Ready to check",
    sent: "Sent to Main Admin",
    failed: "Needs attention"
  };

  let ctx = null; // { esc, fmtBytes, creators, openVideo, onOwnerDesk, isVideo }
  let root = null;
  let jobs = [];
  let styles = {};
  let loadError = "";
  let loaded = false;
  let timer = null;
  let picked = ""; // creator email
  const uploads = []; // { id, name, size, loaded, state, error, ctrl }
  const asking = new Map(); // job id → text typed in "what should change"
  const busy = new Set(); // job ids with a request in flight

  const esc = (s) => ctx.esc(s);
  const $ = (sel) => (root ? root.querySelector(sel) : null);

  function when(iso) {
    const d = new Date(iso);
    if (!iso || Number.isNaN(d.getTime())) return "";
    return d.toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
  }

  async function api(method, body) {
    const res = await fetch(API + (ctx.onOwnerDesk() ? "?view=lucky" : ""), {
      method,
      credentials: "same-origin",
      cache: "no-store",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      ...(body ? { body: JSON.stringify(body) } : {}),
      ...(method === "GET" && typeof AbortSignal !== "undefined" && AbortSignal.timeout ? { signal: AbortSignal.timeout(20000) } : {})
    });
    const data = await res.json().catch(() => ({}));
    if (!data.ok) throw new Error(res.status === 401 ? "Your session has expired. Please sign in again." : (data.error || "Something went wrong. Please try again."));
    jobs = Array.isArray(data.jobs) ? data.jobs : [];
    styles = data.styles || {};
    loaded = true;
    loadError = "";
    return data;
  }

  async function refresh() {
    try { await api("GET"); } catch (err) { loadError = err.message; }
    paintList();
    paintStyleNote();
  }

  /* ---------- markup ---------- */
  function pageHTML() {
    const list = ctx.creators();
    if (!list.some((c) => c.email === picked)) picked = "";
    return `<div class="crm-panel-view lucky-studio-view lucky-auto">
      <section class="ed-panel">
        <h3>Auto Edit</h3>
        <p class="ed-lead">Upload a trimmed video. It comes back edited in that creator's own style, and you check it before it goes to the Main Admin.</p>
        <div class="lucky-auto-form">
          <label class="lucky-final-target"><span>Creator</span>
            <select data-auto-creator>
              <option value="">Choose a creator</option>
              ${list.map((c) => `<option value="${esc(c.email)}"${c.email === picked ? " selected" : ""}>${esc(c.name || c.email)}</option>`).join("")}
            </select>
          </label>
          <label class="lucky-final-target"><span>Note for this video <small>(optional)</small></span>
            <textarea data-auto-note rows="2" maxlength="2000" placeholder="Example: show the stop loss clearly when he talks about risk"></textarea>
          </label>
        </div>
        <p class="lucky-auto-style" data-auto-style aria-live="polite"></p>
        <label class="lucky-final-drop" data-auto-drop>
          <input type="file" accept="video/*" multiple hidden data-auto-input>
          <strong>Drag &amp; drop videos here</strong>
          <span>or click to browse. One video per file, vertical, already cut. Long pauses are trimmed for you.</span>
        </label>
        <div data-auto-uploads aria-live="polite"></div>
      </section>
      <section class="ed-panel lucky-creator-section">
        <h3>Your videos</h3>
        <div data-auto-list aria-live="polite"><p class="ed-lead">Loading…</p></div>
      </section>
    </div>`;
  }

  function paintStyleNote() {
    const el = $("[data-auto-style]");
    if (!el) return;
    const st = styles[picked];
    el.hidden = !picked || !loaded;
    el.classList.toggle("is-ready", !!(st && st.ready));
    el.textContent = !picked ? "" : st && st.ready
      ? `Editing style ready${st.name ? `: ${st.name}` : ""}`
      : "This creator's editing style is not set up yet. You can upload now; editing starts once the style is ready.";
  }

  function uploadsHTML() {
    return uploads.map((u) => {
      const pct = u.size ? Math.min(100, Math.floor((u.loaded / u.size) * 100)) : 0;
      const label = { queued: "Waiting", saving: "Saving…", error: "Failed", cancelled: "Cancelled" }[u.state] || `${pct}%`;
      const meta = u.state === "error" ? u.error : `${ctx.fmtBytes(u.loaded)} of ${ctx.fmtBytes(u.size)}`;
      return `<li class="crm-upload-row is-${esc(u.state)}">
        <div class="crm-upload-progress-head"><b title="${esc(u.name)}">${esc(u.name)}</b><span>${esc(label)}${u.state === "queued" || u.state === "uploading"
          ? `<button type="button" class="lucky-file-btn lucky-file-btn-danger lucky-upload-cancel" data-auto-cancel="${esc(u.id)}">Cancel</button>` : ""}</span></div>
        <div class="crm-upload-bar" role="progressbar" aria-label="${esc(u.name)}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}"><span style="width:${pct}%"></span></div>
        <div class="crm-upload-progress-meta">${esc(meta)}</div>
      </li>`;
    }).join("");
  }

  function paintUploads() {
    const el = $("[data-auto-uploads]");
    if (!el) return;
    el.innerHTML = uploads.length ? `<div class="crm-upload-progress lucky-upload-progress"><ul class="crm-upload-rows">${uploadsHTML()}</ul>
      ${uploads.some(isActive) ? `<p class="crm-upload-progress-note">Keep this page open until the upload finishes.</p>` : ""}</div>` : "";
  }

  function jobHTML(j) {
    const round = j.rounds[j.rounds.length - 1];
    const shown = round.outputs.length ? round : j.rounds.slice().reverse().find((r) => r.outputs.length);
    const off = busy.has(j.id) ? " disabled" : "";
    const sub = [j.creatorName || j.creatorEmail, when(j.createdAt), j.rounds.length > 1 ? `Edit ${round.n}` : ""].filter(Boolean).map(esc).join(" · ");
    const state = j.held ? "Waiting for style" : STATE[j.state] || j.state;
    const line = j.held ? "Starts once this creator's editing style is set up."
      : j.state === "waiting" ? "Videos are edited one after another. You can close this page."
        : j.state === "editing" ? (j.stage || "Working on it. You can close this page.")
          : j.state === "failed" ? (j.error || "This video could not be edited.") : "";
    const videos = shown ? shown.outputs.map((o, i) => `<button type="button" class="lucky-file-btn${i === 0 && j.state === "ready" ? " lucky-file-btn-primary" : ""}" data-auto-play="${esc(o.url)}" data-name="${esc(`${j.title} (${o.label})`)}">Watch: ${esc(o.label)}</button>`).join("") : "";
    const open = asking.has(j.id) && (j.state === "ready" || j.state === "sent");
    const actions = [
      videos,
      `<button type="button" class="lucky-file-btn" data-auto-play="${esc(j.sourceUrl)}" data-name="${esc(j.sourceName || j.title)}">Original</button>`,
      (j.state === "ready" || j.state === "sent") && !open ? `<button type="button" class="lucky-file-btn" data-auto-ask="${esc(j.id)}"${off}>Ask for changes</button>` : "",
      j.state === "ready" && !open ? `<button type="button" class="lucky-file-btn lucky-auto-send" data-auto-send="${esc(j.id)}"${off}>Send to Main Admin</button>` : "",
      j.state === "failed" ? `<button type="button" class="lucky-file-btn lucky-file-btn-primary" data-auto-retry="${esc(j.id)}"${off}>Try again</button>` : "",
      !j.sentAt && j.state !== "editing" ? `<button type="button" class="lucky-file-btn lucky-file-btn-danger" data-auto-delete="${esc(j.id)}" data-name="${esc(j.title)}"${off}>Delete</button>` : ""
    ].join("");
    const notes = j.rounds.filter((r) => r.note).map((r) => `<li><b>${r.n === 1 ? "Your note" : `Change ${r.n - 1}`}</b> ${esc(r.note)}</li>`).join("");
    return `<li class="lucky-file-row lucky-auto-job" data-auto-job="${esc(j.id)}">
      <div class="lucky-auto-head">
        <div class="lucky-file-meta"><b title="${esc(j.title)}">${esc(j.title)}</b><span>${sub}</span></div>
        <span class="lucky-status lucky-auto-${esc(j.held ? "held" : j.state)}">${esc(state)}</span>
      </div>
      ${line ? `<p class="lucky-auto-line">${esc(line)}</p>` : ""}
      ${shown && shown === round && round.summary ? `<p class="lucky-auto-line">${esc(round.summary)}</p>` : ""}
      ${notes ? `<ul class="lucky-auto-notes">${notes}</ul>` : ""}
      ${open ? `<div class="lucky-auto-ask">
        <label><span>What should change?</span><textarea rows="3" maxlength="2000" data-auto-text="${esc(j.id)}" placeholder="Write the time and the change. Example: at 0:12 the chart covers his face">${esc(asking.get(j.id))}</textarea></label>
        <div class="lucky-file-actions"><button type="button" class="lucky-file-btn lucky-auto-send" data-auto-change="${esc(j.id)}"${off}>Edit again</button>
        <button type="button" class="lucky-file-btn" data-auto-ask-close="${esc(j.id)}">Close</button></div></div>` : ""}
      <div class="lucky-file-actions">${actions}</div>
    </li>`;
  }

  /** Repaint only rows that changed, so a half-typed change request or focus is never lost. */
  function paintList() {
    const box = $("[data-auto-list]");
    if (!box) return;
    const err = loadError ? `<div class="lucky-studio-error" role="alert">${esc(loadError)}</div>` : "";
    if (!loaded || !jobs.length) {
      box.innerHTML = err || `<p class="ed-lead">${loaded ? "No videos yet. Pick a creator above and drop the first one." : "Loading…"}</p>`;
      return;
    }
    let ul = box.querySelector("ul.lucky-auto-list");
    if (!ul || err || box.querySelector(".lucky-studio-error")) {
      box.innerHTML = `${err}<ul class="lucky-file-list lucky-auto-list"></ul>`;
      ul = box.querySelector("ul.lucky-auto-list");
    }
    const have = new Map(Array.from(ul.children).map((li) => [li.getAttribute("data-auto-job"), li]));
    jobs.forEach((j, i) => {
      const html = jobHTML(j);
      let li = have.get(j.id);
      if (!li || li.autoHtml !== html) {
        const typing = li && li.contains(document.activeElement) && document.activeElement.matches("[data-auto-text]");
        if (!typing) {
          const t = document.createElement("template");
          t.innerHTML = html.trim();
          const fresh = t.content.firstElementChild;
          fresh.autoHtml = html;
          if (li) li.replaceWith(fresh);
          li = fresh;
        }
      }
      have.delete(j.id);
      if (ul.children[i] !== li) ul.insertBefore(li, ul.children[i] || null);
    });
    have.forEach((li) => li.remove());
  }

  /* ---------- actions ---------- */
  const isActive = (u) => u.state === "queued" || u.state === "uploading" || u.state === "saving";

  function warnLeave(e) {
    if (!uploads.some(isActive)) return;
    e.preventDefault();
    e.returnValue = "";
  }

  let running = false;
  async function addFiles(fileList) {
    const files = Array.from(fileList || []).filter(ctx.isVideo);
    if (!files.length) { alert("Please choose video files."); return; }
    if (!picked) {
      alert("Choose a creator first.");
      const sel = $("[data-auto-creator]");
      if (sel) sel.focus();
      return;
    }
    const noteEl = $("[data-auto-note]");
    const note = noteEl ? noteEl.value.trim() : "";
    if (noteEl) noteEl.value = "";
    for (let i = uploads.length - 1; i >= 0; i -= 1) if (!isActive(uploads[i])) uploads.splice(i, 1);
    for (const f of files) {
      uploads.push({ id: crypto.randomUUID(), file: f, name: f.name || "video.mp4", size: f.size || 0, loaded: 0, state: "queued", error: "", email: picked, note, ctrl: null });
    }
    paintUploads();
    if (running) return;
    running = true;
    window.addEventListener("beforeunload", warnLeave);
    for (let u = uploads.find((x) => x.state === "queued"); u; u = uploads.find((x) => x.state === "queued")) await uploadOne(u);
    window.removeEventListener("beforeunload", warnLeave);
    running = false;
  }

  async function uploadOne(u) {
    u.state = "uploading";
    u.ctrl = new AbortController();
    paintUploads();
    let last = 0;
    try {
      const ext = (/\.[a-z0-9]{2,5}$/i.exec(u.name) || [".mp4"])[0].toLowerCase();
      const key = `creator-studio/auto-edit/${u.id}/video${ext}`;
      const typed = u.file.type ? u.file : new File([u.file], u.name, { type: "video/mp4" });
      await putMediaRemote(key, typed, (frac) => {
        u.loaded = Math.round(u.size * Math.max(0, Math.min(1, frac)));
        if (Date.now() - last > 200) { last = Date.now(); paintUploads(); }
      }, { signal: u.ctrl.signal });
      if (u.state === "cancelled") return;
      u.state = "saving";
      u.loaded = u.size;
      paintUploads();
      await api("POST", { creatorEmail: u.email, mediaKey: key, name: u.name, title: u.name.replace(/\.[^.]+$/, "").replace(/_+/g, " ").trim(), note: u.note });
      uploads.splice(uploads.indexOf(u), 1);
      paintList();
    } catch (err) {
      const cancelled = u.state === "cancelled" || (err && err.code === "MEDIA_CANCELLED");
      u.state = cancelled ? "cancelled" : "error";
      u.error = cancelled ? "" : String((err && err.message) || "Upload failed");
    } finally {
      u.file = null;
      paintUploads();
    }
  }

  async function act(id, method, body, done) {
    if (busy.has(id)) return;
    busy.add(id);
    paintList();
    try {
      await api(method, { id, ...body });
      if (done) done();
    } catch (err) {
      alert(err.message);
    } finally {
      busy.delete(id);
      paintList();
    }
  }

  function onClick(e) {
    const hit = (attr) => {
      const el = e.target.closest(`[${attr}]`);
      return el ? { el, v: el.getAttribute(attr) } : null;
    };
    let h;
    if ((h = hit("data-auto-play"))) ctx.openVideo(h.el.getAttribute("data-name"), h.v);
    else if ((h = hit("data-auto-cancel"))) {
      const u = uploads.find((x) => x.id === h.v);
      if (u && (u.state === "queued" || u.state === "uploading")) {
        u.state = "cancelled";
        if (u.ctrl) u.ctrl.abort();
        paintUploads();
      }
    } else if ((h = hit("data-auto-ask"))) {
      asking.set(h.v, asking.get(h.v) || "");
      paintList();
      const t = $(`[data-auto-text="${CSS.escape(h.v)}"]`);
      if (t) t.focus();
    } else if ((h = hit("data-auto-ask-close"))) {
      asking.delete(h.v);
      paintList();
    } else if ((h = hit("data-auto-change"))) {
      const note = String(asking.get(h.v) || "").trim();
      if (!note) { alert("Write what should change first."); return; }
      const id = h.v;
      act(id, "PATCH", { action: "changes", note }, () => asking.delete(id));
    } else if ((h = hit("data-auto-send"))) act(h.v, "PATCH", { action: "send" });
    else if ((h = hit("data-auto-retry"))) act(h.v, "PATCH", { action: "retry" });
    else if ((h = hit("data-auto-delete"))) {
      if (window.confirm(`Delete "${h.el.getAttribute("data-name")}"?\n\nThe uploaded video and its edits are removed. This can't be undone.`)) act(h.v, "DELETE");
    }
  }

  function bind() {
    root.addEventListener("click", onClick);
    root.addEventListener("input", (e) => {
      const t = e.target.closest("[data-auto-text]");
      if (t) asking.set(t.getAttribute("data-auto-text"), t.value);
    });
    root.addEventListener("change", (e) => {
      if (e.target.matches("[data-auto-creator]")) { picked = e.target.value; paintStyleNote(); }
      if (e.target.matches("[data-auto-input]")) {
        const files = Array.from(e.target.files || []);
        e.target.value = "";
        if (files.length) addFiles(files);
      }
    });
    const drop = $("[data-auto-drop]");
    drop.addEventListener("dragover", (e) => { e.preventDefault(); drop.classList.add("is-over"); });
    drop.addEventListener("dragleave", (e) => { if (!drop.contains(e.relatedTarget)) drop.classList.remove("is-over"); });
    drop.addEventListener("drop", (e) => {
      e.preventDefault();
      drop.classList.remove("is-over");
      addFiles(e.dataTransfer && e.dataTransfer.files);
    });
  }

  function mount(host, context) {
    ctx = context;
    if (root && host.contains(root)) { // already showing: the studio repaints often, this page keeps itself fresh
      const sel = $("[data-auto-creator]");
      if (sel && sel.options.length - 1 !== ctx.creators().length) {
        const t = document.createElement("template");
        t.innerHTML = pageHTML();
        sel.innerHTML = t.content.querySelector("[data-auto-creator]").innerHTML;
      }
      return;
    }
    host.innerHTML = pageHTML();
    root = host.firstElementChild;
    bind();
    paintUploads();
    paintStyleNote();
    paintList();
    refresh();
    clearInterval(timer);
    timer = setInterval(() => {
      if (!root || !document.contains(root)) { clearInterval(timer); timer = null; root = null; return; }
      if (!document.hidden && !busy.size) refresh();
    }, POLL_MS);
  }

  window.LuckyAutoEdit = { mount, uploading: () => uploads.some(isActive) };
})();
