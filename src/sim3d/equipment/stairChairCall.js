// stairChairCall.js: the stair chair as it is used in a call, as pure flow and timing with no
// renderer attached. The rules stay in stairChair.js; this only walks them through the sequence
// the crew do on a landing: set the chair up, sit the patient in it, do the straps, swing the
// tracks out, and let it down a flight at the chair's own ideal tilt and steady rate. Every move
// still comes back as the chair's own refusal or event, so the call screen never prints a rule.
import { idealTilt, pitchDeg, SMOOTH_STEPS_PER_S } from "./stairChair.js";

/** Tracked descent uses the chair's own smooth step rate so the belts never skip a nosing. */
export const CARRY_RATE = SMOOTH_STEPS_PER_S;
/** Seconds a flight of `steps` takes at that rate. */
export const flightSeconds = (steps, rate = CARRY_RATE) => steps / rate;
/** The two flights of the walk-up's storey, top down: the unit's flight and then the ground one. */
export const STOREY_LEGS = 2;

/**
 * chair: a createStairChair() instance already open on level ground.
 * steps: risers in one flight (the walk-up has 8). rise/run: the stair's own figures.
 * onEvent(ev): every chair event (step, jolt, slip, fall, tip, runway, landing).
 * onLeg(leg): a flight has just ended, 0 then 1 for a full storey.
 */
export function createStairChairCall({ chair, steps = 8, rise = 0.19, run = 0.25, rate = CARRY_RATE,
  onEvent = () => {}, onLeg = () => {} } = {}) {
  const pitch = pitchDeg(rise, run);
  const tilt = idealTilt(pitch);
  const state = { leg: 0, steps, rise, run, rate, tilt, pitch, phase: "setup", time: 0, seated: false };
  const no = (why) => ({ ok: false, why });
  const yes = { ok: true, why: "" };

  /** Set the chair up for a carried descent: footrest down, top handle out, tracks swung out. */
  function prepare() {
    if (!chair.state.open) return no("The chair is folded.");
    if (chair.state.patient) return no("Somebody is sitting in it.");
    chair.set("footrest", "down");
    chair.set("topHandle", "extended");
    const r = chair.set("tracks", "deployed");
    if (r.ok) state.phase = "ready";
    return r;
  }

  function seat(patient) {
    const r = chair.seat(patient);
    if (r.ok) { state.seated = true; state.phase = "seated"; }
    return r;
  }

  function strap(which, on) {
    const r = chair.strap(which, on);
    if (r.ok && chair.state.straps.chest && chair.state.straps.legs) state.phase = "strapped";
    return r;
  }

  function start() {
    if (!chair.state.patient) return no("Nobody is in the chair.");
    if (!chair.state.straps.chest) return no("The chest straps are not done up.");
    const r = chair.startDown(steps, { mode: "track", crew: 1 });
    if (!r.ok) return r;
    chair.state.tilt = tilt;
    state.phase = "descending";
    state.time = 0;
    return yes;
  }

  function update(dt) {
    if (state.phase !== "descending") return [];
    state.time += dt;
    chair.update(dt, { tilt, rate });
    const ev = chair.take();
    const landed = ev.some((e) => e.type === "landing");
    if (landed) {
      state.phase = "landed";
      onLeg(state.leg);
    }
    if (ev.length) for (const e of ev) onEvent(e);
    return ev;
  }

  /** After landing on a half landing, run the next flight the same way. */
  function nextLeg() {
    if (state.phase !== "landed") return no("It is not on a landing yet.");
    state.leg++;
    chair.state.site = "level";
    state.phase = "strapped";
    return yes;
  }

  return { state, pitch, tilt, prepare, seat, strap, start, update, nextLeg,
    get phase() { return state.phase; },
    get carrySteps() { return state.steps; },
    get rate() { return state.rate; } };
}
