/**
 * desk313: public "Learn from Stock Market Experts" follows the existing
 * Control "Show on the public Instructors page" checkbox (showPublic →
 * instructor edit.hidden + staff showAsExpert). Published-course instructors
 * still grandfather. Editors never show. Create form UI stays as on main.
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

test("New sub-admin create form matches main (Host photo + Instructors checkbox)", () => {
  const app = read("js/admin-app.js");
  const createStart = app.indexOf('id="addStaffForm"');
  const createEnd = app.indexOf("const cards = rows.map");
  assert.ok(createStart > 0 && createEnd > createStart);
  const create = app.slice(createStart, createEnd);
  assert.match(create, /New sub-admin/);
  assert.match(create, /Host photo/);
  assert.match(create, /name="photo"/);
  assert.match(create, /name="photoFile"/);
  assert.match(create, /Public bio/);
  assert.match(create, /Also let them sell as a creator/);
  assert.match(create, /Create sub-admin/);
  assert.doesNotMatch(create, /New creator|Create creator|New editor|Create editor|addEditorForm/);
  assert.match(app, /Show on the public Instructors page/);
  assert.match(app, /name="showPublic"/);
  assert.doesNotMatch(app, /Show on public site as expert/);
  assert.doesNotMatch(app, /id="addEditorForm"|New editor|Create editor/);
});

test("create + edit save mirror showPublic checkbox into showAsExpert", () => {
  const app = read("js/admin-app.js");
  assert.match(app, /showAsExpert:\s*!face\.hidden/);
  assert.match(app, /showAsExpert:\s*keepRole === "editor" \? false : !face\.hidden/);
  assert.match(app, /hidden:\s*!\(f\.showPublic/);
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

test("allMentors / staffShowsOnPublicExperts: Instructors checkbox, courses, editors", () => {
  const appSrc = read("js/app.js");
  assert.match(appSrc, /function staffShowsOnPublicExperts/);
  assert.match(appSrc, /function staffHasPublishedInstructorCourses/);
  assert.match(appSrc, /if \(!staffShowsOnPublicExperts\(raw\)\) return;/);
  assert.match(appSrc, /role === "editor"/);
  assert.match(appSrc, /typeof edit\.hidden === "boolean"/);

  const start = appSrc.indexOf("function staffHasPublishedInstructorCourses");
  const end = appSrc.indexOf("function allMentors()");
  assert.ok(start > 0 && end > start);
  const snippet = appSrc.slice(start, end);

  const edits = {
    "anandbasu.official@gmail.com": { hidden: false, name: "Anand Basu" },
    "hidden@x.com": { hidden: true, name: "Hidden Host" }
  };
  const sandbox = {
    allCourses: () => [
      { id: "slingshot", title: "Slingshot", instructor: "Rehan Khan", status: "published" },
      { id: "draft", title: "Draft", instructor: "Ghost", status: "unlisted", unpublished: true }
    ],
    isCoursePubliclyListed: (c) => !!(c && !c.unpublished && c.status !== "unlisted" && !c.deleted),
    instructorEditFor: (name, email) => {
      const mail = String(email || "").trim().toLowerCase();
      if (edits[mail]) return edits[mail];
      return {};
    },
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
    true,
    "Anand shows when Instructors checkbox left him with hidden:false"
  );
  assert.equal(
    sandbox.staffShowsOnPublicExperts({
      name: "Hidden Host",
      email: "hidden@x.com",
      role: "subadmin",
      status: "active",
      showAsExpert: false
    }),
    false,
    "unchecked Instructors checkbox (hidden:true) keeps them off experts"
  );
  assert.equal(
    sandbox.staffShowsOnPublicExperts({
      name: "Flag Only",
      email: "flag@x.com",
      role: "subadmin",
      status: "active",
      showAsExpert: true
    }),
    true,
    "staff.showAsExpert alone still works"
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
});

test("desk313 cache-bust on public app.js and Control admin bundle", () => {
  assert.match(read("index.html"), /\/js\/app\.js\?v=desk313/);
  assert.match(read("control.html"), /\/js\/admin-app\.js\?v=desk313/);
  assert.match(read("control.html"), /\/js\/admin-core\.js\?v=desk313/);
  assert.match(read("control.html"), /\/js\/app\.js\?v=desk313/);
});
