// position.js: which way up the patient is lying, and what that does to the airway. No renderer and
// no Babylon, so src/scripts/verifyPosition.mjs measures all of it under node.
//
// What was wrong before. pat.airwayFluid (patient.js, 0-1) is the engine's pool of vomit, blood,
// secretions and pulmonary oedema froth sitting in the upper airway. Eight places put fluid INTO
// it (six conditions, severe oedema in respiratory.js, and emesis in airwayAttempt.js) and exactly
// one place took any out: a suction pass, in pk.js. Gravity did nothing. A patient who vomited and
// was left on their back held that pool at the same level for the rest of the call unless someone
// suctioned them, and a patient rolled onto their side drained no better than one left flat, which
// is the entire physical reason the recovery position is taught at all.
//
// So the position is the mechanism here, not the pose. Rolling someone is a treatment because the
// mouth ends up below the pharynx and what is in the pharynx can leave.
//
// WHAT THE EVIDENCE DOES AND DOES NOT SAY. ILCOR's own CoSTR on the recovery position (FA 517,
// costr.ilcor.org/document/fa-517-recovery-position) is a WEAK recommendation on VERY LOW certainty
// evidence, and its own included studies are not the clean win the teaching implies. Adnet 1999,
// 205 poisoned comatose patients, found "no significant difference between left lateral decubitus,
// right lateral decubitus, and supine groups" for pulmonary infiltrates. Wagner 2020, 200
// out-of-hospital arrests, found no significant difference in favourable neurological outcome.
// Julliand 2016, 553 children, is the one positive quantitative result the CoSTR carries: a lower
// admission rate, adjusted odds ratio 0.28 (95% CI 0.17-0.48).
//
// That shaped the size of the effect below, and it is worth stating plainly in a file a future
// session will read while tempted to make this stronger: the lateral position in this engine is a
// drain, not a cure, and nothing here should be read as "the recovery position prevents aspiration
// pneumonia", because the best evidence ILCOR could assemble does not show that. What it does do is
// mechanical and uncontroversial: with the mouth below the pharynx, fluid leaves instead of pooling.
//
// Numbers:
//   The drain's own rate lives with its only consumer, in physio/respiratory.js, and is re-exported
//   here so the rest of the game has one door to it. A coefficient with two homes is a coefficient
//   that will disagree with itself.
//   [A] PRONE_LATERAL. Face down the mouth is lower still, so a prone patient drains faster than a
//       lateral one. Adnet is the only reason there is a number here at all: prone and
//       semi-recumbent were the positions linked to LESS suspected aspiration in that cohort. It is
//       deliberately NOT reachable from the scene menu: ILCOR says to turn a prone patient supine to
//       assess them, so the game must never teach leaving someone face down as a treatment.
//   [A] ROLL_S. Ten seconds to roll an adult by yourself: far arm across the chest, far knee up,
//       pull the hip and the shoulder toward you. A timing choice, not a measured one.

import { AIRWAY_DRAIN_HALF_S, drainedAirway } from "../physio/respiratory.js";

export { AIRWAY_DRAIN_HALF_S, drainedAirway };

/** [A] Face down drains faster than on one side: the mouth is the lowest point of the airway. */
export const PRONE_LATERAL = 1.6;
/** [A] Seconds to roll an adult single-handed. */
export const ROLL_S = 10;

/**
 * The ways a patient can be lying, and how far onto their side each one is.
 * `lateral` is what the engine reads (0 flat on the back, 1 fully on one side).
 * `side` is which side is DOWN, for the one pregnancy consumer that cares which.
 */
export const POSITIONS = {
  supine:  { lateral: 0,             side: null,    label: "on their back" },
  left:    { lateral: 1,             side: "left",  label: "on their left side" },
  right:   { lateral: 1,             side: "right", label: "on their right side" },
  // Sitting up does not drain. The pharynx is still the low point of the airway with the mouth
  // above it, which is why someone sitting who vomits aspirates rather than spilling.
  sitting: { lateral: 0,             side: null,    label: "sitting up" },
  prone:   { lateral: PRONE_LATERAL, side: null,    label: "face down" },
};
export const POSITION_KEYS = Object.keys(POSITIONS);
/** The two the player can roll someone into. Prone and sitting are staged, never chosen. */
export const ROLLABLE = ["left", "right"];

/** How far onto their side a named position is. Anything unrecognised is flat on the back. */
export const lateralOf = (name) => POSITIONS[name]?.lateral ?? 0;
/** Which side is down, or null. */
export const sideOf = (name) => POSITIONS[name]?.side ?? null;
/** What a scene calls this position out loud. */
export const labelOf = (name) => POSITIONS[name]?.label ?? POSITIONS.supine.label;

/** Seconds to lose half the pool at this `lateral`. Infinity flat on the back: it never halves. */
export function halfLifeS(lateral) {
  const k = Math.max(0, lateral || 0);
  return k > 0 ? AIRWAY_DRAIN_HALF_S / k : Infinity;
}

/**
 * Why rolling this patient now is the wrong call, or null if it is the right one. The scene decides
 * `trauma` (the scenario's own category) and `arrest` (no perfusing rhythm); this file decides what
 * those mean.
 */
export function rollBlocked({ position = "supine", target = "left", arrest = false, trauma = false } = {}) {
  // Compressions need a firm flat surface and a chest you can reach. ILCOR's own review found 18.5%
  // of 200 out-of-hospital arrests were FOUND in the recovery position, which is time lost before
  // anyone starts, so a game that lets you roll an arrested patient is teaching the wrong reflex.
  if (arrest) return "arrest";
  // ILCOR's question was scoped to "decreased level of responsiveness of non-traumatic etiology".
  // One person pulling a hip and a shoulder does not keep a spine in line.
  if (trauma) return "trauma";
  if (position === target) return "already";
  return null;
}

/**
 * Where a staged patient starts. callStage.js lays them out by posture; these are the same words,
 * mapped onto which way up that leaves them. Everything the game stages today is either on its back
 * or sitting up, so nothing starts drained, which is correct and is why this map is explicit rather
 * than a default.
 */
export const POSTURE_POSITION = {
  supine: "supine", bed: "supine", sofaLie: "supine",
  // propped up on pillows does not drain, as sitting does not; the two side lies are the recovery position
  bedLegUp: "supine", bedProp: "sitting", bedLeft: "left", bedRight: "right", curledLeft: "left",
  bedSit: "sitting", sofaSit: "sitting", floorSit: "sitting", curbSit: "sitting", chair: "sitting",
  // on their feet: upright, as sitting is
  stand: "sitting",
};
/** Where the staged `posture` leaves them. Anything unrecognised is on their back. */
export const positionForPosture = (posture) => POSTURE_POSITION[posture] ?? "supine";

/**
 * [A] How far through a roll the uterus comes off the vena cava. A body tipped a third of the way
 * over is still resting on its own sacrum, and the manoeuvre is usually taught with a wedge that
 * gets 15 to 30 degrees under the hip, so the relief does not arrive at the first degree of roll
 * and it does not need a full 90 either. Two thirds of the way over is the compromise.
 */
export const TILT_AT = 0.66;

/**
 * Whether this position takes a term uterus off the inferior vena cava. Left side down only: the
 * cava runs to the right of the midline, so rolling her onto her RIGHT presses it harder, which is
 * why the manoeuvre has a side in its name. Consumed through s.leftLateralTilt, which obstetric.js
 * already reads as pat._pregnancy.tilted.
 */
export const relievesVenaCava = (position) => sideOf(position) === "left";
