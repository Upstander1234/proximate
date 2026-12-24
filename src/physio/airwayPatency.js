// AIRWAY PATENCY. How open the upper airway is right now, as a continuous
// state recomputed every tick from causes that can also go away again.
//
// What this replaces: pat.airway was a string latch ("clear" | "occluded")
// that pk.js set to "clear" for any procedure carrying airwayFix and never
// unset, so letting go of a jaw thrust, pulling the oral airway back out or
// letting the patient slump left the airway open for the rest of the call, and
// respiratory.js's only consequence was `if (pat.airway !== "clear") vt = 0` —
// the whole breath or none of it. Loss of pharyngeal tone with falling
// consciousness, the single most common airway problem in prehospital care,
// had no mechanism at all.
//
// Reads (all existing engine state):
//   pat.consciousness, pat.sedationDepth, pat.neuromuscularBlock
//       the arousal/tone side. The same three fields the gag reflex is graded
//       on (airwayAttempt.js), so one arousal state governs both: a patient
//       who has lost the reflex that protects the airway has also lost the
//       muscle tone that holds it open.
//   pat.airwayManualRelief, pat.airwayDeviceRelief, pat.airwayBypassed,
//   pat.lateralPosition, pat.lateral
//       what the crew is doing about it. All four are per-tick device
//       accumulators reset and re-derived in pk.js::updateDrugs from the
//       procedures still in effect, exactly as artificialAirway and
//       deviceAirwayObstruction are, which is what makes "only while held"
//       physiological instead of cosmetic.
//   pat.assistedVent, pat.appliedPEEP   positive pressure as a pneumatic splint.
//   pat.airway          the foreign-body/condition channel, unchanged: fbao
//                       still writes it each tick from its own session flag,
//                       and a laryngoscopy still clears it (pk.js).
//   pat.tracheostomy    a surgical airway below the larynx, which excludes the
//                       whole upper airway the same way respiratory.js already
//                       gates upperAirwayObstruction out for it.
//
// Writes:
//   pat.pharyngealTone      0-1, dilator muscle tone (1 = awake and holding
//                           its own airway, 0 = no tone at all)
//   pat.airwayObstruction   0-1 obstructed fraction, 1 = complete. Read by
//                           respiratory.js (airway resistance, and the
//                           complete-obstruction cutoff) and by the 3D scene's
//                           patientSigns.js for snoring.
//
// DELIBERATELY NOT FOLDED IN (the expansion plan's own item 1 suggests it):
// pat.airwayFluid and pat.upperAirwayObstruction keep their own already
// calibrated exponential terms in respiratory.js rather than being summed into
// this one number. They are different lesions (fluid in the lumen, fixed
// extrathoracic swelling) with their own measured coefficients, and merging
// them would both double-count against those calibrations and lose the
// distinction croup and epiglottitis depend on. This field is soft-tissue
// collapse plus the foreign-body channel, and nothing else.

const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));

// Obstruction at or above this is complete: no air moves, spontaneously or
// through a bag. In practice this is the foreign-body channel's end of the
// scale, which is what it is for: soft-tissue collapse alone tops out below it
// (tone lost entirely, nothing relieving it, is 0.85), and a patient that far
// gone is one a bag can still move air into once somebody holds the jaw, which
// is the clinical truth of it.
export const COMPLETE_OBSTRUCTION = 0.95;

// PHARYNGEAL DILATOR TONE LOST, by arousal state. The genioglossus and the
// other pharyngeal dilators are phasically active in the awake patient, and
// the occlusion of sleep is that tone failing rather than an anatomic block
// appearing (Remmers, deGroot, Sauerland & Anch, J Appl Physiol 1978). The
// airway closes at the SOFT PALATE and the EPIGLOTTIS as much as at the tongue
// base (Nandi et al., Br J Anaesth 1991 — the site of obstruction under
// general anaesthesia), which is why a head tilt alone sometimes fails and why
// a nasal airway reaches past what an oral one cannot. Safar, Escarraga &
// Chang (J Appl Physiol 1959) found the airway obstructed in every unconscious
// supine volunteer they measured, and relieved by tilting the head back.
//
// THE VALUES ARE THE LOW EDGE OF EACH OF neuro.js's OWN TIERS, and that is the
// point rather than caution. That classifier calls a patient drowsy above
// sedationDepth 0.25 and unconscious above 0.6, so matching those two numbers
// means tone loss never exceeds sedationDepth itself for a sedated patient:
// the quantity stays continuous and crossing a tier boundary does not step the
// breath. This table and the max() rule below are ported from the 3d.md
// thread's own build of this mechanism (PR 38), which measured the problem:
// the overdose scenario settles four hundredths over the 0.6 boundary, so its
// tier flickers under the classifier's own dwell, and the engine's first
// version of this file turned that flicker into two different tidal volumes.
// [A] A tier reached by something with no continuous driver of its own
// (hypoglycemia, hepatic encephalopathy, a rising ICP) steps once on arrival,
// as every other consumer of pat.consciousness already does.
const TONE_LOSS_BY_CONSCIOUSNESS = {
  awake: 0,
  confused: 0.15,
  drowsy: 0.25,
  unconscious: 0.6,
  coma: 0.8,
};

