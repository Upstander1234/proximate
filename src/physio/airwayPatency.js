// THE PHARYNX AS A COLLAPSIBLE TUBE.
//
// `pat.airway` is a string with two values, "clear" and "occluded", and until
// now it was the engine's whole representation of an upper airway. Only one
// condition ever set it to "occluded" (fbao, a foreign body, which re-derives
// it every tick from its own `s.cleared`), so for every other patient in the
// library it read "clear" from the constructor and stayed there. Nine
// procedures carry `airwayFix: 1` and set it clear again, which for anybody
// but a choking patient was setting clear what was already clear. The engine
// therefore had NO representation of the commonest airway problem in
// prehospital care: an unresponsive patient whose tongue has fallen against
// the posterior pharyngeal wall. Head tilt, jaw thrust and an oropharyngeal
// airway each cost the player time and bought them nothing measurable.
//
// WHY IT COLLAPSES. The pharynx has no cartilage. It is held open by the
// active tone of its own dilator muscles, genioglossus chief among them, and
// when that tone goes the tongue and soft palate fall back against the
// posterior wall. Remmers, deGroot, Sauerland & Anch (J Appl Physiol
// 1978;44:931-938) showed the occlusion of sleep is that dilator tone
// failing, not an anatomic block appearing. Safar, Escarraga & Chang (J Appl
// Physiol 1959;14:760-764) measured it directly in unconscious, curarized
// volunteers and found the airway obstructed in every one of them supine, and
// that backward tilt of the head relieved it: that paper is where the head
// tilt comes from. Paralysis abolishes the tone completely, which is why a
// paralyzed patient's airway has to be held.
//
// WHY EFFORT DOES NOT RESCUE IT, and why this is not another resistance term.
// A collapsible segment behaves as a Starling resistor: past its critical
// closing pressure the flow through it is set by the pressure upstream of the
// collapse and is INDEPENDENT of how hard the patient pulls downstream (Gold &
// Schwartz, Chest 1996;110:1077-1088). Pulling harder narrows it further. That
// is the opposite of bronchospasm, a fixed narrowing where more effort does
// move more air, and it is why this is modeled as a ceiling on the breath that
// arrives rather than as a multiplier on `Rairway` beside `effectiveBroncho`
// and `upperAirwayObstruction`. It also sidesteps a real documented limitation
// of this engine (3d.md A5f): for a resistance-only load the `loadIndex ^
// 0.32` effort term and the `R / Ti` denominator very nearly cancel, so a
// spontaneously breathing patient barely pays for added resistance. A
// collapsed pharynx has to cost them the breath, and a resistance term here
// would not have.
//
// IT IS THE SAME REASON THE RECOVERY POSITION WORKS. `call/position.js` already
// drains fluid out of the airway by gravity. The second thing lying on your
// side does is carry the tongue forward off the posterior wall, and that is
// this term, through `lateralRelief` below.

// Pharyngeal dilator tone lost, as a FLOOR under each of the engine's own
// consciousness tiers. The tiers are not invented here: neuro.js's classifier
// already composes every cause this engine has (perfusion, brain injury,
// hypoglycemia, hepatic and uremic encephalopathy, sedation), so reading its
// verdict means a hypoglycemic patient and a head-injured one both lose their
// airway without either condition needing to know this mechanism exists.
//
// THE VALUES ARE THE LOW EDGE OF EACH TIER'S OWN BAND, not the middle of it,
// and that is the whole point rather than conservatism. neuro.js calls a
// patient drowsy above sedationDepth 0.25 and unconscious above 0.6; setting
// the floors to those same two numbers means that for a sedated patient the
// floor never exceeds sedationDepth itself, so tone loss IS sedationDepth, a
// continuous quantity, and crossing a tier boundary does not step it.
//
// That was measured, not reasoned: the overdose scenario settles at
// sedationDepth 0.620, four hundredths over neuro.js's 0.6 boundary, so its
// tier flickers between drowsy and unconscious under that classifier's own
// half-minute dwell. With a drowsy floor of 0.45 and an unconscious floor of
// 0.9, identical patients measured 0.62 and 0.90 of tone lost depending only
// on which side of the dwell the sample landed, and that 0.28 step reached the
// tidal volume. A mechanism that turns a classifier's hysteresis into a
// different breath is the flaky-assertion problem moved into the engine.
//
// [A] The remaining steps are calibrations. A tier reached by something with no
// continuous driver in this engine (hypoglycemia, hepatic encephalopathy, a
// rising ICP) steps once on arrival, which is how every other consumer of
// pat.consciousness already behaves.
export const TONE_BY_CONSCIOUSNESS = {
  awake: 0,
  confused: 0.15,
  drowsy: 0.25,
  unconscious: 0.6,
  coma: 0.8,
};

// WHERE THE RELIEF NUMBERS LIVE. Each maneuver and device declares its own
// relief fraction as its `airwayFix` in data/procedures.js, which is where the
// reasoning for each value is written and where pk.js reads it; they are
// deliberately NOT duplicated here as constants, because a second copy is a
// number that can disagree with the one the engine actually uses. The only one
// kept here is the lateral position, because in 3D the body is rolled by hand
// and there is no dose behind it.
// [A] Lateral is the weakest of them and deliberately so: ILCOR's own review
// of the recovery position (CoSTR FA 517) rests on very low certainty
// evidence, and Adnet's 205 poisoned comatose patients found no difference in
// pulmonary infiltrates between left lateral, right lateral and supine. It
// helps, it is not a held airway, and a patient who needs a jaw thrust still
// needs one on their side.
export const LATERAL_RELIEF = 0.55;

// Below this the pharynx is open enough that nothing is measurably lost. Above
// it the breath starts paying. [A]
export const COLLAPSE_FLOOR = 0.15;

/** Fraction of pharyngeal dilator tone lost, 0 fully awake to 1 none at all. */
export function pharyngealToneLoss({ consciousness, sedationDepth = 0, neuromuscularBlock = 0 } = {}) {
  const byCons = TONE_BY_CONSCIOUSNESS[consciousness] ?? 0;
  // Highest wins rather than a sum: a patient who is unconscious BECAUSE of a
  // sedative has lost one airway, not two, and neuro.js has already folded
  // sedationDepth into the tier. Blockade is read separately because it
  // abolishes tone in a patient the tier may still call awake.
  return clamp01(Math.max(byCons, sedationDepth, neuromuscularBlock));
}

/** Fraction of lateral relief earned by being this far onto their side. */
export function lateralRelief(lateral) {
  return clamp01(Math.max(0, lateral || 0)) * LATERAL_RELIEF;
}

/**
 * How much of the pharynx is shut, 0 open to 1 closed.
 * `opening` is the best relief in place from a hand, a device or a tube;
 * `lateral` is how far over the body is lying.
 */
export function positionalObstruction({ toneLoss = 0, opening = 0, lateral = 0 } = {}) {
  // Best relief, not the sum of them. A jaw thrust held while an OPA is in is
  // one open airway; the second does not open it further.
  const relief = Math.max(clamp01(opening), lateralRelief(lateral));
  const collapse = clamp01(toneLoss) * (1 - relief);
  return collapse <= COLLAPSE_FLOOR ? 0 : collapse - COLLAPSE_FLOOR;
}

/** Fraction of a breath that still gets through, 0 to 1. */
export function airwayFlowFraction(obstruction) {
  return 1 - clamp01(obstruction);
}

function clamp01(x) {
  return Math.max(0, Math.min(1, x || 0));
}
