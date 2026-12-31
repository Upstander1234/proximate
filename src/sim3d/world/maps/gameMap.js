// gameMap.js: the map the 3D game plays on: the city (./cityMap.js), plus the
// few things the call needs picked out on it. SLICE_MAP stays as the small test
// map (?map=slice).
import { MIN_W as WALK_UP_MIN_W, MIN_D as WALK_UP_MIN_D } from "../walkUpPlan.js";
import { buildCityMap } from "./cityMap.js";
import { SLICE_MAP } from "./sliceMap.js";
import { walkWorld, planDoor } from "../doors.js";
import { applyPlaces } from "../places/registry.js";

// The seed of the drawing on the preview page (sim3d-map.html?map=city3d).
const CITY_SEED = 1;
const CALL_DISTANCE_M = 450; // [G] a short urban response from EMS 1
const DOOR_LOOK_M = 150;     // [A] past doors.js's 40 m walk round the neighbors and their footprints
const ER_STREET_Y = 1125, LANE_OFF = 1.55; // m: the street south of the trauma center, and its lane

/** `place` (../places/registry.js) moves the call from the walk-up to that place. */
export function gameMap(id = "city", place = null) {
  // The city is the same map for every call of a shift, and building it (streets, lots and the
  // region beyond the core) takes the better part of a second. Keep the finished map; callers
  // only read it.
  const key = `${id}|${place ?? ""}`;
  if (cachedMaps.has(key)) return cachedMaps.get(key);
  const map = buildGameMap(id, place);
  cachedMaps.set(key, map);
  return map;
}
const cachedMaps = new Map();
function buildGameMap(id, place) {
  if (id === "slice") return { ...SLICE_MAP, callAddress: "slice-house1", hospitalId: "slice-hospital" };
  const map = buildCityMap({ seed: CITY_SEED });
  const node = new Map(map.nodes.map((n) => [n.id, n]));
  const station = node.get(map.station);
  const at = (b) => b.pos ?? node.get(b.node);
  // The patient is on a bathroom floor, so the house has to be big enough to hold one.
  // The first call stays in the old core (the region beyond it is region: true).
  // The first call is upstairs in a walk-up, so the address has to be big enough to hold a stair
  // core, a landing and a one-bedroom flat: see MIN_W and MIN_D in src/sim3d/world/walkUpPlan.js.
  const fits = map.buildings.filter((b) => b.type === "house" && !b.region && b.footprint
    && b.footprint.w >= WALK_UP_MIN_W && b.footprint.d >= WALK_UP_MIN_D);
  const off = (b) => Math.abs(Math.hypot(at(b).x - station.x, at(b).y - station.y) - CALL_DISTANCE_M);
  // The nearest to that distance whose walk-up door can be reached: a walk-up's door only faces one
  // way in its plan, so a lot shut in by its neighbors on that side and unable to turn is passed over.
  // Only the buildings and streets round each candidate are read, which keeps this cheap on a phone.
  const reaches = (b) => {
    const p = at(b), within = (q) => Math.abs(q.x - p.x) <= DOOR_LOOK_M && Math.abs(q.y - p.y) <= DOOR_LOOK_M;
    const buildings = map.buildings.filter((o) => o.pos && within(o.pos));
    const edges = map.edges.filter((e) => {
      const u = node.get(e.from), v = node.get(e.to);
      return u && v && Math.min(u.x, v.x) <= p.x + DOOR_LOOK_M && Math.max(u.x, v.x) >= p.x - DOOR_LOOK_M
        && Math.min(u.y, v.y) <= p.y + DOOR_LOOK_M && Math.max(u.y, v.y) >= p.y - DOOR_LOOK_M;
    });
    return !planDoor({ ...b, interior: "walkUp", floors: 3 }, walkWorld({ ...map, buildings, edges }))?.unreached;
  };
  const house = fits.sort((a, b) => off(a) - off(b)).find(reaches);
  house.interior = "walkUp";
  house.floors = 3;
  const hospital = map.buildings.find((b) => b.id === "city-trauma");
  // The ambulance stops at the curb in front of the hospital's ambulance doors (world/edRoom.js),
  // in the westbound lane of the street along its south side, so the cot goes straight in.
  const corner = node.get(hospital.node);
  hospital.bay = { dx: hospital.pos.x - 5 - corner.x, dy: corner.y - (ER_STREET_Y + LANE_OFF) };
  hospital.curbside = true;
  // The player starts in their own station, EMS Station 1 on the drawn map (the closest to this
  // call). The map faces it on 7th Street, with other buildings hard against two of its other walls,
  // so it is turned in place until its bay opens on that street.
  const home = map.buildings.find((b) => b.id === "ems-1");
  home.interior = "quarters";
  const quarterTurns = { s: 1, n: -1, e: 2, w: 0 }[home.face] ?? 0; // from the plan's -x to the face
  const { w, d, rot = 0 } = home.footprint;
  home.footprint = { ...(quarterTurns % 2 ? { w: d, d: w } : { w, d }), rot: rot + quarterTurns * (Math.PI / 2) };
  applyPlaces(map, new Set([house.id, home.id]));
  const site = place ? map.sites[place] : null;
  return { ...map, callAddress: site ?? house.id, callPlace: site ? place : null, hospitalId: hospital.id, homeStation: home.id };
}
