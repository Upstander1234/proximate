// registry.js: the places a call can happen besides the walk-up flat. One file per place; add it
// to PLACES and everything else (the map, the floor plan, the furniture, the staging, the check in
// src/scripts/verifyPlaces3d.mjs) follows. No Babylon here.
//
// A place is { id, name, building, layout?, items, stage, cases }:
//   building: which building on the city map it takes: { kind, minW, minD, floors, awayM }.
//   layout(X, Z): the floor plan (walls, floors, rooms), for a place with an inside. Without one
//     the building keeps its own plan and the place is outside it (stage and items are then
//     beyond the footprint, +x being the street side).
//   items(X, Z): furniture and props, in the building's frame, at real size.
//   stage(X, Z): where the patient, whoever is with them and the crew are.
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
    let best = null;
    for (const b of map.buildings) {
      if (b.region || taken.has(b.id) || b.kind !== want.kind || !b.footprint) continue;
      const { w, d } = b.footprint;
      if (w < want.minW || d < want.minD || (want.floors && (b.floors ?? 1) !== want.floors)) continue;
      if (!best || off(b) < off(best)) best = b;
    }
    if (!best) continue;
    taken.add(best.id);
    map.sites[p.id] = best.id;
    // A place with an inside takes the whole building over: its plan and its sign.
    if (p.layout) Object.assign(best, { interior: p.id, kind: p.id, use: p.name, name: p.name });
  }
  return map;
}
