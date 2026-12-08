import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

import { buildAttachmentHeader, mediaCors, sanitizeDownloadFilename } from "../functions/_shared/media.js";
import { onRequest as mediaOnRequest } from "../functions/api/media/[[key]].js";
import { sanitizeLessonForRemote } from "../functions/_shared/catalog.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..");

function loadDrmModule() {
  const sandbox = {
    window: {},
    navigator: { userAgent: "", maxTouchPoints: 0 },
    console,
    setTimeout,
    clearTimeout,
    URL,
    URLSearchParams,
    encodeURIComponent,
    decodeURIComponent,
    Number,
    String,
    Boolean,
    Array,
    Object,
    Map,
    Set,
    Math,
    Promise
  };
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  const src = fs.readFileSync(path.join(REPO_ROOT, "js/drm.js"), "utf8");
  vm.runInContext(src, sandbox, { filename: "js/drm.js" });
  return sandbox.window.BizgarhDrm;
}

function loadAppPdfHelpers() {
  const appSrc = fs.readFileSync(path.join(REPO_ROOT, "js/app.js"), "utf8");
  const start = appSrc.indexOf("const _pdfDownloadStore = new Map();");
  const end = appSrc.indexOf("function topicResHTML(", start);
  assert.ok(start > 0 && end > start, "Expected BizgarhPdf block in js/app.js");
  const snippet = appSrc.slice(start, end);

  const clickedAnchors = [];
  const createdBlobs = [];
  const revokedUrls = [];
  const toasts = [];

  const sandbox = {
    window: {},
    document: {
      body: {
        appendChild(el) { this._children.push(el); },
        _children: []
      },
      createElement(tag) {
        return {
          tagName: tag.toUpperCase(),
          href: "",
          download: "",
          target: "",
          rel: "",
          style: {},
          click() { clickedAnchors.push({ href: this.href, download: this.download, target: this.target, rel: this.rel }); },
          remove() {}
        };
      }
    },
    URL: {
      createObjectURL(blob) {
        const u = `blob:test/${createdBlobs.length + 1}`;
        createdBlobs.push({ url: u, blob });
        return u;
      },
      revokeObjectURL(u) { revokedUrls.push(u); }
    },
    Blob,
    Uint8Array,
    atob: (s) => Buffer.from(s, "base64").toString("binary"),
    toast: (m) => toasts.push(m),
    setTimeout: (fn) => { return { fn }; },
    clearTimeout: () => {},
    encodeURIComponent,
    decodeURIComponent,
    fetch: async () => { throw new Error("network disabled in unit test"); },
    Map,
    String,
    Boolean,
    Error
  };
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(snippet, sandbox, { filename: "js/app.js#BizgarhPdf" });
  return {
    pdfApi: sandbox.window.BizgarhPdf,
    clickedAnchors,
    createdBlobs,
    revokedUrls,
    toasts
  };
}

// Mirror the live Slingshot Strategy catalog structure (4 sections, 6 items)
const SAMPLE_PDF_B64 = "data:application/pdf;base64," + Buffer.from("%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF\n").toString("base64");

