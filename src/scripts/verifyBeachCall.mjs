// verifyBeachCall.mjs: Northwood Beach is a reachable coastal call on sand, with a roadhead,
// walking distance and sand access path (world/places/beach.js, registry.js, gameMap.js, sliceCall,
// call3d), without breaking the existing road and map routing. Pure node where possible.
import { readFileSync } from "node:fs";
import { gameMap } from "../sim3d/world/maps/gameMap.js";
import { PLACES, groundAccess, groundFrame, placeFrame } from "../sim3d/world/places/registry.js";
import { GEOGRAPHY, isWater } from "../sim3d/world/maps/region.js";
import { buildRoadGraph, route } from "../sim3d/traffic/traffic.js";
import { curbStop, patrolStart } from "../sim3d/call/patrolCall.js";
import { parkedPose } from "../sim3d/call/onScene.js";

let pass = 0, fail = 0;
const ok = (name, cond, extra = "") => { if (cond) pass++; else { fail++; console.log(`FAIL ${name}${extra ? `  ${extra}` : ""}`); } };

const map = gameMap("city");
const beach = PLACES.beach;
const called = gameMap("city", "beach");
const ground = called.callGround;
ok("Northwood Beach is a ground place with no building", !!beach.ground && !beach.building && !map.sites.beach);
ok("the beach call goes to the ground place", called.callPlace === "beach" && called.callAddress === null && !!ground);
const [x0, y0, x1, y1] = GEOGRAPHY.beach[0];
ok("the beach is inside the coastal beach district on dry sand", beach.ground.x >= x0 && beach.ground.x <= x1 && beach.ground.y >= y0 && beach.ground.y <= y1 && !isWater(beach.ground.x, beach.ground.y, 0));
ok("no road reaches the beach itself, so the crew walk in", ground.walkM > 100 && ground.walkM < 700, `${ground.walkM.toFixed(1)} m`);
ok("the roadhead is on an actual road edge", map.edges.some((e) => e.id === ground.edge || (() => {
  const a = map.nodes.find((n) => n.id === e.from), b = map.nodes.find((n) => n.id === e.to);
  if (!a || !b) return false;
  const L2 = (b.x - a.x) ** 2 + (b.y - a.y) ** 2 || 1, t = Math.max(0, Math.min(1, ((ground.roadPoint.x - a.x) * (b.x - a.x) + (ground.roadPoint.y - a.y) * (b.y - a.y)) / L2));
  return Math.hypot(a.x + t * (b.x - a.x) - ground.roadPoint.x, a.y + t * (b.y - a.y) - ground.roadPoint.y) < 0.01;
})()));
ok("the roadhead is dry land and not in the ocean or a river", !isWater(ground.roadPoint.x, ground.roadPoint.y, 0));
ok("the walking distance is the straight sand access from roadhead to patient", Math.abs(ground.walkM - Math.hypot(ground.center.x - ground.roadPoint.x, ground.center.y - ground.roadPoint.y)) < 1e-6);
ok("the access path is listed from the roadhead to the beach", ground.path.length === 2 && ground.path[0].x === ground.roadPoint.x && ground.path[1].x === ground.center.x);
ok("groundAccess and groundFrame agree for the same map", (() => { const a = groundAccess(map, beach), f = groundFrame(map, beach); return !!a && !!f && Math.abs(a.walkM - f.walkM) < 1e-9 && f.curb === a.walkM; })());

// Existing routing still works: from the station to the beach roadhead, and to the normal call house.
{
  const graph = buildRoadGraph(map);
  const from = map.station;
  const toBeach = route(graph, from, ground.node, null);
  ok("the road route from the station reaches the beach's roadhead junction", Array.isArray(toBeach) && toBeach.length > 0, String(toBeach?.length));
  ok("the route ends on the road nearest the beach", toBeach.at(-1).b.id === ground.node);
  const normal = gameMap("city");
  const bld = normal.buildings.find((b) => b.id === normal.callAddress);
  ok("the ordinary city call still goes to its building", !!bld && normal.callPlace === null && normal.callAddress === bld.id);
  const toHouse = route(graph, from, bld.node, null);
  ok("the ordinary city call still has a road route", Array.isArray(toHouse) && toHouse.length > 0);
  const slice = gameMap("slice");
  ok("the slice map keeps its own address", slice.callAddress === "slice-house1" && slice.callPlace == null && slice.callGround == null);
}
{
  const stop = curbStop(called, null);
  ok("the county unit parks at the beach roadhead", Math.hypot(stop.x - ground.roadPoint.x, stop.y - ground.roadPoint.y) < 1e-9 && stop.node === ground.node);
  const pose = parkedPose(called, null);
  ok("the parked ambulance is finite and off the sand", Number.isFinite(pose.position.x) && Number.isFinite(pose.position.z) && Math.hypot(pose.position.x - ground.center.x, pose.position.z - ground.center.y) > ground.walkM - 20);
  const start = patrolStart(called, null);
  ok("a volunteer can also be routed toward the beach on foot", Number.isFinite(start.x) && Number.isFinite(start.z) && Number.isFinite(start.walkM));
}

