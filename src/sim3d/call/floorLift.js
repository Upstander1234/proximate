// floorLift.js: the two-person floor lift of a supine patient onto the cot, and the slow, rough
// drag one rescuer is left with. Pure state machine: no Babylon, no DOM, no physiology.
//
// Two rescuers bend, take the patient under the arms and at the knees, wait for the spoken count,
// lift, carry to the cot and set the patient down. One rescuer drags the patient by the shoulders:
// slower, rougher and recorded as worse. Hand places and grip phases are exposed for the scene to
// draw the player's own hands and the partner's hands on the patient.
import { COT_MATTRESS_TOP_M } from "../world/dimensions.js";

export const BEND_S = 1.5;        // seconds to bend down and reach under the patient
export const GRIP_S = 1.1;        // seconds to take hold under the arms and at the knees
export const LIFT_S = 1.8;        // seconds from taking the weight to the patient clear of the floor
export const CARRY_S = 0.8;       // base seconds to move the patient over to the cot
export const CARRY_PER_M_S = 0.45; // extra seconds for each meter between patient and cot
export const SET_S = 1.2;         // seconds to lower the patient onto the cot
export const DRAG_S = 4.6;        // base seconds for a one-rescuer drag
export const DRAG_PER_M_S = 1.2;  // extra seconds for each meter dragged

export const TWO_RESCUER_PHASES = Object.freeze(["bend", "grip", "count", "lift", "carry", "set", "done"]);
export const ONE_RESCUER_PHASES = Object.freeze(["drag", "done"]);
export const LIFT_PHASES = Object.freeze(["idle", ...TWO_RESCUER_PHASES, "drag"]);
export const LIFT_MODES = Object.freeze(["two", "drag"]);

/** Hand places in words for the scene: left hand under the arms, right hand at the knees. */
export const HAND_PLACES = Object.freeze({
  two: Object.freeze({ left: "underArms", right: "knees" }),
  drag: Object.freeze({ left: "underArms", right: "underArms" }),
});

const blank = () => ({
  active: false, mode: null, phase: "idle", phaseT: 0, elapsed: 0, total: 0,
  distance: 0, quality: null, slow: false, worse: false, passedCount: false, result: null,
});

const clampDistance = (distance) => (Number.isFinite(distance) && distance > 0 ? distance : 0);

/** Seconds a phase takes. The count phase has no fixed duration; it waits for the count. */
export function phaseDuration(mode, phase, distance = 0) {
  if (mode === "drag") return phase === "drag" ? DRAG_S + clampDistance(distance) * DRAG_PER_M_S : 0;
  switch (phase) {
    case "bend": return BEND_S;
    case "grip": return GRIP_S;
    case "count": return Infinity;
    case "lift": return LIFT_S;
    case "carry": return CARRY_S + clampDistance(distance) * CARRY_PER_M_S;
    case "set": return SET_S;
    default: return 0;
  }
}

/**
 * Which hands are on the patient, where, and how hard they grip.
 * Two rescuers: left hand under the arms and right hand at the knees. One rescuer: both under
 * the arms for the drag. Grip is 0..1: bend/reach is light, grip through carry is firm, and set
 * loosens as the patient lands on the cot.
 */
export function handGrip(state) {
  const s = state ?? {};
  if (!s.mode || (!s.active && s.phase !== "done")) {
    return { active: false, mode: null, phase: s.phase ?? "idle", contact: false, grip: 0,
      left: null, right: null, handPhase: "none" };
  }
  const places = HAND_PLACES[s.mode];
  if (s.phase === "done" || !s.active) {
    return { active: false, mode: s.mode, phase: s.phase, contact: false, grip: 0,
      left: places.left, right: places.right, handPhase: "released" };
  }
  if (s.mode === "drag") {
    return { active: true, mode: "drag", phase: s.phase, contact: true, grip: 0.8,
      left: places.left, right: places.right, handPhase: "drag" };
  }
  switch (s.phase) {
    case "bend": return { active: true, mode: "two", phase: s.phase, contact: false, grip: 0.15,
      left: places.left, right: places.right, handPhase: "reach" };
    case "grip":
    case "count": return { active: true, mode: "two", phase: s.phase, contact: true, grip: 1,
      left: places.left, right: places.right, handPhase: "grip" };
    case "lift": return { active: true, mode: "two", phase: s.phase, contact: true, grip: 1,
      left: places.left, right: places.right, handPhase: "lift" };
    case "carry": return { active: true, mode: "two", phase: s.phase, contact: true, grip: 1,
      left: places.left, right: places.right, handPhase: "carry" };
    case "set": return { active: true, mode: "two", phase: s.phase, contact: true, grip: 0.35,
      left: places.left, right: places.right, handPhase: "release" };
    default: return { active: false, mode: s.mode, phase: s.phase, contact: false, grip: 0,
      left: places.left, right: places.right, handPhase: "none" };
  }
}

