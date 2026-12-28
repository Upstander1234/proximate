// rules.js: what hands-on trauma care does, as plain data and arithmetic. No DOM, no engine and no
// renderer here, so another front end can reuse it and node can check it
// (tools/browser/verifyTraumaRules.mjs). Nothing here writes physiology: the sessions call the 2D
// game's own procedures (directPressure, pack) once the hands have done the work.
import { woundDef } from "../../physio/wounds.js";

export const LIMBS = ["armR", "armL", "legR", "legL"];
export const SITE_NAME = { armR: "right arm", armL: "left arm", legR: "right thigh", legL: "left thigh",
  torso: "chest", abdo: "abdomen", neck: "neck", head: "scalp" };

/** Which side of the body a wound note puts it on, "left" or "right". Left when it does not say. */
export const sideOfNote = (note) => (/\bright\b/i.test(note ?? "") && !/\bleft\b/i.test(note ?? "") ? "right" : "left");

/** The wounds that can be seen bleeding: those the conditions declare with a bleed of their own. */
export function bleedingWounds(conditions = []) {
  const all = Object.assign({}, ...conditions.map((c) => c?.wounds ?? {}));
  return Object.entries(all).flatMap(([loc, w]) => {
    const d = woundDef(w);
    return d?.bleed > 0 ? [{ loc, type: w.type, severity: w.severity, bleed: d.bleed, side: sideOfNote(w.note) }] : [];
  });
}

/**
 * A wound that gauze can be packed into: deep, on a limb or at the neck. A chest or an abdomen is a
 * cavity with no floor to pack against, and a skull has none that should be pushed on.
 */
export const packable = (w) => (LIMBS.includes(w.loc) || w.loc === "neck")
  && (w.type === "puncture" || (w.type === "deformity" && w.severity === "open") || (w.type === "laceration" && w.severity === "major"));

// How hard is "firm": a share of the most the hand can press. A feel setting with no anchor.
export const FIRM = 0.6;
// How far from the middle of a wound a hand still covers it, meters: about half a palm. [A]
export const COVER_M = 0.035;
// How far from the middle a fingertip still goes into it, meters. [A]
export const INTO_M = 0.02;
// Pressure let off before the clot has formed loses it several times faster than it was built. [G]
const LOSS_RATE = 4;

/** Pressure held without a break. `needS` is the 2D procedure's own time. */
export function createHold(needS) {
  let held = 0, done = false;
  return {
    get held() { return held; }, get done() { return done; },
    /** Returns true once, on the step that finishes it. */
    update(dt, { on, pressing }) {
      if (done) return false;
      held = on && pressing >= FIRM ? held + dt : Math.max(0, held - dt * LOSS_RATE);
      if (held < needS) return false;
      done = true; return true;
    },
  };
}

// Pushes of gauze it takes to fill a wound to the top: a finger's length of gauze each. [A]
export const pushesToFill = (w) => (w.type === "puncture" && w.severity === "minor" ? 6 : 9);

/** Gauze fed into a wound a push at a time. */
export function createPacking(w) {
  const each = 1 / pushesToFill(w);
  let fill = 0;
  return {
    get fill() { return fill; }, get full() { return fill > 1 - each / 2; },
    /** A push `off` meters from the middle of the wound. Returns whether any gauze went in. */
    push(off) {
      if (off > INTO_M || this.full) return false;
      fill = Math.min(1, fill + each);
      return true;
    },
  };
}
