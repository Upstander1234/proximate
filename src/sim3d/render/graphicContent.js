// graphicContent.js: what the Graphic content setting changes in the 3D scene. Pure values, so the
// check can compare the two looks without a renderer. Full matches the game's existing look; reduced
// mutes the blood on wounds, gauze and test strips, drops the wet bead and pool, and holds the stain
// close to the wound.
export const GRAPHIC_MODES = Object.freeze(["full", "reduced"]);
export const GRAPHIC_DEFAULT = "full";

export const BLOOD_LOOK = Object.freeze({
  full: Object.freeze({ stain: "#300609", wet: "#56090F", stainAlpha: 0.9, bead: true, pool: true, growth: 1 }),
  reduced: Object.freeze({ stain: "#6E6865", wet: "#6E6865", stainAlpha: 0.32, bead: false, pool: false, growth: 0.35 }),
});

export const GAUZE_BLOOD = Object.freeze({ full: "#B86A62", reduced: "#A9A29D" });
export const TEST_STRIP_BLOOD = Object.freeze({ full: "#8A2A28", reduced: "#8F8984" });

/** A saved or passed value, falling back to the look the 3D game has always had. */
export function graphicMode(value) {
  return GRAPHIC_MODES.includes(value) ? value : GRAPHIC_DEFAULT;
}

export function bloodLook(mode) {
  return BLOOD_LOOK[graphicMode(mode)];
}

export function gauzeBloodHex(mode) {
  return GAUZE_BLOOD[graphicMode(mode)];
}

export function testStripBloodHex(mode) {
  return TEST_STRIP_BLOOD[graphicMode(mode)];
}
