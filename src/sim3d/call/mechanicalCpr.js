// mechanicalCpr.js: fitting a mechanical CPR device by hand, step by step. Pure rules for the
// setup, the pause in compressions, and the steady compressions once it runs. The device drives
// the engine's own "lucas" procedure, the same compression action a rescuer does by hand, so no
// physiology, drug or procedure data changes here. No Babylon, no DOM.
export const MECH_STEPS = ["position", "band", "strap", "start"];
/** A pause at or over this many seconds is noted in the call log and the review. [G] AHA 10 s. */
export const LONG_PAUSE_S = 10;
export const MECH_REFRESH_S = 4;
export const MECH_QUALITY = 0.95;

const STEP_LABEL = {
  position: "Position the patient flat on their back",
  band: "Place the band around the chest",
  strap: "Strap the device down",
  start: "Start the mechanical CPR device",
};

/**
 * runtime: patientRuntime.js. record/note: the scene's own record and feed. now: call clock, s.
 * canStart(): why the device cannot start right now, or null (the manual compression gate).
 */
export function createMechanicalCpr({ runtime, now, record, note, canStart = () => null, onStart = null }) {
  const { pr } = runtime.scenario;
  let step = 0, running = false, pauseStart = null, warnedLong = false, lastGive = -Infinity, restarts = 0;

  function beginPause() {
    if (pauseStart == null) { pauseStart = now(); warnedLong = false; }
  }
  function pauseS() {
    return pauseStart == null ? 0 : Math.max(0, now() - pauseStart);
  }
  function noteLongPause() {
    if (!warnedLong && pauseStart != null && pauseS() >= LONG_PAUSE_S) {
      warnedLong = true;
      note(`Compressions have been paused for ${Math.round(LONG_PAUSE_S)} seconds.`);
    }
  }
  function next() {
    beginPause();
    if (step === 0) {
      // The two side-lying positions used by the scene (left, right); flat, sitting and prone are
      // already lined up for the device.
      if (runtime.position === "left" || runtime.position === "right") {
        runtime.setPosition("supine", 1);
        note(`You turn ${pr.obj} flat on ${pr.poss} back and line ${pr.obj} up with the device.`);
      } else {
        note(`You line ${pr.obj} up flat on ${pr.poss} back under the device.`);
      }
      step = 1;
      return true;
    }
    if (step === 1) {
      step = 2;
      note(`You lay the band round ${pr.poss} chest, low on the sternum, and fit the piston over it.`);
      return true;
    }
    if (step === 2) {
      step = 3;
      note("You pull both straps tight and clip them down.");
      return true;
    }
    const why = canStart();
    if (why) { note(why); return false; }
    running = true; lastGive = -Infinity; restarts += 1;
    const pause = pauseS();
    const longPause = pause >= LONG_PAUSE_S;
    note("You press start. The device takes over compressions at a steady rate.");
    if (longPause) note(`Compressions were paused for ${Math.round(pause)} seconds while the device went on.`);
    record("procedure", { id: "lucas", pauseS: Math.round(pause * 10) / 10, longPause, ...(restarts > 1 ? { restart: true } : {}) });
    if (runtime.patient) { runtime.patient.cprQuality = MECH_QUALITY; runtime.patient._cprQualityAt = runtime.state.t; }
    runtime.give("lucas");
    pauseStart = null; warnedLong = false;
    api.onStart?.();
    return true;
  }

  function stop({ quiet = false } = {}) {
    if (!running) return false;
    running = false;
    runtime.dropProc("lucas");
    beginPause();
    if (!quiet) note("You stop the mechanical CPR device.");
    return true;
  }

  /** Once a frame: keep the engine's compression dose fresh and warn when the setup pause runs long. */
  function update() {
    if (running) {
      const t = runtime.state.t;
      if (t - lastGive >= MECH_REFRESH_S || !runtime.state.doses.some((d) => d.id === "lucas")) {
        lastGive = t;
        runtime.give("lucas");
      }
      if (runtime.patient) { runtime.patient.cprQuality = MECH_QUALITY; runtime.patient._cprQualityAt = runtime.state.t; }
      return;
    }
    noteLongPause();
  }

  /** Ring entries for the next step, or stopping the running device. */
  function actions() {
    if (running) return [{ id: "mech_cpr_stop", label: "Stop the mechanical CPR device", run: () => stop() }];
    if (step < 3) return [{ id: `mech_cpr_${MECH_STEPS[step]}`, label: STEP_LABEL[MECH_STEPS[step]], run: next }];
    return [{ id: "mech_cpr_start", label: STEP_LABEL.start, run: next }];
  }

  const api = {
    onStart: null,
    actions, update, stop, next,
    get running() { return running; },
    get step() { return step; },
    get fitted() { return step >= 2; },
    get strapped() { return step >= 3; },
    get pauseS() { return pauseS(); },
  };
  api.onStart = onStart;
  return api;
}
