// rollPose.js: which way a lying patient turns and how the root is oriented, as plain arithmetic.
// A roll is about the body's own long axis and goes on BEFORE the lying-down pitch, never as a
// world yaw. No engine and no DOM, so node can check the axis, the side sign and the smoothing.
export const ROLL_RAD = Math.PI / 2;

/** Left is positive, right is negative, matching the roll decision in peopleAnim.js. */
export const rollSign = (side) => (side === "left" ? 1 : side === "right" ? -1 : 0);

/** Target roll in units of a quarter turn: 0 flat, 1 fully on the side the code chose. */
export function rollTarget(lean, side) {
  return Math.max(0, Math.min(1, lean)) * rollSign(side);
}

/** Exponential smoothing toward the target: frame-rate independent and never a snap. */
export function approach(current, target, rate, dt) {
  return current + (target - current) * (1 - Math.exp(-rate * dt));
}

// Quaternions are [x, y, z, w], the same order as Babylon's Quaternion.
export function quatAxis(x, y, z, angle) {
  const l = Math.hypot(x, y, z) || 1, s = Math.sin(angle / 2) / l;
  return [x * s, y * s, z * s, Math.cos(angle / 2)];
}

export function quatMul(a, b) {
  const [ax, ay, az, aw] = a, [bx, by, bz, bw] = b;
  return [
    aw * bx + ax * bw + ay * bz - az * by,
    aw * by - ax * bz + ay * bw + az * bx,
    aw * bz + ax * by - ay * bx + az * bw,
    aw * bw - ax * bx - ay * by - az * bz,
  ];
}

/** Rotation about the patient's own long axis (+Y in the model frame), before the lying pitch. */
export function bodyRollQuat(rollAngle) {
  return quatAxis(0, 1, 0, -rollAngle);
}

/** Lying root: yaw, then 90 degrees onto the back, then the roll about the body's own length. */
export function lyingQuat(yaw, rollAngle, pitch = Math.PI / 2) {
  return quatMul(quatMul(quatAxis(0, 1, 0, yaw), quatAxis(1, 0, 0, pitch)), bodyRollQuat(rollAngle));
}

/** Apply a [x,y,z,w] quaternion to a plain [x,y,z] vector. */
export function rotateVec(q, v) {
  const [x, y, z, w] = q, [vx, vy, vz] = v;
  const tx = 2 * (y * vz - z * vy), ty = 2 * (z * vx - x * vz), tz = 2 * (x * vy - y * vx);
  return [
    vx + w * tx + (y * tz - z * ty),
    vy + w * ty + (z * tx - x * tz),
    vz + w * tz + (x * ty - y * tx),
  ];
}

/** Height a body's middle should sit at for a roll: on a shoulder and hip, higher than flat. */
export const rollLift = (rollAngle, bodyHalf, sideHalf) => (sideHalf - bodyHalf) * Math.abs(Math.sin(rollAngle));
