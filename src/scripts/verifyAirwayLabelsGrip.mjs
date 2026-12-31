// verifyAirwayLabelsGrip.mjs: airway label orientation and bag-mask rib irregularity (W040).
// Run: node src/scripts/verifyAirwayLabelsGrip.mjs
import { readFileSync } from "node:fs";
import { needsUFlip, textFrame, isReadable } from "../sim3d/equipment/labelFrame.js";
import { ribPhase, ribDepth, bagGripOffset, bagSeamOffset, collarRidge } from "../sim3d/equipment/bagGrip.js";

let pass = 0, fail = 0;
const failures = [];
const ok = (cond, name, detail = "") => {
  cond ? pass++ : fail++;
  if (!cond) { failures.push(`${name}${detail ? ` -- ${detail}` : ""}`); console.log(`  FAIL ${name} ${detail}`); }
  else console.log(`  PASS ${name}`);
};
const read = (f) => readFileSync(new URL(f, import.meta.url), "utf8");
const near = (a, b, tol = 1e-6) => Math.abs(a - b) <= tol;
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

console.log("[LABEL ORIENTATION]");
// OPA flange: current mapping's U runs opposite the viewer's right, so U must flip, never V.
ok(needsUFlip([-1, 0, 0], [0, 1, 0], [0, 0, 1]) === true, "an OPA flange label asks for a U flip");
const opa = textFrame([0, 0, 1], [0, 1, 0], [1, 0, 0]);
ok(isReadable(opa) && near(dot(opa.up, [0, 1, 0]), 1), "OPA text is readable and upright from the front");

// Tube labels read upright from both sides and from the top, with the crown as preferred up.
const rightSide = textFrame([1, 0, 0], [0, 1, 0], [0, 0, 1]);
const leftSide = textFrame([-1, 0, 0], [0, 1, 0], [0, 0, 1]);
const topSide = textFrame([0, 1, 0], [0, 1, 0], [0, 0, 1]);
ok(isReadable(rightSide) && near(dot(rightSide.up, [0, 1, 0]), 1), "right-side tube label is readable with its top toward the crown");
ok(isReadable(leftSide) && near(dot(leftSide.up, [0, 1, 0]), 1), "left-side tube label is readable with its top toward the crown");
ok(isReadable(topSide) && near(Math.abs(dot(topSide.right, [0, 0, 1])), 1), "top tube label still runs along the tube and is not mirrored");

// BVM bag text and mask number: readable from outside, with the top of the letters toward the crown/front.
const bagN = [0, 0.55, 0.83];
const bag = textFrame(bagN, [0, 1, 0], [1, 0, 0]);
ok(isReadable(bag) && dot(bag.up, [0, 1, 0]) > 0.6 && dot(bag.right, [1, 0, 0]) > 0.9, "BVM bag label reads along the bag, upright");
const domeN = [0, -0.6, 0.8];
const mask = textFrame(domeN, [0, 0, 1], [0, 1, 0]);
ok(isReadable(mask) && dot(mask.up, [0, 0, 1]) > 0.5, "BVM mask number has its top toward the front of the mask");

const airwaySrc = read("../sim3d/equipment/airwayAdjuncts.js");
ok(airwaySrc.includes("needsUFlip") && airwaySrc.includes("const flipU"), "Builder.print flips U through the pure orientation helper");
ok(!airwaySrc.includes("0.5) * tall * mirror") && airwaySrc.includes("const u = (i / nx - 0.5) * w * flipU, v = (j / ny - 0.5) * tall"), "Builder.print no longer flips V and turns text upside down");
ok(airwaySrc.includes("const atText = (u, v)") && airwaySrc.includes("textFrame([out.x, out.y, out.z], [0, 1, 0]"), "path labels use an upright text frame on the tube");
ok(airwaySrc.includes("dome(0.36 + v / 0.06") && airwaySrc.includes("0.5 - v / 0.023"), "mask number and pilot balloon labels are not upside down");
ok(airwaySrc.includes("needsUFlip") && !airwaySrc.includes("at(h, 0).subtract(at(0, 0))"), "the old mirrored-V print calculation is gone");

console.log("\n[BAG-MASK GRIP]");
const samplePhase = [];
for (let i = 0; i <= 600; i++) {
  const t = 0.2 + (i / 600) * 0.6;
  samplePhase.push(ribPhase(t + 0.0005) - ribPhase(t - 0.0005));
}
const pMin = Math.min(...samplePhase), pMax = Math.max(...samplePhase);
ok((pMax - pMin) / pMax > 0.02, "grip rib spacing wanders along the bag", `phase step ${pMin.toFixed(3)}..${pMax.toFixed(3)}`);

