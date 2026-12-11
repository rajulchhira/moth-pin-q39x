/**
 * Control → Telegram (desk321). Owner approves every post to @bizgarh.
 * Drafts come from GET /api/telegram/queue; each card's image is drawn here on a
 * canvas (1080×1080, brand colours) and sent with the approval.
 */
(function () {
  "use strict";

  var API = "/api/telegram/queue";
  var SIZE = 1080;
  var THEMES = {
    indigo: ["#1e1b4b", "#312e81", "#3b1d7a"],
    sunrise: ["#312e81", "#6d28d9", "#be185d"],
    dusk: ["#0f172a", "#1e1b4b", "#4c1d95"],
    violet: ["#2e1065", "#4c1d95", "#6d28d9"]
  };
  var KIND_LABEL = {
    brief: "Morning brief", close: "Closing update", term: "Term of the day", lesson: "Lesson",
    course_new: "New course", course_price: "Price drop", course_lessons: "New lessons", webinar_new: "Live session", custom: "Your post"
  };
  var state = { pending: [], history: [], channel: "@bizgarh", botReady: true };
  var logo = null;

  function esc(s) {
    return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }
  function $(sel, root) { return (root || document).querySelector(sel); }

  function loadLogo() {
    if (logo) return logo;
    logo = new Promise(function (resolve) {
      var img = new Image();
      img.onload = function () { resolve(img); };
      img.onerror = function () { resolve(null); };
      img.src = "/img/bizgarh-avatar-336.png?v=desk267";
    });
    return logo;
  }

  function loadImage(src) {
    return new Promise(function (resolve) {
      var img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = function () { resolve(img); };
      img.onerror = function () { resolve(null); };
      img.src = src;
    });
  }

  /* ---------- canvas card ---------- */

  function wrap(ctx, text, maxWidth, maxLines) {
    var words = String(text || "").split(/\s+/).filter(Boolean);
    var lines = [];
    var line = "";
    for (var i = 0; i < words.length; i += 1) {
      var test = line ? line + " " + words[i] : words[i];
      if (ctx.measureText(test).width > maxWidth && line) {
        lines.push(line);
        line = words[i];
        if (lines.length === maxLines) break;
      } else {
        line = test;
      }
    }
    if (lines.length < maxLines && line) lines.push(line);
    var used = lines.join(" ").split(/\s+/).length;
    if (used < words.length && lines.length) {
      var last = lines[lines.length - 1];
      while (ctx.measureText(last + "…").width > maxWidth && last.indexOf(" ") > 0) last = last.replace(/\s+\S+$/, "");
      lines[lines.length - 1] = last + "…";
    }
    return lines;
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  /** Draw a post card; returns a JPEG data URL. card = { tag, title, lines[], date, theme }. */
  async function drawCard(card) {
    var c = document.createElement("canvas");
    c.width = SIZE;
    c.height = SIZE;
    var ctx = c.getContext("2d");
    var font = "Inter, 'Segoe UI', Roboto, Arial, sans-serif";
    var t = THEMES[card.theme] || THEMES.indigo;

    var g = ctx.createLinearGradient(0, 0, SIZE, SIZE);
    g.addColorStop(0, t[0]); g.addColorStop(0.55, t[1]); g.addColorStop(1, t[2]);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, SIZE, SIZE);
    [[SIZE * 0.92, SIZE * 0.05, "rgba(225,29,116,0.45)"], [SIZE * 0.05, SIZE * 0.98, "rgba(124,58,237,0.55)"]].forEach(function (p) {
      var r = ctx.createRadialGradient(p[0], p[1], 0, p[0], p[1], SIZE * 0.6);
      r.addColorStop(0, p[2]); r.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = r;
      ctx.fillRect(0, 0, SIZE, SIZE);
    });
    ctx.strokeStyle = "rgba(255,255,255,0.05)";
    ctx.lineWidth = 1;
    for (var x = 0; x <= SIZE; x += 54) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, SIZE); ctx.stroke(); }
    for (var y = 0; y <= SIZE; y += 54) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(SIZE, y); ctx.stroke(); }

    var pad = 84;
    var img = await loadLogo();
    if (img) {
      ctx.save();
      ctx.beginPath(); ctx.arc(pad + 42, 120, 42, 0, Math.PI * 2); ctx.closePath(); ctx.clip();
      ctx.fillStyle = "#fff"; ctx.fillRect(pad, 78, 84, 84);
      ctx.drawImage(img, pad, 78, 84, 84);
      ctx.restore();
    }
    ctx.fillStyle = "#fff";
    ctx.textBaseline = "middle";
    ctx.font = "800 44px " + font;
    ctx.fillText("Bizgarh", pad + 104, 108);
    ctx.font = "500 24px " + font;
    ctx.fillStyle = "rgba(255,255,255,0.7)";
    ctx.fillText("t.me/bizgarh", pad + 106, 146);
    if (card.date) {
      ctx.font = "700 28px " + font;
      ctx.textAlign = "right";
      ctx.fillStyle = "rgba(255,255,255,0.85)";
      ctx.fillText(card.date, SIZE - pad, 120);
      ctx.textAlign = "left";
    }

    var yy = 250;
    if (card.tag) {
      ctx.font = "800 24px " + font;
      var tag = String(card.tag).toUpperCase().split("").join(" ");
      var tw = ctx.measureText(tag).width + 64;
      roundRect(ctx, pad, yy, tw, 56, 28);
      ctx.fillStyle = "rgba(255,255,255,0.14)"; ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,0.28)"; ctx.lineWidth = 2; ctx.stroke();
      ctx.beginPath(); ctx.arc(pad + 26, yy + 28, 7, 0, Math.PI * 2); ctx.fillStyle = "#34d399"; ctx.fill();
      ctx.fillStyle = "#fff";
      ctx.fillText(tag, pad + 44, yy + 29);
      yy += 110;
    }

    var maxW = SIZE - pad * 2;
    var titleSize = String(card.title || "").length > 40 ? 64 : 76;
    ctx.font = "800 " + titleSize + "px " + font;
    ctx.fillStyle = "#fff";
    ctx.textBaseline = "alphabetic";
    var tl = wrap(ctx, card.title, maxW, 3);
    tl.forEach(function (l) { yy += titleSize * 1.12; ctx.fillText(l, pad, yy); });
    yy += 44;

    var lines = (card.lines || []).filter(Boolean);
    var bottom = SIZE - 150;
    if (lines.length > 1) {
      ctx.font = "600 34px " + font;
      for (var i = 0; i < lines.length && yy < bottom - 40; i += 1) {
        var wl = wrap(ctx, lines[i], maxW - 48, 2);
        ctx.fillStyle = "#f9a8d4";
        ctx.beginPath(); ctx.arc(pad + 10, yy + 22, 8, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "rgba(255,255,255,0.92)";
        wl.forEach(function (l) { yy += 44; if (yy < bottom) ctx.fillText(l, pad + 40, yy); });
        yy += 26;
      }
    } else if (lines.length === 1) {
      var bodySize = lines[0].length > 220 ? 34 : 40;
      ctx.font = "500 " + bodySize + "px " + font;
      ctx.fillStyle = "rgba(255,255,255,0.9)";
      var maxLines = Math.max(2, Math.floor((bottom - yy) / (bodySize * 1.4)));
      wrap(ctx, lines[0], maxW, maxLines).forEach(function (l) { yy += bodySize * 1.4; ctx.fillText(l, pad, yy); });
    }

    var bar = ctx.createLinearGradient(pad, 0, SIZE - pad, 0);
    bar.addColorStop(0, "#4f46e5"); bar.addColorStop(0.55, "#7c3aed"); bar.addColorStop(1, "#e11d74");
    ctx.fillStyle = bar;
    roundRect(ctx, pad, SIZE - 112, 120, 8, 4); ctx.fill();
    ctx.font = "700 30px " + font;
    ctx.fillStyle = "#fff";
    ctx.fillText("www.bizgarh.com", pad, SIZE - 60);
    ctx.textAlign = "right";
    ctx.fillStyle = "rgba(255,255,255,0.7)";
    ctx.font = "600 26px " + font;
    ctx.fillText("Learn the process, not tips", SIZE - pad, SIZE - 60);
    ctx.textAlign = "left";
    return c.toDataURL("image/jpeg", 0.92);
  }

  /** A photo the owner picked: scale to ≤1600px and return a JPEG data URL. */
  function fileToJpeg(file) {
    return new Promise(function (resolve, reject) {
      if (!file || !/^image\//.test(file.type)) { reject(new Error("Choose an image file")); return; }
      var url = URL.createObjectURL(file);
      loadImage(url).then(function (img) {
        URL.revokeObjectURL(url);
        if (!img) { reject(new Error("Could not read that image")); return; }
        var scale = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight));
        var c = document.createElement("canvas");
        c.width = Math.round(img.naturalWidth * scale);
        c.height = Math.round(img.naturalHeight * scale);
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        resolve(c.toDataURL("image/jpeg", 0.9));
      });
    });
  }

  /* ---------- API ---------- */

  async function api(method, body) {
    var res = await fetch(API, {
      method: method,
      credentials: "same-origin",
      headers: body ? { "Content-Type": "application/json" } : {},
      body: body ? JSON.stringify(body) : undefined
    });
    var data = await res.json().catch(function () { return {}; });
    if (!res.ok || !data.ok) throw new Error(data.error || "Request failed (" + res.status + ")");
    return data;
  }

  /* ---------- view ---------- */

  function when(iso) {
    try { return new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }); } catch (e) { return ""; }
  }

  function draftHTML(d) {
    var card = d.card || null;
    return '<article class="tg-draft" data-id="' + esc(d.id) + '">' +
      '<div class="tg-media"><div class="tg-img" data-img><span class="tg-spin">Making image…</span></div>' +
      '<label class="tg-check"><input type="checkbox" data-use-image checked> Post with image</label>' +
      (card && !d.photoUrl ? '<details class="tg-card-edit"><summary>Edit image text</summary>' +
        '<label>Title<input data-card-title value="' + esc(card.title) + '"></label>' +
        '<label>Lines (one per line)<textarea data-card-lines rows="4">' + esc((card.lines || []).join("\n")) + '</textarea></label></details>' : "") +
      "</div>" +
      '<div class="tg-body"><div class="tg-meta"><span class="tg-kind">' + esc(KIND_LABEL[d.kind] || d.kind) + "</span><span>" + esc(when(d.createdAt)) + "</span></div>" +
      '<textarea class="tg-text" data-text rows="10">' + esc(d.text) + "</textarea>" +
      '<p class="tg-hint">*bold*  _italic_  [link text](https://…)' + (d.button ? " · Button: " + esc(d.button.text) : "") + "</p>" +
      '<div class="tg-actions"><button type="button" class="btn btn-primary" data-approve>Approve &amp; post</button>' +
      '<button type="button" class="btn btn-ghost" data-skip>Skip</button><span class="tg-msg" data-msg role="status"></span></div>' +
      "</div></article>";
  }

  function historyHTML(h) {
    var first = String(h.text || "").split("\n").find(function (l) { return l.trim(); }) || "";
    return '<li class="tg-hist is-' + esc(h.status) + '"><span class="tg-hist-st">' + esc(h.status) + "</span>" +
      '<span class="tg-hist-kind">' + esc(KIND_LABEL[h.kind] || h.kind) + "</span>" +
      '<span class="tg-hist-text">' + esc(first.replace(/[*_]/g, "")) + "</span>" +
      '<span class="tg-hist-when">' + esc(when(h.doneAt)) + "</span></li>";
  }

  function render() {
    var box = $("#tgDesk");
    if (!box) return;
    var b = state.bot || {};
    var warn = !state.botReady
      ? '<div class="tg-warn">TELEGRAM_BOT_TOKEN is not set in Cloudflare, so posting will fail.</div>'
      : b.ok
        ? '<div class="tg-ok">Bot ' + esc(b.bot) + " is connected and can post to " + esc(state.channel) + ".</div>"
        : '<div class="tg-warn">Bot ' + esc(b.bot || "") + " cannot post yet: " + esc(b.error || "unknown") + '. Make it an admin of the channel with "Post messages".</div>';
    box.innerHTML =
      '<div class="ad-card tg-head"><div><h3>Telegram channel · ' + esc(state.channel) + "</h3>" +
      '<p class="muted">Every post waits here for your OK. Edit the text, check the image, then Approve &amp; post or Skip. ' +
      "Drafts arrive through the day: market brief (7 AM), term of the day (11 AM), closing update (3:40 PM), lesson (5 PM), plus new courses and live sessions.</p>" +
      '<p class="muted">The Bizgarh bot must be an admin of the channel with "Post messages".</p></div>' +
      '<button type="button" class="btn btn-ghost" data-refresh>Refresh</button></div>' + warn +
      '<h3 class="tg-h">Waiting for approval (' + state.pending.length + ")</h3>" +
      (state.pending.length ? state.pending.map(draftHTML).join("") : '<div class="ad-card"><p class="muted">Nothing waiting right now. New drafts show up through the day.</p></div>') +
      '<div class="ad-card tg-compose"><h3>Write your own post</h3>' +
      '<textarea data-c-text rows="5" placeholder="Text for the channel. *bold*, _italic_, [link](https://…)"></textarea>' +
      '<div class="tg-compose-row"><label>Image <select data-c-mode><option value="none">No image (text only)</option><option value="card">Make a Bizgarh image</option><option value="file">Upload a photo</option></select></label>' +
      '<input type="file" accept="image/*" data-c-file hidden></div>' +
      '<div data-c-card hidden><label>Image title<input data-c-title placeholder="Big text on the image"></label>' +
      '<label>Image lines (one per line)<textarea data-c-lines rows="3"></textarea></label></div>' +
      '<div class="tg-img tg-c-img" data-c-img hidden></div>' +
      '<div class="tg-actions"><button type="button" class="btn btn-primary" data-c-post>Post to channel</button><span class="tg-msg" data-c-msg role="status"></span></div></div>' +
      '<div class="ad-card"><h3>Recent</h3>' + (state.history.length ? '<ul class="tg-history">' + state.history.map(historyHTML).join("") + "</ul>" : '<p class="muted">No posts yet.</p>') + "</div>";
    state.pending.forEach(paintDraft);
  }

  function draftById(id) { return state.pending.find(function (d) { return d.id === id; }); }

  function cardFrom(el, d) {
    var card = Object.assign({}, d.card || {});
    var t = $("[data-card-title]", el);
    var l = $("[data-card-lines]", el);
    if (t) card.title = t.value;
    if (l) card.lines = l.value.split("\n").map(function (s) { return s.trim(); }).filter(Boolean);
    return card;
  }

  async function paintDraft(d) {
    var el = document.querySelector('.tg-draft[data-id="' + d.id + '"]');
    if (!el) return;
    var slot = $("[data-img]", el);
    if (d.photoUrl) {
      slot.innerHTML = '<img src="' + esc(d.photoUrl) + '" alt="">';
      return;
    }
    if (!d.card) { slot.innerHTML = '<span class="tg-spin">Text only</span>'; $("[data-use-image]", el).checked = false; return; }
    d._image = await drawCard(cardFrom(el, d));
    slot.innerHTML = '<img src="' + d._image + '" alt="Post image preview">';
  }

  function msg(el, text, bad) {
    if (!el) return;
    el.textContent = text || "";
    el.classList.toggle("is-bad", Boolean(bad));
  }

  async function load() {
    var box = $("#tgDesk");
    if (box && !state.loaded) box.innerHTML = '<div class="ad-card"><p class="muted">Loading drafts…</p></div>';
    try {
      var data = await api("GET");
      state.pending = data.pending || [];
      state.history = data.history || [];
      state.channel = data.channel || "@bizgarh";
      state.botReady = data.botReady !== false;
      state.bot = data.bot || null;
      state.loaded = true;
      render();
    } catch (err) {
      if (box) box.innerHTML = '<div class="ad-card"><h3>Telegram</h3><p class="muted">' + esc(err.message) + "</p></div>";
    }
  }

  var composeImage = "";
  var repaintTimer = null;

  async function onClick(ev) {
    var t = ev.target;
    if (t.closest("[data-refresh]")) { load(); return; }
    var el = t.closest(".tg-draft");
    if (el && (t.closest("[data-approve]") || t.closest("[data-skip]"))) {
      var d = draftById(el.getAttribute("data-id"));
      var m = $("[data-msg]", el);
      var buttons = el.querySelectorAll("button");
      buttons.forEach(function (b) { b.disabled = true; });
      try {
        if (t.closest("[data-skip]")) {
          await api("POST", { action: "skip", id: d.id });
        } else {
          var useImage = $("[data-use-image]", el).checked;
          msg(m, "Posting…");
          await api("POST", { action: "approve", id: d.id, text: $("[data-text]", el).value, useImage: useImage, image: useImage && !d.photoUrl ? d._image || "" : "" });
        }
        load();
      } catch (err) {
        msg(m, err.message, true);
        buttons.forEach(function (b) { b.disabled = false; });
      }
      return;
    }
    if (t.closest("[data-c-post]")) {
      var root = $(".tg-compose");
      var cm = $("[data-c-msg]", root);
      var text = $("[data-c-text]", root).value.trim();
      var mode = $("[data-c-mode]", root).value;
      if (mode === "card") composeImage = await drawCard({ title: $("[data-c-title]", root).value, lines: $("[data-c-lines]", root).value.split("\n").filter(Boolean), theme: "indigo" });
      var image = mode === "none" ? "" : composeImage;
      if (!text && !image) { msg(cm, "Write something or add an image", true); return; }
      if (!window.confirm("Post this to " + state.channel + " now?")) return;
      t.disabled = true;
      msg(cm, "Posting…");
      try {
        await api("POST", { action: "post", text: text, image: image });
        composeImage = "";
        load();
      } catch (err) {
        msg(cm, err.message, true);
        t.disabled = false;
      }
    }
  }

  async function onInput(ev) {
    var t = ev.target;
    var el = t.closest(".tg-draft");
    if (el && (t.matches("[data-card-title]") || t.matches("[data-card-lines]"))) {
      clearTimeout(repaintTimer);
      repaintTimer = setTimeout(function () { paintDraft(draftById(el.getAttribute("data-id"))); }, 350);
      return;
    }
    var root = t.closest(".tg-compose");
    if (!root) return;
    var mode = $("[data-c-mode]", root).value;
    var preview = $("[data-c-img]", root);
    if (t.matches("[data-c-mode]")) {
      $("[data-c-card]", root).hidden = mode !== "card";
      $("[data-c-file]", root).hidden = mode !== "file";
      preview.hidden = mode === "none";
      composeImage = "";
      preview.innerHTML = "";
    }
    if (mode === "file" && t.matches("[data-c-file]") && t.files && t.files[0]) {
      try {
        composeImage = await fileToJpeg(t.files[0]);
        preview.innerHTML = '<img src="' + composeImage + '" alt="">';
      } catch (err) { msg($("[data-c-msg]", root), err.message, true); }
    }
    if (mode === "card" && (t.matches("[data-c-title]") || t.matches("[data-c-lines]") || t.matches("[data-c-mode]"))) {
      clearTimeout(repaintTimer);
      repaintTimer = setTimeout(async function () {
        composeImage = await drawCard({ title: $("[data-c-title]", root).value || "Your title here", lines: $("[data-c-lines]", root).value.split("\n").filter(Boolean), theme: "indigo" });
        preview.innerHTML = '<img src="' + composeImage + '" alt="">';
      }, 350);
    }
  }

  function mount() {
    var box = $("#tgDesk");
    if (!box || box.getAttribute("data-bound")) return;
    box.setAttribute("data-bound", "1");
    box.addEventListener("click", onClick);
    box.addEventListener("input", onInput);
    box.addEventListener("change", onInput);
    state.loaded = false;
    load();
  }

  window.TelegramDesk = {
    viewHTML: function () {
      setTimeout(mount, 0);
      return '<div id="tgDesk" class="tg-desk"><div class="ad-card"><p class="muted">Loading drafts…</p></div></div>';
    },
    drawCard: drawCard
  };
})();
