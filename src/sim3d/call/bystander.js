// bystander.js: the story's first collapse, a heat stroke on the quad with the player passing by
// (the campaignHeatStrokeSim screen). No kit and no radio: the player can talk and look, call 911,
// and drag the patient into the shade. Northwood PATROL takes over a minute after the 911 call.
// No Babylon: it moves whatever positions it is given. src/scripts/verifyBystander3d.mjs.

/** Seconds from the 911 call to PATROL taking over, and from then to the end of the call. */
export const PATROL_ETA_S = 60, HANDOVER_S = 6;
/** Calling later than this counts as having stood there thinking about it. */
export const HESITATED_S = 45;
const DRAG_MPS = 0.4; // [G] one untrained person dragging an adult by the armpits

export function createBystander({ patient, shade, you, pronouns, note, moved }) {
  const state = { now: 0, start: null, calledAt: null, drag: null, shaded: false, arrivedAt: null, over: false };
  const say = () => { state.calledAt = state.now; note('911: "Northwood PATROL is closer to you than we are. They are on their way."'); };
  function drag() {
    const at = patient.root.position;
    const dx = shade.x - at.x, dz = shade.z - at.z;
    state.drag = { from: { x: at.x, z: at.z }, dx, dz, t0: state.now, secs: Math.hypot(dx, dz) / DRAG_MPS, done: 0 };
    note(`You take ${pronouns.obj} under the arms and start dragging.`);
  }
  function update(t) {
    state.start ??= t;
    state.now = t;
    const d = state.drag;
    if (d && d.done < 1) {
      const k = Math.min(1, (t - d.t0) / d.secs), step = k - d.done, me = you();
      d.done = k;
      patient.root.position.x = d.from.x + d.dx * k; patient.root.position.z = d.from.z + d.dz * k;
      me.x += d.dx * step; me.z += d.dz * step;   // the player backs along with them
      if (k === 1) { state.shaded = true; moved(); note(`${pronouns.subj[0].toUpperCase()}${pronouns.subj.slice(1)} ${pronouns.subj === "they" ? "are" : "is"} out of the sun.`); }
    }
    if (state.calledAt != null && state.arrivedAt == null && t - state.calledAt >= PATROL_ETA_S) {
      state.arrivedAt = t;
      note("Two Northwood PATROL volunteers reach you, kneel down and take over.");
    }
    if (state.arrivedAt != null && t - state.arrivedAt >= HANDOVER_S) state.over = true;
  }
  return {
    update,
    /** Menu entries: on yourself or on the patient within reach. */
    entries(self, onPatient) {
      if (!self && !onPatient) return [];
      return [
        ...(state.calledAt == null ? [{ id: "call911", label: "Call 911", run: say }] : []),
        ...(onPatient && shade && !state.drag ? [{ id: "moveToShade", label: `Drag ${pronouns.obj} into the shade`, run: drag }] : []),
      ];
    },
    get over() { return state.over; },
    get calledAt() { return state.calledAt; },
    get arrivedAt() { return state.arrivedAt; },
    get dragActive() { return !!state.drag && state.drag.done < 1; },
    get dragEffort() { return state.drag && state.drag.done < 1 ? 0.65 + 0.35 * Math.abs(Math.sin((state.now - state.drag.t0) * 4)) : 0; },
    get outcome() { return { movedToShade: state.shaded, hesitated: state.calledAt != null && state.calledAt - state.start >= HESITATED_S }; },
  };
}
