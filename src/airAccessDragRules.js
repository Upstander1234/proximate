// Drag geometry for the airway (src/components/AirwayMinigame.jsx) and IV/IO
// (src/components/AccessMinigame.jsx) minigames. Pure, no React. Every drawing
// places its handle with a ...Point function and reads the dragged position back
// with the matching ...Value function, so the art and the judging cannot drift
// apart. Every reader clamps, so a pointer dragged off the scene saturates.
// Coordinates are viewBox units of the svg each control is drawn in.

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// Laryngoscope blade handle (airway svg, viewBox 0 0 200 120). The handle rides
// a vertical track at x = 22; lift 0 sits at y = 104, lift 100 at y = 24, so
// dragging the handle UP lifts the blade.
export const LIFT_TRACK = { x: 22, y0: 104, y100: 24 };
export function liftPoint(lift) {
  const l = clamp(lift, 0, 100);
  return { x: LIFT_TRACK.x, y: LIFT_TRACK.y0 + (LIFT_TRACK.y100 - LIFT_TRACK.y0) * l / 100 };
}
export function liftValue(point) {
  return clamp((point.y - LIFT_TRACK.y0) / (LIFT_TRACK.y100 - LIFT_TRACK.y0) * 100, 0, 100);
}

// Endotracheal tube tip, matching the existing tube art: x = 100 + offset*60,
// y = 16 + depth*74.
export function tubePoint(offset, depth) {
  return { x: 100 + clamp(offset, -1, 1) * 60, y: 16 + clamp(depth, 0, 1) * 74 };
}
export function tubeValue(point) {
  return { offset: clamp((point.x - 100) / 60, -1, 1), depth: clamp((point.y - 16) / 74, 0, 1) };
}

// Centimeter marks printed on the tube shaft, read at the teeth. Display scale
// only: anchored so the engine's depth target (0.625) reads 22 cm at the teeth,
// the usual adult oral ETT depth. Not used for judging.
export function tubeCm(depth) { return 12 + clamp(depth, 0, 1) * 16; }

// IV needle hub around the insertion site (pivot) in the limb svg. The limb is
// drawn top-down, long axis vertical, proximal UP (AccessMinigame: siteY =
// 190 + (1 - sub-site x) * 430, so a larger, more proximal sub-site x sits
// higher). A top-down view cannot show elevation, so the hub's swing away from
// the limb axis stands in for it: hub on the axis = needle flat on the skin
// (0 degrees), swung sideways = steeper. No anchor beyond the existing 0-60
// degree range the judge already uses.
export function angleFromHub(point, pivot) {
  const dx = Math.abs(point.x - pivot.x), dy = Math.abs(point.y - pivot.y);
  if (dx === 0 && dy === 0) return 0;
  return clamp(Math.atan2(dx, dy) * 180 / Math.PI, 0, 60);
}
// Which side of the site the hub sits on: below the site on screen is distal.
export function hubSide(point, pivot) {
  if (point.y > pivot.y) return "distal";
  if (point.y < pivot.y) return "proximal";
  return null;
}
export function hubPoint(angle, side, pivot, length) {
  const rad = clamp(angle, 0, 60) * Math.PI / 180;
  const sign = side === "proximal" ? -1 : 1; // distal = below the site
  return { x: pivot.x + Math.sin(rad) * length, y: pivot.y + sign * Math.cos(rad) * length };
}

// IO driver position over the bone (IO svg): x = 100 + offset*90.
export function ioOffsetPoint(offset) { return 100 + clamp(offset, -1, 1) * 90; }
export function ioOffsetValue(x) { return clamp((x - 100) / 90, -1, 1); }

// The direction the needle points, from the side the hub sits on. A hub on the
// distal side points the tip proximally, i.e. with the venous flow.
export function veinDirection(side) {
  if (side === "distal") return "proximal";
  if (side === "proximal") return "distal";
  return null;
}
