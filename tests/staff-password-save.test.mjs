/** desk423: a password set in Control is never lost to another save of the admin list. */
import test from "node:test";
import assert from "node:assert/strict";
import "./cloudflare-sockets-loader.mjs";

const { prepareStaffRosterForWrite, loginStaff, stripStaffSecrets } = await import("../functions/_shared/staff-auth.js");
const { STAFF_KV_KEY, writeStaffDoc } = await import("../functions/_shared/catalog.js");

const EMAIL = "atif@example.com";
const ROW = { email: EMAIL, name: "Atif", role: "subadmin", status: "active", creatorEnabled: true };

function makeEnv() {
  const store = new Map();
  return {
    SALES: {
      store,
      async get(k) { return store.has(k) ? store.get(k) : null; },
      async put(k, v) { store.set(k, String(v)); },
      async delete(k) { store.delete(k); }
    }
  };
}
async function save(env, row, extra = {}) {
  const prepared = await prepareStaffRosterForWrite(env, { staff: row ? [{ ...ROW, ...row }] : [], grantedEmails: [], ...extra });
  await writeStaffDoc(env, prepared, "owner@example.com");
  return prepared;
}
const works = async (env, pw) => (await loginStaff(env, EMAIL, pw)).ok;

test("two saves at once keep the new password", async () => {
  const env = makeEnv();
  await save(env, { password: "First#1234", passwordReset: true });
  await Promise.all([save(env, { password: "Second#1234", passwordReset: true }), save(env, {})]);
  assert.equal(await works(env, "Second#1234"), true);
  assert.equal(await works(env, "First#1234"), false);
});

test("an old copy of the list written back later does not bring the old password back", async () => {
  const env = makeEnv();
  await save(env, { password: "First#1234", passwordReset: true });
  const old = env.SALES.store.get(STAFF_KV_KEY);
  await save(env, { password: "Second#1234", passwordReset: true });
  env.SALES.store.set(STAFF_KV_KEY, old);
  assert.equal(await works(env, "Second#1234"), true);
  assert.equal(await works(env, "First#1234"), false);
});

test("accounts from before keep their password, and the newest one wins", async () => {
  const env = makeEnv();
  await save(env, { password: "First#1234", passwordReset: true });
  const doc = JSON.parse(env.SALES.store.get(STAFF_KV_KEY));
  delete doc.staff[0].passwordAt;
  env.SALES.store.clear();
  env.SALES.store.set(STAFF_KV_KEY, JSON.stringify(doc));
  assert.equal(await works(env, "First#1234"), true);
  await save(env, {});
  assert.equal(await works(env, "First#1234"), true);
  await save(env, { password: "Stale#1234" }); // not an explicit reset
  assert.equal(await works(env, "Stale#1234"), false);
  await save(env, { password: "Second#1234", passwordReset: true });
  assert.equal(await works(env, "Second#1234"), true);
});

test("the answer names whose password was stored; a retired one is not", async () => {
  const env = makeEnv();
  assert.deepEqual((await save(env, { password: "First#1234", passwordReset: true })).passwordsSaved, [EMAIL]);
  assert.deepEqual((await save(env, {})).passwordsSaved, []);
  assert.deepEqual((await save(env, { password: "admin123", passwordReset: true })).passwordsSaved, []);
  assert.equal(await works(env, "First#1234"), true);
});

test("a deleted admin's password goes too, and no secret leaves the server", async () => {
  const env = makeEnv();
  await save(env, { password: "First#1234", passwordReset: true });
  const row = JSON.parse(env.SALES.store.get(STAFF_KV_KEY)).staff[0];
  assert.deepEqual(Object.keys(stripStaffSecrets(row)).filter((k) => /password/i.test(k)), ["hasPassword"]);
  await save(env, null, { removed: [EMAIL] });
  assert.equal([...env.SALES.store.keys()].some((k) => k.includes(EMAIL)), false);
  assert.equal(await works(env, "First#1234"), false);
});

test("desk424: Atif and Tabrej sign in with @bizgarh.in; the account behind it stays the same", async () => {
  for (const who of ["atif", "tabrej"]) {
    const env = makeEnv();
    await save(env, { email: who + "@bizgarh.com", password: "First#1234", passwordReset: true });
    const r = await loginStaff(env, who + "@bizgarh.in", "First#1234");
    assert.equal(r.ok, true);
    assert.equal(r.staff.email, who + "@bizgarh.com");
    assert.equal((await loginStaff(env, who + "@bizgarh.in", "Wrong#1234")).ok, false);
  }
  const env = makeEnv();
  await save(env, { email: "someone@bizgarh.com", password: "First#1234", passwordReset: true });
  assert.equal((await loginStaff(env, "someone@bizgarh.in", "First#1234")).ok, false);
});

test("suspended accounts still cannot sign in", async () => {
  const env = makeEnv();
  await save(env, { password: "First#1234", passwordReset: true, status: "suspended" });
  assert.equal((await loginStaff(env, EMAIL, "First#1234")).code, "inactive");
});

test("desk428: spaces around a password do not matter, neither when it is set nor at login", async () => {
  const env = makeEnv();
  const saved = await save(env, { password: " Space#1234 ", passwordReset: true });
  assert.deepEqual(saved.passwordsSaved, [EMAIL]);
  for (const typed of ["Space#1234", "Space#1234 ", "  Space#1234", "\u00a0Space#1234\n"]) assert.equal(await works(env, typed), true, JSON.stringify(typed));
  for (const typed of ["Space #1234", "space#1234", "   "]) assert.equal(await works(env, typed), false, JSON.stringify(typed));
});

test("desk428: a password stored earlier with a space in it still works as typed", async () => {
  const env = makeEnv();
  await save(env, { password: "First#1234", passwordReset: true });
  const { hashPassword } = await import("../functions/_shared/auth-users.js");
  const key = "staff_pw:" + EMAIL;
  const rec = JSON.parse(env.SALES.store.get(key));
  rec.passwordHash = await hashPassword("Old#1234 ", rec.passwordSalt, rec.passwordIterations);
  rec.passwordAt = new Date(Date.now() + 1000).toISOString();
  env.SALES.store.set(key, JSON.stringify(rec));
  assert.equal(await works(env, "Old#1234 "), true);
});

test("desk428: only spaces never change a password, and a retired one stays out with a space added", async () => {
  const env = makeEnv();
  await save(env, { password: "First#1234", passwordReset: true });
  for (const bad of ["     ", "admin123 "]) {
    assert.deepEqual((await save(env, { password: bad, passwordReset: true })).passwordsSaved, []);
    assert.equal(await works(env, bad), false);
  }
  assert.equal(await works(env, "First#1234"), true);
});
