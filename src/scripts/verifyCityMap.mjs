// verifyCityMap.mjs: the city the 3D game is set in (src/sim3d/world/maps/cityMap.js).
// A city has to hold together before anything is built from it: the streets have to
// be one connected network, nothing may stand in a roadway, every building has to
// hang off a real node, and the districts have to be built out of what the
// district is made of. Pure logic, no browser.
import { buildCityMap, DISTRICTS, CITY_BOUNDS, zoneAt } from "../sim3d/world/maps/cityMap.js";
import { isDowntown, SIGNAL_SPACING } from "../sim3d/world/maps/signals.js";
import { rectCorners, rectHitsSegment } from "../sim3d/world/maps/fillLots.js";

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };

const map = buildCityMap();
const nodeById = new Map(map.nodes.map((n) => [n.id, n]));

// 1. One connected network: an ambulance can get from quarters to every corner.
const adj = new Map();
for (const e of map.edges) (adj.get(e.from) ?? adj.set(e.from, []).get(e.from)).push(e.to);
const seen = new Set([map.station]);
const q = [map.station];
while (q.length) for (const n of adj.get(q.pop()) ?? []) if (!seen.has(n)) { seen.add(n); q.push(n); }
check("every street is reachable from quarters", seen.size === map.nodes.length, `${seen.size} of ${map.nodes.length}`);

// Every road is two-way (both directions present), typed, named and given a width.
const ids = new Set(map.edges.map((e) => e.id));
const oneWay = map.edges.filter((e) => !ids.has(`${e.to}>${e.from}`));
check("every road runs both ways", oneWay.length === 0, oneWay.slice(0, 3).map((e) => e.id).join(","));
const untyped = map.edges.filter((e) => !e.type || !e.name || !(e.speedMph > 0) || !(e.widthM > 0));
check("every road has a type, a name, a speed and a width", untyped.length === 0, untyped.slice(0, 2).map((e) => e.id).join(","));

// 2. Nothing outside the map, and nothing standing in a roadway.
// The core's junctions stay inside the core; the region's road skeleton (skeleton.js) runs out to 10 km.
const outside = map.nodes.filter((n) => n.x < 0 || n.y < 0 || n.x > (n.skeleton ? 10000 : CITY_BOUNDS.width) || n.y > (n.skeleton ? 10000 : CITY_BOUNDS.height));
check("every junction is inside the map", outside.length === 0, outside.slice(0, 2).map((n) => n.id).join(","));

const roads = [];
for (const e of map.edges) {
  if (e.from > e.to) continue;
  const A = nodeById.get(e.from), B = nodeById.get(e.to);
  if (A && B) roads.push({ p: A, q: B, half: (e.widthM ?? 11) / 2 });
}
const onRoad = [];
for (const b of map.buildings) {
  if (!b.pos || !b.footprint) continue;
  const c = rectCorners(b.pos, b.footprint.w, b.footprint.d, b.footprint.rot ?? 0);
  for (const r of roads) {
    if (rectHitsSegment(c, [r.p.x, r.p.y], [r.q.x, r.q.y], r.half)) { onRoad.push(b.id); break; }
  }
}
check("no building stands in a roadway", onRoad.length === 0, `${onRoad.length}: ${onRoad.slice(0, 4).join(", ")}`);

// Every building hangs off a real junction, and its offset puts it back where it is.
const badNode = map.buildings.filter((b) => !nodeById.has(b.node));
check("every building hangs off a real junction", badNode.length === 0, badNode.slice(0, 2).map((b) => b.id).join(","));
const badOffset = map.buildings.filter((b) => {
  const n = nodeById.get(b.node);
  if (!n || !b.pos) return false;
  return Math.abs(n.x + (b.offset?.dx ?? 0) - b.pos.x) > 1.5 || Math.abs(n.y - (b.offset?.dy ?? 0) - b.pos.y) > 1.5;
});
check("every building's offset puts it back where it stands", badOffset.length === 0, badOffset.slice(0, 2).map((b) => b.id).join(","));

// 3. It is a city, not a village.
const by = {};
for (const b of map.buildings) by[b.type] = (by[b.type] ?? 0) + 1;
check("the city is built out", map.buildings.length >= 1500, `${map.buildings.length} buildings on ${map.edges.length / 2} roads`);
const want = { cityHall: 1, policeStation: 3, fireStation: 3, emsStation: 3, hospital: 2, school: 4, park: 4 };
for (const [type, n] of Object.entries(want)) check(`it has at least ${n} ${type}`, (by[type] ?? 0) >= n, `${by[type] ?? 0}`);
for (const type of ["house", "apartment", "condo", "business", "skyscraper"]) {
  check(`and people live and work in it: ${type}`, (by[type] ?? 0) >= 20, `${by[type] ?? 0}`);
}

// 4. Each district is built out of what that district is made of.
const inRect = (b, [x0, y0, x1, y1]) => b.pos && b.pos.x >= x0 && b.pos.x <= x1 && b.pos.y >= y0 && b.pos.y <= y1;
for (const d of DISTRICTS) {
  // Lots on a shared boulevard belong to whichever district claims that frontage,
  // so the mix is judged on the district's own interior, 30 m in from its edges.
  const inner = [d.rect[0] + 30, d.rect[1] + 30, d.rect[2] - 30, d.rect[3] - 30];
  const here = map.buildings.filter((b) => b.zone && inRect(b, inner));
  const ownZone = here.filter((b) => b.zone === d.zone).length;
  check(`${d.name} is packed`, here.length >= 40, `${here.length} lots`);
  // Not all of them: a frontage on the boulevard between two districts is
  // packed as the denser of the two, which is how those streets really read.
  check(`${d.name} is built as ${d.zone}`, ownZone / Math.max(1, here.length) > 0.8, `${ownZone}/${here.length}`);
}
check("downtown stands taller than the tracts", (() => {
  const avg = (rect) => {
    const b = map.buildings.filter((x) => x.zone && inRect(x, rect));
    return b.reduce((s, x) => s + (x.floors ?? 1), 0) / Math.max(1, b.length);
  };
  return avg(DISTRICTS[0].rect) > avg(DISTRICTS[2].rect) * 2;
})());

