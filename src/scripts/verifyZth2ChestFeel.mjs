// Feeling the chest wall for needle decompression and chest tube
// (src/chestWall.js, src/components/ChestWallScene.jsx). Two-sided: each color
// fires where it should and not where it should not; placement only on green;
// the drawing reads the same ribs as the classifier; the old landmark click and
// rib slider are gone.
// Run: node src/scripts/verifyZth2ChestFeel.mjs
import { readFileSync } from "node:fs";
import {
  CHEST, CHEST_VIEW, RIB_COUNT, NIPPLE, ribBorders, ribCenter, ribPath, chestLocate, chestFeel, canPlaceAt, greenPoint, CHEST_PROCS,
} from "../chestWall.js";

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log("FAIL", m); } };
const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");

// Points in space n at x: the green strip (just over the lower rib), the middle,
// the bundle strip (just under the upper rib), and on each rib.
const spot = (n, x) => {
  const above = ribBorders(n, x).lower, below = ribBorders(n + 1, x).upper, h = below - above;
  return {
    green: { x, y: below - 0.15 * h },
    middle: { x, y: below - 0.5 * h },
    bundle: { x, y: above + 0.1 * h },
    onUpperRib: { x, y: ribCenter(n, x) },
    onLowerRib: { x, y: ribCenter(n + 1, x) },
    lowerRibEdge: { x, y: below + 0.3 },
  };
};
const MID_AX = (CHEST.aal + CHEST.mal) / 2;

// Geometry: ribs are ordered, do not overlap, and leave a real space between.
for (let k = 1; k < RIB_COUNT; k++) {
  for (const x of [CHEST.sternalEdge, CHEST.mcl, CHEST.aal, CHEST.mal, CHEST.lateral]) {
    const a = ribBorders(k, x), b = ribBorders(k + 1, x);
    ok(a.upper < a.lower && a.lower < b.upper, `rib ${k} above rib ${k + 1} at x=${x}`);
    ok(b.upper - a.lower > 2 * (a.lower - a.upper), `space ${k} is taller than two rib heights at x=${x}`);
  }
}
ok(ribCenter(4, CHEST.mal) < ribCenter(4, CHEST.mcl), "anterior ribs descend toward the sternum");
// The drawn rib path is built from the same borders the classifier reads.
for (let k = 1; k <= RIB_COUNT; k++) {
  const pts = ribPath(k).replace(/[MZ]/g, "").split(" L").map((s) => s.split(",").map(Number));
  const x0 = pts[0][0], top0 = pts[0][1], bot0 = pts[pts.length - 1][1];
  ok(Math.abs(top0 - ribBorders(k, x0).upper) < 0.01 && Math.abs(bot0 - ribBorders(k, x0).lower) < 0.01, `rib ${k} path matches its borders`);
}
ok(chestLocate(NIPPLE).kind === "space" && chestLocate(NIPPLE).space === 4, "nipple sits in the 4th space");

// Reachable: at the rendered width (min(540px,94vw) minus padding, about 500
// px) the green strip at each site is at least 12 px tall and 25 px wide.
const pxPerUnit = 500 / CHEST_VIEW.w;
for (const [n, x] of [[2, CHEST.mcl], [4, MID_AX], [5, MID_AX]]) {
  let ys = [];
  for (let y = 0; y <= CHEST_VIEW.h; y += 0.05) if (chestFeel("needleD", { x, y }) === "green") ys.push(y);
  ys = ys.filter((y) => chestLocate({ x, y }).space === n);
  ok(ys.length && (ys[ys.length - 1] - ys[0]) * pxPerUnit >= 12, `space ${n} green strip is reachable (${((ys.at(-1) - ys[0]) * pxPerUnit).toFixed(1)} px)`);
}
{
  let xs = [];
  for (let x = 0; x <= CHEST_VIEW.w; x += 0.25) if (chestFeel("needleD", greenPoint(2, x)) === "green") xs.push(x);
  ok(xs.length && (xs.at(-1) - xs[0]) * pxPerUnit >= 25, "2nd space midclavicular strip is wide enough");
}

// needleD: 2nd ICS MCL and 4th/5th ICS anterior-to-mid axillary.
for (const [n, x, name] of [[2, CHEST.mcl, "2nd MCL"], [4, MID_AX, "4th axillary"], [5, MID_AX, "5th axillary"], [4, CHEST.aal + 1, "4th AAL"], [5, CHEST.mal - 1, "5th MAL"]]) {
  const s = spot(n, x);
  ok(chestFeel("needleD", s.green) === "green", `needleD ${name}: just over the lower rib is green`);
  ok(chestFeel("needleD", s.middle) === "yellow", `needleD ${name}: middle of the space is yellow`);
  ok(chestFeel("needleD", s.bundle) === "red", `needleD ${name}: lower border of the upper rib is red`);
  ok(chestFeel("needleD", s.onUpperRib) === "red" && chestFeel("needleD", s.onLowerRib) === "red", `needleD ${name}: on a rib is red`);
  ok(chestFeel("needleD", s.lowerRibEdge) === "red", `needleD ${name}: just onto the lower rib is red`);
}
// Just outside the line laterally: yellow; further out: red.
ok(chestFeel("needleD", spot(2, CHEST.mcl + 12).green) === "yellow", "needleD 2nd space just lateral of the MCL is yellow");
ok(chestFeel("needleD", spot(2, CHEST.mcl - 12).green) === "yellow", "needleD 2nd space just medial of the MCL is yellow");
ok(chestFeel("needleD", spot(2, CHEST.mcl + 30).green) === "red", "needleD 2nd space well off the MCL is red");
ok(chestFeel("needleD", spot(4, CHEST.aal - 5).green) === "yellow", "needleD 4th space just anterior to the AAL is yellow");
ok(chestFeel("needleD", spot(4, CHEST.mcl).green) === "red", "needleD 4th space at the MCL (nipple line) is red");
// Wrong spaces are red, even at the right line and height.
for (const [n, x] of [[1, CHEST.mcl], [3, CHEST.mcl], [3, MID_AX], [6, MID_AX], [2, MID_AX]]) {
  ok(chestFeel("needleD", spot(n, x).green) === "red", `needleD space ${n} at x=${x} is red`);
}
// Off the ribcage.
ok(chestFeel("needleD", { x: CHEST.midline, y: 70 }) === "red", "sternum is red");
ok(chestFeel("needleD", { x: CHEST.mcl, y: 5 }) === "red", "above the first rib is red");
ok(chestFeel("needleD", { x: CHEST.lateral + 3, y: 100 }) === "red", "off the side of the chest is red");
ok(chestFeel("needleD", null) === "red" && chestFeel("needleD", { x: NaN, y: 3 }) === "red", "no point is red");

