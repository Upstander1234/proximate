// suction.js: suctioning the upper airway. Rules only, no rendering and no DOM, so a plain Node
// check can drive them (src/scripts/verifySuction.mjs).
//
// What the player does, and what each part of it costs:
//   the catheter   A rigid (Yankauer) tip for the mouth. It is measured the same way an OPA is,
//                  from the corner of the mouth to the angle of the jaw, and goes no deeper than
//                  that: no deeper than you can see. Past it the tip is at the laryngeal inlet.
//   the vacuum     A portable unit must pull at least 300 mmHg with the tubing clamped to be any
//                  use at all; the regulator for an adult oropharynx is set around 100 to 150
//                  mmHg, lower for children and infants (Egan's Fundamentals of Respiratory Care;
//                  AARC Clinical Practice Guideline, Nasotracheal Suctioning). Set it too low and
//                  little comes out; set it too high and the mucosa comes with it.
//   the direction  Suction is applied on the way OUT, sweeping, not on the way in. Suction applied
//                  while advancing drives material ahead of the tip and past the glottis instead
//                  of out of the mouth.
//   the time       One pass is bounded, because suctioning takes the patient's gas as well as the
//                  fluid: nothing is reaching the lungs while the catheter is in the airway and
//                  the mask is off. Ten seconds for an adult and five for a child is the standard
//                  EMS teaching limit (AAOS Emergency Care and Transportation of the Sick and
//                  Injured); it is a teaching convention rather than an outcome-validated
//                  threshold, and the real cost in this game is the interruption itself, which the
//                  engine works out from the patient not being ventilated or oxygenated.
//
// The patient-facing results all route through mechanisms the engine already owns: the fluid
// cleared is the suction procedure's own `reducesAirwayFluid` (physio/pk.js), material driven
// distally is `pat.shuntFraction`, blood from the mucosa is `pat.airwayFluid`, and the vagal
// response to a tip at the posterior pharynx is `pat.vagalSurge` by way of
// physio/airwayAttempt.js. Nothing here writes a vital.

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/** A field unit has to pull this much with the tubing clamped off to be worth carrying. */
export const VACUUM_UNIT_MIN_MMHG = 300;
/** Regulator windows by patient, in mmHg: below is ineffective, above takes mucosa with it. */
export const VACUUM_WINDOW = { adult: [100, 150], child: [95, 110], infant: [60, 100] };
/** The dial's own travel. */
export const VACUUM_MAX_MMHG = 500;
/** How long one pass may last before it is costing more than it clears, in seconds. */
export const PASS_LIMIT_S = { adult: 10, child: 5, infant: 5 };

// Gameplay settings, no anchor: how long suction has to be applied on the way out to take
// essentially everything reachable, and the most one pass can take. The ceiling is the engine's
// own calibration for a suction application (procedures.js `reducesAirwayFluid: 0.6`), reused so a
// well-run pass in the 3D scene and a crew-ordered suction in the 2D game clear the same amount.
export const FULL_CLEAR_S = 5;
export const MAX_PASS_FRACTION = 0.6;
// The tip has to get at least this far toward the measured limit to be in the pool at all.
export const REACH_FRACTION = 0.6;
// The most one bad pass can drive past the glottis, as added shunt. Gameplay setting.
export const MAX_PUSHED_SHUNT = 0.08;
// How far the catheter can be pushed, as a multiple of the measured limit: there is room past the
// tongue base to reach the laryngeal inlet and then the posterior wall, which is why the limit is
// something the player has to judge and not something the mouth enforces for them.
export const TRAVEL_FACTOR = 1.6;

/** The useful fraction of the set vacuum: nothing below the window, full inside it and above. */
export function vacuumFactor(mmHg, who = "adult") {
  const [lo] = VACUUM_WINDOW[who] ?? VACUUM_WINDOW.adult;
  if (!(mmHg > 0)) return 0;
  return clamp(mmHg / lo, 0, 1);
}

/** How much mucosal trauma a pass at this vacuum causes, 0 to 1 of the trauma scale. */
export function vacuumTrauma(mmHg, who = "adult") {
  const [, hi] = VACUUM_WINDOW[who] ?? VACUUM_WINDOW.adult;
  if (!(mmHg > hi)) return 0;
  // Linear past the top of the window, full by twice it. Gameplay setting.
  return clamp((mmHg - hi) / hi, 0, 1);
}

