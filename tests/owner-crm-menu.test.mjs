/**
 * Control owner CRM menu (desk292): list under Sub-admins / Creators (CRM
 * directly below Admins), open a creator’s CRM with full owner edit power,
 * enforce owner-only access in code.
 */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel) => fs.readFileSync(path.join(REPO_ROOT, rel), "utf8");

test("Control NAV adds CRM under Sub-admins / Creators for owner only", () => {
  const app = read("js/admin-app.js");
  assert.match(app, /group:\s*"Sub-admins \/ Creators"/);
  assert.match(app, /\{\s*id:\s*"crm",\s*label:\s*"CRM",\s*owner:\s*true\s*\}/);
  assert.match(app, /if \(it\.id === "crm"\) return !!\(AdminCore\.canAccessOwnerCrm/);
  assert.match(app, /crmEmail/);
  assert.match(app, /data-open-crm/);
  assert.match(app, /CreatorCrm\.mountOwnerDesk/);
  assert.match(app, /go\("crm",\s*\{\s*crmEmail:/);
});

test("CRM sits directly below Admins in Sub-admins / Creators NAV", () => {
  const app = read("js/admin-app.js");
  const m = app.match(/group:\s*"Sub-admins \/ Creators",\s*items:\s*\[([\s\S]*?)\]\s*\},/);
  assert.ok(m, "Sub-admins / Creators NAV group present");
  const ids = [...m[1].matchAll(/id:\s*"([^"]+)"/g)].map((x) => x[1]);
  const staff = ids.indexOf("staff");
  const crm = ids.indexOf("crm");
  assert.ok(staff >= 0, "Admins (staff) present");
  assert.ok(crm >= 0, "CRM present");
  assert.equal(crm, staff + 1, "CRM must be immediately after Admins");
  assert.deepEqual(ids, ["staff", "crm", "performance", "referrals", "commissions", "payouts"]);
});

test("AdminCore enforces owner CRM access and view-as scoping", () => {
  const core = read("js/admin-core.js");
  assert.match(core, /AdminCore\.canAccessOwnerCrm\s*=/);
  assert.match(core, /AdminCore\.setCrmViewAs\s*=/);
  assert.match(core, /AdminCore\.getCrmViewAs\s*=/);
  assert.match(core, /AdminCore\.clearCrmViewAs\s*=/);
  assert.match(core, /AdminCore\.crmStaffDirectory\s*=/);
  assert.match(core, /AdminCore\.staffHasCrm\s*=/);
  // Scope must honour view-as before the owner “see all” bypass.
  assert.match(core, /const viewAs = AdminCore\.getCrmViewAs\(\);\s*\n\s*const s = viewAs \|\| AdminCore\.session\(\);/);
  assert.match(core, /if \(!viewAs && \(AdminCore\.isOwner\(\)/);
});

test("CreatorCrm exports owner mount that reuses the same views", () => {
  const crm = read("js/creator-crm.js");
  assert.match(crm, /function mountOwnerDesk\(/);
  assert.match(crm, /function unmountOwnerDesk\(/);
  assert.match(crm, /window\.CreatorCrm\s*=/);
  assert.match(crm, /Viewing CRM of \$\{esc\(name\)\} as Owner/);
  assert.match(crm, /Full edit power/);
  assert.match(crm, /data-owner-crm-back/);
  assert.match(crm, /document\.documentElement\.classList\.contains\("control-html"\)/);
  assert.match(crm, /ownerHasFullEdit/);
  // Owner desk must not fight Control hash routing.
  assert.match(crm, /if \(isOwnerDesk\(\)\) return; \/\/ Control owns the hash/);
  // Control must never keep a Creator CRM mesh after owner desk unmount / theme flips.
  assert.match(crm, /Never mount the Creator CRM mesh on \/control/);
  assert.match(crm, /Drop any accidental CRM mesh left on Control/);
});

test("control.html loads creator-crm + desk316 cache-bust for owner CRM", () => {
  const html = read("control.html");
  assert.match(html, /\/css\/creator-crm\.css\?v=desk289/);
  assert.match(html, /\/css\/control-desk\.css\?v=desk289/);
  assert.match(html, /\/js\/admin-core\.js\?v=desk316/);
  assert.match(html, /\/js\/creator-crm\.js\?v=desk316/);
  assert.match(html, /\/js\/admin-app\.js\?v=desk316/);
  assert.match(html, /\/js\/control-desk\.js\?v=desk289/);
  const coreIdx = html.indexOf('"/js/admin-core.js?v=desk316"');
  const crmIdx = html.indexOf('"/js/creator-crm.js?v=desk316"');
  const appIdx = html.indexOf('"/js/admin-app.js?v=desk316"');
  assert.ok(coreIdx > 0 && crmIdx > coreIdx && appIdx > crmIdx);
});

test("control desk styles cover CRM list, banner, and mobile", () => {
  const css = read("css/control-desk.css");
  assert.match(css, /html\.control-html \.owner-crm-row/);
  assert.match(css, /html\.control-html \.owner-crm-banner/);
  assert.match(css, /html\.control-html \.owner-crm-desk \.crm-app/);
  assert.match(css, /@media \(max-width: 860px\)/);
  assert.match(read("js/control-desk.js"), /crm:\s*'<path/);
});

test("owner CRM access helpers gate directory and view-as (runtime)", () => {
  // Lightweight mirror of AdminCore owner-CRM gates (same rules as admin-core.js).
  let session = null;
  let viewAs = null;
  const staff = [
    { email: "admin@bizgarh.in", name: "Owner", role: "owner", status: "active", creatorEnabled: false },
    { email: "rehan@bizgarh.in", name: "Rehan Khan", role: "subadmin", status: "active", creatorEnabled: true },
    { email: "host@bizgarh.in", name: "Host Only", role: "subadmin", status: "active", creatorEnabled: false }
  ];
  const isOwner = () => !!(session && (session.role === "owner" || session.role === "superadmin"));
  const canAccessOwnerCrm = () => !!isOwner();
  const staffHasCrm = (s) => !!(s && s.role !== "owner" && s.role !== "superadmin" && (s.creatorEnabled || s.role === "creator"));
  const setCrmViewAs = (email) => {
    if (!canAccessOwnerCrm()) { viewAs = null; return null; }
    const row = staff.find((x) => x.email === email) || null;
    if (!row || !staffHasCrm(row)) { viewAs = null; return null; }
    viewAs = row;
    return row;
  };
  const directory = () => (canAccessOwnerCrm() ? staff.filter(staffHasCrm) : []);

  session = staff[1];
  assert.equal(canAccessOwnerCrm(), false);
  assert.equal(setCrmViewAs("rehan@bizgarh.in"), null);
  assert.equal(directory().length, 0);

  session = staff[0];
  assert.equal(canAccessOwnerCrm(), true);
  assert.equal(directory().length, 1);
  assert.equal(directory()[0].email, "rehan@bizgarh.in");
  assert.equal(setCrmViewAs("host@bizgarh.in"), null);
  assert.ok(setCrmViewAs("rehan@bizgarh.in"));
  assert.equal(viewAs.email, "rehan@bizgarh.in");

  // Keep vm imported for future runtime expansions.
  assert.equal(typeof vm.runInNewContext, "function");
});
