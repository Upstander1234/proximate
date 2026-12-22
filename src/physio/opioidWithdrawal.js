// opioidWithdrawal.js: what happens to a physically dependent patient when an antagonist takes the
// opioid off the receptor. The engine had every other half of the naloxone story already — the
// competitive Ki shift, real antagonist kinetics, re-narcotization as naloxone clears (pk.js) — but
// nothing anywhere expressed PRECIPITATED WITHDRAWAL, which is the single commonest consequence of
// reversing an overdose in the field and the reason the dose is titrated at all.
//
// MECHANISM, not a flag. Mu-opioid receptors tonically inhibit the noradrenergic neurons of the
// locus coeruleus. In a dependent brain that inhibition is a standing load the cell has adapted to,
// so displacing the agonist leaves the adaptation unopposed and the nucleus fires far above its own
// baseline — the noradrenergic surge IS the withdrawal syndrome, which is why an alpha-2 agonist
// suppresses it.
//   Aghajanian GK. Tolerance of locus coeruleus neurones to morphine and suppression of withdrawal
//     response by clonidine. Nature 1978;276:186-188.
//   Gold MS, Redmond DE, Kleber HD. Clonidine blocks acute opiate-withdrawal symptoms.
//     Lancet 1978;2:599-602.
// The signs that surge produces are the items of the Clinical Opiate Withdrawal Scale (Wesson D,
// Ling W. The Clinical Opiate Withdrawal Scale (COWS). J Psychoactive Drugs 2003;35:253-259):
// restlessness and anxiety, nausea and vomiting, sweating, gooseflesh, lacrimation, yawning,
// pupillary dilation, tachycardia. Three of those are things this engine can already carry, so they
// are what this file drives, each through a field something else already reads:
//   pat.agitation        (neuro.js composes it; benzodiazepine/antipsychotic calm already applies)
//   sympTarget           (cardiovascular.js, the same additive channel laryngoStimulus uses)
//   pupil diameter       (pupils.js, through the same noradrenergic term agitationBurden drives)
//   pat.airwayFluid      (emesis, through airwayAttempt.js's own bounded, finite-reserve episode)
//
// WHY IT DEPENDS ON HOW THE PATIENT WAS TREATED, which is the whole teaching point. Severity rides
// on two independent things: how much of the accustomed receptor occupancy was taken away, and how
// fast. Giving naloxone in small increments titrated to adequate ventilation rather than to full
// arousal is the standard way to reverse an overdose without precipitating withdrawal (Kim HK,
// Nelson LS. Reducing the harm of opioid overdose with the safe use of naloxone. J Med Toxicol
// 2015;11:500-509), and that advice only makes sense because the surge is rate-sensitive, not
// simply occupancy-sensitive. Both halves are read straight off the engine's own pharmacology:
// pat.opioidMiosis is mu effect NET OF the antagonist, recomputed every tick by pk.js, so the
// deficit and the speed of the fall both come out of the real PK rather than from the dose number.
//
// WHAT IS NOT MODELED, stated rather than faked: spontaneous withdrawal (a dependent patient who
// simply has not used today) needs a receptor-adaptation state that outlives a call and this does
// not provide one — withdrawal here only ever follows an opioid actually having been on board in
// this call. Lacrimation, yawning, gooseflesh and diarrhea have no field in this engine to reach.
// Buprenorphine's own precipitated withdrawal (partial agonist displacing a full one) would work
// through the same deficit term, but no buprenorphine exists in the formulary to drive it.

const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));

// Below this the patient never had a meaningful opioid load, so there is nothing to be withdrawn
// from and the fraction below would be dividing by noise.
const REF_FLOOR = 0.05;

