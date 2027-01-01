// stationLife.js: the quiet parts of the station between calls. A service alert tone snaps the
// station lights on and wakes you if you are lying on a bunk. A bunk can be used to rest. A meal
// left on the day room table cools over time on the call clock. Pure state and rules, no Babylon
// and no DOM; the meshes and lights are in world/stationLifeView.js.
import { SERVICES } from "../audio/serviceTone.js";

// A hot meal stays hot for half a minute on the table, is cooling for the next minute and a half,
// and is cold after two minutes. [G] set so a player who waits at the station sees all three.
export const FOOD_HOT_S = 30;
export const FOOD_COLD_S = 120;

/** What happened to a meal put on the table at `placedAt`, as of `now`. Null when there is none. */
export function foodStage(placedAt, now) {
  if (placedAt == null) return null;
  const waited = Math.max(0, Number(now) - Number(placedAt));
  if (!(waited >= FOOD_HOT_S)) return "hot";
  return waited < FOOD_COLD_S ? "cooling" : "cold";
}

export function foodStageLabel(stage) {
  return stage === "hot" ? "hot" : stage === "cooling" ? "cooling" : stage === "cold" ? "cold" : "";
}

export function createStationLife({ now = () => 0 } = {}) {
  const state = { lights: false, resting: false, bunk: null, food: null, lastTone: null, toneAt: null, wokeAt: null };
  return {
    state,
    lightsOn: () => state.lights,
    setLights(on) { state.lights = !!on; return state.lights; },
    resting: () => state.resting,
    bunk: () => state.bunk,
    /** Lie down on bunk `id` (any stable number or name). */
    rest(bunk = 0) { state.resting = true; state.bunk = bunk; return true; },
    /** Get up from the bunk. */
    getUp() {
      if (!state.resting) return false;
      state.resting = false; state.bunk = null;
      return true;
    },
    /** A meal is put on the table now, or at `t`. */
    placeFood(t = now()) { state.food = { placedAt: Number(t) }; return state.food; },
    eatFood() {
      if (!state.food) return null;
      const eaten = state.food; state.food = null;
      return eaten;
    },
    foodStage(t = now()) { return foodStage(state.food?.placedAt, t); },
    /**
     * A service tone hits the station. It switches the lights on, and if the player is resting on
     * a bunk it gets them up. Returns { service, woke }.
     */
    alert(service, t = now()) {
      const svc = SERVICES.includes(service) ? service : "ems";
      const woke = state.resting;
      state.lights = true;
      state.resting = false;
      state.bunk = null;
      state.lastTone = svc;
      state.toneAt = Number(t);
      if (woke) state.wokeAt = Number(t);
      return { service: svc, woke };
    },
  };
}