// 5. The park block really is kept clear of streets.
const parkRect = [1230, 1230, 1670, 1670];
const through = map.edges.filter((e) => {
  const A = nodeById.get(e.from), B = nodeById.get(e.to);
  const mid = { x: (A.x + B.x) / 2, y: (A.y + B.y) / 2 };
  return mid.x > parkRect[0] && mid.x < parkRect[2] && mid.y > parkRect[1] && mid.y < parkRect[3];
});
check("no street is cut through the commons", through.length === 0, through.slice(0, 2).map((e) => e.name).join(","));

// 6. Junctions are controlled the way their streets rank.
const laneOnly = map.nodes.filter((n) => {
  const types = map.edges.filter((e) => e.from === n.id).map((e) => e.type);
  return types.length > 0 && types.every((t) => t === "lane");
});
check("lane junctions in the dense quarter are uncontrolled", laneOnly.length > 0 && laneOnly.every((n) => !n.control), `${laneOnly.length} lane junctions`);
const signals = map.nodes.filter((n) => n.control === "signal");
check("the boulevards meet at signals", signals.length >= 8, `${signals.length} signals`);
const legsOf = (n) => new Set(map.edges.filter((e) => e.from === n.id).map((e) => e.to)).size;
const downtownCorners = map.nodes.filter((n) => n.x <= map.bounds.width && n.y <= map.bounds.height && legsOf(n) >= 3 && isDowntown(map, n.x, n.y));
check("every downtown corner has a signal", downtownCorners.length > 20 && downtownCorners.every((n) => n.control === "signal"),
  `${downtownCorners.filter((n) => n.control === "signal").length} of ${downtownCorners.length}`);
// And the boulevards in between: no junction with a side street is far from a signal.
const sideStreet = map.nodes.filter((n) => {
  const types = map.edges.filter((e) => e.from === n.id).map((e) => e.type);
  return n.x <= map.bounds.width && n.y <= map.bounds.height && legsOf(n) >= 3 && types.includes("arterial") && types.includes("local");
});
const lit = map.nodes.filter((n) => n.control === "signal");
const farthest = Math.max(...sideStreet.map((n) => Math.min(...lit.map((s) => Math.hypot(n.x - s.x, n.y - s.y)))));
check("no boulevard side street is far from a signal", sideStreet.length > 0 && farthest < SIGNAL_SPACING.arterial, `${farthest.toFixed(0)} m farthest`);
check("a point in the tracts zones as residential", zoneAt(400, 1400) === "residential" && zoneAt(1000, 900) === "downtown");

// 7. A city people live in: the school ladder, the shops, the shelters, and
// neighborhoods that are not all the same place.
const kinds = new Set(map.buildings.map((b) => b.kind).filter(Boolean));
for (const k of ["elementary", "middle", "high", "communityCollege", "tradeSchool", "university", "mall", "shelter", "encampment"]) {
  check(`the city has a ${k}`, kinds.has(k), [...kinds].slice(0, 6).join(","));
}
const uses = new Set(map.buildings.map((b) => b.use).filter(Boolean));
for (const u of ["mechanic shop", "boutique", "family restaurant", "chain restaurant", "pawn shop", "single room occupancy", "warehouse"]) {
  check(`and somewhere that is a ${u}`, uses.has(u), `${uses.size} uses in all`);
}
check("frontages are used for many different things", uses.size >= 25, `${uses.size}`);

// Every lot knows its neighborhood, and the neighborhoods differ: a well-off one
// is kept, a poor one is not, and the same street type carries different trades.
const noHood = map.buildings.filter((b) => b.pos && !b.neighborhood);
check("every building knows its neighborhood", noHood.length === 0, `${noHood.length}`);
const share = (hood, pred) => {
  const b = map.buildings.filter((x) => x.neighborhood === hood);
  return b.filter(pred).length / Math.max(1, b.length);
};
check("the well-off neighborhood is kept up", share("westpark", (b) => b.condition === "kept") > 0.5,
  `${(share("westpark", (b) => b.condition === "kept") * 100).toFixed(0)}% kept`);
check("the poor one is not", share("harborRow", (b) => b.condition === "derelict") > 0.25,
  `${(share("harborRow", (b) => b.condition === "derelict") * 100).toFixed(0)}% derelict`);
check("and that is not true everywhere", share("harborRow", (b) => b.condition === "kept") < 0.2);
const poorTrades = map.buildings.filter((b) => b.neighborhood === "harborRow" && /pawn shop|liquor store|vacant/.test(b.use ?? "")).length;
const richTrades = map.buildings.filter((b) => b.neighborhood === "westpark" && /pawn shop|liquor store|vacant/.test(b.use ?? "")).length;
check("the poor strip carries the trades a poor strip carries", poorTrades > richTrades, `harbor row ${poorTrades} vs westpark ${richTrades}`);
check("every neighborhood has somebody in it", new Set(map.buildings.map((b) => b.neighborhood)).size >= 10,
  `${new Set(map.buildings.map((b) => b.neighborhood)).size} neighborhoods`);

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
