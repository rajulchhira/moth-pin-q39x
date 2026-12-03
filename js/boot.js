(function () {
  try {
    localStorage.removeItem("bizgarhTheme");
  } catch (e) { /* ignore */ }
  try {
    document.documentElement.removeAttribute("data-theme");
    document.documentElement.style.colorScheme = "light";
  } catch (e) { /* keep default light */ }

  try {
    if (location.hostname === "bizgarh.com") {
      location.replace("https://www.bizgarh.com" + location.pathname + location.search + location.hash);
      return;
    }
  } catch (e) { /* stay on public home */ }

  var WAIT = "bgWait";
  document.documentElement.classList.remove("bg-booting");
  // JS is running: pages swap their SEO fallback text for the brand loader until app.js renders.
  document.documentElement.classList.add("bg-js");

  function svg() {
    var n = "bl" + Math.random().toString(36).slice(2, 8);
    var g = n + "g";
    var glass = n + "s";
    var clip = n + "c";
    return (
      '<svg viewBox="0 0 48 48" fill="none" aria-hidden="true">' +
      "<defs>" +
      '<linearGradient id="' + g + '" x1="8" y1="40" x2="38" y2="8" gradientUnits="userSpaceOnUse">' +
      '<stop offset="0" stop-color="#4F46E5"/>' +
      '<stop offset=".46" stop-color="#7C3AED"/>' +
      '<stop offset="1" stop-color="#E11D74"/>' +
      "</linearGradient>" +
      '<linearGradient id="' + glass + '" x1="14" y1="12" x2="30" y2="36">' +
      '<stop offset="0" stop-color="#fff" stop-opacity=".24"/>' +
      '<stop offset="1" stop-color="#fff" stop-opacity="0"/>' +
      "</linearGradient>" +
      '<clipPath id="' + clip + '"><circle cx="23" cy="25.4" r="16.35"/></clipPath>' +
      "</defs>" +
      '<g class="bg-loader-ring">' +
      '<circle cx="23" cy="25.4" r="20.35" fill="none" stroke="url(#' + g + ')" stroke-width="2"/>' +
      '<circle cx="36.35" cy="9.85" r="3.55" fill="#fff"/>' +
      '<circle cx="36.35" cy="9.85" r="2.55" fill="#E11D74"/>' +
      '<circle cx="36.35" cy="9.85" r="1.05" fill="#fff"/>' +
      "</g>" +
      '<circle cx="23" cy="25.4" r="16.55" fill="url(#' + g + ')"/>' +
      '<ellipse cx="18.4" cy="20" rx="8.4" ry="5.8" fill="url(#' + glass + ')"/>' +
      '<circle cx="23" cy="25.4" r="15.45" stroke="#fff" stroke-width="1" opacity=".32"/>' +
      '<path fill="#fff" d="M14.35 35.05V21.15C14.35 15.2 18.15 11.85 23 11.85S31.65 15.2 31.65 21.15v13.9h-4.05V22.85c0-2.85-2-4.95-4.6-4.95s-4.6 2.1-4.6 4.95v12.2h-4.05Z"/>' +
      '<g clip-path="url(#' + clip + ')">' +
      '<path d="M18.9 30.35 21.95 25.15 24.85 27.2 28.85 19.55" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>' +
      '<path fill="#fff" d="M27.55 18.05 31.35 17.35 29.55 21.45Z"/>' +
      "</g>" +
      "</svg>"
    );
  }

  function html(mod) {
    return '<span class="bg-loader ' + (mod || "") + '" aria-hidden="true">' + svg() + "</span>";
  }

  function stripBoot() {
    var el = document.getElementById("bgBoot");
    if (el) el.remove();
    document.documentElement.classList.remove("bg-booting");
  }

  if (document.body) stripBoot();
  else document.addEventListener("DOMContentLoaded", stripBoot);

  function mountWait() {
    var el = document.getElementById(WAIT);
    if (el) {
      el.classList.remove("is-out");
      document.documentElement.classList.add("bg-waiting");
      return;
    }
    if (!document.body) return;
    document.documentElement.classList.add("bg-waiting");
    el = document.createElement("div");
    el.id = WAIT;
    el.setAttribute("aria-busy", "true");
    el.setAttribute("aria-label", "Loading");
    el.innerHTML = html("bg-loader--lg");
    document.body.appendChild(el);
  }

  function hideWait() {
    // While the page is still booting only reveal() may take the loader down.
    if (document.documentElement.classList.contains("bg-loading")) return;
    document.documentElement.classList.remove("bg-waiting");
    var el = document.getElementById(WAIT);
    if (!el) return;
    el.classList.add("is-out");
    setTimeout(function () {
      el.remove();
    }, 420);
  }

  /* desk281: one loader until the whole page is ready, then everything appears together.
     Waits for app.js to finish rendering (catalog, header, footer, page body), the web fonts
     and the images in the first screen. Never longer than MAX_WAIT. */
  var MAX_WAIT = 10000;
  var MEDIA_WAIT = 4000;
  var revealed = false;
  var appReady = false;
  var curtain = !/^\/live-room/.test(location.pathname);

  function mountCurtain() {
    if (revealed) return;
    mountWait();
    var el = document.getElementById(WAIT);
    if (el) el.classList.add("is-boot");
  }

  function reveal() {
    if (revealed) return;
    revealed = true;
    document.documentElement.classList.remove("bg-loading");
    var el = document.getElementById(WAIT);
    if (el) el.classList.remove("is-boot");
    hideWait();
    try { window.dispatchEvent(new Event("bizgarh:revealed")); } catch (e) { /* old browsers */ }
  }

  function firstScreenImages() {
    var vh = window.innerHeight || 800;
    var vw = window.innerWidth || 400;
    return [].slice.call(document.images).filter(function (img) {
      if (img.complete) return false;
      var r = img.getBoundingClientRect();
      if (!r.width && !r.height) return false;
      return r.top < vh * 1.2 && r.bottom > -40 && r.left < vw * 1.05 && r.right > -10;
    });
  }

  function whenMediaReady(cb) {
    var finished = false;
    function finish() { if (!finished) { finished = true; cb(); } }
    var imgs = firstScreenImages();
    var left = imgs.length + 1;
    function one() { left -= 1; if (left <= 0) finish(); }
    imgs.forEach(function (img) {
      img.addEventListener("load", one, { once: true });
      img.addEventListener("error", one, { once: true });
    });
    var fonts = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
    fonts.then(one, one);
    setTimeout(finish, MEDIA_WAIT);
  }

  function ready() {
    if (appReady || revealed) return;
    appReady = true;
    // Let the last render lay out before measuring which images are on the first screen.
    setTimeout(function () { whenMediaReady(reveal); }, 30);
  }

  if (curtain) {
    document.documentElement.classList.add("bg-loading");
    if (document.body) mountCurtain();
    else {
      try {
        var mo = new MutationObserver(function () {
          if (document.body) { mo.disconnect(); mountCurtain(); }
        });
        mo.observe(document.documentElement, { childList: true });
      } catch (e) { document.addEventListener("DOMContentLoaded", mountCurtain); }
    }
    setTimeout(reveal, MAX_WAIT);
  }

  window.addEventListener("pageshow", function (e) {
    if (e && e.persisted) reveal();
    hideWait();
    stripBoot();
  });

  window.BizgarhLoader = {
    html: html,
    svg: svg,
    done: stripBoot,
    show: mountWait,
    hide: hideWait,
    ready: curtain ? ready : function () {},
    revealed: function () { return revealed || !curtain; }
  };
})();
