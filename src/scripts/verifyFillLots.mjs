// verifyFillLots.mjs: two-sided checks for src/sim3d/world/maps/fillLots.js
// on a hand fixture (no other map files). Run: node src/scripts/verifyFillLots.mjs
import { fillLots, rectCorners, rectsOverlap, rectHitsSegment } from "../sim3d/world/maps/fillLots.js";

let passed = 0, failed = 0;
const ok = (cond, name, detail = "") => {
  if (cond) { passed++; console.log(`PASS ${name}`); } else { failed++; console.log(`FAIL ${name}${detail ? `: ${detail}` : ""}`); }
};

// ---- geometry, both directions ------------------------------------------
const sq = (x, y, w = 10, d = 10, r = 0) => rectCorners({ x, y }, w, d, r);
ok(rectsOverlap(sq(0, 0), sq(0, 0)), "identical rects overlap");
ok(!rectsOverlap(sq(0, 0), sq(20, 0)), "rects 10 m apart do not overlap");
ok(!rectsOverlap(sq(0, 0), sq(10, 0)), "rects sharing an edge exactly do not overlap");
ok(rectsOverlap(sq(0, 0, 20, 4, Math.PI / 4), sq(0, 0, 20, 4)), "45-degree rect crossing an axis-aligned one overlaps");
ok(!rectsOverlap(sq(0, 0, 4, 4, Math.PI / 4), sq(8, 0)), "rotated rect near but clear does not overlap");
ok(rectHitsSegment(sq(0, 0), [-20, 0], [20, 0], 1), "rect straddling a segment hits it");
ok(!rectHitsSegment(sq(0, 0), [-20, 10], [20, 10], 2), "rect 5 m from a segment clears halfWidth 2");
ok(rectHitsSegment(sq(0, 0), [-20, 6.5], [20, 6.5], 2), "rect 1.5 m from a segment hits halfWidth 2");

// ---- fixture ---------------------------------------------------------------
// Two named boulevards crossing at (200,200) (a "big corner"), a lane grid
// east of x=500 (Tokyo zone), one alley, one landmark, bounds 800 x 400.
const nodes = [
  { id: "w", x: 10, y: 200 }, { id: "c", x: 200, y: 200 }, { id: "e", x: 390, y: 200 },
  { id: "s", x: 200, y: 10 }, { id: "n", x: 200, y: 390 },
  { id: "t1", x: 520, y: 100 }, { id: "t2", x: 700, y: 100 }, { id: "t3", x: 700, y: 300 }, { id: "t4", x: 520, y: 300 },
];
const edges = [];
const road = (a, b, type, name, widthM) => {
  edges.push({ id: `${a}>${b}`, from: a, to: b, type, name, speedMph: 30, lanes: 2, widthM });
  edges.push({ id: `${b}>${a}`, from: b, to: a, type, name, speedMph: 30, lanes: 2, widthM });
};
road("w", "c", "arterial", "Alpha Boulevard", 28); road("c", "e", "arterial", "Alpha Boulevard", 28);
road("s", "c", "arterial", "Beta Boulevard", 28); road("c", "n", "arterial", "Beta Boulevard", 28);
road("t1", "t2", "lane", "Lane R1", 5); road("t2", "t3", "lane", "Lane C2", 5); road("t3", "t4", "lane", "Lane R2", 5);
const landmark = { id: "lm", type: "hospital", name: "Fixture Hospital", node: "c", offset: { dx: 60, dy: -60 },
  pos: { x: 260, y: 260 }, footprint: { w: 40, d: 30, rot: 0 }, floors: 5 };
const map = {
  id: "fixture", name: "Fixture", version: 1, units: "meters", bounds: { width: 800, height: 400 },
  nodes, edges, buildings: [landmark], alleys: [{ id: "al", points: [[220, 120], [380, 120]], widthM: 6 }], station: "c",
};
const before = JSON.stringify(map);
const out = fillLots(map, { seed: 1, westEastSplitX: 500 });
const lots = out.buildings.filter((b) => b.id.startsWith("lot-"));
const corners = lots.map((b) => rectCorners(b.pos, b.footprint.w, b.footprint.d, b.footprint.rot));
const lmC = rectCorners(landmark.pos, 40, 30, 0);