// The scene itself: sand, path, beach props, patient on sand, bystander present.
{
  const frame = placeFrame(map, beach, undefined);
  ok("placeFrame chooses the ground frame for the beach", frame === groundFrame(map, beach) || (frame && Math.abs(frame.walkM - ground.walkM) < 1e-9));
  const items = beach.items(frame.X, frame.Z, frame, "boxJellyfishSting");
  const stage = beach.stage(frame.X, frame.Z, frame, "boxJellyfishSting");
  const path = items.find((i) => i.path);
  ok("the scene draws the sand and a sand access path", items.some((i) => i.surface === "sand") && !!path);
  ok("the path starts at the beach and ends at the roadhead", (() => {
    const a = frame.toW(path.x - path.w / 2, path.z), b = frame.toW(path.x + path.w / 2, path.z), c = frame.toW(0, 0);
    return Math.hypot(a.x - c.x, a.y - c.y) <= 3 && Math.hypot(b.x - ground.roadPoint.x, b.y - ground.roadPoint.y) < 0.01;
  })());
  ok("the scene has a beach umbrella, towel and cooler", items.filter((i) => i.solid).length >= 2 && items.some((i) => i.color === "#D2453A") && items.some((i) => i.color === "#2F7FA8") && items.some((i) => i.color === "#2D6FB0"));
  ok("the beach place is named Northwood Beach, not a car park or the old sand lot", /Northwood Beach/i.test(beach.name) && !/park|shops|lot/i.test(beach.name));
  const pw = frame.toW(stage.patient.x, stage.patient.z);
  ok("the patient lies on the sand near the coast, not in the car park", stage.patient.posture === "supine" && !isWater(pw.x, pw.y, 0) && Math.hypot(pw.x - ground.center.x, pw.y - ground.center.y) < 5 && Math.hypot(pw.x - ground.roadPoint.x, pw.y - ground.roadPoint.y) > 100);
  ok("the patient is off the access path", (() => { const p = items.find((i) => i.path); return stage.patient.x < p.x - p.w / 2 || Math.abs(stage.patient.z - p.z) > p.d / 2; })());
  ok("the swimmer bystander is beside the patient on sand", !!stage.bystander && Math.hypot(stage.bystander.x - stage.patient.x, stage.bystander.z - stage.patient.z) < 2.5);
  ok("no building or car-park item is in the beach scene", !items.some((i) => /park|car|store|building/i.test(`${i.prop ?? ""} ${i.model ?? ""}`)));
}
{
  const call3d = readFileSync(new URL("../sim3d/game/call3d.js", import.meta.url), "utf8");
  const slice = readFileSync(new URL("../sim3d/call/sliceCall.js", import.meta.url), "utf8");
  const registry = readFileSync(new URL("../sim3d/world/places/registry.js", import.meta.url), "utf8");
  ok("the 3D call uses the shared place frame for a ground place", /placeFrame\(MAP, place, MAP\.buildings\.find/.test(call3d));
  ok("the 3D call guards the missing address for interiors, doors and the walk-up", /if \(MAP\.callAddress\) world\?\.interiors\.pin\(MAP\.callAddress\)/.test(call3d)
    && /if \(MAP\.callAddress\) world\.doors\.openBuilding\(MAP\.callAddress\)/.test(call3d) && /MAP\.callAddress \? world\?\.walkUp\?\.\(MAP\.callAddress\)/.test(call3d));
  ok("the call runtime ends the drive at the roadhead and logs the walk", /const arriveAt = ground \? \{ \.\.\.ground\.roadPoint \} : target/.test(slice)
    && /arriveAt/.test(slice) && /nearest road ends \$\{Math\.round\(ground\.walkM\)\} m from the sand/.test(slice) && /Follow the sand access path on foot/.test(slice));
  ok("a ground place takes no building in applyPlaces", /if \(p\.ground\) continue; \/\/ a ground place takes no building/.test(registry));
  ok("the beach path is walked at the ground, and the map keeps a road point for it", /callGround/.test(readFileSync(new URL("../sim3d/world/maps/gameMap.js", import.meta.url), "utf8")));
}
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
