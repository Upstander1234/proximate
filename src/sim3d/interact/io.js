// io.js: placing an intraosseous needle with the hands, rules only (no rendering, no DOM). The
// landmark tolerance and the depth where the cortex gives are the 2D game's own (../../access.js
// ioTarget, ../../minigameRules.js ioJudge).
import { ioTarget } from "../../access.js";
import { ioJudge } from "../../minigameRules.js";

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/** Metres off the landmark that make one unit of the shared rules' "offset". [A] */
export const OFFSET_M = 0.04;
/** The drill's advance, depth per second, and how deep the needle rests once through the skin. [A] */
export const DRILL_PER_S = 0.22, SKIN_DEPTH = 0.2;

export const IO_SITES = Object.freeze({
  tibiaR: { region: "legR", label: "Right shin, below the knee" },
  tibiaL: { region: "legL", label: "Left shin, below the knee" },
  humerusR: { region: "armR", label: "Right shoulder, upper arm" },
  humerusL: { region: "armL", label: "Left shoulder, upper arm" },
  sternum: { region: "torso", label: "Breastbone" },
});

export function createDrive({ pat, distance }) {
  const t = ioTarget(pat);
  const s = { offset: distance / OFFSET_M, depth: 0, gave: false, seated: false };
  const onBone = () => Math.abs(s.offset) <= t.landmarkTol;
  return {
    state: s, target: t,
    /** Leaning on the driver puts the needle through the skin to rest on whatever is under it. */
    press(dt) { if (s.depth < SKIN_DEPTH) s.depth = Math.min(SKIN_DEPTH, s.depth + dt * 0.6); },
    /**
     * The trigger. Off the landmark the tip skates and never bites. Returns true the moment the
     * cortex gives way under it.
     */
    drill(dt) {
      if (s.depth < SKIN_DEPTH || !onBone()) return false;
      s.depth = clamp(s.depth + dt * DRILL_PER_S, 0, 1);
      if (!s.gave && s.depth >= t.popDepth - t.popBand / 2) { s.gave = true; return true; }
      return false;
    },
    get skating() { return s.depth >= SKIN_DEPTH && !onBone(); },
    /** "success", "landmark", "shallow" or "through", as the flush will show. */
    get verdict() { return ioJudge(s.offset, s.depth, t.landmarkTol, t.popDepth, t.popBand); },
  };
}
