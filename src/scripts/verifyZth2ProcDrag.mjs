// Drag controls that replaced the percent sliders: pass rules two-sided for
// each control, geometry round trips, and source checks on the replaced sites.
// Run: node src/scripts/verifyZth2ProcDrag.mjs
import { readFileSync } from "node:fs";
import { PLACE, PULL, VIEW, CONTROL_IDS, pointOf, valueAt, pullValue, judge } from "../procDragRules.js";

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log("FAIL", m); } };
const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");

// [good, too low, too high] on the 0..100 scale, plus the exact pass limits.
const CASES = {
  splintSnug: [55, 20, 90, 42, 68],
  lucasPad: [50, 20, 80, 30, 70],
  headTilt: [65, 15, 95, 50, 85],
  jawHead: [50, 15, 85, 35, 65],
  jawThrust: [65, 30, 95, 47, 83],
  collarSnug: [55, 20, 90, 37, 73],
  recoveryHead: [55, 15, 90, 35, 75],
  traction: [50, 5, 95, 15, 85],
  binderSnug: [55, 20, 90, 37, 73],
};
ok(CONTROL_IDS.length === 9 && Object.keys(CASES).every((k) => CONTROL_IDS.includes(k)), "nine controls");

for (const [id, [good, low, high, lo, hi]] of Object.entries(CASES)) {
  // Drive each control the way the drawing does, then judge what it reads.
  const set = (v) => (PULL[id]
    ? pullValue(id, 0, { [PULL[id].axis]: v })
    : valueAt(id, pointOf(id, v)));
  ok(judge(id, set(good)) === "ok", `${id} good passes`);
  ok(judge(id, set(low)) === "low", `${id} too low fails`);
  ok(judge(id, set(high)) === "high", `${id} too high fails`);
  ok(judge(id, lo + 0.001) === "ok" && judge(id, hi - 0.001) === "ok", `${id} inside limits`);
  ok(judge(id, lo - 1) === "low" && judge(id, hi + 1) === "high", `${id} outside limits`);
  ok(judge(id, hi + 1, 1.5) === "ok" && judge(id, lo - 1, 1.5) === "ok", `${id} assist widens both sides`);
}

for (const [id, c] of Object.entries(PLACE)) {
  for (const v of [0, 25, 50, 100]) {
    const p = pointOf(id, v);
    ok(p.x >= 0 && p.x <= VIEW.w && p.y >= 0 && p.y <= VIEW.h, `${id} handle stays in the drawing at ${v}`);
    ok(valueAt(id, p) === v, `${id} round trip at ${v}`);
  }
  const past = { x: 0, y: 0 };
  past[c.axis] = c.to + (c.to - c.from);
  ok(valueAt(id, past) === 100, `${id} clamps`);
}
ok(valueAt("lucasPad", null) === null, "no point, no value");

for (const id of Object.keys(PULL)) {
  const a = PULL[id].axis, other = a === "x" ? "y" : "x";
  ok(pullValue(id, 20, null, 10) === 40, `${id} holding tightens`);
  ok(pullValue(id, 50, { [a]: -10 }) === 40, `${id} dragging back loosens`);
  ok(pullValue(id, 50, { [other]: 30 }) === 50, `${id} off-axis travel does nothing`);
  ok(pullValue(id, 99, null, 10) === 100 && pullValue(id, 1, { [a]: -50 }) === 0, `${id} clamps`);
}

const proc = read("../components/ProcMinigame.jsx");
const splint = read("../components/SplintMinigame.jsx");
const block = (name) => {
  const i = proc.indexOf(`      case "${name}": {`);
  const j = proc.indexOf("\n      case ", i + 10);
  return i < 0 ? "" : proc.slice(i, j);
};
ok(!/<Slider|type="range"/.test(splint), "splint has no slider");
for (const name of ["headTilt", "jawThrust", "cCollar", "recovery", "traction", "lucas", "pelvicBinder"]) {
  ok(block(name).length > 0 && !block(name).includes("<Slider"), `${name} has no slider`);
}
// The depth control is now the drawn needle/tube itself (Slide, miscDragRules),
// not a range slider: the only control in each block is that depth drag.
ok(!block("needleD").includes("<Slider") && block("needleD").match(/<Slide /g)?.length === 1 && block("needleD").includes('<Slide kind="needle" value={depth}'), "needleD keeps only depth");
ok(!block("chestTube").includes("<Slider") && block("chestTube").match(/<Slide /g)?.length === 1 && block("chestTube").includes('<Slide kind="tube" value={depth}'), "chestTube keeps only depth");
for (const id of CONTROL_IDS) {
  const src = id === "splintSnug" ? splint : proc;
  ok(src.includes(`judge("${id}"`), `${id} judged by the module`);
  ok(src.includes(`id: "${id}"`) || src.includes(`id="${id}"`), `${id} has a drag handle`);
}
for (const [label, src] of [["proc", proc], ["splint", splint]]) {
  ok(!/(Strap|on the rib|Head extension|Head position|Jaw forward|Head tilt|Traction force|tightness|pad position): \{/.test(src), `${label} has no percent readout`);
  ok(src.includes("setPointerCapture") || src.includes("DragHandle"), `${label} uses pointer drag`);
}
ok(!/Math\.abs\(drift - 50\) <= 18 \? C\./.test(proc), "c-spine line does not change color");
ok(!/depth > 0\.4 \? "#7CD68A"/.test(proc), "needle tip does not change color");
ok(!/headPos - 50\) > 15 \? C\./.test(proc), "jaw thrust dot is gone");
ok(!splint.includes("snugBad"), "straps do not turn red");

console.log(`verifyZth2ProcDrag: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
