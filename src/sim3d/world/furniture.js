// furniture.js: what stands in the rooms of each floor plan (./interiors.js), as
// plain boxes in the building's local frame. Sizes are [A] ordinary furniture.
import { COUNTER_HEIGHT_M, CHAIR_SEAT_HEIGHT_M, TABLE_HEIGHT_M, COT_LENGTH_M, COT_WIDTH_M, COT_MATTRESS_TOP_M } from "./dimensions.js";
// Each piece is [x, z, width (x), depth (z), height, color, lift].
import { PLACES } from "./places/registry.js";
import { storePieces } from "./storeLayout.js";
import { crewRoomPieces } from "./crewRoom.js";

const WOOD = "#8A6A48", CLOTH = "#4F6070", METAL = "#8C9298", WHITE = "#E4E6E2", DARK = "#3A3F45", RED = "#8E3B36";

/** The player's station bay: what they sign on at (shift/stationSignOn.js), as the same pieces. */
export function quartersFixtures(X, Z) {
  const q = X - 8, lockers = [], shelves = [];
  for (const z of [-Z + 0.45, Z - 0.45]) for (let x = -X + 1.6; x < q - 1.2; x += 0.65) lockers.push([x, z, 0.6, 0.55, 1.9, RED]); // gear lockers down both bay walls
  for (let z = -Z + 3; z < -3; z += 2.2) shelves.push([q - 0.4, z, 0.6, 1.8, 1.8, METAL]);                 // supply shelving
  for (let z = 5; z < Z - 3; z += 2.2) shelves.push([q - 0.4, z, 0.6, 1.8, 1.8, METAL]);
  return { lockers, shelves };
}

const PLANS = {
  station(X, Z) {
    const q = X - 8, out = [];
    for (let x = -X + 1; x < q - 1; x += 0.65) out.push([x, -Z + 0.45, 0.6, 0.55, 1.9, RED]);         // gear lockers
    for (let x = -X + 1.6; x < q - 2; x += 2.2) out.push([x, Z - 0.45, 1.8, 0.6, 1.8, METAL]);        // supply shelving
    out.push([X - 4, Z / 2, 1.8, 0.9, 0.75, WOOD], [X - 4, Z - 0.6, 2.2, 0.9, 0.45, CLOTH], [X - 4, Z - 0.25, 2.2, 0.2, 0.9, CLOTH]);
    out.push([q + 0.45, Z - 2, 0.65, 2.4, COUNTER_HEIGHT_M, WHITE]);                                   // kitchen counter
    for (let x = q + 1.3; x < X - 1.2; x += 2.4) out.push([x, -Z + 1.1, 0.95, 2.0, 0.5, CLOTH], [x, -Z + 1.1, 0.95, 2.0, 0.12, CLOTH, 1.5]);
    return out;
  },
  quarters(X, Z) {
    const q = X - 8, { lockers, shelves } = quartersFixtures(X, Z), out = [...lockers, ...shelves];
    // Day room: kitchen along the bay wall, a table with its chairs, couches facing a TV, a desk.
    out.push([q + 0.45, Z - 4, 0.65, 3.0, 0.9, WHITE], [q + 0.5, Z - 1.5, 0.75, 0.8, 1.8, METAL]);
    out.push([q + 3.5, 9, 1.2, 2.4, 0.75, WOOD]);
    for (const x of [q + 2.6, q + 4.4]) for (const z of [8.3, 9.7]) out.push([x, z, 0.45, 0.45, 0.45, DARK]);
    out.push([X - 2.6, 12, 0.9, 2.2, 0.45, CLOTH], [X - 3.05, 12, 0.2, 2.2, 0.9, CLOTH], [X - 0.2, 12, 0.1, 1.5, 0.9, DARK, 0.8]);
    out.push([X - 0.5, 5, 0.7, 1.6, TABLE_HEIGHT_M, WOOD], [X - 0.35, 5, 0.1, 0.6, CHAIR_SEAT_HEIGHT_M, DARK, 0.75], [X - 1.3, 5, 0.45, 0.45, CHAIR_SEAT_HEIGHT_M, DARK]); // desk, screen, chair
    // Bunk room: bunk beds and a locker each.
    for (let x = q + 1.3; x < X - 1.2; x += 2.4) out.push([x, -Z + 1.1, 0.95, 2.0, 0.5, CLOTH], [x, -Z + 1.1, 0.95, 2.0, 0.12, CLOTH, 1.5], ...(Math.abs(x - (X - 4)) > 1 ? [[x, -0.45, 0.6, 0.55, 1.9, METAL]] : [])); // none across the door
    return out;
  },
  store: (X, Z, rooms, layout) => storePieces(layout),
  counter: (X, Z, rooms, layout) => storePieces(layout),
  market: (X, Z, rooms, layout) => storePieces(layout),
  crewRoom: (X, Z, rooms, layout) => crewRoomPieces(layout),
  business(X, Z) {
    const out = [];
    for (let x = -X + 7; x < X - 7; x += 2.4) out.push([x, 0, 0.5, Math.max(1, 2 * Z - 3.6), 1.5, METAL]);
    out.push([X - 5, 0, 0.3, 0.4, 0.3, DARK, 1.05]);                                                   // register
    out.push([-X + 0.5, 0, 0.6, Math.max(1, 2 * Z - 3), 1.9, METAL]);                                  // stock shelving
    return out;
  },
  residence(X, Z) {
    return [
      [-X + 1.2, -Z + 1.2, 1.6, 2.0, 0.5, CLOTH],                                                      // bed
      [X - 3, -Z + 0.55, 2.0, 0.85, 0.45, CLOTH], [X - 3, -Z + 0.2, 2.0, 0.2, 0.9, CLOTH],             // couch
      [X - 3, -Z + 1.7, 1.0, 0.6, 0.4, WOOD],
      [X - 1.6, Z - 0.35, 2.8, 0.6, COUNTER_HEIGHT_M, WHITE],                                          // kitchen counter
      [-X + 0.45, Z - 0.4, 0.45, 0.65, 0.45, WHITE], [-X + 1.75, Z - 0.45, 1.3, 0.75, 0.55, WHITE],    // toilet, tub
    ];
  },
  hospital(X, Z, rooms) {
    const out = [[X - 7, Z - 2.5, 2.4, 0.8, 1.1, WOOD]];                                               // triage desk
    for (const [name, r] of Object.entries(rooms)) {
      if (!name.startsWith("bay")) continue;
      const z = Math.sign(r.z) * (Z - 1.2);
      out.push([r.x, z, COT_WIDTH_M, COT_LENGTH_M, COT_MATTRESS_TOP_M, WHITE], [r.x + 0.9, z, 0.5, 0.5, 1.1, METAL]);
    }
    return out;
  },
  corridorBlock(X, Z, rooms) {
    const out = [];
    for (const [name, r] of Object.entries(rooms)) {
      if (!name.startsWith("room")) continue;
      const z = Math.sign(r.z) * (Z - 0.6);
      out.push([r.x, z, 1.4, 0.7, TABLE_HEIGHT_M, WOOD], [r.x, z - Math.sign(z) * 0.8, 0.5, 0.5, CHAIR_SEAT_HEIGHT_M, DARK]);
    }
    return out;
  },
};

