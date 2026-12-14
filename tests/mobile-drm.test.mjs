import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..");

const UAS = {
  iosSafari:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_3 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.3 Mobile/15E148 Safari/604.1",
  iosChrome:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_3 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1",
  iosFirefox:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_3 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) FxiOS/132.0 Mobile/15E148 Safari/605.1.15",
  ipadDesktop:
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.3 Safari/605.1.15",
  macosSafari:
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.3 Safari/605.1.15",
  iosInstagram:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_3 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/22D63 Instagram 358.0.0.41.90 (iPhone16,2; iOS 18_3; en_IN; en; scale=3.00; 1290x2796; 665902134)",
  iosFacebook:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_3 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/22D63 [FBAN/FBIOS;FBAV/491.0.0.48.107;FBBV/665490123;FBDV/iPhone16,2;FBMD/iPhone;FBSN/iOS;FBSV/18.3;FBSS/3;FBID/phone;FBLC/en_US;FBOP/5]",
  androidChrome:
    "Mozilla/5.0 (Linux; Android 14; SM-S928B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.6778.81 Mobile Safari/537.36",
  samsungInternet:
    "Mozilla/5.0 (Linux; Android 14; SAMSUNG SM-S928B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/26.0 Chrome/122.0.0.0 Mobile Safari/537.36",
  androidFirefox:
    "Mozilla/5.0 (Android 14; Mobile; rv:132.0) Gecko/132.0 Firefox/132.0",
  androidEdge:
    "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36 EdgA/131.0.2903.50",
  androidInstagram:
    "Mozilla/5.0 (Linux; Android 14; SM-S928B Build/UP1A.231005.007; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.6778.81 Mobile Safari/537.36 Instagram 358.0.0.41.90 Android",
  androidFacebook:
    "Mozilla/5.0 (Linux; Android 14; SM-S928B Build/UP1A.231005.007; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.6778.81 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/491.0.0.48.107;]",
  androidGenericWebView:
    "Mozilla/5.0 (Linux; Android 14; Pixel 8 Build/AP2A.240905.003; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.6778.81 Mobile Safari/537.36",
  desktopChrome:
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  desktopHeadless:
    "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/131.0.0.0 Safari/537.36"
};

function loadDrmModule() {
  const sandbox = {
    console,
    Date,
    Math,
    JSON,
    Array,
    Set,
    Map,
    Object,
    String,
    Number,
    Boolean,
    RegExp,
    Error,
    Promise,
    URLSearchParams,
    encodeURIComponent,
    decodeURIComponent,
    setTimeout,
    clearTimeout,
    window: {}
  };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  const src = fs.readFileSync(path.join(REPO_ROOT, "js/drm.js"), "utf8");
  vm.runInContext(src, sandbox, { filename: "js/drm.js" });
  return sandbox.BizgarhDrm;
}

function makeWidevineNavigator(ua, matcher, maxTouchPoints = 0) {
  let calls = 0;
  return {
    get calls() {
      return calls;
    },
    userAgent: ua,
    maxTouchPoints,
    async requestMediaKeySystemAccess(keySystem, configs) {
      calls += 1;
      if (keySystem !== "com.widevine.alpha") {
        throw new Error("NotSupportedError");
      }
      for (const cfg of configs) {
        if (matcher(cfg)) {
          return {
            keySystem,
            getConfiguration: () => cfg
          };
        }
      }
      throw new Error("NotSupportedError");
    }
  };
}

const Drm = loadDrmModule();

test("iOS Safari plays via Apple FairPlay (EME, legacy WebKitMediaKeys, or iOS WebKit fallback) without Widevine", async () => {
  // 1) Modern iOS Safari exposing com.apple.fps EME (rejecting Widevine)
  const navEme = {
    userAgent: UAS.iosSafari,
    maxTouchPoints: 5,
    async requestMediaKeySystemAccess(keySystem) {
      if (keySystem === "com.apple.fps") return { keySystem, getConfiguration: () => ({}) };
      throw new Error("NotSupportedError: Widevine unsupported on iOS");
    }
  };
  const r1 = await Drm.probeDrmSupport({ navigator: navEme, window: {} });
  assert.equal(r1.ok, true);
  assert.equal(r1.system, "fairplay");
  assert.equal(r1.inApp, false);
  assert.equal(Drm.hasDrmSupport(r1), true);
  assert.equal(Drm.drmBadgeLabel(r1), "FairPlay");

  // 2) Older iOS Safari exposing only prefixed window.WebKitMediaKeys
  const navLegacy = { userAgent: UAS.iosSafari, maxTouchPoints: 5 };
  const winLegacy = {
    WebKitMediaKeys: Object.assign(function WebKitMediaKeys() {}, {
      isTypeSupported: (ks) => ks === "com.apple.fps.2_0"
    })
  };
  const r2 = await Drm.probeDrmSupport({ navigator: navLegacy, window: winLegacy });
  assert.equal(r2.ok, true);
  assert.equal(r2.system, "fairplay");
  assert.equal(r2.level, "FairPlay (WebKitMediaKeys)");

  // 3) iOS Safari Private Mode where top-level EME & WebKitMediaKeys are hidden
  const navPrivate = { userAgent: UAS.iosSafari, maxTouchPoints: 5 };
  const r3 = await Drm.probeDrmSupport({ navigator: navPrivate, window: {} });
  assert.equal(r3.ok, true);
  assert.equal(r3.system, "fairplay");
  assert.equal(r3.inApp, false);

  // 4) iPadOS 13+ desktop UA (Macintosh + maxTouchPoints: 5)
  assert.equal(Drm.isIOSDevice(UAS.ipadDesktop, 5), true);
  assert.equal(Drm.isIOSDevice(UAS.macosSafari, 0), false);
  const r4 = await Drm.probeDrmSupport({
    navigator: { userAgent: UAS.ipadDesktop, maxTouchPoints: 5 },
    window: {}
  });
  assert.equal(r4.ok, true);
  assert.equal(r4.system, "fairplay");
});