/**
 * One pass of the catheter.
 *
 *   depthMm        how far the tip went in
 *   maxDepthMm     this patient's own measured limit (corner of mouth to angle of jaw)
 *   onWaySeconds   seconds of suction applied while the tip was going IN
 *   outSeconds     seconds of suction applied while the tip was coming OUT
 *   vacuumMmHg     the regulator setting
 *   who            "adult" | "child" | "infant"
 *
 * Returns what the patient gets, as plain physical facts:
 *   cleared        fraction of the airway fluid this pass takes out (the suction dose's own
 *                  `cleared`, which replaces the procedure's nominal fraction in physio/pk.js)
 *   pushedShunt    fraction driven past the glottis instead, added to pat.shuntFraction
 *   traumaFluid    blood added to pat.airwayFluid
 *   tooDeep        the tip went past the measured limit
 *   seconds        total length of the pass
 *   overBy         seconds past the limit for this patient
 *   stimulus       0 to 1, how hard the posterior pharynx was stimulated, for the vagal response
 */
export function pass({ depthMm = 0, maxDepthMm = 1, onWaySeconds = 0, outSeconds = 0,
  vacuumMmHg = 0, who = "adult" } = {}) {
  const limit = PASS_LIMIT_S[who] ?? PASS_LIMIT_S.adult;
  const seconds = onWaySeconds + outSeconds;
  const reach = clamp(depthMm / Math.max(1, maxDepthMm * REACH_FRACTION), 0, 1);
  const vf = vacuumFactor(vacuumMmHg, who);
  const applied = clamp(outSeconds / FULL_CLEAR_S, 0, 1);
  const cleared = MAX_PASS_FRACTION * applied * vf * reach;
  // Suction running while the tip advances pushes the pool ahead of it. Only the part of the
  // advance that happened under suction counts, and only as far as the tip actually reached.
  const pushing = clamp(onWaySeconds / FULL_CLEAR_S, 0, 1);
  const pushedShunt = MAX_PUSHED_SHUNT * pushing * vf * reach;
  const tooDeep = depthMm > maxDepthMm;
  // The tip at or past the laryngeal inlet is the stimulus; shallower than the tongue base is
  // almost none. Scaled by how long it stays there, because the reflex builds.
  const depthStim = clamp((depthMm - maxDepthMm * 0.75) / Math.max(1, maxDepthMm * 0.5), 0, 1);
  const stimulus = clamp(depthStim * clamp(seconds / limit, 0.2, 1.5), 0, 1);
  const traumaFluid = clamp(vacuumTrauma(vacuumMmHg, who) * 0.12 + (tooDeep ? 0.05 : 0), 0, 0.2);
  return { cleared, pushedShunt, traumaFluid, tooDeep, seconds, overBy: Math.max(0, seconds - limit), stimulus };
}

/**
 * How hard the pharynx is being stimulated right now, while the catheter is in. The session hands
 * this to the engine each tick (patientRuntime.suctionStimulus); physio/airwayAttempt.js builds the
 * vagal response from it and decides whether this patient can mount one at all.
 */
export function liveStimulus({ depthMm = 0, maxDepthMm = 1, inAirway = false } = {}) {
  if (!inAirway) return 0;
  return clamp((depthMm - maxDepthMm * 0.75) / Math.max(1, maxDepthMm * 0.5), 0, 1);
}

/**
 * The catheter as a seat move for moves.js: carried to the mouth with the mouse and pushed in with
 * the left button. Travel and speeds are feel settings with no anchor; the geometry is the adult
 * mouth the models carry.
 */
export const YANKAUER = {
  id: "yankauer", yank: 2600, start: [0.05, -0.06],
  // pushPerSecond is 0 on purpose: for this one device the player drives the catheter in AND out
  // themselves, because which direction it is travelling in while suction is applied is the whole
  // point. The session owns `depth` and moves.js owns only where the tip is on the face, the same
  // way bvm.js layers the seal on top of a hold move.
  moves: [{ id: "suction", kind: "seat", metersPerPixel: 0.00024, range: 0.1, tolerance: 0.013,
    pushPerSecond: 0, seated: 0.9, yank: 3000, targets: [{ id: "mouth", x: 0, y: 0 }] }],
};
/** How far the mouse carries the catheter, as a fraction of its travel per pixel. Feel setting. */
export const DEPTH_PER_PIXEL = 0.004;