// chestTube: 4th/5th ICS anterior-to-mid axillary only.
for (const n of [4, 5]) {
  const s = spot(n, MID_AX);
  ok(chestFeel("chestTube", s.green) === "green", `chestTube space ${n} axillary is green`);
  ok(chestFeel("chestTube", s.middle) === "yellow", `chestTube space ${n} middle is yellow`);
  ok(chestFeel("chestTube", s.bundle) === "red", `chestTube space ${n} lower border of the upper rib is red`);
  ok(chestFeel("chestTube", s.onLowerRib) === "red", `chestTube space ${n} on the rib is red`);
}
const mcl2 = spot(2, CHEST.mcl).green;
ok(chestFeel("needleD", mcl2) === "green" && chestFeel("chestTube", mcl2) === "red", "chestTube rejects the 2nd ICS MCL that needleD accepts");
ok(chestFeel("chestTube", spot(2, CHEST.mcl).middle) === "red", "chestTube 2nd ICS middle is not even close");
ok(chestFeel("unknownProc", spot(4, MID_AX).green) === "red", "unknown procedure feels nothing green");
ok(CHEST_PROCS.length === 2 && CHEST_PROCS.includes("needleD") && CHEST_PROCS.includes("chestTube"), "two chest procedures");

// Assist widens the green strip and the line; never the bundle strip or a rib.
{
  const s = spot(4, MID_AX);
  ok(chestFeel("needleD", s.middle, 1) === "yellow" && chestFeel("needleD", s.middle, 1.5) === "green", "assist widens the green strip");
  ok(chestFeel("needleD", s.bundle, 3) === "red" && chestFeel("needleD", s.onLowerRib, 3) === "red", "assist never makes the bundle or a rib safe");
  ok(chestFeel("needleD", spot(4, CHEST.aal - 5).green, 1.8) === "green", "assist widens the line");
}

// Placement gate: green only, and it is the same function the halo reads.
for (const proc of ["needleD", "chestTube"]) {
  const s = spot(4, MID_AX);
  ok(canPlaceAt(proc, s.green), `${proc} places on green`);
  for (const k of ["middle", "bundle", "onUpperRib", "onLowerRib"]) ok(!canPlaceAt(proc, s[k]), `${proc} does not place on ${k}`);
}
ok(canPlaceAt("needleD", mcl2) && !canPlaceAt("chestTube", mcl2), "2nd ICS: needle places, tube does not");
// Exhaustive agreement on a grid.
let disagree = 0;
for (let x = 0; x <= CHEST_VIEW.w; x += 2) for (let y = 0; y <= CHEST_VIEW.h; y += 1)
  for (const p of ["needleD", "chestTube"]) if (canPlaceAt(p, { x, y }) !== (chestFeel(p, { x, y }) === "green")) disagree++;
ok(disagree === 0, "placement gate and feel agree everywhere");

// Source: the scene uses the module for drawing, halo and gate; the old click
// zones, rib drag and their failures are gone.
const scene = read("../components/ChestWallScene.jsx");
const proc = read("../components/ProcMinigame.jsx");
const rules = read("../procDragRules.js");
ok(scene.includes("ribPath(k)") && scene.includes("chestFeel(procId, feel, tol)") && scene.includes("canPlaceAt(procId, g.tip, tol)"), "scene draws, feels and gates from chestWall.js");
ok(/\{feel && \(\s*<circle/.test(scene), "halo is drawn only while the chest is being felt");
ok(!/chestFeel\([^)]*tip/.test(scene), "dragging the instrument never asks for a color");
ok(scene.includes("setPointerCapture") && scene.includes('touchAction: "none"'), "pointer capture and no page scroll");
ok(!/strokeDasharray|<text/.test(scene), "no zones or labels drawn on the chest");
ok(proc.includes("<ChestWallScene") && proc.includes("onPlace={onChestPlace}"), "ProcMinigame mounts the chest wall");
for (const gone of [
  "That isn't a decompression site.", "That's the needle decompression landmark", "Too far posterior", "You caught the lower rib border",
  "You tracked along the lower rib border", "Position the needle", "Dissect to the pleura", "onSiteClick", "onNeedleSite", "onChestTubeSite",
  "triangle of safety\"", "2nd ICS·MCL",
]) ok(!proc.includes(gone), `ProcMinigame no longer has ${gone}`);
ok(!/needleRib|chestTubeRib/.test(rules + proc), "rib drag controls removed");
ok(proc.includes('fail("No hiss.') && proc.includes("setCtSwept(true)") && proc.includes("depth < 0.6"), "depth outcomes and sweep kept");
ok(!/—/.test(scene), "no em dash in the chest scene");

console.log(`verifyZth2ChestFeel: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
