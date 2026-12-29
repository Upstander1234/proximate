// stationRigs.js: where a fire or police station's own vehicles stand, parked along an outside
// wall beside its door. Pure: buildWorld.js turns the local spots into world ones.
import { VEHICLE_SIZE } from "./streetRules.js";

const OFF_WALL = 1.2;   // [G] m between the wall and a parked vehicle's side
const DOOR_CLEAR = 1.0; // [G] m kept clear each side of a door
const OVERHANG = 1.0;   // [G] m a vehicle may stick out past the end of the wall

/** The kinds a station parks outside, from the map's vehicle counts. */
export function stationKinds(type, vehicles = {}) {
  if (type === "fireStation") return [...(vehicles.engine ? ["engine"] : []), ...(vehicles.truck ? ["ladder"] : []),
    ...(vehicles.rescue || vehicles.heavyRescue ? ["rescue"] : []), ...(vehicles.hazmat ? ["hazmat"] : []),
    ...(vehicles.waterTender ? ["tender"] : []), ...Array(Math.min(2, vehicles.brush ?? 0)).fill("brush"),
    ...Array(Math.min(2, vehicles.arff ?? 0)).fill("arff"), ...Array(Math.min(2, vehicles.lifeguardTruck ?? 0)).fill("lifeguard")];
  if (type === "policeStation") return Array(Math.min(2, vehicles.patrol ?? 0)).fill("police");
  return [];
}

/**
 * Spots in the building's own frame: { kind, side, x, z, out } where out is +1 or -1 toward the
 * end of the wall the nose points to. X, Z: half footprint; doors: layout.shellDoors; gap: clear
 * ground from each side to the sidewalk; sides: the sides to try, best first.
 */
export function stationRigs({ kinds, X, Z, doors, gap, sides }) {
  const taken = new Set(), spots = [];
  for (const kind of kinds) {
    const { len, w } = VEHICLE_SIZE[kind];
    search: for (const side of sides) {
      if ((gap[side] ?? 0) < OFF_WALL + w + 0.3) continue;
      const alongZ = side === "px" || side === "mx", half = alongZ ? Z : X;
      const door = Math.max(0, ...(doors[side] ?? []).flatMap(([a, b]) => [Math.abs(a), Math.abs(b)]));
      const s = door + DOOR_CLEAR + len / 2;
      if (s + len / 2 > half + OVERHANG) continue;
      for (const out of [1, -1]) {
        if (taken.has(side + out)) continue;
        taken.add(side + out);
        const across = (side[0] === "p" ? 1 : -1) * ((alongZ ? X : Z) + OFF_WALL + w / 2);
        spots.push({ kind, side, out, x: alongZ ? across : out * s, z: alongZ ? out * s : across });
        break search;
      }
    }
  }
  return spots;
}
