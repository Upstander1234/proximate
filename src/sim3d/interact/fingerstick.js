// fingerstick.js: taking a capillary sample from a finger. Rules only, no rendering and no DOM,
// so a plain Node check can drive them (src/scripts/verifyFingerstick.mjs). What the meter then
// shows is src/call/glucometer.js, shared with the 2D minigame; this file is only about what the
// hands did to the finger.
//
// What the player does, and what each part of it costs. Every item is WHO's "Guidelines on
// drawing blood: best practices in phlebotomy" (2010), chapter 6 and its capillary job aid,
// except where marked [A].
//
//   which finger   The middle or ring finger. The thumb and index are avoided because of
//                  calluses, the little finger because the tissue is thin. A callused tip takes
//                  the same lancet and gives less blood; a 2.2 mm lancet in a little finger is
//                  reaching for bone.
//   where on it    "On the side of the ball of the finger perpendicular to the lines of the
//                  fingerprint." The centre of the ball is both the most densely innervated part
//                  of the fingertip and the part with the distal phalanx closest underneath, so
//                  it hurts more and gains nothing.
//   how deep       A finger-prick "should not go beyond 2.4 mm"; the adult setting is 2.2 mm and
//                  a child between six months and eight years is 1.5 mm. Too shallow and the drop
//                  will not come; too deep and the stick hurts and reaches tissue it need not.
//   the stroke     "One quick, continuous and deliberate stroke", so that the first stick is the
//                  only stick.
//   the alcohol    "Apply alcohol to the entry site and allow to air dry." Lancing through wet
//                  alcohol dilutes the drop and stings.
//   the first drop "Wipe away the first drop of blood because it may be contaminated with tissue
//                  fluid or debris (sloughing skin)."
//   the squeeze    "Avoid squeezing the finger too tightly": it dilutes the specimen with tissue
//                  fluid and makes haemolysis more likely.
//
// Nothing here tells the player any of that. The lancet fires wherever it is held, at whatever
// depth the dial is left on, and the consequences arrive as a drop that will not come, a patient
// who pulls their hand back, and a number that reads low.
import { shortfall } from "../../call/glucometer.js";

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/** WHO's ceiling for a finger-prick, in millimetres: past this the lancet is reaching for bone. */
export const DEPTH_MAX_MM = 2.4;
/** WHO's settings: an adult, and a child between six months and eight years. */
export const DEPTH_ADULT_MM = 2.2;
export const DEPTH_CHILD_MM = 1.5;
/** The dial's own travel, so the player can set it wrong in both directions. [A] */
export const DEPTH_DIAL = [0.8, 3.0];
/** Below this the skin is barely broken and no useful drop forms. [A] */
export const DEPTH_MIN_USEFUL_MM = 1.2;

/**
 * The five fingers of the hand the player is working on.
 *   yield   how readily blood comes through that tip's skin, as a multiple [A]
 *   sting   how much a stick there hurts, as a multiple [A]
 *   why     what the player would find out the hard way
 * Middle and ring are WHO's own choice and are the 1.0 both scales are set against.
 */
export const FINGERS = Object.freeze({
  thumb: { yield: 0.65, sting: 1.0, why: "callused" },
  index: { yield: 0.70, sting: 1.0, why: "callused" },
  middle: { yield: 1.0, sting: 1.0, why: "" },
  ring: { yield: 1.0, sting: 1.0, why: "" },
  little: { yield: 0.9, sting: 1.35, why: "thin" },
});
export const FINGER_KEYS = Object.freeze(Object.keys(FINGERS));
/** WHO's own two. Used by the checks and by nothing the player sees. */
export const PREFERRED_FINGERS = Object.freeze(["middle", "ring"]);

/** The centre of the ball against its side: more nerve endings, and the bone closer. [A] */
export const PAD_STING = 1.6;
export const PAD_YIELD = 0.85;
/** Thin tissue: how much sooner a little finger's bone is in the lancet's way. [A] */
export const THIN_DEPTH_MM = 1.8;

