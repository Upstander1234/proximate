// childBody.js: the body proportions of a child patient, as plain numbers with no renderer.
// Scenario data (age, physiology, drugs) is untouched; this only says how large the 3D body is
// and how large its head is relative to that body, so a child in a call is not built like an
// adult. Growth figures are approximate population medians from CDC growth charts (stature for
// age, head circumference/height ratio); linear interpolation between the anchor ages.
//
// Returned profile:
//   heightScale  stature(child) / stature(adult), applied to the whole body
//   headScale    extra scale on the head joint, so the head stays proportionately larger after
//                the whole body is shortened (absolute child head size / absolute adult head size
//                divided by heightScale)
//   widthScale   torso and limb girth relative to adult, slightly narrower than a scaled adult
// null at 18 years and above: an adult body as it always was.

const HEIGHT = [[1, 0.45], [2, 0.52], [4, 0.62], [6, 0.70], [8, 0.78], [10, 0.85], [12, 0.92], [14, 0.98], [16, 0.99], [18, 1]];
const HEAD = [[1, 0.70], [2, 0.75], [4, 0.80], [6, 0.84], [8, 0.88], [10, 0.91], [12, 0.94], [14, 0.97], [16, 0.99], [18, 1]];
export const CHILD_MAX_AGE = 18;
export const ADULT_BODY_HALF = 0.09;   // [A] half the depth of a supine adult trunk (callStage.js)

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

/** The body profile for an age in years, or null for an adult (18+). */
export function childProfile(age) {
  if (age == null || !Number.isFinite(Number(age)) || Number(age) >= CHILD_MAX_AGE) return null;
  const a = Math.max(1, Number(age));
  const heightScale = lerpTable(HEIGHT, a);
  const headAbs = lerpTable(HEAD, a);
  // A child's torso is a little narrower than a uniformly shrunk adult; this is a style choice,
  // not a measured ratio, and it keeps the shoulders from looking like an adult's scaled down.
  const widthScale = 0.84 + 0.16 * heightScale;
  return { age: a, heightScale, headScale: headAbs / heightScale, widthScale,
    bodyHalf: ADULT_BODY_HALF * widthScale };
}

/** Nominal standing height for this rig build and age, for lying/seat offsets. */
export function statureFor(buildStature, profile) {
  return profile ? buildStature * profile.heightScale : buildStature;
}

/**
 * The size figures a placement needs, with an adult's defaults so callers can pass null safely.
 * `hipScale` is the elderly profile's field; child profiles scale hips with height.
 */
export function bodyMetrics(profile = null) {
  return {
    heightScale: profile?.heightScale ?? 1,
    widthScale: profile?.widthScale ?? 1,
    hipScale: profile?.hipScale ?? profile?.heightScale ?? 1,
    bodyHalf: profile?.bodyHalf ?? ADULT_BODY_HALF,
  };
}

/** Hip joint above the root for a rig build whose adult hip is `adultHip`, at this profile's size. */
export function hipHeightFor(adultHip, profile = null) {
  return adultHip * bodyMetrics(profile).hipScale;
}

/**
 * Root height that seats the hips on a surface at `seatTop` for a rig whose hip joint stands
 * `adultHip` above the root and whose adult trunk depth is `adultBodyHalf`. The adult baseline is
 * exactly `seatTop - adultHip`; a smaller body also shifts by its narrower trunk depth so the
 * thigh rests on the chair seat instead of sinking through it.
 */
export function seatedRootY(seatTop, adultHip, profile = null, adultBodyHalf = ADULT_BODY_HALF) {
  const m = bodyMetrics(profile);
  return seatTop - adultHip * m.hipScale + (m.bodyHalf - adultBodyHalf);
}
