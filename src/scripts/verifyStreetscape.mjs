// verifyStreetscape.mjs: what stands along the streets (world/streetscape.js), the parked cars
// against the moving lanes (world/streetRules.js) and where the passers-by walk (people/crowd.js).
//   node src/scripts/verifyStreetscape.mjs
import { planStreet, planYard, propPieces, propBounds, HYDRANT_CLEAR, PARK_CORNER, PARK_SPACE } from "../sim3d/world/streetscape.js";
import { PARK_W, parkingOn, travelWidth, CAR_SIZE, VEHICLE_SIZE } from "../sim3d/world/streetRules.js";
import { stationRigs, stationKinds } from "../sim3d/world/stationRigs.js";
import { clipToNeighbors } from "../sim3d/world/facades.js";
import { createCrowd, WALK_IN } from "../sim3d/people/crowd.js";
import { slabRuns } from "../sim3d/world/sidewalkCut.js";
import { planFill, inDoorPath, FILL_REACH } from "../sim3d/world/streetFill.js";

let pass = 0, fail = 0;
const ok = (name, cond) => { if (cond) pass++; else { fail++; console.log("FAIL", name); } };
const road = (o = {}) => ({ id: "a|b", ax: 0, ay: 0, ux: 1, uy: 0, s0: 6, s1: 244, width: 11, type: "local", zone: "residential", bridge: false, ...o });

