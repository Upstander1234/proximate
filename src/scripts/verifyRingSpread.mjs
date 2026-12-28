// verifyRingSpread.mjs: two-sided checks for src/sim3d/ui/ringSpread.js, the separation
// that keeps the interaction ring's root labels from overlapping. Run:
//   node src/scripts/verifyRingSpread.mjs
import { spreadBoxes, anyOverlap } from "../sim3d/ui/ringSpread.js";

let passed = 0, failed = 0;
const ok = (cond, name, detail = "") => {
  if (cond) { passed++; console.log(`PASS ${name}`); } else { failed++; console.log(`FAIL ${name}${detail ? `: ${detail}` : ""}`); }
};

// ---- two boxes ----------------------------------------------------------
{
  const a = { x: 0, y: 0, w: 200, h: 30 }, b = { x: 40, y: 4, w: 200, h: 30 };
  ok(anyOverlap([a, b]), "fixture: two boxes overlap before spreading");
  spreadBoxes([a, b]);
  ok(!anyOverlap([a, b]), "overlapping boxes are separated");
  ok(Math.abs(b.x - a.x) >= 200 || Math.abs(b.y - a.y) >= 30, "the separation keeps the gap");
}
{
  const a = { x: 0, y: 0, w: 100, h: 30 }, b = { x: 300, y: 0, w: 100, h: 30 };
  const before = [a.x, a.y, b.x, b.y].join(",");
  spreadBoxes([a, b]);
  ok([a.x, a.y, b.x, b.y].join(",") === before, "boxes already clear of each other do not move");
}
{
  const a = { x: 10, y: 10, w: 80, h: 30 };
  spreadBoxes([a]);
  ok(a.x === 10 && a.y === 10, "a lone box does not move");
}

// ---- the ring's real shape: labels on a circle of radius 150 -------------
// Widths are rough: 9 px per character at the pill font plus its padding and arrow.
const labels = [
  "Pick up the trauma bag", "Ask your partner", "Pick up the airway bag", "Monitor",
  "Pick up the drug box", "Move them somewhere you can work", "Talk to the patient",
  "Put on gloves", "Responsiveness and exam", "Breathing", "Airway", "Circulation",
  "Head-to-toe survey", "Medications",
];
const R = 150, n = labels.length;
const ring = labels.map((text, i) => {
  const a = -Math.PI / 2 + (i * 2 * Math.PI) / n;
  return { x: Math.cos(a) * R, y: Math.sin(a) * R, w: text.length * 9 + 36, h: 30, a };
});
const startedOverlapping = anyOverlap(ring);
ok(startedOverlapping, "fixture: the ring's labels overlap before spreading");
const home = ring.map((b) => ({ x: b.x, y: b.y }));
spreadBoxes(ring);
ok(!anyOverlap(ring), "the ring's labels do not overlap after spreading");
const farthest = Math.max(...ring.map((b, i) => Math.hypot(b.x - home[i].x, b.y - home[i].y)));
ok(farthest < 120, "no label is flung more than 120 px from its place on the ring", `moved ${farthest.toFixed(1)} px`);
const sides = { left: 0, right: 0 };
ring.forEach((b) => { if (b.x < 0) sides.left++; else sides.right++; });
ok(sides.left > 0 && sides.right > 0, "labels stay on both sides of the crosshair");

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
