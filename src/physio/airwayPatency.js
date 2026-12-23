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
// through a bag. Not 1.0 exactly, because a near-total collapse is clinically
// a closed airway and the model should not need a perfectly saturated input to
// say so.
export const COMPLETE_OBSTRUCTION = 0.95;

// Pharyngeal dilator tone by arousal state. The genioglossus and the other
// pharyngeal dilators are phasically active in the awake patient and that
// activity falls with the level of consciousness; the airway closes at the
// SOFT PALATE and the EPIGLOTTIS rather than simply "the tongue falling back"
// (Nandi et al., Br J Anaesth 1991 — the site of obstruction under general
// anaesthesia), which is why a head tilt alone sometimes fails and why a nasal
// airway reaches past what an oral one cannot.
//
// The engine's consciousness is still a discrete string (a continuous arousal
// score is on the queue, and both this and the gag reflex want it), so these
// are the five states it has. "confused" sits with awake deliberately: a
// confused patient is still protecting their own airway.
const AROUSAL_TONE = { awake: 1, confused: 0.9, drowsy: 0.65, unconscious: 0.25, coma: 0.05 };

// Tone at or above this holds the airway open unaided. Below it, obstruction
// rises in proportion to how far short the patient falls. Identified from the
// classic observation rather than chosen: Safar, Escarraga & Chang (J Appl
// Physiol 1959) found upper-airway obstruction to be the rule, not the
// exception, in the unconscious supine adult, and relieved by the triple
// airway maneuver. With the table above, the threshold places an unconscious
// patient at 0.64 obstructed (partial, snoring, hypoventilating — the state
// that answers to a jaw thrust), a comatose one at 0.93 (all but closed), and
// a drowsy one at 0.07 (audible, costing almost nothing), while an awake
// patient is untouched.
const TONE_FLOOR = 0.7;

// Sedation on top of arousal. Anaesthetic and benzodiazepine depression of
// pharyngeal dilator activity is partly independent of the level of
// consciousness it produces — the dilators are depressed at doses that leave
// the patient rousable, which is why procedural sedation obstructs airways.
// Half weight, because neuro.js already routes most of sedationDepth into
// pat.consciousness and that share is counted in the table above; this is the
// residual direct muscle effect, not a second copy of the arousal effect.
const SEDATION_TONE_WEIGHT = 0.5;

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
// in the 5-15 cmH2O range. A bag squeeze is the same pressure applied
// intermittently, between breaths of nothing, so it splints the airway while
// it is being delivered and not between squeezes: real, partial, and the
// reason bagging a patient whose airway nobody has opened half works instead
// of not working at all.
//
// And only the pressure that reaches the airway splints it. A mask held off
// the face vents the squeeze to the room, which is why the splint is scaled by
// the breath actually being delivered (pat.assistedVent.vt already carries the
// seal and squeeze quality, pk.js) against this patient's own resting breath.
// A well-sealed mask on an adult delivers about vtBase and splints fully; a
// mask leaking most of the squeeze splints about as little as it ventilates.
const BAG_SPLINT = 0.5;
const CPAP_SPLINT_MAX = 0.8, CPAP_SPLINT_FULL_CMH2O = 10;

/** True when nothing can move air through this airway at all. */
export function airwayClosed(pat) {
  return (pat?.airwayObstruction || 0) >= COMPLETE_OBSTRUCTION;
}

/**
 * Pharyngeal dilator tone, 0-1. Exported because it is the same arousal arc
 * the gag reflex runs on and a caller may want to ask about one without the
 * other.
 */
export function pharyngealTone(pat) {
  const arousal = AROUSAL_TONE[pat?.consciousness] ?? 1;
  const sed = clamp(pat?.sedationDepth || 0);
  const nmb = clamp(pat?.neuromuscularBlock || 0);
  return clamp(arousal * (1 - SEDATION_TONE_WEIGHT * sed) * (1 - nmb));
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

  const collapseRaw = clamp((TONE_FLOOR - pat.pharyngealTone) / TONE_FLOOR);
  const position = 1 - (1 - LATERAL_COLLAPSE_FACTOR) * lateralFraction(pat);

  // What is being done about it. The measures combine as independent fractions
  // of the same obstruction rather than as a maximum or a sum: a head tilt and
  // an oral airway together genuinely leave less obstruction than either does
  // alone (the triple maneuver is additive in exactly this sense), and no
  // combination can relieve more than all of it.
  const peepSplint = Math.min(CPAP_SPLINT_MAX,
    CPAP_SPLINT_MAX * (pat.appliedPEEP || 0) / CPAP_SPLINT_FULL_CMH2O);
  const bagSplint = pat.assistedVent
    ? BAG_SPLINT * clamp((pat.assistedVent.vt || 0) / Math.max(0.05, pat.vtBase ?? 0.5))
    : 0;
  const splint = Math.max(peepSplint, bagSplint);
  const residual = (1 - clamp(pat.airwayManualRelief || 0)) *
    (1 - clamp(pat.airwayDeviceRelief || 0)) * (1 - clamp(splint));

  // The foreign-body channel is NOT relieved by any of that, and that is the
  // clinical point of it: a jaw thrust, an oral airway and a harder squeeze on
  // the bag all do nothing for an object wedged in the larynx. It takes
  // compressions or the forceps.
  const foreignBody = pat.airway === "occluded" ? 1 : 0;

  pat.airwayObstruction = clamp(Math.max(foreignBody, collapseRaw * position * residual));
}
