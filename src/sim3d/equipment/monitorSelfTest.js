// monitorSelfTest.js: the monitor's own power-on self-test, as pure state and timing so Node can
// check it. The screen sweeps, a set of tones sounds, and a PASS or FAIL line is shown for about
// five seconds. A skip ends it early. No Babylon, no audio, no DOM.

export const SELF_TEST_S = 5;
export const SELF_TEST_STATES = ["idle", "sweep", "tones", "result", "done"];
export const SWEEP_END_S = 2.5;
export const TONES_END_S = 4.2;
export const TONE_CUES = [660, 880, 1100, 1320];
export const RESULT_LABELS = { pass: "SELF-TEST PASS", fail: "SELF-TEST FAIL" };

/**
 * createMonitorSelfTest({ rng = Math.random, fail = false, failChance = 0.02 })
 * `start(t)` begins the test. `update(t)` advances by absolute sim time. `skip(t)` ends early.
 * State is { active, phase, elapsed, passed, result, label, sweep, tone, skipped, startedAt, doneAt }.
 */
export function createMonitorSelfTest({ rng = Math.random, fail = false, failChance = 0.02 } = {}) {
  const state = {
    active: false, phase: "idle", elapsed: 0, passed: null, result: null, label: "",
    sweep: 0, tone: -1, skipped: false, startedAt: null, doneAt: null,
  };

  function finish(t, skipped) {
    state.active = false;
    state.skipped = !!skipped;
    state.doneAt = t;
    if (skipped) { state.phase = "done"; return; }
    state.phase = "done";
    state.label = state.result === "fail" ? RESULT_LABELS.fail : RESULT_LABELS.pass;
  }

  function start(t = 0) {
    state.active = true;
    state.phase = "sweep";
    state.elapsed = 0;
    state.passed = !(fail || rng() < failChance);
    state.result = state.passed ? "pass" : "fail";
    state.label = "";
    state.sweep = 0;
    state.tone = -1;
    state.skipped = false;
    state.startedAt = t;
    state.doneAt = null;
    return { ...state };
  }

  function update(t = 0) {
    if (!state.active) return { ...state };
    if (state.startedAt == null) state.startedAt = t;
    state.elapsed = Math.max(0, t - state.startedAt);
    if (state.elapsed >= SELF_TEST_S) { finish(t, false); return { ...state }; }
    if (state.elapsed < SWEEP_END_S) {
      state.phase = "sweep";
      state.sweep = Math.min(1, state.elapsed / SWEEP_END_S);
      state.tone = -1;
    } else if (state.elapsed < TONES_END_S) {
      state.phase = "tones";
      state.sweep = 1;
      const span = (TONES_END_S - SWEEP_END_S) / TONE_CUES.length;
      state.tone = Math.min(TONE_CUES.length - 1, Math.floor((state.elapsed - SWEEP_END_S) / span));
    } else {
      state.phase = "result";
      state.sweep = 0;
      state.tone = -1;
      state.label = state.result === "fail" ? RESULT_LABELS.fail : RESULT_LABELS.pass;
    }
    return { ...state };
  }

  function skip(t = state.startedAt ?? 0) {
    if (!state.active) return { ...state };
    state.elapsed = Math.max(0, t - (state.startedAt ?? t));
    state.sweep = 0;
    state.tone = -1;
    state.label = "";
    finish(t, true);
    return { ...state };
  }

  return { state, start, update, skip, get active() { return state.active; } };
}