function makeSlingshotFixture() {
  const lessons = [
    { id: "v-1795867467581", t: "Stop Guessing , Start Trading", dur: "6 Min", kind: "video", sectionId: "sec-slingshot-0", vdoId: "59e21bdb449649838be2c40345430ada" },
    { id: "v-1795867062561", t: "The Oversold Trap", dur: "9 Min", kind: "video", sectionId: "sec-slingshot-1", vdoId: "5c268639dd814cbcac3ef0d7b19d05a8" },
    { id: "v-1795520416335", t: "Check List", dur: "PDF", kind: "pdf", sectionId: "sec-slingshot-1795520303001", pdf: "", pdfName: "Check list.pdf", pdfInline: true },
    { id: "v-1795867660512", t: "The Precision Entry Blueprint", dur: "45 Min", kind: "video", sectionId: "sec-slingshot-1795520303001", vdoId: "8cb64368aa9c44dbacb57c27964cd519" },
    { id: "v-1795520470381", t: "Sling Shot Strategy Complete Check List", dur: "PDF", kind: "pdf", sectionId: "sec-slingshot-1795520349451", pdf: SAMPLE_PDF_B64, pdfName: "FxTrading_House_Slingshot_Checklist.pdf" },
    { id: "v-1795868274666", t: "Beyond The Therory : The Backtest", dur: "10 min", kind: "video", sectionId: "sec-slingshot-1795520349451", vdoId: "9a6baaec4b5b41ec8d4b161ba60a12af" }
  ];
  const sections = [
    { id: "sec-slingshot-0", t: "Introduction", items: [{ id: "v-1795867467581", lesson: 0, kind: "video", t: lessons[0].t }] },
    { id: "sec-slingshot-1", t: "Lesson 2", items: [{ id: "v-1795867062561", lesson: 1, kind: "video", t: lessons[1].t }] },
    {
      id: "sec-slingshot-1795520303001",
      t: "Lesson 3",
      items: [
        { id: "v-1795520416335", lesson: 2, kind: "pdf", t: lessons[2].t, pdf: "", pdfName: "Check list.pdf", pdfInline: true },
        { id: "v-1795867660512", lesson: 3, kind: "video", t: lessons[3].t }
      ]
    },
    {
      id: "sec-slingshot-1795520349451",
      t: "Lesson 4",
      items: [
        { id: "v-1795520470381", lesson: 4, kind: "pdf", t: lessons[4].t, pdf: SAMPLE_PDF_B64, pdfName: "FxTrading_House_Slingshot_Checklist.pdf" },
        { id: "v-1795868274666", lesson: 5, kind: "video", t: lessons[5].t }
      ]
    }
  ];
  return { lessons, sections };
}

test("Slingshot Lesson 3 & Lesson 4 PDFs are detected and stop auto-advance while Lesson 1 & 2 continue normally", () => {
  const Drm = loadDrmModule();
  const { lessons, sections } = makeSlingshotFixture();
  const seq = Drm.buildOrderedVideoSequence(lessons, sections);
  assert.deepEqual(Array.from(seq), [0, 1, 3, 5]);

  // Lesson 1 & Lesson 2: no PDF -> normal "up-next" end card
  assert.deepEqual(Array.from(Drm.studyMaterialsForLesson(lessons, sections, 0)), []);
  assert.deepEqual(Array.from(Drm.studyMaterialsForLesson(lessons, sections, 1)), []);
  const end1 = Drm.decideLessonEndBehavior({ lessons, sections, lessonIdx: 0, videoSequence: seq, awarded: false });
  assert.equal(end1.mode, "up-next");
  assert.equal(end1.showStudyModal, false);
  assert.equal(end1.nextIdx, 1);

  const end2 = Drm.decideLessonEndBehavior({ lessons, sections, lessonIdx: 1, videoSequence: seq, awarded: false });
  assert.equal(end2.mode, "up-next");
  assert.equal(end2.showStudyModal, false);
  assert.equal(end2.nextIdx, 3);

  // Lesson 3: sibling PDF detected -> stops auto-advance, shows study material modal, offers "Continue to Lesson 4"
  const mats3 = Drm.studyMaterialsForLesson(lessons, sections, 3);
  assert.equal(mats3.length, 1);
  assert.equal(mats3[0].title, "Check List");
  assert.equal(mats3[0].pdfName, "Check list.pdf");
  assert.equal(mats3[0].pendingUpload, true);

  const end3 = Drm.decideLessonEndBehavior({ lessons, sections, lessonIdx: 3, videoSequence: seq, awarded: false });
  assert.equal(end3.mode, "study-material");
  assert.equal(end3.autoAdvance, false);
  assert.equal(end3.showStudyModal, true);
  assert.equal(end3.nextIdx, 5);
  assert.equal(end3.nextLabel, "Continue to Lesson 4");
  assert.equal(end3.nextLesson.t, "Beyond The Therory : The Backtest");

  // Lesson 4: sibling data-URL PDF detected & available -> stops auto-advance, keeps certificate award flag
  const mats4 = Drm.studyMaterialsForLesson(lessons, sections, 5);
  assert.equal(mats4.length, 1);
  assert.equal(mats4[0].title, "Sling Shot Strategy Complete Check List");
  assert.equal(mats4[0].pdfName, "FxTrading_House_Slingshot_Checklist.pdf");
  assert.equal(mats4[0].available, true);
  assert.equal(mats4[0].pendingUpload, false);

  const end4 = Drm.decideLessonEndBehavior({ lessons, sections, lessonIdx: 5, videoSequence: seq, awarded: true });
  assert.equal(end4.mode, "study-material");
  assert.equal(end4.autoAdvance, false);
  assert.equal(end4.showStudyModal, true);
  assert.equal(end4.nextIdx, -1);
  assert.equal(end4.awarded, true);
});

