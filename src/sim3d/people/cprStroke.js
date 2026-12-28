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