test("iOS Chrome (CriOS) and iOS Firefox (FxiOS) are allowed to play via FairPlay WebKit instead of Widevine-blocking", async () => {
  for (const ua of [UAS.iosChrome, UAS.iosFirefox]) {
    const nav = {
      userAgent: ua,
      maxTouchPoints: 5,
      async requestMediaKeySystemAccess() {
        throw new Error("NotSupportedError");
      }
    };
    const res = await Drm.probeDrmSupport({ navigator: nav, window: {} });
    assert.equal(res.ok, true, `expected ${ua} to be allowed`);
    assert.equal(res.system, "fairplay");
    assert.equal(res.inApp, false);
    assert.equal(Drm.isRestrictedInAppBrowser(ua), false);
  }
});

test("macOS Safari plays via FairPlay when WebKitMediaKeys or com.apple.fps is supported", async () => {
  const nav = { userAgent: UAS.macosSafari, maxTouchPoints: 0 };
  const win = {
    WebKitMediaKeys: Object.assign(function WebKitMediaKeys() {}, {
      isTypeSupported: (ks) => ks === "com.apple.fps.3_0"
    })
  };
  const res = await Drm.probeDrmSupport({ navigator: nav, window: win });
  assert.equal(res.ok, true);
  assert.equal(res.system, "fairplay");
  assert.equal(Drm.drmBadgeLabel(res), "FairPlay");
});

test("Android Chrome plays with L1 hardware, L3 software, empty robustness, or audio+video in a single EME probe", async () => {
  // L1 hardware device — detected first in 1 call (not misreported as L3)
  const navL1 = makeWidevineNavigator(
    UAS.androidChrome,
    (cfg) => cfg.videoCapabilities?.some((v) => v.robustness === "HW_SECURE_ALL")
  );
  const rL1 = await Drm.probeDrmSupport({ navigator: navL1, window: {} });
  assert.equal(rL1.ok, true);
  assert.equal(rL1.system, "widevine");
  assert.equal(rL1.level, "HW_SECURE_ALL");
  assert.equal(rL1.hardware, true);
  assert.equal(navL1.calls, 1, "should not fire repeated EME prompts on Android");

  // L3 software-only device
  const navL3 = makeWidevineNavigator(
    UAS.androidChrome,
    (cfg) => cfg.videoCapabilities?.some((v) => v.robustness === "SW_SECURE_CRYPTO")
  );
  const rL3 = await Drm.probeDrmSupport({ navigator: navL3, window: {} });
  assert.equal(rL3.ok, true);
  assert.equal(rL3.level, "SW_SECURE_CRYPTO");
  assert.equal(rL3.hardware, false);
  assert.equal(navL3.calls, 1);

  // Device that only accepts empty robustness + audioCapabilities
  const navAv = makeWidevineNavigator(
    UAS.androidChrome,
    (cfg) => Boolean(cfg.audioCapabilities?.length) && cfg.videoCapabilities?.every((v) => !v.robustness)
  );
  const rAv = await Drm.probeDrmSupport({ navigator: navAv, window: {} });
  assert.equal(rAv.ok, true);
  assert.equal(rAv.system, "widevine");
  assert.equal(navAv.calls, 1);
  assert.equal(Drm.drmBadgeLabel(rAv), "Widevine");
});

