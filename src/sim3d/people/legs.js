// legs.js: where a leg's joints must turn to put the ankle on a point, and where a foot's sole
// goes. Pure numbers, no Babylon, in the sagittal plane (z forward, y up) of the rig in person.js.
// Used to plant a foot on the floor while the body moves over it, so a stance foot does not slide.
//
// Rig lengths come from person_a.glb: thigh joint to knee 0.40 m, knee to ankle 0.415 m, ankle
// above the sole 0.085 m; the foot mesh runs 0.065 m behind the ankle joint to 0.185 m ahead of it.
// Angle convention is pose.js's: a limb's pitch is positive when it swings BACK, and a foot's
// pitch is positive when the toes point DOWN. A joint's pitch is relative to its parent's.
export const THIGH = 0.4, SHIN = 0.415, ANKLE_H = 0.085, HEEL = 0.065, TOE = 0.185;
// The ankle joint sits 0.01 m behind the shin's axis (measured in the rig), so the knee-to-ankle
// link is a hair longer than the shin and tipped back by EPS.
const ANKLE_BACK = 0.01;
export const LINK = Math.hypot(SHIN, ANKLE_BACK), EPS = Math.atan2(ANKLE_BACK, SHIN);

/**
 * Hip and knee angles that put the ankle at (ay, az) when the thigh joint is at (hy, hz). The knee
 * bends forward, as a human's does. Out of reach: the leg straightens toward the point.
 * @returns {{ thigh: number, shin: number }} Thigh pitch (negative forward) and the knee's flexion.
 */
export function legIK(hy, hz, ay, az) {
  let dz = az - hz, dy = ay - hy, d = Math.hypot(dz, dy);
  const reach = THIGH + LINK - 1e-6;
  if (d > reach) { dz *= reach / d; dy *= reach / d; d = reach; }
  d = Math.max(d, Math.abs(THIGH - LINK) + 1e-6);
  // Interior angle at the knee, and at the hip between the line to the ankle and the thigh.
  const knee = Math.acos(Math.max(-1, Math.min(1, (THIGH * THIGH + LINK * LINK - d * d) / (2 * THIGH * LINK))));
  const hip = Math.acos(Math.max(-1, Math.min(1, (THIGH * THIGH + d * d - LINK * LINK) / (2 * THIGH * d))));
  const toAnkle = Math.atan2(dz, -dy);            // from straight down, positive forward
  const thigh = -(toAnkle + hip);
  // The link's own pitch is thigh + (PI - knee); the shin's is EPS less than that.
  return { thigh, shin: Math.PI - knee - EPS };
}

/** Ankle pose that rests the foot's toe tip on the floor at z, with the foot pitched toes-down by psi. */
export function ankleOnToe(psi, z) {
  const c = Math.cos(psi), s = Math.sin(psi);
  return { y: TOE * s + ANKLE_H * c, z: z - (TOE * c - ANKLE_H * s) };
}

/**
 * Where a leg's joints and the lowest point of the foot are, from the thigh joint's position.
 * foot is the Foot joint's pitch relative to the shin (positive toes down).
 */
export function legPoints(hy, hz, thigh, shin, foot = 0) {
  const k = thigh + shin, a = k + foot;
  const knee = { y: hy - THIGH * Math.cos(thigh), z: hz - THIGH * Math.sin(thigh) };
  const ankle = { y: knee.y - LINK * Math.cos(k + EPS), z: knee.z - LINK * Math.sin(k + EPS) };
  // Foot corners in the ankle frame (forward, up), turned by the foot's absolute pitch.
  const at = (f, u) => ({ z: ankle.z + f * Math.cos(a) + u * Math.sin(a), y: ankle.y - f * Math.sin(a) + u * Math.cos(a) });
  const heel = at(-HEEL, -ANKLE_H), toe = at(TOE, -ANKLE_H);
  return { knee, ankle, heel, toe, sole: Math.min(heel.y, toe.y) };
}
