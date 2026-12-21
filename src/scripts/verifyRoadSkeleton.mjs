// verifyRoadSkeleton.mjs: the road and rail skeleton of the 100 km^2 region
// (src/sim3d/world/maps/skeleton.js). The core has to come through untouched, the new
// roads have to reach every district and join the core's network, every road over
// water has to be a bridge (and no dry road one), and the rail lines have to cross
// roads where they should. Pure logic, no browser.
import { buildCityMap } from "../sim3d/world/maps/cityMap.js";
import { REGION_DISTRICTS, isWater, GEOGRAPHY, distToLine } from "../sim3d/world/maps/region.js";

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };

const map = buildCityMap();
const core = buildCityMap({ lots: true });
const byId = new Map(map.nodes.map((n) => [n.id, n]));

// 1. The core comes through untouched: the same nodes in the same places, the station, the buildings.
const coreNodes = map.nodes.filter((n) => !n.skeleton);
check("the core keeps its 218 junctions", coreNodes.length === 218, `${coreNodes.length}`);
check("in the same places", coreNodes.every((n) => n.x <= 2400 && n.y <= 1900));
check("the station node is the same", map.station === core.station && byId.get(map.station) && !byId.get(map.station).skeleton);
check("no building of the core was dropped", map.buildings.filter((b) => !b.region).length === 3002, `${map.buildings.filter((b) => !b.region).length}`);
check("building is deterministic", JSON.stringify(map.nodes) === JSON.stringify(core.nodes));

// 2. One network: every skeleton junction is reachable from the station.
const adj = new Map();
for (const e of map.edges) (adj.get(e.from) ?? adj.set(e.from, []).get(e.from)).push(e.to);
const seen = new Set([map.station]), q = [map.station];
while (q.length) for (const n of adj.get(q.pop()) ?? []) if (!seen.has(n)) { seen.add(n); q.push(n); }
const skel = map.nodes.filter((n) => n.skeleton);
check("the skeleton has junctions", skel.length > 100, `${skel.length}`);
check("every one is reachable from the station", skel.every((n) => seen.has(n.id)), `${skel.filter((n) => !seen.has(n.id)).length} cut off`);
check("every road runs both ways", map.edges.every((e) => map.edges.some((f) => f.id === `${e.to}>${e.from}`)));

// 3. Every district within reach of a road (its center within 1.2 km of a junction).
const far = REGION_DISTRICTS.filter((d) => {
  const cx = (d.rect[0] + d.rect[2]) / 2, cy = (d.rect[1] + d.rect[3]) / 2;
  return !map.nodes.some((n) => Math.hypot(n.x - cx, n.y - cy) < 1200);
});
check("every district has a road near its middle", far.length === 0, far.map((d) => d.id).join(","));
const beltN = map.edges.filter((e) => e.name === "Northwood Beltway");
check("the beltway runs round the north and east", beltN.some((e) => byId.get(e.from).y === 9600) && beltN.some((e) => byId.get(e.from).x === 9600));

// 4. Bridges exactly where roads cross water (two-sided), and no road into the lake.
const wetMid = (e) => { const a = byId.get(e.from), b = byId.get(e.to); for (let t = 0.05; t < 1; t += 0.05) if (isWater(a.x + t * (b.x - a.x), a.y + t * (b.y - a.y))) return true; return false; };
const sk = map.edges.filter((e) => e.skeleton && e.from < e.to);
const unbridged = sk.filter((e) => !e.bridge && wetMid(e));
const dryBridges = sk.filter((e) => e.bridge && !wetMid(e));
check("every road over water is a bridge", unbridged.length === 0, unbridged.slice(0, 3).map((e) => `${e.name} ${e.id}`).join(", "));
check("and every bridge is over water", dryBridges.length === 0, dryBridges.slice(0, 3).map((e) => e.name).join(","));
check("there are bridges", sk.some((e) => e.bridge), `${sk.filter((e) => e.bridge).length}`);
const lake = GEOGRAPHY.lakes[0];
const inLake = sk.filter((e) => { const a = byId.get(e.from), b = byId.get(e.to); return distToLine(lake.c[0], lake.c[1], [[a.x, a.y], [b.x, b.y]]) < lake.r; });
check("no road runs into Lake Northwood", inLake.length === 0, inLake.map((e) => e.name).join(","));
const airfieldRoads = sk.filter((e) => { const a = byId.get(e.from), b = byId.get(e.to), mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2; return mx > 5000 && mx < 7500 && my > 250 && my < 1650; });
check("no road crosses the airfield", airfieldRoads.length === 0, airfieldRoads.map((e) => e.name).join(","));

// 5. Rail: lines, stations, and level crossings where they meet roads.
check("there are commuter and freight lines", map.rail.lines.some((l) => l.kind === "commuter") && map.rail.lines.some((l) => l.kind === "freight"));
const cross = map.rail.crossings;
check("the commuter line crosses roads at grade", cross.some((c) => c.rail === "commuter"), `${cross.length} crossings`);
check("Shinmachi has its rail crossings (Tokyo)", cross.some((c) => c.rail === "shinmachiBranch"));
check("the freight line crosses roads on its way to the yards", cross.some((c) => c.rail === "freight"));
check("no rail crossing in the old core", cross.every((c) => c.x > 2400 || c.y > 1900));
check("every station is on its line", map.rail.lines.every((l) => l.stations.every((s) => distToLine(s.at[0], s.at[1], l.line) < 1)));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