/**
 * How fast a drop grows at this site, as a fraction of a full drop a second, before the squeeze.
 * Perfusion is the same shortfall the meter reads, so the patient who gives a misleading number
 * is also the patient whose finger will not bleed: one cause, both consequences.
 */
export function dropRate({ finger = "middle", onSide = true, depthMm = DEPTH_ADULT_MM, pat = {} } = {}) {
  const f = FINGERS[finger] ?? FINGERS.middle;
  if (!(depthMm >= DEPTH_MIN_USEFUL_MM)) return 0;
  // Past the useful minimum, depth buys a little more flow and then stops mattering: the
  // capillary bed it has to open is in the first couple of millimetres. [A]
  const byDepth = clamp((depthMm - DEPTH_MIN_USEFUL_MM) / (DEPTH_ADULT_MM - DEPTH_MIN_USEFUL_MM), 0, 1) * 0.4 + 0.6;
  const perfusion = 1 - shortfall(pat) * 0.8; // [A] a shut-down fingertip still bleeds a little
  return 0.5 * f.yield * (onSide ? 1 : PAD_YIELD) * byDepth * clamp(perfusion, 0.1, 1);
}

/** How much the stick hurts, 0 to 1. [A] on every coefficient; the ordering is WHO's. */
export function stickPain({ finger = "middle", onSide = true, depthMm = DEPTH_ADULT_MM } = {}) {
  const f = FINGERS[finger] ?? FINGERS.middle;
  // Depth is most of it: a lancet past WHO's ceiling is in tissue a finger-prick has no business
  // in, and in a little finger that happens sooner.
  const ceiling = finger === "little" ? THIN_DEPTH_MM : DEPTH_MAX_MM;
  const deep = clamp((depthMm - ceiling) / ceiling, 0, 1);
  const base = clamp(depthMm / DEPTH_MAX_MM, 0, 1) * 0.35 + deep * 0.5;
  return clamp(base * f.sting * (onSide ? 1 : PAD_STING), 0, 1);
}

/**
 * Whether the hand comes back, 0 to 1, and how far. A patient who is not there does not flinch,
 * which is why an unresponsive overdose is the easy fingerstick and the frightened diabetic who
 * is still talking is not. Consciousness is the engine's own word for it.
 */
export function flinch({ pain = 0, consciousness = "awake" } = {}) {
  const awake = consciousness === "awake" ? 1
    : consciousness === "confused" ? 0.8
      : consciousness === "drowsy" ? 0.45
        : 0; // unresponsive, or deeper
  return clamp(pain * awake, 0, 1);
}

/**
 * One press of the lancet.
 *   target       the moves.js target it was fired at: "middle_side", "index_pad", or null for skin
 *                that is not a fingertip at all
 *   depthMm      where the dial was left
 *   wet          alcohol still on the skin
 *   pat          the patient, for perfusion
 *   consciousness the engine's own word, for the flinch
 *
 * Returns the physical facts: whether it broke skin, how fast the drop will come, how much it
 * hurt and how far the hand moved. Nothing here writes a vital.
 */
export function lance({ target = null, depthMm = DEPTH_ADULT_MM, wet = false, pat = {},
  consciousness = "awake" } = {}) {
  const [finger, spot] = String(target ?? "").split("_");
  const onFinger = FINGER_KEYS.includes(finger);
  if (!onFinger) return { struck: false, finger: null, onSide: false, rate: 0, pain: 0, flinch: 0, why: "The lancet fires against skin that is not a fingertip." };
  const onSide = spot === "side";
  const broke = depthMm >= DEPTH_MIN_USEFUL_MM;
  const pain = stickPain({ finger, onSide, depthMm });
  const rate = broke ? dropRate({ finger, onSide, depthMm, pat }) : 0;
  return {
    struck: true, finger, onSide, broke, wet,
    rate, pain, flinch: flinch({ pain, consciousness }),
    why: broke ? "" : "The lancet barely marks the skin. Nothing comes.",
  };
}