// Below this much tone lost the pharynx is still open enough that nothing is
// measurably lost, and above it the breath starts paying. Ported with the table
// above, and subtracted rather than rescaled across the range, which was
// measured both ways: rescaling put this engine's own overdose patient at 0.44
// obstructed, past the point where hypoventilation deepens his coma faster than
// he can compensate, and he arrested inside seven minutes with nobody touching
// him. Subtracting puts him at 0.37, hypoventilating hard at PaCO2 80 and SpO2
// 67, which is the patient a crew is actually called to. [A]
const COLLAPSE_FLOOR = 0.15;

// POSITION. Supine is the worst case; the lateral (recovery) position takes
// gravity off the tongue and soft palate, which is half of what it is taught
// for (the other half is drainage, and that belongs to airwayFluid, not here).
// It is not fully protective — a patient deep enough obstructs on their side
// too — so a patient all the way over keeps this fraction of the collapse,
// and anyone part of the way over gets part of the relief.
const LATERAL_COLLAPSE_FACTOR = 0.3;

/**
 * How far onto their side this patient is, 0 flat on the back, 1 fully lateral.
 * Two sources, deliberately: pat.lateral is the continuous posture whoever is
 * staging or moving the body writes (src/call/position.js, the 3D roll), and
 * pat.lateralPosition is the recovery-position PROCEDURE, which is how the 2D
 * game and anything working through the dose record say the same thing. The
 * greater of the two wins, so neither has to know about the other.
 */
function lateralFraction(pat) {
  return clamp(Math.max(pat?.lateral || 0, pat?.lateralPosition || 0));
}

// POSITIVE PRESSURE AS A PNEUMATIC SPLINT. Continuous positive airway pressure
// holds the collapsible pharynx open: that is the mechanism by which CPAP
// treats obstructive sleep apnoea (Sullivan et al., Lancet 1981), at pressures
// in the 5-15 cmH2O range. It is applied here only for pressure that is really
// continuous (pat.appliedPEEP). A BAG is not: its relief comes from the hand
// holding the mask, which is a chin lift, and that is declared on the bvm
// procedure itself with the seal it needs (data/procedures.js, ported from the
// 3d.md thread's build) rather than modeled as pressure here.
const CPAP_SPLINT_MAX = 0.8, CPAP_SPLINT_FULL_CMH2O = 10;

/** True when nothing can move air through this airway at all. */
export function airwayClosed(pat) {
  return (pat?.airwayObstruction || 0) >= COMPLETE_OBSTRUCTION;
}

/**
 * Pharyngeal dilator tone, 1 fully awake and holding its own airway, 0 none at
 * all. Exported because it is the same arousal arc the gag reflex runs on and a
 * caller may want to ask about one without the other.
 *
 * The greatest of the three, not their sum: a patient who is unconscious
 * BECAUSE of a sedative has lost one airway, not two, and neuro.js has already
 * folded sedationDepth into the tier. Blockade is read separately because it
 * abolishes tone in a patient the tier may still call awake.
 */
export function pharyngealTone(pat) {
  const byCons = TONE_LOSS_BY_CONSCIOUSNESS[pat?.consciousness] ?? 0;
  const sed = clamp(pat?.sedationDepth || 0);
  const nmb = clamp(pat?.neuromuscularBlock || 0);
  return clamp(1 - Math.max(byCons, sed, nmb));
}

/**
 * Recompute patency. Called from respiratory.js::updateVentilation, after
 * pk.js has rebuilt this tick's device accumulators and before the mechanics
 * that consume the result. Takes no dt: this is instantaneous state, not an
 * integration — let go of the jaw and the airway closes on the next tick, the
 * same way the obstruction from a badly placed adjunct ends when it comes out.
 */
export function updateAirwayPatency(pat) {
  pat.pharyngealTone = pharyngealTone(pat);

  // A tube through the glottis, a supraglottic airway or a stoma takes the
  // collapsible upper airway out of the conducting path entirely. From there
  // the mechanics belong to artificialAirwayRes/trachObstruction, which
  // respiratory.js already owns.
  if (pat.airwayBypassed > 0.5 || pat.tracheostomy) {
    pat.airwayObstruction = 0;
    return;
  }

  const toneLost = 1 - pat.pharyngealTone;
  const collapseRaw = toneLost <= COLLAPSE_FLOOR ? 0 : toneLost - COLLAPSE_FLOOR;
  const position = 1 - (1 - LATERAL_COLLAPSE_FACTOR) * lateralFraction(pat);

  // What is being done about it. The measures combine as independent fractions
  // of the same obstruction rather than as a maximum or a sum: a head tilt and
  // an oral airway together genuinely leave less obstruction than either does
  // alone (the triple maneuver is additive in exactly this sense), and no
  // combination can relieve more than all of it.
  const splint = Math.min(CPAP_SPLINT_MAX,
    CPAP_SPLINT_MAX * (pat.appliedPEEP || 0) / CPAP_SPLINT_FULL_CMH2O);
  const residual = (1 - clamp(pat.airwayManualRelief || 0)) *
    (1 - clamp(pat.airwayDeviceRelief || 0)) * (1 - clamp(splint));

  // The foreign-body channel is NOT relieved by any of that, and that is the
  // clinical point of it: a jaw thrust, an oral airway and a harder squeeze on
  // the bag all do nothing for an object wedged in the larynx. It takes
  // compressions or the forceps.
  const foreignBody = pat.airway === "occluded" ? 1 : 0;

  pat.airwayObstruction = clamp(Math.max(foreignBody, collapseRaw * position * residual));
}
