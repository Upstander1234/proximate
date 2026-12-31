// verifyPlaces3d.mjs: every place a call can happen (../sim3d/world/places/) gets a building,
// its pieces stay where they belong, and nobody is put inside one of them. No browser.
import { gameMap } from "../sim3d/world/maps/gameMap.js";
import { PLACES, PLACE_STAGING, streetFrame, groundFrame, standHeight } from "../sim3d/world/places/registry.js";
import { GEOGRAPHY, isWater } from "../sim3d/world/maps/region.js";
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
const own = Object.entries(map.sites).filter(([p]) => PLACES[p].building && !PLACES[p].building.shared).map(([, id]) => id);
check("no place is a story place's building or a PATROL address", own.every((id) => !elsewhere.has(id)));

for (const p of Object.values(PLACES)) {
  const id = map.sites[p.id];
  if (p.ground) {
    // A ground place (the beach) takes no building: the call is reachable by road to its
    // roadhead, then on foot along the sand access path. Every piece and person stays on dry
    // sand in the beach district, off every road and inside no building.
    const called = gameMap("city", p.id);
    const g = called.callGround, frame = groundFrame(map, p);
    const tag = p.id;
    check(`${tag}: takes no building`, !id);
    check(`${tag}: the call goes to the ground place`, called.callAddress === null && called.callPlace === p.id && !!g && called.callAddress !== map.callAddress);
    if (!g || !frame) { check(`${tag}: has road access`, false); continue; }
    const [bx0, by0, bx1, by1] = GEOGRAPHY.beach[0];
    check(`${tag}: lies in the beach district on dry sand`, p.ground.x >= bx0 && p.ground.x <= bx1 && p.ground.y >= by0 && p.ground.y <= by1 && !isWater(p.ground.x, p.ground.y, 0));
    check(`${tag}: the nearest road ends a real walk away`, g.walkM > 50 && g.walkM < 800, `${g.walkM.toFixed(1)} m`);
    check(`${tag}: the roadhead is on a road edge, not in water`, map.edges.some((e) => {
      const a = nodes.get(e.from), b = nodes.get(e.to); if (!a || !b) return false;
      const L2 = (b.x - a.x) ** 2 + (b.y - a.y) ** 2 || 1, t = Math.max(0, Math.min(1, ((g.roadPoint.x - a.x) * (b.x - a.x) + (g.roadPoint.y - a.y) * (b.y - a.y)) / L2));
      return Math.hypot(a.x + t * (b.x - a.x) - g.roadPoint.x, a.y + t * (b.y - a.y) - g.roadPoint.y) < 0.01;
    }) && !isWater(g.roadPoint.x, g.roadPoint.y, 0));
    check(`${tag}: walking distance matches the access path`, Math.abs(g.walkM - Math.hypot(g.center.x - g.roadPoint.x, g.center.y - g.roadPoint.y)) < 1e-6);
    check(`${tag}: the route from the station reaches the roadhead`, called.nodes.some((n) => n.id === g.node) && !isWater(g.center.x, g.center.y, 5));
    for (const key of Object.keys(p.cases)) {
      const ktag = `${p.id} ${key}`;
      const items = p.items(frame.X, frame.Z, frame, key), stage = p.stage(frame.X, frame.Z, frame, key);
      const path = items.find((i) => i.path);
      check(`${ktag}: has a sand access path from the roadhead`, !!path);
      if (path) {
        const a = frame.toW(path.x - path.w / 2, path.z), b = frame.toW(path.x + path.w / 2, path.z);
        const c = frame.toW(0, 0);
        check(`${ktag}: the path starts near the beach and ends at the roadhead`, Math.hypot(a.x - c.x, a.y - c.y) <= 3 && Math.hypot(b.x - g.roadPoint.x, b.y - g.roadPoint.y) < 0.01);
      }
      check(`${ktag}: the scene has sand and beach dressing`, items.some((i) => i.surface === "sand") && items.some((i) => i.color === "#D2453A") && items.some((i) => i.color === "#2F7FA8"));
      const solid = items.filter((i) => (i.solid ?? (!i.lift && i.h > 0.2)) && !i.walk && !i.open);
      const onRoad = (w) => map.edges.some((e) => {
        const a = nodes.get(e.from), b = nodes.get(e.to); if (!a || !b) return false;
        const L2 = (b.x - a.x) ** 2 + (b.y - a.y) ** 2 || 1, t = Math.max(0, Math.min(1, ((w.x - a.x) * (b.x - a.x) + (w.y - a.y) * (b.y - a.y)) / L2));
        return Math.hypot(a.x + t * (b.x - a.x) - w.x, a.y + t * (b.y - a.y) - w.y) < (e.widthM ?? 8) / 2;
      });
      for (const [who, q] of [["the patient", stage.patient], ["the other person", stage.bystander], ["the player", stage.player], ["the partner", stage.partner], ["the monitor", stage.monitor], ...stage.bags.map((q, i) => [`bag ${i + 1}`, q])]) {
        if (!q) continue;
        const w = frame.toW(q.x, q.z);
        check(`${ktag}: ${who} is on the sand, off every road and outside every building`, !isWater(w.x, w.y, 0) && !onRoad(w) && !world.blockedBy(w.x, w.y, null, 0.25));
        check(`${ktag}: ${who} is on the beach near the patient`, Math.hypot(w.x - g.center.x, w.y - g.center.y) < p.ground.r && Math.hypot(q.x - stage.patient.x, q.z - stage.patient.z) < (who === "the patient" ? 0.01 : 3.5));
        const hit = solid.find((i) => Math.abs(q.x - i.x) < i.w / 2 + 0.15 && Math.abs(q.z - i.z) < i.d / 2 + 0.15);
        check(`${ktag}: ${who} stands clear of the furniture`, !hit, JSON.stringify(hit));
      }
      check(`${ktag}: the patient is not on the car park or in a building`, stage.patient.posture === "supine" && !world.blockedBy(g.center.x, g.center.y, null, 0.3));
    }
    check(`${p.id}: stages at least one case`, Object.keys(p.cases).length > 0);
    for (const key of Object.keys(p.cases)) {
      check(`${p.id}: ${key} is a written case staged here`, loadScenario(key).staging.place === p.id && PLACE_STAGING[key].complaint);
    }
    continue;
  }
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
