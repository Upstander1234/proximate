// bodyProfile.js: age-based body proportions shared by 3D people, with no renderer attached.
// Children are handled by childBody.js; this module adds the elderly end of life and the small
// color helpers that grey an older patient's hair and skin. Only the 3D body is described here:
// scenario clinical data, physiology and vitals are untouched.
//
// Elderly figures are approximate population changes after 65: standing height falls by a few
// centimeters per decade, the trunk and limbs thin out, and the upper back rounds forward.
// Linear interpolation between anchor ages; an ordinary adult (18 to 64) has no profile.

export const ELDERLY_FROM_AGE = 65;

const HEIGHT = [[65, 0.97], [75, 0.95], [85, 0.92], [95, 0.9]];
const WIDTH = [[65, 0.94], [75, 0.91], [85, 0.88], [95, 0.86]];
const STOOP = [[65, 0.05], [75, 0.11], [85, 0.17], [95, 0.22]];
const GREY = [[65, 0.35], [75, 0.6], [85, 0.8], [95, 0.9]];

const lerpTable = (table, age) => {
  if (age <= table[0][0]) return table[0][1];
  for (let i = 1; i < table.length; i++) {
    if (age <= table[i][0]) {
      const [a0, v0] = table[i - 1], [a1, v1] = table[i];
      return v0 + ((age - a0) / (a1 - a0)) * (v1 - v0);
    }
  }
  return table[table.length - 1][1];
};

const parseHex = (hex) => {
  const h = String(hex).replace("#", "");
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
};
const toHex = (rgb) => "#" + rgb.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("").toUpperCase();

/** Mix a hex color toward another by k (0 keeps the first, 1 takes the second). */
export function mixHex(from, to, k) {
  const a = parseHex(from), b = parseHex(to), t = Math.max(0, Math.min(1, k));
  return toHex(a.map((v, i) => v + (b[i] - v) * t));
}

/** Grey hair for an older patient: blend the person's own hair color toward silver-grey. */
export function greyHair(hex, amount = 0.7) {
  return mixHex(hex, "#B8B4AE", amount);
}

/** Older skin: a little paler and less saturated, blended toward a neutral warm grey. */
export function agedSkin(hex, amount = 0.2) {
  return mixHex(hex, "#CFC3B8", amount);
}

/**
 * The elderly body profile for an age in years, or null below 65. Fields:
 *   heightScale  stature / adult stature, applied to the whole body
 *   widthScale   thinner trunk and limb girth, applied across the body
 *   stoop        forward rounding of the upper back, radians (Spine joint)
 *   hairGrey     how far the hair has gone grey, 0..1
 *   skinGrey     how far the skin tone has dulled, 0..1
 *   bodyHalf     half the depth of the supine trunk, for lying and seat offsets
 *   hipScale     hip height relative to an adult's, for sitting offsets
 */
export function elderlyProfile(age, { bodyHalf = 0.09 } = {}) {
  if (age == null || !Number.isFinite(Number(age)) || Number(age) < ELDERLY_FROM_AGE) return null;
  const a = Number(age);
  const heightScale = lerpTable(HEIGHT, a);
  const widthScale = lerpTable(WIDTH, a);
  const stoop = lerpTable(STOOP, a);
  const hairGrey = lerpTable(GREY, a);
  const skinGrey = Math.min(0.35, 0.12 + (hairGrey - 0.35) * 0.35);
  return { age: a, heightScale, headScale: 1, widthScale, stoop, hairGrey, skinGrey,
    bodyHalf: bodyHalf * widthScale, hipScale: heightScale };
}

/** Nominal standing height for this rig build and age, for lying and seat offsets. */
export function profileStature(buildStature, profile) {
  return profile ? buildStature * profile.heightScale : buildStature;
}
