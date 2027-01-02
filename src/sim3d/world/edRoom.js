// edRoom.js: the resuscitation room just inside a hospital's ambulance entrance. Pure numbers, no
// Babylon, so node can check it: interiors.js takes the walls, buildWorld.js draws the equipment, and
// call/erArrival.js stands the bed and the staff in it.
//
// Room frame: u across from the room's left wall (local x), v in from the ambulance entrance wall
// (local z + Z). Sizes are the class-typical US ones, not a design standard claimed to the inch.

import { HOSPITAL_ED_DEPTH_M, HOSPITAL_ED_DOOR_WIDTH_M, HOSPITAL_ED_DOOR_HEIGHT_M, HOSPITAL_ED_INNER_DOOR_WIDTH_M, HOSPITAL_BAY_PITCH_M } from "./dimensions.js";

/** [A] A two-bay resuscitation room. FGI asks about 23 m2 for one trauma patient; this is 63 m2. */
export const ED_DEPTH = HOSPITAL_ED_DEPTH_M;
/** [A] Ambulance entrance doors, clear width. */
export const ED_DOOR_W = HOSPITAL_ED_DOOR_WIDTH_M;
/** [A] and height: an 8 ft automatic sliding entrance, which clears a cot with an IV pole raised. */
export const ED_DOOR_H = HOSPITAL_ED_DOOR_HEIGHT_M;
/** [A] The doorway through to the rest of the department. */
export const ED_INNER_DOOR_W = HOSPITAL_ED_INNER_DOOR_WIDTH_M;
const BAY_PITCH = HOSPITAL_BAY_PITCH_M;      // interiors.js hospital: the bays' spacing, so the room is two of them

/** The bed's middle, and how far beside it the cot comes to rest (call/bayMove.js ALONGSIDE_M). */
export const ED_BED = { u: 5.9, v: 4.6 };
export const ED_COT_GAP = 1.1;

/**
 * Where the team stands, in the bed's frame (x across, + away from the cot; z along, + the head end):
 * on the far side of the bed from the cot and at its head, so the cot can come alongside.
 */
export const ED_SPOTS = {
  nurse: [[0.85, 0.35], [0.85, -0.35]],
  technician: [[0.9, -1.05]],
  physician: [[0, 1.55]],
};

/**
 * The room for a hospital of half sizes X, Z whose bay partitions stand at `partitions` (local x), or
 * null where the footprint cannot hold it. It takes the two bays each side of the partition nearest
 * the middle of the building, on the -z side, where the ambulance entrance is.
 */
export function edRoom(X, Z, partitions, hallW = 3.0) {
  if (Z - hallW / 2 < ED_DEPTH) return null;
  const has = (x) => partitions.some((p) => Math.abs(p - x) < 0.01);
  const mid = partitions.filter((p) => has(p - BAY_PITCH) && has(p + BAY_PITCH)).sort((a, b) => Math.abs(a) - Math.abs(b))[0];
  if (mid === undefined) return null;
  return { x0: mid - BAY_PITCH, x1: mid + BAY_PITCH, z0: -Z, z1: -Z + ED_DEPTH, mid, doorX: mid };
}

/** The room's back wall, with the doorway through at its left so the headwall stays whole. */
export function edBackWall(room) {
  const c = room.x0 + 1.8;
  return { axis: "x", fixed: room.z1, a: room.x0, b: room.x1, gaps: [[c - ED_INNER_DOOR_W / 2, c + ED_INNER_DOOR_W / 2]] };
}

// [u, v, width (u), depth (v), height, color, lift]. A piece with no lift stands on the floor and is solid.
const PIECES = [
  // Headwall behind the bed: the gas panel, outlets (oxygen green, air yellow, suction white) and monitor.
  [5.9, 6.88, 1.8, 0.05, 0.45, "#9AA6AE", 1.25],
  [5.35, 6.84, 0.09, 0.04, 0.09, "#2F9E62", 1.45], [5.55, 6.84, 0.09, 0.04, 0.09, "#E0C23A", 1.45],
  [5.75, 6.84, 0.09, 0.04, 0.09, "#F2F2F2", 1.45], [6.0, 6.84, 0.22, 0.06, 0.16, "#D8D8D8", 1.38],
  [6.55, 6.76, 0.46, 0.16, 0.34, "#2A2F36", 1.45], [6.55, 6.67, 0.4, 0.01, 0.28, "#12352A", 1.48],
  // Exam light on its drop from the 2.7 m ceiling, over the bed.
  [5.9, 4.6, 0.06, 0.06, 0.45, "#B8BEC4", 2.25], [5.9, 4.6, 0.6, 0.6, 0.12, "#EDEFF2", 2.13],
  [5.9, 4.6, 0.42, 0.42, 0.02, "#FFF4D6", 2.11],
  // IV pole by the head of the bed: base, pole, bag.
  [6.75, 6.2, 0.5, 0.5, 0.06, "#6F757C"], [6.75, 6.2, 0.04, 0.04, 1.95, "#AEB4BA"],
  [6.75, 6.2, 0.13, 0.06, 0.24, "#CFE3EE", 1.62],
  // Counter with its sink and wall cabinets, left wall.
  [0.38, 3.9, 0.6, 2.4, 0.9, "#E4E2DC"], [0.38, 3.9, 0.64, 2.44, 0.04, "#8C9298", 0.9],
  [0.38, 3.5, 0.4, 0.5, 0.012, "#5E666D", 0.941], [0.16, 3.5, 0.05, 0.05, 0.28, "#C3C8CD", 0.94],
  [0.255, 3.9, 0.35, 2.4, 0.7, "#E4E2DC", 1.45],
  [0.1, 2.45, 0.05, 0.3, 0.42, "#F4F4F4", 1.15],                        // glove boxes
  [0.14, 5.35, 0.12, 0.26, 0.3, "#C8312B", 1.15],                        // sharps container
  [0.38, 5.6, 0.4, 0.4, 0.66, "#B02A24"], [0.38, 6.15, 0.4, 0.4, 0.66, "#4A5058"],   // red bag and trash
  // Crash cart and supply shelving, right wall.
  [8.6, 5.1, 0.6, 0.85, 1.0, "#C0392B"], [8.6, 5.1, 0.64, 0.89, 0.04, "#D9DCE0", 1.0],
  [8.55, 5.2, 0.34, 0.3, 0.2, "#33383F", 1.04],                          // the defibrillator on it
  [8.68, 2.0, 0.45, 1.6, 1.8, "#AEB4BA"],
  // The clock, on the back wall.
  [3.4, 6.89, 0.32, 0.03, 0.32, "#F6F6F2", 2.05],
];

/** The equipment in the building's local frame: { x, z, w, d, h, color, lift, solid }. */
export function edPieces(room) {
  return PIECES.map(([u, v, w, d, h, color, lift = 0]) => ({ x: room.x0 + u, z: room.z0 + v, w, d, h, color, lift, solid: !lift && h > 0.3 }));
}

/** Where the cot comes to rest in the room, in the building's local frame. The bed is ED_COT_GAP toward +x. */
export function edCotSpot(room) {
  return { x: room.x0 + ED_BED.u - ED_COT_GAP, z: room.z0 + ED_BED.v };
}

/** The middle of the ambulance doorway, on the outside wall, local. */
export function edDoor(room) {
  return { x: room.doorX, z: room.z0 };
}