const depths = [];
const peakOffsets = [];
let prev2 = bagGripOffset(0.2, 0), prev = bagGripOffset(0.2002, 0);
for (let i = 1; i <= 6000; i++) {
  const t = 0.2 + (i / 6000) * 0.6;
  const cur = bagGripOffset(t, 0);
  if (cur > prev && prev >= prev2 && cur > 0.00015) peakOffsets.push({ t, h: cur });
  prev2 = prev; prev = cur;
}
for (const p of [0.25, 0.35, 0.45, 0.55, 0.65, 0.75]) depths.push(ribDepth(p));
ok(peakOffsets.length >= 10, "the grip still has a full run of ribs", `${peakOffsets.length} peaks`);
const gaps = peakOffsets.slice(1).map((p, i) => p.t - peakOffsets[i].t);
const gapAvg = gaps.reduce((a, b) => a + b, 0) / gaps.length;
const gapVar = Math.sqrt(gaps.reduce((a, b) => a + (b - gapAvg) ** 2, 0) / gaps.length) / gapAvg;
ok(gapVar > 0.01, "the ribs are not evenly spaced", `spacing variation ${(gapVar * 100).toFixed(2)}%`);
const heights = peakOffsets.map((p) => p.h);
ok(Math.max(...heights) - Math.min(...heights) > 0.00003, "the ribs do not all stand to the same depth");
const withAngle = bagGripOffset(0.43, 0), otherAngle = bagGripOffset(0.43, 1.1);
ok(Math.abs(withAngle - otherAngle) > 1e-6, "the ribs skew around the bag instead of being perfect rings");
ok(Math.max(...depths) - Math.min(...depths) > 0.05, "rib depth varies over the length of the bag");

const a0 = bagGripOffset(0.37, 0.5), a1 = bagGripOffset(0.37, 0.5);
const seam0 = bagSeamOffset(0.37, 0.5), seam1 = bagSeamOffset(0.37, 0.5);
ok(a0 === a1 && seam0 === seam1, "the grip and seams are deterministic");
ok(seam0 !== bagSeamOffset(0.52, 0.5 + 0.02), "the mould seams waver rather than ruling straight lines");

const ridge = [];
for (let i = 0; i < 2000; i++) ridge.push(collarRidge((i / 2000) * Math.PI * 2));
ok(ridge.every((v) => v > 0.95 && v < 1.05), "collar ridges stay within the collar's radius");
const ridgePeaks = [];
for (let i = 1; i < ridge.length - 1; i++) {
  if (ridge[i] > ridge[i - 1] && ridge[i] >= ridge[i + 1] && ridge[i] > 1.004) ridgePeaks.push({ a: i, h: ridge[i] });
}
const rg = ridgePeaks.slice(1).map((p, i) => p.a - ridgePeaks[i].a);
const rgAvg = rg.reduce((a, b) => a + b, 0) / rg.length;
const rgVar = Math.sqrt(rg.reduce((a, b) => a + (b - rgAvg) ** 2, 0) / rg.length) / rgAvg;
ok(ridgePeaks.length >= 20 && rgVar > 0.02, "collar ridges vary in spacing", `${ridgePeaks.length} peaks, ${(rgVar * 100).toFixed(1)}%`);
ok(Math.max(...ridgePeaks.map((p) => p.h)) - Math.min(...ridgePeaks.map((p) => p.h)) > 0.002, "collar ridges vary in depth");

const gripSrc = read("../sim3d/equipment/bagGrip.js");
ok(gripSrc.includes("ribPhase") && gripSrc.includes("bagGripOffset") && gripSrc.includes("collarRidge"), "grip helpers are pure and named");
ok(airwaySrc.includes("bagGripOffset") && airwaySrc.includes("bagSeamOffset") && airwaySrc.includes("ridge: collarRidge"), "the BVM uses the irregular grip, seams and collar");
ok(!airwaySrc.includes("Math.sin(t * Math.PI * 26)") && !airwaySrc.includes("Math.sin(30 * a)"), "the old perfectly regular rib formulas are gone");

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) { console.log(failures.map((f) => `  - ${f}`).join("\n")); process.exit(1); }