test("Samsung Internet, Android Firefox, and Android Edge play with Widevine and are not flagged as in-app WebViews", async () => {
  for (const ua of [UAS.samsungInternet, UAS.androidFirefox, UAS.androidEdge]) {
    assert.equal(Drm.isRestrictedInAppBrowser(ua), false, `real browser must not be flagged in-app: ${ua}`);
    const nav = makeWidevineNavigator(
      ua,
      (cfg) => cfg.videoCapabilities?.some((v) => !v.robustness || v.robustness === "SW_SECURE_CRYPTO")
    );
    const res = await Drm.probeDrmSupport({ navigator: nav, window: {} });
    assert.equal(res.ok, true);
    assert.equal(res.system, "widevine");
    assert.equal(res.inApp, false);
  }
});

test("iOS Instagram and Facebook in-app WebViews try to play (desk370) and keep Safari-only fallback copy (never Chrome)", async () => {
  const loc = {
    protocol: "https:",
    host: "www.bizgarh.com",
    pathname: "/course",
    search: "?id=slingshot&learn=1",
    hash: "",
    href: "https://www.bizgarh.com/course?id=slingshot&learn=1"
  };

  for (const ua of [UAS.iosInstagram, UAS.iosFacebook]) {
    assert.equal(Drm.isRestrictedInAppBrowser(ua), true);
    const res = await Drm.probeDrmSupport({ navigator: { userAgent: ua, maxTouchPoints: 5 }, window: {} });
    assert.equal(res.ok, true); // desk370: try to play; a non-blocking Safari tip is shown
    assert.equal(res.inApp, true);
    assert.equal(res.system, "fairplay");
    assert.equal(res.unverified, true);

    const copy = Drm.drmFallbackCopy({ ua, maxTouchPoints: 5, inApp: res.inApp });
    assert.equal(copy.platform, "ios");
    assert.equal(copy.targetBrowser, "Safari");
    assert.equal(copy.title, "Open in Safari to watch");
    assert.equal(copy.buttonLabel, "Open in Safari");
    assert.equal(copy.toastText, "Open in Safari to play this lesson");
    assert.match(copy.hint, /Safari/);
    for (const field of [copy.title, copy.message, copy.buttonLabel, copy.hint, copy.toastText]) {
      assert.doesNotMatch(field, /Chrome/i, `iOS copy must never mention Chrome: "${field}"`);
    }

    const target = Drm.systemBrowserUrl(loc, ua, 5);
    assert.equal(target.kind, "navigate");
    assert.equal(target.url, "x-safari-https://www.bizgarh.com/course?id=slingshot&learn=1");
  }
});