test("studyMaterialsForLesson supports direct lesson.pdf, multiple attachments, and sectionId fallback without sections", () => {
  const Drm = loadDrmModule();
  const lessons = [
    {
      id: "l-direct",
      t: "Risk Blueprint",
      kind: "video",
      sectionId: "sec-risk",
      pdf: SAMPLE_PDF_B64,
      pdfName: "Risk_Sheet.pdf",
      attachments: [
        { id: "att-1", title: "Position Calculator Guide", url: "/api/media/pdfs/calc.pdf", pdfName: "Position_Calc.pdf" },
        { id: "att-2", title: "Ignore non-pdf", url: "https://example.com/chart.png", type: "image/png" }
      ]
    },
    {
      id: "l-sib-pdf",
      t: "Bonus Checklist",
      kind: "pdf",
      sectionId: "sec-risk",
      pdf: "/api/media/pdfs/bonus.pdf",
      pdfName: "Bonus_Checklist.pdf"
    }
  ];

  // Even without sections passed, sectionId fallback picks up sibling PDF alongside direct + attachment PDFs
  const mats = Array.from(Drm.studyMaterialsForLesson(lessons, null, 0));
  assert.equal(mats.length, 3);
  assert.deepEqual(
    mats.map((m) => m.pdfName),
    ["Risk_Sheet.pdf", "Position_Calc.pdf", "Bonus_Checklist.pdf"]
  );
  assert.ok(mats.every((m) => m.available));
});

test("buildStudyMaterialPopupHTML and buildLessonMaterialsBarHTML render download CTA, next lesson CTA, replay, and close", () => {
  const Drm = loadDrmModule();
  const html = Drm.buildStudyMaterialPopupHTML({
    lessonTitle: "The Precision Entry Blueprint",
    courseTitle: "Slingshot Strategy",
    materials: [
      { id: "m1", title: "Check List", pdfName: "Check list.pdf", pdf: SAMPLE_PDF_B64, available: true, pendingUpload: false }
    ],
    nextLabel: "Continue to Lesson 4",
    nextLessonTitle: "Beyond The Therory : The Backtest",
    hasNext: true,
    awarded: false,
    courseId: "slingshot"
  });

  assert.match(html, /role="dialog"/);
  assert.match(html, /PDF Study Material/);
  assert.match(html, /The Precision Entry Blueprint/);
  assert.match(html, /Check List/);
  assert.match(html, /Check list\.pdf/);
  assert.match(html, /data-sm-download="0"/);
  assert.match(html, /Download Study Material \(PDF\)/);
  assert.match(html, /data-sm-action="next"/);
  assert.match(html, /Continue to Lesson 4/);
  assert.match(html, /data-sm-action="replay"/);
  assert.match(html, /data-sm-action="close"/);

  const barHtml = Drm.buildLessonMaterialsBarHTML([
    { id: "m1", title: "Sling Shot Strategy Complete Check List", pdfName: "FxTrading_House_Slingshot_Checklist.pdf", pdf: SAMPLE_PDF_B64, available: true }
  ]);
  assert.match(barHtml, /PDF Study Material/);
  assert.match(barHtml, /data-bar-download="0"/);
  assert.match(barHtml, /Download PDF/);
});

