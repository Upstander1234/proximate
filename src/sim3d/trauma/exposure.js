// exposure.js: clothing and shoe removal rules for the 3D call, as plain data. No engine and no
// DOM, so node can check them. The 2D game's own region names and exposed/shoesOff state are kept.
import { REGION_LABEL } from "../../clothing.js";

export const CLOTH_REGIONS = ["torso", "armR", "armL", "legR", "legL"];
export const SHOE_REGIONS = ["legR", "legL"];
export const CLOTH_NAME = {
  torso: "shirt", armR: "sleeve", armL: "sleeve", legR: "pant leg", legL: "pant leg",
};

/** The form the 3D call works on for a clothing region: a body location and side. */
export function regionSite(region) {
  const side = region === "torso" ? "left" : region.endsWith("R") ? "right" : "left";
  return { loc: region === "torso" ? "torso" : region, side, region };
}

export const regionExposed = (state, region) => !!(state?.exposed?.[region]);
export const shoeOff = (state, region) => !!(state?.shoesOff?.[region]);

/** Wound locations that share a clothing region. The chest and abdomen are both under the shirt. */
export function woundLocsInRegion(region, wounds = []) {
  const keys = region === "torso" ? ["torso", "abdo"] : [region];
  return wounds.filter((w) => keys.includes(w.loc)).map((w) => w.loc);
}

/**
 * Why a clothing cut must be refused, or null. A wound that is already being treated (pressure,
 * packing, tourniquet, seal, or the tool open on it right now) is not cut across again.
 */
export function cutRefusal({ region, wounds = [], treated = [] } = {}) {
  const keys = region === "torso" ? ["torso", "abdo"] : [region];
  const done = new Set(treated);
  const hit = wounds.find((w) => keys.includes(w.loc) && done.has(w.loc));
  if (!hit) return null;
  const where = hit.loc === "abdo" ? "abdomen" : (REGION_LABEL[hit.loc] ?? hit.loc);
  return `The ${where} wound is already being treated. Cut the clothing somewhere else.`;
}

/** The exposed/shoesOff/done writes that the 2D game uses, so both front ends agree. */
export function markExposed(state, region, at = 0) {
  state.exposed = { ...(state.exposed ?? {}), [region]: 1 };
  state.done = { ...(state.done ?? {}), [`expose@${region}`]: { at } };
  return state;
}

export function markShoeOff(state, region, at = 0) {
  state.shoesOff = { ...(state.shoesOff ?? {}), [region]: 1 };
  state.done = { ...(state.done ?? {}), [`shoe@${region}`]: { at } };
  return state;
}