for (const [type, width] of [["local", 11], ["arterial", 22]]) {
  for (const zone of ["residential", "downtown", "commercial", "industrial", "campus"]) {
    const r = road({ id: `${type}-${zone}`, type, width, zone }), { props, cars } = planStreet(r);
    const half = width / 2, label = `${type} ${zone}`;
    ok(`${label}: something stands on the street`, props.length > 10);
    ok(`${label}: cars park`, cars.length > 0);
    ok(`${label}: every prop is on the sidewalk, off the roadway and off the walking line`,
      props.every((p) => ["manhole", "drain"].includes(p.k) ? Math.abs(p.z) < half
        : Math.abs(p.z) > half && Math.abs(p.z) < half + WALK_IN - 0.3 - 0.29));
    ok(`${label}: every car is wholly inside its parking lane`, cars.every((c) => {
      const w = CAR_SIZE[c.kind].w / 2, off = Math.abs(c.z);
      return off + w <= half - 0.05 && off - w >= half - PARK_W - 0.2;
    }));
    ok(`${label}: no car within reach of a junction`, cars.every((c) => c.x > r.s0 + PARK_CORNER && c.x < r.s1 - PARK_CORNER));
    ok(`${label}: no car by a hydrant`, props.filter((p) => p.k === "hydrant").every((h) =>
      cars.every((c) => Math.sign(c.z) !== Math.sign(h.z) || Math.abs(c.x - h.x) >= HYDRANT_CLEAR)));
    ok(`${label}: cars do not overlap`, cars.every((a, i) => cars.every((b, j) => i === j || Math.sign(a.z) !== Math.sign(b.z) || Math.abs(a.x - b.x) > (CAR_SIZE[a.kind].len + CAR_SIZE[b.kind].len) / 2)));
    ok(`${label}: right-hand parking`, cars.every((c) => Math.abs(Math.sin(c.yaw) - (c.z < 0 ? 1 : -1)) < 0.01));
    ok(`${label}: the same road plans the same way twice`, JSON.stringify(planStreet(r)) === JSON.stringify(planStreet(r)));
  }
}
{
  const seen = new Set();
  for (let i = 0; i < 20; i++) for (const zone of ["residential", "downtown", "commercial", "campus"]) {
    for (const p of planStreet(road({ id: `c${i}${zone}`, zone })).props) seen.add(p.face ?? p.k);
  }
  for (const k of ["speed", "hours", "noPark", "cabinet", "bollard", "rack", "manhole", "drain"]) ok(`curb details: ${k} turns up`, seen.has(k));
  for (const face of ["speed", "hours", "noPark"]) ok(`sign ${face}: finite shape`, propPieces({ k: "sign", face, mph: 25, v: 1 }).every((q) => q.b.every(Number.isFinite)));
}
{
  const gap = { px: 7, mx: 20, pz: 7, mz: 2 }, doors = { px: [[-0.5, 0.5]], mx: [[-2.1, 2.1]] };
  const kinds = stationKinds("fireStation", { engine: 1, truck: 1 });
  const spots = stationRigs({ kinds, X: 20, Z: 14, doors, gap, sides: ["mz", "px", "mx"] });
  ok("a fire station parks its engine and aerial", spots.map((s) => s.kind).join() === "engine,ladder");
  ok("station vehicles skip a side with no room", spots.every((s) => s.side !== "mz"));
  ok("station vehicles stand off the wall and clear of the door", spots.every((s) => s.x > 20 && Math.abs(s.z) - VEHICLE_SIZE[s.kind].len / 2 >= 0.5));
  ok("a fire station parks its rescue truck, under either name", ["rescue", "heavyRescue"].every((k) => stationKinds("fireStation", { engine: 1, [k]: 1 }).join() === "engine,rescue"));
  ok("a fire station parks its water tender and two brush trucks", stationKinds("fireStation", { brush: 2, waterTender: 1 }).join() === "tender,brush,brush");
  ok("a fire station parks its hazmat unit beside the engine", stationKinds("fireStation", { engine: 1, hazmat: 1 }).join() === "engine,hazmat");
  ok("the airfield station parks two crash tenders", stationKinds("fireStation", { arff: 2 }).join() === "arff,arff");
  ok("the lifeguard headquarters parks its two trucks, not its boat", stationKinds("fireStation", { rescueBoat: 1, lifeguardTruck: 2 }).join() === "lifeguard,lifeguard");
  ok("a police station parks two cars at most", stationKinds("policeStation", { patrol: 4 }).length === 2);
}
ok("a space is long enough for the longest car", Object.values(CAR_SIZE).every((s) => s.len < PARK_SPACE - 0.4));
for (const [type, width] of [["lane", 5.5], ["shoppingStreet", 8]]) {
  const { props, cars } = planStreet(road({ type, width, zone: "tokyo", s1: 64 }));
  ok(`${type}: no parking`, cars.length === 0);
  ok(`${type}: still furnished`, props.length > 3);
}
ok("a shopping street strings pennants", planStreet(road({ type: "shoppingStreet", width: 8, zone: "tokyo" })).props.some((p) => p.k === "bunting"));
ok("pennants run across the street", planStreet(road({ type: "shoppingStreet", width: 8, zone: "tokyo" })).props
  .filter((p) => p.k === "bunting").every((p) => Math.abs(Math.cos(p.rotY)) < 0.01));
for (const o of [{ bridge: true }, { type: "highway", width: 22 }]) {
  const { props, cars } = planStreet(road(o));
  ok(`bare: ${JSON.stringify(o)}`, props.length === 0 && cars.length === 0);
}
{
  const keepOut = [{ x: 120, y: 0, r: 40, inner: 12 }];
  const { props, cars } = planStreet(road(), { keepOut });
  ok("no car parks at a kept place", cars.every((c) => Math.hypot(c.x - 120, c.z) >= 40));
  ok("nothing stands at its door", props.every((p) => Math.hypot(p.x - 120, p.z) >= 12));
  ok("and the street still parks beyond it", cars.length > 0);
  const none = planStreet(road(), { blocked: () => true });
  ok("nothing is put where something already is", none.props.length === 0 && none.cars.length === 0);
}
ok("parking only where the travel lanes still fit", parkingOn("local", 11, 2) && parkingOn("arterial", 22, 4) && !parkingOn("local", 9, 2) && !parkingOn("arterial", 14, 4) && !parkingOn("lane", 11, 2) && !parkingOn("arterial", 22, 4, true));
ok("the moving lanes give up the parking lanes", travelWidth("local", 11, 2) === 11 - 2 * PARK_W && travelWidth("lane", 5.5, 2) === 5.5);

