// verifyPartnerRoute.mjs: the partner's route starts in the lane the truck is in (not at the
// nearest junction, which sent it over the curbs), and it brakes for a car ahead.
import { gameMap } from "../sim3d/world/maps/gameMap.js";
import { buildRoadGraph, route, tripPolyline, sampleAt } from "../sim3d/traffic/traffic.js";
import { createAutoDriver, roadUnder, trimStart } from "../sim3d/vehicle/autoDriver.js";

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };
const map = gameMap(), g = buildRoadGraph(map);
const short = [...g.out.values()].flat().filter((r) => r.len < 25);
check("no junctions sit on top of each other", short.length === 0, short.slice(0, 3).map((r) => `${r.e.name} ${r.len.toFixed(0)} m at ${r.a.x},${r.a.y}`).join("; "));
const road = [...g.out.values()].flat().find((r) => r.len > 80);
const ux = (road.b.x - road.a.x) / road.len, uy = (road.b.y - road.a.y) / road.len;
const x = road.a.x + ux * road.len * 0.6 - uy * 3, y = road.a.y + uy * road.len * 0.6 + ux * 3;
const here = roadUnder(g, x, y, ux, uy);
check("the road under a truck mid-block is its own, the way it faces", here.a.id === road.a.id && here.b.id === road.b.id);
const dest = map.buildings.find((b) => b.id === map.hospitalId).node;
const poly = trimStart(tripPolyline(g, [here, ...route(g, here.b.id, dest)], 1), x, y, road.len);
const p0 = sampleAt(poly, 0), p1 = sampleAt(poly, 10);
const along = (p0.x - x) * ux + (p0.y - y) * uy, side = Math.hypot(p0.x - x, p0.y - y);
check("the route starts beside the truck, in the road", Math.abs(along) < 1 && side < road.width / 2 + 4, `${side.toFixed(1)} m`);
check("and runs forward from there", (p1.x - p0.x) * ux + (p1.y - p0.y) * uy > 5);

const target = (cars) => {
  const veh = { input: {}, speed: () => 8, forwardSpeed: () => 8, params: { maxSteerAngle: 0.6 }, state: { steerAngle: 0 } };
  const d = createAutoDriver(veh, { poly });
  d.update(1 / 60, { x: p0.x, y: p0.y, yaw: Math.atan2(p0.ux, p0.uy) }, cars);
  return d.state.speedTarget;
};
const car = sampleAt(poly, 12), clear = target([]), blocked = target([{ x: car.x, y: car.y }]);
check("a clear lane is driven", clear > 5, clear.toFixed(1));
check("a car 12 m ahead slows the truck", blocked < 5, blocked.toFixed(1));
check("a car beside the road does not", target([{ x: car.x - car.uy * 6, y: car.y + car.ux * 6 }]) === clear);
// Stopped behind a parked car, the partner waits, then pulls out round it.
{
  let v = 0;
  const veh = { input: {}, speed: () => v, forwardSpeed: () => v, params: { maxSteerAngle: 0.6 }, state: { steerAngle: 0 } };
  const d = createAutoDriver(veh, { poly }), pose = { x: p0.x, y: p0.y, yaw: Math.atan2(p0.ux, p0.uy) };
  const near = sampleAt(poly, 14), parked = [{ x: near.x, y: near.y }];
  for (let i = 0; i < 60; i++) d.update(1 / 60, pose, parked);
  check("it waits behind a stopped car first", d.state.passing === 0 && d.state.speedTarget < 3, d.state.speedTarget.toFixed(1));
  for (let i = 0; i < 360; i++) d.update(1 / 60, pose, parked);
  check("then pulls out to go round", d.state.passing > 2 && d.state.speedTarget > 1, `${d.state.passing} m at ${d.state.speedTarget.toFixed(1)}`);
  for (let i = 0; i < 60; i++) d.update(1 / 60, pose, []);
  check("and comes back once it is past", d.state.passing === 0);
}
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
