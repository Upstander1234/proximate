// registry.js: the places a call can happen besides the walk-up flat. One file per place; add it
// to PLACES and everything else (the map, the floor plan, the furniture, the staging, the check in
// src/scripts/verifyPlaces3d.mjs) follows. No Babylon here.
//
// A place is { id, name, building, layout?, items, stage, cases }:
//   building: which building on the city map it takes: { kind, use, minW, minD, floors, awayM }.
//     Outdoors also { curbMin, curbMax }: how far from the wall to the road; anySide: any wall that
//     far from one will do (a side yard on a corner lot), not only the wall nearest a road.
//   ground: { x, y, r } for a call on open land with no building (the beach): the nearest road
//     point is its access point, and groundFrame() gives the frame and the walking distance.
//   layout(X, Z): the floor plan (walls, floors, rooms), for a place with an inside. Without one
//     the building keeps its own plan and the place is outside it, in streetFrame()'s frame: +x is
//     the side facing the nearest road, so things stand beyond x = X, on the sidewalk or lot.
//   items(X, Z, frame, key): furniture and props, in that frame, at real size. key is the scenario,
//     for a place whose cases need their own. `prop` draws one of ./placeScene.js's PROPS instead of
//     a box; `walk` is ground people stand on (a pad), `climb` 1 or -1 if it rises along z; `open` is
//     nothing to walk into; `surface` is one of buildWorld.js's textured ground materials.
//   stage(X, Z, frame, key): where the patient, whoever is with them and the crew are. A patient
//     with `pace` (a second point) walks between the two until the crew reach them; `holds` is a
//     hand kept somewhere: "chest", "ankle"; `pose` is the body's own posture where it is not the
//     exam's (curbSit, curledLeft); `blanket` ("foil"). stage().props are { prop, x, z, face }, and
//     optionally solid { w, d, h } (walked into) and road (it stands in the parking lane).
//     building.look: which of the building's own front pieces to leave off (facades.js styleOf).
//   floorAt(x, z, X, Z): for a place with a raised floor (a porch, a dock): its height above the
//     ground there, or null. The crew, the patient and the bags stand on it.
//   cases: scenario key -> its staging row (call/scenario3d.js says what the fields mean).
import careHome from "./careHome.js";
import court from "./court.js";
import loadingDock from "./loadingDock.js";
import curbside from "./curbside.js";
import porch from "./porch.js";
import roadside from "./roadside.js";
import pool from "./pool.js";
import beach from "./beach.js";
import restaurant from "./restaurant.js";
import office from "./office.js";

/** A place's finished floor. Clear of the ground and land cover under it, which show through a
 * floor only millimeters above them. */
export const PLACE_FLOOR = 0.03;

export const PLACES = Object.fromEntries([careHome, court, loadingDock, curbside, porch, roadside, pool, beach, restaurant, office].map((p) => [p.id, p]));

/**
 * The height of a place's own ground (its `walk` items) at a point in its frame, or null where it
 * has none. feet: how high the walker's feet are; a step up of more than 0.45 m is a wall.
 */
export function standHeight(items, x, z, feet = Infinity) {
  let top = null;
  for (const i of items) {
    if (!i.walk || Math.abs(x - i.x) > i.w / 2 || Math.abs(z - i.z) > i.d / 2) continue;
    // Full height is reached a little short of the end, so the feet clear the edge they step onto.
    const h = i.climb ? Math.min(i.h, i.h * (0.5 + (i.climb * (z - i.z)) / i.d) / 0.85) : i.h;
    if (h <= feet + 0.45 && (top === null || h > top)) top = h;
  }
  return top;
}

/** Scenario staging rows, each stamped with its place. */
export const PLACE_STAGING = Object.fromEntries(Object.values(PLACES).flatMap((p) =>
  Object.entries(p.cases).map(([key, row]) => [key, { ...row, place: p.id }])));

/** The floor plans, by plan name, for world/interiors.js. */
export const PLACE_LAYOUTS = Object.fromEntries(Object.values(PLACES).filter((p) => p.layout).map((p) => [p.id, p.layout]));

const SIDES = [["px", 0], ["pz", -Math.PI / 2], ["mx", Math.PI], ["mz", Math.PI / 2]];

/**
 * The frame of an outdoor place: its building's, turned so +x is the wall nearest a road. With
 * `range` ({ curbMin, curbMax }) only walls that far from one count, if there are any.
 * curb: meters from that wall to the edge of the roadway (the sidewalk is its last 2.5 m).
 */
