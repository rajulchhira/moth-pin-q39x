import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const app = fs.readFileSync(path.join(ROOT, "js/app.js"), "utf8").replace(/\r\n/g, "\n");
const pick = (name) => {
  const m = app.match(new RegExp(`function ${name}\\([\\s\\S]*?\\n}\\n`));
  assert.ok(m, `${name} is in app.js`);
  return m[0];
};
const { x, gap } = vm.runInNewContext(`${pick("traderStripX")}${pick("traderStripSpacing")}({ x: traderStripX, gap: traderStripSpacing })`);

test("experts strip: moves left, and a card only comes back once it is fully out of sight", () => {
  for (const [track, card, space] of [[1248, 220, 18], [370, 289, 14], [740, 200, 18]]) {
    for (let count = 2; count <= 9; count++) {
      const spacing = gap(track, card, space, count);
      assert.ok(spacing >= card + space);
      for (let i = 0; i < count; i++) {
        for (let off = 0; off < spacing * count * 1.2; off += 3) {
          const now = x(i, off, spacing, count, card);
          const next = x(i, off + 3, spacing, count, card);
          if (next < now) assert.ok(Math.abs(now - next - 3) < 1e-6);
          else {
            assert.ok(now <= -card + 3 + 1e-6, "left the strip on the left");
            assert.ok(next >= track - 3 - 1e-6, "comes back from outside the right edge");
          }
        }
      }
    }
  }
});

test("experts strip: one card per expert, never a copy", () => {
  assert.match(app, /mentorTrack\.innerHTML = `<div class="tr-rail">\$\{cards\}<\/div>`/);
  assert.doesNotMatch(app, /clone: true/);
});
