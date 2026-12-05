/* Control desk shell (desk282): nav icons, phone tab bar, "Jump to" palette, KPI icons and
   count-up, table labels for phone cards, and enter animations. Loaded after admin-app.js.
   Presentation only: every screen still renders through paint() in admin-app.js. */
(function () {
  "use strict";
  if (window.__cdShell) return;
  window.__cdShell = true;

  var ICON = {
    dashboard: '<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/>',
    analytics: '<path d="M3 21h18"/><path d="M6 17v-6M11 17V6M16 17v-9M21 17v-4"/>',
    students: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18.5 14.6a6.5 6.5 0 0 1 3 5.4"/>',
    leads: '<path d="M3 4h18l-7 9v6l-4 2v-8z"/>',
    staff: '<path d="M12 3l8 3v6c0 4.6-3.2 8-8 9-4.8-1-8-4.4-8-9V6z"/><path d="M9 12l2 2 4-4"/>',
    performance: '<path d="M3 17l5-5 4 4 8-9"/><path d="M15 7h5v5"/>',
    referrals: '<circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="6" r="2.5"/><circle cx="18" cy="18" r="2.5"/><path d="M8.2 10.9l7.6-3.8M8.2 13.1l7.6 3.8"/>',
    commissions: '<path d="M19 5L5 19"/><circle cx="7" cy="7" r="2.5"/><circle cx="17" cy="17" r="2.5"/>',
    payouts: '<rect x="2.5" y="6" width="19" height="13" rx="2.5"/><path d="M2.5 10.5h19M16 15h2"/>',
    crm: '<path d="M8 10h8M8 14h5"/><rect x="4" y="4" width="16" height="16" rx="3"/><path d="M9 4v2M15 4v2"/>',
    courses: '<path d="M12 6.5C10.5 5 8 4.5 3 4.5v14c5 0 7.5.5 9 2 1.5-1.5 4-2 9-2v-14c-5 0-7.5.5-9 2z"/><path d="M12 6.5v14"/>',
    nextpath: '<circle cx="5.5" cy="18.5" r="2.5"/><circle cx="18.5" cy="4.5" r="2.5"/><path d="M8 18.5h6.5a3.5 3.5 0 0 0 0-7h-5a3.5 3.5 0 0 1 0-7H16"/>',
    mentors: '<circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/>',
    webinars: '<rect x="2.5" y="6" width="13" height="12" rx="2.5"/><path d="M15.5 10.5l6-3.5v10l-6-3.5z"/>',
    enrolls: '<rect x="5" y="4" width="14" height="17" rx="2.5"/><path d="M9 4V3h6v1M9 13l2 2 4-4"/>',
    classroom: '<path d="M2 9l10-5 10 5-10 5z"/><path d="M6 11.5V16c0 1.5 2.7 3 6 3s6-1.5 6-3v-4.5M22 9v6"/>',
    live: '<circle cx="12" cy="12" r="2.5"/><path d="M7.5 7.5a6.4 6.4 0 0 0 0 9M16.5 7.5a6.4 6.4 0 0 1 0 9M4.5 4.5a10.6 10.6 0 0 0 0 15M19.5 4.5a10.6 10.6 0 0 1 0 15"/>',
    orders: '<path d="M5 8h14l-1 12H6z"/><path d="M9 8V7a3 3 0 0 1 6 0v1"/>',
    payments: '<circle cx="12" cy="12" r="9.2"/><path d="M8.8 7.8h6.4M8.8 10.8h6.4M8.8 7.8h1.7a3 3 0 0 1 0 6H8.8l4.4 3.6"/>',
    refunds: '<path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v5h5"/>',
    coupons: '<path d="M3 12V4h8l10 10-8 8z"/><circle cx="8" cy="8.5" r="1.5"/>',
    social: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.8 3 2.8 15 0 18M12 3c-2.8 3-2.8 15 0 18"/>',
    support: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3.5"/><path d="M5.6 5.6l3.9 3.9M14.5 14.5l3.9 3.9M18.4 5.6l-3.9 3.9M9.5 14.5l-3.9 3.9"/>',
    notifs: '<path d="M6 16v-5a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 21h4"/>',
    community: '<path d="M4 5h16v11H10l-5 4v-4H4z"/><path d="M8.5 9.5h7M8.5 12.5h4.5"/>',
    reviews: '<path d="M12 3l2.6 5.3 5.9.9-4.2 4.1 1 5.8L12 16.4 6.7 19.1l1-5.8L3.5 9.2l5.9-.9z"/>',
    sessions: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>',
    audit: '<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>',
    settings: '<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>',
    footer: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
    menu: '<path d="M4 7h16M4 12h16M4 17h10"/>',
    search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>',
    theme: '<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5z"/>',
    rupee: '<path d="M7 5h10M7 9.5h10M7 5h3.5a4.5 4.5 0 0 1 0 9H7l7 6"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>',
    wallet: '<path d="M4 7.5A2.5 2.5 0 0 1 6.5 5H18v4"/><rect x="4" y="7.5" width="17" height="12" rx="2.5"/><path d="M16.5 13.5h1.5"/>',
    spark: '<path d="M13 2L5 13.5h6L10 22l9-12.5h-6z"/>'
  };

  function svg(name, cls) {
    return '<svg class="' + (cls || "cd-ico") + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (ICON[name] || ICON.dashboard) + "</svg>";
  }

  var reduce = false;
  try { reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) { /* ignore */ }

  function $(id) { return document.getElementById(id); }

  /* ---------- Sidebar: an icon on every destination ---------- */
  function decorateNav() {
    var side = $("adminSide");
    if (!side) return;
    side.querySelectorAll(".ad-nav button[data-route]").forEach(function (btn) {
      if (btn.querySelector(".cd-ico")) return;
      var label = btn.textContent;
      btn.textContent = "";
      btn.insertAdjacentHTML("afterbegin", svg(btn.getAttribute("data-route")));
      var s = document.createElement("span");
      s.className = "cd-nav-text";
      s.textContent = label;
      btn.appendChild(s);
    });
    var out = $("staffLogout");
    if (out && !out.querySelector(".cd-ico")) {
      out.insertAdjacentHTML("afterbegin", '<svg class="cd-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 16l-4-4 4-4M6 12h9"/></svg>');
    }
  }

  /* ---------- Header: menu icon, Jump to, shadow once scrolled ---------- */
  function decorateHead() {
    var menu = $("adMenu");
    if (menu && !menu.dataset.cd) {
      menu.dataset.cd = "1";
      menu.innerHTML = svg("menu");
      menu.setAttribute("aria-label", "Open menu");
      menu.classList.add("cd-menu");
    }
    var pill = $("adminPill");
    if (pill && !$("cdJump")) {
      var tools = document.createElement("div");
      tools.className = "cd-head-tools";
      pill.parentNode.insertBefore(tools, pill);
      var mac = /Mac|iPhone|iPad/.test(navigator.platform || "");
      tools.innerHTML = '<button type="button" class="cd-jump" id="cdJump" aria-haspopup="dialog">' + svg("search") +
        '<span>Jump to…</span><kbd>' + (mac ? "⌘K" : "Ctrl K") + "</kbd></button>";
      tools.appendChild(pill);
      $("cdJump").addEventListener("click", openPalette);
    }
  }
  function onScroll() {
    var head = document.querySelector(".ad-head");
    if (head) head.classList.toggle("cd-scrolled", (window.scrollY || 0) > 6);
  }

  /* ---------- Phone: bottom tab bar ---------- */
  var TAB_ORDER = ["dashboard", "students", "courses", "orders", "leads", "support", "mentors", "webinars", "enrolls"];
  function navItems() {
    try {
      return visibleNav().reduce(function (all, g) {
        g.items.forEach(function (it) {
          if (it.themeSidebar || it.id === "theme") return;
          all.push({ id: it.id, label: it.label, group: g.group });
        });
        return all;
      }, []);
    } catch (e) { return []; }
  }
  function currentRoute() {
    try {
      if (Ad.route === "courseBuilder") return "courses";
      if (Ad.route === "mentorBuilder") return "mentors";
      if (Ad.route === "webinarBuilder") return "webinars";
      return Ad.route;
    } catch (e) { return ""; }
  }
  function renderTabs() {
    var app = $("adminApp");
    if (!app) return;
    var bar = $("cdTabs");
    var items = navItems();
    var ids = TAB_ORDER.filter(function (id) { return items.some(function (it) { return it.id === id; }); }).slice(0, 4);
    var sig = ids.join(",");
    if (!bar) {
      bar = document.createElement("nav");
      bar.id = "cdTabs";
      bar.className = "cd-tabs";
      bar.setAttribute("aria-label", "Quick sections");
      app.appendChild(bar);
      bar.addEventListener("click", function (e) {
        var b = e.target.closest("button");
        if (!b) return;
        if (b.dataset.cdTab === "__menu") { try { setAdminNav(true); } catch (x) { /* ignore */ } return; }
        try { go(b.dataset.cdTab); } catch (x) { /* ignore */ }
      });
    }
    if (bar.dataset.sig !== sig) {
      bar.dataset.sig = sig;
      var short = { dashboard: "Home", students: "Students", courses: "Courses", orders: "Orders", leads: "Leads", support: "Support", mentors: "Mentors", webinars: "Webinars", enrolls: "Enrolls" };
      bar.innerHTML = ids.map(function (id) {
        return '<button type="button" data-cd-tab="' + id + '">' + svg(id) + "<span>" + short[id] + "</span></button>";
      }).join("") + '<button type="button" data-cd-tab="__menu" aria-label="All sections">' + svg("menu") + "<span>More</span></button>";
    }
    var now = currentRoute();
    bar.querySelectorAll("button").forEach(function (b) {
      var on = b.dataset.cdTab === now;
      b.classList.toggle("on", on);
      if (on) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current");
    });
  }

  /* ---------- Jump to (Ctrl/Cmd + K) ---------- */
  var pal = null, palIdx = 0, palList = [], palReturn = null;
  function paletteRows(q) {
    var rows = navItems().map(function (it) { return { id: it.id, label: it.label, hint: it.group, icon: it.id }; });
    rows.push({ id: "__theme", label: "Switch light / dark theme", hint: "Display", icon: "theme" });
    q = String(q || "").trim().toLowerCase();
    if (!q) return rows;
    // A section whose own name matches comes before one that only matches by its group.
    function rank(r) {
      var label = r.label.toLowerCase();
      if (label.indexOf(q) === 0) return 0;
      if (label.indexOf(q) !== -1) return 1;
      return (r.hint + " " + r.id).toLowerCase().indexOf(q) !== -1 ? 2 : 9;
    }
    return rows.map(function (r, i) { return { r: r, k: rank(r), i: i }; })
      .filter(function (x) { return x.k < 9; })
      .sort(function (a, b) { return a.k - b.k || a.i - b.i; })
      .map(function (x) { return x.r; });
  }
  function drawPalette() {
    var list = pal.querySelector(".cd-pal-list");
    if (palIdx >= palList.length) palIdx = Math.max(0, palList.length - 1);
    list.innerHTML = palList.length ? palList.map(function (r, i) {
      return '<button type="button" role="option" id="cdPalOpt' + i + '" data-i="' + i + '" class="' + (i === palIdx ? "on" : "") + '" aria-selected="' + (i === palIdx) + '">' +
        svg(r.icon) + "<span>" + escapeHtml(r.label) + "</span><em>" + escapeHtml(r.hint) + "</em></button>";
    }).join("") : '<p class="cd-pal-none">Nothing matches. Try “orders” or “students”.</p>';
    var input = pal.querySelector("input");
    input.setAttribute("aria-activedescendant", palList.length ? "cdPalOpt" + palIdx : "");
    var on = list.querySelector(".on");
    if (on && on.scrollIntoView) on.scrollIntoView({ block: "nearest" });
  }
  function runPalette(i) {
    var r = palList[i];
    if (!r) return;
    closePalette();
    if (r.id === "__theme") {
      try { applyControlTheme(getControlTheme() === "dark" ? "light" : "dark"); } catch (e) { /* ignore */ }
      return;
    }
    try { go(r.id); } catch (e) { /* ignore */ }
  }
  function openPalette() {
    if (pal) return;
    var app = $("adminApp");
    if (!app || app.classList.contains("hidden")) return;
    palReturn = document.activeElement;
    pal = document.createElement("div");
    pal.className = "cd-pal";
    pal.setAttribute("role", "dialog");
    pal.setAttribute("aria-modal", "true");
    pal.setAttribute("aria-label", "Jump to a section");
    pal.innerHTML = '<div class="cd-pal-card"><label class="cd-pal-in">' + svg("search") +
      '<input type="text" placeholder="Jump to a section…" autocomplete="off" spellcheck="false" role="combobox" aria-expanded="true" aria-controls="cdPalList" aria-label="Jump to a section"><kbd>Esc</kbd></label>' +
      '<div class="cd-pal-list" id="cdPalList" role="listbox"></div></div>';
    document.body.appendChild(pal);
    palIdx = 0;
    palList = paletteRows("");
    drawPalette();
    var input = pal.querySelector("input");
    input.focus();
    input.addEventListener("input", function () { palIdx = 0; palList = paletteRows(input.value); drawPalette(); });
    pal.addEventListener("mousedown", function (e) { if (e.target === pal) closePalette(); });
    pal.addEventListener("click", function (e) {
      var b = e.target.closest("button[data-i]");
      if (b) runPalette(Number(b.dataset.i));
    });
    pal.addEventListener("keydown", function (e) {
      if (e.key === "ArrowDown") { e.preventDefault(); palIdx = Math.min(palList.length - 1, palIdx + 1); drawPalette(); }
      else if (e.key === "ArrowUp") { e.preventDefault(); palIdx = Math.max(0, palIdx - 1); drawPalette(); }
      else if (e.key === "Enter") { e.preventDefault(); e.stopPropagation(); runPalette(palIdx); }
      else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); closePalette(); }
      else if (e.key === "Tab") { e.preventDefault(); }
    });
  }
  function closePalette() {
    if (!pal) return;
    pal.remove();
    pal = null;
    try { if (palReturn && palReturn.focus) palReturn.focus(); } catch (e) { /* ignore */ }
  }
  document.addEventListener("keydown", function (e) {
    if ((e.ctrlKey || e.metaKey) && !e.altKey && String(e.key).toLowerCase() === "k") {
      var app = $("adminApp");
      if (!app || app.classList.contains("hidden")) return;
      e.preventDefault();
      if (pal) closePalette(); else openPalette();
    }
  });

  /* ---------- Each screen: icons, labels, count-up, enter animation ---------- */
  var KPI_RULES = [
    [/refund/i, "refunds", "red"],
    [/pending|unpaid|due/i, "clock", "amber"],
    [/ticket|support/i, "support", "amber"],
    [/commission/i, "commissions", "violet"],
    [/payout/i, "wallet", "violet"],
    [/revenue|today|sales|earn|paid|gmv/i, "rupee", "green"],
    [/order/i, "orders", "indigo"],
    [/student|learner|signup|active/i, "students", "indigo"],
    [/course|lesson/i, "courses", "pink"],
    [/admin|staff|creator/i, "staff", "violet"],
    [/click|referr/i, "referrals", "pink"],
    [/lead/i, "leads", "amber"]
  ];
  function countUp(el) {
    var text = el.textContent.trim();
    var m = /^(₹\s?)?([\d,]+)$/.exec(text);
    if (!m) return;
    var target = parseInt(m[2].replace(/,/g, ""), 10);
    if (!(target > 0)) return;
    var prefix = m[1] || "";
    var start = performance.now();
    var dur = Math.min(1100, 520 + Math.log10(target + 1) * 160);
    function step(now) {
      if (!el.isConnected) return;
      var t = Math.min(1, (now - start) / dur);
      var v = Math.round(target * (1 - Math.pow(1 - t, 3)));
      el.textContent = t < 1 ? prefix + v.toLocaleString("en-IN") : text;
      if (t < 1) requestAnimationFrame(step);
    }
    el.textContent = prefix + "0";
    requestAnimationFrame(step);
    // Background tabs pause animation frames: always land on the real figure.
    setTimeout(function () { if (el.isConnected) el.textContent = text; }, dur + 300);
  }

  var lastKey = "";
  function enhanceView() {
    var view = $("adminView");
    if (!view) return;
    var key = location.hash + "|" + (function () { try { return typeof Ad.range === "string" ? Ad.range : "custom"; } catch (e) { return ""; } })();
    var fresh = key !== lastKey;
    lastKey = key;

    view.querySelectorAll(".ad-kpi:not([data-cd])").forEach(function (card, i) {
      card.dataset.cd = "1";
      card.style.setProperty("--cd-i", String(Math.min(i, 16)));
      var label = card.querySelector("span");
      var rule = null;
      var txt = label ? label.textContent : "";
      for (var r = 0; r < KPI_RULES.length; r++) { if (KPI_RULES[r][0].test(txt)) { rule = KPI_RULES[r]; break; } }
      if (!rule) rule = [null, "spark", "indigo"];
      card.classList.add("cd-tone-" + rule[2]);
      card.insertAdjacentHTML("afterbegin", '<i class="cd-kpi-ico">' + svg(rule[1]) + "</i>");
      var b = card.querySelector("b");
      if (b && fresh && !reduce) countUp(b);
    });

    view.querySelectorAll("table.ad-table:not([data-cd])").forEach(function (tb) {
      tb.dataset.cd = "1";
      var heads = [].map.call(tb.querySelectorAll("thead th"), function (th) { return th.textContent.trim(); });
      tb.querySelectorAll("tbody tr").forEach(function (tr) {
        [].forEach.call(tr.children, function (td, i) {
          if (heads[i]) td.setAttribute("data-label", heads[i]);
          else td.classList.add("cd-td-plain");
        });
      });
    });

    view.querySelectorAll(".chart-svg:not([data-cd])").forEach(function (chart) {
      chart.dataset.cd = "1";
      var lines = chart.querySelectorAll("polyline");
      if (lines[1]) { lines[1].setAttribute("pathLength", "1"); lines[1].classList.add("cd-line"); }
      if (lines[0]) lines[0].classList.add("cd-area");
    });

    var n = 0;
    view.querySelectorAll(".ad-card, .desk-row, .staff-card, .ad-table-wrap, .cb-card-row, .cb-panel").forEach(function (el) {
      if (el.dataset.cdI) return;
      el.dataset.cdI = "1";
      el.style.setProperty("--cd-i", String(Math.min(n++, 14)));
    });

    if (fresh && !reduce) {
      view.classList.remove("cd-enter");
      void view.offsetWidth;
      view.classList.add("cd-enter");
      clearTimeout(enhanceView.t);
      enhanceView.t = setTimeout(function () { view.classList.remove("cd-enter"); }, 1400);
    }
    if (fresh) revealActiveNav();
    renderTabs();
  }

  /* Keep the current section visible in the sidebar when it sits below the fold. */
  function revealActiveNav() {
    var on = document.querySelector("#adminSide .ad-nav button.on");
    if (!on) return;
    var box = on.parentElement;
    while (box && box.id !== "adminApp" && !(box.scrollHeight > box.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(box).overflowY))) box = box.parentElement;
    if (!box || box.id === "adminApp") return;
    var r = on.getBoundingClientRect(), b = box.getBoundingClientRect();
    if (r.top < b.top + 8) box.scrollTop -= (b.top + 8 - r.top);
    else if (r.bottom > b.bottom - 8) box.scrollTop += (r.bottom - b.bottom + 8);
  }

  /* ---------- Wiring ---------- */
  var queued = false;
  function queue() {
    if (queued) return;
    queued = true;
    requestAnimationFrame(function () {
      queued = false;
      try { decorateHead(); decorateNav(); enhanceView(); } catch (e) { try { console.error(e); } catch (x) { /* ignore */ } }
    });
  }
  function start() {
    var view = $("adminView"), side = $("adminSide");
    if (!view || !side) return;
    document.documentElement.classList.add("cd-on");
    try {
      new MutationObserver(queue).observe(view, { childList: true, subtree: true });
      new MutationObserver(queue).observe(side, { childList: true });
    } catch (e) { /* older browsers: the first pass below still runs */ }
    window.addEventListener("hashchange", queue);
    window.addEventListener("scroll", onScroll, { passive: true });
    queue();
  }
  start();
})();
