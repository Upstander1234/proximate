// verifyDoorAccess.mjs: every building on the city map can be walked into from a street.
// src/sim3d/world/doors.js decides where each building's street door goes (kept, turned, or moved
// to another wall); this checks the result with its own walk search, written apart from the one in
// doors.js so the two cannot share a mistake:
//   - every building's street door has open ground in front of it and a walk from there to a
//     sidewalk, round the other buildings, with a person's width clear (a grid search, no shortcuts);
//   - the check fails where it should: doors that open into the next building, and a house boxed
//     in on all four sides;
//   - a turned building covers the same rectangle on the map; a turned or moved plan keeps its
//     stair and reaches as many rooms as it did; no plan with a vehicle door is turned;
//   - the world builds the same doors whichever building it is asked about first;
//   - the first call's house keeps its door.
// Pure logic apart from the Babylon math of the world build.
//
//   node src/scripts/verifyDoorAccess.mjs [--every=1]   (--every=N checks every Nth building's walk)
import { NullEngine, Scene, Logger } from "@babylonjs/core";
import { gameMap } from "../sim3d/world/maps/gameMap.js";
import { buildWorld } from "../sim3d/world/buildWorld.js";
import { walkWorld, planDoor, planDoors, sidePoint, localToMap, SIDEWALK_W, roomsReached } from "../sim3d/world/doors.js";
import { interiorLayout, STREET_DOOR_W } from "../sim3d/world/interiors.js";

const args = Object.fromEntries(process.argv.slice(2).map((a) => { const [k, v] = a.replace(/^--/, "").split("="); return [k, v ?? true]; }));
const EVERY = Number(args.every ?? 1);
Logger.LogLevels = Logger.ErrorLogLevel;
globalThis.OffscreenCanvas ??= class { getContext() { return new Proxy({ measureText: () => ({ width: 0 }) }, { get: (t, k) => (k in t ? t[k] : () => {}), set: () => true }); } };

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };
const show = (l) => `${l.length}${l.length ? ": " + l.slice(0, 5).join(" | ") : ""}`;

