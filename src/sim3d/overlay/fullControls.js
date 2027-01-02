// fullControls.js: the one switch that keeps a picked Medical Education case on the 2D full
// controls. A case that has no 3D way to finish it stays there; every other case runs in 3D.
// The two choking calls are staged in 3D but marked `shift: false` because nothing in 3D clears
// an airway yet (no back blows, thrusts or Magill), so they keep the 2D path for now.
import { STAGING } from "../call/scenario3d.js";

/** Named switch: cases that still open the 2D full controls behind the 3D view. */
export const LEGACY_2D_FULL_CONTROLS = Object.freeze(
  new Set(Object.keys(STAGING).filter((k) => STAGING[k].shift === false))
);

/** True only for a case that genuinely cannot finish in 3D yet. */
export const usesLegacy2dFullControls = (key) => LEGACY_2D_FULL_CONTROLS.has(key);
