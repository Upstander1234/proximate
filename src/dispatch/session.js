// session.js: one dispatch shift: the core with the call generator, the caller and the crews
// attached. The workstation creates one of these and calls step(t) as sim time passes.
// Each module is attach<Name>(dispatch, opts) -> { step(t), dispose(), ... }.
import { gameMap } from "../sim3d/world/maps/gameMap.js";
import { createDispatch } from "./core/index.js";
import { attachGenerator } from "./generate/index.js";
import { attachCaller } from "./caller/index.js";
import { attachCrews } from "./radio/index.js";

export function createDispatchSession({ map = gameMap(), rng = Math.random, ...opts } = {}) {
  const dispatch = createDispatch({ map, ...opts });
  const generator = attachGenerator(dispatch, { rng });
  const caller = attachCaller(dispatch, { rng });
  const crews = attachCrews(dispatch, { rng });
  return {
    dispatch, generator, caller, crews,
    step(t) { dispatch.step(t); generator.step(t); caller.step(t); crews.step(t); },
    dispose() { generator.dispose(); caller.dispose(); crews.dispose(); },
  };
}
