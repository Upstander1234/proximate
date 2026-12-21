// biases.js: how a device's reading differs from the true engine value, from physical placement and
// the device's own error (proposal 7.3). Pure functions: nothing here reads or writes patient state,
// it only shapes what a device REPORTS. Each entry is tagged:
//   [E] evidence: a published number or physics, cited
//   [A] approximation: a simplified real process, stating what is simplified
//   [G] gameplay: a concession, stating why
// Debrief and in-game text must never present an [A] or [G] entry as clinical fact.

/**
 * Blood pressure measured with the cuff at a different height from the heart. [E] Physics: a blood
 * column of density 1.05 g/cm^3 exerts rho*g*h = 1050 * 9.81 * 0.01 Pa = 103 Pa = 0.77 mmHg per cm.
 * Direction matches Pickering et al., Circulation 2005;111:697 (arm below the right atrium reads
 * high, above it reads low). Positive cmBelowHeart means the cuff is below heart level.
 */
export const MMHG_PER_CM = (1050 * 9.81 * 0.01) / 133.322;
export const hydrostaticOffsetMmHg = (cmBelowHeart) => MMHG_PER_CM * cmBelowHeart;

/**
 * Cuff bladder against the arm. AHA (Pickering 2005, Table 3): the bladder should encircle at least
 * 80% of the arm and its width be about 40% of the circumference; small adult 12 x 22 cm for arms of
 * 22-26 cm, adult 16 x 30 cm for 27-34 cm, large adult 16 x 36 cm for 35-44 cm. [E]
 * The DIRECTION of the error is evidence (too small reads high, Pickering: "the commonest mistake is
 * to use a cuff that is too small, which will result in an overestimation"). The MAGNITUDE has no
 * single published anchor that was found: SLOPE_MMHG_PER_UNDER is [A], a linear reading of that
 * direction, 0 at an adequate bladder, 10 mmHg at one covering half the arm.
 */
export const CUFFS = { small: { w: 12, l: 22 }, adult: { w: 16, l: 30 }, large: { w: 16, l: 36 } };
export const SLOPE_MMHG_PER_UNDER = 10 / 0.3;   // [A] no anchor
export function cuffFits(armCircumferenceCm, cuff) {
  const c = CUFFS[cuff];
  return c ? c.l >= 0.8 * armCircumferenceCm : false;
}
/** Overestimate (mmHg, >= 0) for a cuff whose bladder covers less than 80% of the arm. Oversize is not modeled. */
export function cuffSizeBiasMmHg(armCircumferenceCm, cuff) {
  const c = CUFFS[cuff];
  if (!c) return 0;
  const covered = c.l / armCircumferenceCm;
  return Math.max(0, 0.8 - covered) * SLOPE_MMHG_PER_UNDER;
}

/**
 * Pulse oximeter error. [E] Accuracy is quoted as Arms, the root-mean-square difference from arterial
 * co-oximetry over 70-100% SaO2; FDA states that recently cleared devices are typically within 2 to 3%
 * (FDA, pulse oximeter performance discussion paper; ISO 80601-2-61). We take Arms 2.0 as a standard
 * deviation. A real device does not redraw this every second: the error belongs to the sensor, the
 * finger and the contact, so one value is drawn per attachment. Skin-pigmentation bias (oximeters
 * overestimate SaO2 on darker skin, documented by the FDA) is real and is NOT modeled here: [A], left out
 * until there is a skin-tone state on the patient to key it to.
 */
export const OXIMETER_ARMS = 2.0;
export function oximeterOffset(rng) {
  // Box-Muller from two uniform draws, clipped at two standard deviations.
  const u = Math.max(1e-9, rng()), v = rng();
  const z = Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  return Math.max(-2, Math.min(2, z)) * OXIMETER_ARMS;
}
export const oximeterReading = (trueSat, offset) => Math.max(0, Math.min(100, Math.round(trueSat + offset)));