export function streetFrame(map, b, range = b.placeRange) {
  const nodes = new Map(map.nodes.map((n) => [n.id, n]));
  const pos = b.pos ?? nodes.get(b.node), fp = b.footprint;
  const roads = map.edges.filter((e) => e.type !== "highway" && e.type !== "ramp")
    .map((e) => [nodes.get(e.from), nodes.get(e.to), (e.widthM ?? 8) / 2])
    .filter(([a, c]) => a && c && Math.min(a.x, c.x) - 80 < pos.x && Math.max(a.x, c.x) + 80 > pos.x && Math.min(a.y, c.y) - 80 < pos.y && Math.max(a.y, c.y) + 80 > pos.y);
  const toEdge = (q) => Math.min(Infinity, ...roads.map(([a, c, half]) => {
    const dx = c.x - a.x, dy = c.y - a.y, t = Math.max(0, Math.min(1, ((q.x - a.x) * dx + (q.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
    return Math.hypot(q.x - a.x - dx * t, q.y - a.y - dy * t) - half;
  }));
  let best = null;
  for (const [side, turn] of SIDES) {
    const across = side === "pz" || side === "mz";
    const X = (across ? fp.d : fp.w) / 2, Z = (across ? fp.w : fp.d) / 2, rotY = -(fp.rot ?? 0) + turn;
    const cos = Math.cos(rotY), sin = Math.sin(rotY);
    const toW = (x, z) => ({ x: pos.x + x * cos + z * sin, y: pos.y - x * sin + z * cos });
    const curb = toEdge(toW(X, 0));
    if (range && (curb < range.curbMin || curb > range.curbMax)) continue;
    if (!best || curb < best.curb) best = { X, Z, rotY, toW, curb };
  }
  return best;
}

/**
 * The access to a ground place: the nearest point on a road (the roadhead where the crew
 * park), the walking distance from there to the sand, and the path between them. Null when
 * the map has no roads.
 */
export function groundAccess(map, place) {
  const g = place?.ground;
  if (!g) return null;
  const nodes = new Map(map.nodes.map((n) => [n.id, n]));
  let best = null;
  for (const e of map.edges) {
    if (e.type === "highway" || e.type === "ramp") continue;
    const a = nodes.get(e.from), b = nodes.get(e.to);
    if (!a || !b) continue;
    const dx = b.x - a.x, dy = b.y - a.y, L2 = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((g.x - a.x) * dx + (g.y - a.y) * dy) / L2));
    const x = a.x + t * dx, y = a.y + t * dy, d = Math.hypot(g.x - x, g.y - y);
    if (!best || d < best.d || (d === best.d && e.id < best.edge)) {
      best = { x, y, d, edge: e.id, road: e.name,
        node: Math.hypot(a.x - x, a.y - y) <= Math.hypot(b.x - x, b.y - y) ? a.id : b.id };
    }
  }
  if (!best) return null;
  const center = { x: g.x, y: g.y };
  const roadPoint = { x: best.x, y: best.y };
  const walkM = Math.hypot(center.x - roadPoint.x, center.y - roadPoint.y);
  return { center, roadPoint, node: best.node, road: best.road, edge: best.edge, walkM,
    path: [{ ...roadPoint }, { ...center }], radius: g.r };
}

/**
 * The frame of a ground place: local +x points from the sand toward the roadhead, so the
 * sand access path runs from the patient out to the road. curb is the walking distance.
 */
export function groundFrame(map, place) {
  const access = groundAccess(map, place);
  if (!access) return null;
  const { center, roadPoint, walkM } = access;
  const ux = (roadPoint.x - center.x) / (walkM || 1), uy = (roadPoint.y - center.y) / (walkM || 1);
  const rotY = Math.atan2(-uy, ux);
  const cos = Math.cos(rotY), sin = Math.sin(rotY);
  const toW = (x, z) => ({ x: center.x + x * cos + z * sin, y: center.y - x * sin + z * cos });
  const r = place.ground.r ?? 20;
  return { X: r, Z: r, rotY, toW, curb: walkM, walkM, ground: access };
}

/** The frame for either kind of place: a ground place's own, or the street frame of its building. */
export function placeFrame(map, place, building) {
  return place?.ground ? groundFrame(map, place) : streetFrame(map, building);
}

/**
 * Give each place its building: the free one of the asked kind whose distance from the station is
 * nearest awayM, in the old core. Sets map.sites { placeId: buildingId }.
 */
export function applyPlaces(map, taken = new Set()) {
  const nodes = new Map(map.nodes.map((n) => [n.id, n]));
  const station = nodes.get(map.station);
  const at = (b) => b.pos ?? nodes.get(b.node);
  map.sites = {};
  for (const p of Object.values(PLACES)) {
    if (p.ground) continue; // a ground place takes no building
    const want = p.building;
    const off = (b) => Math.abs(Math.hypot(at(b).x - station.x, at(b).y - station.y) - want.awayM);
    const fits = map.buildings.filter((b) => !b.region && !taken.has(b.id) && b.kind === want.kind && (!want.use || b.use === want.use) && b.footprint
      && b.footprint.w >= (want.minW ?? 0) && b.footprint.d >= (want.minD ?? 0) && (!want.floors || (b.floors ?? 1) === want.floors))
      .sort((a, c) => off(a) - off(c));
    // Outside a building there has to be a sidewalk between its wall and the road.
    const range = { curbMin: want.curbMin ?? 2.5, curbMax: want.curbMax ?? 15 };
    const open = (b) => { const f = streetFrame(map, b, want.anySide ? range : undefined); return !!f && f.curb >= range.curbMin && f.curb <= range.curbMax; };
    const best = p.layout ? fits[0] : fits.find(open);
    if (!best) continue;
    taken.add(best.id);
    map.sites[p.id] = best.id;
    if (want.anySide) best.placeRange = range;
    if (want.look) best.look = want.look;
    // A place with an inside takes the whole building over: its plan and its sign.
    if (p.layout) Object.assign(best, { interior: p.id, kind: p.id, use: p.name, name: p.name });
  }
  return map;
}
