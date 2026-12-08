/**
 * desk305: public "Learn from Stock Market Experts" is opt-in only.
 * New sub-admins/creators default off; editors never show; published-course
 * instructors (e.g. Rehan / Slingshot) stay listed without a toggle.
 */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

import { staffPublicRoster } from "../functions/_shared/catalog.js";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel) => fs.readFileSync(path.join(REPO_ROOT, rel), "utf8");

test("Control Admins drawer has Show on public site as expert toggle default off", () => {
  const app = read("js/admin-app.js");
  assert.match(app, /Show on public site as expert/);
  assert.match(app, /name="showAsExpert"/);
  assert.match(app, /showAsExpert:\s*keepRole === "editor" \? false : !!face\.showAsExpert/);
  assert.match(app, /showAsExpert:\s*false/);
  assert.doesNotMatch(app, /Show on the public Instructors page/);
  // Expert toggle lives on Edit drawer, not on New creator create form.
  assert.match(app, /isEditor \? "" : instructorFaceFieldsHTML/);
  assert.match(app, /New creator/);
  assert.doesNotMatch(app.slice(app.indexOf('id="addStaffForm"'), app.indexOf('id="addEditorForm"')), /showAsExpert/);
});

test("normalizeStaff forces showAsExpert false for editors and defaults off", () => {
  const core = read("js/admin-core.js");
  assert.match(core, /const showAsExpert = role === "editor" \? false : !!s\.showAsExpert/);
});

test("staffPublicRoster projects showAsExpert and zeros it for editors", () => {
  const roster = staffPublicRoster([
    { email: "rehan@x.com", name: "Rehan", role: "subadmin", showAsExpert: true, password: "secret" },
    { email: "anand@x.com", name: "Anand", role: "subadmin", showAsExpert: false, password: "secret" },
    { email: "ed@x.com", name: "Ed", role: "editor", showAsExpert: true, password: "secret" }
  ]);
  const by = Object.fromEntries(roster.map((r) => [r.email, r]));
  assert.equal(by["rehan@x.com"].showAsExpert, true);
  assert.equal(by["anand@x.com"].showAsExpert, false);
  assert.equal(by["ed@x.com"].showAsExpert, false);
  assert.equal(by["rehan@x.com"].password, undefined);
});

test("allMentors / staffShowsOnPublicExperts: opt-in, courses grandfather, editors never", () => {
  const appSrc = read("js/app.js");
  assert.match(appSrc, /function staffShowsOnPublicExperts/);
  assert.match(appSrc, /function staffHasPublishedInstructorCourses/);
  assert.match(appSrc, /if \(!staffShowsOnPublicExperts\(raw\)\) return;/);
  assert.match(appSrc, /role === "editor"/);

  // Extract + evaluate the two helpers with a tiny stubbed allCourses.
  const start = appSrc.indexOf("function staffHasPublishedInstructorCourses");
  const end = appSrc.indexOf("function allMentors()");
  assert.ok(start > 0 && end > start);
  const snippet = appSrc.slice(start, end);
  const sandbox = {
    allCourses: () => [
      { id: "slingshot", title: "Slingshot", instructor: "Rehan Khan", status: "published" },
      { id: "draft", title: "Draft", instructor: "Ghost", status: "unlisted", unpublished: true }
    ],
    isCoursePubliclyListed: (c) => !!(c && !c.unpublished && c.status !== "unlisted" && !c.deleted),
    instructorEditFor: () => ({}),
    normalizeMentorEmail: (e) => String(e || "").trim().toLowerCase(),
    isDemoMentorEmail: () => false
  };
  vm.createContext(sandbox);
  vm.runInContext(snippet, sandbox);

  assert.equal(
    sandbox.staffShowsOnPublicExperts({
      name: "Rehan Khan",
      email: "rrehann3377@gmail.com",
      role: "subadmin",
      status: "active",
      showAsExpert: false
    }),
    true,
    "Rehan stays via published Slingshot without toggle"
  );
  assert.equal(
    sandbox.staffShowsOnPublicExperts({
      name: "Anand Basu",
      email: "anandbasu.official@gmail.com",
      role: "subadmin",
      status: "active",
      creatorEnabled: true,
      showAsExpert: false
    }),
    false,
    "Anand (no published courses, no opt-in) must not show"
  );
  assert.equal(
    sandbox.staffShowsOnPublicExperts({
      name: "Anand Basu",
      email: "anandbasu.official@gmail.com",
      role: "subadmin",
      status: "active",
      showAsExpert: true
    }),
    true,
    "Anand shows only when owner opts in"
  );
  assert.equal(
    sandbox.staffShowsOnPublicExperts({
      name: "Priya Editor",
      email: "editor@bizgarh.in",
      role: "editor",
      status: "active",
      showAsExpert: true
    }),
    false,
    "editors never show even if flag is stuck on"
  );
  assert.equal(
    sandbox.staffShowsOnPublicExperts({
      name: "Ghost",
      email: "ghost@bizgarh.in",
      role: "subadmin",
      status: "active",
      showAsExpert: false
    }),
    false,
    "unpublished-only instructor does not grandfather"
  );
});

test("desk307 cache-bust on public app.js and Control admin bundle", () => {
  assert.match(read("index.html"), /\/js\/app\.js\?v=desk307/);
  assert.match(read("control.html"), /\/js\/admin-app\.js\?v=desk307/);
  assert.match(read("control.html"), /\/js\/admin-core\.js\?v=desk307/);
  assert.match(read("control.html"), /\/js\/app\.js\?v=desk307/);
});

test("Admins create UI is separate New creator / New editor with minimal fields", () => {
  const app = read("js/admin-app.js");
  const createStart = app.indexOf('id="addStaffForm"');
  const createEnd = app.indexOf('id="addEditorForm"');
  assert.ok(createStart > 0 && createEnd > createStart);
  const create = app.slice(createStart, createEnd);
  assert.match(create, /New creator/);
  assert.match(create, /Create creator/);
  assert.doesNotMatch(create, /New sub-admin|Host photo|Public bio|showAsExpert|creatorEnabled|Also let them sell/);
  assert.doesNotMatch(create, /name="photo"|name="photoFile"|instructorFaceFieldsHTML/);
  assert.match(create, /name="name"/);
  assert.match(create, /name="email"/);
  assert.match(create, /name="password"/);

  const editorBlock = app.slice(createEnd, createEnd + 1200);
  assert.match(editorBlock, /New editor/);
  assert.match(editorBlock, /Create editor/);
  assert.match(editorBlock, /name="name"/);
  assert.match(editorBlock, /name="email"/);
  assert.match(editorBlock, /name="password"/);
  assert.doesNotMatch(editorBlock, /showAsExpert|Host photo|Public bio/);

  // Create path forces creator + showAsExpert false; referral code auto.
  assert.match(app, /New creator form is minimal/);
  assert.match(app, /showAsExpert:\s*false/);
  assert.match(app, /creatorEnabled = true/);
  assert.match(app, /referralCode:\s*code/);

  // Edit drawer still has photo + expert toggle (unchanged).
  const editStart = app.indexOf('id="editStaffForm"');
  assert.ok(editStart > 0);
  const edit = app.slice(editStart, editStart + 4500);
  assert.match(edit, /Photo URL/);
  assert.match(edit, /Upload photo/);
  assert.match(edit, /instructorFaceFieldsHTML\(\{[\s\S]*showAsExpert:\s*!!s\.showAsExpert/);
  assert.match(app, /Show on public site as expert/);
});
