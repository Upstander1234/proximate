// crewRoom.js: a first-response crew's room, one open floor with no apparatus bay (the campus PATROL
// Station). Pure numbers in the building's local frame (./interiors.js), no Babylon. The back wall
// is the one facing the street door, wherever ./doors.js put it.

import { fromWall } from "./storeLayout.js";
import { CHAIR_SEAT_HEIGHT_M, COUNTER_HEIGHT_M } from "./dimensions.js";

const WALL = 0.075; // half a stud wall
const WOOD = "#8A6A48", CLOTH = "#4F6070", METAL = "#8C9298", WHITE = "#E4E6E2", RED = "#8E3B36";
const SEAT = CHAIR_SEAT_HEIGHT_M;  // [A] couch seat height
const OPPOSITE = { px: "mx", mx: "px", pz: "mz", mz: "pz" };

export function crewRoomLayout(X, Z) {
  return { walls: [], floors: [{ x0: -X, x1: X, z0: -Z, z1: Z, mat: "vinyl" }], rooms: { dayRoom: { x: 0, z: 0 } }, noStair: true };
}

/** `out` m in from the back wall, `along` m along it: { x, z, nx, nz }, (nx, nz) pointing into the room. */
function fromBack(layout, out, along) {
  const back = OPPOSITE[layout.streetDoor.side];
  return fromWall(layout, back, WALL + out, along);
}

/** A box `w` m along the back wall and `d` m out from it, as a furniture.js piece. */
function piece(layout, out, along, w, d, h, color, lift) {
  const p = fromBack(layout, out, along);
  return [p.x, p.z, p.nx ? d : w, p.nx ? w : d, h, color, lift];
}

export function crewRoomPieces(layout) {
  const out = [
    piece(layout, 0.45, -1.5, 2.2, 0.9, SEAT, CLOTH), piece(layout, 0.1, -1.5, 2.2, 0.2, 0.9, CLOTH), // couch
    piece(layout, 1.8, -1.5, 1.2, 0.6, 0.42, WOOD),                                                   // coffee table
    piece(layout, 0.33, 1.6, 2.4, 0.65, COUNTER_HEIGHT_M, WHITE),                                     // kitchen counter
  ];
  for (const k of [0, 1, 2]) out.push(piece(layout, 0.28, -4 - k * 0.65, 0.6, 0.55, 1.9, RED));       // gear lockers
  out.push(piece(layout, 0.3, 4.2, 1.8, 0.6, 1.8, METAL));                                            // supply shelving
  return out;
}

/** One on the couch, one at the kitchen counter, one at the gear lockers: { x, z, dx, dz, seat? }. */
export function crewRoomSpots(layout) {
  const spot = (out, along, face, seat) => {
    const p = fromBack(layout, out, along);
    return { x: p.x, z: p.z, dx: p.nx * face, dz: p.nz * face, seat };
  };
  return [spot(0.75, -1.5, 1, SEAT), spot(1.05, 1.6, -1), spot(1.0, -4.65, -1)];
}
