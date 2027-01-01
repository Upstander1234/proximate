// verifyStationBayDoors.mjs: every EMS and fire station in the built map opens its bay door
// onto open ground, not the building next door (W091).
// node src/scripts/verifyStationBayDoors.mjs
import { readFileSync } from "node:fs";
import { buildCityMap } from "../sim3d/world/maps/cityMap.js";
import { SITES } from "../sim3d/world/maps/sites.js";
import { bayClear, bayApronCorners, bayMouth, bayFacing, bayFacingFootprint, isStation } from "../sim3d/world/bayDoor.js";

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${ok ? "" : "  " + info}`); };
const src = (p) => readFileSync(new URL(p, import.meta.url), "utf8");

const map = buildCityMap({ seed: 1 });
const stations = map.buildings.filter(isStation);
const siteStations = SITES.filter(([, , b]) => isStation(b));
const ids = new Set(stations.map((b) => b.id));
const wanted = ["ems-1", "ems-2", "ems-3", "fire-1", "fire-2", "fire-3", ...siteStations.map(([, , b]) => b.id)];
check("every core and regional station is in the map data", wanted.every((id) => ids.has(id)) && stations.length === wanted.length,
  `${stations.length} stations, wanted ${wanted.length}`);

const FACE_VECTOR = { s: [0, -1], n: [0, 1], e: [1, 0], w: [-1, 0] };
const blocked = [], misoriented = [], outside = [];
for (const s of stations) {
  if (!bayClear(s, map.buildings)) blocked.push(s.id);
  const dir = bayFacing(s), f = FACE_VECTOR[s.face];
  if (!f || dir.x * f[0] + dir.y * f[1] < 0.999) misoriented.push(`${s.id}:${s.face}`);
  const corner = bayMouth(s), apron = bayApronCorners(s);
  if (!Number.isFinite(corner.x) || !Number.isFinite(corner.y) || apron.length !== 4) outside.push(s.id);
}
check("no station has a building standing in its bay apron", blocked.length === 0, blocked.join(", "));
check("every station's bay door faces the frontage it is turned to", misoriented.length === 0, misoriented.join(", "));
check("every bay door and apron has real geometry", outside.length === 0, outside.join(", "));

// A station footprint turned by a quarter turn keeps the same map rectangle.
{
  const fp = { w: 34, d: 24, rot: 0 };
  const turned = bayFacingFootprint(fp, "s");
  check("turning a station for a north or south frontage swaps its sides without moving it", turned.w === 24 && turned.d === 34 && Math.abs(turned.rot - Math.PI / 2) < 1e-9);
  const east = bayFacingFootprint(fp, "e");
  check("an east or west frontage keeps the sides and turns half round", east.w === 34 && east.d === 24 && Math.abs(east.rot - Math.PI) < 1e-9);
}

// Wiring: the map turns every station, the lot packer keeps the apron clear, and gameMap does not
// turn EMS 1 a second time.
{
  const city = src("../sim3d/world/maps/cityMap.js");
  const sites = src("../sim3d/world/maps/sites.js");
  const lots = src("../sim3d/world/maps/fillLots.js");
  const game = src("../sim3d/world/maps/gameMap.js");
  check("the city map turns station footprints to their frontage", /bayFacingFootprint\(footprint, face\)/.test(city));
  check("regional sites turn station footprints to their frontage", /bayFacingFootprint\(\{ w, d \}, face\)/.test(sites));
  check("the lot packer treats every bay apron as taken ground", /isStation\(b\)\) addRect\(bayApronCorners\(b\)\)/.test(lots));
  check("gameMap leaves EMS 1 as the city map turned it", !/quarterTurns/.test(game));
}

console.log(`\n${pass} passed, ${fail} failed.`);
process.exit(fail ? 1 : 0);
