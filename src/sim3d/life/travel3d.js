// travel3d.js: the visible move between story-mode places. Pure numbers, no Babylon:
// the caller loads and draws the destination at the door; this gives a short approach
// at walking or driving speed and a way to skip it. verifyTravelTransition.mjs checks it.

export const TRAVEL_SPEED_MPS = { walk: 1.4, bike: 4.5, bus: 8, metro: 9, train: 14, car: 10 };
export const TRAVEL_SECONDS = { walk: 2.4, bike: 2.4, bus: 3.0, metro: 3.2, train: 3.4, car: 3.0 };
const KIND = { walk: "walk", bike: "bike", bus: "drive", metro: "drive", train: "drive", car: "drive" };

const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));

export function travelKind(mode) {
  return KIND[mode] ?? "walk";
}

export function travelLabel(mode) {
  if (mode === "bus") return "Riding the bus";
  if (mode === "metro") return "Riding the metro";
  if (mode === "train") return "Riding the train";
  if (mode === "car") return "Driving";
  if (mode === "bike") return "Riding a bike";
  return "Walking";
}

/**
 * Plan a short approach to a door. `outward` is a unit-ish vector from the building
 * toward the street, so the approach comes in from outside, not through the wall.
 */
export function travelPlan({ mode = "walk", door, outward = { x: 0, z: 1 }, seconds } = {}) {
  const speed = TRAVEL_SPEED_MPS[mode] ?? TRAVEL_SPEED_MPS.walk;
  const secs = Math.max(1.2, Math.min(6, seconds ?? TRAVEL_SECONDS[mode] ?? TRAVEL_SECONDS.walk));
  const ox = outward?.x ?? 0, oz = outward?.z ?? 1;
  const len = Math.hypot(ox, oz) || 1;
  const ux = ox / len, uz = oz / len;
  const distance = speed * secs;
  const startX = (door?.x ?? 0) + ux * distance, startZ = (door?.z ?? 0) + uz * distance;
  const endX = door?.x ?? 0, endZ = door?.z ?? 0;
  const yaw = Math.atan2(endX - startX, endZ - startZ);
  return { mode, kind: travelKind(mode), speed, seconds: secs, distance, startX, startZ, endX, endZ, yaw };
}

/** Where the player is at `elapsed` seconds into the plan. Linear, so the speed is the stated speed. */
export function travelPose(plan, elapsed) {
  const u = clamp(elapsed / (plan?.seconds || 1));
  const x = plan.startX + (plan.endX - plan.startX) * u;
  const z = plan.startZ + (plan.endZ - plan.startZ) * u;
  return { u, done: u >= 1, x, z, yaw: plan.yaw, speed: plan.speed };
}