test("Android Instagram, Facebook, and non-Widevine WebViews are blocked with consistent Chrome-only copy (never Safari)", async () => {
  const loc = {
    protocol: "https:",
    host: "www.bizgarh.com",
    pathname: "/course",
    search: "?id=slingshot&learn=1",
    hash: "",
    href: "https://www.bizgarh.com/course?id=slingshot&learn=1"
  };

  for (const ua of [UAS.androidInstagram, UAS.androidFacebook, UAS.androidGenericWebView]) {
    assert.equal(Drm.isRestrictedInAppBrowser(ua), true);
    const res = await Drm.probeDrmSupport({
      navigator: {
        userAgent: ua,
        maxTouchPoints: 5,
        async requestMediaKeySystemAccess() {
          throw new Error("NotSupportedError");
        }
      },
      window: {}
    });
    assert.equal(res.ok, false);
    assert.equal(res.inApp, true);
    assert.equal(res.reason, "IN_APP_WEBVIEW");

    const copy = Drm.drmFallbackCopy({ ua, maxTouchPoints: 5, inApp: res.inApp });
    assert.equal(copy.platform, "android");
    assert.equal(copy.targetBrowser, "Chrome");
    assert.equal(copy.title, "Open in Chrome to watch");
    assert.equal(copy.buttonLabel, "Open in Chrome");
    assert.equal(copy.toastText, "Open in Chrome to play this lesson");
    assert.match(copy.hint, /Chrome/);
    for (const field of [copy.title, copy.message, copy.buttonLabel, copy.hint, copy.toastText]) {
      assert.doesNotMatch(field, /Safari/i, `Android copy must never mention Safari: "${field}"`);
    }

    const target = Drm.systemBrowserUrl(loc, ua, 5);
    assert.equal(target.kind, "navigate");
    assert.match(target.url, /^intent:\/\/www\.bizgarh\.com\/course\?id=slingshot&learn=1#Intent;scheme=https;package=com\.android\.chrome;/);
  }
});

test("Desktop Chrome with Widevine plays while desktop browser without CDM stays DRM-locked", async () => {
  const navOk = makeWidevineNavigator(
    UAS.desktopChrome,
    (cfg) => cfg.videoCapabilities?.some((v) => v.robustness === "SW_SECURE_CRYPTO")
  );
  const okRes = await Drm.probeDrmSupport({ navigator: navOk, window: {} });
  assert.equal(okRes.ok, true);
  assert.equal(okRes.system, "widevine");

  // macOS Chrome even with touch emulation (maxTouchPoints > 1) must still be treated as desktop Widevine, not iPad
  const navMacTouch = makeWidevineNavigator(
    UAS.desktopChrome,
    (cfg) => cfg.videoCapabilities?.some((v) => v.robustness === "SW_SECURE_CRYPTO"),
    5
  );
  assert.equal(Drm.isIOSDevice(UAS.desktopChrome, 5), false);
  const macTouchRes = await Drm.probeDrmSupport({ navigator: navMacTouch, window: {} });
  assert.equal(macTouchRes.ok, true);
  assert.equal(macTouchRes.system, "widevine");

  const navNone = {
    userAgent: UAS.desktopHeadless,
    maxTouchPoints: 0,
    async requestMediaKeySystemAccess() {
      throw new Error("NotSupportedError");
    }
  };
  const blockedRes = await Drm.probeDrmSupport({ navigator: navNone, window: {} });
  assert.equal(blockedRes.ok, false);
  assert.equal(blockedRes.inApp, false);
  assert.equal(blockedRes.reason, "DRM_UNAVAILABLE");

  const copy = Drm.drmFallbackCopy({ ua: UAS.desktopHeadless, maxTouchPoints: 0, inApp: false });
  assert.equal(copy.platform, "desktop");
  assert.equal(copy.buttonLabel, "");
  assert.match(copy.toastText, /Chrome, Safari, Edge, or Firefox/);
});

test("course.html cache-busts drm.js and app.js to desk265 and drm.js has no contradictory hardcoded toast", () => {
  const courseHtml = fs.readFileSync(path.join(REPO_ROOT, "course.html"), "utf8");
  assert.match(courseHtml, /\/js\/drm\.js\?v=desk267/);
  assert.match(courseHtml, /\/js\/app\.js\?v=desk319/);
  assert.match(courseHtml, /\/css\/style\.css\?v=desk291/);

  const drmSrc = fs.readFileSync(path.join(REPO_ROOT, "js/drm.js"), "utf8");
  assert.doesNotMatch(drmSrc, /Open in browser \/ Open in Chrome/);
  assert.match(drmSrc, /toast\(copy\.toastText\)/);
});

test("unified YouTube-style in-video overlay renders exact 5-button sequence + seek bar + fullscreen, with zero below-video bar", () => {
  const Drm = loadDrmModule();
  assert.deepEqual(
    Array.from(Drm.PLAYER_CONTROL_SEQUENCE),
    ["prev-lesson", "back-10", "play-pause", "fwd-10", "next-lesson"]
  );
  assert.equal(Drm.OVERLAY_HIDE_DELAY_MS, 3000);

  const html = Drm.buildVideoOverlayHTML();
  const centerOrder = [...html.matchAll(/data-ctrl="(prev-lesson|back-10|play-pause|fwd-10|next-lesson)"/g)].map((m) => m[1]);
  assert.deepEqual(centerOrder, ["prev-lesson", "back-10", "play-pause", "fwd-10", "next-lesson"]);

  const ids = [...html.matchAll(/id="(ctrl(?:PrevLesson|Back10|PlayPause|Fwd10|NextLesson))"/g)].map((m) => m[1]);
  assert.deepEqual(ids, ["ctrlPrevLesson", "ctrlBack10", "ctrlPlayPause", "ctrlFwd10", "ctrlNextLesson"]);

  // Seek bar, live time readout, and fullscreen toggle live inside the same unified overlay
  assert.match(html, /id="vdoOverlay"/);
  assert.match(html, /id="vdoSeekTrack"/);
  assert.match(html, /id="vdoSeekFill"/);
  assert.match(html, /id="vdoSeekThumb"/);
  assert.match(html, /id="ctrlTime"/);
  assert.match(html, /id="ctrlFullscreen"[^>]*data-ctrl="fullscreen"/);

  // VdoCipher embed URL disables native controls so there are never duplicate controls
  const embedUrl = Drm.buildVdoEmbedUrl("otp123", "pb456");
  assert.match(embedUrl, /^https:\/\/player\.vdocipher\.com\/v2\/\?otp=otp123&playbackInfo=pb456/);
  assert.match(embedUrl, /[?&]controls=off(?:&|$)/);

  // Legacy below-video control bar must be completely removed
  const drmSrc = fs.readFileSync(path.join(REPO_ROOT, "js/drm.js"), "utf8");
  const cssSrc = fs.readFileSync(path.join(REPO_ROOT, "css/style.css"), "utf8");
  assert.doesNotMatch(drmSrc, /id="playerCtrlBar"/);
  assert.doesNotMatch(cssSrc, /\.cr-ctrl-bar\b/);
});

test("overlay visibility controller auto-hides after 3s while playing, toggles on tap, and stays visible while paused or scrubbing", () => {
  const Drm = loadDrmModule();
  let playing = false;
  let scrubbing = false;
  let nextId = 1;
  const scheduled = new Map();
  const visLog = [];

  const ctl = Drm.createOverlayVisibilityController({
    delayMs: 3000,
    isPlaying: () => playing,
    isScrubbing: () => scrubbing,
    onVisibilityChange: (v) => visLog.push(v),
    schedule: (fn, ms) => {
      const id = nextId++;
      scheduled.set(id, { fn, ms });
      return id;
    },
    cancel: (id) => {
      scheduled.delete(id);
    }
  });

  // Starts visible when paused; tapping backdrop while paused keeps it visible
  assert.equal(ctl.isVisible(), true);
  assert.equal(ctl.toggleOnBackdropTap(), true);
  assert.equal(scheduled.size, 0);

  // Start playing -> arms single 3000ms auto-hide timer
  playing = true;
  ctl.onPlaybackChange(true);
  assert.equal(scheduled.size, 1);
  const firstTimerId = [...scheduled.keys()][0];
  assert.equal(scheduled.get(firstTimerId).ms, 3000);

  // Repeated timeupdate ticks (onPlaybackChange(true)) must NOT reset the pending 3s timer
  ctl.onPlaybackChange(true);
  ctl.onPlaybackChange(true);
  assert.equal(scheduled.size, 1);
  assert.equal([...scheduled.keys()][0], firstTimerId);

  // Timer fires -> fades out cleanly
  const firstEntry = scheduled.get(firstTimerId);
  scheduled.delete(firstTimerId);
  firstEntry.fn();
  assert.equal(ctl.isVisible(), false);
  assert.deepEqual(visLog, [false]);

  // Tap backdrop while hidden -> fades back in and arms 3s timer
  assert.equal(ctl.toggleOnBackdropTap(), true);
  assert.equal(ctl.isVisible(), true);
  assert.equal(scheduled.size, 1);
  const secondTimerId = [...scheduled.keys()][0];

  // Button interaction resets the 3s timer
  ctl.onControlInteract();
  assert.equal(scheduled.has(secondTimerId), false);
  assert.equal(scheduled.size, 1);

  // Scrubbing cancels hide timer and keeps controls visible until scrub finishes
  scrubbing = true;
  ctl.onScrubChange(true);
  assert.equal(scheduled.size, 0);
  assert.equal(ctl.isVisible(), true);

  scrubbing = false;
  ctl.onScrubChange(false);
  assert.equal(scheduled.size, 1);

  // Tap backdrop while visible & playing -> immediately hides
  assert.equal(ctl.toggleOnBackdropTap(), false);
  assert.equal(ctl.isVisible(), false);
  assert.equal(scheduled.size, 0);

  // Pausing brings controls back and cancels auto-hide
  playing = false;
  ctl.onPlaybackChange(false);
  assert.equal(ctl.isVisible(), true);
  assert.equal(scheduled.size, 0);

  ctl.destroy();
});

test("Previous/Next lesson navigation spans modules/sections in exact syllabus order and disables at boundaries", () => {
  const Drm = loadDrmModule();
  const lessons = [
    { t: "Intro Video", kind: "video", vdoId: "a".repeat(32) },
    { t: "Cheat Sheet PDF", kind: "pdf" },
    { t: "Module 1 Setup", kind: "video", vdoId: "b".repeat(32) },
    { t: "Module 2 Entries", kind: "video", vdoId: "c".repeat(32) },
    { t: "Module 2 Exits", kind: "video", vdoId: "d".repeat(32) }
  ];
  const sections = [
    { title: "Module 1", items: [{ lesson: 0, kind: "video" }, { lesson: 1, kind: "pdf" }, { lesson: 2, kind: "video" }] },
    { title: "Module 2", items: [{ lesson: 4, kind: "video" }, { lesson: 3, kind: "video" }] }
  ];

  const seq = Drm.buildOrderedVideoSequence(lessons, sections);
  assert.deepEqual(Array.from(seq), [0, 2, 4, 3]);

  // First lesson: Previous disabled (-1), Next -> 2
  assert.equal(Drm.getAdjacentLessonIndex(seq, 0, -1), -1);
  assert.equal(Drm.getAdjacentLessonIndex(seq, 0, 1), 2);

  // Cross-section transition: Module 1 last (2) -> Module 2 first (4)
  assert.equal(Drm.getAdjacentLessonIndex(seq, 2, -1), 0);
  assert.equal(Drm.getAdjacentLessonIndex(seq, 2, 1), 4);
  assert.equal(Drm.getAdjacentLessonIndex(seq, 4, -1), 2);
  assert.equal(Drm.getAdjacentLessonIndex(seq, 4, 1), 3);

  // Last lesson: Previous -> 4, Next disabled (-1)
  assert.equal(Drm.getAdjacentLessonIndex(seq, 3, -1), 4);
  assert.equal(Drm.getAdjacentLessonIndex(seq, 3, 1), -1);

  // Fallback without custom sections keeps sequential order of playable videos
  const fallbackSeq = Drm.buildOrderedVideoSequence(lessons, []);
  assert.deepEqual(Array.from(fallbackSeq), [0, 2, 3, 4]);
});

test("10s seek clamping and VdoCipher / HTML5 playback bridge work seamlessly", () => {
  const Drm = loadDrmModule();
  assert.equal(Drm.computeSeekTarget(4, 120, -10), 0);
  assert.equal(Drm.computeSeekTarget(25, 120, -10), 15);
  assert.equal(Drm.computeSeekTarget(25, 120, 10), 35);
  assert.equal(Drm.computeSeekTarget(115, 120, 10), 120);
  assert.equal(Drm.computeSeekTarget(0, 0, 10), 10);
  assert.equal(Drm.computeSeekTarget(0, 0, -10), 0);

  // Simulate VdoCipher VdoPlayer API
  const listeners = new Map();
  let playCalls = 0;
  let pauseCalls = 0;
  const fakeVdoVideo = {
    currentTime: 20,
    duration: 100,
    paused: true,
    play() {
      playCalls++;
      this.paused = false;
      (listeners.get("play") || []).forEach((fn) => fn());
      return Promise.resolve();
    },
    pause() {
      pauseCalls++;
      this.paused = true;
      (listeners.get("pause") || []).forEach((fn) => fn());
    },
    addEventListener(ev, fn) {
      if (!listeners.has(ev)) listeners.set(ev, []);
      listeners.get(ev).push(fn);
    },
    removeEventListener(ev, fn) {
      listeners.set(ev, (listeners.get(ev) || []).filter((x) => x !== fn));
    }
  };
  const fakePlayer = { video: fakeVdoVideo };

  let lastState = null;
  let vdoMode = true;
  const fakeHtmlVideo = {
    currentTime: 50,
    duration: 200,
    paused: true,
    ended: false,
    play() { this.paused = false; return Promise.resolve(); },
    pause() { this.paused = true; }
  };

  const bridge = Drm.createVdoPlaybackBridge({
    getPlayer: () => fakePlayer,
    getVideo: () => fakeHtmlVideo,
    isVdoMode: () => vdoMode,
    onStateChange: (st) => { lastState = st; }
  });

  bridge.attachVdoPlayer(fakePlayer);
  assert.equal(lastState.playing, false);
  assert.equal(lastState.currentTime, 20);
  assert.equal(lastState.duration, 100);

  // Play / Pause toggle via VdoPlayer
  bridge.togglePlay();
  assert.equal(playCalls, 1);
  assert.equal(lastState.playing, true);

  bridge.togglePlay();
  assert.equal(pauseCalls, 1);
  assert.equal(lastState.playing, false);

  // 10s forward and double-tap 10s backward
  assert.equal(bridge.seekBy(10), 30);
  assert.equal(fakeVdoVideo.currentTime, 30);
  assert.equal(bridge.seekBy(-10), 20);
  assert.equal(bridge.seekBy(-10), 10);
  assert.equal(bridge.seekBy(-10), 0);
  assert.equal(bridge.seekBy(-10), 0);

  // Seek near end clamps to duration
  fakeVdoVideo.currentTime = 95;
  assert.equal(bridge.seekBy(10), 100);
  assert.equal(fakeVdoVideo.currentTime, 100);

  // Seek bar ratio & exact time scrubbing
  assert.equal(bridge.seekToRatio(0.5), 50);
  assert.equal(fakeVdoVideo.currentTime, 50);
  assert.equal(bridge.seekToRatio(1.5), 100);
  assert.equal(bridge.seekToRatio(-0.2), 0);

  // Ended event updates state and next togglePlay restarts from 0
  (listeners.get("ended") || []).forEach((fn) => fn());
  assert.equal(lastState.ended, true);
  assert.equal(lastState.playing, false);
  bridge.togglePlay();
  assert.equal(fakeVdoVideo.currentTime, 0);
  assert.equal(playCalls, 2);

  // HTML5 non-DRM fallback
  vdoMode = false;
  bridge.togglePlay();
  assert.equal(fakeHtmlVideo.paused, false);
  assert.equal(bridge.seekBy(-10), 40);
  assert.equal(fakeHtmlVideo.currentTime, 40);
  assert.equal(bridge.seekBy(10), 50);
  assert.equal(fakeHtmlVideo.currentTime, 50);
  bridge.togglePlay();
  assert.equal(fakeHtmlVideo.paused, true);
});

test("single-iframe portal guards, non-blocking overlays, and clean single moving server watermark", async () => {
  const drmSrc = fs.readFileSync(path.join(REPO_ROOT, "js/drm.js"), "utf8");
  const appSrc = fs.readFileSync(path.join(REPO_ROOT, "js/app.js"), "utf8");
  const cssSrc = fs.readFileSync(path.join(REPO_ROOT, "css/style.css"), "utf8");

  // Single-iframe purge + fresh iframe + stale async cancellation
  assert.match(drmSrc, /function purgeVdoPortalFrames\(keepFrame\)/);
  assert.match(drmSrc, /function createFreshVdoFrame\(\)/);
  assert.match(drmSrc, /allow", "encrypted-media; autoplay; fullscreen"/);
  assert.match(drmSrc, /drmCtl\.signal\.aborted \|\| mySeq !== vdoLoadSeq/);

  // app.js must not re-render courseDetail mid-boot or destroy an active classroom (#drmStage)
  assert.match(appSrc, /window\.__bizgarhPublicBooted && typeof renderCoursePage === "function" && document\.getElementById\("courseDetail"\) && !document\.getElementById\("drmStage"\)/);
  assert.match(appSrc, /document\.getElementById\("courseDetail"\) && !document\.getElementById\("drmStage"\) && typeof renderCoursePage === "function"/);

  // Overlay badge must never block touch/clicks and must sit cleanly at top-right
  assert.match(cssSrc, /\.vdo-drm-badge\s*\{[^}]*top:\s*10px;[^}]*right:\s*10px;[^}]*pointer-events:\s*none;/s);

  // Mobile account dropdown stacking fix: normal .vdo-portal z-index must sit BELOW header, mobile nav, and .acct-menu
  const vdoPortalZ = Number(cssSrc.match(/\.vdo-portal\s*\{[^}]*z-index:\s*(\d+)\s*;/s)?.[1] || 0);
  const headerZ = Number(cssSrc.match(/\.header\s*\{[^}]*z-index:\s*(\d+)\s*;/s)?.[1] || 0);
  const acctMenuZ = Number(cssSrc.match(/\.acct-menu\s*\{[^}]*z-index:\s*(\d+)\s*;/s)?.[1] || 0);
  assert.ok(vdoPortalZ > 0 && headerZ > vdoPortalZ, `expected .header z-index (${headerZ}) > .vdo-portal (${vdoPortalZ})`);
  assert.ok(acctMenuZ > vdoPortalZ, `expected .acct-menu z-index (${acctMenuZ}) > .vdo-portal (${vdoPortalZ})`);
  assert.match(cssSrc, /\.vdo-portal\.is-fs,\s*\.vdo-portal\.is-pseudo-fs\s*\{[^}]*z-index:\s*2147483000/s);
  assert.match(cssSrc, /\.acct-menu\s*\{[^}]*max-width:\s*calc\(100vw - 24px\);[^}]*background:\s*#fff;/s);

  // Server-side VdoCipher watermark must be a single clean moving rtext (no triple overlapping annotations)
  const { issueOtp } = await import("../functions/_shared/vdocipher.js");
  let capturedBody = null;
  const origFetch = globalThis.fetch;
  const origSecret = process.env.VDOCIPHER_API_SECRET;
  process.env.VDOCIPHER_API_SECRET = "secret_test";
  globalThis.fetch = async (url, init) => {
    capturedBody = JSON.parse(init.body);
    return {
      ok: true,
      status: 200,
      async json() { return { otp: "otp_test", playbackInfo: "pb_test" }; }
    };
  };
  try {
    await issueOtp({
      videoId: "a".repeat(32),
      email: "saurabh.rajak.9@gmail.com",
      name: "Saurabh Rajak"
    });
  } finally {
    globalThis.fetch = origFetch;
    if (origSecret === undefined) delete process.env.VDOCIPHER_API_SECRET;
    else process.env.VDOCIPHER_API_SECRET = origSecret;
  }
  assert.ok(capturedBody?.annotate, "VdoCipher OTP payload must include annotate watermark");
  const marks = JSON.parse(capturedBody.annotate);
  assert.equal(marks.length, 1, "Must send 1 clean dynamic watermark instead of overlapping stacked annotations");
  assert.equal(marks[0].type, "rtext");
  assert.match(marks[0].text, /saurabh\.rajak\.9@gmail\.com/);
});

