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

// ── Tourniquet ──────────────────────────────────────────────────────────
// Where it goes: between the wound and the trunk, clear of the wound itself. [A] 4 cm clear.
export const TQ_CLEAR_M = 0.04;
const TURN = Math.PI * 2;
// Pixels of pull that take all the slack out of the strap. A feel setting.
export const STRAP_PX = 260;
// A tight strap closes the artery in about a turn and a quarter; each share of slack left in it
// costs the windlass more, and it only has so far to go. [A] Feel settings on a real device's
// behavior: a slack strap runs the rod out before the bleeding stops.
export const turnsNeeded = (tight) => (1.25 + (1 - tight) * 3) * TURN;
export const MAX_ANGLE = 2.5 * TURN;
// The rod drops into its clip when it is let go lying along the limb, within this angle.
export const CLIP_RAD = 0.6;
// A drag that turns back on itself is not winding.
const REVERSAL_RAD = 2.2;

/** A windlass tourniquet on a limb: where it was wrapped, how tight, how far the rod has turned. */
export function createTourniquet() {
  let at = null, tight = 0, angle = 0, locked = false, heading = null, wound = 0;
  return {
    get wrapped() { return at != null; }, get at() { return at; }, get tight() { return tight; },
    get angle() { return angle; }, get locked() { return locked; },
    /** `d` meters from the wound toward the trunk; `room` meters of limb there are above the wound. */
    wrap(d, room) { at = d; this.room = room; },
    /** Between the wound and the trunk. */
    get placed() { return at != null && at >= TQ_CLEAR_M && at <= this.room; },
    pull(px) { if (at != null && !locked) tight = Math.min(1, tight + Math.max(0, px) / STRAP_PX); },
    /** Take hold of the rod. It leaves the clip and keeps the turns it has. */
    grab() { if (at == null) return; locked = false; heading = null; wound = angle; },
    /** One mouse movement while holding the rod: circles wind it, either way round. */
    wind(dx, dy) {
      if (at == null || locked || Math.hypot(dx, dy) < 2) return;
      const next = Math.atan2(dy, dx);
      if (heading != null) {
        let turn = next - heading;
        turn -= TURN * Math.round(turn / TURN);
        if (Math.abs(turn) < REVERSAL_RAD) wound += turn;
      }
      heading = next;
      angle = Math.min(MAX_ANGLE, Math.abs(wound));
    },
    /** Let go: the rod catches in the clip if it lies along the limb, and otherwise spins back. */
    release() {
      if (at == null || locked) return;
      const off = Math.abs(angle - Math.PI * Math.round(angle / Math.PI));
      if (angle > Math.PI / 2 && off <= CLIP_RAD) { locked = true; angle = Math.PI * Math.round(angle / Math.PI); }
      else angle = 0;
    },
    /** The artery under it is closed. */
    get occluding() { return this.placed && angle >= turnsNeeded(tight) - 1e-9; },
  };
}