/**
 * createFloorLift({ now, note, record, partnerName })
 * note(text): a line for the call feed. record(kind, extra): the call's own record.
 */
export function createFloorLift({ now = () => 0, note = () => {}, record = () => {}, partnerName = "Partner" } = {}) {
  const st = blank();
  const name = String(partnerName || "Partner");

  function emit(event, extra = {}) {
    record("floorLift", { event, mode: st.mode, phase: st.phase, ...extra });
  }
  function finish(result) {
    st.active = false;
    st.phase = "done";
    st.phaseT = 0;
    st.quality = result.quality;
    st.slow = result.slow;
    st.worse = result.worse;
    st.result = { ...result, setHeightM: COT_MATTRESS_TOP_M };
    emit("done", { result: st.result, quality: result.quality, slow: result.slow, worse: result.worse,
      setHeightM: COT_MATTRESS_TOP_M, duration: st.total });
    return st.result;
  }
  function enterPhase(phase) {
    const from = st.phase;
    st.phase = phase;
    st.phaseT = 0;
    emit("phase", { from, to: phase, at: st.total });
    if (phase === "grip") note("You both take hold under the arms and at the knees.");
    else if (phase === "count") note(`${name}: "Ready when you are. Waiting on your count."`);
    else if (phase === "lift") note("You lift the patient clear of the floor.");
    else if (phase === "carry") note("You carry the patient over to the cot.");
    else if (phase === "set") note("You lower the patient onto the cot.");
    return phase;
  }

  function start({ two = true, distance = 1.5 } = {}) {
    if (st.active) return { ok: false, reason: "A floor lift is already under way.", state: st };
    Object.assign(st, blank());
    st.active = true;
    st.mode = two ? "two" : "drag";
    st.phase = st.mode === "two" ? "bend" : "drag";
    st.distance = clampDistance(distance);
    emit("start", { two: !!two, distance: st.distance, phase: st.phase });
    if (st.mode === "two") {
      note("You both bend over the patient.");
      note(`${name}: "Under the arms and at the knees."`);
    } else {
      note("You try to move the patient alone. It is a drag, slow and rough on them.");
      emit("phase", { from: "idle", to: "drag", at: 0 });
    }
    return { ok: true, state: st };
  }

  function update(dt = 0, t = now(), { countReady = false, consume = null } = {}) {
    void t;
    if (!st.active) return { done: !!(st.result && st.phase === "done"), active: false, phase: st.phase, state: st, result: st.result };
    let left = Math.max(0, Number.isFinite(dt) ? dt : 0);
    let guard = 0;
    while (st.active && guard++ < 16) {
      if (st.phase === "count") {
        if (!countReady) break;
        if (typeof consume === "function" && consume() === false) break;
        if (!st.passedCount) st.passedCount = true;
        st.phaseT = 0;
        enterPhase("lift");
        continue;
      }
      const need = phaseDuration(st.mode, st.phase, st.distance);
      const room = need - st.phaseT;
      if (left < room) {
        st.phaseT += left;
        st.elapsed += left;
        st.total += left;
        break;
      }
      // Finish the current phase and carry the leftover time into the next one.
      st.phaseT += room;
      st.elapsed += room;
      st.total += room;
      left = Math.max(0, left - room);
      if (st.mode === "drag" && st.phase === "drag") {
        finish({ mode: "drag", quality: "drag", slow: true, worse: true, completed: true, duration: st.total });
        note("You drag the patient to the cot. It is slow and rough.");
        break;
      }
      if (st.mode === "two") {
        if (st.phase === "bend") { enterPhase("grip"); continue; }
        if (st.phase === "grip") { enterPhase("count"); break; }
        if (st.phase === "lift") { enterPhase("carry"); continue; }
        if (st.phase === "carry") { enterPhase("set"); continue; }
        if (st.phase === "set") {
          finish({ mode: "two", quality: "correct", slow: false, worse: false, completed: true, duration: st.total });
          note("You set the patient on the cot.");
          break;
        }
      }
      break;
    }
    return { done: !st.active && !!st.result, active: st.active, phase: st.phase, state: st, result: st.result };
  }

  function reset() {
    Object.assign(st, blank());
    return st;
  }

  return {
    get state() { return st; },
    start, update, reset,
    handGrip: () => handGrip(st),
  };
}