test("poster extraction, non-optimistic play rejection, preplay gesture pass-through, and mobile note-panel bounds", async () => {
  const Drm = loadDrmModule();

  // Highest-resolution HTTPS poster is selected from VdoCipher getMetaData() posters
  assert.equal(
    Drm.pickBestVdoPosterUrl({
      posters: [
        { url: "https://cdn01.vdocipher.com/poster/abc.360.jpeg", height: 360 },
        { url: "https://cdn01.vdocipher.com/poster/abc.720.jpeg", height: 720 },
        { url: "https://cdn01.vdocipher.com/poster/abc.480.jpeg", height: 480 }
      ]
    }),
    "https://cdn01.vdocipher.com/poster/abc.720.jpeg"
  );
  assert.equal(Drm.pickBestVdoPosterUrl({ poster: "https://cdn01.vdocipher.com/poster/fallback.jpeg" }), "https://cdn01.vdocipher.com/poster/fallback.jpeg");
  assert.equal(Drm.pickBestVdoPosterUrl({ posters: [{ url: "javascript:alert(1)", height: 720 }] }), "");

  // Cross-origin NotAllowedError (or silent postMessage rejection with no 'play' event) must NEVER
  // flip state.playing to true (prevents stuck Pause icon over a black 0:00 frame on mobile).
  let latest = null;
  let blockedCalls = 0;
  let metaReceived = null;
  const silentBlockedVideo = {
    currentTime: 0,
    duration: 314,
    paused: true,
    play() {
      return Promise.reject(Object.assign(new Error("play() failed"), { name: "NotAllowedError" }));
    },
    pause() { this.paused = true; },
    addEventListener() {},
    removeEventListener() {}
  };
  const fakePlayer = {
    video: silentBlockedVideo,
    api: {
      getMetaData: () => Promise.resolve({
        duration: 314,
        posters: [{ url: "https://cdn01.vdocipher.com/poster/test.720.jpeg", height: 720 }]
      })
    }
  };
  const bridge = Drm.createVdoPlaybackBridge({
    getPlayer: () => fakePlayer,
    getVideo: () => null,
    isVdoMode: () => true,
    onStateChange: (st) => { latest = st; },
    onPlayBlocked: () => { blockedCalls++; },
    onMeta: (m) => { metaReceived = m; }
  });
  bridge.attachVdoPlayer(fakePlayer);
  bridge.play();
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(latest.playing, false, "rejected play() must keep playing=false");
  assert.equal(blockedCalls, 1, "onPlayBlocked must fire on rejected play()");
  assert.equal(Drm.pickBestVdoPosterUrl(metaReceived), "https://cdn01.vdocipher.com/poster/test.720.jpeg");

  // Even when VdoCipher postMessage play() returns undefined without firing 'play', state.playing stays false
  const postMsgNoEventVideo = {
    currentTime: 0,
    duration: 314,
    paused: true,
    play() { return undefined; },
    pause() { this.paused = true; },
    addEventListener() {},
    removeEventListener() {}
  };
  const bridge2 = Drm.createVdoPlaybackBridge({
    getPlayer: () => ({ video: postMsgNoEventVideo }),
    getVideo: () => null,
    isVdoMode: () => true,
    onStateChange: (st) => { latest = st; }
  });
  bridge2.attachVdoPlayer({ video: postMsgNoEventVideo });
  bridge2.play();
  assert.equal(latest.playing, false, "unconfirmed postMessage play() must not optimistically set playing=true");

  // CSS rules: poster sits above iframe with pointer-events:none; preplay lets center Play & backdrop pass into iframe;
  // mobile .note-panel uses fixed viewport-clamped inset above .vdo-portal.
  const cssSrc = fs.readFileSync(path.join(REPO_ROOT, "css/style.css"), "utf8");
  assert.match(cssSrc, /\.vdo-poster\s*\{[^}]*z-index:\s*4;[^}]*pointer-events:\s*none;/s);
  assert.match(cssSrc, /\.vdo-overlay\.is-visible\.is-preplay \.vdo-ov-btn-play\s*\{[^}]*pointer-events:\s*none;/s);
  assert.match(cssSrc, /\.vdo-overlay\.is-visible\.is-preplay \.vdo-ov-btn:not\(\.vdo-ov-btn-play\)[^{]*\{[^}]*pointer-events:\s*auto;/s);

  const vdoPortalZ = Number(cssSrc.match(/\.vdo-portal\s*\{[^}]*z-index:\s*(\d+)\s*;/s)?.[1] || 0);
  const notePanelZ = Number(cssSrc.match(/\.note-panel\s*\{[^}]*z-index:\s*(\d+)\s*;/s)?.[1] || 0);
  assert.ok(notePanelZ > vdoPortalZ, `expected .note-panel z-index (${notePanelZ}) > .vdo-portal (${vdoPortalZ})`);
  assert.match(cssSrc, /@media \(max-width: 980px\)\s*\{\s*\.note-panel\s*\{[^}]*position:\s*fixed;[^}]*left:\s*12px;[^}]*right:\s*12px;/s);
});
