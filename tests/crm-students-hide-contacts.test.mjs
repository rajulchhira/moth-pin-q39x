/**
 * desk293: CRM Overview > Students must not show student email/mobile
 * (table, profile drawer, search, data-*). Control Users > Students keeps them.
 */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel) => fs.readFileSync(path.join(REPO_ROOT, rel), "utf8");

function studentsViewSlice(crmSrc) {
  const start = crmSrc.indexOf("function studentsSheetHTML");
  const end = crmSrc.indexOf("function renderAnalytics");
  assert.ok(start > 0 && end > start, "students view helpers missing");
  return crmSrc.slice(start, end);
}

function profilePanelSlice(crmSrc) {
  const start = crmSrc.indexOf("function renderStudentProfilePanel");
  const end = crmSrc.indexOf("function openStudentProfile");
  assert.ok(start > 0 && end > start, "student profile panel missing");
  return crmSrc.slice(start, end);
}

function buildBundleSlice(crmSrc) {
  const start = crmSrc.indexOf("function buildStudentsBundle");
  const end = crmSrc.indexOf("function closeStudentProfile");
  assert.ok(start > 0 && end > start, "buildStudentsBundle missing");
  return crmSrc.slice(start, end);
}

test("CRM Overview Students sheet has no Mobile/Email columns or contact cells", () => {
  const sheet = studentsViewSlice(read("js/creator-crm.js"));
  assert.match(sheet, /<th>Name<\/th>/);
  assert.match(sheet, /<th>Registration date<\/th>/);
  assert.doesNotMatch(sheet, /<th>Mobile<\/th>/);
  assert.doesNotMatch(sheet, /<th>Email<\/th>/);
  assert.doesNotMatch(sheet, /r\.mobile/);
  assert.doesNotMatch(sheet, /r\.email/);
  assert.doesNotMatch(sheet, /r\.mobileRaw/);
  assert.match(sheet, /placeholder="Name, course"/);
  assert.doesNotMatch(sheet, /placeholder="Name, email, mobile, course"/);
  // Search must not include email/mobile fields
  assert.match(sheet, /\[r\.name, r\.courseEnrolled, r\.courseList\]/);
  assert.doesNotMatch(sheet, /r\.email, r\.mobile/);
});

test("CRM student profile drawer omits Mobile and Email identity fields", () => {
  const panel = profilePanelSlice(read("js/creator-crm.js"));
  assert.match(panel, /<span>Name<\/span>/);
  assert.match(panel, /<span>Registration<\/span>/);
  assert.doesNotMatch(panel, /<span>Mobile<\/span>/);
  assert.doesNotMatch(panel, /<span>Email<\/span>/);
  assert.doesNotMatch(panel, /row\.mobile/);
  assert.doesNotMatch(panel, /row\.email/);
});

test("CRM Students DOM uses opaque tokens — no email in data-* attributes", () => {
  const crm = read("js/creator-crm.js");
  const sheet = studentsViewSlice(crm);
  const open = crm.slice(
    crm.indexOf("function openStudentProfile"),
    crm.indexOf("function studentsSheetHTML")
  );
  const bundle = buildBundleSlice(crm);

  assert.match(bundle, /r\.token = "st"/);
  assert.match(sheet, /data-crm-student="\$\{esc\(r\.token\)\}"/);
  assert.match(sheet, /data-crm-student-txn="\$\{esc\(r\.token\)\}"/);
  assert.match(sheet, /data-crm-student-support="\$\{esc\(r\.token\)\}"/);
  assert.doesNotMatch(sheet, /data-crm-student="\$\{esc\(r\.key\)\}"/);
  assert.doesNotMatch(sheet, /data-crm-student-txn="\$\{esc\(r\.key\)\}"/);
  assert.doesNotMatch(open, /dataset\.studentEmail/);
  assert.match(open, /dataset\.studentToken/);
  assert.match(open, /r\.token === tok/);
  // Bundle must not attach display mobile/email fields for the roster
  assert.doesNotMatch(bundle, /mobile:\s*fmtMobile/);
  assert.doesNotMatch(bundle, /mobileRaw:/);
  assert.doesNotMatch(bundle, /email:\s*s\.email/);
});

test("Control Users > Students still shows Email + Mobile (unchanged)", () => {
  const app = read("js/admin-app.js");
  assert.match(app, /\["Student","Email","Mobile","Status","Attribution","Enrolls","Progress","Joined","Actions"\]/);
  assert.match(app, /function studentPhone/);
  assert.match(app, /ad-stu-mobile/);
  assert.match(app, /Mobile:/);
  assert.match(app, /label:\s*"Mobile"/);
});

test("desk295 cache-bust loads creator-crm on Control and Creator pages", () => {
  const control = read("control.html");
  const creator = read("creator.html");
  assert.match(control, /\/js\/creator-crm\.js\?v=desk316/);
  assert.match(creator, /\/js\/creator-crm\.js\?v=desk316/);
  assert.match(read("js/creator-crm.js"), /desk293 hides Overview>Students email\/mobile/);
});
