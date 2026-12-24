// patientSigns.js: what the patient LOOKS like, worked out from engine fields and nothing else.
// Pure (no Babylon, no DOM), so the rules can be checked in node (scripts/verifyWaking.mjs). The
// scene renders what this returns; it never decides any of it, and nothing here writes physiology.
//
// Every signal is traced to the field it comes from:
//   cyanosis      v.spo2, through the 2D game's own cyan() buckets (util.js) so the eye and the
//                 cyanosis exam cannot disagree about the same patient
//   breathing     v.rr and v.tv (depth against a 0.5 L adult breath)
//   gurgling      pat.airwayFluid, at the same 0.4 the airwayLook exam and the indication list use
//   snoring       pat.airwayObstruction, the engine's own soft-tissue patency
//   sweat         withdrawal and sympathetic tone (sympathetic cholinergic sweating) plus the same
//                 core-temperature sweat drive thermo.js computes
//   pallor        pat.skinDO2, at the same 0.65 the skin exam calls cool and clammy (actions.js)
//   flush         pat.vasodilation, the warm-shock handle the skin exam reads
//   sitUp         consciousness, agitation and withdrawal: a man who wakes up in withdrawal sits up
//   vomits        pat._vomitReserve counted down from its own starting 3 (airwayAttempt.js), so
//                 EVERY episode is seen whatever caused it, with withdrawalEmesis beside it so a
//                 withdrawal vomit can still be told from a gag on an airway adjunct
//
// SNORING is what partial pharyngeal obstruction sounds like, and it is now read off the mechanism
// rather than acted: pat.airwayObstruction (physio/airwayPatency.js) is the obstructed fraction of
// the upper airway, recomputed every tick from dilator tone, position, whatever the crew is holding
// and whatever device is in. The limitation this file used to carry here, that the engine had no
// soft-tissue patency to read and that the noise therefore cost the patient nothing, is gone with
// it: the same number that makes the noise is charging him tidal volume and work of breathing in
// respiratory.js. Air has to be moving to make the sound, so a patient who has stopped breathing,
// or whose airway is shut completely, is silent.

import { cyan } from "../../util.js";

const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));

// A 0.5 L breath is the adult reference the chest excursion is already scaled against
// (patientRuntime.js). Half of it is a shallow breath you can see is not moving air.
const SHALLOW_L = 0.25, DEEP_L = 0.65;
// Rate words: a resting adult breathes 12 to 20 (pose.js's own cut points).
const SLOW_RR = 10, FAST_RR = 20;
// Fluid you can hear, the same bar actions.js's airwayLook and indications.js both use.
const GURGLE_FLUID = 0.4;
// Cutaneous perfusion the skin exam calls cool and clammy (actions.js, measured against a healthy
// resting 0.75-0.86 and a compensating bleed's 0.44).
const PALE_DO2 = 0.65;
// Vasodilation the skin exam calls warm and flushed (actions.js).
const FLUSH_VASO = 0.15;
// Obstruction you can hear. Snoring is air moving past a partly collapsed pharynx, so it starts
// well below the obstruction that threatens the patient. 0.15 is read off the engine's own measured
// range (verifyAirwayPatency.mjs): an unsupported obtunded patient sits at 0.3 to 0.64 and snores, a
// head tilt leaves 0.12 and a jaw thrust 0.06, so the noise stops when somebody opens the airway and
// not before.
const SNORE_OBSTRUCTION = 0.15;

/**
 * @param {object} v    published vitals (patient.vitals())
 * @param {object} pat  the engine patient, for the fields vitals() does not publish
 */
export function patientSigns(v = {}, pat = {}) {
  const cons = v._cons ?? pat.consciousness ?? "awake";
  const awake = cons === "awake";
  const out = cons !== "awake" && cons !== "drowsy" && cons !== "confused";
  const rr = Math.max(0, v.rr ?? 0);
  const tv = Math.max(0, v.tv ?? 0);
  const fluid = pat.airwayFluid ?? 0;
  const wd = clamp(pat.opioidWithdrawal ?? 0);

  // Sympathetic cholinergic sweating: the withdrawal surge first, then whatever sympathetic excess
  // the patient carries anyway, then the thermoregulatory drive thermo.js works from.
  const symp = Math.max(0, (pat.sympathetic ?? 0.3) - 0.3) / 0.7;
  const thermal = clamp(((pat.coreTemp ?? 37) - 37) / 2);
  const sweat = clamp(Math.max(wd, symp * 0.8, thermal) * clamp(pat.sweatCapacity ?? 1));

  // Sitting up. A patient who is awake is off the floor on his own; agitation and withdrawal get
  // him up faster and further. Nothing here moves him: the pose blends toward it (pose.js).
  const sitUp = awake ? clamp(0.45 + 0.55 * Math.max(clamp(v.agitation ?? pat.agitation ?? 0), wd))
    : cons === "confused" ? 0.25 * clamp(pat.agitation ?? 0) : 0;

  return {
    cons, awake, out,
    cyanosis: cyan(v.spo2 ?? 98),
    rr,
    // What the chest shows: nothing, a breath too small to move air, an ordinary one, a big one.
    breathing: rr <= 0 ? "none" : tv < SHALLOW_L ? "shallow" : tv > DEEP_L ? "deep" : "normal",
    rate: rr <= 0 ? "none" : rr < SLOW_RR ? "slow" : rr > FAST_RR ? "fast" : "normal",
    // Fluid wins: a gurgling airway is the louder and the more urgent of the two noises.
    noise: fluid >= GURGLE_FLUID ? "gurgle"
      : (rr > 0 && tv > 0 && (pat.airwayObstruction ?? 0) >= SNORE_OBSTRUCTION) ? "snore" : null,
    sweat,
    pale: (pat.skinDO2 ?? 1) < PALE_DO2,
    flushed: (pat.vasodilation ?? 0) > FLUSH_VASO,
    sitUp,
    // Episodes so far. airwayAttempt.js's stomach starts at 3 and only ever counts down, through
    // whichever mechanism emptied it; withdrawalEmesis is the share of that this file's own
    // withdrawal caused.
    vomits: Math.max(0, 3 - (pat._vomitReserve ?? 3)),
    withdrawalEmesis: pat.withdrawalEmesis ?? 0,
    withdrawal: wd,
    agitation: clamp(v.agitation ?? pat.agitation ?? 0),
  };
}

/** One line of what a crew member would say they can see. Used by the scene feed, not by physiology. */
export function signsLine(s, poss = "his") {
  const bits = [];
  if (s.breathing === "none") bits.push("The chest is not moving.");
  else bits.push(`Breathing ${s.rate === "normal" ? "at a steady rate" : s.rate}, ${s.breathing === "normal" ? "ordinary depth" : s.breathing}.`);
  if (s.noise === "gurgle") bits.push("Gurgling with every breath.");
  else if (s.noise === "snore") bits.push("Snoring on the back of the tongue.");
  if (s.cyanosis !== "none") bits.push(`${s.cyanosis[0].toUpperCase()}${s.cyanosis.slice(1)} cyanosis at the lips.`);
  if (s.sweat > 0.5) bits.push("Wringing wet.");
  else if (s.pale) bits.push("Pale and cool.");
  else if (s.flushed) bits.push("Warm, almost flushed.");
  if (s.sitUp > 0.6) bits.push(`${poss[0].toUpperCase()}${poss.slice(1)} shoulders are off the floor.`);
  return bits.join(" ");
}
