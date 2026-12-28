// foliage.js: the materials for trees and shrubs (world/trees.js): cut-out leaf, needle and frond
// cards, and tiling bark. Textures are made in house (tools/textures/makeTreeTextures.py). The mesh
// colors tint them.
import { Color3, PBRMaterial, Texture } from "@babylonjs/core";
import { publicUrl } from "../../publicUrl.js";

const DIR = publicUrl("/textures/trees/");
const CARDS = { fx_leaf: "leaves.png", fx_needle: "needles.png", fx_frond: "frond.png" };
const BARK_SIZE = 0.6; // m of trunk one bark tile covers

const caches = new WeakMap(); // scene -> Map(file -> texture)
function texture(scene, file) {
  let c = caches.get(scene);
  if (!c) caches.set(scene, c = new Map());
  if (!c.has(file)) {
    const t = new Texture(`${DIR}${file}`, scene, false, true, Texture.TRILINEAR_SAMPLINGMODE);
    t.anisotropicFilteringLevel = 4;
    c.set(file, t);
  }
  return c.get(file);
}

/** Dress the PBR material of a foliage key; false when the key is not one. */
export function dressFoliage(scene, key, m) {
  if (key === "fx_bark") {
    m.albedoTexture = texture(scene, "bark_Color.jpg");
    m.bumpTexture = texture(scene, "bark_NormalGL.jpg");
    for (const t of [m.albedoTexture, m.bumpTexture]) t.uScale = t.vScale = 1 / BARK_SIZE;
    m.invertNormalMapY = true;
    m.metallic = 0; m.roughness = 0.95;
    return true;
  }
  if (!CARDS[key]) return false;
  const leaf = texture(scene, CARDS[key]);
  leaf.hasAlpha = true;
  leaf.wrapU = leaf.wrapV = Texture.CLAMP_ADDRESSMODE;
  m.albedoTexture = leaf;
  m.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHATEST;
  // Low, so a crown does not thin out as its texture shrinks with distance.
  m.alphaCutOff = 0.35;
  m.backFaceCulling = false; m.twoSidedLighting = false;
  m.metallic = 0; m.roughness = 0.85;
  // Some daylight comes through a leaf, so the shaded side of a crown is never black.
  m.emissiveTexture = leaf; m.emissiveColor = new Color3(0.07, 0.085, 0.045);
  return true;
}
