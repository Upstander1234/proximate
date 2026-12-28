// verifyPlaces3d.mjs: every place a call can happen (../sim3d/world/places/) gets a building,
// its pieces stay where they belong, and nobody is put inside one of them. No browser.
import { gameMap } from "../sim3d/world/maps/gameMap.js";
import { PLACES, PLACE_STAGING, streetFrame, standHeight } from "../sim3d/world/places/registry.js";
import { interiorLayout } from "../sim3d/world/interiors.js";
import { planDoor, walkWorld, sidePoint, localToMap } from "../sim3d/world/doors.js";
import { loadScenario } from "../sim3d/call/scenario3d.js";
import { assignPlaces } from "../sim3d/life/places3d.js";
import { patrolSites } from "../sim3d/call/patrolSites.js";
import { LOCATIONS } from "../campaign/life.js";

let pass = 0, fail = 0;
const check = (name, ok, extra = "") => { if (ok) pass++; else { fail++; console.log(`FAIL ${name} ${extra}`); } };

const map = gameMap("city");
const nodes = new Map(map.nodes.map((n) => [n.id, n]));
const world = walkWorld(map);
const used = Object.values(map.sites);
check("no two places share a building, and none takes the flat", new Set(used).size === used.length && !used.includes(map.callAddress));
const elsewhere = new Set([...patrolSites(map), ...[...assignPlaces(map, LOCATIONS).values()].map((q) => q.building)]);
// A place outside a public building (building.shared) may share it: the court is the school clinic's school.
const own = Object.entries(map.sites).filter(([p]) => !PLACES[p].building.shared).map(([, id]) => id);
check("no place is a story place's building or a PATROL address", own.every((id) => !elsewhere.has(id)));

for (const p of Object.values(PLACES)) {
  const id = map.sites[p.id];
  check(`${p.id}: has a building`, !!id);
  if (!id) continue;
  const b = map.buildings.find((x) => x.id === id);
  const st = nodes.get(map.station), pos = b.pos ?? nodes.get(b.node);
  check(`${p.id}: a short drive from the station`, Math.hypot(pos.x - st.x, pos.y - st.y) < 1200);
  const called = gameMap("city", p.id);
  check(`${p.id}: the call goes there`, called.callAddress === id && called.callPlace === p.id);

  // Indoors, the footprint the game builds after the street door is placed; outside, the frame
  // facing the street.
  const indoors = !!p.layout;
  const plan = indoors ? planDoor({ ...b, pos, footprint: b.footprint, floors: b.floors ?? 1 }, world) : null;
  const fp = plan && !plan.unreached ? plan.footprint : b.footprint;
  const frame = indoors ? { X: fp.w / 2, Z: fp.d / 2 } : streetFrame(map, b);
  const { X, Z } = frame;
  // Every case, since a place can stage each one its own way.
  for (const key of Object.keys(p.cases)) {
    const tag = `${p.id} ${key}`;
    const items = p.items(X, Z, frame, key), stage = p.stage(X, Z, frame, key);
    // Props that stand on the ground, as the pieces do. One parked at the curb (road) is not on the sidewalk.
    const stood = (stage.props ?? []).filter((q) => q.solid).map((q) => ({ x: q.x, z: q.z, lift: 0, road: q.road, ...q.solid }));
    if (indoors) {
      const L = interiorLayout(p.id, fp, b.floors ?? 1, plan?.door);
      const out = items.filter((i) => Math.abs(i.x) + i.w / 2 > L.X + 1e-6 || Math.abs(i.z) + i.d / 2 > L.Z + 1e-6);
      check(`${tag}: every piece is inside the walls`, !out.length, JSON.stringify(out[0]));
    }
    if (!indoors) {
      // Outside: past our own wall, inside no other building, and off the roadway unless the call
      // is in it (inRoad).
      for (const [who, q, r] of [["the patient", stage.patient, 0.3], ["the other person", stage.bystander, 0.3], ["the player", stage.player, 0.3], ["the partner", stage.partner, 0.3], ...[...items, ...stood].map((i, n) => [`piece ${n + 1}`, i, Math.min(i.w, i.d) / 2])]) {
        const w = frame.toW(q.x, q.z);
        check(`${tag}: ${who} is outside every building`, !world.blockedBy(w.x, w.y, null, r - 0.05), `${q.x.toFixed(1)},${q.z.toFixed(1)}`);
        if (!p.inRoad && !q.road) check(`${tag}: ${who} is off the roadway`, q.x + r <= X + frame.curb + 0.05, `${(q.x - X).toFixed(1)} m out, curb ${frame.curb.toFixed(1)}`);
        if (q.road) check(`${tag}: ${who} is in the parking lane`, q.x - q.w / 2 >= X + frame.curb && q.x + q.w / 2 <= X + frame.curb + 2.4);
      }
    }
    const solid = [...items, ...stood].filter((i) => (i.solid ?? (!i.lift && i.h > 0.2)) && !i.walk && !i.open);
    if (!indoors) {
      // Nothing solid in front of the building's own street door.
      const moved = planDoor({ ...b, pos, footprint: b.footprint, floors: b.floors ?? 1 }, world);
      const f = moved && !moved.unreached ? moved.footprint : b.footprint, door = moved?.door ?? { side: "px", at: 0 };
      const l = sidePoint(door.side, f.w / 2, f.d / 2, door.at, 0.7), m = localToMap(pos, f.rot ?? 0, l.x, l.z);
      const near = solid.find((i) => { const w = frame.toW(i.x, i.z); return Math.hypot(w.x - m.x, w.y - m.y) < 1.2; });
      check(`${tag}: the street door is clear`, !near, JSON.stringify(near));
    }
    const inPiece = (q, r) => solid.find((i) => Math.abs(q.x - i.x) < i.w / 2 + r && Math.abs(q.z - i.z) < i.d / 2 + r);
    for (const [who, q] of [["the other person", stage.bystander], ["the player", stage.player], ["the partner", stage.partner], ["the monitor", stage.monitor], ...stage.bags.map((q, i) => [`bag ${i + 1}`, q]), ...(stage.patient.pace ? [["the pacing patient", stage.patient], ["the far end of the pacing", stage.patient.pace]] : [])]) {
      const hit = inPiece(q, 0.15);
      check(`${tag}: ${who} stands clear of the furniture`, !hit, JSON.stringify(hit));
      if (indoors) check(`${tag}: ${who} is inside`, Math.abs(q.x) < X - 0.2 && Math.abs(q.z) < Z - 0.2);
      if (q !== stage.patient.pace) check(`${tag}: ${who} is on the patient's level`, standHeight(items, q.x, q.z) === standHeight(items, stage.patient.x, stage.patient.z));
      if (q !== stage.patient.pace) check(`${tag}: ${who} is in reach of the patient`, Math.hypot(q.x - stage.patient.x, q.z - stage.patient.z) < 3.5);
    }
  }
  check(`${p.id}: stages at least one case`, Object.keys(p.cases).length > 0);
  for (const key of Object.keys(p.cases)) {
    check(`${p.id}: ${key} is a written case staged here`, loadScenario(key).staging.place === p.id && PLACE_STAGING[key].complaint);
  }
}
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