// A place's own pieces (./places/registry.js), as boxes. The call that happens there dresses
// them in models instead (./places/placeScene.js).
for (const p of Object.values(PLACES)) {
  if (p.layout) PLANS[p.id] = (X, Z) => p.items(X, Z).map((i) => [i.x, i.z, i.w, i.d, i.h, i.color, i.lift]);
}

/** The pieces for a layout, leaving out any that would stand on the stair or in a street doorway. */
export function furnitureFor(layout) {
  const { X, Z, shellDoors, stair } = layout;
  const hits = (x, z, w, d, x0, x1, z0, z1) => x - w / 2 < x1 && x + w / 2 > x0 && z - d / 2 < z1 && z + d / 2 > z0;
  const keep = [];
  if (stair) {
    const end = stair.zFoot + stair.dir * 5.6;
    keep.push([stair.x0 - 0.6, stair.x1 + 0.6, Math.min(stair.zFoot, end) - 1.2, Math.max(stair.zFoot, end) + 1.2]);
  }
  for (const [side, gaps] of Object.entries(shellDoors)) for (const [g0, g1] of gaps) {
    if (side === "px") keep.push([X - 1.5, X, g0, g1]); else if (side === "mx") keep.push([-X, -X + 1.5, g0, g1]);
    else if (side === "pz") keep.push([g0, g1, Z - 1.5, Z]); else keep.push([g0, g1, -Z, -Z + 1.5]);
  }
  return (PLANS[layout.plan]?.(X, Z, layout.rooms, layout) ?? []).filter(([x, z, w, d]) =>
    Math.abs(x) + w / 2 <= X && Math.abs(z) + d / 2 <= Z && !keep.some((k) => hits(x, z, w, d, ...k)));
}
