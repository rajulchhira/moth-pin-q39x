import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { normalizeInstructorsDoc, normalizeStaffDoc, readStaffDoc, staffPublicRoster } from "../functions/_shared/catalog.js";

const LOGO = "/img/bizgarh-avatar.png";

test("Sheliee and Tabrej get their photo wherever the Bizgarh logo stood in (desk408)", async () => {
  const staff = [
    { email: "a@example.com", name: "Sheliee Soni", photo: LOGO },
    { email: "b@example.com", name: "Tabrej Khan" },
    { email: "c@example.com", name: "Atif Ansari", photo: LOGO }
  ];
  const env = { SALES: { get: async () => JSON.stringify({ staff }) } };
  const roster = staffPublicRoster((await readStaffDoc(env)).doc.staff);
  assert.match(roster[0].photo, /^\/img\/instructors\/sheliee-soni\.jpg/);
  assert.match(roster[1].photo, /^\/img\/instructors\/tabrej-khan\.jpg/);
  assert.equal(roster[2].photo, LOGO);
  for (const r of roster.slice(0, 2)) assert.ok(fs.existsSync(new URL(".." + r.photo.split("?")[0], import.meta.url)));

  const { edits } = normalizeInstructorsDoc({ edits: {
    "sheliee-soni": { name: "Sheliee Soni", photo: LOGO, hidden: true },
    "tabrej-khan": { photo: "" },
    "anand-basu": { name: "Anand Basu", photo: "" }
  } });
  assert.match(edits["sheliee-soni"].photo, /sheliee-soni\.jpg/);
  assert.equal(edits["sheliee-soni"].hidden, true);
  assert.match(edits["tabrej-khan"].photo, /tabrej-khan\.jpg/);
  assert.equal(edits["anand-basu"].photo, "");
});

test("a photo uploaded in Control wins over the default one (desk408)", () => {
  const own = "data:image/jpeg;base64,AAAA";
  const { staff } = normalizeStaffDoc({ staff: [{ email: "b@example.com", name: "Tabrej Khan", photo: own }] });
  assert.equal(staff[0].photo, own);
});
