// Consequences of laryngoscopy / intubation attempts on the PATIENT, applied
// by the front end when a minigame resolves (App.jsx resolveAccessMinigame)
// and advanced each tick by updateAirwayAttempt (called from
// respiratory.js's updateVentilation).
//
// Reference for the design: the structure of ACM Extended's laryngoscopy
// consequence model (graded gag reflex, consecutive-miss tolerance, finite
// emesis, awake-tube irritation, blade stimulus envelope). No code or values
// were copied; the numbers below are this project's own game calibration,
// stated as such. They are NOT a clinical prediction model.
//
// Everything routes through pat.airwayFluid, the existing suction-treatable
// airway fluid handle (respiratory.js), so no new decorative field is added:
// every new field below is read in this file or in a consumer named here.
//
//   pat._laryngoMisses       consecutive failed attempts (reset on success)
//   pat._laryngoTolerance    3..5, rolled on first attempt and after success
//   pat._vomitReserve        finite stomach contents; 0 stops emesis
//   pat._airwayIrritation    minutes of awake-tube gagging remaining
//   pat.teethBroken          count, read by the airwayLook exam (actions.js)
//   pat.laryngoStimulus      0-1 blade pressor response, read by
//                            cardiovascular.js's sympTarget, decayed here
//   pat._laryngoStimAt       sim-minute marker used only to shape the rise

const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));

// True when the patient cannot mount a reflex at all: neuromuscular blockade,
// or no perfusing rhythm.
const NON_PERFUSING = new Set(["asystole", "vf", "pea", "vfib", "torsades"]);
function reflexAbolished(pat) {
  if ((pat.neuromuscularBlock || 0) > 0.5) return true;
  if (NON_PERFUSING.has(pat.rhythm)) return true;
  return false;
}

// Probability that one stimulation (stimulation 0-3, 1 = ordinary blade
// contact) provokes a gag. Sedation suppresses it exponentially; a deeply
// unconscious patient keeps a little reflex only while sedation is incomplete.
export function gagReflexChance(pat, stimulation = 1) {
  if (!pat || reflexAbolished(pat)) return 0;
  const stim = clamp(Number.isFinite(stimulation) ? stimulation : 1, 0, 3);
  let suppression = (pat.sedationDepth || 0) * 2.2;
  if (pat.consciousness === "unconscious") suppression += 0.8;
  if (pat.consciousness === "coma") suppression += 2.5;
  const sensitivity = Math.exp(-2.5 * suppression);
  return clamp(1 - Math.exp(-2.3 * sensitivity * stim), 0, 1);
}

function addAirwayFluid(pat, amount, cap) {
  pat.airwayFluid = Math.min(cap, (pat.airwayFluid || 0) + amount);
}

// One emesis episode: finite reserve, bounded fluid, and the patient is now
// at risk of aspiration through the existing airwayFluid consumers.
// Exported as vomitEpisode so another mechanism that makes a patient vomit
// (opioidWithdrawal.js) shares this reserve and this cap rather than keeping a
// second, disagreeing stomach.
export function vomitEpisode(pat, size) { return vomit(pat, size); }
function vomit(pat, size) {
  if ((pat._vomitReserve ?? 3) <= 0) return false;
  pat._vomitReserve = (pat._vomitReserve ?? 3) - 1;
  addAirwayFluid(pat, size, 0.7);
  return true;
}

// Called once when the blade enters (the minigame's view confirmation).
// Strength is blunted by opioid on board (pat.opioidBlockade is naloxone, not
// fentanyl, so we read the fentanyl drug instance concentration proxy via
// pat.respDriveSuppression, the engine's own opioid-effect signal).
export function bladeStimulus(pat) {
  if (!pat || reflexAbolished(pat) || NON_PERFUSING.has(pat.rhythm)) return;
  const blunt = clamp((pat.respDriveSuppression || 0) * 2, 0, 0.8);
  const sedBlunt = clamp((pat.sedationDepth || 0) * 0.9, 0, 0.9);
  pat.laryngoStimulus = Math.max(pat.laryngoStimulus || 0, (1 - blunt) * (1 - sedBlunt));
}