{
  const house = { id: "h1", pos: { x: 0, y: 0 }, rotY: 0, X: 6, Z: 7, front: "px", doors: { px: [[-0.6, 0.6]] } };
  const yard = planYard(house);
  ok("a house has a planted yard", yard.some((p) => p.k === "yardTree") && yard.length >= 5);
  ok("nothing of the yard is inside the house", yard.every((p) => Math.abs(p.x) > 6 || Math.abs(p.z) > 7));
  ok("the front door is clear", yard.every((p) => !(p.x > 6 && p.x < 7 && Math.abs(p.z) < 1.5)));
  ok("trees and sheds keep to the back", yard.filter((p) => p.k !== "shrub").every((p) => p.x < -6));
  ok("no street, no yard", planYard({ ...house, front: null }).length === 0);
}

{
  const kinds = new Set();
  for (let i = 0; i < 40; i++) for (const zone of ["residential", "downtown", "tokyo", "commercial", "campus"]) {
    for (const p of planStreet(road({ id: `k${i}${zone}`, zone, type: i % 2 ? "arterial" : "shoppingStreet", width: i % 2 ? 22 : 8 })).props) kinds.add(p.k);
  }
  for (const k of [...kinds, "yardTree", "shrub", "shed"]) {
    const pieces = propPieces({ k, v: 3, len: 9 });
    ok(`${k}: has a shape made of finite numbers`, pieces.length > 0 && pieces.every((q) => (q.b ?? q.cyl ?? q.cone ?? q.mesh?.p ?? q.tris.flat()).every(Number.isFinite)));
  }
}

{
  let s = 1;
  const rng = () => (s = (s * 48271) % 2147483647) / 2147483647;
  const roads = [];
  for (let i = -4; i <= 4; i++) for (let j = -4; j < 4; j++) {
    roads.push({ a: { x: i * 100, y: j * 100 }, b: { x: i * 100, y: (j + 1) * 100 }, width: 11, e: { type: "local" } });
  }
  const focus = { x: 0, z: 0 };
  const crowd = createCrowd({ roads, rng, count: 24, focus });
  const offRoad = () => crowd.walkers.every((w) => roads.every((r) => Math.abs(w.x - r.a.x) > 5.5 || w.z < r.a.y || w.z > r.b.y));
  ok("walkers are all out", crowd.walkers.length === 24 && crowd.walkers.every((w) => w.road));
  ok("on the sidewalk, not the road", offRoad() && crowd.walkers.every((w) => Math.abs(Math.abs(w.x - w.road.a.x) - 5.5 - WALK_IN) <= 0.21));
  for (let i = 0; i < 600; i++) crowd.step(0.1, focus);
  ok("still on the sidewalk after a minute", offRoad());
  const before = crowd.walkers.map((w) => w.z);
  crowd.step(1, focus);
  ok("they walk", crowd.walkers.some((w, i) => Math.abs(w.z - before[i]) > 0.5));
  const away = { x: 300, z: 300 };
  crowd.step(0.1, away);
  ok("they follow the eye across town", crowd.walkers.every((w) => Math.hypot(w.x - away.x, w.z - away.z) <= 141));
  ok("and are not put down in front of it", crowd.walkers.filter((w) => Math.hypot(w.x - away.x, w.z - away.z) < 30).length === 0);
  ok("no streets, no crash", createCrowd({ roads: [], rng, count: 3, focus }).walkers.length === 3);
  // Buildings on the sidewalk of one straight street: 1 m in from the curb on one side, out to the curb
  // on a stretch of the other.
  const street = [{ a: { x: 0, y: -100 }, b: { x: 0, y: 100 }, width: 11, e: { type: "local" } }];
  const inBuilding = (x, z, pad) => (x > 6.5 - pad && Math.abs(z) < 30) || (x < -5.5 + pad && Math.abs(z) < 10);
  const tight = createCrowd({ roads: street, rng, count: 24, focus, inBuilding });
  const clear = () => tight.walkers.every((w) => !w.road || !inBuilding(w.x, w.z, 0.2));
  let inside = !clear(), passed = false, jump = 0;
  for (let i = 0; i < 3000; i++) {
    const was = tight.walkers.map((w) => w.x);
    tight.step(0.1, focus);
    inside ||= !clear();
    passed ||= tight.walkers.some((w) => w.road && w.x > 5.5 && w.x < 6.5 && Math.abs(w.z) < 20);
    tight.walkers.forEach((w, j) => { jump = Math.max(jump, Math.abs(w.x - was[j])); });
  }
  ok("nobody walks into a building", !inside);
  ok("they pass nearer the curb where there is room", passed);
  ok("and ease over rather than jump", jump < 0.5);
}

