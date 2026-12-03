/**
 * Offline learners (sold before the course came online) are added to the live enrolled count
 * and are set per course from Control.
 */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const appSrc = fs.readFileSync(path.join(REPO_ROOT, "js/app.js"), "utf8");
const adminCourse = fs.readFileSync(path.join(REPO_ROOT, "js/admin-course.js"), "utf8");

function slice(startMarker, endMarker) {
  const a = appSrc.indexOf(startMarker);
  const b = appSrc.indexOf(endMarker, a);
  assert.ok(a >= 0 && b > a, startMarker);
  return appSrc.slice(a, b);
}

function makeCounter(counts, hydrated) {
  const src = slice("function formatLearnerCount(", "\nfunction getLearnerCountsDoc(")
    + slice("function courseLearnerCount(", "\n/** Count the \"Learners Enrolled\"");
  // eslint-disable-next-line no-new-func
  return new Function("getLearnerCountsDoc", "__learnerCountsHydrated",
    src + "\nreturn { courseLearnerCount, courseLearnersDisplay };")(() => ({ counts }), hydrated);
}

test("offline learners are added to the online count", () => {
  const { courseLearnerCount, courseLearnersDisplay } = makeCounter({ slingshot: 8 }, true);
  const c = { id: "slingshot", offlineLearners: 1199 };
  assert.equal(courseLearnerCount(c), 1207);
  assert.equal(courseLearnersDisplay(c), "1,207");
  assert.equal(courseLearnersDisplay({ id: "slingshot" }), "8");
});

test("offline learners show even before any online sale, and bad values are ignored", () => {
  const { courseLearnerCount, courseLearnersDisplay } = makeCounter({}, true);
  assert.equal(courseLearnersDisplay({ id: "x", offlineLearners: "1,199" }), "1,199");
  assert.equal(courseLearnerCount({ id: "x", offlineLearners: -5 }), 0);
  assert.equal(courseLearnerCount({ id: "x", offlineLearners: "abc" }), 0);
  assert.equal(courseLearnersDisplay({ id: "x" }), "New");
});

test("Control course page saves the offline learners field", () => {
  assert.match(adminCourse, /name="offlineLearners"/);
  assert.match(adminCourse, /offlineLearners: Math\.max\(0, Math\.floor\(Number\(form\.offlineLearners\?\.value\) \|\| 0\)\)/);
  assert.match(appSrc, /data-count-up="\$\{courseLearnerCount\(c\)\}"/);
  assert.match(appSrc, /animateLearnerCounts\(box\);/);
  const control = fs.readFileSync(path.join(REPO_ROOT, "control.html"), "utf8");
  assert.match(control, /admin-course\.js\?v=desk282/);
});