// reason: "success" | "noview" | "shallow" | "esophagealRecognized" | "esophagealUnrecognized"
// | "mainstemRecognized" | "mainstemUnrecognized" | "pulledGood" | "miss" (any non-success is a missed attempt)
// detail: { viewGrade } optional. Returns a short list of events for the log.
export function applyAirwayAttempt(pat, reason, detail = {}) {
  const events = [];
  if (!pat) return events;
  if (pat._laryngoTolerance == null) pat._laryngoTolerance = 3 + Math.floor(Math.random() * 3);
  if (pat._vomitReserve == null) pat._vomitReserve = 3;

  // An awake or lightly sedated patient does not tolerate an oral tube: an
  // irritation episode of repeated gagging and secretions follows.
  if (reason === "success" && gagReflexChance(pat, 2) > 0.5) {
    pat._airwayIrritation = 0.75; // 45 seconds, in minutes
    if (vomit(pat, 0.25)) events.push("The patient gags and vomits around the tube.");
    else events.push("The patient gags hard around the tube.");
  }
  if (reason === "success") {
    pat._laryngoMisses = 0;
    pat._laryngoTolerance = 3 + Math.floor(Math.random() * 3);
    return events;
  }

  pat._laryngoMisses = (pat._laryngoMisses || 0) + 1;
  const grade = detail.viewGrade ?? 1;

  // Rough instrumentation: a poor view makes tooth and tissue trauma possible.
  if (grade >= 3 && Math.random() < 0.18 * (grade - 2)) {
    pat.teethBroken = Math.min(8, (pat.teethBroken || 0) + 1);
    addAirwayFluid(pat, 0.1, 0.7);
    events.push("A tooth chips and there is blood in the mouth.");
  } else if (reason !== "shallow" && Math.random() < 0.25) {
    addAirwayFluid(pat, 0.06, 0.7);
    events.push("Minor bleeding from the instrumentation.");
  }

  // Emesis needs the miss tolerance to be exceeded AND a live reflex.
  if (pat._laryngoMisses > pat._laryngoTolerance) {
    if (Math.random() < gagReflexChance(pat, 2) && vomit(pat, 0.3)) {
      events.push("The patient vomits. The airway needs suction before another attempt.");
    }
  }
  return events;
}

// AN AIRWAY ADJUNCT GOING IN. The physical result of the insertion is the front
// end's (sim3d/interact/adjuncts.js decides whether the device fitted and
// whether the technique was right); whether the PATIENT tolerates it is this
// file's, because the reflex lives here.
//
//   kind       "opa" | "npa"
//   stimulus   how hard the pharynx was stimulated, on gagReflexChance's own
//              0-3 scale (1 = ordinary laryngoscope blade contact). A plate on
//              the back of the tongue is about 2; a soft tube through the nose
//              is well under 1, which is the whole reason an NPA is the one you
//              reach for in a patient who still has a gag.
//   traumaFluid blood the insertion drew, as a fraction of the airway-fluid
//              scale (epistaxis from a dry or forced NPA, palate trauma from
//              rotating an OPA in a child).
//
// Returns { gagged, vomited, expelled, events }. `expelled` means the device is
// no longer in the airway: a patient who gags on an oral airway spits it out,
// which is the finding, not a failure message.
export function applyAdjunctAttempt(pat, kind, { stimulus = 1, traumaFluid = 0 } = {}) {
  const events = [];
  const out = { gagged: false, vomited: false, expelled: false, events };
  if (!pat) return out;
  if (pat._vomitReserve == null) pat._vomitReserve = 3;
  if (traumaFluid > 0) {
    addAirwayFluid(pat, traumaFluid, 0.7);
    events.push(kind === "npa" ? "The nose starts to bleed." : "There is blood in the mouth.");
  }
  const chance = gagReflexChance(pat, stimulus);
  if (Math.random() < chance) {
    out.gagged = true;
    // An oral airway is pushed back out by the tongue and the retch; a nasal one
    // sits behind the gag-sensitive part of the pharynx and stays where it is.
    out.expelled = kind === "opa";
    if (vomit(pat, 0.25)) {
      out.vomited = true;
      events.push("The patient retches and vomits.");
    } else {
      events.push("The patient gags and retches.");
    }
  }
  return out;
}

