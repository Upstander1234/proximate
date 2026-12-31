// compressions.js: your own chest compressions in a 3D call. Kneel to it from the patient's
// ring, then push with Space: how long it is held is the depth, the presses are the rate, and you
// tire (the 2D minigame's own rules, call/cprScore.js). It hands the engine what the 2D game
// does: the "cpr" procedure, kept fresh while you push, and pat.cprQuality. No Babylon, so
// src/scripts/verifyCompressions3d.mjs runs it in Node.
import { crewGateReason } from "../../call/crewTask.js";
import { physio } from "../../physiology.js";
import { sideOf } from "../../call/position.js";
import { compressionRate, depthFromHold } from "../../traumaRules.js";
import { compressionScore, fatigueMult, staminaDrain, REGEN_PER_SEC } from "../../call/cprScore.js";
import { playHand } from "../audio/handSounds.js";

const REFRESH_S = 4;   // the dose is renewed this often while you keep pushing
const REST_S = 1.5;    // no press for this long is rest
const MIN_HOLD_MS = 40; // shorter than this moves nobody's chest

export function createCompressions({ runtime, now, record, note, fitness = 10 }) {
  const { pr } = runtime.scenario;
  let on = false, downAt = null, stamina = 100, lastPress = -Infinity, lastGive = -Infinity, ticked = null, tired = false;
  let stamps = [], recent = [], release = { at: -Infinity, cm: 0 };

  /** Why you cannot start, or null. */
  function refusal() {
    if (sideOf(runtime.position)) return `Roll ${pr.obj} onto ${pr.poss} back first.`;
    return crewGateReason(runtime.state, physio(runtime.state), "cpr");
  }
  function start() {
    if (on) return true;
    const why = refusal();
    if (why) { note(why); return false; }
    api.onStart?.();
    on = true; downAt = null; stamps = []; recent = [];
    note(`You put the heel of one hand on the middle of ${pr.poss} chest, lace the other over it and lock your elbows.`);
    record("procedure", { id: "cpr" });
    return true;
  }
  /**
   * Hands off the chest. A pause leaves the dose alone: the engine lets the flow die away by itself
   * (pk.js's compression freshness). `end` is "Stop compressions", as in the 2D game.
   */
  function stop({ end = false, quiet = false } = {}) {
    if (!on) return false;
    on = false; downAt = null;
    if (end) runtime.dropProc("cpr");
    if (!quiet) note("You take your hands off the chest.");
    return true;
  }
  function down() { if (on && downAt == null) { downAt = now(); playHand("thump"); } }
  function up() {
    if (downAt == null) return;
    const t = now(), holdMs = (t - downAt) * 1000;
    downAt = null;
    if (!on || holdMs < MIN_HOLD_MS) return;
    lastPress = t;
    playHand("recoil");
    stamps.push(t * 1000);
    if (stamps.length > 10) stamps.shift();
    const fm = fatigueMult(stamina), depth = depthFromHold(holdMs, fm);
    release = { at: t, cm: depth };
    recent.push(compressionScore(depth, compressionRate(stamps, t * 1000), fm));
    if (recent.length > 10) recent.shift();
    stamina = Math.max(0, stamina - staminaDrain(fitness));
    if (!tired && stamina < 50) { tired = true; note("Your shoulders are burning."); }
    if (runtime.patient) {
      runtime.patient.cprQuality = recent.reduce((a, b) => a + b, 0) / recent.length;
      runtime.patient._cprQualityAt = runtime.state.t;
    }
    if (runtime.state.t - lastGive >= REFRESH_S || !runtime.state.doses.some((d) => d.id === "cpr")) {
      lastGive = runtime.state.t;
      runtime.give("cpr");
    }
  }
  /** Once a frame: rest gives the stamina back. */
  function update() {
    const t = now(), dt = ticked == null ? 0 : Math.max(0, t - ticked);
    ticked = t;
    if (t - lastPress > REST_S && stamina < 100) stamina = Math.min(100, stamina + REGEN_PER_SEC * dt);
    if (stamina > 75) tired = false;
  }

  const api = {
    onStart: null,
    refusal, start, stop, down, up, update,
    get on() { return on; },
    /** Pushing now, not just resting your hands there. */
    get moving() { return on && (downAt != null || now() - lastPress < REST_S); },
    get stamina() { return stamina; },
    /** Depth of the last compression, cm; 0 before the first one. */
    get depth() { return release.cm; },
    /** Compressions a minute over the recent window, or null before there are enough presses. */
    get rate() { return compressionRate(stamps, now() * 1000); },
    /** How far the hands are pushed in right now, m: down with the press, back up on the release. */
    get push() {
      if (!on) return 0;
      const t = now(), fm = fatigueMult(stamina);
      if (downAt != null) return depthFromHold((t - downAt) * 1000, fm) / 100;
      return Math.max(0, release.cm / 100 - (t - release.at) * 0.45);
    },
  };
  return api;
}
