// patientSigns.js: what the patient LOOKS like, worked out from engine fields and nothing else.
// Pure (no Babylon, no DOM), so the rules can be checked in node (scripts/verifyWaking.mjs). The
// scene renders what this returns; it never decides any of it, and nothing here writes physiology.
//
// Every signal is traced to the field it comes from:
//   cyanosis      v.spo2, through the 2D game's own cyan() buckets (util.js) so the eye and the
//                 cyanosis exam cannot disagree about the same patient
//   breathing     v.rr and v.tv (depth against a 0.5 L adult breath)
//   gurgling      pat.airwayFluid, at the same 0.4 the airwayLook exam and the indication list use
//   snoring       SEE THE LIMITATION BELOW
//   sweat         withdrawal and sympathetic tone (sympathetic cholinergic sweating) plus the same
//                 core-temperature sweat drive thermo.js computes
//   pallor        pat.skinDO2, at the same 0.65 the skin exam calls cool and clammy (actions.js)
//   flush         pat.vasodilation, the warm-shock handle the skin exam reads
//   sitUp         consciousness, agitation and withdrawal: a man who wakes up in withdrawal sits up
//   vomits        pat._vomitReserve counted down from its own starting 3 (airwayAttempt.js), so
//                 EVERY episode is seen whatever caused it, with withdrawalEmesis beside it so a
//                 withdrawal vomit can still be told from a gag on an airway adjunct
//
// LIMITATION, stated rather than papered over: snoring is partial pharyngeal obstruction by the
// tongue and soft palate in an obtunded patient, and this engine has no soft-tissue airway-patency
// mechanism to read — pat.airway is a latch only a foreign body sets, which is the open gap A5a and
// A2 already filed. So `snore` here is derived from the obtundation itself and from whether anything
// is actually holding the airway open, which is presentation over real engine state, not a modeled
// resistance. It costs the patient nothing, because nothing in the engine charges for it. Building
// the real mechanism means putting a consciousness-driven term into upperAirwayObstruction, which
// changes the respiratory load of every obtunded patient in the game and belongs in its own batch.

import { cyan } from "../../util.js";
import { TOO_DIM } from "./patientLight.js";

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

/**
 * @param {object} v    published vitals (patient.vitals())
 * @param {object} pat  the engine patient, for the fields vitals() does not publish
 * @param {object} o    airwayHeld: whether a hand or a device is physically holding the airway open
 *                      right now. That is the scene reporting its own hands, not the scene deciding
 *                      physiology — it is the one thing the obtundation-derived snore above needs
 *                      and the one thing the engine cannot answer, because airwayFix is a latch.
 */
export function patientSigns(v = {}, pat = {}, { airwayHeld = false } = {}) {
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
    noise: fluid >= GURGLE_FLUID ? "gurgle" : (!awake && rr > 0 && !airwayHeld) ? "snore" : null,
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

/**
 * One line of what a crew member would say they can see. Used by the scene feed, not by physiology.
 * color: whether there is light enough on the patient to judge it (./patientLight.js). Without it,
 * breathing, noise and what a hand feels still come through, and the line says color does not.
 */
export function signsLine(s, poss = "his", { color = true } = {}) {
  const bits = [];
  if (s.breathing === "none") bits.push("The chest is not moving.");
  else bits.push(`Breathing ${s.rate === "normal" ? "at a steady rate" : s.rate}, ${s.breathing === "normal" ? "ordinary depth" : s.breathing}.`);
  if (s.noise === "gurgle") bits.push("Gurgling with every breath.");
  else if (s.noise === "snore") bits.push("Snoring on the back of the tongue.");
  if (color && s.cyanosis !== "none") bits.push(`${s.cyanosis[0].toUpperCase()}${s.cyanosis.slice(1)} cyanosis at the lips.`);
  if (s.sweat > 0.5) bits.push("Wringing wet.");
  else if (s.pale) bits.push(color ? "Pale and cool." : "Cool to the touch.");
  else if (s.flushed) bits.push(color ? "Warm, almost flushed." : "Warm to the touch.");
  if (!color) bits.push(TOO_DIM);
  if (s.sitUp > 0.6) bits.push(`${poss[0].toUpperCase()}${poss.slice(1)} shoulders are off the floor.`);
  return bits.join(" ");
}
