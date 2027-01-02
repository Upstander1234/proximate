// im.js: intramuscular injection technique as rules only, no rendering and no DOM, so a plain
// Node check can drive it. The angle is the real angle between the needle's own axis and the skin
// surface at the site, not a number on a control. The tolerances and messages are the 2D
// medication minigame's own: a taut site, a needle within 15 degrees of perpendicular (widened or
// narrowed by the procedure assist setting), and a steady push.
import { assistToleranceMult } from "../../procedureAssist.js";

export const IM_TARGET_DEG = 90;
export const IM_TOL_DEG = 15;
export const IM_PUSH_MAX = 5;
export const IM_PUSH_TIME_S = 1.6;
export const IM_FAST_TIME_S = 0.7;

/** Width of the accepted angle band, in degrees, for an assist tier. */
export const imAngleTolerance = (assist = "standard") => IM_TOL_DEG * assistToleranceMult(assist);

/** Push speed limit, kept in the same units as the 2D minigame's push rule. */
export const imPushLimit = (assist = "standard") => IM_PUSH_MAX * assistToleranceMult(assist);

/**
 * The angle a needle makes with the skin surface, 0 to 90 degrees, from the needle's axis and the
 * skin's outward normal. Plain {x,y,z} vectors so this works away from Babylon.
 *   perpendicular to the skin  -> 90
 *   lying along the skin       -> 0
 */
export function angleFromNeedle(axis, skinNormal) {
  const ax = axis?.x ?? 0, ay = axis?.y ?? 0, az = axis?.z ?? 0;
  const nx = skinNormal?.x ?? 0, ny = skinNormal?.y ?? 0, nz = skinNormal?.z ?? 0;
  const al = Math.hypot(ax, ay, az), nl = Math.hypot(nx, ny, nz);
  if (!al || !nl) return 0;
  const dot = (ax * nx + ay * ny + az * nz) / (al * nl);
  return Math.abs(Math.asin(Math.max(-1, Math.min(1, dot)))) * 180 / Math.PI;
}

/** Check the needle as it enters: skin taut, angle within tolerance. */
export function checkImEntry({ taut, angle, assist = "standard" }) {
  if (!taut) return { ok: false, why: "Nothing held the site. The skin slid and the needle went in shallow." };
  if (Math.abs(angle - IM_TARGET_DEG) > imAngleTolerance(assist)) {
    return { ok: false, why: "The needle went in at a slant and tracked under the skin." };
  }
  return { ok: true, why: "The needle is in." };
}

/** Check the injection push: steady is fine, slammed in is not. */
export function checkImPush({ fast }) {
  if (fast) return { ok: false, why: "Injected too fast. It hurt and the site will bruise." };
  return { ok: true, why: "Injected, needle out, site pressed." };
}
