// `\bLine\/` (not bare `Line\/`): the regex is case-insensitive, so a bare token also matched
// unrelated UA fragments such as "Timeline/" or "Pipeline/" and hard-blocked real browsers.
const SOCIAL_IN_APP_RE = /Instagram|FBAN|FBAV|FB_IAB|\bLine\/|Twitter|LinkedInApp|Snapchat|Pinterest|MicroMessenger|BytedanceWebview|musical_ly|TikTok/i;

/** How long the top-level EME probe may take before we stop waiting and let VdoCipher decide. */
const DRM_PROBE_TIMEOUT_MS = 8000;

/**
 * Resolve `promise`, or `onTimeout()` after `ms`. Never rejects because of the timer itself.
 * Used so a hung EME / script / network call can never leave the player on an endless spinner.
 */
function settleWithin(promise, ms, onTimeout) {
  return new Promise((resolve, reject) => {
    let done = false;
    const t = setTimeout(() => {
      if (done) return;
      done = true;
      try { resolve(onTimeout()); } catch (err) { reject(err); }
    }, ms);
    Promise.resolve(promise).then(
      (v) => { if (!done) { done = true; clearTimeout(t); resolve(v); } },
      (e) => { if (!done) { done = true; clearTimeout(t); reject(e); } }
    );
  });
}

function isIOSDevice(ua, maxTouchPoints) {
  const s = String(ua || "");
  if (/iPhone|iPad|iPod/i.test(s)) return true;
  // iPadOS 13+ in desktop mode sends a Safari Macintosh UA with multi-touch (never desktop Chrome/Edge/Firefox).
  if (/Macintosh/i.test(s) && Number(maxTouchPoints || 0) > 1 && !/Chrome\/|Chromium\/|Edg\/|OPR\/|Firefox\//i.test(s)) {
    return true;
  }
  return false;
}

function isAndroidDevice(ua) {
  return /Android/i.test(String(ua || ""));
}

function isAppleWebKitBrowser(ua, maxTouchPoints) {
  const s = String(ua || "");
  if (isIOSDevice(s, maxTouchPoints)) return true;
  if (/Macintosh/i.test(s) && /Safari\//i.test(s) && !/Chrome|Chromium|CriOS|Edg|OPR|Firefox|FxiOS/i.test(s)) {
    return true;
  }
  return false;
}

function isSocialInAppBrowser(ua) {
  return SOCIAL_IN_APP_RE.test(String(ua || ""));
}

/** Instagram / Facebook / social WebViews & Android embedded WebViews cannot reliably run DRM. */
function isRestrictedInAppBrowser(ua) {
  const s = String(ua || "");
  if (SOCIAL_IN_APP_RE.test(s)) return true;
  // Android embedded WebView marker (never present on real Chrome, Samsung Internet, Firefox, or Edge).
  if (/Android/i.test(s) && /;\s*wv\)/i.test(s)) return true;
  return false;
}

function systemBrowserUrl(loc, ua, maxTouchPoints) {
  const href = String(loc?.href || "");
  const host = String(loc?.host || "");
  const scheme = loc?.protocol === "http:" ? "http" : "https";
  const path = host + String(loc?.pathname || "") + String(loc?.search || "") + String(loc?.hash || "");
  if (isAndroidDevice(ua) && host) {
    return {
      kind: "navigate",
      url: "intent://" + path
        + `#Intent;scheme=${scheme};package=com.android.chrome;S.browser_fallback_url=`
        + encodeURIComponent(href) + ";end"
    };
  }
  if (isIOSDevice(ua, maxTouchPoints) && host) {
    return {
      kind: "navigate",
      url: `x-safari-${scheme}://` + path
    };
  }
  return { kind: "open", url: href };
}

function drmFallbackCopy({ ua, maxTouchPoints, inApp, brave } = {}) {
  const ios = isIOSDevice(ua, maxTouchPoints);
  const android = !ios && isAndroidDevice(ua);
  const isInApp = Boolean(inApp);
  const isBrave = Boolean(brave);
  const isFirefox = /Firefox\//i.test(String(ua || "")) && !/Seamonkey/i.test(String(ua || ""));
  if (ios) {
    return {
      platform: "ios",
      targetBrowser: "Safari",
      title: "Open in Safari to watch",
      message: isInApp
        ? "This app's browser cannot play protected lessons. Open this page in Safari — you may need to log in once there."
        : "Protected lessons need Safari on iPhone and iPad. Open this page in Safari to watch.",
      buttonLabel: "Open in Safari",
      hint: isInApp
        ? "Or tap ⋯ / Share → Open in Safari"
        : "Or copy this link and open it in Safari",
      toastText: "Open in Safari to play this lesson"
    };
  }
  if (android) {
    return {
      platform: "android",
      targetBrowser: "Chrome",
      title: "Open in Chrome to watch",
      message: isInApp
        ? "This app's browser cannot play protected lessons. Open this page in Chrome — you may need to log in once there."
        : "Protected lessons need Chrome, Firefox, or Edge on Android with Protected Content enabled.",
      buttonLabel: "Open in Chrome",
      hint: isInApp
        ? "Or tap ⋮ menu → Open in Chrome"
        : (isBrave
          ? "In Brave, allow Google Widevine when asked (or turn off Shields for this site), then reload — or open in Chrome"
          : (isFirefox
            ? "In Firefox, allow DRM-controlled content when asked, then reload — or open in Chrome"
            : "Try Chrome or check Site settings → Protected content")),
      toastText: "Open in Chrome to play this lesson"
    };
  }
  let desktopMessage = "Protected lessons need Chrome, Safari, Edge, or Firefox with DRM playback enabled. Switch to one of those browsers to watch.";
  if (isBrave) {
    desktopMessage = "Brave blocks protected video until Google Widevine is enabled. Open brave://settings/extensions, turn on “Google Widevine”, restart Brave and reload this page — or use Chrome, Safari, Edge, or Firefox.";
  } else if (isFirefox) {
    desktopMessage = "Firefox needs DRM playback switched on: Settings → General → “Play DRM-controlled content”. If Firefox just installed its DRM component, wait a minute and reload this page.";
  }
  return {
    platform: "desktop",
    targetBrowser: "Chrome",
    title: "Protected playback unavailable in this browser",
    message: desktopMessage,
    buttonLabel: "",
    hint: "",
    toastText: "Use Chrome, Safari, Edge, or Firefox for protected lessons"
  };
}

async function probeFairPlay(nav, win) {
  if (nav && typeof nav.requestMediaKeySystemAccess === "function") {
    const configs = [
      { initDataTypes: ["sinf"], videoCapabilities: [{ contentType: 'video/mp4; codecs="avc1.42E01E"' }] },
      { initDataTypes: ["skd"], videoCapabilities: [{ contentType: 'video/mp4; codecs="avc1.42E01E"' }] },
      { initDataTypes: ["cenc"], videoCapabilities: [{ contentType: 'video/mp4; codecs="avc1.42E01E"' }] },
      { initDataTypes: ["sinf"], videoCapabilities: [{ contentType: "video/mp4" }] },
      { initDataTypes: ["skd"], videoCapabilities: [{ contentType: "video/mp4" }] }
    ];
    try {
      await nav.requestMediaKeySystemAccess("com.apple.fps", configs);
      return { ok: true, system: "fairplay", level: "FairPlay (EME)", hardware: true };
    } catch { /* try legacy prefixed Safari API */ }
  }

  const WMK = win && win.WebKitMediaKeys;
  if (typeof WMK === "function") {
    if (typeof WMK.isTypeSupported === "function") {
      const systems = ["com.apple.fps.3_0", "com.apple.fps.2_0", "com.apple.fps.1_0", "com.apple.fps"];
      const types = ["video/mp4", 'video/mp4; codecs="avc1.42E01E"', "application/vnd.apple.mpegurl"];
      for (const ks of systems) {
        for (const mt of types) {
          try {
            if (WMK.isTypeSupported(ks, mt)) {
              return { ok: true, system: "fairplay", level: "FairPlay (WebKitMediaKeys)", hardware: true };
            }
          } catch { /* try next */ }
        }
      }
    } else {
      return { ok: true, system: "fairplay", level: "FairPlay (WebKitMediaKeys)", hardware: true };
    }
  }

  return { ok: false, system: "none", level: "FairPlay unavailable", hardware: false };
}

async function probeWidevine(nav) {
  if (!nav || typeof nav.requestMediaKeySystemAccess !== "function") {
    return { ok: false, system: "none", level: "EME missing", hardware: false };
  }
  const mp4Codecs = [
    'video/mp4;codecs="avc1.42E01E"',
    'video/mp4;codecs="avc1.4d401e"',
    'video/mp4;codecs="avc1.64001f"'
  ];
  const mp4Caps = (robustness) =>
    mp4Codecs.map((contentType) => (robustness ? { contentType, robustness } : { contentType }));
  const audioCaps = [{ contentType: 'audio/mp4;codecs="mp4a.40.2"' }];

  // Single ordered EME call: detects L1 hardware first, accepts L3 / empty robustness on mobile
  // (Android Chrome, Samsung Internet, Firefox, Edge), and avoids repeated permission prompts.
  const configs = [
    { initDataTypes: ["cenc"], videoCapabilities: mp4Caps("HW_SECURE_ALL") },
    { initDataTypes: ["cenc"], videoCapabilities: mp4Caps("HW_SECURE_DECODE") },
    { initDataTypes: ["cenc"], videoCapabilities: mp4Caps("HW_SECURE_CRYPTO") },
    { initDataTypes: ["cenc"], videoCapabilities: mp4Caps("SW_SECURE_DECODE") },
    { initDataTypes: ["cenc"], videoCapabilities: mp4Caps("SW_SECURE_CRYPTO") },
    { initDataTypes: ["cenc"], videoCapabilities: mp4Caps("") },
    { initDataTypes: ["cenc"], audioCapabilities: audioCaps, videoCapabilities: mp4Caps("SW_SECURE_CRYPTO") },
    { initDataTypes: ["cenc"], audioCapabilities: audioCaps, videoCapabilities: mp4Caps("") },
    { initDataTypes: ["webm"], videoCapabilities: [{ contentType: 'video/webm;codecs="vp9"' }] },
    { initDataTypes: ["cenc"], videoCapabilities: [{ contentType: 'video/webm;codecs="vp9"' }] }
  ];
  try {
    const access = await nav.requestMediaKeySystemAccess("com.widevine.alpha", configs);
    const chosen = access && typeof access.getConfiguration === "function" ? access.getConfiguration() : null;
    const rob = String(chosen?.videoCapabilities?.[0]?.robustness || "");
    const level = rob || "SW_SECURE_CRYPTO (default)";
    return { ok: true, system: "widevine", level, hardware: /^HW_/.test(level) };
  } catch { /* fall back to minimal single-config probes */ }

  const fallbacks = [
    { initDataTypes: ["cenc"], videoCapabilities: [{ contentType: 'video/mp4;codecs="avc1.42E01E"' }] },
    {
      initDataTypes: ["cenc"],
      audioCapabilities: audioCaps,
      videoCapabilities: [{ contentType: 'video/mp4;codecs="avc1.42E01E"' }]
    }
  ];
  for (const cfg of fallbacks) {
    try {
      await nav.requestMediaKeySystemAccess("com.widevine.alpha", [cfg]);
      return { ok: true, system: "widevine", level: "SW_SECURE_CRYPTO (default)", hardware: false };
    } catch { /* unavailable */ }
  }
  return { ok: false, system: "none", level: "Widevine unavailable", hardware: false };
}

/**
 * DRM capability check with a hard time limit. requestMediaKeySystemAccess can stay pending
 * indefinitely (Android Chrome "play protected content?" prompt left unanswered, Firefox while
 * its Widevine CDM is still downloading, some OEM WebViews). Previously that left the lesson on
 * an endless spinner. On timeout we report an *unverified* pass so the VdoCipher iframe — which
 * runs its own capability checks and shows its own error — gets a chance to play.
 */
function probeDrmSupport(env) {
  const timeoutMs = Number(env?.timeoutMs) > 0 ? Number(env.timeoutMs) : DRM_PROBE_TIMEOUT_MS;
  return settleWithin(probeDrmSupportNow(env), timeoutMs, () => ({
    ok: true,
    system: "unknown",
    level: "unverified (DRM check timed out)",
    hardware: false,
    inApp: false,
    unverified: true
  })).catch(() => ({
    ok: false,
    system: "none",
    level: "DRM check failed",
    hardware: false,
    inApp: false,
    reason: "DRM_UNAVAILABLE"
  }));
}

async function probeDrmSupportNow(env) {
  const nav = env?.navigator || (typeof navigator !== "undefined" ? navigator : null);
  const win = env?.window || (typeof window !== "undefined" ? window : null);
  const ua = String(nav?.userAgent || "");
  const maxTouchPoints = Number(nav?.maxTouchPoints || 0);
  const inApp = isRestrictedInAppBrowser(ua);
  const ios = isIOSDevice(ua, maxTouchPoints);
  const appleWebKit = isAppleWebKitBrowser(ua, maxTouchPoints);

  // desk370: iOS social apps (Instagram / Facebook …) browse with the same WebKit as Safari, and
  // VdoCipher's iframe negotiates FairPlay itself. Hard-blocking them stopped students who open
  // links from Instagram every time — so try to play; the page also shows a non-blocking
  // "open in Safari" tip in case this app's browser can't.
  if (isSocialInAppBrowser(ua) && ios) {
    return {
      ok: true,
      system: "fairplay",
      level: "FairPlay (iOS in-app WebView, unverified)",
      hardware: true,
      inApp: true,
      unverified: true
    };
  }
  if (isSocialInAppBrowser(ua)) {
    return {
      ok: false,
      system: "none",
      level: "In-app WebView unsupported",
      hardware: false,
      inApp: true,
      reason: "IN_APP_WEBVIEW"
    };
  }

  // Apple platforms (iOS Safari, iOS Chrome/Firefox/Edge on WebKit, iPadOS, macOS Safari)
  // never support Widevine — VdoCipher uses Apple FairPlay on those browsers.
  if (appleWebKit) {
    const fp = await probeFairPlay(nav, win);
    if (fp.ok) return { ...fp, inApp };
    // Real iOS browsers (not social in-app WebViews) negotiate FairPlay / encrypted HLS
    // inside VdoCipher's iframe even when top-level JS EME APIs are restricted (e.g. CriOS
    // or Safari Private Browsing). Do not false-block real iPhones/iPads.
    if (ios && !inApp) {
      return {
        ok: true,
        system: "fairplay",
        level: "FairPlay (iOS WebKit)",
        hardware: true,
        inApp: false
      };
    }
    // macOS Safari (and Safari-engine browsers such as Orion / DuckDuckGo that send a Safari UA)
    // never have Widevine, so falling through to the Widevine probe could only hard-block them.
    // VdoCipher's iframe negotiates FairPlay itself and shows its own error if it truly can't.
    if (!inApp) {
      return {
        ok: true,
        system: "fairplay",
        level: "FairPlay (Safari WebKit, unverified)",
        hardware: true,
        inApp: false
      };
    }
  }

  const wv = await probeWidevine(nav);
  if (wv.ok) return { ...wv, inApp };

  if (!appleWebKit) {
    const fp = await probeFairPlay(nav, win);
    if (fp.ok) return { ...fp, inApp };
  }

  return {
    ok: false,
    system: "none",
    level: wv.level || "DRM unavailable",
    hardware: false,
    inApp,
    reason: inApp ? "IN_APP_WEBVIEW" : "DRM_UNAVAILABLE"
  };
}

function hasDrmSupport(result) {
  return Boolean(result && result.ok);
}

function drmBadgeLabel(result) {
  if (result?.system === "fairplay") return "FairPlay";
  if (result?.system === "widevine") return "Widevine";
  return "Protected";
}

const PLAYER_CONTROL_SEQUENCE = Object.freeze([
  "prev-lesson",
  "back-10",
  "play-pause",
  "fwd-10",
  "next-lesson"
]);

function isPlayableVideoLesson(lesson) {
  if (!lesson || typeof lesson !== "object") return false;
  const kind = String(lesson.kind || "video").toLowerCase();
  return kind !== "pdf" && kind !== "article";
}

function buildOrderedVideoSequence(lessons, sections) {
  const list = Array.isArray(lessons) ? lessons : [];
  if (!list.length) return [];
  const seen = new Set();
  const out = [];
  const pushIdx = (rawIdx) => {
    const idx = Number(rawIdx);
    if (!Number.isInteger(idx) || idx < 0 || idx >= list.length) return;
    if (seen.has(idx)) return;
    if (!isPlayableVideoLesson(list[idx])) return;
    seen.add(idx);
    out.push(idx);
  };
  if (Array.isArray(sections)) {
    for (const sec of sections) {
      const items = Array.isArray(sec?.items) ? sec.items : [];
      for (const item of items) {
        if (item && (item.kind === "pdf" || item.kind === "article")) continue;
        pushIdx(item?.lesson);
      }
    }
  }
  for (let i = 0; i < list.length; i++) pushIdx(i);
  if (!out.length) {
    for (let i = 0; i < list.length; i++) out.push(i);
  }
  return out;
}

function getAdjacentLessonIndex(sequence, currentLessonIdx, delta) {
  const seq = Array.isArray(sequence) ? sequence : [];
  const step = Number(delta) || 0;
  if (!seq.length || !step) return -1;
  const pos = seq.indexOf(Number(currentLessonIdx));
  if (pos < 0) return -1;
  const nextPos = pos + step;
  if (nextPos < 0 || nextPos >= seq.length) return -1;
  return seq[nextPos];
}

