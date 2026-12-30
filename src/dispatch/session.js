// session.js: one dispatch shift: the core with the call generator, the caller and the crews
// attached. The workstation creates one of these and calls step(t) as sim time passes.
// Each module is attach<Name>(dispatch, opts) -> { step(t), dispose(), ... }.
import { gameMap } from "../sim3d/world/maps/gameMap.js";
import { createDispatch } from "./core/index.js";
import { attachGenerator } from "./generate/index.js";
import { attachCaller } from "./caller/index.js";
import { attachCrews } from "./radio/index.js";
import { attachFireground } from "./fireground/index.js";
import { attachTrafficControl } from "./police/traffic.js";
import { attachMci } from "../mci/controller.js";

export const SHIFT_VERSION = 1;

// saved: an earlier save() of a shift. Plain JSON, so it can go in browser storage or a file.
export function createDispatchSession({ map = gameMap(), rng = Math.random, saved = null, ...opts } = {}) {
  if (saved && saved.version !== SHIFT_VERSION) throw new Error("This saved shift is from another version.");
  const dispatch = createDispatch({ map, saved: saved?.core, ...opts });
  const generator = attachGenerator(dispatch, { rng, saved: saved?.generator });
  const caller = attachCaller(dispatch, { rng, saved: saved?.caller });
  const crews = attachCrews(dispatch, { rng, saved: saved?.crews });
  const fireground = attachFireground(dispatch, { saved: saved?.fireground });
  const traffic = attachTrafficControl(dispatch, { rng, saved: saved?.traffic });
  // Major incidents (mci/controller.js): state lives in the shared incident domains, so save() needs no change.
  const mci = attachMci(dispatch);
  return {
    dispatch, generator, caller, crews, fireground, traffic, mci,
    step(t) { dispatch.step(t); generator.step(t); caller.step(t); crews.step(t); fireground.step(t); traffic.step(t); },
    save: () => ({ version: SHIFT_VERSION, core: dispatch.save(), generator: generator.save(), caller: caller.save(), crews: crews.save(), fireground: fireground.save(), traffic: traffic.save() }),
    dispose() { generator.dispose(); caller.dispose(); crews.dispose(); fireground.dispose(); traffic.dispose(); },
  };
}