// The rate itself is differentiated from a 0.1 s tick, so it is low-passed over a few seconds
// before anything is built on it. Gameplay setting; it only smooths, it does not scale.
const RATE_TAU_S = 10;
// CALIBRATED against the engine's own measured reversals of the `od` patient (mu effect 0.88 on
// arrival), not picked. Measured peak of the smoothed rate above, as a fraction of the accustomed
// occupancy lost per minute: 0.278 for 0.4 mg IV, 0.235 for 4 mg intranasal, 0.134 for 0.1 mg IV,
// 0.071 for 0.04 mg IV. (A single tick of the raw derivative reaches 1.7/min when an IV bolus
// lands, but that is one tick of the antagonist appearing in the central compartment, not a rate
// the receptor sees; the smoothed figure is the one anything may be built on, and measuring the raw
// one first is how this constant was wrong the first time.) FULL_RATE is set just above the fastest
// of them, so a full-reversal IV bolus nearly saturates the surge and a titrated increment reaches
// a quarter of it, which is the ordering the titration advice above exists to produce.
const FULL_RATE = 0.30;
// Onset of precipitated withdrawal after IV naloxone is within a minute or two and it fades over
// the following half hour as the antagonist clears. The surge therefore rises nearly as fast as the
// displacement itself and falls slowly: a short rise constant lets the brief rate spike of an IV
// bolus actually register, where chasing it with a minutes-long constant swallowed it (measured:
// the same 0.4 mg bolus reached a surge of 0.16 with a 1.5 min rise and 0.95 with this one). Both
// are gameplay settings constrained by that onset window, not measured constants.
const SURGE_RISE_MIN = 20 / 60, SURGE_FALL_MIN = 6;
// Once the fall is over, a patient held off their accustomed occupancy stays in withdrawal, but
// less violently than at the moment of displacement. The fraction is a gameplay setting: it sets
// how much of a full-blown precipitated surge a steady, complete block is worth, and it is what
// makes a complete nasal reversal a sustained misery rather than a spike.
const SUSTAIN_FRAC = 0.8;
// Nausea and vomiting. Deliberately a CLOCK rather than a per-tick dice roll, so the same call
// played the same way vomits at the same time and a check can measure it; real emesis is of course
// not deterministic. Threshold and interval are gameplay settings: at half-strength withdrawal the
// first episode comes a little over two minutes in.
const EMESIS_THRESHOLD = 0.35, EMESIS_INTERVAL_MIN = 1.2, EMESIS_SIZE = 0.25;

/**
 * Advance the withdrawal state. Call once per tick, after updateDrugs has recomputed this tick's
 * mu-opioid effect and before anything that reads pat.agitation / pat.opioidWithdrawal.
 * `dt` is in minutes (the engine convention). `vomitEpisode` is injected so this file does not
 * import airwayAttempt.js and airwayAttempt.js does not import this one.
 */
export function updateOpioidWithdrawal(pat, dt, vomitEpisode) {
  if (!pat || !(dt > 0)) return;
  const dep = clamp(pat.opioidDependence || 0);
  const mu = clamp(pat.opioidMiosis || 0);
  // The accustomed occupancy. Receptor adaptation to a chronic agonist does not unwind inside a
  // 15-minute call, so within one call this is frozen at the highest load the patient has carried:
  // it rises when they take more and never falls, which is what makes taking it away a deficit.
  pat._opioidRef = Math.max(pat._opioidRef ?? 0, mu);
  const ref = pat._opioidRef;
  if (!(dep > 0) || !(ref > REF_FLOOR)) {
    pat.opioidWithdrawal = 0;
    pat._wdSurge = 0;
    pat._wdDeficit = 0;
    return;
  }
  const deficit = clamp((ref - mu) / ref);
  const prev = pat._wdDeficit ?? deficit;
  pat._wdDeficit = deficit;
  const raw = Math.max(0, deficit - prev) / dt;
  pat._wdRate = (pat._wdRate ?? 0) + (raw - (pat._wdRate ?? 0)) * (1 - Math.exp(-dt / (RATE_TAU_S / 60)));
  const surgeTarget = clamp(pat._wdRate / FULL_RATE);
  const was = pat._wdSurge ?? 0;
  const tau = surgeTarget > was ? SURGE_RISE_MIN : SURGE_FALL_MIN;
  pat._wdSurge = was + (surgeTarget - was) * (1 - Math.exp(-dt / tau));
  pat.opioidWithdrawal = clamp(dep * Math.max(pat._wdSurge, SUSTAIN_FRAC * deficit));

  if (pat.withdrawalEmesis == null) pat.withdrawalEmesis = 0;
  if (pat.opioidWithdrawal > EMESIS_THRESHOLD) {
    pat._wdEmesisClock = (pat._wdEmesisClock ?? 0) + dt * pat.opioidWithdrawal;
    if (pat._wdEmesisClock >= EMESIS_INTERVAL_MIN) {
      pat._wdEmesisClock = 0;
      if (vomitEpisode?.(pat, EMESIS_SIZE)) pat.withdrawalEmesis += 1;
    }
  } else pat._wdEmesisClock = 0;
}
