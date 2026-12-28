// stairCarry.js: a person walking down a flight behind a stair chair, as pure numbers (no Babylon).
// What it makes: the feet landing on the treads at the pace measured from video, the hips riding the
// pitch line, and the two arms down to the chair's top handle. Where the chair is and what its
// state says (tilt, mode, strain) is stairChair.js; this only shows a body doing the carrying.
//
// Measured from reference video 8LGkQ7jGiSQ (a stair evacuation chair carried down a flight by one
// rescuer, MediaPipe pose track; docs/design/animation_reference/stair_carry.md). The rescuer is
// seen from the front and below with the rider hiding the legs, so the video gives the pace and
// the arms and nothing about the knees or the trunk. Each number says which:
//   pace          0.73 to 0.77 Hz of vertical hip rhythm over two stretches (44 to 46 steps a minute).
//   arms          shoulder-to-wrist over upper-arm-plus-forearm, 0.90 to 0.97 in the image plane
//                 (a lower bound on how straight: an arm straight in space can only read lower).
//   hands         0.94 torso lengths below the shoulders (sd 0.05, 36 to 43 s): at the belt.
//   legs, trunk   not visible. The leg shapes below are what stepping down a tread needs, from the
//                 rig's leg lengths; the upright trunk is a choice.
import { legIK, ANKLE_H, THIGH, LINK } from "./legs.js";
import { emptyPose, basePose, handsTo, SHOULDER, ARM_REACH_M, STAND_HIP } from "./pose.js";

/** Seconds a step takes: the measured 45 steps a minute. */
export const STEP_S = 60 / 45;
/** Arm length over full reach, kept for the whole carry (the measured 0.90 to 0.97, the middle of it). */
export const CARRY_ARM_STRAIGHT = 0.95;
/** How far the hands hang below the shoulders, in torso lengths (measured). */
export const HAND_DROP_TORSO = 0.94;
/** Shoulder joint to the thigh joint in the rig, m (person_a.glb: shoulder at 1.41 above the soles, thigh joint at 0.90). */
export const TORSO_M = SHOULDER[1] + 0.15 + 0.03;   // shoulder above the spine joint, the spine above the hips joint, the hips joint above the thigh joint
/** The spine joint's height above the soles standing (person_a.glb: hips 0.93, spine 0.15 above). */
const SPINE_STANDING = 1.08;
/**
 * The thigh joint's height above the tread it is over. A choice, with a ceiling: the leg that lands
 * lowest (the front foot at the end of its swing) must still reach, and at 0.78 it was 3.6 cm short
 * (0.851 against the 0.815 of thigh plus shin), so the knee of the standing leg is always soft.
 */
export const HIP_ABOVE_TREAD = 0.73;
/** How far the swinging foot clears the line of the nosings, m. A choice: a few centimeters. */
export const FOOT_CLEAR = 0.07;
/** Fraction of a step the swing takes; the rest is both feet down. A choice (no leg view in the video). */
const SWING = 0.8;

const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
const smooth = (x) => x * x * (3 - 2 * x);

/**
 * Where the body is `steps` steps into a flight. Everything is in the flight's frame: `fwd` is
 * meters along the way down measured on the level, `up` is meters above the first tread. Tread k
 * has its middle at fwd (k + 0.5) * run and its top at -k * rise. Step n stands on tread n with one
 * foot while the other goes from tread n-1 to tread n+1, and the feet swap each step.
 * @returns {{ root: {fwd: number, up: number}, L: {fwd, up, pitch}, R: {fwd, up, pitch}, swing: "L"|"R" }}
 */
