import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const appSrc = fs.readFileSync(path.join(REPO_ROOT, "js/app.js"), "utf8");
const start = appSrc.indexOf("function reconcileSyllabus(");
const end = appSrc.indexOf("\nfunction syllabusFor(", start);
const fnSrc = appSrc.slice(start, end);

function makeReconcile(lessons) {
  // eslint-disable-next-line no-new-func
  return new Function("lessonsListForCourse", "lessonsAll", fnSrc + "\nreturn reconcileSyllabus;")(
    () => lessons,
    () => lessons.map((l) => ({ ...l, kind: l.kind || "video", published: l.published !== false }))
  );
}

// Live Slingshot shape on 2026-12-03: videos re-uploaded with new ids, syllabus still on old ids.
const LESSONS = [
  { id: "v-new1", t: "Stop Guessing", kind: "video", sectionId: "sec-0" },
  { id: "v-new2", t: "The Oversold Trap", kind: "video", sectionId: "sec-1" },
  { id: "v-pdf3", t: "Check List", kind: "pdf", sectionId: "sec-3" },
  { id: "v-new3", t: "Precision Entry", kind: "video", sectionId: "sec-3" },
  { id: "v-pdf4", t: "Complete Check List", kind: "pdf", sectionId: "sec-4" },
  { id: "v-new4", t: "Backtest", kind: "video", sectionId: "sec-4" }
];
const STALE = {
  sections: [
    { id: "sec-0", title: "Introduction", items: [{ lessonId: "v-old1", kind: "video", published: true }] },
    { id: "sec-1", title: "Lesson 2", items: [{ lessonId: "v-old2", kind: "video", published: true }] },
    { id: "sec-3", title: "Lesson 3", items: [{ lessonId: "v-old3", kind: "video", published: true }, { lessonId: "v-pdf3", kind: "pdf", published: true }] },
    { id: "sec-4", title: "Lesson 4", items: [{ lessonId: "v-old4", kind: "video", published: true }, { lessonId: "v-pdf4", kind: "pdf", published: true }] }
  ]
};

test("stale syllabus ids are re-attached to lessons by sectionId, keeping order and kind", () => {
  const out = makeReconcile(LESSONS)("slingshot", STALE);
  assert.deepEqual(out.sections.map((s) => s.items.map((i) => i.lessonId)), [
    ["v-new1"], ["v-new2"], ["v-new3", "v-pdf3"], ["v-new4", "v-pdf4"]
  ]);
  assert.deepEqual(out.sections.map((s) => s.title), ["Introduction", "Lesson 2", "Lesson 3", "Lesson 4"]);
});

test("a syllabus that already lists every lesson is returned unchanged", () => {
  const good = { sections: [{ id: "sec-0", title: "All", items: LESSONS.map((l) => ({ lessonId: l.id, kind: l.kind })) }] };
  assert.equal(makeReconcile(LESSONS)("slingshot", good), good);
});

test("lessons with an unknown section join the last section; hidden slots stay hidden", () => {
  const lessons = [
    { id: "a", kind: "video", sectionId: "s1" },
    { id: "b", kind: "video", sectionId: "gone" }
  ];
  const sy = { sections: [{ id: "s1", title: "One", items: [{ lessonId: "old", kind: "video", published: false }] }] };
  const out = makeReconcile(lessons)("c", sy);
  assert.deepEqual(out.sections[0].items.map((i) => [i.lessonId, i.published]), [["a", false], ["b", true]]);
});

test("course pages load the reconciling app.js build", () => {
  for (const page of ["course.html", "learning.html", "control.html"]) {
    const html = fs.readFileSync(path.join(REPO_ROOT, page), "utf8");
    const bust = page === "control.html" ? "desk316" : "desk316";
    assert.ok(html.includes(`/js/app.js?v=${bust}`), page + " missing app.js ?" + bust);
  }
});
