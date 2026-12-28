// standIdle.js: a clinician standing by, as pure numbers (no Babylon). What the partner does between jobs
// when they are standing next to the player: stance, hands clasped low in front, breathing, a weight shift
// every so often, and a hand coming out to gesture while they speak. Before this the standing
// partner was basePose("stand"): arms hanging, nothing moving at all.
//
// Measured from reference video kz4I6ERGn2A (an emergency team standing by for a patient, 132 to 145 s, one
// clinician front-on and full length, MediaPipe pose track; docs/design/animation_reference/stand_idle.md).
// The camera was handheld, so only what is relative to the body is read; each number says what it is:
//   hands         wrists 0.21 torso lengths above the hip joints (sd 0.03): low, at the belt. The wrists 0.41 shoulder
//                 widths apart, the elbows bent 106 to 124 degrees and about 0.15 shoulder widths outboard of the shoulders.
//   breath        a peak at 0.32 Hz (19 a minute) in the shoulder line; 0.034 shoulder widths of travel (1.5 cm).
//   weight shift  hips over the ankles: 0.126 shoulder widths (5.7 cm) between p5 and p95, and that was one move in
//                 13 s (about 2 s over) with the hips still for the other 8 s and more. Not a sway.
//   stance        ankles 0.70 shoulder widths apart (about 0.31 m), feet planted the whole time.
// Not measured, and chosen: the trunk upright, the head's attention (below), the gesture while speaking.
import { basePose, handsTo, SHOULDER } from "./pose.js";

/** Breaths a minute, and the shoulder line's rise and fall in meters (0.034 of a 0.45 m shoulder width). */
export const BREATH_PER_MIN = 19, BREATH_M = 0.015;
/** Hip travel between the two stances, meters (the measured 5.7 cm), and how often it goes over (a choice: about every 14 s). */
export const SHIFT_M = 0.057, SHIFT_PERIOD_S = 14;
/** Distance between the ankles, meters (the measured 0.70 shoulder widths on a 0.45 m shoulder width). */
export const STANCE_M = 0.31;
/** Each thigh joint sits 0.088 m off the middle on person_a.glb; the hip joint to the ankle is 0.815 m (legs.js: 0.40 + 0.415). */
const HIP_X = 0.088, LEG_M = 0.815;

const smooth = (x) => x * x * (3 - 2 * x);
const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));

/**
 * Hand points for the clasp, in the spine frame handsTo wants (x left, y up from the spine joint, z forward).
 * Height and gap are measured: the wrists 0.11 m above the hip joints (0.21 of the 0.51 m torso), which are
 * 0.18 m below the spine joint on person_a (0.90 against 1.08), and 0.18 m apart. How far forward follows from
 * the measured elbow bend: 115 degrees (the middle of 106 to 124) on a 0.26 m upper arm and forearm puts the
 * wrist 0.44 m from the shoulder, which with the 0.40 m drop and 0.105 m across leaves 0.15 m forward. The
 * palms are 0.04 m past the wrists and hang 0.02 m lower.
 */
const WRIST_Y = -0.18 + 0.11, WRIST_X = 0.09;
const WRIST_FWD = Math.sqrt((2 * 0.26 * Math.sin((115 / 2) * Math.PI / 180)) ** 2 - (SHOULDER[1] - WRIST_Y) ** 2 - (SHOULDER[0] - WRIST_X) ** 2);
export const CLASP = [[WRIST_X, WRIST_Y - 0.02, WRIST_FWD + 0.04], [-WRIST_X, WRIST_Y - 0.02, WRIST_FWD + 0.04]];

/**
 * The pose `t` seconds into the stand. `speaking` 0..1 brings a hand out to gesture; `look` is
 * [pitch, yaw] of the head toward whoever they are attending to (the caller works out where that is).
 * `arms`: "clasp" (the measured clinician standing by) or "side" (the arms hang as basePose("stand") has them, for a
 * person who is not standing by: the player's own body waiting between steps. Breath, stance and weight shift stay.)
 */
export function standIdle(t, { speaking = 0, look = null, arms = "clasp" } = {}) {
  const p = basePose("stand");
  // The weight shift: the pelvis goes over to one foot and stays, for most of SHIFT_PERIOD_S, then comes back.
  // A smoothstep over about 2 s each way (the measured move), the feet kept where they are by rolling the
  // thighs against the hips' travel, as the bystander does.
  const ph = (t / SHIFT_PERIOD_S) % 1, up = smooth(clamp(ph / 0.15)) - smooth(clamp((ph - 0.5) / 0.15));
  const shift = (up - 0.5) * SHIFT_M;
  // Each leg swings out from its hip so the ankle sits STANCE_M / 2 off the middle whatever the hips do.
  const zL = Math.asin((STANCE_M / 2 - HIP_X - shift) / LEG_M), zR = Math.asin((-STANCE_M / 2 + HIP_X - shift) / LEG_M);
  p.hips[0] = shift;
  p.a.Thigh_L = [0, 0, zL]; p.a.Thigh_R = [0, 0, zR];
  p.a.Foot_L = [0, 0, -zL]; p.a.Foot_R = [0, 0, -zR];
  p.a.Spine = [0, 0, -shift * 0.6];
  // Breath: the shoulder line rises and falls (the rig's `lift` moves both shoulder joints).
  p.lift = (BREATH_M / 2) * Math.sin(2 * Math.PI * (BREATH_PER_MIN / 60) * t);
  // Hands clasped low in front; one comes out to gesture while they speak.
  const [l, r] = CLASP, clasp = arms === "clasp";
  if (clasp) handsTo(p, [l, r], 1, 0.01);
  if (clasp && speaking > 0.001) {
    const w = clamp(speaking);
    handsTo(p, [[0.2 + 0.05 * Math.sin(t * 4.1), 0.06 * Math.sin(t * 5.3), 0.3], r], w, 0.01);   // the rig's L arm (a person's right, seen from the front) out and moving: a choice
    p.a.Head = [0.05 * Math.sin(t * 6) * w, 0, 0];
  }
  // Attention: the head toward whoever they are with.
  if (look) { const h = (p.a.Head ??= [0, 0, 0]); h[0] += look[0]; h[1] += look[1]; }
  return p;
}
