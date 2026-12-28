// patrolSites.js: where a PATROL call happens. Chapter 1 puts its calls on campus, among the
// student housing, so each one is staged in a house near University Hill instead of the one
// address every other call uses. The call is the same walk-up (world/walkUp.js), so the house
// has to hold it. No Babylon: src/scripts/verifyPatrol3d.mjs checks it in Node.
import { MIN_W, MIN_D } from "../world/walkUpPlan.js";
import { AREAS, assignPlaces, spotTools } from "../life/places3d.js";
import { LOCATIONS } from "../../campaign/life.js";

// [G] A shared student house. Anything bigger would give the flat upstairs a hall-sized living room.
const MAX_W = 20, MAX_D = 20;
// [G] The blocks around University Hill a foot team walks.
const CAMPUS_M = 600;
const COUNT = 12;

/**
 * The building ids a PATROL call can be at, nearest the campus first: houses that hold a
 * walk-up, have a clear street door and are no other place's building.
 */
export function patrolSites(map) {
  const taken = new Set([...assignPlaces(map, LOCATIONS).values()].map((p) => p.building));
  for (const id of [map.callAddress, ...Object.values(map.sites ?? {})]) taken.add(id);
  const { spotOf, clear } = spotTools(map);
  const a = AREAS.campus;
  const out = [];
  for (const b of map.buildings) {
    const f = b.footprint;
    if (b.type !== "house" || b.region || taken.has(b.id) || !f) continue;
    if (f.w < MIN_W || f.d < MIN_D || f.w > MAX_W || f.d > MAX_D) continue;
    const s = spotOf(b), far = Math.hypot(s.x - a.x, s.y - a.y);
    if (far <= CAMPUS_M && clear(b)) out.push({ id: b.id, far });
  }
  return out.sort((p, q) => p.far - q.far || (p.id < q.id ? -1 : 1)).slice(0, COUNT).map((s) => s.id);
}

/**
 * The map with the call address moved to campus site number n (any whole number, so a save keeps
 * a small one). The map is returned unchanged where it has no campus (the small test map).
 */
export function atPatrolSite(map, n) {
  if (!Number.isFinite(n) || !map.region) return map;
  const sites = patrolSites(map);
  if (!sites.length) return map;
  const house = map.buildings.find((b) => b.id === sites[Math.abs(Math.trunc(n)) % sites.length]);
  house.interior = "walkUp";
  house.floors = 3;
  return { ...map, callAddress: house.id };
}
