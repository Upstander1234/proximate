// bagGrip.js: the moulded grip of the bag-valve mask, as plain arithmetic. The ribs and seams
// wander a little in spacing, depth and phase so the bag reads as a soft rubber moulding rather
// than a lathe-turned part. Deterministic: the same t and angle always give the same surface.
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const smooth = (t) => t * t * (3 - 2 * t);
const sinb = (t, p) => Math.pow(Math.max(0, Math.sin(Math.PI * t)), p);
const TAU = Math.PI * 2;

/** Nominal walking phase of the grip ribs, warped so the spacing is not perfectly even. */
export function ribPhase(t) {
  return Math.PI * 26 * (t + 0.0055 * Math.sin(t * Math.PI * 4.3 + 0.2) + 0.0032 * Math.sin(t * Math.PI * 9.7 + 0.8));
}

/** How proud each rib stands: a slow rib-by-rib variation, never the same depth twice. */
export function ribDepth(t) {
  return 0.82 + 0.15 * Math.sin(t * Math.PI * 5.1 + 0.7) + 0.10 * Math.sin(t * Math.PI * 11.3 + 2.1);
}

export function gripBand(t) {
  return smooth(clamp((t - 0.2) / 0.06, 0, 1)) * smooth(clamp((0.8 - t) / 0.06, 0, 1));
}

/** The grip rib height in metres: around the bag it also skews slightly, as a real mould does. */
export function bagGripOffset(t, a = 0) {
  const phase = ribPhase(t) + 0.10 * Math.sin(3 * a + t * 17) + 0.05 * Math.sin(7 * a - t * 29);
  const wave = Math.pow(Math.abs(Math.sin(phase)), 0.6) - 0.6;
  return 0.0009 * gripBand(t) * clamp(ribDepth(t), 0.55, 1.05) * wave;
}

/** The four longitudinal mould seams, wavering instead of ruling four straight lines. */
export function bagSeamOffset(t, a) {
  const drift = 0.05 * Math.sin(t * 13.1 + 0.6) + 0.025 * Math.sin(t * 27.7);
  const seam = Math.max(0, Math.cos(4 * a + drift) ** 40);
  const amp = 0.8 + 0.25 * Math.sin(t * 6.7 + 1.2) + 0.15 * Math.sin(t * 15.3);
  return 0.0007 * seam * sinb(t, 0.3) * amp;
}

/** Swivel collar ridge scaling: uneven spacing and depth around the collar. */
export function collarRidge(a) {
  const w = a + 0.08 * Math.sin(3 * a + 0.7) + 0.04 * Math.sin(7 * a + 1.9);
  const amp = clamp(0.78 + 0.22 * Math.sin(2 * a + 0.4) + 0.16 * Math.sin(5 * a - 0.8), 0.5, 1);
  return 1 + 0.025 * clamp(amp * Math.sin(30 * w), -1, 1);
}

export { TAU };
