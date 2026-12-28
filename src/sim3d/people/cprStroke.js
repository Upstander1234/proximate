// cprStroke.js: the pure half of a compressor's hands. No Babylon, so node can check it
// (src/scripts/verifyPeoplePose.mjs). Animation reads the task and writes nothing to physiology:
// what compressions do to the patient is pk.js's cprActive, driven by the crew "cpr" task.

/** Compressions per minute. The 2020 AHA adult guideline asks for 100 to 120; the reference
 *  simulation (video IxbzPYRgx10, about 9:00 to 9:15 and 9:20 to 9:35, frame-difference of the
 *  compressor's torso at 30 fps) measured about 104 to 124 per minute, so 110 sits in both. */
export const CPR_RATE_PER_MIN = 110;
/** Compression depth, m. AHA adult: at least 5 cm and no more than 6 cm. The midpoint. */
export const CPR_DEPTH_M = 0.055;
/** Fraction of each cycle spent going down. Real compressions are about half down, half
 *  recoil (the AHA asks for a 50 percent duty cycle). */
export const CPR_DOWN_FRACTION = 0.5;
/** How straight the compressor's arms are: shoulder-to-wrist distance over upper arm plus forearm.
 *  Read from the reference simulation (video IxbzPYRgx10, 9:01 to 9:09, MediaPipe pose landmarks,
 *  image plane, 17 compressions): 0.991 left and 0.994 right, elbows near locked (interior angle
 *  168 to 173 degrees). docs/design/animation_reference/cpr.md has the rest of the measurement. */
export const CPR_ARM_STRAIGHT = 0.992;
/** Where the compressor kneels, m from the patient's midline to the hips, and how far the legs'
 *  lunge is swung toward the patient's feet, rad (partnerMover's KNEEL_TURN is 0.9 for other work).
 *  The reference compressor's shoulders are within 3 degrees of directly over the wrists, so the
 *  shoulders have to come over the hands: the rig's arms reach 0.555 m locked, which at the
 *  settled hip height puts the shoulders 0.05 m behind the hands at 0.42 m and 0.19 m behind at the
 *  usual 0.55. The lead knee must stay clear of the patient (it is 0.25 m from the midline at 0.55
 *  and 0.9), and off minus 0.48 cos(turn) is where it lands, so closer hips need a bigger swing:
 *  0.42 and 1.2 put it at 0.25 m. Both are choices; the anchors are those two numbers. */
export const CPR_KNEEL_OFF_M = 0.42;
export const CPR_KNEEL_TURN = 1.2;
/** The trunk's lean cap while the arms are locked, rad. The rig's arms are short for the settled
 *  kneel, so the bottom of a 5.5 cm push needs about 1.28 rad (73 degrees from upright). */
export const CPR_MAX_LEAN = 1.4;

/**
 * How far the compressor's hands are pushed below the chest's resting height, m, at time t seconds
 * from the first compression: 0 at full recoil, CPR_DEPTH_M at the bottom of the stroke. The
 * waveform (a raised cosine on each half) is an animation choice; the reference shows a smooth,
 * roughly symmetric push and release with no hold at the bottom.
 */
export function cprPush(t, ratePerMin = CPR_RATE_PER_MIN, depth = CPR_DEPTH_M) {
  const period = 60 / ratePerMin, x = (((t % period) + period) % period) / period;
  const f = CPR_DOWN_FRACTION;
  const k = x < f ? x / f : 1 - (x - f) / (1 - f);     // 0..1 going down, then 1..0 coming up
  return depth * (0.5 - 0.5 * Math.cos(Math.PI * k));
}
