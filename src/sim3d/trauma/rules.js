// rules.js: what hands-on trauma care does, as plain data and arithmetic. No DOM, no engine and no
// renderer here, so another front end can reuse it and node can check it
// (tools/browser/verifyTraumaRules.mjs). Nothing here writes physiology: the sessions call the 2D
// game's own procedures (directPressure, pack) once the hands have done the work.
import { woundDef } from "../../physio/wounds.js";
import { ankleFinding } from "../../campaign/ankle.js";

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

/** A wound that clothes can lie over. A scalp and a neck are bare already. */
export const cuttable = (w) => LIMBS.includes(w.loc) || w.loc === "torso" || w.loc === "abdo";

// How far past the end of the cut the blades can be and still be in the slit, and how far to the
// side of the line they can wander, meters. Feel settings with no anchor.
const BITE_M = 0.035, ASTRAY_M = 0.035;

/** Trauma shears run up a line of cloth `length` meters long, from 0. */
export function createCut(length) {
  let cut = 0;
  return {
    /** The blades are `s` meters up the line and `off` meters to the side. Returns how much was cut. */
    push(s, off = 0) {
      if (s <= cut || s > cut + BITE_M || Math.abs(off) > ASTRAY_M) return 0;
      const gain = Math.min(s, length) - cut;
      cut += gain;
      return gain;
    },
    get length() { return length; },
    get at() { return cut; },
    get done() { return cut >= length - 1e-6; },
  };
}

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

// ── Splint ──────────────────────────────────────────────────────────────
/** Limbs that want immobilizing: a deformity or swelling the conditions declare, or a sprained ankle. */
export function splintable(conditions = [], condKey = null) {
  const all = Object.assign({}, ...conditions.map((c) => c?.wounds ?? {}));
  const out = Object.entries(all)
    .filter(([loc, w]) => LIMBS.includes(loc) && ["deformity", "swelling", "tenderness"].includes(w.type))
    .map(([loc, w]) => ({ loc, type: w.type, side: sideOfNote(w.note), name: SITE_NAME[loc] }));
  if (ankleFinding(condKey, "legR")) {
    out.push({ loc: "ankleR", type: "sprain", side: "right", name: "right ankle" });
  }
  return out;
}

// Length of the padded splint used on each place, meters: a long board for a leg, a folded SAM
// splint for an arm or an ankle. [A]
export const splintLength = (loc) => (loc.startsWith("leg") ? 0.9 : loc.startsWith("arm") ? 0.45 : 0.5);
// It has to reach this far past the injury both ways, and a tie has to sit this far off it. [A]
export const SPLINT_MARGIN_M = 0.1, TIE_CLEAR_M = 0.06;
// A tie that holds without cutting off the limb below it, as a share of the pull. [G]
export const SNUG_MIN = 0.4, SNUG_MAX = 0.85;

/** A splint laid along a limb and tied to it. Places are meters from the injury, toward the trunk. */
export function createSplint(length) {
  let at = null;
  const ties = [];
  const good = (t) => t.snug >= SNUG_MIN && t.snug <= SNUG_MAX;
  return {
    length, ties,
    get at() { return at; }, get laid() { return at != null; },
    lay(c) { at = c; },
    get covers() { return at != null && Math.abs(at) <= length / 2 - SPLINT_MARGIN_M; },
    /** The tie under the hand at `d`, or a new one there. Null off the end of the splint. */
    tie(d) {
      if (at == null || Math.abs(d - at) > length / 2) return null;
      let t = ties.find((x) => Math.abs(x.d - d) < 0.035);
      if (!t && ties.length < 6) ties.push(t = { d, snug: 0 });
      return t ?? null;
    },
    pull(t, px) { t.snug = Math.max(0, Math.min(1, t.snug + px / STRAP_PX)); },
    /** It holds the injury still: long enough both ways, tied above and below, neither slack nor cutting. */
    get holds() {
      return this.covers && ties.every((t) => t.snug <= SNUG_MAX)
        && ties.some((t) => good(t) && t.d >= TIE_CLEAR_M) && ties.some((t) => good(t) && t.d <= -TIE_CLEAR_M);
    },
  };
}

// ── Cervical collar ─────────────────────────────────────────────────────
/** Spinal control goes with any injury the conditions declare: the 2D game's own rule for a collar. */
export const collarIndicated = (conditions = []) => conditions.some((c) => Object.keys(c?.wounds ?? {}).length > 0);
// Chin support height of the adjustable collar at its three settings, meters. [A]
export const COLLAR_HEIGHTS = [0.06, 0.075, 0.09];
// Drag that moves the chin support one setting, pixels. A feel setting.
export const COLLAR_STEP_PX = 90;
// How tight the strap may be, as a share of the pull: the 2D procedure's own window (collarSnug).
export const COLLAR_SNUG_MIN = 0.37, COLLAR_SNUG_MAX = 0.73;

/** A collar on one patient whose neck takes setting `need`: sized, put round the neck, strapped. */
export function createCollar(need) {
  let setting = 0, wrapped = false, snug = 0;
  return {
    need,
    get size() { return Math.round(setting); }, get height() { return COLLAR_HEIGHTS[Math.round(setting)]; },
    get wrapped() { return wrapped; }, get snug() { return snug; },
    /** Pull the chin support out (positive) or push it in. Fixed once the collar is on. */
    adjust(px) { if (!wrapped) setting = Math.max(0, Math.min(COLLAR_HEIGHTS.length - 1, setting + px / COLLAR_STEP_PX)); },
    wrap() { wrapped = true; },
    pull(px) { if (wrapped) snug = Math.max(0, Math.min(1, snug + px / STRAP_PX)); },
    get fits() { return Math.round(setting) === need; },
    /** On, the right size, and neither slack nor cutting. */
    get holds() { return wrapped && this.fits && snug >= COLLAR_SNUG_MIN && snug <= COLLAR_SNUG_MAX; },
  };
}

// ── Vented chest seal ───────────────────────────────────────────────────
// How far from the middle of the hole the seal may be laid and still cover it, meters: a seal is
// about 15 cm across and wants a few centimeters of skin all round. [A]
export const SEAL_REACH_M = 0.04;
// Gauze travel over the wound that leaves the skin dry, and the travel past which a press counts as
// a wipe, meters. Feel settings.
export const WIPE_M = 0.25, WIPE_MOVED_M = 0.012;
// The share of the breath cycle spent breathing in (call/patientRuntime.js).
export const EXHALE_FROM = 0.4;

/** One seal for one hole. It stays on dry skin, over the hole, laid as the chest falls. */
export function createSeal() {
  let run = 0, done = false;
  return {
    get wiped() { return Math.min(1, run / WIPE_M); }, get done() { return done; },
    moved: (travel) => travel > WIPE_MOVED_M,
    wipe(m) { run += m; },
    lay({ off, exhaling }) {
      const got = off > SEAL_REACH_M ? "off" : run < WIPE_M ? "wet" : !exhaling ? "air" : "sealed";
      if (got === "sealed") done = true;
      return got;
    },
  };
}

/** A hole in the chest wall wants a seal. */
export const sealable = (w) => w.loc === "torso" && w.type === "puncture";