/**
 * The strip has drawn the drop. Hands it to the meter's own model as a technique object.
 * `squeeze` is the peak force the hand reached, 0 to 1 from moves.js; `firstDrop` is whether this
 * is the drop the lancet raised first, which WHO says to wipe away.
 */
export const MILKING_FORCE = 0.7; // [A] where a squeeze stops helping and starts diluting
export function technique({ drop = 0, squeeze = 0, wet = false, firstDrop = true } = {}) {
  return { drop: clamp(drop, 0, 1), milked: squeeze > MILKING_FORCE, wet: !!wet, firstDrop: !!firstDrop };
}

/**
 * The kit as moves for moves.js: a strip out of the pot and into the meter, the swab across the
 * finger, the lancet against it, the squeeze, and the strip's edge to the drop. Pixel distances
 * and speeds are feel settings with no anchor; the hand geometry is the adult hand the models
 * carry, laid out in metres across the view.
 */
export const FINGER_X = Object.freeze({ thumb: -0.075, index: -0.036, middle: 0, ring: 0.036, little: 0.068 });
/** The side of the ball sits just off the midline of the tip; the centre is on it. [A] */
export const SIDE_DY = 0.009;

const tips = () => FINGER_KEYS.flatMap((k) => [
  { id: `${k}_side`, x: FINGER_X[k], y: SIDE_DY },
  { id: `${k}_pad`, x: FINGER_X[k], y: -SIDE_DY },
]);

/** The finger a swab or a lancet at this x is over, or null if it is over none of them. */
export function fingerAt(x, tolerance = 0.018) {
  let best = null, bestD = tolerance;
  for (const k of FINGER_KEYS) {
    const d = Math.abs(x - FINGER_X[k]);
    if (d <= bestD) { best = k; bestD = d; }
  }
  return best;
}

export const FINGERSTICK = {
  id: "fingerstick", yank: 2600, start: [0.0, -0.07],
  moves: [
    // A strip out of the pot, then into the slot in the meter's end.
    { id: "strip", kind: "pull", dir: [0, -1], travel: 180, yank: 2600, slip: 0.25 },
    { id: "insert", kind: "seat", metersPerPixel: 0.00022, range: 0.1, tolerance: 0.010,
      pushPerSecond: 1.6, seated: 0.8, yank: 3000, targets: [{ id: "slot", x: 0, y: 0.05 }] },
    // The swab across the fingertip. Which finger it cleans is the one the player then lances,
    // or it is not, and nothing says so.
    { id: "wipe", kind: "pull", dir: [1, 0], travel: 220, yank: 2600, slip: 0.3 },
    // The lancet. Every fingertip is a target, twice: the side of the ball and the centre.
    { id: "lance", kind: "seat", metersPerPixel: 0.00020, range: 0.12, tolerance: 0.007,
      pushPerSecond: 2.2, seated: 0.6, yank: 3000, targets: tips() },
    // The squeeze: force builds while the button is held, and the hand tires.
    { id: "squeeze", kind: "hold", metersPerPixel: 0.00020, range: 0.12, pressedDrag: 0.3,
      pressPerSecond: 0.55, maxForce: 1, enduranceS: 22, fatigueLoss: 0.3 },
    // The strip's edge to the drop: capillary action does the rest.
    { id: "apply", kind: "seat", metersPerPixel: 0.00018, range: 0.1, tolerance: 0.008,
      pushPerSecond: 1.4, seated: 0.5, yank: 3000, targets: [{ id: "drop", x: 0, y: 0 }] },
  ],
};

/** How far the depth dial moves a second while the key is held, in mm. Feel setting. */
export const DIAL_PER_S = 1.1;
/** How long the meter counts down before it shows a number, in seconds. [A] field meters vary. */
export const READ_S = 5;

/**
 * A fresh move chain for one session. Built per session rather than shared, because the session
 * moves the apply move's own target onto whichever fingertip was lanced: the strip goes to the
 * drop, and the drop is wherever the player put it.
 */
export const fingerstickDef = () => structuredClone(FINGERSTICK);
