// Air that goes into the stomach instead of the chest.
//
// Over-ventilating an unprotected airway forces gas past the lower esophageal
// sphincter into the stomach. The study bank in this same game teaches it
// ("excessive ventilation can force air into the stomach"), and nothing in the
// engine modeled it: a rescuer could squeeze a bag as hard and as fast as they
// liked and the only cost was the volume that did not arrive.
//
// The esophagus is a second route out of the bag, parallel to the mask leak:
// what drives it is the peak pressure against the sphincter, not the volume the
// chest refused, which is why a supraglottic airway (lower resistance, so the
// chest takes nearly the whole squeeze) still insufflates when bagged hard.
//
// It also gives the `seal` field on the two advanced airways a reader.
// `procedures.js` has declared it since those airways were written (sga 0.7,
// ett 1.0) and nothing anywhere read it, which is the decorative-field defect
// CLAUDE.md forbids, in its declared-but-never-written direction.
//
// Reads  (all produced elsewhere, none recomputed here):
//   pat.inflationPressure   cmH2O peak at the airway, elastic + resistive (respiratory.js)
//   pat.airwaySeal          0-1, how well the airway in place closes the esophagus (pk.js)
//   pat.rhythm              a non-perfusing rhythm drops sphincter tone
// Writes:
//   pat.gastricVolume            L of air in the stomach
//   pat.gastricComplianceFactor  0-1 multiplier on chest compliance (respiratory.js reads it)
//   pat.airwayFluid              through airwayAttempt.js's own finite emesis path
import { vomitEpisode } from "./airwayAttempt.js";

// The sphincter opens at roughly 20 cmH2O in a patient with tone, and far
// lower once that tone is gone: ~5 cmH2O has been measured in cardiac arrest
// (Bowman et al., Ann Emerg Med 1995), which is why arrest is the setting where
// insufflation is both easiest and most harmful.
const LES_AWAKE = 20;          // cmH2O
const LES_ARREST = 5;          // cmH2O
const NON_PERFUSING = new Set(["asystole", "pea", "vf", "vt", "torsades"]);
// Gas into the stomach, L/min, with the sphincter fully open. Mask ventilation
// in arrest has been reported putting roughly this much air into the stomach
// per minute at high pressures, which is the figure this is aimed at; the
// esophagus is a separate route from the mask leak, not a share of it, so the
// volume the chest refused does not gate it. [A]
const GASTRIC_FLOW = 0.9;      // L/min
// How far above the opening pressure counts as fully open. [A]
const OPEN_SPAN = 10;          // cmH2O
// A stomach this full splints the diaphragm as much as it is going to. [A],
// sized so a litre of air, the volume a few hard squeezes put in, costs about
// a fifth of the chest's compliance.
const SPLINT_AT = 2.5;         // L
const SPLINT_MAX = 0.5;        // worst case, as a fraction of compliance lost
// Regurgitation becomes likely once the stomach is frankly distended.
// Regurgitation during bag-mask resuscitation is reported in roughly a fifth
// to a third of arrests, which is what these are aimed at. MEASURED on a ten
// minute bag-and-mask arrest, twenty runs: something comes up in 6 of 20, mean
// stomach 1.4 L. With a tube in, 0 of 20. A first pass at 0.35 a minute gave
// 12 of 20, which is too many.
const REGURG_AT = 1.0;         // L
const REGURG_FULL = 0.5;       // L above REGURG_AT at which the chance maxes [A]
const REGURG_PER_MIN = 0.12;   // chance per minute at full distension [A]
// Gas leaves slowly: some is belched, some absorbed. No field tool empties a
// stomach in this game, so there is nothing faster.
const VENT_TAU = 20;           // minutes

export function updateGastric(pat, dt) {
  if (!pat) return;
  if (pat.gastricVolume == null) pat.gastricVolume = 0;

  const seal = Math.max(0, Math.min(1, pat.airwaySeal ?? 0));
  const arrest = NON_PERFUSING.has(pat.rhythm);
  const lesOpen = arrest ? LES_ARREST : LES_AWAKE;
  const press = pat.inflationPressure || 0;
  // Nothing enters below the opening pressure, and a cuffed tube closes the
  // route whatever the pressure.
  const open = Math.max(0, Math.min(1, (press - lesOpen) / OPEN_SPAN)) * (1 - seal);
  const inflow = GASTRIC_FLOW * open;

  const vented = pat.gastricVolume * (1 - Math.exp(-dt / VENT_TAU));
  pat.gastricVolume = Math.max(0, pat.gastricVolume + inflow * dt - vented);

  // A distended stomach pushes the diaphragm up and stiffens the chest.
  pat.gastricComplianceFactor = 1 - SPLINT_MAX * Math.min(1, pat.gastricVolume / SPLINT_AT);

  // And it comes back up. The emesis itself is airwayAttempt.js's, so the
  // stomach cannot produce more than the patient has in it.
  if (pat.gastricVolume > REGURG_AT) {
    const over = Math.min(1, (pat.gastricVolume - REGURG_AT) / REGURG_FULL);
    if (Math.random() < REGURG_PER_MIN * over * dt) {
      if (vomitEpisode(pat, 0.3)) pat.gastricVolume = Math.max(0, pat.gastricVolume - 0.4);
    }
  }
}