// ---- An independent walk search ----------------------------------------------------------------
const BODY = 0.3, STEP = 0.25, RADIUS = 90; // m: the planner looks up to 60 m out in a straight line and 40 m round buildings
/** Obstacles and sidewalks of a map, for walk(). */
function city(map) {
  const C = 30, rects = new Map(), roads = new Map(), k = (i, j) => `${i},${j}`;
  const put = (m, box, v) => {
    for (let i = Math.floor(box[0] / C); i <= Math.floor(box[2] / C); i++) for (let j = Math.floor(box[1] / C); j <= Math.floor(box[3] / C); j++) (m.get(k(i, j)) ?? m.set(k(i, j), []).get(k(i, j))).push(v);
  };
  for (const b of map.buildings) {
    if (b.type === "park") continue;
    const { w, d, rot = 0 } = b.footprint, c = Math.cos(rot), s = Math.sin(rot), r = Math.hypot(w, d) / 2 + BODY;
    put(rects, [b.pos.x - r, b.pos.y - r, b.pos.x + r, b.pos.y + r], { id: b.id, x: b.pos.x, y: b.pos.y, c, s, hw: w / 2 + BODY, hd: d / 2 + BODY, r });
  }
  const node = new Map(map.nodes.map((n) => [n.id, n]));
  for (const e of map.edges) {
    if (e.type === "highway" || e.type === "ramp") continue;
    const a = node.get(e.from), b = node.get(e.to), reach = (e.widthM ?? 8) / 2 + SIDEWALK_W;
    if (a && b) put(roads, [Math.min(a.x, b.x) - reach, Math.min(a.y, b.y) - reach, Math.max(a.x, b.x) + reach, Math.max(a.y, b.y) + reach], { a, b, reach });
  }
  const near = (m, x0, y0, x1, y1) => {
    const out = new Set();
    for (let i = Math.floor(x0 / C); i <= Math.floor(x1 / C); i++) for (let j = Math.floor(y0 / C); j <= Math.floor(y1 / C); j++) for (const v of m.get(k(i, j)) ?? []) out.add(v);
    return [...out];
  };
  return { rects, roads, near };
}
/** Meters walked from map point p to a sidewalk on a STEP grid round the grown rectangles, or null. */
function walk(cty, p) {
  const N = Math.round((2 * RADIUS) / STEP) + 1, x0 = p.x - RADIUS, y0 = p.y - RADIUS;
  const rs = cty.near(cty.rects, x0, y0, x0 + 2 * RADIUS, y0 + 2 * RADIUS), ws = cty.near(cty.roads, x0, y0, x0 + 2 * RADIUS, y0 + 2 * RADIUS);
  const state = new Uint8Array(N * N); // 0 unknown, 1 open, 2 blocked, 3 sidewalk
  const classify = (i, j) => {
    const x = x0 + i * STEP, y = y0 + j * STEP;
    for (const r of rs) {
      const dx = x - r.x, dy = y - r.y;
      if (dx * dx + dy * dy > r.r * r.r) continue;
      if (Math.abs(dx * r.c + dy * r.s) <= r.hw && Math.abs(-dx * r.s + dy * r.c) <= r.hd) return 2;
    }
    for (const w of ws) {
      const vx = w.b.x - w.a.x, vy = w.b.y - w.a.y, l2 = vx * vx + vy * vy, t = l2 ? Math.max(0, Math.min(1, ((x - w.a.x) * vx + (y - w.a.y) * vy) / l2)) : 0;
      if (Math.hypot(x - w.a.x - t * vx, y - w.a.y - t * vy) <= w.reach) return 3;
    }
    return 1;
  };
  const si = Math.round((p.x - x0) / STEP), sj = Math.round((p.y - y0) / STEP), start = sj * N + si;
  state[start] = classify(si, sj);
  if (state[start] === 2) return null;
  if (state[start] === 3) return 0;
  const dist = new Int32Array(N * N).fill(-1), q = new Int32Array(N * N);
  let h = 0, t = 0;
  q[t++] = start; dist[start] = 0;
  while (h < t) {
    const c = q[h++], ci = c % N, cj = (c - ci) / N;
    for (const [ni, nj] of [[ci + 1, cj], [ci - 1, cj], [ci, cj + 1], [ci, cj - 1]]) {
      if (ni < 0 || nj < 0 || ni >= N || nj >= N) continue;
      const kk = nj * N + ni;
      if (dist[kk] >= 0) continue;
      if (!state[kk]) state[kk] = classify(ni, nj);
      if (state[kk] === 2) continue;
      dist[kk] = dist[c] + 1;
      if (state[kk] === 3) return dist[kk] * STEP;
      q[t++] = kk;
    }
  }
  return null;
}
/** The open ground in front of a door: its width, 1.2 m out, clear of every building but its own. */
function frontClear(cty, id, pos, rot, X, Z, side, at) {
  for (const out of [0.1, 0.4, 0.8, 1.2]) for (const f of [-0.45, 0, 0.45]) {
    const l = sidePoint(side, X, Z, at + f * STREET_DOOR_W, out), m = localToMap(pos, rot, l.x, l.z);
    for (const r of cty.near(cty.rects, m.x, m.y, m.x, m.y)) {
      if (r.id === id) continue;
      const dx = m.x - r.x, dy = m.y - r.y;
      if (Math.abs(dx * r.c + dy * r.s) <= r.hw - BODY && Math.abs(-dx * r.s + dy * r.c) <= r.hd - BODY) return false;
    }
  }
  return true;
}
/** Whether a door can be reached: clear in front, then a walk from a step out of it. */
function reachable(cty, id, pos, rot, X, Z, side, at) {
  if (!frontClear(cty, id, pos, rot, X, Z, side, at)) return false;
  const l = sidePoint(side, X, Z, at, 0.7), m = localToMap(pos, rot, l.x, l.z);
  return walk(cty, m) !== null;
}

