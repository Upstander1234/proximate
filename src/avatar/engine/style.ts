// Engine style specification: every visual constant shared by all parts, so every component looks drawn by one hand.
// Measured from the illustrated medic sprites (see docs/avatar_engine_architecture.md, section 2) and tuned with
// tools/avatar/compareEngine.mjs.
export const ENGINE_STYLE = {
  /** Output frame (art2 frame so existing portrait framing still applies) and supersampling for antialiasing. */
  width: 600, height: 1100, supersample: 2,
  /** Light from the upper left, a little toward the viewer (normal space, y up). */
  light: [-0.52, 0.55, 0.65] as [number, number, number],
  /** Cel core-shadow threshold on N.L, and the softness of that edge (the sprite's edge is crisp but not aliased). */
  celEdge: 0.2, celSoft: 0.03,
  /** How much the far side falls into the deep shadow tone, and the specular-ish highlight amount per material. */
  occlusion: 0.5, highlight: { skin: 0.22, hair: 0.8, cloth: 0.12, eye: 0.0 },
  /** Outline widths in output px: silhouette lines, interior part lines, fine detail lines. */
  line: { outer: 1.25, inner: 0.85, fine: 0.6 },
  /** Hair strand density across a clump and the gloss band position along it. */
  hair: { strands: 7, gloss: [0.18, 0.4] as [number, number], strandDark: 0.3 },
  /** Cloth fold frequency and depth. */
  cloth: { folds: 5, foldDepth: 0.22 },
} as const;