test("BizgarhPdf downloads data: PDFs as real Blob files without target=_blank and appends ?download=1 for /api/media PDFs", async () => {
  const { pdfApi, clickedAnchors, createdBlobs, toasts } = loadAppPdfHelpers();

  assert.equal(pdfApi.sanitizePdfFilename("Check list", "Fallback"), "Check list.pdf");
  assert.equal(pdfApi.sanitizePdfFilename("", "Slingshot: Complete / Checklist"), "Slingshot Complete Checklist.pdf");

  // 1. data: URL -> decoded Blob("application/pdf") -> blob: URL without target="_blank"
  const blob = pdfApi.dataUrlToPdfBlob(SAMPLE_PDF_B64);
  assert.ok(blob instanceof Blob);
  assert.equal(blob.type, "application/pdf");
  const text = await blob.text();
  assert.ok(text.startsWith("%PDF-1.4"));

  const resData = await pdfApi.downloadStudyPdf({
    pdf: SAMPLE_PDF_B64,
    pdfName: "FxTrading_House_Slingshot_Checklist.pdf",
    title: "Sling Shot Strategy Complete Check List"
  });
  assert.equal(resData.ok, true);
  assert.equal(resData.method, "blob");
  assert.equal(createdBlobs.length, 1);
  assert.equal(clickedAnchors.length, 1);
  assert.match(clickedAnchors[0].href, /^blob:test\/1$/);
  assert.equal(clickedAnchors[0].download, "FxTrading_House_Slingshot_Checklist.pdf");
  assert.equal(clickedAnchors[0].target, "", "Blob download must NOT set target=_blank");
  assert.ok(toasts.some((m) => m.includes("FxTrading_House_Slingshot_Checklist.pdf")));

  // 2. /api/media/... -> appends ?download=1&filename=... so server returns Content-Disposition: attachment
  const dlUrl = pdfApi.buildPdfDownloadUrl("/api/media/pdfs/slingshot-l3.pdf", "Check list.pdf");
  assert.equal(dlUrl, "/api/media/pdfs/slingshot-l3.pdf?download=1&filename=Check%20list.pdf");

  const resMedia = await pdfApi.downloadStudyPdf({
    pdf: "/api/media/pdfs/slingshot-l3.pdf",
    pdfName: "Check list.pdf"
  });
  assert.equal(resMedia.ok, true);
  assert.equal(resMedia.method, "attachment");
  assert.equal(clickedAnchors[1].href, "/api/media/pdfs/slingshot-l3.pdf?download=1&filename=Check%20list.pdf");
  assert.equal(clickedAnchors[1].download, "Check list.pdf");
  assert.equal(clickedAnchors[1].target, "");

  // 3. Missing PDF -> graceful failure without throwing
  const resMissing = await pdfApi.downloadStudyPdf({ pdf: "", pdfName: "Check list.pdf" });
  assert.equal(resMissing.ok, false);
  assert.equal(resMissing.reason, "missing_file");
});

