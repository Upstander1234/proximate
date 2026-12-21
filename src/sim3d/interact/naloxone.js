// naloxone.js: intranasal naloxone as moves. The steps are those of the nasal spray label
// (peel, lift out, nozzle in one nostril, press once; do not prime or test) [A], after the carton. Order of the
// hands follows the reference footage (docs/design/3d.md, pyA4JlbwUXM). Distances in pixels
// and speeds are feel settings with no anchor. Nostril geometry is approximate adult anatomy.
export const NALOXONE = {
  id: "naloxone_in", doseMg: 4, yank: 2600,
  start: [0.03, -0.05],   // the device starts below and beside the nose (meters on the face)
  moves: [
    // The carton first, as in the footage: one hand holds it, the other lifts the end flap and draws
    // the blister card out.
    { id: "open", kind: "pull", dir: [0, -1], travel: 140, yank: 2600, slip: 0.3 },
    { id: "out", kind: "pull", dir: [0, -1], travel: 260, yank: 2600, slip: 0.25 },
    { id: "peel", kind: "pull", dir: [0.6, 0.8], travel: 300, yank: 2600, slip: 0.25 },
    { id: "lift", kind: "pull", dir: [0, -1], travel: 170, yank: 2600, slip: 0.4 },
    { id: "place", kind: "seat", metersPerPixel: 0.00022, range: 0.08, tolerance: 0.006, pushPerSecond: 1.6, seated: 0.75, yank: 3000,
      targets: [{ id: "right", x: -0.009, y: 0 }, { id: "left", x: 0.009, y: 0 }] },
  ],
};

/** Milligrams that reach the nasal lining: the label dose if fired seated in a nostril, else none. */
export const delivered = (fired) => (fired?.inside ? NALOXONE.doseMg : 0);
