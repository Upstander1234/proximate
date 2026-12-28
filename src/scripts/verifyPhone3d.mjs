// verifyPhone3d.mjs: the 3D phone's two sums, without a browser: the CSS transform that lays the
// screen on the handset, and the hand that holds it. node src/scripts/verifyPhone3d.mjs
import { readFileSync } from "node:fs";
import { quadMatrix, gripDirs } from "../sim3d/story/phone3d.js";

let passed = 0, failed = 0;
const ok = (name, cond) => { if (cond) passed++; else { failed++; console.log("FAIL", name); } };

// Where CSS puts a point of the box under matrix3d (column major, divided by w).
const map = (css, x, y) => {
  const m = css.slice(9, -1).split(",").map(Number);
  const w = m[3] * x + m[7] * y + m[15];
  return { x: (m[0] * x + m[4] * y + m[12]) / w, y: (m[1] * x + m[5] * y + m[13]) / w };
};
for (const quad of [
  [{ x: 100, y: 50 }, { x: 440, y: 50 }, { x: 440, y: 750 }, { x: 100, y: 750 }],
  [{ x: 560, y: 60 }, { x: 868, y: 66 }, { x: 890, y: 718 }, { x: 566, y: 731 }],
]) {
  const css = quadMatrix(340, 700, quad);
  [[0, 0], [340, 0], [340, 700], [0, 700]].forEach(([x, y], i) => {
    const p = map(css, x, y);
    ok(`corner ${i} lands on the screen face`, Math.hypot(p.x - quad[i].x, p.y - quad[i].y) < 0.1);
  });
}

const hand = JSON.parse(readFileSync(new URL("../../public/models/glove_hand.json", import.meta.url)));
const dirs = gripDirs(hand.bones);
ok("20 bone directions", dirs.length === 20);
ok("each one a unit vector", dirs.every((d) => Math.abs(d.length() - 1) < 1e-6));
ok("the fingers curl toward the palm", [7, 11, 15, 19].every((i) => dirs[i].y < -0.5));

console.log(`verifyPhone3d: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