test("functions/api/media/[[key]].js returns Content-Disposition: attachment and application/pdf when ?download=1 is set", async () => {
  assert.equal(sanitizeDownloadFilename("../bad/Check list.pdf", "fallback.pdf"), ".. bad Check list.pdf");
  const hdr = buildAttachmentHeader("Check list.pdf", "pdfs/check.pdf");
  assert.match(hdr, /^attachment; filename="Check list\.pdf"; filename\*=UTF-8''Check%20list\.pdf$/);
  assert.match(mediaCors("https://www.bizgarh.com")["Access-Control-Expose-Headers"], /Content-Disposition/);

  const pdfBytes = Buffer.from("%PDF-1.4\n%test\n%%EOF\n");
  const fakeBucket = {
    async get(key) {
      if (key !== "pdfs/slingshot-checklist.pdf") return null;
      return {
        body: pdfBytes,
        size: pdfBytes.length,
        httpEtag: '"etag-pdf-1"',
        writeHttpMetadata(h) {
          h.set("Content-Type", "application/octet-stream");
        }
      };
    }
  };

  // With ?download=1&filename=... -> attachment header + application/pdf + nosniff
  const reqDl = new Request("https://www.bizgarh.com/api/media/pdfs/slingshot-checklist.pdf?download=1&filename=Slingshot%20Checklist.pdf", {
    method: "GET",
    headers: { Origin: "https://www.bizgarh.com" }
  });
  const resDl = await mediaOnRequest({
    request: reqDl,
    env: { MEDIA: fakeBucket },
    params: { key: ["pdfs", "slingshot-checklist.pdf"] }
  });
  assert.equal(resDl.status, 200);
  assert.equal(resDl.headers.get("Content-Type"), "application/pdf");
  assert.equal(resDl.headers.get("X-Content-Type-Options"), "nosniff");
  assert.match(resDl.headers.get("Content-Disposition") || "", /^attachment; filename="Slingshot Checklist\.pdf"/);

  // Without ?download=1 -> no attachment header
  const reqInline = new Request("https://www.bizgarh.com/api/media/pdfs/slingshot-checklist.pdf", {
    method: "GET",
    headers: { Origin: "https://www.bizgarh.com" }
  });
  const resInline = await mediaOnRequest({
    request: reqInline,
    env: { MEDIA: fakeBucket },
    params: { key: ["pdfs", "slingshot-checklist.pdf"] }
  });
  assert.equal(resInline.status, 200);
  assert.equal(resInline.headers.get("Content-Disposition"), null);
  assert.equal(resInline.headers.get("Content-Type"), "application/pdf");
});

test("catalog sanitizeLessonForRemote preserves PDFs up to 4 MB while keeping 200 KB cap for video/notes", () => {
  const pdf500k = "data:application/pdf;base64," + "A".repeat(500 * 1024);
  const kept = sanitizeLessonForRemote({ id: "p1", kind: "pdf", pdf: pdf500k, pdfName: "Check list.pdf" });
  assert.equal(kept.pdf, pdf500k);
  assert.equal(kept.pdfInline, undefined);

  const hugeVideo = "data:video/mp4;base64," + "B".repeat(250 * 1024);
  const strippedVid = sanitizeLessonForRemote({ id: "v1", kind: "video", src: hugeVideo });
  assert.equal(strippedVid.src, "");

  const hugePdf = "data:application/pdf;base64," + "C".repeat(4 * 1024 * 1024 + 512);
  const strippedPdf = sanitizeLessonForRemote({ id: "p2", kind: "pdf", pdf: hugePdf });
  assert.equal(strippedPdf.pdf, "");
  assert.equal(strippedPdf.pdfInline, true);
});

test("drm.js fullscreen exit + portal hiding, CSS light-theme modal, and desk265 cache-bust are wired", () => {
  const drmSrc = fs.readFileSync(path.join(REPO_ROOT, "js/drm.js"), "utf8");
  const cssSrc = fs.readFileSync(path.join(REPO_ROOT, "css/style.css"), "utf8");
  const courseHtml = fs.readFileSync(path.join(REPO_ROOT, "course.html"), "utf8");

  assert.match(drmSrc, /function exitFullscreenIfActive\(\)/);
  assert.match(drmSrc, /function showStudyMaterialModal\(decision\)/);
  assert.match(drmSrc, /exitFullscreenIfActive\(\);/);
  assert.match(drmSrc, /host\.style\.visibility = "hidden"/);
  assert.match(drmSrc, /id="lessonMaterialsBar"/);

  // Light theme modal styles (white card on crisp overlay, above .vdo-portal z-index 20)
  assert.match(cssSrc, /\.sm-modal\s*\{[\s\S]*?z-index:\s*2000/);
  assert.match(cssSrc, /\.sm-card\s*\{[\s\S]*?background:\s*#ffffff/);
  assert.match(cssSrc, /\.cr-study-bar\s*\{/);
  assert.match(cssSrc, /\.cd-pdf-badge/);

  // Cache-bust bumped to desk265
  assert.match(courseHtml, /\/css\/style\.css\?v=desk291/);
  assert.match(courseHtml, /\/js\/app\.js\?v=desk307/);
  assert.match(courseHtml, /\/js\/drm\.js\?v=desk267/);
});
