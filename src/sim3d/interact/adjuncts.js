// adjuncts.js: oropharyngeal and nasopharyngeal airways. Rules only, no rendering and no DOM, so
// a plain Node check can drive them (src/scripts/verifyAirwayAdjuncts.mjs) and the session
// (adjunctSession.js) only has to turn mouse and keys into the state below.
//
// Three things decide what the patient gets, and the player does all three themselves. Nothing
// here is printed on screen; the sizes marked on the devices are the real markings on real
// devices, and the measurement is something the player has to eyeball against the face.
//
//   size       An OPA spans the corner of the mouth to the angle of the jaw; an NPA the nostril
//              to the tragus. Too short does not reach past the base of the tongue, and can push
//              the tongue back into the pharynx; too long drives the epiglottis down over the
//              laryngeal inlet, or stops against the posterior pharyngeal wall. (AHA BLS; AAOS
//              Emergency Care and Transportation of the Sick and Injured, airway adjuncts.)
//   technique  An OPA goes in inverted, tip toward the hard palate, and is rotated 180 degrees as
//              it passes the soft palate; or in sideways and rotated 90. In a child it goes
//              straight in over a tongue depressor, because the rotation tears the softer palate
//              (same sources). Straight in with no depressor drags the tongue base backward, which
//              is the classic way of making the obstruction worse with the device meant to fix it.
//              An NPA is lubricated, bevel toward the septum, and runs straight back along the
//              floor of the nose, not upward toward the turbinates.
//   the patient An OPA in an airway with a live gag is gagged straight back out, and can bring the
//              stomach with it. An NPA is tolerated with a gag, which is the whole reason to pick
//              one. Whether this patient has a gag is the engine's call, not this file's: the
//              session passes `gagStimulus` to physio/airwayAttempt.js, which owns the reflex.
//
// Lengths are in millimeters along the device, the same quantity the markings carry.

/**
 * Device lengths, in millimeters. The same sizes airwayAdjuncts.js builds geometry for
 * (OPA_SIZES[n].len / NPA_SIZES[n].len, there in meters); verifyAirwayAdjuncts.mjs reads that
 * file as text and fails if the two ever drift apart, since the rules cannot import it (it pulls
 * in Babylon).
 */
export const OPA_LEN_MM = { 3: 90, 4: 100, 5: 110 };
export const NPA_LEN_MM = { 28: 130, 30: 140, 32: 150 };

// A device within half a size step of the measurement still spans mouth to jaw angle (or nostril
// to tragus) well enough to do its job; a full step out does not. The step itself is real (10 mm
// between consecutive sizes in both ranges); the half-step window is a gameplay setting.
export const FIT_TOL_MM = 10;

// How far in counts as seated: the flange at the lips, or the trumpet at the nostril.
export const SEAT_DEPTH = 0.8;

// Roll windows, in degrees, for the three accepted OPA techniques. Generous, because the player
// is turning a device in their fingers and not reading a protractor. Gameplay settings.
// At 45 the windows around 0, 90, 180 and 270 meet, so every start but a near-vertical one reads as
// inverted or lateral. That is on purpose: a device started on the diagonal is still being rotated
// off the palate, and the boundary the rule is really guarding is the one with straight-in, which
// takes the tongue base with it unless a depressor is holding it down.
export const ROLL_TOL_DEG = 45;
// Past this depth the tip is at the soft palate, which is where the rotation belongs.
export const PALATE_DEPTH = 0.4;

// NPA approach: how far above the floor of the nose the tip may point before it is driving into
// the inferior turbinate rather than along the floor. Gameplay setting; the direction (straight
// back, not up) is the standard teaching.
export const NPA_PITCH_TOL_DEG = 20;
// Below this the tube is dry enough to take mucosa with it.
export const LUBE_MIN = 0.3;
// A push harder than this, with anything else wrong, tears the mucosa. Gameplay setting: the
// device's own force scale (moves.js), not newtons.
export const FORCE_TRAUMA = 0.6;

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
/** Smallest angle between two headings, in degrees. */
export const angleGap = (a, b) => { const d = ((a - b) % 360 + 360) % 360; return d > 180 ? 360 - d : d; };

/** "short" | "fit" | "long" for a device length against this patient's own measurement. */
export function fitOf(lenMm, measureMm) {
  if (lenMm < measureMm - FIT_TOL_MM) return "short";
  if (lenMm > measureMm + FIT_TOL_MM) return "long";
  return "fit";
}

/**
 * How much of the pharynx a badly chosen or badly placed device blocks, 0 to 1. Fed to the engine
 * on the dose as `obstruction` and read there as a real rise in airway resistance
 * (physio/respiratory.js), so a device that does not fit is worse than no device at all. The
 * magnitudes are gameplay settings; the ordering (a long one worse than a short one, because it
 * sits on the laryngeal inlet rather than merely short of the tongue base) is the teaching.
 */
export const OBSTRUCTION = { short: 0.25, long: 0.45, tongueBack: 0.35 };