// Keeping out of walls: a wall 1 m behind the curb of a tight street, and a building next door.
{
  const width = 11, wall = width / 2 + 1;
  const inWall = (p) => propBounds(p).some(([x0, x1, z0, z1]) => {
    const c = Math.cos(p.rotY), s = Math.sin(p.rotY);
    return [x0, x1].some((x) => [z0, z1].some((z) => Math.abs(p.z - x * s + z * c) > wall));
  });
  for (const [zone, k] of [["downtown", "tree"], ["residential", "pole"]]) {
    const open = planStreet(road({ zone, width })).props, tight = planStreet(road({ zone, width }), { hits: inWall }).props;
    ok(`${zone}: in the open some ${k} would reach into the wall`, open.some((p) => p.k === k && inWall(p)));
    ok(`${zone}: nothing reaches into a wall`, !tight.some(inWall));
    ok(`${zone}: the ${k}s are kept, not just removed`, tight.filter((p) => p.k === k).length >= 0.9 * open.filter((p) => p.k === k).length);
  }
  const next = { x0: 5, x1: 12, z0: -4, z1: 4, h: 7 };
  const [cut, high, awning] = clipToNeighbors([
    { k: "fx_stone", c: "#fff", b: [-6, 6, 3, 3.4, 3.5, 4.5] },
    { k: "fx_stone", c: "#fff", b: [-6, 6, 8, 8.4, 3.5, 4.5] },
    { k: "fx_trim", c: "#fff", b: [4, 6, 2.6, 2.7, 0, 1.3], r: { axis: "x", a: 0.4, o: [0, 2.7, 0] } },
  ], [next]);
  ok("a cornice stops at the building next door", cut.b[0] === -6 && Math.abs(cut.b[1] - 5) <= 0.06);
  ok("one above its roof is left alone", high.b[1] === 6);
  ok("a tipped awning is only shortened along the wall", Math.abs(awning.b[1] - 5) <= 0.06 && awning.b[4] === 0 && awning.b[5] === 1.3);
  ok("a post inside the neighbor is dropped", clipToNeighbors([{ k: "fx_metal", c: "#fff", cyl: [6, 0, 0.1, 0, 2] }], [next]).length === 0);
}

// The sidewalk slab stops at the wall of a building standing on it (world/sidewalkCut.js).
{
  const runs = (cuts) => slabRuns(0, 40, cuts, 2.5).map((r) => `${r.from}-${r.to}:${r.width}`).join(" ");
  ok("an open sidewalk is one full slab", runs([]) === "0-40:2.5");
  ok("a building behind the sidewalk cuts nothing", runs([{ s0: 5, s1: 15, depth: 3 }]) === "0-40:2.5");
  ok("a close front narrows the slab to its wall", runs([{ s0: 5, s1: 15, depth: 0.5 }]) === "0-5:2.5 5-15:0.5 15-40:2.5");
  ok("a sliver between two fronts is not left standing out", runs([{ s0: 5, s1: 15, depth: 0.5 }, { s0: 15.3, s1: 25, depth: 0.5 }]) === "0-5:2.5 5-25:0.5 25-40:2.5");
  ok("a front at the curb leaves no slab", runs([{ s0: -3, s1: 50, depth: -0.2 }]) === "0-40:0");
}

