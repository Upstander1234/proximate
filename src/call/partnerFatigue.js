// partnerFatigue.js: how long a partner has been on the chest and how their compressions wear.
// Pure rules. The clock is the call's own state.t (the compression clock partner.js already runs),
// so there is no second timer. Depth falls and rate drifts over each 30 seconds on the chest after
// the two minute ask. Nothing here touches the patient or writes a vital.
export const SWAP_ASK_S = 120;       // [G] first ask at about two minutes
export const SWAP_AGAIN_S = 120;     // [G] a second ask only after another two minutes ignored
export const WEAR_STEP_S = 30;       // [G] each step on the chest costs depth and drifts rate
export const SWAP_WINDOW_S = 15;     // [G] a swap inside this window resets the wear
export const PARTNER_DEPTH_CM = 5.5; // [G] steady target before wear
export const PARTNER_RATE = 110;     // [G] steady target before wear

const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));

/** Whole 30 second steps of wear after the first two minute ask. */
export function wearStep(seconds) {
  if (!(seconds > SWAP_ASK_S)) return 0;
  return Math.max(0, Math.floor((seconds - SWAP_ASK_S) / WEAR_STEP_S));
}

/** Composite compression quality, 1 at the start and falling with each step. */
export function partnerQualityAt(seconds) {
  return clamp(1 - wearStep(seconds) * 0.12, 0.35, 1);
}

/** Compression depth in cm. Falls 0.5 cm each 30 second step, to a 2.5 cm floor. */
export function partnerDepthAt(seconds) {
  return Math.max(2.5, PARTNER_DEPTH_CM - wearStep(seconds) * 0.5);
}

/** Compression rate a minute. Drifts 5 a minute each step, to 140. */
export function partnerRateAt(seconds) {
  return Math.min(140, PARTNER_RATE + wearStep(seconds) * 5);
}

/**
 * Tracks one continuous stretch on the chest. begin(t) starts the stretch, end() clears it,
 * notice(t) returns "ask", "again" or "wear" when a line is due, and swap(t) resets the wear when
 * the player takes over inside the short window.
 */
export function createPartnerFatigue() {
  let onSince = null, asked = false, nextAsk = null, swapUntil = null, lastStep = 0;
  const elapsed = (t) => (onSince == null ? 0 : Math.max(0, t - onSince));
  return {
    begin(t) {
      if (onSince != null) return false;
      onSince = t; asked = false; nextAsk = t + SWAP_ASK_S; swapUntil = null; lastStep = 0;
      return true;
    },
    end() { onSince = null; asked = false; nextAsk = null; swapUntil = null; lastStep = 0; },
    /** Time off the chest (a rhythm check) does not count as time on it. */
    hold(dt) { if (onSince != null) { onSince += dt; if (nextAsk != null) nextAsk += dt; } },
    elapsed,
    quality(t) { return partnerQualityAt(elapsed(t)); },
    depth(t) { return partnerDepthAt(elapsed(t)); },
    rate(t) { return partnerRateAt(elapsed(t)); },
    step(t) { return wearStep(elapsed(t)); },
    /** What the partner should say right now, or null. Still compressing while they say it. */
    notice(t) {
      if (onSince == null) return null;
      if (t >= nextAsk) {
        const first = !asked;
        asked = true; nextAsk = t + SWAP_AGAIN_S; swapUntil = t + SWAP_WINDOW_S;
        return first ? "ask" : "again";
      }
      if (asked) {
        const s = wearStep(elapsed(t));
        if (s > lastStep) { lastStep = s; return "wear"; }
      }
      return null;
    },
    /** The player takes the chest within the short window: the next stretch starts fresh. */
    swap(t) {
      const inside = swapUntil != null && t <= swapUntil;
      if (inside) { onSince = null; asked = false; nextAsk = null; swapUntil = null; lastStep = 0; }
      return inside;
    },
  };
}

/** The partner's short lines, in their own words. Never a substitute for the action. */
export const SWAP_LINES = Object.freeze({
  ask: "Two minutes. Swap me out when you can.",
  again: "I'm still on the chest and I'm fading. Swap me out.",
  wear: "I'm still going, but my depth is falling.",
});
