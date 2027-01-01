// impaledObject.js: an object stuck in a wound. Pure rules and text only, no DOM, no renderer and
// no physiology. The wound state is the one the call already has: a deep puncture on a limb or the
// neck. The player steadies the object and pads around it. Pulling it is refused and logged, and
// the object stays in place.

export const IMPALED_STEADY_S = 1.2;
export const IMPALED_PULL_M = 0.03;
export const IMPALED_HOLD_R_M = 0.018;
export const IMPALED_PAD_REACH_M = 0.065;
export const IMPALED_PAD_INNER_M = 0.012;
export const IMPALED_PADS = 4;

export const IMPALED_PULL_REASON = "Leave the object in place. Pulling it out can cause heavy bleeding.";
export const impaledActionLabel = (where) => `Steady the object and pad around the ${where} wound`;
export const impaledSteadyNote = (where) => `You hold the object still in the ${where} wound.`;
export const impaledDoneNote = (where) => `You steady the object and pack gauze around the ${where} wound. It stays in place.`;
export const impaledPullNote = (where) => `Leave the object in the ${where} wound. Pulling it out can cause heavy bleeding.`;
export const impaledReviewLine = (where) => `You steadied the object in the ${where} wound and padded around it.`;
export const impaledPullReviewLine = (where) => `You started to pull the object out of the ${where} wound, then stopped. It stays in place.`;

const LIMB_OR_NECK = new Set(["armR", "armL", "legR", "legL", "neck"]);

/** A deep puncture on a limb or neck is the existing wound state used for an impaled object. */
export function isImpaledWound(wound = {}) {
  return wound?.type === "puncture" && LIMB_OR_NECK.has(wound.loc);
}

/** Steadying and padding work, by hand. Returns "steady" once when steadying is complete. */
export function createImpaledWork({ holdS = IMPALED_STEADY_S, pads = IMPALED_PADS } = {}) {
  let steady = 0, steadyDone = false, padCount = 0, done = false;
  return {
    get steady() { return steady; },
    get steadyDone() { return steadyDone; },
    get pads() { return padCount; },
    get done() { return done; },
    /** Hold the object still: `on` says the hand is gripping it near the wound. */
    hold(dt, on) {
      if (done || steadyDone) return null;
      steady = on ? steady + Math.max(0, dt) : Math.max(0, steady - Math.max(0, dt) * 2);
      if (steady >= holdS) { steadyDone = true; return "steady"; }
      return null;
    },
    /** Place one pad around the object, `off` meters from its middle. */
    setPad(off) {
      if (!steadyDone || done) return false;
      if (off > IMPALED_PAD_REACH_M || off < IMPALED_PAD_INNER_M) return false;
      padCount++;
      if (padCount >= pads) done = true;
      return true;
    },
    reset() { steady = 0; steadyDone = false; padCount = 0; done = false; },
  };
}
