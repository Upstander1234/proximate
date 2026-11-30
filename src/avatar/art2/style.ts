// The procedural renderer's style specification: every proportion, line weight, shading and hair rule in one place.
// Values are measured from the illustrated medic sprite (src/assets/avatar-src/medic.jpg, 479x1024) unless noted, and
// scored by tools/avatar/compare.mjs. Change a look here, not in the individual part files.
export const STYLE = {
  /** The head is drawn larger than the body grid implies (anime proportion), scaled about the chin. */
  headScale: 1.1,
  face: {
    /** Eye line as a fraction of head height from the crown (sprite: about 0.62 of skull height). */
    eyeLine: 0.6,
    noseLine: 0.755,
    mouthLine: 0.85,
  },
  body: {
    /** Feminine shoulder half-width base and per-step growth (sprite: about 1.75 face widths across). */
    femShoulder: 86, femShoulderStep: 5,
    /** Wrist height as head heights below the crotch (sprite: hanging wrist level with the crotch). */
    wristBelowCrotch: 0.04,
  },
  line: {
    /** Global lineart thinning: heavy outer strokes (>= 3 px) and light interior strokes. Sprite lines are 1 to 2 px. */
    outerK: 0.62, innerK: 0.42, min: 0.8,
  },
  light: {
    /** Light comes from the upper left; cel shapes are slid this way to leave shadow on the lower right. */
    celShift: [2.1, 1.6] as const,
  },
  hair: {
    /** Strand rendering: thin tapered strands per lock, each edged in a darker hair tone, plus gloss streaks. */
    strandsPerLock: 9,
    strandWidth: 0.9,
    edgeDarken: 0.45,
    glossStreaks: 2,
  },
} as const;
