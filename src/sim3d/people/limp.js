// limp.js: an unresponsive body moved or carried, as pure numbers. When the body is
// lifted, turned, carried, rolled or set on the cot, the limbs hang and swing, the
// head lolls and the legs follow loosely instead of holding a rigid shape. The state
// reads how the root moves; the pose helper adds the loose motion to the patient's
// existing pose, so this touches no physiology and no patient rules.

const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/** Track the body root's motion and turn, with a short jolt after a lift or a move. */
export function createLimpState() {
  return { x: null, y: null, z: null, yaw: 0, vx: 0, vy: 0, vz: 0, motion: 0, energy: 0, jolt: 0,
    phase: 0, t: 0, posture: null };
}

/**
 * Feed one frame of root position and yaw. Returns the smoothed state: motion 0..1,
 * energy 0..1, jolt 0..1, and a phase that advances with movement. A posture change
 * (lifted off the floor, placed on a cot or chair) adds a jolt.
 */
export function observeLimp(s, { x = 0, y = 0, z = 0, yaw = 0, posture = null } = {}, dt = 0) {
  dt = Math.max(0.001, Math.min(0.1, dt));
  if (s.x == null) {
    s.x = x; s.y = y; s.z = z; s.yaw = yaw; s.posture = posture;
    return s;
  }
  const vx = (x - s.x) / dt, vy = (y - s.y) / dt, vz = (z - s.z) / dt;
  const speed = Math.hypot(vx, vy, vz);
  const accel = Math.hypot(vx - s.vx, vy - s.vy, vz - s.vz);
  const turn = Math.abs(wrap(yaw - s.yaw)) / dt;
  const raw = clamp(speed / 1.2) * 0.65 + clamp(accel / 4) * 0.5 + clamp(turn / 2) * 0.35;
  s.motion += (Math.min(1, raw) - s.motion) * (1 - Math.exp(-6 * dt));
  s.energy += (Math.min(1, raw) - s.energy) * (1 - Math.exp(-2.5 * dt));
  s.jolt = Math.max(s.jolt * Math.exp(-3 * dt), clamp((speed - 1.5) / 2));
  if (posture !== s.posture) {
    if (s.posture !== null) s.jolt = Math.max(s.jolt, 0.8);
    s.posture = posture;
  }
  s.phase += dt * (1.2 + 4.5 * s.motion + 1.5 * s.energy);
  s.t += dt;
  s.x = x; s.y = y; s.z = z; s.yaw = yaw;
  s.vx = vx; s.vy = vy; s.vz = vz;
  return s;
}

const toward = (p, j, to, w) => {
  const a = (p.a[j] ??= [0, 0, 0]);
  for (let i = 0; i < 3; i++) a[i] += ((to[i] ?? 0) - a[i]) * w;
};
const add = (p, j, x, y = 0, z = 0) => { const a = (p.a[j] ??= [0, 0, 0]); a[0] += x; a[1] += y; a[2] += z; };

const LYING = new Set(["supine", "bed", "bedProp", "bedLegUp", "bedLeft", "bedRight", "curledLeft"]);
const CARRY = new Set(["chair", "carry", "sit", "bedSit", "curbSit", "floorSit"]);

/**
 * Add limp motion to a patient pose, in the existing joint frame. out is 0..1 (the
 * existing bodyState "out" level): at 0 the pose is left exactly as it was.
 */
export function limpPose(pose, s, { out = 1, posture = "supine" } = {}) {
  const k = clamp(out);
  if (k <= 0.001) return pose;
  const swing = clamp(s.motion * 0.9 + s.jolt * 0.9);
  const live = clamp(s.energy + s.jolt * 0.4);
  const a = Math.sin(s.phase), b = Math.sin(s.phase * 0.63 + 1.1), c = Math.sin(s.phase * 0.41 + 2.3);
  const lying = LYING.has(posture), carry = CARRY.has(posture) && !lying;

  // Arms hang from the shoulders and swing with a lag; the elbows trail the upper arms.
  const armSwing = 0.20 * swing + 0.08 * live * a;
  toward(pose, "UpperArm_L", [0.10 + armSwing, 0, 0.20 + 0.05 * live * b], k);
  toward(pose, "UpperArm_R", [0.10 - armSwing, 0, -0.20 - 0.05 * live * b], k);
  toward(pose, "LowerArm_L", [0.18 + 0.16 * swing * b + 0.05 * live * c, 0, 0], k);
  toward(pose, "LowerArm_R", [0.18 - 0.16 * swing * b - 0.05 * live * c, 0, 0], k);

  // Head lolls to one side and rolls loosely, a little late behind the torso.
  toward(pose, "Head", [0.24 + 0.12 * live * b, 0.38 + 0.14 * live * c, 0.16 + 0.12 * swing * a], k);

  // Legs follow loosely: when carried or seated the lower legs swing; lying, they sag out.
  for (const [side, sign] of [["L", 1], ["R", -1]]) {
    const lag = sign * (swing * a + 0.4 * live * b);
    if (lying) {
      add(pose, `Thigh_${side}`, 0.05 * live * b, 0, 0.07 * sign * k + 0.03 * lag);
      add(pose, `Shin_${side}`, 0.09 * live * c, 0, 0.02 * lag);
      add(pose, `Foot_${side}`, 0.14 * swing * c * sign, 0, 0.08 * sign);
    } else {
      // Knees follow the carrier loosely, and the feet hang or swing like pendulums.
      add(pose, `Thigh_${side}`, 0.08 * swing * sign * a, 0, 0.05 * sign);
      add(pose, `Shin_${side}`, carry ? 0.16 * swing * b * sign + 0.06 * live * c : 0.10 * swing * sign, 0, 0);
      add(pose, `Foot_${side}`, 0.20 * swing * c * sign, 0, 0.04 * sign);
    }
  }
  return pose;
}
