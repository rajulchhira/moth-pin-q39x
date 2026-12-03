import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..");
const DRM_SRC = fs.readFileSync(path.join(REPO_ROOT, "js/drm.js"), "utf8");

function loadDrm() {
  const sandbox = {
    console, Date, Math, JSON, Array, Set, Map, Object, String, Number, Boolean, RegExp, Error,
    TypeError, Promise, URLSearchParams, encodeURIComponent, decodeURIComponent, setTimeout, clearTimeout
  };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(DRM_SRC, sandbox, { filename: "js/drm.js" });
  return sandbox.BizgarhDrm;
}
const Drm = loadDrm();

const UA = {
  macSafari: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15",
  desktopChrome: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  desktopFirefox: "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0",
  androidChrome: "Mozilla/5.0 (Linux; Android 14; SM-S928B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.6778.81 Mobile Safari/537.36",
  lineApp: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Safari Line/13.16.0"
};

test("social in-app regex matches the LINE app but not unrelated 'line/' fragments", () => {
  assert.equal(Drm.isSocialInAppBrowser(UA.lineApp), true);
  assert.equal(Drm.isSocialInAppBrowser(UA.desktopChrome + " Timeline/2.1"), false);
  assert.equal(Drm.isSocialInAppBrowser(UA.androidChrome + " Pipeline/1.0"), false);
});

test("a hung EME probe resolves as an unverified pass instead of an endless spinner", async () => {
  const nav = {
    userAgent: UA.androidChrome,
    maxTouchPoints: 5,
    requestMediaKeySystemAccess: () => new Promise(() => {}) // never settles (unanswered prompt)
  };
  const t0 = Date.now();
  const res = await Drm.probeDrmSupport({ navigator: nav, window: {}, timeoutMs: 50 });
  assert.ok(Date.now() - t0 < 2000);
  assert.equal(res.ok, true);
  assert.equal(res.unverified, true);
  assert.equal(Drm.hasDrmSupport(res), true);
  assert.equal(Drm.drmBadgeLabel(res), "Protected");
});

test("macOS Safari is not hard-blocked when the top-level FairPlay probe fails", async () => {
  const nav = {
    userAgent: UA.macSafari,
    maxTouchPoints: 0,
    async requestMediaKeySystemAccess() { throw new Error("NotSupportedError"); }
  };
  const res = await Drm.probeDrmSupport({ navigator: nav, window: {} });
  assert.equal(res.ok, true);
  assert.equal(res.system, "fairplay");
});

test("desktop Chrome without Widevine is still DRM-locked (gate not weakened)", async () => {
  const nav = {
    userAgent: UA.desktopChrome,
    maxTouchPoints: 0,
    async requestMediaKeySystemAccess() { throw new Error("NotSupportedError"); }
  };
  const res = await Drm.probeDrmSupport({ navigator: nav, window: {} });
  assert.equal(res.ok, false);
  assert.equal(res.reason, "DRM_UNAVAILABLE");
});

test("embed URL keeps controls=off by default and drops it for native-controls fallback", () => {
  assert.match(Drm.buildVdoEmbedUrl("o", "p"), /[?&]controls=off(?:&|$)/);
  const native = Drm.buildVdoEmbedUrl("o", "p", { nativeControls: true });
  assert.doesNotMatch(native, /controls=/);
  assert.match(native, /^https:\/\/player\.vdocipher\.com\/v2\/\?otp=o&playbackInfo=p/);
});

test("OTP failures produce learner-friendly messages", () => {
  const net = new TypeError("Failed to fetch");
  assert.match(Drm.friendlyVdoErrorMessage(net), /internet connection/);
  assert.match(Drm.friendlyVdoErrorMessage(Object.assign(new Error("x"), { code: "OTP_TIMEOUT" })), /too long/);
  assert.match(Drm.friendlyVdoErrorMessage(new Error("Could not unlock this DRM lesson. Add VDOCIPHER_API_SECRET on the server.")), /temporarily unavailable/);
  for (const e of [net, new Error("VdoCipher is not configured"), new Error("weird")]) {
    assert.doesNotMatch(Drm.friendlyVdoErrorMessage(e), /VDOCIPHER_API_SECRET|on the server/);
  }
});

test("Brave and Firefox get actionable DRM-enable instructions; toast copy unchanged", () => {
  const brave = Drm.drmFallbackCopy({ ua: UA.desktopChrome, maxTouchPoints: 0, inApp: false, brave: true });
  assert.match(brave.message, /Widevine/);
  assert.match(brave.toastText, /Chrome, Safari, Edge, or Firefox/);
  const ff = Drm.drmFallbackCopy({ ua: UA.desktopFirefox, maxTouchPoints: 0, inApp: false });
  assert.match(ff.message, /DRM-controlled content/);
  const androidBrave = Drm.drmFallbackCopy({ ua: UA.androidChrome, maxTouchPoints: 5, inApp: false, brave: true });
  assert.match(androidBrave.hint, /Widevine/);
  assert.doesNotMatch(androidBrave.hint, /Safari/);
});

test("settleWithin resolves fast values and falls back on timeout", async () => {
  assert.equal(await Drm.settleWithin(Promise.resolve(1), 1000, () => 2), 1);
  assert.equal(await Drm.settleWithin(new Promise(() => {}), 10, () => 2), 2);
  await assert.rejects(Drm.settleWithin(Promise.reject(new Error("boom")), 1000, () => 2), /boom/);
});

test("player source: no fatal iframe timeout, no replaceChildren wipe, keydown tolerates missing key", () => {
  assert.equal(DRM_SRC.includes('reject(new Error("DRM player timed out"))'), false);
  assert.doesNotMatch(DRM_SRC, /replaceChildren\(/);
  assert.doesNotMatch(DRM_SRC, /const k = e\.key\.toLowerCase\(\)/);
  assert.match(DRM_SRC, /fetchLessonOtp\(videoId\)/);
  assert.match(DRM_SRC, /resolveLessonPlayUrl\(LESSONS\[i\]\)/);
});
