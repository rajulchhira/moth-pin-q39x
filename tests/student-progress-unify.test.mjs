/**
 * desk294: Control Users>Students and CRM Students must show the SAME progress %
 * via AdminCore.learnerCourseProgress / learnerOverallProgress (My Learning formula).
 *
 * Root cause of Kiran 50% vs 33%: Control used courseCompletion (watchable lessons);
 * CRM used marketing course.lessons (e.g. 6) → 2/4=50% vs 2/6≈33%.
 */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel) => fs.readFileSync(path.join(REPO_ROOT, rel), "utf8");

/** Mirror lms.js courseCompletion percent (My Learning). */
function myLearningPct(done, watchableTotal) {
  const total = Math.max(Number(watchableTotal) || 0, 1);
  return Math.min(100, Math.round((done / total) * 100));
}

/** Pre-desk294 CRM formula (marketing lesson count + one decimal). */
function legacyCrmPct(done, marketingLessons) {
  const total = Number(marketingLessons) || 0;
  if (!total) return 0;
  return Math.min(100, Math.round((done / total) * 1000) / 10);
}

test("Kiran-shaped case: My Learning/Control 50% is right; legacy CRM 33% was wrong", () => {
  // 2 completed of 4 real watchable lessons; marketing field still says 6.
  assert.equal(myLearningPct(2, 4), 50);
  assert.equal(Math.round(legacyCrmPct(2, 6)), 33);
  // 1 of 2 watchable vs 1 of 3 marketing also reproduces 50 vs 33.
  assert.equal(myLearningPct(1, 2), 50);
  assert.equal(Math.round(legacyCrmPct(1, 3)), 33);
});

test("AdminCore exposes one shared progress helper used by Control and CRM", () => {
  const core = read("js/admin-core.js");
  const app = read("js/admin-app.js");
  const crm = read("js/creator-crm.js");
  const lms = read("js/lms.js");

  assert.match(core, /AdminCore\.learnerCourseProgress\s*=/);
  assert.match(core, /AdminCore\.learnerOverallProgress\s*=/);
  assert.match(core, /courseCompletion/);
  assert.match(core, /desk294/);

  assert.match(lms, /Canonical lesson progress \(My Learning source of truth\)/);
  assert.match(lms, /const mail = String\(email \|\| ""\)\.trim\(\)\.toLowerCase\(\)/);

  assert.match(app, /AdminCore\.learnerOverallProgress/);
  assert.match(app, /AdminCore\.learnerCourseProgress/);

  assert.match(crm, /function courseProgressStats/);
  assert.match(crm, /AdminCore\.learnerCourseProgress/);
  assert.match(crm, /AdminCore\.learnerOverallProgress/);
  // Old CRM must not invent progress from Object.keys(lessons) / marketing count / fallback 8.
  assert.doesNotMatch(crm, /Object\.keys\(byUser\[courseId\]\.lessons\)/);
  assert.doesNotMatch(crm, /return 8;/);
  assert.doesNotMatch(crm, /Math\.round\(\(done \/ total\) \* 1000\) \/ 10/);
});

test("desk317 cache-bust loads shared progress assets on Control and Creator", () => {
  const control = read("control.html");
  const creator = read("creator.html");
  assert.match(control, /\/js\/lms\.js\?v=desk295/);
  assert.match(control, /\/js\/admin-core\.js\?v=desk317/);
  assert.match(control, /\/js\/creator-crm\.js\?v=desk317/);
  assert.match(control, /\/js\/admin-app\.js\?v=desk317/);
  assert.match(creator, /\/js\/lms\.js\?v=desk295/);
  assert.match(creator, /\/js\/admin-core\.js\?v=desk317/);
  assert.match(creator, /\/js\/creator-crm\.js\?v=desk317/);
  assert.match(read("learning.html"), /\/js\/lms\.js\?v=desk295/);
});
