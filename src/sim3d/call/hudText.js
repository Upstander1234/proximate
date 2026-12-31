// hudText.js: small pieces of the 3D HUD and instrument text, kept pure so Node checks can read them.
import { MPH } from "../../world/units.js";

/** Whole miles per hour from a speed in m/s. Stopped shows 0, never negative zero (W018). */
export function mphValue(mps) {
  const n = Math.round((Number(mps) || 0) / MPH);
  return n === 0 ? 0 : n;
}

/** The speed readout, for example "0 mph" (W018). */
export function speedMphText(mps) {
  return `${mphValue(mps)} mph`;
}
