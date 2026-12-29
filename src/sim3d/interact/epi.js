// epi.js: an epinephrine auto-injector as a thing with a state, rules only (no rendering, no DOM),
// so a plain Node check can drive it (src/scripts/verifyEpiAuto.mjs).
//
// Nothing here has an order. The blue cap can come off and go back on, the injector can be held
// either way up, carried, pushed against the thigh or have a thumb pushed into its end at any time:
//   cap on              the spring is held and nothing fires.
//   blue end down       the wrong end is against the leg and nothing fires.
//   orange end pushed   firmly on the thigh, cap off: it fires, through clothing.
//   thumb on the orange end and pushed: it fires into the thumb and the patient gets nothing.
//   pulled out early    before the hold is done, only part of the dose has gone in.
//   fired once          it is spent.
// The cap, the orange end, the outer thigh and the 3 second hold are the usual auto-injector
// instructions (Cleveland Clinic, "How to use an EpiPen"). How much goes in when it is pulled out
// early, and how hard a push has to be, are feel settings with no anchor.

export const DOSE_MG = 0.3;
export const HOLD_S = 3;
export const PUSH_M = 0.03;     // how far past touching the hand has to drive to fire it [G]
export const EARLY_PART = 0.4;  // what has gone in the moment it fires [G]

/** The part of the dose in after `held` seconds. */
export const delivered = (held) => Math.min(1, EARLY_PART + (1 - EARLY_PART) * (held / HOLD_S));

/** A new injector, safety on, orange end down. */
export function createInjector() {
  const s = { safety: true, down: "orange", spent: false, inside: false, held: 0 };
  return {
    state: s,
    uncap() { s.safety = false; },
    recap() { s.safety = true; },
    /** Turned end for end. Not with the needle in somebody. */
    flip() { if (!s.inside) s.down = s.down === "orange" ? "blue" : "orange"; },
    /** Its lower end driven firmly into the thigh. */
    push() {
      if (s.down !== "orange") return "blunt";
      if (s.safety) return "safety";
      if (s.spent) return "spent";
      s.spent = true; s.inside = true; s.held = 0;
      return "fired";
    },
    /** A thumb pushed hard into the orange end. */
    thumb() {
      if (s.safety) return "safety";
      if (s.spent) return "spent";
      s.spent = true;
      return "thumb";
    },
    tick(dt) { if (s.inside) s.held += dt; },
    /** Taken out of the leg: how long it was in and the milligrams that went, or null. */
    withdraw() {
      if (!s.inside) return null;
      s.inside = false;
      return { held: s.held, mg: Math.round(DOSE_MG * delivered(s.held) * 1000) / 1000 };
    },
  };
}
