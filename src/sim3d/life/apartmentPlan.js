// apartmentPlan.js: where things stand in the player's apartment, as plain numbers
// in the residence plan's local frame (../world/interiors.js). No Babylon, so
// src/scripts/verifyApartment3d.mjs checks it in Node.
//
// The bed and stove sit where ../world/furnish.js puts them (the check reads that
// file and fails if they drift). The wardrobe is the one piece added here.

export const REACH_M = 1.4; // [G] an arm and a half step from the middle of the piece

/**
 * Each station: its anchor in local coords, and the room rectangle the player has
 * to be standing in, so nothing is used through a partition.
 */
export function apartmentStations({ X, Z, dx, dz, stations }) {
  if (stations) return stations;   // a home with its own plan (./homePlans.js)
  const bedroom = { x0: -X, x1: dx, z0: -Z, z1: dz };
  const kitchen = { x0: X - 3.5, x1: X, z0: Z - 3, z1: Z };
  return {
    bed: { x: -X + 1.1, z: -Z + 1.2, reach: 1.6, room: bedroom },
    stove: { x: X - 1.85, z: Z - 0.41, reach: REACH_M, room: kitchen },
    wardrobe: { x: -X + 1.6, z: dz - 0.4, reach: REACH_M, room: bedroom },
  };
}

/** World (x, z) to the building's local frame; the inverse of room.toW. */
export function toLocal(room, x, z) {
  const o = room.toW(0, 0), c = Math.cos(room.rotY), s = Math.sin(room.rotY);
  const wx = x - o.x, wz = z - o.y;
  return { x: wx * c - wz * s, z: wx * s + wz * c };
}

export function isInside(room, x, z) {
  const p = toLocal(room, x, z);
  return Math.abs(p.x) < room.local.X && Math.abs(p.z) < room.local.Z;
}

/** The names of the stations the player's hands can reach from world (x, z). */
export function stationsInReach(room, x, z) {
  const p = toLocal(room, x, z);
  return Object.entries(apartmentStations(room.local))
    .filter(([, s]) => p.x >= s.room.x0 && p.x <= s.room.x1 && p.z >= s.room.z0 && p.z <= s.room.z1
      && Math.hypot(p.x - s.x, p.z - s.z) <= s.reach)
    .map(([name]) => name);
}