export function descent(steps, { rise = 0.19, run = 0.25 } = {}) {
  const n = Math.floor(steps), u = steps - n;
  const z = (k) => (k + 0.5) * run, y = (k) => -k * rise;
  const e = smooth(clamp(u / SWING));
  const swing = n % 2 === 0 ? "R" : "L", stance = swing === "L" ? "R" : "L";
  const feet = {};
  feet[stance] = { fwd: z(n), up: y(n), pitch: 0 };
  feet[swing] = {
    fwd: z(n - 1) + (z(n + 1) - z(n - 1)) * e,
    up: y(n - 1) + (y(n + 1) - y(n - 1)) * e + FOOT_CLEAR * Math.sin(Math.PI * e),
    pitch: 0.3 * Math.sin(Math.PI * e) * (1 - e),     // toes down as it leaves, flat as it lands
  };
  // The hips ride the pitch line, which passes through every tread middle.
  const fwd = steps * run;
  return { root: { fwd, up: -rise * (fwd / run - 0.5) }, ...feet, swing };
}

/** The palm's reach beyond the hand joint (the wrist, which is what the video's wrist landmark is): FORE is 0.3 with the palm, the joint 0.26 from the elbow. */
export const PALM_M = 0.04;

/**
 * Where the left wrist sits on the chair's top handle, in the root frame (x left, y up from the pitch
 * line under the hips, z forward): the measured drop below the shoulder, the arm at the measured
 * straightness (shoulder to wrist over upper arm plus forearm to the wrist), the trunk upright.
 * `span` is how far apart the grips are.
 */
export function carryWrist({ span = 0.4, straight = CARRY_ARM_STRAIGHT } = {}) {
  const len = straight * (ARM_REACH_M - PALM_M), drop = HAND_DROP_TORSO * TORSO_M, side = Math.abs(span / 2 - SHOULDER[0]);
  const ahead = Math.sqrt(Math.max(0, len * len - drop * drop - side * side));
  return [span / 2, HIP_ABOVE_TREAD + TORSO_M - drop, ahead];
}

/** The two points the palms go to (what handsTo aims at: the palm, which is a little past the wrist), left then right. */
export function carryHands(opts = {}) {
  const w = carryWrist(opts), s = [SHOULDER[0], HIP_ABOVE_TREAD + TORSO_M, 0];
  const d = [w[0] - s[0], w[1] - s[1], w[2] - s[2]], n = Math.hypot(...d);
  const palm = [w[0] + (PALM_M * d[0]) / n, w[1] + (PALM_M * d[1]) / n, w[2] + (PALM_M * d[2]) / n];
  return [palm, [-palm[0], palm[1], palm[2]]];
}

/**
 * The pose `steps` steps into the flight. `hands`: the two hand points in the root frame (see
 * carryHands), or null for the legs alone. The root is the pitch-line point under the hips, so a
 * caller places the root at `descent().root`.
 */
export function stairCarryPose(steps, { hands = null, rise = 0.19, run = 0.25 } = {}) {
  const d = descent(steps, { rise, run }), p = emptyPose(), hy = HIP_ABOVE_TREAD;
  for (const side of ["L", "R"]) {
    const f = d[side], l = legIK(hy, 0, f.up - d.root.up + ANKLE_H, f.fwd - d.root.fwd);
    p.a[`Thigh_${side}`] = [l.thigh, 0, 0]; p.a[`Shin_${side}`] = [l.shin, 0, 0];
    p.a[`Foot_${side}`] = [f.pitch - (l.thigh + l.shin), 0, 0];
  }
  p.hips[1] = hy - STAND_HIP;
  p.a.Spine = [0, 0, 0]; p.a.Head = [0.1, 0, 0];
  const stand = basePose("stand");
  for (const j of ["UpperArm_L", "UpperArm_R", "LowerArm_L", "LowerArm_R"]) p.a[j] = stand.a[j].slice();
  // handsTo wants the spine frame: heights from the spine joint, which hangs from the lowered hips.
  const spineY = SPINE_STANDING + (hy - STAND_HIP);
  if (hands) handsTo(p, hands.map(([x, y, z]) => [x, y - spineY, z]), 1, 0.01);
  return { pose: p, descent: d };
}

/** Does the leg reach an ankle at (y, z) from a thigh joint at height hy? legIK clamps an out-of-reach target, which hides it. */
export const legReaches = (hy, y, z) => Math.hypot(y - hy, z) <= THIGH + LINK;