// Per-tick: decay the blade response, run the awake-tube irritation episode, and
// the vagal answer to anything being held at the back of the pharynx.
// dt is in minutes (the engine convention).
export function updateAirwayAttempt(pat, dt) {
  if (pat.laryngoStimulus > 0) {
    // About 20 s time constant, gone well inside a minute.
    pat.laryngoStimulus *= Math.exp(-dt / (20 / 60));
    if (pat.laryngoStimulus < 0.01) pat.laryngoStimulus = 0;
  }
  if (!(pat._airwayIrritation > 0)) return;
  if (reflexAbolished(pat) || (pat.sedationDepth || 0) >= 0.75) {
    pat._airwayIrritation = 0;
    return;
  }
  pat._airwayIrritation = Math.max(0, pat._airwayIrritation - dt);
  // Secretions refill while the larynx stays irritated; small bounded rise.
  addAirwayFluid(pat, 0.05 * dt, 0.4);
  if ((pat._vomitReserve ?? 3) > 0 && Math.random() < 0.3 * dt) vomit(pat, 0.15);
}

// ---------------------------------------------------------------------------
// PHARYNGEAL VAGAL RESPONSE. A catheter held at the posterior pharynx or the
// laryngeal inlet stimulates glossopharyngeal afferents, and the efferent answer
// is vagal: bradycardia, sometimes profound, and the taught reason a suction
// pass is bounded and the patient is watched while it happens. It is the same
// reflex arc the gag runs on, but the AFFERENT limb survives deeper obtundation
// than the motor gag does: a patient who will not gag on a Yankauer can still
// drop their rate when it touches the back of the pharynx, which is exactly the
// patient somebody is suctioning. So this is deliberately NOT gagReflexChance:
// it is gated only on an arc that is physically abolished (a paralytic, or no
// perfusing rhythm to slow) and is blunted, not erased, by sedation.
//
// pat.suctionStim (0-1) is how hard the pharynx is being stimulated right now,
// written by the hands-on suction interaction each tick while the catheter is in
// (sim3d/call/patientRuntime.js) and lapsing the moment it stops writing it,
// the same arrangement pat.bvmVolQ uses. The response builds while the stimulus
// lasts and falls away after it, and it reaches the heart through
// pat.vagalSurge, the engine's own existing parasympathetic-surge handle (a
// Valsalva, a Cushing response and a vasovagal faint all drive the same field;
// cardiovascular.js reads it in the parasympathetic block). Cardiovascular runs
// BEFORE respiratory in the substep order, so the surge written here is read on
// the next substep: the documented one-tick lag, not a missed write.
//
// The three numbers are gameplay settings with no anchor. The rise constant is
// set so that about ten seconds of deep stimulation, which is the standard adult
// pass limit, reaches a surge of the same size as the engine's own vasovagal
// faint (0.5), rather than a token one.
const VAGAL_RISE_S = 6, VAGAL_FALL_S = 15, VAGAL_MAX = 0.6;

/** How much of a vagal answer this patient can still mount, 0 to 1. */
export function pharyngealVagalGain(pat) {
  if (!pat || reflexAbolished(pat)) return 0;
  return clamp(1 - 0.6 * (pat.sedationDepth || 0), 0.4, 1);
}

/**
 * Build the pharyngeal vagal response from pat.suctionStim and hand the engine its existing
 * pat.vagalSurge.
 *
 * CALLED FROM pk.js::updateDrugs, not from updateAirwayAttempt below, and it has to be: pk.js
 * clears pat.vagalSurge once per tick, before the substep loop, and cardiovascular.js reads it
 * before respiratory.js (and so this module) runs in the same substep. Written from here it was
 * cleared again before anything read it, which measured as a real surge on the field and no change
 * at all in the heart rate - the "written, read, still inert" defect. The surge is now written in
 * the same slot a vagal maneuver's own is (pk.js, just after the reset), so the two cannot disagree
 * about when in the tick the channel is live. _pharyngealVagal itself is this module's state and
 * nothing else clears it, so the relaxation can live wherever it is convenient to call.
 */
export function updatePharyngealVagal(pat, dt) {
  const stim = clamp(pat.suctionStim || 0, 0, 1);
  const target = stim * pharyngealVagalGain(pat);
  const prev = pat._pharyngealVagal || 0;
  const tau = (target > prev ? VAGAL_RISE_S : VAGAL_FALL_S) / 60;   // dt is in minutes
  const next = prev + (target - prev) * (1 - Math.exp(-dt / tau));
  pat._pharyngealVagal = next < 1e-4 ? 0 : next;
  if (pat._pharyngealVagal > 0) {
    pat.vagalSurge = Math.max(pat.vagalSurge || 0, VAGAL_MAX * pat._pharyngealVagal);
  }
}
