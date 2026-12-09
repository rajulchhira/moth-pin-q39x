/**
 * Creator link-in-bio (/rehan, /c/<slug>) — desk267
 * Data: GET /api/creator-page?slug=… (small, edge-cached). Falls back to the
 * pre-rendered Rehan Khan copy if the API is unreachable.
 */
(function () {
  "use strict";

  var STORAGE_KEY = "bizgarhLinkClicks";
  var slug = String(window.__creatorSlug || "rehan-khan");
  if (slug === "rehan") slug = "rehan-khan";
  var BRAND = slug === "bizgarh"; // desk301: Bizgarh's own /links page

  var ICONS = {
    telegram: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19.8 5.3 4.1 11.3c-1 .4-1 1-.2 1.3l4 1.2 1.5 4.7c.2.5.6.6 1 .4l2.2-1.8 4.2 3.1c.8.4 1.3.2 1.5-.7l2.7-13c.3-1.1-.4-1.6-1.2-1.2zM8.8 13l8.2-5.2c.4-.2.7 0 .4.3l-7 6.4-.2 2.8z"/></svg>',
    instagram: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8.3 4h7.4A4.3 4.3 0 0 1 20 8.3v7.4A4.3 4.3 0 0 1 15.7 20H8.3A4.3 4.3 0 0 1 4 15.7V8.3A4.3 4.3 0 0 1 8.3 4zm7.4 1.6H8.3A2.7 2.7 0 0 0 5.6 8.3v7.4a2.7 2.7 0 0 0 2.7 2.7h7.4a2.7 2.7 0 0 0 2.7-2.7V8.3a2.7 2.7 0 0 0-2.7-2.7zM12 8.5A3.5 3.5 0 1 1 8.5 12 3.5 3.5 0 0 1 12 8.5zm0 1.5A2 2 0 1 0 14 12a2 2 0 0 0-2-2zm4.1-2.7a.85.85 0 1 1-.85.85.85.85 0 0 1 .85-.85z"/></svg>',
    youtube: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21.6 7.2a2.6 2.6 0 0 0-1.8-1.8C18.2 5 12 5 12 5s-6.2 0-7.8.4A2.6 2.6 0 0 0 2.4 7.2 27 27 0 0 0 2 12a27 27 0 0 0 .4 4.8 2.6 2.6 0 0 0 1.8 1.8C5.8 19 12 19 12 19s6.2 0 7.8-.4a2.6 2.6 0 0 0 1.8-1.8A27 27 0 0 0 22 12a27 27 0 0 0-.4-4.8zM10 15V9l5.2 3z"/></svg>',
    facebook: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13.4 21v-7.6h2.6l.4-3h-3V8.5c0-.9.3-1.5 1.5-1.5h1.6V4.3c-.3 0-1.2-.1-2.3-.1-2.3 0-3.9 1.4-3.9 4v2.2H7.7v3h2.6V21z"/></svg>',
    whatsapp: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a9 9 0 0 0-7.7 13.6L3 21l4.5-1.2A9 9 0 1 0 12 3zm0 16.4a7.4 7.4 0 0 1-3.8-1l-.3-.2-2.7.7.7-2.6-.2-.3A7.4 7.4 0 1 1 12 19.4zm4-5.5c-.2-.1-1.3-.7-1.5-.7s-.4-.1-.5.1l-.7.9c-.1.2-.3.2-.5.1a6 6 0 0 1-3-2.6c-.2-.4.2-.4.6-1.2.1-.1 0-.3 0-.4l-.7-1.6c-.2-.4-.4-.4-.5-.4h-.4a.8.8 0 0 0-.6.3 2.5 2.5 0 0 0-.8 1.9 4.4 4.4 0 0 0 .9 2.3 10 10 0 0 0 3.9 3.4c1.4.6 2 .7 2.7.6.4-.1 1.3-.5 1.5-1.1s.2-1 .1-1.1z"/></svg>',
    x: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M17.8 3h3l-6.6 7.6L22 21h-6.1l-4.8-6.3L5.6 21h-3l7-8.1L2 3h6.2l4.4 5.8zm-1 16.2h1.7L7.3 4.7H5.5z"/></svg>',
    website: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm6.9 9h-3a15 15 0 0 0-1.3-5.4A8 8 0 0 1 18.9 11zM12 4.1c.8 1.1 1.8 3.4 2 6.9h-4c.2-3.5 1.2-5.8 2-6.9zM9.4 5.6A15 15 0 0 0 8.1 11h-3a8 8 0 0 1 4.3-5.4zM5.1 13h3a15 15 0 0 0 1.3 5.4A8 8 0 0 1 5.1 13zm6.9 6.9c-.8-1.1-1.8-3.4-2-6.9h4c-.2 3.5-1.2 5.8-2 6.9zm2.6-1.5a15 15 0 0 0 1.3-5.4h3a8 8 0 0 1-4.3 5.4z"/></svg>'
  };
  var NET_LABEL = { instagram: "Instagram", youtube: "YouTube", facebook: "Facebook", whatsapp: "WhatsApp", x: "X", website: "Website" };

  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  function track(id, url) {
    try {
      var counts = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}") || {};
      counts[id] = (counts[id] || 0) + 1;
      localStorage.setItem(STORAGE_KEY, JSON.stringify(counts));
    } catch (e) { /* private mode */ }
    try {
      var detail = { id: id, url: url, ts: Date.now(), path: location.pathname, creator: slug };
      window.dispatchEvent(new CustomEvent("bizgarh:link-click", { detail: detail }));
      if (window.BizgarhAnalytics && typeof window.BizgarhAnalytics.track === "function") window.BizgarhAnalytics.track("link_click", detail);
    } catch (e) { /* optional */ }
  }

  /* Rehan's page still works if the API is down. */
  var FALLBACK = {
    ok: true,
    slug: "rehan-khan",
    name: "Rehan Khan",
    tagline: "Stock market instructor. Forex and Indian markets, taught as a process, not tips.",
    photo: "/img/instructors/rehan-khan.jpg?v=desk230",
    stats: { years: "8+", learners: "", languages: ["English", "Hindi"] },
    links: {
      telegram: "https://t.me/tradinghouseTH",
      instagram: "https://www.instagram.com/fxtrading.house",
      youtube: "https://www.youtube.com/@trading.house.official",
      facebook: "https://www.facebook.com/fxtrading.house.official"
    },
    courses: [{
      id: "slingshot",
      title: "Slingshot: The 5-Minute Trading Edge",
      price: 449,
      old: 999,
      lessons: 6,
      hours: "5.0",
      banner: "/mobile/assets/courses/slingshot-banner.jpg",
      url: "/course?id=slingshot"
    }]
  };

  /* desk301: Bizgarh's /links page still works if the API is down. */
  var BRAND_FALLBACK = {
    ok: true,
    brand: true,
    slug: "bizgarh",
    name: "Bizgarh",
    tagline: "Creator-driven learning for Indian traders. Process, risk and journals, not tips.",
    photo: "/img/bizgarh-mark-centered.svg?v=desk303", // desk303: logo disc exactly centred
    stats: {},
    links: {
      telegram: "https://t.me/bizgarh",
      instagram: "https://www.instagram.com/bizgarh",
      youtube: "https://www.youtube.com/@bizgarh",
      facebook: "https://www.facebook.com/profile.php?id=61596658659941"
    },
    courses: [] // desk302: owner 8 Dec 2026, Bizgarh ke link-in-bio me koi course nahi
  };
  function fallback() { return BRAND ? BRAND_FALLBACK : slug === "rehan-khan" ? FALLBACK : null; }

  function renderFacts(p) {
    var s = p.stats || {};
    var facts = [];
    if (s.years) facts.push([s.years, "years in markets"]);
    if (s.learners) facts.push([s.learners, "learners"]);
    if (s.languages && s.languages.length) facts.push([s.languages.join(", "), ""]);
    var box = $("clFacts");
    if (!box) return;
    var html = facts.map(function (f, i) {
      return '<span class="cl-chip c' + (i + 1) + '"><em>' + esc(f[0]) + "</em>" + (f[1] ? esc(f[1]) : "") + "</span>";
    }).join("");
    // Don't replay the entrance animation when the API returns the same facts.
    if (box.getAttribute("data-html") !== html) {
      box.innerHTML = html;
      box.setAttribute("data-html", html);
    }
    box.hidden = !facts.length;
  }

  function metaLine(c) {
    var bits = [];
    if (c.lessons) bits.push(c.lessons + " lesson" + (c.lessons === 1 ? "" : "s"));
    var h = parseFloat(c.hours);
    if (h > 0) bits.push((h % 1 ? h : Math.round(h)) + " hour" + (h === 1 ? "" : "s") + " of video");
    return bits.join(", ");
  }

  function renderCourses(p) {
    var box = $("clCourses");
    if (!box || BRAND) return; // desk302: /links never shows courses
    var list = Array.isArray(p.courses) ? p.courses : [];
    if (!list.length) {
      box.innerHTML = '<p class="cl-empty">New courses from ' + esc(p.name || "this creator") + " will show up here. Join the community below to hear first.</p>";
      return;
    }
    box.innerHTML = list.map(function (c, i) {
      // desk297: the creator page only invites people in; price and checkout live on the course page.
      var media = c.banner
        ? '<div class="cl-course-media"><img src="' + esc(c.banner) + '" alt="" width="480" height="270" ' + (i ? 'loading="lazy" ' : "") + 'decoding="async"></div>'
        : '<div class="cl-course-media"></div>';
      var meta = metaLine(c);
      if (i === 0) {
        return '<article class="cl-course" id="clFeatured">' + media +
          '<div class="cl-course-body"><h3 class="cl-course-title">' + esc(c.title) + "</h3>" +
          (meta ? '<p class="cl-course-meta">' + esc(meta) + "</p>" : "") +
          '<a class="cl-buy" href="' + esc(c.url) + '" data-link-id="explore-' + esc(c.id) + '">Explore</a>' +
          '<a class="cl-details" href="' + esc(c.url) + '" data-link-id="details-' + esc(c.id) + '">See what you will learn</a>' +
          "</div></article>";
      }
      return '<a class="cl-course is-compact" href="' + esc(c.url) + '" data-link-id="course-' + esc(c.id) + '">' + media +
        '<div class="cl-course-body"><h3 class="cl-course-title">' + esc(c.title) + "</h3>" +
        '<span class="cl-explore">Explore</span></div></a>';
    }).join("");
  }

  function renderConnect(p) {
    var links = p.links || {};
    var com = $("clCommunity");
    if (com) {
      com.innerHTML = links.telegram
        ? '<a class="cl-community" href="' + esc(links.telegram) + '" target="_blank" rel="noopener noreferrer" data-link-id="social-telegram">' +
          '<span class="cl-community-ico">' + ICONS.telegram + "</span>" +
          '<span class="cl-community-copy">Join the free Telegram group<small>Opens in the Telegram app</small></span>' +
          '<span class="cl-community-go">Join</span></a>'
        : "";
    }
    var nets = ["instagram", "youtube", "facebook", "whatsapp", "x", "website"].filter(function (k) { return links[k]; });
    var soc = $("clSocials");
    if (soc) {
      soc.innerHTML = nets.map(function (k) {
        return '<a class="cl-social" data-net="' + k + '" href="' + esc(links[k]) + '" target="_blank" rel="noopener noreferrer" data-link-id="social-' + k + '">' +
          ICONS[k] + "<span>" + NET_LABEL[k] + "</span></a>";
      }).join("");
    }
    var section = $("clConnect");
    if (section) section.hidden = !links.telegram && !nets.length;

    // desk299: the collab mail subject names this page's creator.
    var collab = document.querySelector(".cl-collab");
    if (collab) {
      var who = String(p.name || "").trim();
      var subject = who && !BRAND ? "Collab with " + who + " at Bizgarh" : "Collab with Bizgarh";
      collab.setAttribute("href", "mailto:desk@bizgarh.com?subject=" + encodeURIComponent(subject));
    }
  }

  var stickyObserver = null;
  function setupSticky(p) {
    if (stickyObserver) { stickyObserver.disconnect(); stickyObserver = null; }
    var bar = $("clSticky");
    if (BRAND) return; // desk302: no course bar on /links
    var first = (p.courses || [])[0];
    var featured = $("clFeatured");
    if (!bar || !first || !featured || !("IntersectionObserver" in window)) return;
    $("clStickyTitle").textContent = first.title;
    var buy = $("clStickyBuy");
    buy.href = first.url;
    buy.textContent = "Explore";
    buy.setAttribute("data-link-id", "sticky-explore-" + first.id);
    var io = stickyObserver = new IntersectionObserver(function (entries) {
      var e = entries[0];
      var past = !e.isIntersecting && e.boundingClientRect.top < 0;
      bar.classList.toggle("is-on", past);
      bar.setAttribute("aria-hidden", past ? "false" : "true");
      buy.tabIndex = past ? 0 : -1;
    });
    io.observe(featured);
  }

  function toast(msg) {
    var t = document.createElement("div");
    t.className = "cl-toast";
    t.setAttribute("role", "status");
    t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(function () { t.remove(); }, 2200);
  }

  function setupShare(p) {
    var btn = $("clShare");
    if (!btn) return;
    btn.onclick = function () {
      var url = location.origin + location.pathname;
      var data = { title: BRAND ? "Bizgarh links" : (p.name || "Bizgarh") + " on Bizgarh", url: url };
      track("share", url);
      if (navigator.share) {
        navigator.share(data).catch(function () { /* cancelled */ });
        return;
      }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(url).then(function () { toast("Link copied"); }, function () { toast(url); });
      } else {
        toast(url);
      }
    };
  }

  function render(p) {
    if (!BRAND) document.title = (p.name || "Creator") + " | Courses | Bizgarh"; // /links keeps its own title
    var name = $("clName");
    if (name) name.textContent = p.name || "";
    var tag = $("clTagline");
    if (tag) { tag.textContent = p.tagline || p.title || ""; tag.hidden = !tag.textContent; }
    var img = $("clPhoto");
    if (img && p.photo && img.getAttribute("src") !== p.photo) {
      // Swap only once the new photo has loaded, so the hero never flashes empty.
      var next = new Image();
      next.onload = function () { img.src = p.photo; };
      next.src = p.photo;
    }
    if (img) img.alt = p.name || "";
    renderFacts(p);
    renderCourses(p);
    renderConnect(p);
    setupSticky(p);
    setupShare(p);
    document.documentElement.classList.remove("cl-pending");
  }

  function renderMissing() {
    var page = $("clPage");
    if (page) {
      page.innerHTML = '<div class="cl-missing"><h1>Page not found</h1><p>This creator link is not active. Browse every course on Bizgarh instead.</p><a href="/courses">Browse courses</a></div>';
    }
    document.documentElement.classList.remove("cl-pending");
  }

  function bindClicks() {
    document.addEventListener("click", function (ev) {
      var a = ev.target && ev.target.closest ? ev.target.closest("[data-link-id]") : null;
      if (a) track(a.getAttribute("data-link-id"), a.getAttribute("href") || "");
    }, true);
  }

  function load() {
    var done = false;
    var timer = setTimeout(function () {
      if (done) return;
      done = true;
      if (fallback()) render(fallback()); else renderMissing();
    }, 6000);
    fetch("/api/creator-page?slug=" + encodeURIComponent(slug), { headers: { Accept: "application/json" } })
      .then(function (r) { return r.json().then(function (j) { return { status: r.status, body: j }; }); })
      .then(function (res) {
        if (done) { if (res.body && res.body.ok) render(res.body); return; }
        done = true;
        clearTimeout(timer);
        if (res.body && res.body.ok) render(res.body);
        else if (fallback()) render(fallback());
        else renderMissing();
      })
      .catch(function () {
        if (done) return;
        done = true;
        clearTimeout(timer);
        if (fallback()) render(fallback()); else renderMissing();
      });
  }

  function init() {
    bindClicks();
    if (fallback()) render(fallback()); // instant first paint, refreshed by the API
    load();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