ok(lots.length > 40, "the fixture gets packed", `${lots.length} lots`);
let overlaps = 0;
for (let i = 0; i < corners.length; i++) {
  if (rectsOverlap(corners[i], lmC)) overlaps++;
  for (let j = i + 1; j < corners.length; j++) if (rectsOverlap(corners[i], corners[j])) overlaps++;
}
ok(overlaps === 0, "no lot overlaps another lot or the landmark", `${overlaps} overlaps`);
const byId = new Map(nodes.map((n) => [n.id, n]));
let roadHits = 0, outside = 0;
for (const c of corners) {
  for (const e of edges) {
    const a = byId.get(e.from), b = byId.get(e.to);
    if (rectHitsSegment(c, [a.x, a.y], [b.x, b.y], e.widthM / 2)) roadHits++;
  }
  if (rectHitsSegment(c, [220, 120], [380, 120], 3)) roadHits++;
  if (c.some(([x, y]) => x < 0 || y < 0 || x > 800 || y > 400)) outside++;
}
ok(roadHits === 0, "no lot sits on a road or the alley", `${roadHits} hits`);
ok(outside === 0, "every lot is inside the bounds", `${outside} outside`);

// Packing: one side of the long lane is at least 80% spoken for. A frontage house with a flag lot
// behind it gives up a 2 m pole (FLAG_POLE in fillLots.js) as that rear house's way to the street,
// so the pole counts as the rear lot's frontage, not as a gap.
const t1 = byId.get("t1"), t2 = byId.get("t2");
const usable = Math.hypot(t2.x - t1.x, t2.y - t1.y) - 2 * (4 + 2.5);
const front = lots.filter((b) => b.name.endsWith("Lane R1") && b.pos.y > 100 && b.pos.y < 100 + 2.5 + 0.5 + 16 + 0.1)
  .sort((a, b) => a.pos.x - b.pos.x);
const rear = lots.filter((b) => b.name.endsWith("Lane R1") && b.pos.y > 100 && !front.includes(b));
// A pole is the strip past a front house's +x end that lies alongside a rear house and holds no other
// front house: 2 m, to the rounding of the stored sizes.
let poles = 0, built = 0;
front.forEach((b, i) => {
  const end = b.pos.x + b.footprint.w / 2;
  built += b.footprint.w;
  const next = front[i + 1], room = next ? next.pos.x - next.footprint.w / 2 - end : Infinity;
  if (room >= 1.9 && rear.some((r) => Math.abs(r.pos.x - r.footprint.w / 2 - (b.pos.x - b.footprint.w / 2)) <= 0.2)) poles += 2;
});
ok(poles > 0, "Tokyo rear houses keep a 2 m pole to the lane", `${poles / 2} poles`);
ok(built + poles >= 0.8 * usable, "a Tokyo lane frontage is at least 80% lots and their poles",
  `${built.toFixed(1)} m of fronts + ${poles} m of poles, of ${usable.toFixed(1)} m`);
ok(lots.some((b) => b.zone === "tokyo" && b.kind === "pencil house"), "Tokyo zone has pencil houses");
ok(lots.filter((b) => b.zone === "tokyo").length > lots.filter((b) => b.zone === "tokyo" && b.name.endsWith("Lane R1") && Math.abs(b.pos.y - 100) < 20).length,
  "Tokyo blocks get a rear row of flag lots");

// Zoning: midrise only near the big corner on the LA arterials.
const nearCorner = (b) => Math.hypot(b.pos.x - 200, b.pos.y - 200) <= 70 + 60;
const laArt = lots.filter((b) => b.zone === "la");
ok(laArt.some((b) => b.kind === "midrise" && nearCorner(b)), "a midrise stands at the big corner");
ok(laArt.some((b) => b.kind === "strip retail"), "strip retail lines the boulevard away from the corner");
ok(!laArt.some((b) => b.kind === "pencil house"), "no Tokyo building types in the LA zone");
ok(JSON.stringify(out.buildings[0]) === JSON.stringify(landmark), "the landmark is kept unchanged and first");

// Determinism and purity.
ok(JSON.stringify(fillLots(map, { seed: 1, westEastSplitX: 500 })) === JSON.stringify(out), "same seed gives identical output");
ok(JSON.stringify(fillLots(map, { seed: 2, westEastSplitX: 500 })) !== JSON.stringify(out), "a different seed differs");
ok(JSON.stringify(map) === before, "the input map is not mutated");

// Offsets follow CityMap's convention (dy positive to the south).
const badOff = lots.filter((b) => { const n = byId.get(b.node); return !n || Math.abs(n.x + b.offset.dx - b.pos.x) > 0.11 || Math.abs(n.y - b.offset.dy - b.pos.y) > 0.11; });
ok(badOff.length === 0, "every lot's node and offset reproduce its position", `${badOff.length} bad`);
ok(lots.every((b) => /^\d+ /.test(b.name)), "every lot has a street address");

console.log(`${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
