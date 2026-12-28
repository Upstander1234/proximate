// edBedParts.js: what the receiving bay's stretcher model is told to show for a bed state (call/edBay.js).
// Pure numbers, no Babylon, so node can check it; edBedView.js applies them to the model.

/** The mattress height the model was built at (BED_READY_H in call/edBay.js). */
export const BED_BUILT_H = 0.66;
export const RAIL_DOWN = 1.75;

export function bedParts(state) {
  const h = state.height;
  return { deckY: h - BED_BUILT_H, baseScale: h / BED_BUILT_H, railL: state.rails === "up" ? 0 : -RAIL_DOWN, railR: state.rails === "up" ? 0 : RAIL_DOWN };
}
