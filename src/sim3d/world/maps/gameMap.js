// gameMap.js: the map the 3D game plays on: the city (./cityMap.js), plus the
// few things the call needs picked out on it. SLICE_MAP stays as the small test
// map (?map=slice).
import { buildCityMap } from "./cityMap.js";
import { SLICE_MAP } from "./sliceMap.js";

// The seed of the drawing on the preview page (sim3d-map.html?map=city3d).
const CITY_SEED = 1;
const CALL_DISTANCE_M = 450; // [G] a short urban response from EMS 1

export function gameMap(id = "city") {
  if (id === "slice") return { ...SLICE_MAP, callAddress: "slice-house1", hospitalId: "slice-hospital" };
  const map = buildCityMap({ seed: CITY_SEED });
  const node = new Map(map.nodes.map((n) => [n.id, n]));
  const station = node.get(map.station);
  const at = (b) => b.pos ?? node.get(b.node);
  // The patient is on a bathroom floor, so the house has to be big enough to hold one.
  // The first call stays in the old core (the region beyond it is region: true).
  const fits = map.buildings.filter((b) => b.type === "house" && !b.region && b.footprint && Math.min(b.footprint.w, b.footprint.d) >= 8);
  const off = (b) => Math.abs(Math.hypot(at(b).x - station.x, at(b).y - station.y) - CALL_DISTANCE_M);
  const house = fits.reduce((a, b) => (off(b) < off(a) ? b : a));
  house.interior = "residence";
  const hospital = map.buildings.find((b) => b.id === "city-trauma");
  hospital.bay = { dx: 0, dy: 0 }; // the ambulance stops on the road at the hospital's own node
  return { ...map, callAddress: house.id, hospitalId: hospital.id };
}