/**
 * What an insertion did. `state` is the physical picture the session has been keeping:
 *   kind          "opa" | "npa"
 *   lenMm         the length of the device in the player's hand
 *   measureMm     this patient's own measurement for that kind
 *   depth         0 to 1, how far in (moves.js seat depth)
 *   roll          device roll about its own axis in degrees; 0 is the anatomic position (an OPA's
 *                 curve following the tongue, an NPA's bevel to the septum), 180 is inverted
 *   rollAtPalate  the roll the device had when its tip first passed PALATE_DEPTH, or null
 *   pitch         degrees above the floor of the nose (NPA only)
 *   lubricated    0 to 1
 *   peakForce     the hardest push during the insertion, 0 to 1
 *   depressor     a tongue depressor held on the tongue
 *   child         a pediatric airway
 *
 * Returns physical facts only. The wording the player reads is the scene's job (call/sceneUi.js),
 * and whether the patient tolerates it is the engine's (physio/airwayAttempt.js).
 */
export function insertion(state) {
  const { kind, lenMm, measureMm, depth = 0, roll = 0, rollAtPalate = null, pitch = 0,
    lubricated = 0, peakForce = 0, depressor = false, child = false } = state;
  const fit = fitOf(lenMm, measureMm);
  const seated = depth >= SEAT_DEPTH;
  const out = { fit, seated, opensAirway: false, obstruction: 0, traumaFluid: 0, gagStimulus: 0, fault: null };

  if (kind === "opa") {
    // Rotated from inverted (180) or lateral (90 or 270) once the tip was at the palate, and
    // finishing in the anatomic position.
    const started = rollAtPalate == null ? roll : rollAtPalate;
    const fromInverted = angleGap(started, 180) <= ROLL_TOL_DEG;
    const fromLateral = Math.min(angleGap(started, 90), angleGap(started, 270)) <= ROLL_TOL_DEG;
    const finished = angleGap(roll, 0) <= ROLL_TOL_DEG;
    const rotated = (fromInverted || fromLateral) && finished;
    const straightIn = angleGap(started, 0) <= ROLL_TOL_DEG && finished;

    if (child && rotated) {
      // The rotation is what does the damage, so it costs blood whether or not the device seats.
      out.fault = "palate";
      out.traumaFluid = 0.12;
      out.obstruction = OBSTRUCTION.tongueBack;
      out.gagStimulus = 2;
      return out;
    }
    if (!rotated && !(straightIn && depressor)) {
      // Straight in with nothing holding the tongue down: the device takes the tongue base with it.
      out.fault = "tongueBack";
      out.obstruction = OBSTRUCTION.tongueBack;
      out.gagStimulus = seated ? 2 : 1;
      return out;
    }
    // Technique was right. Now the size.
    out.gagStimulus = seated ? 2 : 1;
    if (!seated) return out;
    if (fit !== "fit") { out.fault = fit; out.obstruction = OBSTRUCTION[fit]; return out; }
    out.opensAirway = true;
    return out;
  }

  // NPA. Pitch and lubrication decide whether it goes in at all and what it costs.
  const beveled = angleGap(roll, 0) <= ROLL_TOL_DEG;
  const level = Math.abs(pitch) <= NPA_PITCH_TOL_DEG;
  const dry = lubricated < LUBE_MIN;
  // A tube in the nose is a much smaller pharyngeal stimulus than a plate on the tongue, which is
  // why it is tolerated: the engine's reflex scale is 0 to 3, with 1 as ordinary blade contact.
  out.gagStimulus = seated ? 0.6 : 0.3;
  if (!level) {
    // Driven up into the turbinates: it does not pass, and it bleeds.
    out.fault = "turbinate";
    out.traumaFluid = 0.08 + (dry ? 0.04 : 0) + (peakForce > FORCE_TRAUMA ? 0.08 : 0);
    out.seated = false;
    return out;
  }
  if (dry || !beveled || peakForce > FORCE_TRAUMA) {
    // It can still go in, but the mucosa pays for it. Blood in the airway is the engine's own
    // suction-treatable fluid, so this reaches the same consequence instrumentation does.
    const bits = (dry ? 1 : 0) + (beveled ? 0 : 1) + (peakForce > FORCE_TRAUMA ? 1 : 0);
    out.fault = "epistaxis";
    out.traumaFluid = clamp(0.05 * bits + (peakForce > FORCE_TRAUMA ? 0.05 : 0), 0, 0.25);
  }
  if (!seated) return out;
  if (fit !== "fit") {
    // Too long reaches the laryngeal inlet and will be gagged on even through the nose; too short
    // ends in front of the tongue base and does nothing.
    out.fault = out.fault ?? fit;
    out.obstruction = OBSTRUCTION[fit];
    if (fit === "long") out.gagStimulus = 1.8;
    return out;
  }
  out.opensAirway = true;
  return out;
}

/**
 * Head-frame offsets, in meters, of the two landmarks each measurement runs between, for the
 * models' own Head joint (src/sim3d/people/person.js FACES gives nose, mouth and eye; the jaw
 * angle is the one src/sim3d/people/handsOn.js already uses for a jaw thrust). The oral
 * commissure and the tragus are not on either list: both are approximate adult anatomy on this
 * rig, like the anchors in equipment/airwayAdjuncts.js, and are scaled with the build, so a
 * smaller patient measures smaller and needs a smaller device.
 */
export const COMMISSURE_DX = 0.025;   // half the width of the mouth
export const JAW_ANGLE = [0.072, -0.03, 0.03];
export const TRAGUS = [0.068, 0.012, -0.012];
export const NOSTRIL = [0.007, -0.008, -0.008]; // from the nose landmark: under it and behind it

/** The adjuncts the airway bag carries, as the ring offers them. */
export const OPA_KEYS = Object.keys(OPA_LEN_MM).map(Number);
export const NPA_KEYS = Object.keys(NPA_LEN_MM).map(Number);