{
  // The lots behind the sidewalk (world/streetFill.js). Houses or sheds 14 m behind the curb, doors facing the road.
  const lots = (zone) => [1, -1].flatMap((side) => Array.from({ length: 10 }, (_, i) => ({
    id: `${zone}${side}${i}`, zone, pos: { x: 15 + i * 24, y: side * 24 }, rotY: 0, X: 9, Z: 5,
    doors: { [side > 0 ? "mz" : "pz"]: [[-0.6, 0.6]] },
  })));
  for (const zone of ["residential", "industrial", "nyWalkup", "campus"]) {
    const all = lots(zone), near = () => all, r = road({ zone });
    const props = planFill(r, { near }), back = r.width / 2 + 2.5;
    ok(`${zone}: the lots are filled`, props.length > 10);
    ok(`${zone}: everything is behind the sidewalk and near it`, props.every((p) => propBounds(p).every(([x0, x1, z0, z1]) => {
      // Local +z faces the road, so the far corner from the road is -z.
      const off = Math.abs(p.z);
      return off - Math.max(Math.abs(z0), Math.abs(z1)) > back - 0.05 && off + Math.abs(z0) < back + FILL_REACH + 0.5 && x1 - x0 < 6.5;
    })));
    ok(`${zone}: nothing stands on the way out of a door`, props.every((p) => all.every((b) => !inDoorPath(b, p.x, p.z))
      && all.every((b) => Math.abs(p.x - b.pos.x) >= (p.len ?? 0) / 2 + 0.6 || Math.sign(p.z) !== Math.sign(b.pos.y))));
    // Fence boxes: every panel inside exactly one, none reaching past the run it covers.
    const panels = props.filter((p) => p.len), boxes = panels.filter((p) => p.solid);
    ok(`${zone}: each fence panel is solid once`, panels.every((p) => boxes.filter((b) => b.k === p.k && Math.abs(b.solidAt.y - p.z) < 0.01 && Math.abs(b.solidAt.x - p.x) < b.solid[0] / 2).length === 1)
      && boxes.reduce((n, b) => n + Math.round(b.solid[0] / b.len), 0) === panels.length);
    ok(`${zone}: the same road fills the same way twice`, JSON.stringify(props) === JSON.stringify(planFill(r, { near })));
    ok(`${zone}: every piece is made of finite numbers`, props.every((p) => propPieces(p).length > 0 && propPieces(p).every((q) => (q.b ?? q.cyl ?? q.cone ?? q.tris.flat()).every(Number.isFinite))));
    ok(`${zone}: nothing near a kept place`, planFill(r, { near, keepOut: [{ x: 120, y: 0, r: 40, inner: 12 }] }).every((p) => Math.hypot(p.x - 120, p.z) >= 40));
  }
  const yard = new Set();
  for (let i = 0; i < 20; i++) for (const p of planFill(road({ id: `y${i}`, zone: "industrial" }), { near: () => lots("industrial") })) yard.add(p.k);
  ok("a works yard has its fence and its clutter", ["chainLink", "pallets", "drums", "dumpster", "container", "transformer", "barrier"].every((k) => yard.has(k)));
  ok("no building behind, nothing built", planFill(road()).length === 0);
  ok("none on a highway, a bridge or a narrow lane", [{ type: "highway" }, { bridge: true }, { type: "lane" }].every((o) => planFill(road(o), { near: () => lots("residential") }).length === 0));
}

console.log(`verifyStreetscape: ${pass}/${pass + fail}`);
process.exit(fail ? 1 : 0);
