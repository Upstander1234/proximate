// verifyEmergencyTraffic.mjs: background emergency crews on the city road graph, and the Route 9
// interchange ramps they can use. Pure modules, no renderer, no physiology.
//   node src/scripts/verifyEmergencyTraffic.mjs
import { readFileSync } from "node:fs";
import { gameMap } from "../sim3d/world/maps/gameMap.js";
import { addInterchange, INTERCHANGE } from "../sim3d/world/maps/interchange.js";
import { buildRoadGraph, route } from "../sim3d/traffic/traffic.js";
import { createEmergencyTraffic, MAX_BACKGROUND_UNITS, BACKGROUND_CULL_M, MODEL_BY_KIND } from "../sim3d/traffic/emergencyTraffic.js";

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${ok ? "" : "  " + info}`); };

const map = gameMap();
const g = buildRoadGraph(map);
check("the city map has a Route 9 / Alameda interchange", Array.isArray(map.interchanges) && map.interchanges.some((i) => i.id === INTERCHANGE.id));
const ramps = map.edges.filter((e) => e.type === "ramp");
check("the interchange has ramp edges with ramp width and one lane", ramps.length >= 4 && ramps.every((e) => e.widthM === 7 && e.lanes === 1) && ramps.every((e) => g.out.get(e.from)?.length > 0),
  `${ramps.length} ramp edges`);
const rampIds = new Set(ramps.map((e) => e.id));
const routeIds = (r) => (r ?? []).map((x) => (typeof x === "string" ? x : x?.e?.id ?? x?.id));
const westToSouth = routeIds(route(g, "n78", "n16"));
const eastToSouth = routeIds(route(g, "n79", "n16"));
const southToWest = routeIds(route(g, "n16", "n78"));
const straight = routeIds(route(g, "n78", "n79"));
check("a vehicle turning off Route 9 at the interchange takes a ramp", westToSouth.some((id) => rampIds.has(id)) && eastToSouth.some((id) => rampIds.has(id))
  && southToWest.some((id) => rampIds.has(id)), `${westToSouth.length}/${eastToSouth.length}/${southToWest.length} edges`);
check("through traffic stays on the highway", straight.length > 0 && !straight.some((id) => rampIds.has(id)));
const again = addInterchange({ nodes: [...map.nodes], edges: [...map.edges], interchanges: [...map.interchanges] });
check("adding the interchange twice does not duplicate it", again.interchanges.filter((i) => i.id === INTERCHANGE.id).length === 1);

const fleet = createEmergencyTraffic(map, { count: 99, rng: (() => { let s = 7; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); })() });
check("the background fleet is capped", fleet.units.length > 0 && fleet.units.length <= MAX_BACKGROUND_UNITS && fleet.maxUnits === MAX_BACKGROUND_UNITS,
  `${fleet.units.length} units`);
check("the fleet mixes emergency services when stations allow it", new Set(fleet.units.map((u) => u.kind)).size >= 2, fleet.units.map((u) => u.kind).join(","));
check("each background unit has a road model and a lights state", fleet.units.every((u) => !!MODEL_BY_KIND[u.kind] && u.model === MODEL_BY_KIND[u.kind] && u.lights === true));
check("background units start at stations and have a route", fleet.units.every((u) => u.phase === "call" && u.poly?.len > 0 && Number.isFinite(u.x) && Number.isFinite(u.y)));
const near = { x: fleet.units[0].x + 10, y: fleet.units[0].y };
const startZero = { x: fleet.units[0].x, y: fleet.units[0].y };
for (let i = 0; i < 120; i++) fleet.step(1 / 60, i / 60, { x: fleet.units[0].x, y: fleet.units[0].y });
const moved = Math.hypot(fleet.units[0].x - startZero.x, fleet.units[0].y - startZero.y);
check("a nearby unit drives along its route", moved > 1 && fleet.units[0].active === true, `moved ${moved.toFixed(1)} m`);
const before = fleet.units.map((u) => ({ x: u.x, y: u.y }));
for (let i = 0; i < 60; i++) fleet.step(1 / 60, 2 + i / 60, { x: -99999, y: -99999 });
const stayed = fleet.units.every((u, i) => Math.hypot(u.x - before[i].x, u.y - before[i].y) < 0.001);
check("far units are skipped and do not move", stayed && fleet.units.every((u) => u.active === false) && fleet.maxDistance === BACKGROUND_CULL_M);
check("nearby units keep working when brought back in range", (() => {
  const u = fleet.units.find((x) => x.poly && x.phase === "call") ?? fleet.units[0];
  const b = { x: u.x, y: u.y };
  for (let i = 0; i < 90 && Math.hypot(u.x - b.x, u.y - b.y) <= 0.1; i++) fleet.step(1 / 60, 3 + i / 60, { x: u.x, y: u.y });
  return u.active && Math.hypot(u.x - b.x, u.y - b.y) > 0.1;
})());

const callSrc = readFileSync(new URL("../sim3d/game/call3d.js", import.meta.url), "utf8");
const lifeSrc = readFileSync(new URL("../sim3d/game/life3d.js", import.meta.url), "utf8");
const viewSrc = readFileSync(new URL("../sim3d/traffic/emergencyView.js", import.meta.url), "utf8");
const gameMapSrc = readFileSync(new URL("../sim3d/world/maps/gameMap.js", import.meta.url), "utf8");
check("both 3D games run background emergency traffic", /createEmergencyTraffic\(MAP/.test(callSrc) && /createEmergencyTraffic\(MAP/.test(lifeSrc)
  && /emergency\.step\(/.test(callSrc) && /emergency\.step\(/.test(lifeSrc) && /emergencyView\??\.dispose\(\)/.test(callSrc) && /emergencyView\.dispose\(\)/.test(lifeSrc));
check("the view flashes red and blue roof lights and hides inactive units", /flashPattern/.test(viewSrc) && /redLamp/.test(viewSrc) && /blueLamp/.test(viewSrc)
  && /setEnabled\(on\)/.test(viewSrc) && /redLamp\.setEnabled\(lit/.test(viewSrc));
check("gameMap adds the interchange to the live city map", /addInterchange\(map\)/.test(gameMapSrc));

console.log(`verifyEmergencyTraffic: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