// ---- The city ----------------------------------------------------------------------------------
const t0 = Date.now();
const map = gameMap("city");
const cty = city(map), ww = walkWorld(map);
const plan = planDoors(map, ww);
console.log(`planned ${plan.kept + plan.changes.size + plan.unreached.length} buildings in ${((Date.now() - t0) / 1000).toFixed(1)} s (map included): ` +
  `${plan.kept} kept their door, ${[...plan.changes.values()].filter((c) => c.turn).length} turned, ` +
  `${[...plan.changes.values()].filter((c) => !c.turn).length} had their door moved to another wall, ${plan.unreached.length} unreached`);
check("the planner opens every building to a street", plan.unreached.length === 0, show(plan.unreached));

// Every building's final door, by the independent search.
const blocked = [], buildings = map.buildings.filter((b) => b.type !== "park");
let walked = 0;
for (let i = 0; i < buildings.length; i += EVERY) {
  const b = buildings[i], ch = plan.changes.get(b.id), fp = ch?.footprint ?? b.footprint, door = ch?.door ?? { side: "px", at: 0 };
  walked++;
  if (!reachable(cty, b.id, b.pos, fp.rot ?? 0, fp.w / 2, fp.d / 2, door.side, door.at)) blocked.push(`${b.id} ${b.kind ?? b.type} ${door.side}`);
}
check(`every building's street door can be walked to from a sidewalk (${walked} walked)`, !blocked.length, show(blocked));

// Two-sided: the same search fails a door that opens into the next building.
const intoNeighbor = [...plan.changes.keys()].slice(0, 400).map((id) => map.buildings.find((b) => b.id === id))
  .filter((b) => !frontClear(cty, b.id, b.pos, b.footprint.rot ?? 0, b.footprint.w / 2, b.footprint.d / 2, "px", 0));
check("the check catches doors that open into the next building", intoNeighbor.length > 100 &&
  intoNeighbor.every((b) => !reachable(cty, b.id, b.pos, b.footprint.rot ?? 0, b.footprint.w / 2, b.footprint.d / 2, "px", 0)), `${intoNeighbor.length} such doors`);

// Two-sided: a house boxed in on all four sides cannot be reached, and can once a gap opens.
{
  const box = (id, x, y, w, d) => ({ id, type: "house", kind: "test", pos: { x, y }, footprint: { w, d, rot: 0 }, floors: 1 });
  const nodes = [{ id: "a", x: 0, y: 0 }, { id: "b", x: 200, y: 0 }];
  const ring = [box("in", 100, 40, 8, 8), box("n", 100, 52, 30, 8), box("s", 100, 28, 30, 8), box("e", 112, 40, 8, 16), box("w", 88, 40, 8, 16)];
  const shut = { nodes, edges: [{ id: "e1", from: "a", to: "b", type: "local", widthM: 8 }], buildings: ring };
  const open = { ...shut, buildings: ring.filter((b) => b.id !== "e") };
  const pIn = (m) => planDoor(m.buildings[0], walkWorld(m));
  check("a house boxed in on every side has no way in", pIn(shut)?.unreached === true && !reachable(city(shut), "in", { x: 100, y: 40 }, 0, 4, 4, "px", 0));
  check("the same house with one neighbor gone gets a way in", pIn(open) === null && reachable(city(open), "in", { x: 100, y: 40 }, 0, 4, 4, "px", 0));
}