function escapeStudyHtml(s) {
  if (typeof escapeHtml === "function") return escapeHtml(s);
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function sanitizeStudyFilename(rawName, fallbackTitle) {
  if (typeof window !== "undefined" && window.BizgarhPdf && typeof window.BizgarhPdf.sanitizePdfFilename === "function") {
    return window.BizgarhPdf.sanitizePdfFilename(rawName, fallbackTitle);
  }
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

function findSectionForLesson(lessons, sections, lessonIdx) {
  const list = Array.isArray(lessons) ? lessons : [];
  const lesson = list[lessonIdx];
  if (!lesson || !Array.isArray(sections)) return null;
  for (const sec of sections) {
    const items = Array.isArray(sec?.items) ? sec.items : [];
    const hit = items.some((it) => {
      if (!it) return false;
      if (Number.isInteger(it.lesson) && it.lesson === lessonIdx) return true;
      if (lesson.id && (it.id === lesson.id || it.lessonId === lesson.id)) return true;
      return false;
    });
    if (hit) return sec;
  }
  if (lesson.sectionId) {
    return sections.find((sec) => sec && sec.id === lesson.sectionId) || null;
  }
  return null;
}

function findSectionTitleForLesson(lessons, sections, lessonIdx) {
  const sec = findSectionForLesson(lessons, sections, lessonIdx);
  return String(sec?.t || sec?.title || "").trim();
}

/**
 * Collect all PDF study materials attached to a lesson — both directly on the lesson
 * (lesson.pdf / lesson.pdfInline / lesson.pdfs / lesson.attachments) and as sibling
 * kind:"pdf" items inside the same syllabus section (e.g. Slingshot Lesson 3 & Lesson 4).
 */
function studyMaterialsForLesson(lessons, sections, lessonIdx) {
  const list = Array.isArray(lessons) ? lessons : [];
  const lesson = list[lessonIdx];
  if (!lesson || typeof lesson !== "object") return [];

  const byId = new Map();
  list.forEach((l) => {
    if (l && l.id) byId.set(String(l.id), l);
  });

  const out = [];
  const seen = new Set();
  const pushMat = ({ id, title, pdfName, pdf, pdfInline }) => {
    const href = String(pdf || "").trim();
    const inlineFlag = Boolean(pdfInline);
    if (!href && !inlineFlag) return;
    const label = String(title || pdfName || "Study Material").replace(/\.pdf$/i, "").trim() || "Study Material";
    const file = sanitizeStudyFilename(pdfName, label);
    const dedupeKey = id
      ? "id:" + String(id)
      : (href ? "href:" + href.slice(0, 120) + ":" + href.length : "name:" + label.toLowerCase() + "|" + file.toLowerCase());
    if (seen.has(dedupeKey)) return;
    seen.add(dedupeKey);
    out.push({
      id: String(id || ""),
      title: label,
      pdfName: file,
      pdf: href,
      available: Boolean(href),
      pendingUpload: !href && inlineFlag
    });
  };

  // 1. Direct PDF on the lesson itself
  if (lesson.pdf || lesson.pdfInline) {
    pushMat({
      id: lesson.id ? lesson.id + ":direct" : "",
      title: lesson.pdfTitle || lesson.t || "Study Material",
      pdfName: lesson.pdfName || "",
      pdf: lesson.pdf || "",
      pdfInline: Boolean(lesson.pdfInline)
    });
  }

  // 2. Optional array attachments (pdfs / attachments / resources)
  for (const field of ["pdfs", "attachments", "resources"]) {
    const arr = Array.isArray(lesson[field]) ? lesson[field] : [];
    for (let i = 0; i < arr.length; i++) {
      const a = arr[i];
      if (!a || typeof a !== "object") continue;
      const url = String(a.pdf || a.url || a.href || "").trim();
      const isPdf = String(a.kind || a.type || "").toLowerCase().includes("pdf")
        || /\.pdf(?:[?#]|$)/i.test(url)
        || /\.pdf$/i.test(String(a.pdfName || a.name || a.filename || ""))
        || Boolean(a.pdfInline);
      if (!isPdf) continue;
      pushMat({
        id: a.id || (lesson.id ? `${lesson.id}:${field}:${i}` : ""),
        title: a.title || a.t || a.name || a.pdfName || "Study Material",
        pdfName: a.pdfName || a.filename || a.name || "",
        pdf: url,
        pdfInline: Boolean(a.pdfInline)
      });
    }
  }

  // 3. Sibling kind:"pdf" items in the same syllabus section
  const sec = findSectionForLesson(list, sections, lessonIdx);
  if (sec && Array.isArray(sec.items)) {
    for (const it of sec.items) {
      if (!it || typeof it !== "object") continue;
      const refId = String(it.id || it.lessonId || "");
      if (lesson.id && refId && refId === String(lesson.id)) continue;
      const ref = (refId && byId.get(refId))
        || (Number.isInteger(it.lesson) ? list[it.lesson] : null)
        || null;
      const kind = String(it.kind || ref?.kind || "").toLowerCase();
      const href = String(it.pdf || ref?.pdf || "").trim();
      const inlineFlag = Boolean(it.pdfInline || ref?.pdfInline);
      if (kind !== "pdf" && !href && !inlineFlag) continue;
      if (kind !== "pdf" && Number.isInteger(it.lesson) && it.lesson !== lessonIdx) continue;
      pushMat({
        id: refId || ref?.id || "",
        title: it.t || ref?.t || it.title || "Study Material",
        pdfName: it.pdfName || ref?.pdfName || "",
        pdf: href,
        pdfInline: inlineFlag || kind === "pdf"
      });
    }
  }

  // 4. Fallback: sibling lessons sharing the same sectionId when sections array wasn't supplied
  if (lesson.sectionId) {
    for (let i = 0; i < list.length; i++) {
      if (i === lessonIdx) continue;
      const sibling = list[i];
      if (!sibling || sibling.sectionId !== lesson.sectionId) continue;
      const kind = String(sibling.kind || "").toLowerCase();
      if (kind !== "pdf") continue;
      pushMat({
        id: sibling.id || ("idx:" + i),
        title: sibling.t || "Study Material",
        pdfName: sibling.pdfName || "",
        pdf: sibling.pdf || "",
        pdfInline: Boolean(sibling.pdfInline) || true
      });
    }
  }

  return out;
}

function decideLessonEndBehavior({ lessons, sections, lessonIdx, videoSequence, awarded } = {}) {
  const list = Array.isArray(lessons) ? lessons : [];
  const seq = Array.isArray(videoSequence) && videoSequence.length
    ? videoSequence
    : buildOrderedVideoSequence(list, sections);
  const materials = studyMaterialsForLesson(list, sections, lessonIdx);
  const nextIdx = getAdjacentLessonIndex(seq, lessonIdx, 1);
  const nextLesson = nextIdx >= 0 ? (list[nextIdx] || null) : null;
  let nextLabel = "";
  if (nextIdx >= 0) {
    const nextSecTitle = findSectionTitleForLesson(list, sections, nextIdx);
    if (/^lesson\s*\d+/i.test(nextSecTitle)) {
      nextLabel = `Continue to ${nextSecTitle}`;
    } else {
      const nextPos = seq.indexOf(nextIdx);
      nextLabel = nextPos >= 0 ? `Continue to Lesson ${nextPos + 1}` : "Continue to Next Lesson";
    }
  }
  if (materials.length > 0) {
    return {
      mode: "study-material",
      autoAdvance: false,
      showStudyModal: true,
      materials,
      nextIdx,
      nextLesson,
      nextLabel,
      awarded: Boolean(awarded)
    };
  }
  if (awarded || nextIdx < 0) {
    return {
      mode: "complete",
      autoAdvance: false,
      showStudyModal: false,
      materials: [],
      nextIdx: -1,
      nextLesson: null,
      nextLabel: "",
      awarded: Boolean(awarded)
    };
  }
  return {
    mode: "up-next",
    autoAdvance: false,
    showStudyModal: false,
    materials: [],
    nextIdx,
    nextLesson,
    nextLabel,
    awarded: false
  };
}

function studyPdfIconSvg() {
  return `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" points="14 2 14 8 20 8"/><line fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" x1="12" y1="18" x2="12" y2="12"/><polyline fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" points="9 15 12 18 15 15"/></svg>`;
}

function buildStudyMaterialPopupHTML({
  lessonTitle = "",
  courseTitle = "",
  materials = [],
  nextLabel = "",
  nextLessonTitle = "",
  hasNext = false,
  awarded = false,
  courseId = ""
} = {}) {
  const list = Array.isArray(materials) ? materials : [];
  const multi = list.length > 1;
  const heading = multi ? "Download Your Study Materials" : "Download Your Study Material";
  const itemsHtml = list.map((m, idx) => `
    <div class="sm-item">
      <div class="sm-item-ico" aria-hidden="true">${studyPdfIconSvg()}</div>
      <div class="sm-item-info">
        <strong class="sm-item-title">${escapeStudyHtml(m.title)}</strong>
        <span class="sm-item-file">${escapeStudyHtml(m.pdfName)}</span>
      </div>
      ${m.available
        ? `<button type="button" class="sm-dl-btn" data-sm-download="${idx}">${studyPdfIconSvg()}<span>${multi ? "Download PDF" : "Download Study Material (PDF)"}</span></button>`
        : `<span class="sm-pending-pill" title="PDF file sync pending">Sync pending</span>`}
    </div>`).join("");
  const pendingNote = list.some((m) => !m.available)
    ? `<p class="sm-pending-note">A PDF attached to this lesson is awaiting file sync from the instructor desk. Once synced, it will download directly here.</p>`
    : "";
  const nextSub = hasNext && nextLessonTitle
    ? `<p class="sm-next-hint">Up next: <strong>${escapeStudyHtml(nextLessonTitle)}</strong></p>`
    : "";
  return `
    <div class="sm-card" role="dialog" aria-modal="true" aria-labelledby="smModalTitle">
      <div class="sm-head">
        <span class="sm-pill">${studyPdfIconSvg()} PDF Study Material</span>
        <button type="button" class="sm-close-x" data-sm-action="close" aria-label="Close study material">✕</button>
      </div>
      <p class="sm-eyebrow">Lesson completed${lessonTitle ? ` · ${escapeStudyHtml(lessonTitle)}` : ""}${courseTitle ? ` (${escapeStudyHtml(courseTitle)})` : ""}</p>
      <h3 class="sm-title" id="smModalTitle">${heading}</h3>
      <p class="sm-sub">Save this lesson's PDF study material to your device before continuing.</p>
      <div class="sm-list">${itemsHtml}</div>
      ${pendingNote}
      ${nextSub}
      <div class="sm-actions">
        ${hasNext ? `<button type="button" class="sm-next-btn" data-sm-action="next">${escapeStudyHtml(nextLabel || "Continue to Next Lesson")} →</button>` : ""}
        ${!hasNext && awarded ? `<button type="button" class="sm-next-btn" data-cert-download="${escapeStudyHtml(courseId)}">Download Certificate</button>` : ""}
        <button type="button" class="sm-sec-btn" data-sm-action="replay">Replay Lesson</button>
        <button type="button" class="sm-sec-btn" data-sm-action="close">Close</button>
      </div>
    </div>`;
}

function buildLessonMaterialsBarHTML(materials) {
  const list = Array.isArray(materials) ? materials : [];
  if (!list.length) return "";
  const items = list.map((m, idx) => (
    m.available
      ? `<button type="button" class="cr-study-dl" data-bar-download="${idx}">${studyPdfIconSvg()}<span>Download PDF · ${escapeStudyHtml(m.title)}</span></button>`
      : `<span class="cr-study-pending" title="PDF file sync pending">${escapeStudyHtml(m.title)} · Sync pending</span>`
  )).join("");
  return `
    <div class="cr-study-bar-inner">
      <span class="cr-study-badge">${studyPdfIconSvg()} PDF Study Material</span>
      <div class="cr-study-btns">${items}</div>
    </div>`;
}

function computeSeekTarget(currentTime, duration, deltaSec) {
  const cur = Number.isFinite(Number(currentTime)) && Number(currentTime) > 0 ? Number(currentTime) : 0;
  const dur = Number.isFinite(Number(duration)) && Number(duration) > 0 ? Number(duration) : 0;
  const raw = cur + (Number(deltaSec) || 0);
  if (raw <= 0) return 0;
  if (dur > 0 && raw > dur) return dur;
  return raw;
}

function pickBestVdoPosterUrl(meta) {
  const posters = Array.isArray(meta?.posters) ? meta.posters : [];
  let bestUrl = "";
  let bestScore = -1;
  for (const p of posters) {
    const url = typeof p === "string" ? p : String(p?.url || p?.posterUrl || "");
    if (!url || !/^https?:\/\//i.test(url)) continue;
    const score = Number(p?.height || p?.width || 0);
    if (score >= bestScore) {
      bestScore = score;
      bestUrl = url;
    }
  }
  if (!bestUrl && typeof meta?.poster === "string" && /^https?:\/\//i.test(meta.poster)) {
    bestUrl = meta.poster;
  }
  return bestUrl;
}

function createVdoPlaybackBridge({ getPlayer, getVideo, isVdoMode, onStateChange, onPlayBlocked, onMeta } = {}) {
  const state = {
    playing: false,
    ended: false,
    hasPlayed: false,
    currentTime: 0,
    duration: 0,
    ready: false
  };
  let boundVideo = null;
  let boundHandlers = [];

  const emit = () => {
    if (typeof onStateChange === "function") onStateChange({ ...state });
  };
  const detachVdoListeners = () => {
    if (boundVideo && boundHandlers.length) {
      for (const [ev, fn] of boundHandlers) {
        try { boundVideo.removeEventListener?.(ev, fn); } catch { /* ignore */ }
      }
    }
    boundVideo = null;
    boundHandlers = [];
  };
  const readVdoMetrics = (v) => {
    if (!v) return;
    try {
      const t = Number(v.currentTime);
      if (Number.isFinite(t) && t >= 0) state.currentTime = t;
    } catch { /* ignore */ }
    try {
      const d = Number(v.duration);
      if (Number.isFinite(d) && d > 0) state.duration = d;
    } catch { /* ignore */ }
  };
  const activeVdoVideo = () => {
    if (typeof isVdoMode === "function" && !isVdoMode()) return null;
    const player = typeof getPlayer === "function" ? getPlayer() : null;
    return player?.video || null;
  };
  const activeHtmlVideo = () => (typeof getVideo === "function" ? getVideo() : null);

  return {
    getState() {
      return { ...state };
    },
    reset() {
      detachVdoListeners();
      state.playing = false;
      state.ended = false;
      state.hasPlayed = false;
      state.currentTime = 0;
      state.duration = 0;
      state.ready = false;
      emit();
    },
    syncFromHtmlVideo(v) {
      if (!v) return;
      state.playing = !v.paused && !v.ended;
      state.ended = Boolean(v.ended);
      state.currentTime = Number.isFinite(v.currentTime) ? v.currentTime : 0;
      state.duration = Number.isFinite(v.duration) ? v.duration : 0;
      if (state.playing && state.currentTime > 0.05) state.hasPlayed = true;
      state.ready = true;
      emit();
    },
    attachVdoPlayer(player) {
      detachVdoListeners();
      const v = player?.video;
      if (!v) return;
      boundVideo = v;
      state.ready = true;
      state.hasPlayed = false;
      const bind = (ev, fn) => {
        try {
          v.addEventListener?.(ev, fn);
          boundHandlers.push([ev, fn]);
        } catch { /* ignore */ }
      };
      bind("play", () => {
        state.playing = true;
        state.ended = false;
        readVdoMetrics(v);
        emit();
      });
      bind("playing", () => {
        state.playing = true;
        state.ended = false;
        state.hasPlayed = true;
        readVdoMetrics(v);
        emit();
      });
      bind("pause", () => {
        state.playing = false;
        readVdoMetrics(v);
        emit();
      });
      bind("ended", () => {
        state.playing = false;
        state.ended = true;
        readVdoMetrics(v);
        emit();
      });
      bind("timeupdate", () => {
        readVdoMetrics(v);
        if (state.playing && state.currentTime > 0.05) state.hasPlayed = true;
        emit();
      });
      bind("seeked", () => {
        readVdoMetrics(v);
        emit();
      });
      bind("loadedmetadata", () => {
        readVdoMetrics(v);
        emit();
      });
      bind("durationchange", () => {
        readVdoMetrics(v);
        emit();
      });
      readVdoMetrics(v);
      try {
        if (typeof v.paused === "boolean") state.playing = !v.paused;
      } catch { /* ignore */ }
      try {
        const metaP = player.api?.getMetaData?.();
        if (metaP && typeof metaP.then === "function") {
          metaP.then((m) => {
            if (boundVideo !== v) return;
            const d = Number(m?.duration || 0);
            if (Number.isFinite(d) && d > 0 && state.duration <= 0) {
              state.duration = d;
              emit();
            }
            if (typeof onMeta === "function") onMeta(m);
          }).catch(() => {});
        }
      } catch { /* ignore */ }
      emit();
    },
    play() {
      const vdo = activeVdoVideo();
      if (vdo) {
        if (state.ended) {
          try { vdo.currentTime = 0; } catch { /* ignore */ }
          state.currentTime = 0;
          state.ended = false;
        }
        // Do NOT optimistically force state.playing = true: cross-origin VdoCipher play()
        // can reject with NotAllowedError on mobile when the iframe has no user gesture yet.
        // Real play/playing events (or a resolved non-paused state) confirm playback.
        try {
          const p = vdo.play?.();
          if (p && typeof p.then === "function") {
            p.then(
              () => {
                if (boundVideo !== vdo) return;
                readVdoMetrics(vdo);
                if (typeof vdo.paused === "boolean" && !vdo.paused && !state.playing) {
                  state.playing = true;
                  emit();
                }
              },
              (err) => {
                if (boundVideo !== vdo) return;
                readVdoMetrics(vdo);
                state.playing = false;
                emit();
                if (typeof onPlayBlocked === "function") onPlayBlocked(err);
              }
            );
          }
        } catch (err) {
          state.playing = false;
          emit();
          if (typeof onPlayBlocked === "function") onPlayBlocked(err);
        }
        return true;
      }
      const hv = activeHtmlVideo();
      if (!hv) return false;
      if (hv.ended || state.ended) {
        hv.currentTime = 0;
        state.ended = false;
      }
      try {
        const p = hv.play?.();
        if (p && typeof p.then === "function") {
          p.then(
            () => {},
            (err) => {
              state.playing = false;
              emit();
              if (typeof onPlayBlocked === "function") onPlayBlocked(err);
            }
          );
        }
      } catch (err) {
        state.playing = false;
        emit();
        if (typeof onPlayBlocked === "function") onPlayBlocked(err);
      }
      return true;
    },
    pause() {
      const vdo = activeVdoVideo();
      if (vdo) {
        try { vdo.pause?.(); } catch { /* ignore */ }
        state.playing = false;
        emit();
        return true;
      }
      const hv = activeHtmlVideo();
      if (!hv) return false;
      try { hv.pause?.(); } catch { /* ignore */ }
      return true;
    },
    togglePlay() {
      const vdo = activeVdoVideo();
      if (vdo) {
        let isPaused = !state.playing || state.ended;
        try {
          if (typeof vdo.paused === "boolean") isPaused = vdo.paused || state.ended;
        } catch { /* ignore */ }
        return isPaused ? this.play() : this.pause();
      }
      const hv = activeHtmlVideo();
      if (!hv) return false;
      return (hv.paused || hv.ended || state.ended) ? this.play() : this.pause();
    },
    seekBy(deltaSec) {
      const delta = Number(deltaSec) || 0;
      const vdo = activeVdoVideo();
      if (vdo) {
        readVdoMetrics(vdo);
        const target = computeSeekTarget(state.currentTime, state.duration, delta);
        try { vdo.currentTime = target; } catch { /* ignore */ }
        state.currentTime = target;
        if (target < state.duration || !state.duration) state.ended = false;
        emit();
        return target;
      }
      const hv = activeHtmlVideo();
      if (!hv) return 0;
      const target = computeSeekTarget(hv.currentTime, hv.duration, delta);
      hv.currentTime = target;
      state.currentTime = target;
      if (Number.isFinite(hv.duration) && hv.duration > 0) state.duration = hv.duration;
      state.ended = false;
      emit();
      return target;
    },
    seekToTime(sec) {
      const target = computeSeekTarget(0, state.duration, Number(sec) || 0);
      const vdo = activeVdoVideo();
      if (vdo) {
        readVdoMetrics(vdo);
        const clamped = computeSeekTarget(0, state.duration, Number(sec) || 0);
        try { vdo.currentTime = clamped; } catch { /* ignore */ }
        state.currentTime = clamped;
        if (clamped < state.duration || !state.duration) state.ended = false;
        emit();
        return clamped;
      }
      const hv = activeHtmlVideo();
      if (!hv) return 0;
      const dur = Number.isFinite(hv.duration) && hv.duration > 0 ? hv.duration : state.duration;
      const clamped = computeSeekTarget(0, dur, Number(sec) || 0);
      hv.currentTime = clamped;
      state.currentTime = clamped;
      if (dur > 0) state.duration = dur;
      state.ended = false;
      emit();
      return clamped;
    },
    seekToRatio(ratio) {
      const clampedRatio = Math.max(0, Math.min(1, Number(ratio) || 0));
      const vdo = activeVdoVideo();
      if (vdo) readVdoMetrics(vdo);
      const hv = activeHtmlVideo();
      const dur = vdo
        ? state.duration
        : (Number.isFinite(hv?.duration) && hv.duration > 0 ? hv.duration : state.duration);
      if (!(dur > 0)) return 0;
      return this.seekToTime(dur * clampedRatio);
    }
  };
}

const OVERLAY_HIDE_DELAY_MS = 3000;

/**
 * VdoCipher iframe URL. Default hides VdoCipher's own UI (`controls=off`) because our overlay drives
 * the player through the VdoPlayer JS API. When that API is unavailable (api.js blocked by Brave
 * Shields / uBlock / a firewall, or getInstance() fails) pass `{ nativeControls: true }` so the
 * learner gets VdoCipher's built-in controls instead of a frozen poster with dead buttons.
 */
function buildVdoEmbedUrl(otp, playbackInfo, opts) {
  const nativeControls = Boolean(opts && opts.nativeControls);
  return "https://player.vdocipher.com/v2/?otp=" + encodeURIComponent(String(otp || ""))
    + "&playbackInfo=" + encodeURIComponent(String(playbackInfo || ""))
    + (nativeControls ? "" : "&controls=off")
    + "&primaryColor=4F46E5";
}

/** Learner-facing text for a failed OTP / player start (raw server text stays in ?drmdebug=1). */
function friendlyVdoErrorMessage(err) {
  const code = String(err?.code || "");
  const raw = String(err?.message || "");
  if (code === "signed_out") {
    return "Your login has expired. Please log in again to watch this lesson.";
  }
  if (code === "not_enrolled") {
    return "This lesson is part of a course you have not bought on this account. Log in with the email you used to buy it.";
  }
  if (code === "OTP_TIMEOUT") {
    return "This lesson is taking too long to start. Check your internet connection, then tap the lesson again.";
  }
  if (err?.name === "TypeError" || /Failed to fetch|NetworkError|Load failed|network|ERR_/i.test(raw)) {
    return "Couldn't reach the lesson server. Check your internet connection, then tap the lesson again.";
  }
  if (/not configured|VDOCIPHER_API_SECRET/i.test(raw)) {
    return "Protected video playback is temporarily unavailable. Please try again in a few minutes or contact support.";
  }
  if (/Invalid video id|not found|does not exist/i.test(raw)) {
    return "This lesson's video could not be found. Please contact support.";
  }
  return "This protected lesson could not start. Refresh the page and try again — if it keeps happening, contact support.";
}

function createOverlayVisibilityController({
  delayMs = OVERLAY_HIDE_DELAY_MS,
  isPlaying = () => false,
  isScrubbing = () => false,
  onVisibilityChange = () => {},
  schedule = (fn, ms) => setTimeout(fn, ms),
  cancel = (id) => clearTimeout(id)
} = {}) {
  let visible = true;
  let timer = null;
  let lastPlaying = Boolean(isPlaying());

  const clearHideTimer = () => {
    if (timer != null) {
      cancel(timer);
      timer = null;
    }
  };
  const setVis = (next) => {
    const b = Boolean(next);
    if (visible !== b) {
      visible = b;
      onVisibilityChange(visible);
    }
  };
  const armHideTimer = () => {
    clearHideTimer();
    if (!visible || !isPlaying() || isScrubbing()) return;
    timer = schedule(() => {
      timer = null;
      if (isPlaying() && !isScrubbing()) setVis(false);
    }, delayMs);
  };

  return {
    isVisible() {
      return visible;
    },
    show(autoHideIfPlaying = true) {
      setVis(true);
      if (autoHideIfPlaying) armHideTimer();
      else clearHideTimer();
    },
    hide(force = false) {
      clearHideTimer();
      if (!force && (!isPlaying() || isScrubbing())) return;
      setVis(false);
    },
    toggleOnBackdropTap() {
      if (!visible) {
        this.show(true);
        return true;
      }
      if (isPlaying() && !isScrubbing()) {
        this.hide(true);
        return false;
      }
      this.show(false);
      return true;
    },
    onControlInteract() {
      this.show(true);
    },
    onPlaybackChange(playing) {
      const nowPlaying = Boolean(playing);
      if (nowPlaying) {
        if (visible && timer == null) armHideTimer();
      } else if (lastPlaying) {
        this.show(false);
      }
      lastPlaying = nowPlaying;
    },
    onScrubChange(scrubbing) {
      if (scrubbing) {
        clearHideTimer();
        setVis(true);
      } else if (visible) {
        armHideTimer();
      }
    },
    destroy() {
      clearHideTimer();
    }
  };
}

function buildVideoOverlayHTML() {
  return `<div class="vdo-overlay is-visible" id="vdoOverlay" role="region" aria-label="Video player controls">
    <div class="vdo-ov-scrim" aria-hidden="true"></div>
    <div class="vdo-ov-top">
      <span class="vdo-ov-pill" id="ctrlLessonPos"></span>
    </div>
    <div class="vdo-ov-center">
      <button type="button" class="vdo-ov-btn" id="ctrlPrevLesson" data-ctrl="prev-lesson" aria-label="Previous video" title="Previous video (Shift+P)">${ytIcon("prevLesson")}</button>
      <button type="button" class="vdo-ov-btn" id="ctrlBack10" data-ctrl="back-10" aria-label="Rewind 10 seconds" title="Back 10 seconds (J)">${ytIcon("back10")}</button>
      <button type="button" class="vdo-ov-btn vdo-ov-btn-play" id="ctrlPlayPause" data-ctrl="play-pause" aria-label="Play" aria-pressed="false" title="Play / Pause (K)"><span id="ctrlPlayIco">${ytIcon("play")}</span></button>
      <button type="button" class="vdo-ov-btn" id="ctrlFwd10" data-ctrl="fwd-10" aria-label="Forward 10 seconds" title="Forward 10 seconds (L)">${ytIcon("fwd10")}</button>
      <button type="button" class="vdo-ov-btn" id="ctrlNextLesson" data-ctrl="next-lesson" aria-label="Next video" title="Next video (Shift+N)">${ytIcon("nextLesson")}</button>
    </div>
    <div class="vdo-ov-bottom">
      <div class="vdo-seek-track" id="vdoSeekTrack" role="slider" aria-label="Seek video" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0" tabindex="0">
        <div class="vdo-seek-rail">
          <div class="vdo-seek-fill" id="vdoSeekFill"></div>
          <div class="vdo-seek-thumb" id="vdoSeekThumb"></div>
        </div>
      </div>
      <div class="vdo-ov-meta">
        <span class="vdo-ov-time" id="ctrlTime">0:00 / 0:00</span>
        <button type="button" class="vdo-ov-fs" id="ctrlFullscreen" data-ctrl="fullscreen" aria-label="Full screen" title="Full screen (F)">${ytIcon("fs")}</button>
      </div>
    </div>
  </div>`;
}

function shieldId() {
  const u = getUser();
  const raw = `${u?.email || "guest"}|${navigator.userAgent}|${screen.width}x${screen.height}|${Date.now().toString().slice(0, 8)}`;
  let h = 0;
  for (let i = 0; i < raw.length; i++) h = (h * 31 + raw.charCodeAt(i)) >>> 0;
  return "TS-" + h.toString(16).toUpperCase();
}

function canAccess(course) {
  const u = getUser();
  if (!u) return false;
  if (typeof staffCoursePreview === "function" && staffCoursePreview() === "owned") return true;
  return isEnrolled(course.id);
}

function fmt(t) {
  if (!t || !isFinite(t)) return "0:00";
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const s = Math.floor(t % 60).toString().padStart(2, "0");
  if (h) return `${h}:${String(m).padStart(2, "0")}:${s}`;
  return `${m}:${s}`;
}

function ytIcon(name) {
  const icons = {
    play: `<svg viewBox="0 0 36 36" aria-hidden="true"><path fill="currentColor" d="M 11 8 L 11 28 L 28 18 Z"/></svg>`,
    pause: `<svg viewBox="0 0 36 36" aria-hidden="true"><path fill="currentColor" d="M12 10h4.5v16H12zm7.5 0H24v16h-4.5z"/></svg>`,
    replay: `<svg viewBox="0 0 36 36" aria-hidden="true"><path fill="currentColor" d="M18 8a10 10 0 1 0 9.5 13h-2.1A8 8 0 1 1 18 10V6l6 5-6 5v-4z"/></svg>`,
    prevLesson: `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M6 6h2v12H6zm3.5 6 8.5 6V6z"/></svg>`,
    nextLesson: `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M6 18l8.5-6L6 6zm10-12h2v12h-2z"/></svg>`,
    back10: `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M11.99 5V1l-5 5 5 5V7c3.31 0 6 2.69 6 6s-2.69 6-6 6-6-2.69-6-6h-2c0 4.42 3.58 8 8 8s8-3.58 8-8-3.58-8-8-8z"/><text x="12" y="15.8" text-anchor="middle" font-size="6.8" font-weight="800" fill="currentColor" font-family="system-ui,sans-serif">10</text></svg>`,
    fwd10: `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12.01 5V1l5 5-5 5V7c-3.31 0-6 2.69-6 6s2.69 6 6 6 6-2.69 6-6h2c0 4.42-3.58 8-8 8s-8-3.58-8-8 3.58-8 8-8z"/><text x="12" y="15.8" text-anchor="middle" font-size="6.8" font-weight="800" fill="currentColor" font-family="system-ui,sans-serif">10</text></svg>`,
    next: `<svg viewBox="0 0 36 36" aria-hidden="true"><path fill="currentColor" d="M10 10v16l11-8zm13 0h3v16h-3z"/></svg>`,
    vol: `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M3 9v6h4l5 5V4L7 9H3zm13.5 3A4.5 4.5 0 0 0 14 7.97v8.05c1.48-.73 2.5-2.24 2.5-4.02zM14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77z"/></svg>`,
    volLow: `<svg viewBox="0 0 36 36" aria-hidden="true"><path fill="currentColor" d="M8 14h5.2L20 9v18l-6.8-5H8zm14.2-3.2c1.9 1.7 3 4.1 3 7.2s-1.1 5.5-3 7.2v-2.5c1.2-1.3 1.9-3 1.9-4.7s-.7-3.4-1.9-4.7z"/></svg>`,
    mute: `<svg viewBox="0 0 36 36" aria-hidden="true"><path fill="currentColor" d="M8 14h5.2L20 9v6.2L8.6 18.8zm12 13-2.4-2.4 2.4-2.4zm7.3-16.1 1.4 1.4-16 16-1.4-1.4z"/></svg>`,
    cc: `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M19 4H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2zm-8 11H9.5v-.5h-2v3h2V17H11v1c0 .55-.45 1-1 1H7c-.55 0-1-.45-1-1v-4c0-.55.45-1 1-1h3c.55 0 1 .45 1 1v1zm7 0h-1.5v-.5h-2v3h2V17H18v1c0 .55-.45 1-1 1h-3c-.55 0-1-.45-1-1v-4c0-.55.45-1 1-1h3c.55 0 1 .45 1 1v1z"/></svg>`,
    gear: `<svg viewBox="0 0 36 36" aria-hidden="true"><path fill="currentColor" d="M18 13.5A4.5 4.5 0 1 1 13.5 18 4.5 4.5 0 0 1 18 13.5zm9.2 3.1-1.8-.3a7.6 7.6 0 0 0-.7-1.7l1.1-1.5-1.8-1.8-1.5 1.1a7.6 7.6 0 0 0-1.7-.7l-.3-1.8h-2.6l-.3 1.8a7.6 7.6 0 0 0-1.7.7l-1.5-1.1-1.8 1.8 1.1 1.5a7.6 7.6 0 0 0-.7 1.7l-1.8.3v2.6l1.8.3a7.6 7.6 0 0 0 .7 1.7l-1.1 1.5 1.8 1.8 1.5-1.1a7.6 7.6 0 0 0 1.7.7l.3 1.8h2.6l.3-1.8a7.6 7.6 0 0 0 1.7-.7l1.5 1.1 1.8-1.8-1.1-1.5a7.6 7.6 0 0 0 .7-1.7l1.8-.3z"/></svg>`,
    mini: `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M19 7H5v10h14V7zm-2 8h-6v-4h6v4z"/></svg>`,
    theater: `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M19 6H5c-1.1 0-2 .9-2 2v8c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V8c0-1.1-.9-2-2-2z"/></svg>`,
    theaterOff: `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M19 6H5c-1.1 0-2 .9-2 2v8c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V8c0-1.1-.9-2-2-2z"/></svg>`,
    fs: `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M7 14H5v5h5v-2H7v-3zm12 0h-2v3h-3v2h5v-5zM7 10h2V7h3V5H5v5h2zm12-5h-5v2h3v3h2V5z"/></svg>`,
    fsExit: `<svg viewBox="0 0 36 36" aria-hidden="true"><path fill="currentColor" d="M14 10h-2v5H7v2h7zm8 0h2v5h5v2h-7zm-8 16h-2v-5H7v-2h7zm8 0h2v-5h5v-2h-7z"/></svg>`,
    back: `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M15.4 7.4 14 6l-6 6 6 6 1.4-1.4L10.8 12z"/></svg>`,
    check: `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M9.8 16.6 5.5 12.3l1.4-1.4 2.9 2.9 7.3-7.3 1.4 1.4z"/></svg>`,
    skipBack: `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M11.4 12 18 7v10zm-7.4 0 6.6-5v10z"/></svg>`,
    skipFwd: `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M6 7v10l6.6-5zm7.4 0v10L20 12z"/></svg>`
  };
  return icons[name] || "";
}

function renderLearnPage() {
  const root = document.getElementById("learnRoot");
  if (!root) return;
  let framed = false;
  try { framed = window.top !== window.self; } catch { framed = true; }
  if (framed) {
    // Anti-framing stays (nothing playable or clickable is left in the framed copy), but instead of a
    // silent blank page (and `replaceChildren`, which throws on Safari < 14 / Chrome < 86) the learner
    // gets one way out: open the classroom as a normal top-level page.
    const href = String(location.href || "/");
    document.body.innerHTML = `<div class="cr-lock" style="margin:40px auto;max-width:28rem"><h3>Open Bizgarh directly</h3><p>Lessons can't play inside another site or app frame.</p><a class="btn btn-orange" href="${escapeHtml(href)}" target="_top" rel="noopener" style="margin-top:14px">Open classroom</a></div>`;
    return;
  }
  const onCoursePage = Boolean(document.getElementById("courseDetail"));
  const id = new URLSearchParams(location.search).get("id");
  const c = allCourses().find((x) => x.id === id) || allCourses()[0];
  if (!onCoursePage) document.title = `${c.title} | Classroom`;

  if (!getUser()) {
    if (onCoursePage) return;
    root.innerHTML = `<div class="cr-lock"><h3>Login required</h3><p>This classroom is locked to your Bizgarh account.</p><button class="btn btn-orange" data-open="signupModal" style="margin-top:14px">Start learning</button></div>`;
    return;
  }
  if (!canAccess(c)) {
    if (onCoursePage) return;
    location.replace(`/course?id=${c.id}`);
    return;
  }

  if (onCoursePage) root.classList.add("drm-lock");
  else document.body.classList.add("drm-lock");
  const user = getUser();
  const sid = shieldId();
  const mark = `${user.name} · ${user.email} · ${sid}`;
  const LESSONS = lessonsFor(c.id);
  if (!LESSONS.length) {
    root.innerHTML = `<div class="cr-lock"><h3>No lessons yet</h3><p>This classroom has no published lessons to play.</p></div>`;
    return;
  }

  root.innerHTML = `
    <div class="learn-wrap${onCoursePage ? " is-player-only" : ""}">
      <section>
        <div class="player-shell show-ui" id="drmStage">
          <div class="yt-top" id="playerTop">
            <span class="drm-chip" id="drmChip">Protected</span>
            <span class="yt-fs-title" id="ytFsTitle">${escapeHtml(LESSONS[0].t)}</span>
          </div>
          <video id="drmVideo" playsinline preload="auto" disablePictureInPicture controlsList="nodownload noremoteplayback nofullscreen"></video>
          <iframe id="vdoFrame" class="vdo-frame" hidden title="Protected lesson" allow="encrypted-media; autoplay; fullscreen" allowfullscreen webkitallowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>
          <canvas class="drm-canvas" id="drmCanvas"></canvas>
          <div class="drm-error" id="drmError" hidden></div>
          <div class="player-load" id="playerLoad">${window.BizgarhLoader ? window.BizgarhLoader.html("bg-loader--md") : '<span class="bg-loader bg-loader--md" aria-hidden="true"></span>'}</div>
          <div class="drm-blackout" id="drmBlackout">
            <div>
              <h2>Playback paused</h2>
              <p>Return to this tab to continue.</p>
            </div>
          </div>
          <div class="yt-skip-side left" id="skipLeft"><div class="yt-skip-ring">${ytIcon("skipBack")}<b id="skipLeftN">10</b> seconds</div></div>
          <div class="yt-skip-side right" id="skipRight"><div class="yt-skip-ring">${ytIcon("skipFwd")}<b id="skipRightN">10</b> seconds</div></div>
          <button type="button" class="yt-bezel" id="ytBezel" aria-hidden="true">${ytIcon("play")}</button>
          <button type="button" class="yt-bigplay" id="ytBigPlay" aria-label="Play">${ytIcon("play")}</button>
          <div class="yt-cue" id="ytCue"></div>
          <div class="yt-end" id="endCard" hidden></div>
          <div class="player-ui" id="playerUi">
            <div class="yt-bar" id="seekWrap">
              <div class="yt-tip" id="seekTip">0:00</div>
              <div class="yt-track">
                <div class="yt-buf" id="bufBar"></div>
                <div class="yt-hover" id="hoverBar"></div>
                <div class="yt-played" id="playBar"></div>
                <div class="yt-chapters" id="chapters"></div>
                <i class="yt-knob" id="seekKnob"></i>
              </div>
            </div>
            <div class="player-row">
              <div class="yt-left">
                <button type="button" id="playBtn" class="yt-btn" data-tip="Play (k)" aria-label="Play">${ytIcon("play")}</button>
                <button type="button" id="nextBtn" class="yt-btn" data-tip="Next lesson (Shift+N)" aria-label="Next lesson">${ytIcon("next")}</button>
                <div class="yt-vol">
                  <button type="button" id="muteBtn" class="yt-btn" data-tip="Mute (m)" aria-label="Mute">${ytIcon("vol")}</button>
                  <div class="yt-vol-rail">
                    <input type="range" id="vol" min="0" max="1" step="0.01" value="1" aria-label="Volume">
                  </div>
                </div>
                <button type="button" id="timeLabel" class="yt-time" data-tip="Remaining time">0:00 / 0:00</button>
              </div>
              <div class="yt-right">
                <div class="yt-gear-wrap">
                  <button type="button" id="gearBtn" class="yt-btn" data-tip="Settings" aria-label="Settings">${ytIcon("gear")}</button>
                  <div class="yt-menu" id="settingsMenu" hidden>
                    <button type="button" data-menu="speed">Playback speed <span><b id="speedNow">Normal</b> ›</span></button>
                    <button type="button" data-menu="quality">Quality <span><b id="qualNow">Auto</b> ›</span></button>
                    <button type="button" data-menu="help">Keyboard shortcuts</button>
                  </div>
                  <div class="yt-menu" id="speedMenu" hidden></div>
                  <div class="yt-menu" id="qualMenu" hidden></div>
                </div>
                <button type="button" id="theaterBtn" class="yt-btn yt-desktop" data-tip="Theater mode (t)" aria-label="Theater mode">${ytIcon("theater")}</button>
                <button type="button" id="fsBtn" class="yt-btn" data-tip="Full screen (f)" aria-label="Full screen">${ytIcon("fs")}</button>
              </div>
            </div>
          </div>
          <div class="yt-tooltip" id="ytTip" hidden></div>
        </div>
        <div class="yt-keys" id="ytKeys" hidden>
          <div class="yt-keys-card">
            <h3>Keyboard shortcuts</h3>
            <ul>
              <li><b>k</b> / Space — Play / pause</li>
              <li><b>j</b> / <b>l</b> — Back / forward 10s</li>
              <li><b>←</b> / <b>→</b> — Back / forward 5s</li>
              <li><b>m</b> Mute · <b>f</b> Full screen · <b>t</b> Theater</li>
              <li><b>0–9</b> Seek · <b>&lt;</b> <b>&gt;</b> Speed</li>
              <li><b>Shift+N</b> Next · <b>Shift+P</b> Previous</li>
            </ul>
            <button type="button" class="btn btn-primary" id="keysClose">Got it</button>
          </div>
          ${buildVideoOverlayHTML()}
        </div>
        ${onCoursePage ? `<h2 class="cr-lesson-title" id="lessonTitle">${escapeHtml(LESSONS[0].t)}</h2>` : `<h1 class="cr-lesson-title" id="lessonTitle">${escapeHtml(LESSONS[0].t)}</h1>`}
        <div class="cr-study-bar" id="lessonMaterialsBar" hidden></div>
        <p class="muted" style="margin-top:6px">${c.title} · ${c.instructor}</p>
        ${onCoursePage ? `<p class="cr-note">Watermarked to <strong>${escapeHtml(user.email)}</strong>. Recording or sharing is a license breach.</p>` : ""}
      </section>
      ${onCoursePage ? "" : `<aside>
        <h3 style="margin-bottom:12px">${escapeHtml(c.title)}</h3>
        <div class="cr-list" id="lessonList"></div>
        <p class="cr-note">Watermarked to <strong>${escapeHtml(user.email)}</strong>. Recording or sharing is a license breach.</p>
      </aside>`}
    </div>`;

  const syllabusSections = typeof curriculumFromLessons === "function" ? curriculumFromLessons(c) : [];
  const list = document.getElementById("lessonList");
  if (list) {
    list.innerHTML = LESSONS.map((l, i) => {
      const mats = studyMaterialsForLesson(LESSONS, syllabusSections, i);
      const pdfPill = mats.length && isPlayableVideoLesson(l)
        ? ` <span class="cr-item-pdf-pill">PDF Study Material</span>`
        : "";
      return `
    <button class="cr-item${i === 0 ? " active" : ""}" data-lesson="${i}">
      <span class="cr-num">${String(i + 1).padStart(2, "0")}</span>
      <span class="cr-item-body"><strong>${escapeHtml(l.t)}${pdfPill}</strong><small>${escapeHtml(l.dur)} · ${l.drm === false ? "open play" : (l.vdoId ? "DRM protected" : "encrypted")}</small></span>
    </button>`;
    }).join("");
  }

  const video = document.getElementById("drmVideo");
  let vdoFrame = document.getElementById("vdoFrame");
  const drmChip = document.getElementById("drmChip");
  const drmError = document.getElementById("drmError");
  const canvas = document.getElementById("drmCanvas");
  const ctx = canvas.getContext("2d", { alpha: true });
  const playBtn = document.getElementById("playBtn");
  const vol = document.getElementById("vol");
  const timeLabel = document.getElementById("timeLabel");
  const blackout = document.getElementById("drmBlackout");
  const loadEl = document.getElementById("playerLoad");
  const stage = document.getElementById("drmStage");
  stage?.classList.add("has-vdo-overlay");
  const titleEl = document.getElementById("lessonTitle");
  const lessonMaterialsBar = document.getElementById("lessonMaterialsBar");
  const vdoOverlay = document.getElementById("vdoOverlay");
  const ctrlPrevLesson = document.getElementById("ctrlPrevLesson");
  const ctrlBack10 = document.getElementById("ctrlBack10");
  const ctrlPlayPause = document.getElementById("ctrlPlayPause");
  const ctrlPlayIco = document.getElementById("ctrlPlayIco");
  const ctrlFwd10 = document.getElementById("ctrlFwd10");
  const ctrlNextLesson = document.getElementById("ctrlNextLesson");
  const ctrlLessonPos = document.getElementById("ctrlLessonPos");
  const ctrlTime = document.getElementById("ctrlTime");
  const ctrlFullscreen = document.getElementById("ctrlFullscreen");
  const vdoSeekTrack = document.getElementById("vdoSeekTrack");
  const vdoSeekFill = document.getElementById("vdoSeekFill");
  const vdoSeekThumb = document.getElementById("vdoSeekThumb");
  const seekWrap = document.getElementById("seekWrap");
  const bufBar = document.getElementById("bufBar");
  const playBar = document.getElementById("playBar");
  const hoverBar = document.getElementById("hoverBar");
  const seekKnob = document.getElementById("seekKnob");
  const seekTip = document.getElementById("seekTip");
  const muteBtn = document.getElementById("muteBtn");
  const bigPlay = document.getElementById("ytBigPlay");
  const bezel = document.getElementById("ytBezel");
  const endCard = document.getElementById("endCard");
  const wrap = root.querySelector(".learn-wrap");
  if (window.__drmTeardown) window.__drmTeardown();
  const drmCtl = new AbortController();
  window.__drmCtl = drmCtl;
  const drmSig = { signal: drmCtl.signal };
  const videoSequence = buildOrderedVideoSequence(LESSONS, syllabusSections);
  let activeStudyMaterials = [];
  let barStudyMaterials = [];
  let currentLesson = 0;
  let blobUrl = "";
  let wx = 48;
  let wy = 72;
  let painting = true;
  let wmTimer = 0;
  let waitTimer = 0;
  let vdoWatch = 0;
  let vdoLoadSeq = 0;
  let activeVdoPlayer = null;
  let stageResizeObs = null;
  let overlayScrubbing = false;
  let pseudoFsActive = false;
  let overlayCtl = null;
  let vdoIframeUnlocked = false;
  let vdoHasRenderedFrame = false;
  // True when the VdoPlayer API is unavailable and the iframe shows VdoCipher's own controls.
  let vdoNativeControls = false;
  // VdoCipher OTPs are issued with ttl 600s and playback must START inside that window; a learner who
  // opens the page and presses play 10+ minutes later would otherwise hit an expired-OTP error.
  let otpIssuedAt = 0;
  let otpRefreshTimer = 0;
  // Set once the learner taps the player (iframe focus or our overlay); after that we never auto-reload.
  let vdoTouched = false;
  window.__drmTeardown = () => {
    painting = false;
    vdoLoadSeq++;
    activeVdoPlayer = null;
    clearInterval(wmTimer);
    clearTimeout(otpRefreshTimer);
    clearTimeout(waitTimer);
    clearInterval(vdoWatch);
    try { overlayCtl?.destroy(); } catch { /* ignore */ }
    try { stageResizeObs?.disconnect(); } catch { /* ignore */ }
    stageResizeObs = null;
    document.documentElement.classList.remove("vdo-pseudo-fs-lock", "sm-modal-open");
    stage?.classList.remove("is-pseudo-fs");
    const host = document.getElementById("vdoPortal");
    if (host) host.classList.remove("is-pseudo-fs", "is-fs");
    try { document.getElementById("studyMaterialModal")?.remove(); } catch { /* ignore */ }
    clearVdo();
    drmCtl.abort();
  };
  let uiTimer;
  let remainTime = false;
  let clickTimer = 0;
  let rate = Number(localStorage.getItem("tradeshalaPlaybackRate") || 1) || 1;
  let lastVol = 1;
  let quality = localStorage.getItem("tradeshalaQuality") || "auto";
  let skipLeftAmt = 0;
  let skipRightAmt = 0;
  let skipReset;
  let ended = false;

  video.controls = false;
  video.playsInline = true;
  video.preload = "auto";
  video.disablePictureInPicture = true;
  if (video.disableRemotePlayback !== undefined) video.disableRemotePlayback = true;

  const RATES = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];
  document.getElementById("speedMenu").innerHTML =
    `<button type="button" data-back="1">${ytIcon("back")} Playback speed</button>` +
    RATES.map((r) => `<button type="button" data-rate="${r}"><span>${r === 1 ? "Normal" : r}</span></button>`).join("");
  document.getElementById("qualMenu").innerHTML =
    `<button type="button" data-back="1">${ytIcon("back")} Quality</button>` +
    [["auto", "Auto"], ["1080", "1080p"], ["720", "720p"], ["480", "480p"], ["360", "360p"]].map(
      ([v, lab]) => `<button type="button" data-qual="${v}"><span>${lab}</span></button>`
    ).join("");

  function paint() {
    if (!painting || !canvas.width) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.font = `700 ${Math.round(canvas.width / 48)}px Roboto, Nunito, sans-serif`;
    ctx.fillStyle = "rgba(255,255,255,0.18)";
    ctx.fillText(mark, wx, wy);
    ctx.fillStyle = "rgba(255,255,255,0.1)";
    ctx.fillText(user.email, canvas.width * 0.08, canvas.height * 0.88);
    ctx.fillText(sid, canvas.width * 0.55, canvas.height * 0.18);
  }
  function sizeCanvas() {
    sizeVdoShell();
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(1.25, window.devicePixelRatio || 1);
    const w = Math.max(1, Math.floor(rect.width * dpr));
    const h = Math.max(1, Math.floor(rect.height * dpr));
    if (canvas.width === w && canvas.height === h) return;
    canvas.width = w;
    canvas.height = h;
    paint();
  }
  sizeCanvas();
  window.addEventListener("resize", sizeCanvas, drmSig);
  wmTimer = setInterval(() => {
    wx = 20 + Math.random() * (canvas.width * 0.5);
    wy = 40 + Math.random() * (canvas.height * 0.65);
    paint();
  }, 2800);

  function flashBezel(kind) {
    bezel.innerHTML = ytIcon(kind);
    bezel.classList.remove("go");
    void bezel.offsetWidth;
    bezel.classList.add("go");
  }
  function setPlaying(on) {
    playBtn.innerHTML = ytIcon(on ? "pause" : ended ? "replay" : "play");
    playBtn.dataset.tip = on ? "Pause (k)" : ended ? "Replay" : "Play (k)";
    playBtn.setAttribute("aria-label", on ? "Pause" : "Play");
    bigPlay.classList.toggle("show", !on && !ended);
    if (on) endCard.hidden = true;
  }
  function showUi(ms = 3000) {
    stage.classList.add("show-ui");
    clearTimeout(uiTimer);
    if (video.paused) return;
    uiTimer = setTimeout(() => {
      if (!video.paused && !document.querySelector(".yt-menu:not([hidden])")) {
        stage.classList.remove("show-ui");
      }
    }, ms);
  }
  function speedLabel(v) {
    return Number(v) === 1 ? "Normal" : String(v);
  }
  function setRate(v) {
    rate = Number(v) || 1;
    video.playbackRate = rate;
    localStorage.setItem("tradeshalaPlaybackRate", String(rate));
    document.getElementById("speedNow").textContent = speedLabel(rate);
    document.querySelectorAll("#speedMenu [data-rate]").forEach((b) => {
      b.classList.toggle("on", Number(b.dataset.rate) === rate);
      b.querySelectorAll("svg").forEach((s) => s.remove());
      if (Number(b.dataset.rate) === rate) b.querySelector("span")?.insertAdjacentHTML("afterbegin", ytIcon("check"));
    });
  }
  function volIcon() {
    if (video.muted || video.volume === 0) return ytIcon("mute");
    if (video.volume < 0.5) return ytIcon("volLow");
    return ytIcon("vol");
  }
  function syncVolume() {
    muteBtn.innerHTML = volIcon();
    muteBtn.dataset.tip = video.muted || video.volume === 0 ? "Unmute (m)" : "Mute (m)";
    vol.value = String(video.muted ? 0 : video.volume);
    vol.style.setProperty("--vol", `${(video.muted ? 0 : video.volume) * 100}%`);
  }
  function togglePlay() {
    if (ended) {
      ended = false;
      video.currentTime = 0;
      video.play();
      return;
    }
    if (video.paused) video.play();
    else video.pause();
  }
  function showSkip(dir, total) {
    const el = document.getElementById(dir === -1 ? "skipLeft" : "skipRight");
    const n = document.getElementById(dir === -1 ? "skipLeftN" : "skipRightN");
    n.textContent = String(total);
    el.classList.remove("go");
    void el.offsetWidth;
    el.classList.add("go");
  }
  function skip(sec) {
    if (!video.duration) return;
    video.currentTime = Math.max(0, Math.min(video.duration, video.currentTime + sec));
    const amt = Math.abs(Math.round(sec)) || 10;
    if (sec < 0) {
      skipLeftAmt += amt;
      skipRightAmt = 0;
      showSkip(-1, skipLeftAmt);
    } else {
      skipRightAmt += amt;
      skipLeftAmt = 0;
      showSkip(1, skipRightAmt);
    }
    clearTimeout(skipReset);
    skipReset = setTimeout(() => { skipLeftAmt = 0; skipRightAmt = 0; }, 900);
    showUi();
  }
  function seekTo(ratio) {
    if (!video.duration) return;
    ended = false;
    video.currentTime = Math.max(0, Math.min(1, ratio)) * video.duration;
  }
  function ratioFromEvent(e) {
    const r = seekWrap.querySelector(".yt-track").getBoundingClientRect();
    return Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
  }
  function updateBars() {
    const d = video.duration || 0;
    const t = video.currentTime || 0;
    const p = d ? (t / d) * 100 : 0;
    playBar.style.width = p + "%";
    seekKnob.style.left = p + "%";
    let buf = 0;
    try {
      if (video.buffered.length) buf = (video.buffered.end(video.buffered.length - 1) / d) * 100;
    } catch { buf = 0; }
    bufBar.style.width = (d ? buf : 0) + "%";
    timeLabel.textContent = remainTime && d
      ? `-${fmt(Math.max(0, d - t))} / ${fmt(d)}`
      : `${fmt(t)} / ${fmt(d)}`;
    const hasMats = studyMaterialsForLesson(LESSONS, syllabusSections, currentLesson).length > 0;
    const nextVideoIdx = getAdjacentLessonIndex(videoSequence, currentLesson, 1);
    if (!hasMats && d && d >= 25 && d - t <= 8 && nextVideoIdx >= 0 && !video.paused) {
      endCard.hidden = false;
      const endTitleEl = document.getElementById("endTitle");
      if (endTitleEl && LESSONS[nextVideoIdx]) endTitleEl.textContent = LESSONS[nextVideoIdx].t;
    } else if (!ended) endCard.hidden = true;
  }
  function applyQuality() {
    const h = video.videoHeight || 720;
    const label = quality === "auto" ? `Auto ${h}p` : quality + "p";
    document.getElementById("qualNow").textContent = label;
    document.querySelectorAll("#qualMenu [data-qual]").forEach((b) => {
      b.classList.toggle("on", b.dataset.qual === quality);
      b.querySelectorAll("svg").forEach((s) => s.remove());
      if (b.dataset.qual === quality) b.querySelector("span")?.insertAdjacentHTML("afterbegin", ytIcon("check"));
    });
    localStorage.setItem("tradeshalaQuality", quality);
  }
  function paintChapters() {
    const host = document.getElementById("chapters");
    if (!host) return;
    host.innerHTML = [0.2, 0.45, 0.72].map((m) => `<i style="left:${m * 100}%"></i>`).join("");
  }
  function closeMenus() {
    ["settingsMenu", "speedMenu", "qualMenu"].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.hidden = true;
    });
  }
  function typeInField(e) {
    return e.target.closest("input, textarea, select, [contenteditable]");
  }

  function ensureVdoPortal() {
    let host = document.getElementById("vdoPortal");
    if (!host) {
      host = document.createElement("div");
      host.id = "vdoPortal";
      host.className = "vdo-portal";
      host.hidden = true;
      host.innerHTML = `<img id="vdoPoster" class="vdo-poster" alt="" aria-hidden="true" hidden><span class="vdo-corner tl"></span><span class="vdo-corner tr"></span><span class="vdo-corner bl"></span><span class="vdo-corner br"></span>`;
      document.body.appendChild(host);
    }
    return host;
  }
  function setVdoPreplay(on) {
    vdoIframeUnlocked = !on;
    if (!vdoOverlay) return;
    vdoOverlay.classList.toggle("is-preplay", Boolean(on) && stage.classList.contains("is-vdo"));
  }
  function showVdoPoster(url) {
    const img = document.getElementById("vdoPoster");
    if (!img) return;
    if (!url || vdoHasRenderedFrame) {
      img.hidden = true;
      return;
    }
    img.src = url;
    img.hidden = false;
  }
  function hideVdoPoster() {
    const img = document.getElementById("vdoPoster");
    if (img) img.hidden = true;
  }
  function resetVdoPoster() {
    vdoHasRenderedFrame = false;
    const img = document.getElementById("vdoPoster");
    if (!img) return;
    img.hidden = true;
    img.removeAttribute("src");
  }
  function placeVdoPortal() {
    const host = document.getElementById("vdoPortal");
    if (!host || host.hidden || !stage.classList.contains("is-vdo")) return;
    const nativeFs = document.fullscreenElement === host || document.fullscreenElement === stage
      || document.webkitFullscreenElement === host || document.webkitFullscreenElement === stage;
    const fs = nativeFs || pseudoFsActive;
    host.classList.toggle("is-fs", nativeFs);
    host.classList.toggle("is-pseudo-fs", !nativeFs && pseudoFsActive);
    if (fs) {
      host.style.left = "0";
      host.style.top = "0";
      host.style.width = "100vw";
      host.style.height = "100vh";
      return;
    }
    const r = stage.getBoundingClientRect();
    const w = Math.max(1, Math.round(r.width));
    const h = Math.max(1, Math.round(r.height || (w * 9) / 16));
    host.style.left = Math.round(r.left) + "px";
    host.style.top = Math.round(r.top) + "px";
    host.style.width = w + "px";
    host.style.height = h + "px";
  }
  function sizeVdoShell() {
    if (!stage.classList.contains("is-vdo")) return;
    const w = stage.getBoundingClientRect().width || stage.clientWidth;
    if (w > 40) stage.style.height = Math.round((w * 9) / 16) + "px";
    placeVdoPortal();
    requestAnimationFrame(placeVdoPortal);
  }
  function createFreshVdoFrame() {
    const f = document.createElement("iframe");
    f.id = "vdoFrame";
    f.className = "vdo-frame";
    f.title = "Protected lesson";
    f.setAttribute("allow", "encrypted-media; autoplay; fullscreen");
    f.setAttribute("allowfullscreen", "");
    f.setAttribute("webkitallowfullscreen", "");
    f.setAttribute("referrerpolicy", "strict-origin-when-cross-origin");
    f.hidden = false;
    return f;
  }
  function purgeVdoPortalFrames(keepFrame) {
    const host = document.getElementById("vdoPortal");
    if (!host) return;
    host.querySelectorAll("iframe.vdo-frame").forEach((el) => {
      if (keepFrame && el === keepFrame) return;
      try { el.removeAttribute("src"); } catch { /* ignore */ }
      try { el.remove(); } catch { /* ignore */ }
    });
  }
  function syncOverlayVisibility(vis) {
    if (!vdoOverlay) return;
    vdoOverlay.classList.toggle("is-visible", Boolean(vis));
    vdoOverlay.classList.toggle("is-hidden", !vis);
  }
  function attachOverlayTo(container) {
    if (!vdoOverlay || !container) return;
    if (vdoOverlay.parentElement !== container) container.appendChild(vdoOverlay);
  }
  function syncControlBar(st) {
    const prevIdx = getAdjacentLessonIndex(videoSequence, currentLesson, -1);
    const nextIdx = getAdjacentLessonIndex(videoSequence, currentLesson, 1);
    const seqPos = videoSequence.indexOf(currentLesson);
    if (ctrlPrevLesson) {
      const noPrev = prevIdx < 0;
      ctrlPrevLesson.disabled = noPrev;
      ctrlPrevLesson.setAttribute("aria-disabled", noPrev ? "true" : "false");
    }
    if (ctrlNextLesson) {
      const noNext = nextIdx < 0;
      ctrlNextLesson.disabled = noNext;
      ctrlNextLesson.setAttribute("aria-disabled", noNext ? "true" : "false");
    }
    if (ctrlLessonPos) {
      if (seqPos >= 0 && videoSequence.length > 0) {
        ctrlLessonPos.textContent = `Lesson ${seqPos + 1} / ${videoSequence.length}`;
      } else {
        ctrlLessonPos.textContent = "";
      }
    }
    const isPlaying = Boolean(st?.playing);
    const isEnded = Boolean(st?.ended);
    if (ctrlPlayPause && ctrlPlayIco) {
      ctrlPlayIco.innerHTML = ytIcon(isPlaying ? "pause" : (isEnded ? "replay" : "play"));
      ctrlPlayPause.setAttribute("aria-label", isPlaying ? "Pause" : (isEnded ? "Replay" : "Play"));
      ctrlPlayPause.setAttribute("aria-pressed", isPlaying ? "true" : "false");
    }
    const cur = Math.max(0, Number(st?.currentTime || 0));
    const dur = Math.max(0, Number(st?.duration || 0));
    const pct = dur > 0 ? Math.max(0, Math.min(100, (cur / dur) * 100)) : 0;
    if (ctrlTime) {
      ctrlTime.textContent = dur > 0 ? `${fmt(cur)} / ${fmt(dur)}` : `${fmt(cur)} / 0:00`;
    }
    if (vdoSeekFill) vdoSeekFill.style.width = pct.toFixed(2) + "%";
    if (vdoSeekThumb) vdoSeekThumb.style.left = pct.toFixed(2) + "%";
    if (vdoSeekTrack) {
      vdoSeekTrack.setAttribute("aria-valuenow", String(Math.round(pct)));
      vdoSeekTrack.setAttribute("aria-valuetext", dur > 0 ? `${fmt(cur)} of ${fmt(dur)}` : fmt(cur));
    }
  }
  const playbackBridge = createVdoPlaybackBridge({
    getPlayer: () => activeVdoPlayer,
    getVideo: () => video,
    isVdoMode: () => stage.classList.contains("is-vdo"),
    onMeta: (m) => {
      const posterUrl = pickBestVdoPosterUrl(m);
      if (posterUrl) showVdoPoster(posterUrl);
    },
    onPlayBlocked: () => {
      if (stage.classList.contains("is-vdo") && !vdoIframeUnlocked) {
        setVdoPreplay(true);
      }
      overlayCtl?.show(false);
    },
    onStateChange: (st) => {
      if (stage.classList.contains("is-vdo") && st?.playing) {
        setVdoPreplay(false);
      }
      if (st?.hasPlayed) {
        vdoHasRenderedFrame = true;
        hideVdoPoster();
      }
      syncControlBar(st);
      overlayCtl?.onPlaybackChange(Boolean(st?.playing));
    }
  });
  overlayCtl = createOverlayVisibilityController({
    delayMs: OVERLAY_HIDE_DELAY_MS,
    isPlaying: () => Boolean(playbackBridge.getState().playing),
    isScrubbing: () => overlayScrubbing,
    onVisibilityChange: syncOverlayVisibility
  });
  syncOverlayVisibility(true);

  function mountVdoPortal(badgeText, frameEl) {
    const targetFrame = frameEl || vdoFrame;
    if (!targetFrame) return;
    const host = ensureVdoPortal();
    // Always purge any stale iframe so #vdoPortal can never stack two DRM iframes on top of each other.
    purgeVdoPortalFrames(targetFrame);
    if (targetFrame.parentElement !== host) host.appendChild(targetFrame);
    attachOverlayTo(host);
    let badge = host.querySelector(".vdo-drm-badge");
    if (!badge) {
      badge = document.createElement("span");
      badge.className = "vdo-drm-badge";
      host.appendChild(badge);
    }
    badge.textContent = badgeText || drmBadgeLabel(drmState);
    targetFrame.hidden = false;
    targetFrame.removeAttribute("hidden");
    host.hidden = false;
    host.removeAttribute("hidden");
    host.style.visibility = "";
    host.style.pointerEvents = "";
    document.documentElement.classList.add("drm-vdo");
    placeVdoPortal();
  }
  function unmountVdoPortal() {
    purgeVdoPortalFrames(null);
    attachOverlayTo(stage);
    const host = document.getElementById("vdoPortal");
    if (host) {
      host.classList.remove("is-pseudo-fs", "is-fs");
      host.hidden = true;
    }
    document.documentElement.classList.remove("drm-vdo");
  }
  const DRM_DEBUG = new URLSearchParams(location.search).get("drmdebug") === "1";
  let drmState = { ok: false, system: "none", level: "checking…", hardware: false, inApp: false };
  let lastDebugInfo = { mode: "none", title: "", vdoId: "", drm: true, mounted: false };
  function openLessonInSystemBrowser() {
    const target = systemBrowserUrl(location, navigator.userAgent || "", navigator.maxTouchPoints || 0);
    if (target.kind === "navigate") {
      location.href = target.url;
      return;
    }
    window.open(target.url, "_blank", "noopener,noreferrer");
  }
  function paintDrmDebug(info) {
    if (!DRM_DEBUG) return;
    let box = document.getElementById("drmDebug");
    if (!box) {
      box = document.createElement("div");
      box.id = "drmDebug";
      box.className = "drm-debug";
      document.body.appendChild(box);
    }
    const ok = hasDrmSupport(drmState);
    const hw = Boolean(drmState.hardware);
    const sys = drmState.system === "fairplay" ? "FairPlay" : (drmState.system === "widevine" ? "Widevine" : "none");
    const statusLine = drmState.system === "fairplay"
      ? "Apple FairPlay — native Safari/iOS DRM."
      : (hw ? "L1 hardware — capture should go black." : (ok ? "L3 software — Chrome blackout is best-effort only." : "No CDM — open Safari (iOS) or Chrome (Android)."));
    box.innerHTML = `<b>DRM check</b>
lesson: ${escapeHtml(info.title || "")}
source: <span class="${info.mode === "vdocipher" ? "good" : "bad"}">${escapeHtml(info.mode)}</span>
vdoId: ${escapeHtml(info.vdoId || "—")}
drm flag: ${info.drm === false ? '<span class="bad">off</span>' : "on"}
iframe mounted: ${info.mounted ? '<span class="good">yes</span>' : '<span class="bad">no</span>'}
drm system: <span class="${ok ? "good" : "bad"}">${escapeHtml(sys)} (${escapeHtml(drmState.level || "checking…")})</span>
in-app webview: ${drmState.inApp ? '<span class="bad">yes</span>' : "no"}
${statusLine}`;
  }
  function reportDrmMode(info) {
    lastDebugInfo = { ...lastDebugInfo, ...info };
    paintDrmDebug(lastDebugInfo);
  }
  // Probe on boot so Chrome can initialize Widevine early; only cache positive results
  // so transient cold-start failures retry when the user opens a lesson.
  let drmProbe = null;
  function drmSupport(forceRetry) {
    if (forceRetry && !drmState.ok) drmProbe = null;
    if (!drmProbe) {
      drmProbe = probeDrmSupport({ navigator, window }).then((res) => {
        drmState = res;
        paintDrmDebug(lastDebugInfo);
        if (!res.ok) drmProbe = null;
        return res;
      });
    }
    return drmProbe;
  }
  drmSupport();

  function setVdoNativeControls(on) {
    vdoNativeControls = Boolean(on);
    if (vdoOverlay) vdoOverlay.hidden = vdoNativeControls;
    if (vdoNativeControls) setVdoPreplay(false);
  }
  function clearVdo() {
    activeVdoPlayer = null;
    clearTimeout(otpRefreshTimer);
    otpRefreshTimer = 0;
    otpIssuedAt = 0;
    vdoTouched = false;
    setVdoNativeControls(false);
    stopVdoWatch();
    playbackBridge.reset();
    resetVdoPoster();
    stage.classList.remove("is-vdo");
    setVdoPreplay(false);
    stage.style.height = "";
    unmountVdoPortal();
    if (drmChip) drmChip.textContent = "Protected";
    if (vdoFrame) {
      try { vdoFrame.removeAttribute("src"); } catch { /* ignore */ }
      vdoFrame.hidden = true;
      if (vdoFrame.parentElement) {
        try { vdoFrame.remove(); } catch { /* ignore */ }
      }
      vdoFrame = null;
    }
  }
  function showDrmError(msg) {
    if (!drmError) return;
    drmError.hidden = false;
    drmError.textContent = msg;
  }
  /** Platform-consistent fallback when DRM playback is genuinely unavailable (e.g. social in-app WebView). */
  function showDrmFallback(drmResult) {
    const inApp = Boolean(drmResult?.inApp || isRestrictedInAppBrowser(navigator.userAgent || ""));
    const copy = drmFallbackCopy({
      ua: navigator.userAgent || "",
      maxTouchPoints: navigator.maxTouchPoints || 0,
      inApp,
      brave: Boolean(navigator.brave)
    });
    if (!drmError) return copy;
    drmError.hidden = false;
    drmError.innerHTML = `<div class="drm-fallback">
      <p class="drm-fallback-title">${escapeHtml(copy.title)}</p>
      <p class="drm-fallback-msg">${escapeHtml(copy.message)}</p>
      ${copy.buttonLabel ? `<button type="button" class="btn btn-orange drm-open-browser" id="drmOpenBrowser">${escapeHtml(copy.buttonLabel)}</button>` : ""}
      ${inApp ? `<button type="button" class="btn btn-ghost drm-copy-link" data-drm-copy-link>Copy link</button>` : ""}
      ${copy.hint ? `<p class="drm-fallback-hint">${escapeHtml(copy.hint)}</p>` : ""}
    </div>`;
    drmError.querySelector("#drmOpenBrowser")?.addEventListener("click", (e) => {
      e.preventDefault();
      openLessonInSystemBrowser();
    });
    drmError.querySelector("[data-drm-copy-link]")?.addEventListener("click", (e) => {
      e.preventDefault();
      copyLessonLink(copy.targetBrowser);
    });
    return copy;
  }
  /* desk370: copy the lesson link — works even where an app blocks "Open in Safari / Chrome". */
  function copyLessonLink(browser) {
    const href = String(location.href || "");
    const done = () => toast(`Link copied — paste it in ${browser || "your browser"}`);
    const fallback = () => {
      try {
        const ta = document.createElement("textarea");
        ta.value = href;
        ta.setAttribute("readonly", "");
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        ta.remove();
        done();
      } catch {
        window.prompt("Copy this link:", href);
      }
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(href).then(done, fallback);
    } else {
      fallback();
    }
  }
  /* desk370: inside Instagram / Facebook … the lesson still tries to play; this small bar under
   * the player (never on top of it) offers Safari / Chrome in case this app's browser can't. */
  function paintInAppTip(drmResult) {
    const old = document.getElementById("drmInAppTip");
    if (!drmResult || !drmResult.ok || !drmResult.inApp) {
      if (old) old.remove();
      return;
    }
    if (old) return;
    const copy = drmFallbackCopy({
      ua: navigator.userAgent || "",
      maxTouchPoints: navigator.maxTouchPoints || 0,
      inApp: true,
      brave: false
    });
    const tip = document.createElement("div");
    tip.id = "drmInAppTip";
    tip.className = "drm-inapp-tip";
    tip.setAttribute("role", "note");
    tip.innerHTML = `<span>Video not playing? Open this page in ${escapeHtml(copy.targetBrowser)} (you may need to log in once).</span>
      <span class="drm-inapp-tip-actions">
        <button type="button" class="btn btn-orange btn-sm" data-drm-tip-open>${escapeHtml(copy.buttonLabel)}</button>
        <button type="button" class="btn btn-ghost btn-sm" data-drm-tip-copy>Copy link</button>
      </span>`;
    tip.querySelector("[data-drm-tip-open]").addEventListener("click", (e) => { e.preventDefault(); openLessonInSystemBrowser(); });
    tip.querySelector("[data-drm-tip-copy]").addEventListener("click", (e) => { e.preventDefault(); copyLessonLink(copy.targetBrowser); });
    stage.insertAdjacentElement("afterend", tip);
  }
  function hideDrmError() {
    if (drmError) {
      drmError.hidden = true;
      drmError.textContent = "";
      drmError.innerHTML = "";
    }
  }
  function hideEndCard() {
    endCard.hidden = true;
    endCard.classList.remove("is-upsell");
    if (endCard.parentElement !== stage) stage.appendChild(endCard);
    if (vdoFrame) vdoFrame.style.pointerEvents = "";
    if (vdoOverlay) vdoOverlay.hidden = vdoNativeControls;
    const host = document.getElementById("vdoPortal");
    if (host && stage.classList.contains("is-vdo")) host.style.visibility = "";
  }
  function stopVdoWatch() {
    if (vdoWatch) {
      clearInterval(vdoWatch);
      vdoWatch = 0;
    }
  }
  function paintEndCard(awarded) {
    const nextIdx = getAdjacentLessonIndex(videoSequence, currentLesson, 1);
    const hasNextLesson = nextIdx >= 0;
    endCard.hidden = false;
    if (vdoOverlay) vdoOverlay.hidden = true;
    if (vdoFrame) vdoFrame.style.pointerEvents = "none";
    const host = document.getElementById("vdoPortal");
    if (host && stage.classList.contains("is-vdo")) {
      host.style.visibility = "hidden";
      stage.appendChild(endCard);
    }
    if (awarded || !hasNextLesson) {
      const next = typeof nextCourseOffer === "function" ? nextCourseOffer(c.id) : null;
      endCard.classList.add("is-upsell");
      endCard.innerHTML = typeof courseNudgePlayerHTML === "function"
        ? courseNudgePlayerHTML(c, next, Boolean(awarded))
        : `<p>Classroom complete</p><div class="yt-end-actions">${awarded ? `<button type="button" class="yt-end-play" data-cert-download="${escapeHtml(c.id)}">Download certificate</button>` : ""}<button type="button" id="endCancel">Close</button></div>`;
      if (awarded && typeof refreshDeskReviews === "function") refreshDeskReviews("course", c.id);
      return;
    }
    endCard.classList.remove("is-upsell");
    endCard.innerHTML = `<p>Up next</p>
      <h3 id="endTitle">${escapeHtml(LESSONS[nextIdx].t)}</h3>
      <div class="yt-end-actions">
        <button type="button" class="yt-end-play" id="endPlay">Play next</button>
        <button type="button" id="endCancel">Cancel</button>
      </div>`;
  }
  function issueCertNow() {
    return typeof maybeIssueCert === "function" ? maybeIssueCert(user.email, c.id) : null;
  }
  function completeClassroom() {
    if (typeof markLessonDone === "function") {
      LESSONS.forEach((_, i) => markLessonDone(user.email, c.id, i));
    }
    return issueCertNow();
  }
  function exitFullscreenIfActive() {
    const nativeEl = document.fullscreenElement || document.webkitFullscreenElement;
    if (nativeEl) {
      const exitFn = document.exitFullscreen || document.webkitExitFullscreen;
      if (typeof exitFn === "function") {
        try { Promise.resolve(exitFn.call(document)).catch(() => {}); } catch { /* ignore */ }
      }
    }
    if (pseudoFsActive) {
      setPseudoFullscreen(false);
    }
  }
  function ensureStudyModal() {
    let modal = document.getElementById("studyMaterialModal");
    if (!modal) {
      modal = document.createElement("div");
      modal.id = "studyMaterialModal";
      modal.className = "sm-modal";
      modal.hidden = true;
      document.body.appendChild(modal);
    }
    if (!modal.dataset.boundSm) {
      modal.dataset.boundSm = "1";
      modal.addEventListener("click", (e) => {
        if (e.target === modal) {
          hideStudyMaterialModal({ restorePortal: true });
          return;
        }
        const dlBtn = e.target.closest("[data-sm-download]");
        if (dlBtn) {
          e.preventDefault();
          e.stopPropagation();
          const idx = Number(dlBtn.dataset.smDownload);
          const mat = activeStudyMaterials[idx];
          if (mat && window.BizgarhPdf && typeof window.BizgarhPdf.downloadStudyPdf === "function") {
            window.BizgarhPdf.downloadStudyPdf(mat);
          }
          return;
        }
        const certBtn = e.target.closest("[data-cert-download]");
        if (certBtn && typeof downloadBizgarhCertificate === "function") {
          const watcher = getUser();
          const course = allCourses().find((x) => x.id === certBtn.dataset.certDownload);
          const row = watcher && course && typeof certFor === "function" ? certFor(watcher.email, course.id) : null;
          if (row && course) downloadBizgarhCertificate(row, course);
          return;
        }
        const actBtn = e.target.closest("[data-sm-action]");
        if (!actBtn) return;
        e.preventDefault();
        e.stopPropagation();
        const act = actBtn.dataset.smAction;
        if (act === "next") {
          hideStudyMaterialModal({ restorePortal: false });
          goNextLesson({ allowComplete: false });
          return;
        }
        if (act === "replay") {
          hideStudyMaterialModal({ restorePortal: true });
          ended = false;
          if (stage.classList.contains("is-vdo")) {
            playbackBridge.seekToTime(0);
            playbackBridge.play();
          } else {
            video.currentTime = 0;
            video.play().catch(() => {});
          }
          return;
        }
        if (act === "close") {
          hideStudyMaterialModal({ restorePortal: true });
        }
      });
    }
    return modal;
  }
  function hideStudyMaterialModal({ restorePortal = true } = {}) {
    const modal = document.getElementById("studyMaterialModal");
    if (modal) modal.hidden = true;
    document.documentElement.classList.remove("sm-modal-open");
    activeStudyMaterials = [];
    if (restorePortal) {
      if (vdoFrame) vdoFrame.style.pointerEvents = "";
      if (vdoOverlay) vdoOverlay.hidden = vdoNativeControls;
      const host = document.getElementById("vdoPortal");
      if (host && stage.classList.contains("is-vdo")) {
        host.style.visibility = "";
        host.style.pointerEvents = "";
        placeVdoPortal();
      }
    }
  }
  function showStudyMaterialModal(decision) {
    exitFullscreenIfActive();
    playbackBridge.pause();
    try { video.pause(); } catch { /* ignore */ }
    hideEndCard();
    if (vdoOverlay) vdoOverlay.hidden = true;
    if (vdoFrame) vdoFrame.style.pointerEvents = "none";
    const host = document.getElementById("vdoPortal");
    if (host && stage.classList.contains("is-vdo")) {
      host.style.visibility = "hidden";
      host.style.pointerEvents = "none";
    }
    const modal = ensureStudyModal();
    activeStudyMaterials = Array.isArray(decision?.materials) ? decision.materials : [];
    modal.innerHTML = buildStudyMaterialPopupHTML({
      lessonTitle: LESSONS[currentLesson]?.t || "",
      courseTitle: c?.title || "",
      materials: activeStudyMaterials,
      nextLabel: decision?.nextLabel || "",
      nextLessonTitle: decision?.nextLesson?.t || "",
      hasNext: Number(decision?.nextIdx) >= 0,
      awarded: Boolean(decision?.awarded),
      courseId: c?.id || ""
    });
    modal.hidden = false;
    document.documentElement.classList.add("sm-modal-open");
  }
  function syncLessonMaterialsBar(lessonIdx) {
    if (!lessonMaterialsBar) return;
    barStudyMaterials = studyMaterialsForLesson(LESSONS, syllabusSections, lessonIdx);
    if (!barStudyMaterials.length) {
      lessonMaterialsBar.hidden = true;
      lessonMaterialsBar.innerHTML = "";
      return;
    }
    lessonMaterialsBar.innerHTML = buildLessonMaterialsBarHTML(barStudyMaterials);
    lessonMaterialsBar.hidden = false;
  }
  lessonMaterialsBar?.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-bar-download]");
    if (!btn) return;
    e.preventDefault();
    e.stopPropagation();
    const idx = Number(btn.dataset.barDownload);
    const mat = barStudyMaterials[idx];
    if (mat && window.BizgarhPdf && typeof window.BizgarhPdf.downloadStudyPdf === "function") {
      window.BizgarhPdf.downloadStudyPdf(mat);
    }
  });
  function updateCertificateChrome(row) {
    if (!row) return;
    if (typeof renderCertAward === "function") renderCertAward(document.getElementById("certAward"), c, row);
    const foot = document.querySelector("#courseOverview .cd-cert");
    if (foot && typeof awardedCertFooterHTML === "function") {
      foot.outerHTML = awardedCertFooterHTML(c, true);
    }
    const ov = document.getElementById("courseOverview");
    if (ov && typeof courseNudgeHTML === "function") {
      const html = courseNudgeHTML(c, "done");
      const existing = document.querySelector(".cd-nudge");
      if (existing) existing.outerHTML = html;
      else ov.insertAdjacentHTML("afterend", html);
      if (typeof bindCourseNudge === "function") bindCourseNudge(ov.parentElement || document);
    }
  }
  function revealCertificate(row) {
    if (!row) return;
    updateCertificateChrome(row);
    paintEndCard(true);
    toast("Certificate ready — download it now");
    const key = "tradeshalaAutoCertDl:" + c.id;
    if (!sessionStorage.getItem(key) && typeof downloadBizgarhCertificate === "function") {
      sessionStorage.setItem(key, "1");
      downloadBizgarhCertificate(row, c);
    }
    document.getElementById("certAward")?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }
  function finishLesson() {
    if (ended) return;
    ended = true;
    setPlaying(false);
    playBtn.innerHTML = ytIcon("replay");
    stopVdoWatch();
    const last = getAdjacentLessonIndex(videoSequence, currentLesson, 1) < 0;
    const awarded = last
      ? completeClassroom()
      : (typeof markLessonDone === "function" ? markLessonDone(user.email, c.id, currentLesson) : null);
    const decision = decideLessonEndBehavior({
      lessons: LESSONS,
      sections: syllabusSections,
      lessonIdx: currentLesson,
      videoSequence,
      awarded
    });
    if (decision.mode === "study-material") {
      if (awarded) {
        updateCertificateChrome(awarded);
        if (typeof refreshDeskReviews === "function") refreshDeskReviews("course", c.id);
      }
      showStudyMaterialModal(decision);
      return;
    }
    if (awarded) {
      revealCertificate(awarded);
      return;
    }
    paintEndCard(false);
  }
  function hookVdoEnded(player) {
    stopVdoWatch();
    const fire = () => { if (!ended) finishLesson(); };
    try { player.video?.addEventListener("ended", fire); } catch { /* ignore */ }
    try { player.addEventListener?.("ended", fire); } catch { /* ignore */ }
    try { player.addEventListener?.("playEnded", fire); } catch { /* ignore */ }
    vdoWatch = setInterval(() => {
      try {
        const v = player.video;
        const d = Number(v?.duration || 0);
        const t = Number(v?.currentTime || 0);
        if (d > 1 && t >= d - 0.5) fire();
      } catch { /* iframe API not ready */ }
    }, 700);
  }
  async function loadVdoLesson(videoId, { autoplay = false, seq = 0 } = {}) {
    const mySeq = seq || ++vdoLoadSeq;
    const isStale = () => drmCtl.signal.aborted || mySeq !== vdoLoadSeq;
    clearVdo();
    hideDrmError();
    video.pause();
    video.removeAttribute("src");
    video.load();
    // Gate only when neither Widevine nor Apple FairPlay is available (or in a restricted
    // social in-app WebView) so DRM stays enforced without false-blocking iOS/Android browsers.
    const drm = await drmSupport(true);
    if (isStale()) return;
    if (!hasDrmSupport(drm)) {
      const err = new Error("DRM_UNAVAILABLE");
      err.code = "DRM_UNAVAILABLE";
      err.drm = drm;
      throw err;
    }
    paintInAppTip(drm);
    const badgeLabel = drmBadgeLabel(drm);
    const frame = createFreshVdoFrame();
    vdoFrame = frame;
    stage.classList.add("is-vdo");
    setVdoPreplay(true);
    sizeVdoShell();
    mountVdoPortal(badgeLabel, frame);
    reportDrmMode({ mode: "vdocipher", vdoId: videoId, mounted: true });
    if (drmChip) drmChip.textContent = badgeLabel;
    const data = await fetchLessonOtp(videoId);
    if (isStale()) return;
    otpIssuedAt = Date.now();
    // api.js can be blocked (Brave Shields, uBlock, Firefox strict lists, corporate proxies) or hang;
    // never wait more than 10 s for it, and fall back to VdoCipher's own controls without it.
    const apiReady = await settleWithin(ensureVdoPlayerApi(), 10000, () => false).then(
      () => Boolean(window.VdoPlayer && typeof window.VdoPlayer.getInstance === "function"),
      () => false
    );
    if (isStale()) return;
    setVdoNativeControls(!apiReady);
    const src = buildVdoEmbedUrl(data.otp, data.playbackInfo, { nativeControls: !apiReady });
    let attached = false;
    const attachApi = () => {
      if (attached || isStale()) return;
      attached = true;
      sizeVdoShell();
      let player = null;
      if (apiReady) {
        try { player = window.VdoPlayer.getInstance(frame); } catch { player = null; }
      }
      if (player && player.video) {
        activeVdoPlayer = player;
        playbackBridge.attachVdoPlayer(player);
        hookVdoEnded(player);
        armOtpRefresh();
        if (autoplay) playbackBridge.play();
        return;
      }
      if (apiReady) {
        // API script loaded but could not bind to this iframe: our overlay buttons would be dead, so
        // reload the same OTP with VdoCipher's native controls rather than leaving a frozen poster.
        setVdoNativeControls(true);
        try { frame.src = buildVdoEmbedUrl(data.otp, data.playbackInfo, { nativeControls: true }); } catch { /* ignore */ }
      }
    };
    // Slow mobile networks can take > 20 s to load the player page. That used to reject with
    // "DRM player timed out" and tear down an iframe that was about to work; now we stop the
    // spinner after 20 s and keep the iframe, binding the API whenever "load" finally fires.
    frame.addEventListener("load", attachApi, { once: true });
    await new Promise((resolve) => {
      const t = setTimeout(resolve, 20000);
      frame.addEventListener("load", () => { clearTimeout(t); resolve(); }, { once: true });
      if (isStale()) {
        clearTimeout(t);
        resolve();
        return;
      }
      mountVdoPortal(badgeLabel, frame);
      frame.src = src;
    });
    if (isStale()) {
      try { frame.removeAttribute("src"); frame.remove(); } catch { /* ignore */ }
      return;
    }
    sizeVdoShell();
  }
  /** fetchVdoOtp (app.js) with a time limit and learner-friendly error text. */
  async function fetchLessonOtp(videoId) {
    try {
      return await settleWithin(fetchVdoOtp(videoId), 20000, () => {
        const err = new Error("OTP request timed out");
        err.code = "OTP_TIMEOUT";
        throw err;
      });
    } catch (err) {
      const friendly = new Error(friendlyVdoErrorMessage(err));
      friendly.code = err?.code || "OTP_FAILED";
      friendly.rawMessage = String(err?.message || "");
      throw friendly;
    }
  }
  function otpIsStale() {
    return Boolean(otpIssuedAt) && Date.now() - otpIssuedAt > 9 * 60 * 1000;
  }
  /** Re-issue the OTP if the learner still hasn't pressed play ~9 min after it was issued (ttl 600 s). */
  function refreshOtpIfIdle() {
    if (!stage.classList.contains("is-vdo") || !activeVdoPlayer || vdoTouched || !otpIsStale()) return;
    const st = playbackBridge.getState();
    if (st.playing || st.hasPlayed || ended) return;
    if (document.fullscreenElement || document.webkitFullscreenElement) return;
    loadLesson(currentLesson, { autoplay: false });
  }
  function armOtpRefresh() {
    clearTimeout(otpRefreshTimer);
    otpRefreshTimer = setTimeout(refreshOtpIfIdle, 9 * 60 * 1000 + 5000);
  }

  async function loadLesson(i, opts = {}) {
    if (i < 0 || i >= LESSONS.length) return;
    const myLoadSeq = ++vdoLoadSeq;
    const isStale = () => drmCtl.signal.aborted || myLoadSeq !== vdoLoadSeq;
    currentLesson = i;
    syncControlBar(playbackBridge.getState());
    overlayCtl?.show(false);
    const watcher = getUser();
    if (watcher && c?.id && typeof patchProgress === "function") {
      patchProgress(watcher.email, c.id, { lastIdx: i });
    }
    ended = false;
    stopVdoWatch();
    hideEndCard();
    hideStudyMaterialModal({ restorePortal: false });
    const kind = LESSONS[i].kind || "video";
    if (kind === "pdf" || kind === "article") {
      loadEl.classList.remove("show");
      const last = i >= LESSONS.length - 1;
      const awarded = last
        ? completeClassroom()
        : (typeof markLessonDone === "function" ? markLessonDone(user.email, c.id, i) : null);
      if (awarded) revealCertificate(awarded);
      return;
    }
    document.querySelectorAll("[data-lesson]").forEach((b) => b.classList.toggle("active", Number(b.dataset.lesson) === i));
    const topic = document.querySelector(`#courseOverview [data-lesson="${i}"]`);
    const sec = topic?.closest(".cd-sec");
    if (sec && !sec.classList.contains("open")) {
      sec.classList.add("open");
      sec.querySelector(".cd-sec-h")?.setAttribute("aria-expanded", "true");
    }
    titleEl.textContent = LESSONS[i].t;
    document.getElementById("ytFsTitle").textContent = LESSONS[i].t;
    syncLessonMaterialsBar(i);
    if (blobUrl) URL.revokeObjectURL(blobUrl);
    video.removeAttribute("src");
    hideDrmError();
    loadEl.classList.add("show");
    // Classroom default: VdoCipher DRM. drm:false is rare open-play only.
    const wantDrm = LESSONS[i].drm !== false;
    const vdoId = typeof parseVdoCipherId === "function"
      ? parseVdoCipherId(LESSONS[i].vdoId || (!LESSONS[i].fileKey ? LESSONS[i].src : ""))
      : "";
    if (drmChip) drmChip.textContent = wantDrm ? (vdoId ? drmBadgeLabel(drmState) : "Protected") : "Open";
    stage?.classList.toggle("is-open-play", !wantDrm);
    reportDrmMode({
      title: LESSONS[i].t,
      drm: LESSONS[i].drm,
      vdoId,
      mounted: false,
      mode: vdoId ? "vdocipher" : (wantDrm ? "drm missing vdoId" : (LESSONS[i].fileKey ? "local file (no DRM)" : "direct link (no DRM)"))
    });
    try {
      if (wantDrm) {
        if (!vdoId) {
          clearTimeout(waitTimer);
          loadEl.classList.remove("show");
          clearVdo();
          reportDrmMode({ mode: "drm missing vdoId (fileKey-only lesson)", mounted: false });
          showDrmError("This lesson has no VdoCipher video id. In /control → Lessons click “Link VdoCipher DRM” (match by title), or re-upload with Protect/DRM on. Do not use IndexedDB/R2 for classroom videos.");
          toast("Protected lesson needs a VdoCipher id");
          return;
        }
        await loadVdoLesson(vdoId, { autoplay: Boolean(opts.autoplay), seq: myLoadSeq });
        if (isStale()) return;
        loadEl.classList.remove("show");
        showUi();
        return;
      }
      clearVdo();
      let playUrl = "";
      let fromBlob = false;
      if (typeof resolveLessonPlayUrl === "function") {
        // app.js resolver: remote src, else R2 /api/media/<fileKey> (HEAD-probed), else this
        // device's IndexedDB copy. The old code only tried IndexedDB, so fileKey lessons played
        // solely in the uploader's own browser.
        const r = await resolveLessonPlayUrl(LESSONS[i]).catch(() => null);
        if (isStale()) return;
        playUrl = String(r?.url || "");
        fromBlob = Boolean(r?.blobUrl);
        if (fromBlob) blobUrl = playUrl;
        if (!playUrl && LESSONS[i].src) playUrl = String(LESSONS[i].src);
      } else if (LESSONS[i].src) {
        playUrl = LESSONS[i].src;
      } else if (LESSONS[i].fileKey && typeof getVideoBlob === "function") {
        const blob = await getVideoBlob(LESSONS[i].fileKey);
        if (isStale()) return;
        if (blob) {
          blobUrl = URL.createObjectURL(blob);
          playUrl = blobUrl;
          fromBlob = true;
        }
      }
      if (isStale()) return;
      if (!playUrl && vdoId) {
        // Open-play file is gone (e.g. R2 media binding missing) but the lesson also has a
        // VdoCipher id: play that instead of showing an error.
        reportDrmMode({ mode: "open-play source missing → VdoCipher fallback", mounted: false });
        await loadVdoLesson(vdoId, { autoplay: Boolean(opts.autoplay), seq: myLoadSeq });
        if (isStale()) return;
        loadEl.classList.remove("show");
        showUi();
        return;
      }
      if (!playUrl) {
        clearTimeout(waitTimer);
        loadEl.classList.remove("show");
        showDrmError("This lesson's video file isn't available right now. Please try again later or contact support.");
        toast("Lesson video unavailable");
        return;
      }
      if (fromBlob) blobUrl = playUrl;
      video.src = playUrl;
    } catch (err) {
      if (isStale()) return;
      clearVdo();
      clearTimeout(waitTimer);
      loadEl.classList.remove("show");
      if (wantDrm || vdoId) {
        const noDrm = err?.code === "DRM_UNAVAILABLE"
          || err?.code === "WIDEVINE_UNAVAILABLE"
          || /Widevine|FairPlay|EME missing|DRM_UNAVAILABLE/i.test(String(err?.message || ""));
        reportDrmMode({
          mode: noDrm ? "drm missing → open system browser" : ("DRM failed: " + (err.rawMessage || err.message || "unknown")),
          mounted: false
        });
        if (noDrm) {
          const copy = showDrmFallback(err?.drm);
          toast(copy.toastText);
          return;
        }
        showDrmError(err.message || "This DRM lesson could not start.");
        toast("Protected lesson could not start");
        return;
      }
      if (LESSONS[i].src) {
        video.src = LESSONS[i].src;
      } else {
        showDrmError(err.message || "This lesson video could not start.");
        toast("Lesson video unavailable");
        return;
      }
    }
    if (!video.getAttribute("src") && !video.src) {
      clearTimeout(waitTimer);
      loadEl.classList.remove("show");
      showDrmError("This lesson has no playable video source.");
      return;
    }
    const bounce = () => {
      if (isStale()) return;
      const direct = String(LESSONS[i].src || "");
      if (direct && video.src.startsWith("blob:")) {
        video.addEventListener("error", bounce, { once: true });
        video.src = direct;
        return;
      }
      clearTimeout(waitTimer);
      loadEl.classList.remove("show");
      if (vdoId) {
        // Direct / R2 file failed to load (404, 503 media_missing, unsupported codec): fall back
        // to the lesson's VdoCipher copy when it has one.
        reportDrmMode({ mode: "open-play source failed → VdoCipher fallback", mounted: false });
        loadVdoLesson(vdoId, { autoplay: false, seq: myLoadSeq }).catch((err) => {
          if (isStale()) return;
          clearVdo();
          if (err?.code === "DRM_UNAVAILABLE") {
            const copy = showDrmFallback(err.drm);
            toast(copy.toastText);
            return;
          }
          showDrmError(err?.message || "This lesson video could not be loaded.");
        });
        return;
      }
      showDrmError("This lesson video could not be loaded. Please try again later or contact support.");
    };
    video.addEventListener("error", bounce, { once: true });
    video.playbackRate = rate;
    await video.play().catch(() => {});
    // Empty / broken sources fire "waiting" forever — clear loader unless media is actually buffering.
    if (!video.src || video.error) {
      clearTimeout(waitTimer);
      loadEl.classList.remove("show");
      if (video.error && !vdoId) {
        showDrmError("This lesson video could not be loaded.");
      }
    } else {
      loadEl.classList.remove("show");
    }
    setPlaying(!video.paused);
    applyQuality();
    showUi();
  }

  setRate(rate);
  syncVolume();

  playBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    const willPlay = video.paused || ended;
    togglePlay();
    flashBezel(willPlay ? "play" : "pause");
  });
  function goPrevLesson() {
    const prevIdx = getAdjacentLessonIndex(videoSequence, currentLesson, -1);
    if (prevIdx < 0) return;
    loadLesson(prevIdx, { autoplay: true });
  }
  function goNextLesson(opts = {}) {
    const nextIdx = getAdjacentLessonIndex(videoSequence, currentLesson, 1);
    if (nextIdx < 0) {
      if (opts.allowComplete !== false) finishLesson();
      return;
    }
    if (typeof markLessonDone === "function") markLessonDone(user.email, c.id, currentLesson);
    loadLesson(nextIdx, { autoplay: true });
  }
  ctrlPrevLesson?.addEventListener("click", (e) => {
    e.stopPropagation();
    overlayCtl?.onControlInteract();
    goPrevLesson();
  });
  ctrlBack10?.addEventListener("click", (e) => {
    e.stopPropagation();
    overlayCtl?.onControlInteract();
    playbackBridge.seekBy(-10);
  });
  ctrlPlayPause?.addEventListener("click", (e) => {
    e.stopPropagation();
    playbackBridge.togglePlay();
    overlayCtl?.onControlInteract();
  });
  ctrlFwd10?.addEventListener("click", (e) => {
    e.stopPropagation();
    overlayCtl?.onControlInteract();
    playbackBridge.seekBy(10);
  });
  ctrlNextLesson?.addEventListener("click", (e) => {
    e.stopPropagation();
    overlayCtl?.onControlInteract();
    goNextLesson({ allowComplete: false });
  });
  if (vdoOverlay) {
    vdoOverlay.addEventListener("click", (e) => {
      if (e.target.closest("button, .vdo-seek-track")) return;
      e.stopPropagation();
      overlayCtl?.toggleOnBackdropTap();
    });
    vdoOverlay.addEventListener("pointermove", (e) => {
      if (e.pointerType === "mouse") overlayCtl?.onControlInteract();
    });
  }
  if (vdoSeekTrack) {
    const ratioFromClientX = (clientX) => {
      const r = vdoSeekTrack.getBoundingClientRect();
      if (!(r.width > 0)) return 0;
      return Math.max(0, Math.min(1, (clientX - r.left) / r.width));
    };
    vdoSeekTrack.addEventListener("click", (e) => e.stopPropagation());
    vdoSeekTrack.addEventListener("pointerdown", (e) => {
      e.stopPropagation();
      e.preventDefault();
      overlayScrubbing = true;
      vdoSeekTrack.classList.add("is-scrubbing");
      overlayCtl?.onScrubChange(true);
      try { vdoSeekTrack.setPointerCapture?.(e.pointerId); } catch { /* ignore */ }
      playbackBridge.seekToRatio(ratioFromClientX(e.clientX));
    });
    vdoSeekTrack.addEventListener("pointermove", (e) => {
      if (!overlayScrubbing) return;
      e.stopPropagation();
      playbackBridge.seekToRatio(ratioFromClientX(e.clientX));
    });
    const finishOverlayScrub = (e) => {
      if (!overlayScrubbing) return;
      e.stopPropagation();
      overlayScrubbing = false;
      vdoSeekTrack.classList.remove("is-scrubbing");
      try { vdoSeekTrack.releasePointerCapture?.(e.pointerId); } catch { /* ignore */ }
      overlayCtl?.onScrubChange(false);
    };
    vdoSeekTrack.addEventListener("pointerup", finishOverlayScrub);
    vdoSeekTrack.addEventListener("pointercancel", finishOverlayScrub);
    vdoSeekTrack.addEventListener("keydown", (e) => {
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        e.stopPropagation();
        playbackBridge.seekBy(-10);
        overlayCtl?.onControlInteract();
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        e.stopPropagation();
        playbackBridge.seekBy(10);
        overlayCtl?.onControlInteract();
      }
    });
  }
  document.getElementById("nextBtn").addEventListener("click", (e) => {
    e.stopPropagation();
    goNextLesson();
  });
  muteBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    if (video.muted || video.volume === 0) {
      video.muted = false;
      video.volume = lastVol || 1;
    } else {
      lastVol = video.volume || 1;
      video.muted = true;
    }
    syncVolume();
  });
  vol.addEventListener("input", (e) => {
    e.stopPropagation();
    video.volume = Number(vol.value);
    video.muted = video.volume === 0;
    if (video.volume) lastVol = video.volume;
    syncVolume();
  });
  timeLabel.addEventListener("click", (e) => {
    e.stopPropagation();
    remainTime = !remainTime;
    updateBars();
  });
  document.getElementById("gearBtn").addEventListener("click", (e) => {
    e.stopPropagation();
    const menu = document.getElementById("settingsMenu");
    const open = menu.hidden;
    closeMenus();
    menu.hidden = !open;
  });
  document.getElementById("settingsMenu").addEventListener("click", (e) => {
    e.stopPropagation();
    const btn = e.target.closest("[data-menu]");
    if (!btn) return;
    document.getElementById("settingsMenu").hidden = true;
    if (btn.dataset.menu === "help") {
      document.getElementById("ytKeys").hidden = false;
      return;
    }
    document.getElementById(btn.dataset.menu === "speed" ? "speedMenu" : "qualMenu").hidden = false;
  });
  document.getElementById("speedMenu").addEventListener("click", (e) => {
    e.stopPropagation();
    if (e.target.closest("[data-back]")) {
      document.getElementById("speedMenu").hidden = true;
      document.getElementById("settingsMenu").hidden = false;
      return;
    }
    const b = e.target.closest("[data-rate]");
    if (b) { setRate(b.dataset.rate); closeMenus(); }
  });
  document.getElementById("qualMenu").addEventListener("click", (e) => {
    e.stopPropagation();
    if (e.target.closest("[data-back]")) {
      document.getElementById("qualMenu").hidden = true;
      document.getElementById("settingsMenu").hidden = false;
      return;
    }
    const b = e.target.closest("[data-qual]");
    if (!b) return;
    quality = b.dataset.qual;
    applyQuality();
    closeMenus();
  });
  document.getElementById("theaterBtn")?.addEventListener("click", (e) => {
    e.stopPropagation();
    wrap.classList.remove("mini");
    document.body.classList.remove("yt-mini-on");
    wrap.classList.toggle("theater");
    e.currentTarget.innerHTML = ytIcon(wrap.classList.contains("theater") ? "theaterOff" : "theater");
    sizeCanvas();
  });
  function isAnyFullscreen() {
    return Boolean(document.fullscreenElement || document.webkitFullscreenElement || pseudoFsActive);
  }
  function setFs(on) {
    const active = Boolean(on);
    const fsBtn = document.getElementById("fsBtn");
    if (fsBtn) {
      fsBtn.innerHTML = ytIcon(active ? "fsExit" : "fs");
      fsBtn.dataset.tip = active ? "Exit full screen (f)" : "Full screen (f)";
    }
    if (ctrlFullscreen) {
      ctrlFullscreen.innerHTML = ytIcon(active ? "fsExit" : "fs");
      ctrlFullscreen.setAttribute("aria-label", active ? "Exit full screen" : "Full screen");
      ctrlFullscreen.title = active ? "Exit full screen (F)" : "Full screen (F)";
    }
  }
  function setPseudoFullscreen(on) {
    const active = Boolean(on);
    pseudoFsActive = active;
    document.documentElement.classList.toggle("vdo-pseudo-fs-lock", active);
    const host = document.getElementById("vdoPortal");
    if (stage.classList.contains("is-vdo") && host && !host.hidden) {
      stage.classList.remove("is-pseudo-fs");
      host.classList.toggle("is-pseudo-fs", active);
    } else {
      host?.classList.remove("is-pseudo-fs");
      stage.classList.toggle("is-pseudo-fs", active);
    }
    setFs(isAnyFullscreen());
    sizeCanvas();
    placeVdoPortal();
  }
  function toggleOverlayFullscreen() {
    const host = document.getElementById("vdoPortal");
    const target = (stage.classList.contains("is-vdo") && host && !host.hidden) ? host : stage;
    const nativeEl = document.fullscreenElement || document.webkitFullscreenElement;
    if (nativeEl) {
      const exitFn = document.exitFullscreen || document.webkitExitFullscreen;
      if (typeof exitFn === "function") {
        try { Promise.resolve(exitFn.call(document)).catch(() => {}); } catch { /* ignore */ }
      }
      return;
    }
    if (pseudoFsActive) {
      setPseudoFullscreen(false);
      return;
    }
    const reqFn = target.requestFullscreen || target.webkitRequestFullscreen;
    if (typeof reqFn === "function") {
      try {
        const res = reqFn.call(target);
        if (res && typeof res.catch === "function") {
          res.catch(() => setPseudoFullscreen(true));
        }
        return;
      } catch {
        setPseudoFullscreen(true);
        return;
      }
    }
    setPseudoFullscreen(true);
  }
  ctrlFullscreen?.addEventListener("click", (e) => {
    e.stopPropagation();
    toggleOverlayFullscreen();
    overlayCtl?.onControlInteract();
  });
  document.getElementById("fsBtn").addEventListener("click", (e) => {
    e.stopPropagation();
    toggleOverlayFullscreen();
  });
  const onNativeFullscreenChange = () => {
    if (!document.fullscreenElement && !document.webkitFullscreenElement && pseudoFsActive) {
      setPseudoFullscreen(false);
      return;
    }
    setFs(isAnyFullscreen());
    sizeCanvas();
    placeVdoPortal();
  };
  document.addEventListener("fullscreenchange", onNativeFullscreenChange, drmSig);
  document.addEventListener("webkitfullscreenchange", onNativeFullscreenChange, drmSig);
  window.addEventListener("scroll", placeVdoPortal, { ...drmSig, passive: true });
  window.addEventListener("orientationchange", sizeCanvas, drmSig);
  if (typeof ResizeObserver === "function") {
    stageResizeObs = new ResizeObserver(() => placeVdoPortal());
    try { stageResizeObs.observe(stage); } catch { /* ignore */ }
  }
  if (window.visualViewport) {
    window.visualViewport.addEventListener("resize", placeVdoPortal, drmSig);
    window.visualViewport.addEventListener("scroll", placeVdoPortal, drmSig);
  }
  bigPlay.addEventListener("click", (e) => {
    e.stopPropagation();
    togglePlay();
  });
  endCard.addEventListener("click", (e) => {
    e.stopPropagation();
    if (e.target.closest("[data-review-kind], [data-star], textarea, input")) return;
    const go = e.target.closest("[data-nudge-id]");
    if (go && typeof takeNextOffer === "function") {
      takeNextOffer(go.dataset.nudgeKind || "course", go.dataset.nudgeId);
      return;
    }
    const buy = e.target.closest("[data-nudge-buy]");
    if (buy && typeof enroll === "function") {
      enroll(buy.dataset.nudgeBuy);
      return;
    }
    const certBtn = e.target.closest("[data-cert-download]");
    if (certBtn && typeof downloadBizgarhCertificate === "function") {
      const watcher = getUser();
      const course = allCourses().find((x) => x.id === certBtn.dataset.certDownload);
      const row = watcher && course && typeof certFor === "function" ? certFor(watcher.email, course.id) : null;
      if (row && course) downloadBizgarhCertificate(row, course);
      return;
    }
    if (e.target.closest("#endPlay")) {
      goNextLesson({ allowComplete: false });
      return;
    }
    if (e.target.closest("#endCancel")) hideEndCard();
  });
  document.getElementById("keysClose").addEventListener("click", () => {
    document.getElementById("ytKeys").hidden = true;
  });
  document.getElementById("ytKeys").addEventListener("click", (e) => {
    if (e.target.id === "ytKeys") e.currentTarget.hidden = true;
  });

  let dragging = false;
  seekWrap.addEventListener("pointerdown", (e) => {
    e.stopPropagation();
    dragging = true;
    seekTo(ratioFromEvent(e));
    seekWrap.setPointerCapture(e.pointerId);
  });
  seekWrap.addEventListener("pointermove", (e) => {
    const ratio = ratioFromEvent(e);
    hoverBar.style.width = ratio * 100 + "%";
    seekTip.style.left = ratio * 100 + "%";
    seekTip.textContent = fmt((video.duration || 0) * ratio);
    seekWrap.classList.add("tip");
    if (dragging) seekTo(ratio);
  });
  seekWrap.addEventListener("pointerup", () => { dragging = false; });
  seekWrap.addEventListener("pointerleave", () => { if (!dragging) seekWrap.classList.remove("tip"); });

  video.addEventListener("ended", () => {
    playbackBridge.syncFromHtmlVideo(video);
    finishLesson();
  });
  video.addEventListener("play", () => {
    ended = false;
    setPlaying(true);
    playbackBridge.syncFromHtmlVideo(video);
  });
  video.addEventListener("pause", () => {
    setPlaying(false);
    stage.classList.add("show-ui");
    playbackBridge.syncFromHtmlVideo(video);
  });
  video.addEventListener("timeupdate", () => {
    updateBars();
    playbackBridge.syncFromHtmlVideo(video);
  });
  video.addEventListener("progress", updateBars);
  video.addEventListener("loadedmetadata", () => {
    setRate(rate);
    applyQuality();
    updateBars();
    paintChapters();
    playbackBridge.syncFromHtmlVideo(video);
    if (!video.videoWidth && video.duration > 0) {
      toast("This file has no playable video in Chrome. Re-upload as H.264 MP4.");
    }
  });
  video.addEventListener("waiting", () => {
    // No src / failed media: never spin the loader forever (live fileKey-only bug).
    if (!video.currentSrc && !video.src) return;
    if (video.error) return;
    clearTimeout(waitTimer);
    waitTimer = setTimeout(() => loadEl.classList.add("show"), 280);
  });
  video.addEventListener("playing", () => {
    clearTimeout(waitTimer);
    loadEl.classList.remove("show");
  });
  video.addEventListener("canplay", () => {
    clearTimeout(waitTimer);
    loadEl.classList.remove("show");
  });
  video.addEventListener("volumechange", syncVolume);

  const tip = document.getElementById("ytTip");
  stage.addEventListener("pointermove", (e) => {
    if (document.querySelector(".yt-menu:not([hidden])")) {
      tip.hidden = true;
      return;
    }
    const btn = e.target.closest("[data-tip]");
    if (!btn || !stage.contains(btn)) {
      tip.hidden = true;
      return;
    }
    const r = btn.getBoundingClientRect();
    const s = stage.getBoundingClientRect();
    tip.textContent = btn.dataset.tip;
    tip.hidden = false;
    tip.style.left = `${r.left - s.left + r.width / 2}px`;
    tip.style.bottom = `${s.bottom - r.top + 10}px`;
  });
  stage.addEventListener("pointerleave", () => { tip.hidden = true; });

  stage.addEventListener("click", (e) => {
    if (stage.classList.contains("is-vdo")) return;
    if (e.target.closest(".player-ui") || e.target.closest(".yt-top") || e.target.closest(".yt-menu") || e.target.closest(".yt-end") || e.target.closest(".yt-bigplay")) return;
    const x = (e.clientX - stage.getBoundingClientRect().left) / stage.clientWidth;
    if (clickTimer) {
      clearTimeout(clickTimer);
      clickTimer = 0;
      if (x < 0.32) skip(-10);
      else if (x > 0.68) skip(10);
      else if (!document.fullscreenElement) stage.requestFullscreen?.();
      else document.exitFullscreen?.();
      return;
    }
    clickTimer = setTimeout(() => {
      clickTimer = 0;
      const willPlay = video.paused || ended;
      togglePlay();
      flashBezel(willPlay ? "play" : "pause");
    }, 220);
  });
  stage.addEventListener("dblclick", (e) => e.preventDefault());
  let lastUiMove = 0;
  stage.addEventListener("mousemove", () => {
    const now = performance.now();
    if (now - lastUiMove < 140) return;
    lastUiMove = now;
    showUi();
  });
  stage.addEventListener("wheel", (e) => {
    if (!e.altKey && Math.abs(e.deltaY) < 4) return;
    if (!stage.matches(":hover")) return;
    const overVol = e.target.closest(".yt-vol");
    if (!overVol && !e.altKey) return;
    e.preventDefault();
    video.volume = Math.max(0, Math.min(1, video.volume + (e.deltaY > 0 ? -0.05 : 0.05)));
    video.muted = video.volume === 0;
    syncVolume();
    showUi();
  }, { passive: false });
  document.addEventListener("click", (e) => {
    if (!e.target.closest(".yt-gear-wrap")) closeMenus();
  }, drmSig);
  list?.addEventListener("click", (e) => {
    const b = e.target.closest("[data-lesson]");
    if (b) loadLesson(Number(b.dataset.lesson), { autoplay: true });
  });
  document.getElementById("courseOverview")?.addEventListener("click", (e) => {
    const b = e.target.closest("[data-lesson]");
    if (!b) return;
    loadLesson(Number(b.dataset.lesson), { autoplay: true });
    document.getElementById("drmStage")?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  });

  const lock = () => {
    if (!stage.classList.contains("is-vdo")) video.pause();
    blackout.classList.add("show");
  };
  const unlock = () => blackout.classList.remove("show");
  // A tap inside the cross-origin VdoCipher iframe moves focus into it and blurs this window.
  window.addEventListener("blur", () => {
    setTimeout(() => {
      if (vdoFrame && document.activeElement === vdoFrame) vdoTouched = true;
    }, 0);
  }, drmSig);
  vdoOverlay?.addEventListener("pointerdown", () => { vdoTouched = true; }, drmSig);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) lock();
    else {
      unlock();
      refreshOtpIfIdle();
    }
  }, drmSig);

  const inClassroom = (el) => Boolean(el?.closest?.("#learnRoot, #drmStage, #vdoPortal"));
  const block = (e) => {
    if (onCoursePage && !inClassroom(e.target)) return;
    e.preventDefault();
    e.stopPropagation();
    return false;
  };
  document.addEventListener("contextmenu", block, drmSig);
  document.addEventListener("copy", block, drmSig);
  document.addEventListener("cut", block, drmSig);
  document.addEventListener("dragstart", block, drmSig);
  document.addEventListener("keydown", (e) => {
    // Chrome autofill / some IMEs dispatch keydown with no `key`; `e.key.toLowerCase()` threw there.
    const k = String(e.key || "").toLowerCase();
    const bad =
      e.key === "PrintScreen" ||
      (e.ctrlKey && e.shiftKey && ["i", "c"].includes(k)) ||
      (e.ctrlKey && ["s", "u", "p"].includes(k)) ||
      k === "f12" ||
      (e.metaKey && e.shiftKey && ["3", "4", "5"].includes(e.key));
    if (bad) {
      e.preventDefault();
      lock();
      toast("Capture blocked · session watermarked");
      return;
    }
    if (e.key === "Escape") {
      const sm = document.getElementById("studyMaterialModal");
      if (sm && !sm.hidden) {
        e.preventDefault();
        hideStudyMaterialModal({ restorePortal: true });
        return;
      }
    }
    if (e.key === "Escape" && pseudoFsActive) {
      e.preventDefault();
      setPseudoFullscreen(false);
      return;
    }
    if (onCoursePage && !inClassroom(e.target) && !document.fullscreenElement && !pseudoFsActive) return;
    if (typeInField(e) || (e.ctrlKey && k !== "/") || e.metaKey || e.altKey) return;
    if (stage.classList.contains("is-vdo")) {
      if (e.shiftKey && k === "n") { e.preventDefault(); overlayCtl?.onControlInteract(); goNextLesson({ allowComplete: false }); return; }
      if (e.shiftKey && k === "p") { e.preventDefault(); overlayCtl?.onControlInteract(); goPrevLesson(); return; }
      if (k === " " || k === "k") { e.preventDefault(); playbackBridge.togglePlay(); overlayCtl?.onControlInteract(); return; }
      if (k === "j" || k === "arrowleft") { e.preventDefault(); playbackBridge.seekBy(-10); overlayCtl?.onControlInteract(); return; }
      if (k === "l" || k === "arrowright") { e.preventDefault(); playbackBridge.seekBy(10); overlayCtl?.onControlInteract(); return; }
      if (k === "f") { e.preventDefault(); toggleOverlayFullscreen(); overlayCtl?.onControlInteract(); return; }
      return;
    }
    if (e.key === "?" || (e.shiftKey && e.key === "/")) {
      e.preventDefault();
      const box = document.getElementById("ytKeys");
      box.hidden = !box.hidden;
      return;
    }
    if (e.key === "Escape") {
      document.getElementById("ytKeys").hidden = true;
      closeMenus();
      if (wrap.classList.contains("mini")) {
        wrap.classList.remove("mini");
        document.body.classList.remove("yt-mini-on");
      }
    }
    const map = {
      " ": () => togglePlay(),
      k: () => togglePlay(),
      j: () => skip(-10),
      l: () => skip(10),
      arrowleft: () => skip(e.shiftKey ? -10 : -5),
      arrowright: () => skip(e.shiftKey ? 10 : 5),
      arrowup: () => { video.volume = Math.min(1, video.volume + 0.05); video.muted = false; syncVolume(); },
      arrowdown: () => { video.volume = Math.max(0, video.volume - 0.05); syncVolume(); },
      m: () => muteBtn.click(),
      f: () => document.getElementById("fsBtn").click(),
      t: () => document.getElementById("theaterBtn")?.click(),
      home: () => seekTo(0),
      end: () => seekTo(1),
      n: () => { if (e.shiftKey) goNextLesson(); },
      p: () => { if (e.shiftKey) loadLesson(currentLesson - 1); },
      ",": () => { if (video.paused) video.currentTime = Math.max(0, video.currentTime - 1 / 30); },
      ".": () => { if (video.paused) video.currentTime = Math.min(video.duration || 0, video.currentTime + 1 / 30); }
    };
    if (e.key === "<" || (e.shiftKey && e.key === ",")) { e.preventDefault(); setRate(Math.max(0.25, +(rate - 0.25).toFixed(2))); return; }
    if (e.key === ">" || (e.shiftKey && e.key === ".")) { e.preventDefault(); setRate(Math.min(2, +(rate + 0.25).toFixed(2))); return; }
    if (/^[0-9]$/.test(e.key)) {
      e.preventDefault();
      seekTo(Number(e.key) / 10);
      return;
    }
    const fn = map[k] || map[e.key];
    if (fn) {
      e.preventDefault();
      fn();
      showUi();
    }
  }, drmSig);

  if (navigator.mediaDevices?.getDisplayMedia && !navigator.mediaDevices.getDisplayMedia.__bizgarhBlock) {
    const orig = navigator.mediaDevices.getDisplayMedia.bind(navigator.mediaDevices);
    const blocked = async function () {
      lock();
      toast("Screen capture is not allowed in this classroom");
      throw new DOMException("Capture blocked", "NotAllowedError");
    };
    blocked.__bizgarhBlock = true;
    navigator.mediaDevices.getDisplayMedia = blocked;
    window.addEventListener("pagehide", () => { navigator.mediaDevices.getDisplayMedia = orig; }, drmSig);
  }

  let startAt = 0;
  const rawLesson = new URLSearchParams(location.search).get("lesson");
  const qLesson = rawLesson == null || rawLesson === "" ? NaN : Number(rawLesson);
  if (Number.isInteger(qLesson) && qLesson >= 0 && qLesson < LESSONS.length) startAt = qLesson;
  else {
    const watcher = typeof getUser === "function" ? getUser() : null;
    if (watcher && c?.id && typeof learnerProgress === "function") {
      const last = Number(learnerProgress(watcher.email, c.id).lastIdx);
      if (Number.isInteger(last) && last >= 0 && last < LESSONS.length) startAt = last;
    }
  }
  loadLesson(startAt);
}

