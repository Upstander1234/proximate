// stretcher.js: the cot, as state and rules with no renderer attached (proposal
// spike S8). Heights, rails, backrest, straps, brake and loading; refusals come
// back as something the player can read, so the screen never needs a printed rule.
//
// Reference, dimensions only: a US power cot in the 318 kg (700 lb) class.
// Mattress top 0.34 m at its lowest and 1.02 m at its highest, working height
// 0.75 m, overall 2.0 m by 0.6 m (src/sim3d/world/dimensions.js).
import { COT_MIN_HEIGHT_M, COT_MATTRESS_TOP_M, COT_MAX_HEIGHT_M, COT_FLOOR_H_M, COT_LENGTH_M, COT_WIDTH_M } from "../world/dimensions.js";
export { COT_LENGTH_M, COT_WIDTH_M };

/**
 * Mattress-top heights, low to high, in meters, with the 0.75 m working height as a stop.
 * Approximation: the published figures are the two limits and the number of stops, not the
 * spacing, so these are spaced between 0.34 and 1.02 with 0.75 included.
 */
export const HEIGHTS = [COT_MIN_HEIGHT_M, 0.44, 0.54, 0.63, COT_MATTRESS_TOP_M, 0.84, 0.93, COT_MAX_HEIGHT_M];

/** Seconds per height step. Approximation: a full powered travel is about 9 to 12 s over the seven steps. */
export const TRAVEL_S = 1.6;

/** Seconds to roll the cot into the mount and lock it, or back out. */
export const LOAD_S = 6;

/** Box floor of the Type III ambulance, in meters above the ground. */
export const FLOOR_H = COT_FLOOR_H_M;

/**
 * The only height the cot can roll into the mount from: its frame has to meet the
 * floor. Taken from FLOOR_H rather than written down, so moving the floor moves it.
 */
export const LOAD_HEIGHT_INDEX = HEIGHTS.reduce(
  (best, h, i) => (Math.abs(h - FLOOR_H) < Math.abs(HEIGHTS[best] - FLOOR_H) ? i : best), 0);

/**
 * site: where the cot starts. A truck in quarters has its cot in the mount, so
 * the scene can begin there and the player rolls it out; "ground" is a cot
 * already out.
 */
export function createStretcher({ heightIndex = 0, patient = null, site = "ground" } = {}) {
  const inMountAtStart = site === "mount";
  const state = {
    heightIndex: inMountAtStart ? LOAD_HEIGHT_INDEX : heightIndex,
    moving: null, railL: "up", railR: "up", backrestDeg: 0,
    patient, strapped: false, locked: inMountAtStart, site,
    loadProgress: inMountAtStart ? 1 : 0, brake: true,
  };
  let load = null;   // { dir: 1 into the mount, -1 out of it, left: seconds }

  const inMount = () => state.site === "mount";
  const busy = () => !!state.moving || !!load;

  function move(step) {
    if (inMount() || state.moving || load) return false;
    const to = state.heightIndex + step;
    if (to < 0 || to >= HEIGHTS.length) return false;
    state.moving = { from: state.heightIndex, to, left: TRAVEL_S };
    return true;
  }

  function canLoad() {
    if (!state.patient) return { ok: false, why: "Nobody is on the cot." };
    if (!state.strapped) return { ok: false, why: "The patient is not strapped in." };
    if (state.railL !== "up" || state.railR !== "up") return { ok: false, why: "Put the side rails up first." };
    if (state.heightIndex !== LOAD_HEIGHT_INDEX) return { ok: false, why: "The cot is not at the floor height." };
    if (inMount()) return { ok: false, why: "The cot is already in the ambulance." };
    if (state.site !== "ground") return { ok: false, why: "The cot is already in the ambulance." };
    if (busy()) return { ok: false, why: "Wait for the cot to finish moving." };
    return { ok: true, why: "" };
  }

  return {
    state,
    height: () => HEIGHTS[state.heightIndex],
    raise: () => move(1),
    lower: () => move(-1),

    update(dt) {
      if (state.moving) {
        state.moving.left -= dt;
        if (state.moving.left <= 0) { state.heightIndex = state.moving.to; state.moving = null; }
        return;
      }
      if (load) {
        load.left -= dt;
        const done = Math.min(1, Math.max(0, 1 - load.left / LOAD_S));
        state.loadProgress = load.dir > 0 ? done : 1 - done;
        if (load.left <= 0) {
          if (load.dir > 0) { state.site = "mount"; state.locked = true; state.brake = true; state.loadProgress = 1; }
          else { state.site = "ground"; state.locked = false; state.loadProgress = 0; }
          load = null;
        }
      }
    },

    rail(side, position) {
      if (side !== "L" && side !== "R") return false;
      if (position !== "up" && position !== "down") return false;
      if (inMount() && position === "down") return false;
      state[side === "L" ? "railL" : "railR"] = position;
      return true;
    },

    /** Sit the patient up. Nothing to sit up without one. */
    backrest(deg) {
      if (!state.patient) return false;
      state.backrestDeg = Math.max(0, Math.min(73, deg));
      return true;
    },

    loadPatient(p) {
      if (state.patient) return false;
      state.patient = p;
      return true;
    },

    strap(on) {
      if (load && !on) return false;
      state.strapped = !!on;
      return true;
    },

    canLoad,

    startLoad() {
      if (!canLoad().ok) return false;
      load = { dir: 1, left: LOAD_S };
      state.loadProgress = 0;
      return true;
    },

    startUnload() {
      if (!inMount() || load) return false;
      load = { dir: -1, left: LOAD_S };
      state.loadProgress = 1;
      return true;
    },

    rolling: () => state.site === "ground" && !state.brake && !load,

    setBrake(on) {
      if (inMount() && !on) return false;
      state.brake = !!on;
      return true;
    },

    /** One line for the player, from the state itself. */
    describe() {
      const h = state.heightIndex;
      const level = h === 0 ? "low" : h === HEIGHTS.length - 1 ? "high" : h === LOAD_HEIGHT_INDEX ? "at floor height" : "part raised";
      const rails = state.railL === "up" && state.railR === "up" ? "rails up"
        : state.railL === "down" && state.railR === "down" ? "both rails down"
          : `${state.railL === "down" ? "left" : "right"} rail down`;
      const who = state.patient ? (state.strapped ? "patient strapped" : "patient not strapped") : "empty";
      const where = state.site === "mount" ? "locked in the ambulance" : `brake ${state.brake ? "on" : "off"}`;
      return `Cot ${level}, ${rails}, ${who}, ${where}.`;
    },
  };
}
