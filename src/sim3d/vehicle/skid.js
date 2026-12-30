// skid.js: how one tire grips and when it lets go. Pure rules, no engine, shared by the
// raycast vehicle (raycastVehicle.js) and its checks (verifyVehicleDynamics.mjs).
//
// A tire's side force climbs with slip angle, peaks at a small angle, then falls toward a
// sliding value. The peak angle is the usable friction divided by the cornering stiffness
// per unit load: on dry asphalt (mu 0.8, stiffness 10 per rad) it is about 4.6 degrees; on
// an icy road (mu 0.2) less than 1.5 degrees, so an ordinary steering input at speed breaks
// the tire loose. Past the peak the force falls to SLIDE_GRIP of the peak. The tire then
// stays sliding (kinetic friction) until the slip angle comes back under EXIT_X of the peak
// angle, which is what letting off the brake and unwinding the wheel does.
//
// [A] the shape of the falloff; [G] the ratios below. No measured tire curve for this model
// exists, so these are gameplay values chosen to sit near published peak-vs-sliding friction.

export const SLIDE_GRIP = 0.7;   // [G] sliding friction as a share of peak friction
export const ENTER_X = 1.15;     // [G] slip past the peak (x peak angle) that breaks the tire loose
export const EXIT_X = 0.6;       // [G] slip back under the peak (x peak angle) that lets it grip again
export const SLIDE_AT = 2.5;     // [G] x peak angle where the side force has fallen all the way to SLIDE_GRIP
export const MIN_SPEED = 1.5;    // [G] m/s; below this nothing slides

/** A fresh tire's slide state. */
export const createTireSkid = () => ({ sliding: false, ratio: 0, peak: 0 });

/**
 * One physics step for one tire.
 *   alpha      slip angle, rad
 *   mu         peak road friction this step, after damage (mu * grip)
 *   stiffness  cornering stiffness per unit load, 1/rad
 *   speed      forward speed of the wheel contact, m/s
 *   effective  share of peak friction available (the ABS efficiency while braking)
 * Returns { factor, capFactor, sliding, ratio, peak }:
 *   factor     share of the peak side force the tire can still make at this slip angle
 *   capFactor  share of the friction circle left for all forces on this tire
 */
export function stepTireSkid(t, { alpha, mu, stiffness, speed, effective = 1 }) {
  const peak = Math.max(1e-4, (mu * effective) / Math.max(0.1, stiffness)); // slip angle at peak force, rad
  const ratio = Math.abs(alpha) / peak;
  t.peak = peak;
  t.ratio = ratio;
  if (t.sliding) {
    if (ratio < EXIT_X || speed < MIN_SPEED) t.sliding = false;
  } else if (ratio > ENTER_X && speed > MIN_SPEED) {
    t.sliding = true;
  }
  let factor;
  if (t.sliding) factor = SLIDE_GRIP;
  else if (ratio <= 1) factor = 1;
  else factor = 1 - (1 - SLIDE_GRIP) * Math.min(1, (ratio - 1) / (SLIDE_AT - 1));
  return { factor, capFactor: t.sliding ? SLIDE_GRIP : 1, sliding: t.sliding, ratio, peak };
}