if (typeof window !== "undefined") {
  window.BizgarhDrm = {
    isIOSDevice,
    isAndroidDevice,
    isAppleWebKitBrowser,
    isSocialInAppBrowser,
    isRestrictedInAppBrowser,
    systemBrowserUrl,
    drmFallbackCopy,
    probeFairPlay,
    probeWidevine,
    probeDrmSupport,
    hasDrmSupport,
    drmBadgeLabel,
    PLAYER_CONTROL_SEQUENCE,
    OVERLAY_HIDE_DELAY_MS,
    buildOrderedVideoSequence,
    getAdjacentLessonIndex,
    computeSeekTarget,
    pickBestVdoPosterUrl,
    createVdoPlaybackBridge,
    buildVdoEmbedUrl,
    friendlyVdoErrorMessage,
    settleWithin,
    createOverlayVisibilityController,
    buildVideoOverlayHTML,
    studyMaterialsForLesson,
    findSectionTitleForLesson,
    decideLessonEndBehavior,
    buildStudyMaterialPopupHTML,
    buildLessonMaterialsBarHTML
  };
  window.renderLearnPage = renderLearnPage;
}
function mountLearnIfNeeded() {
  if (typeof document !== "undefined" && document.getElementById("learnRoot") && !document.getElementById("drmStage")) renderLearnPage();
}
if (typeof document !== "undefined") {
  document.addEventListener("DOMContentLoaded", mountLearnIfNeeded);
  mountLearnIfNeeded();
}
/* cache-bust desk370: social in-app browsers try to play, with a Safari/Chrome tip */
