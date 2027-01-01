// bayDoor.js: where an EMS or fire station's apparatus bay opens. The station plan puts the bay
// door in its local -x wall (interiors.js), so the building's footprint rotation has to face that
// wall at open ground. Pure geometry: no DOM, no Babylon, no physiology. Used by map building and
// src/scripts/verifyStationBayDoors.mjs.

export const BAY_DOOR_M = 4.2;  // [A] the drive-through bay door width in interiors.js
export const BAY_APRON_M = 12;  // [G] room for an ambulance to pull out of the bay

// From the plan's -x bay wall to the map face it should open onto.
export const STATION_TURN = { s: 1, n: -1, e: 2, w: 0 };

export const isStation = (b) => b?.type === "emsStation" || b?.type === "fireStation";

function rectCorners(pos, w, d, rot = 0) {
  const c = Math.cos(rot), s = Math.sin(rot);
  return [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([a, b]) => [
    pos.x + c * a * w / 2 - s * b * d / 2,
    pos.y + s * a * w / 2 + c * b * d / 2,
  ]);
}

function project(corners, ax, ay) {
  let lo = Infinity, hi = -Infinity;
  for (const [x, y] of corners) { const p = x * ax + y * ay; if (p < lo) lo = p; if (p > hi) hi = p; }
  return [lo, hi];
}

// Separating-axis test for two convex quads; touching walls are separated, as in fillLots.js.
function overlaps(a, b, tol = 0.05) {
  for (const poly of [a, b]) {
    for (let i = 0; i < 4; i++) {
      const [x1, y1] = poly[i], [x2, y2] = poly[(i + 1) % 4];
      const len = Math.hypot(x2 - x1, y2 - y1) || 1;
      const ax = -(y2 - y1) / len, ay = (x2 - x1) / len;
      const [alo, ahi] = project(a, ax, ay), [blo, bhi] = project(b, ax, ay);
      if (Math.min(ahi, bhi) - Math.max(alo, blo) <= tol) return false;
    }
  }
  return true;
}

/** A station footprint turned so its local -x bay wall opens onto `face` (s/n/e/w). */
export function bayFacingFootprint(fp, face) {
  const turn = STATION_TURN[face] ?? 0;
  const swap = Math.abs(turn) % 2 === 1;
  return { w: swap ? fp.d : fp.w, d: swap ? fp.w : fp.d, rot: (fp.rot ?? 0) + turn * (Math.PI / 2) };
}

/** The clear apron just outside the bay door, in map coordinates (four corners). */
export function bayApronCorners(b) {
  const { w, rot = 0 } = b.footprint;
  const X = w / 2;
  const c = Math.cos(rot), s = Math.sin(rot);
  const local = [[-X - BAY_APRON_M, -BAY_DOOR_M / 2], [-X, -BAY_DOOR_M / 2], [-X, BAY_DOOR_M / 2], [-X - BAY_APRON_M, BAY_DOOR_M / 2]];
  return local.map(([x, y]) => [b.pos.x + x * c - y * s, b.pos.y + x * s + y * c]);
}

/** The point just outside the bay door, for measuring what it opens toward. */
export function bayMouth(b) {
  const { w, rot = 0 } = b.footprint;
  const x = -w / 2 - 0.5, c = Math.cos(rot), s = Math.sin(rot);
  return { x: b.pos.x + x * c, y: b.pos.y + x * s };
}

/** Unit vector out of the bay door. */
export function bayFacing(b) {
  const rot = b.footprint.rot ?? 0;
  return { x: -Math.cos(rot), y: -Math.sin(rot) };
}

/** True when no building (parks are open ground) stands in the bay's apron. */
export function bayClear(b, buildings = []) {
  const apron = bayApronCorners(b);
  return !buildings.some((o) => o.id !== b.id && o.type !== "park" && o.pos && o.footprint
    && overlaps(apron, rectCorners(o.pos, o.footprint.w, o.footprint.d, o.footprint.rot ?? 0)));
}