// A walk-up's door is mid +x in its plan and cannot move to another wall, so a walk-up between
// neighbors turns to face open ground, or says it has no way in; it never claims a moved door.
{
  const box = (id, x, y, w, d, more = {}) => ({ id, type: "house", kind: "test", pos: { x, y }, footprint: { w, d, rot: 0 }, floors: 3, ...more });
  const nodes = [{ id: "a", x: 0, y: 0 }, { id: "b", x: 200, y: 0 }];
  // Street to the south (-y); neighbors against both x walls and behind.
  const hemmed = (w, d) => ({
    nodes, edges: [{ id: "e1", from: "a", to: "b", type: "local", widthM: 8 }],
    buildings: [box("wu", 100, 40, w, d, { interior: "walkUp" }), box("e", 100 + w / 2 + 4, 40, 8, d),
      box("w", 100 - w / 2 - 4, 40, 8, d), box("n", 100, 40 + d / 2 + 4, w + 16, 8)],
  });
  const plan1 = (m) => planDoor(m.buildings[0], walkWorld(m));
  const wide = hemmed(14, 14), turned = plan1(wide);
  const L = turned?.footprint && interiorLayout("walkUp", turned.footprint, 3, turned.door);
  check("a walk-up between neighbors turns its door to the street",
    !!L?.walkUp && turned.turn % 2 === 1 && turned.door.side === "px" &&
    reachable(city(wide), "wu", { x: 100, y: 40 }, turned.footprint.rot, turned.footprint.w / 2, turned.footprint.d / 2, "px", 0));
  const narrow = plan1(hemmed(11, 14));
  check("a walk-up too narrow to turn is reported, not given a door its plan cannot have", narrow?.unreached === true, JSON.stringify(narrow));
}

// Turned and moved plans.
const moved = [], lostStair = [], fewerRooms = [], turnedBay = [];
for (const [id, ch] of plan.changes) {
  const b = map.buildings.find((x) => x.id === id), fp0 = b.footprint, type = b.interior ?? b.kind ?? b.type, floors = b.floors ?? 1;
  const corners = (f) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => localToMap(b.pos, f.rot ?? 0, (u * f.w) / 2, (v * f.d) / 2)).map((p) => `${p.x.toFixed(3)},${p.y.toFixed(3)}`).sort().join(" ");
  if (corners(fp0) !== corners(ch.footprint)) moved.push(id);
  const L0 = interiorLayout(type, fp0, floors), L = interiorLayout(type, ch.footprint, floors, ch.door);
  if (L0.stair && !L.stair) lostStair.push(`${id} ${b.kind}`);
  if (roomsReached(L) < roomsReached(L0)) fewerRooms.push(`${id} ${b.kind}`);
  const extra = Object.entries(L0.shellDoors).some(([sd, g]) => (sd === "px" ? g.length > 1 : g.length > 0));
  if (extra && ch.turn) turnedBay.push(`${id} ${b.type}`);
}
check("a turned building covers the same rectangle on the map", !moved.length, show(moved));
check("no turned or moved plan loses its stair", !lostStair.length, show(lostStair));
check("no turned or moved plan reaches fewer rooms", !fewerRooms.length, show(fewerRooms));
check("no station or hospital is turned (its bay or ambulance door keeps facing the same way)", !turnedBay.length, show(turnedBay));

// The world: lazily planned, so asking in another order must not change anything.
const sample = buildings.filter((_, i) => i % 97 === 0);
const worldA = buildWorld(new Scene(new NullEngine()), map, { colliders: false, preload: 0 });
const worldB = buildWorld(new Scene(new NullEngine()), map, { colliders: false, preload: 0 });
const key = (w, id) => { const r = w.detail.record(id); return JSON.stringify([r.fp, r.layout.streetDoor, r.layout.shellDoors]); };
const forward = sample.map((b) => key(worldA, b.id)), backward = [...sample].reverse().map((b) => key(worldB, b.id)).reverse();
check(`the world builds the same doors whichever building it is asked about first (${sample.length} buildings)`, forward.every((k, i) => k === backward[i]));
const differ = sample.filter((b) => {
  const r = worldA.detail.record(b.id), ch = plan.changes.get(b.id);
  return r.layout.streetDoor.side !== (ch?.door.side ?? "px") || Math.abs(r.layout.streetDoor.at - (ch?.door.at ?? 0)) > 1e-9 || Math.abs(r.rotY + (ch?.footprint.rot ?? b.footprint.rot ?? 0)) > 1e-9;
});
check("the world uses the planned door and turn", !differ.length, show(differ.map((b) => b.id)));
const anchors = worldA.rooms.get(map.callAddress);
check("the first call's house keeps its door", !plan.changes.has(map.callAddress) && !!anchors?.frontDoor, map.callAddress);

console.log(`\n${pass} passed, ${fail} failed  (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
process.exit(fail ? 1 : 0);
