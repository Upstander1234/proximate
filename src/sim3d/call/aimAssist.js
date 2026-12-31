// aimAssist.js: the interaction ring's aim help, as plain numbers so it checks in Node.
//
// The ring's target is the first mesh under the screen center. On a patient that is exact to
// the pixel, so a crosshair a few centimeters off the body lands on the floor or the wall and
// the patient's own actions never appear. This tests the aim ray against the patient's bounding
// box grown by a small margin, so "close to the patient" counts as on the patient.
//
// Ray and box are plain { x, y, z } objects; dir must be a unit vector.

/** The distance along the ray to the box grown by `margin`, or null when the ray misses it. */
export function rayBoxT(origin, dir, min, max, margin = 0) {
  let near = -Infinity, far = Infinity;
  for (const a of ["x", "y", "z"]) {
    const o = origin[a], d = dir[a], lo = min[a] - margin, hi = max[a] + margin;
    if (Math.abs(d) < 1e-9) {
      if (o < lo || o > hi) return null;
      continue;
    }
    let t1 = (lo - o) / d, t2 = (hi - o) / d;
    if (t1 > t2) [t1, t2] = [t2, t1];
    if (t1 > near) near = t1;
    if (t2 < far) far = t2;
    if (near > far) return null;
  }
  if (far < 0) return null;
  return near >= 0 ? near : far;
}

/** A point on the ray at distance `t`. */
export function pointOnRay(origin, dir, t) {
  return { x: origin.x + dir.x * t, y: origin.y + dir.y * t, z: origin.z + dir.z * t };
}

/** How far off the body still counts as aiming at the patient, in meters. [A] */
export const PATIENT_AIM_MARGIN = 0.35;

/** How far away the aim help still works, in meters. [A] */
export const PATIENT_AIM_RANGE = 4;
