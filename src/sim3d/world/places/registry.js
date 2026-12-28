// registry.js: the places a call can happen besides the walk-up flat. One file per place; add it
// to PLACES and everything else (the map, the floor plan, the furniture, the staging, the check in
// src/scripts/verifyPlaces3d.mjs) follows. No Babylon here.
//
// A place is { id, name, building, layout?, items, stage, cases }:
//   building: which building on the city map it takes: { kind, minW, minD, floors, awayM }.
//   layout(X, Z): the floor plan (walls, floors, rooms), for a place with an inside. Without one
//     the building keeps its own plan and the place is outside it, in streetFrame()'s frame: +x is
//     the side facing the nearest road, so things stand beyond x = X, on the sidewalk or lot.
//   items(X, Z, frame): furniture and props, in that frame, at real size.
//   stage(X, Z, frame): where the patient, whoever is with them and the crew are.
//   cases: scenario key -> its staging row (call/scenario3d.js says what the fields mean).
import careHome from "./careHome.js";

/** A place's finished floor. Clear of the ground and land cover under it, which show through a
 * floor only millimeters above them. */
export const PLACE_FLOOR = 0.03;

export const PLACES = Object.fromEntries([careHome].map((p) => [p.id, p]));

/** Scenario staging rows, each stamped with its place. */
export const PLACE_STAGING = Object.fromEntries(Object.values(PLACES).flatMap((p) =>
  Object.entries(p.cases).map(([key, row]) => [key, { ...row, place: p.id }])));

/** The floor plans, by plan name, for world/interiors.js. */
export const PLACE_LAYOUTS = Object.fromEntries(Object.values(PLACES).filter((p) => p.layout).map((p) => [p.id, p.layout]));

const SIDES = [["px", 0], ["pz", -Math.PI / 2], ["mx", Math.PI], ["mz", Math.PI / 2]];

/**
 * The frame of an outdoor place: its building's, turned so +x is the wall nearest a road.
 * curb: meters from that wall to the edge of the roadway (the sidewalk is its last 2.5 m).
 */
export function streetFrame(map, b) {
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
    if (!best || curb < best.curb) best = { X, Z, rotY, toW, curb };
  }
  return best;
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
    const want = p.building;
    const off = (b) => Math.abs(Math.hypot(at(b).x - station.x, at(b).y - station.y) - want.awayM);
    const fits = map.buildings.filter((b) => !b.region && !taken.has(b.id) && b.kind === want.kind && b.footprint
      && b.footprint.w >= (want.minW ?? 0) && b.footprint.d >= (want.minD ?? 0) && (!want.floors || (b.floors ?? 1) === want.floors))
      .sort((a, c) => off(a) - off(c));
    // Outside a building there has to be a sidewalk between its wall and the road.
    const open = (b) => { const { curb } = streetFrame(map, b); return curb >= (want.curbMin ?? 2.5) && curb <= (want.curbMax ?? 15); };
    const best = p.layout ? fits[0] : fits.find(open);
    if (!best) continue;
    taken.add(best.id);
    map.sites[p.id] = best.id;
    // A place with an inside takes the whole building over: its plan and its sign.
    if (p.layout) Object.assign(best, { interior: p.id, kind: p.id, use: p.name, name: p.name });
  }
  return map;
}
