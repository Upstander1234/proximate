// crumple.js: a vehicle's crumple limit and impact share, pure so it can be tuned and
// checked in Node (src/scripts/verifyCrumple.mjs). vehicleModel.js applies the result to
// the body mesh, paint and dust; nothing here changes how the truck drives.
//
// A hit below CRUMPLE.minSpeedMps leaves the body alone. Above it the share rises smoothly
// to 1 at fullSpeedMps. The body can only squash CRUMPLE.maxSquashM in total: repeated
// hits stop at that limit and cause no more deformation.

export const CRUMPLE = {
  minSpeedMps: 2.5,       // [G] slower bumps do not crumple
  fullSpeedMps: 14,       // [G] at this speed an impact has full share
  maxSquashM: 0.55,       // [G] total front-end squash limit
  paintWear: 0.22,        // [G] share of paint scuff at a full impact
  dustMinShare: 0.18,     // [G] lighter hits skip the dust puff
  frontFromZ: 1.0,        // [G] model space, where the front crush section starts
  frontToZ: 3.8,          // [G] model space, front bumper
};

export const createCrumpleState = () => ({ squashM: 0, damage: 0, paint: 0, hits: 0 });

/**
 * Work out one impact against the vehicle's crumple state. Returns null when the hit
 * is too soft or the body is already at its limit; otherwise returns the added amount
 * and mutates state through applyCrumple.
 */
export function crumpleResult(state, impact = {}, tune = CRUMPLE) {
  const speed = Number(impact?.speed);
  if (!(speed > tune.minSpeedMps)) return null;
  const raw = Math.min(1, (speed - tune.minSpeedMps) / Math.max(1e-6, tune.fullSpeedMps - tune.minSpeedMps));
  const share = raw * raw * (3 - 2 * raw);
  const remaining = Math.max(0, tune.maxSquashM - (Number(state?.squashM) || 0));
  if (!(remaining > 1e-4) || share <= 0) return null;
  const squashM = Math.min(remaining, share * tune.maxSquashM);
  const paint = Math.min(1 - (Number(state?.paint) || 0), share * tune.paintWear);
  const damage = Math.min(1, (Number(state?.damage) || 0) + share * 0.35);
  return { share, squashM, paint, damage, dust: share >= tune.dustMinShare };
}

/** Apply one impact to state (from createCrumpleState); returns the result or null. */
export function applyCrumple(state, impact = {}, tune = CRUMPLE) {
  const result = crumpleResult(state, impact, tune);
  if (!result) return null;
  state.squashM = Math.min(tune.maxSquashM, (Number(state.squashM) || 0) + result.squashM);
  state.paint = Math.min(1, (Number(state.paint) || 0) + result.paint);
  state.damage = result.damage;
  state.hits = (Number(state.hits) || 0) + 1;
  return result;
}
