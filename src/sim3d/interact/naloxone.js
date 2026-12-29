// naloxone.js: a two-spray carton of intranasal naloxone as state, not as steps. What can be done
// follows from the thing itself: a closed flap hides the cards, a sealed card holds its sprayer in,
// one plunger press empties a sprayer wherever its nozzle happens to be. Nothing here orders the
// actions. The facts that matter (foil peeled, nozzle in one nostril, one press, no priming) are
// those of the nasal spray label [A]. Distances are feel settings with no anchor [G].
export const NALOXONE = { id: "naloxone_in", doseMg: 4, sprays: 2 };
export const FLAP_M = 0.03;   // hand travel that swings the flap from shut to open
export const PEEL_M = 0.05;   // hand travel that takes the foil right off
export const IN_M = 0.007;    // the nozzle this close to a nostril goes into it
export const OUT_M = 0.022;   // and has to be drawn this far to come out again

const clamp01 = (v) => Math.max(0, Math.min(1, v));

export function createCarton() {
  const unit = () => ({ where: "box", peel: 0, spent: false, in: null }); // where: box, card, free, gone
  const state = { flap: 0, units: Array.from({ length: NALOXONE.sprays }, unit) };
  const open = () => state.flap >= 0.6;
  const at = (i, where) => (state.units[i]?.where === where ? state.units[i] : null);
  return {
    state,
    get open() { return open(); },
    /** Meters of pull on the flap: positive opens, negative shuts. */
    swing(m) { state.flap = clamp01(state.flap + m / FLAP_M); },
    take(i) { const u = at(i, "box"); if (!u || !open()) return false; u.where = "card"; return true; },
    /** A card goes back as it is: foil once peeled stays peeled. */
    putBack(i) { const u = at(i, "card"); if (!u || !open()) return false; u.where = "box"; return true; },
    peel(i, m) { const u = at(i, "card"); if (u && m > 0) u.peel = clamp01(u.peel + m / PEEL_M); return state.units[i].peel; },
    lift(i) { const u = at(i, "card"); if (!u || u.peel < 1) return false; u.where = "free"; return true; },
    /** `away` is how far the nozzle's tip is from each nostril, meters: { right, left }. */
    aim(i, away) {
      const u = at(i, "free");
      if (!u) return null;
      if (u.in && away[u.in] > OUT_M) u.in = null;
      u.in ??= ["right", "left"].find((n) => away[n] <= IN_M) ?? null;
      return u.in;
    },
    /** The thumb on the plunger. Null when there is no loaded sprayer in the hand to press. */
    press(i) {
      const u = at(i, "free");
      if (!u || u.spent) return null;
      u.spent = true;
      return { inside: !!u.in, target: u.in, mg: u.in ? NALOXONE.doseMg : 0 };
    },
    /** A sprayer that has been fired can be let go of for good. */
    discard(i) { const u = at(i, "free"); if (!u?.spent) return false; u.where = "gone"; u.in = null; return true; },
    get boxEmpty() { return state.units.every((u) => u.where !== "box"); },
    get used() { return state.units.every((u) => u.where === "gone"); },
  };
}
