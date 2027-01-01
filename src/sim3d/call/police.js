// police.js: police on a 3D call. Which scenes are unsafe, when a car is sent, when the officers
// have the scene, and what going in ahead of them can cost. No Babylon, so
// src/scripts/verifyPolice.mjs measures all of it under node; people/policeView.js draws it.
//
// A scene is unsafe when the scenario itself says somebody there may hurt the crew. Those calls
// have police sent with the call, as their own dispatch lines say. Every other call has police
// only when the crew ask for them.
//
// Numbers:
//   [G] ETA_S, seconds from the radio request to the car at the curb: the 2D game's city figure
//       for "Call police" (App.jsx), with its same spread of plus or minus 15 percent.
//   [G] AFTER_CREW_S, how long after the ambulance a car sent with the call pulls up when the
//       scenario names no time of its own.
//   [G] HAZARD_AFTER_S and HAZARD_CHANCE: the 2D game's unsafe-scene rule (call/sceneEvents.js
//       hazardTick), one chance about a minute in.
//   [G] CLEAR_S, from the car stopping to the officers having the scene, used only where there
//       is nothing to draw them walking through.

/** The written cases with a person on scene who may be a danger. */
export const UNSAFE = new Set(["unsafeSceneAssault", "stabbingPair", "seizureCombative"]);

export const ETA_S = 90, AFTER_CREW_S = 90, HAZARD_AFTER_S = 60, HAZARD_CHANCE = 0.3, CLEAR_S = 30;

const spoken = (text) => String(text ?? "").replace(/\s*\u2014\s*/g, ", ");

/**
 * createPoliceResponse({ key, S, rng, note, record })
 * key, S: the scenario's key and data. note(text): a line for the call's feed. record(kind, extra):
 * the call's own record.
 */
export function createPoliceResponse({ key, S = {}, rng = Math.random, note = () => {}, record = () => {} }) {
  const unsafe = UNSAFE.has(key);
  const scripted = (S.units ?? []).find((u) => /\bPD\b/.test(u.name ?? ""))?.at;
  // phase: "none" (nobody sent), "enroute", "here" (car at the curb), "secure".
  const state = { phase: unsafe ? "enroute" : "none", requested: false, dueAt: null, hereAt: null, rolled: false };
  let crewAt = null;

  /** The crew ask dispatch for police. */
  function request(t) {
    if (state.phase !== "none") {
      note(state.phase === "enroute" ? 'Dispatch: "PD is already on the way."' : 'Dispatch: "PD is already with you."');
      return false;
    }
    state.phase = "enroute";
    state.requested = true;
    state.dueAt = t + ETA_S * (0.85 + rng() * 0.3);
    note('You ask for police. Dispatch: "Copy, PD is on the way."');
    record("police", { id: "requested" });
    return true;
  }

  /** The officers have the scene. Said once. */
  function secure() {
    if (state.phase !== "here") return false;
    state.phase = "secure";
    const update = unsafe ? (S.update ?? []).find((s) => /\bPD\b/.test(s)) : null;
    note(update ? spoken(update) : unsafe ? 'An officer: "We have it. You\'re clear."' : "Two officers come to the door and stand by.");
    record("police", { id: "secure" });
    return true;
  }

  /**
   * One frame. `onScene` is whether the ambulance has arrived, `atPatient` whether the player is
   * with the patient, `drawn` whether something is walking the officers in (and will call secure).
   * Returns "interrupt" on the one frame the unsafe scene breaks into the work.
   */
  function update(t, { onScene = false, atPatient = false, drawn = false, guard = null } = {}) {
    if (onScene && crewAt === null) {
      crewAt = t;
      if (unsafe && S.hazard && state.phase !== "secure") note(spoken(S.hazard));
      if (unsafe && state.dueAt === null) state.dueAt = t + (scripted ?? AFTER_CREW_S);
    }
    if (state.phase === "enroute" && state.dueAt !== null && t >= state.dueAt) {
      state.phase = "here";
      state.hereAt = t;
      note("A police car pulls up.");
    }
    if (state.phase === "here" && !drawn && t - state.hereAt >= CLEAR_S) secure();
    // W295: where the player stands changes how fast an unsafe scene turns. Door side is slower,
    // open ground faster, and waiting outside removes the exposure altogether.
    const rate = guard?.backedOut ? 0 : (guard?.hazardRate || 1);
    const hazardAfter = rate > 0 ? HAZARD_AFTER_S / rate : Infinity;
    if (unsafe && !state.rolled && state.phase !== "secure" && atPatient && !guard?.backedOut && crewAt !== null && t - crewAt >= hazardAfter) {
      state.rolled = true;
      if (rng() < HAZARD_CHANCE) {
        note("The danger you were warned about breaks in. You take your hands off the patient to watch your backs, and lose what you were doing.");
        record("hazard", { what: "scene", text: "Work was interrupted: you were with the patient before police had the scene." });
        return "interrupt";
      }
    }
    return null;
  }

  return { state, unsafe, request, secure, update };
}
