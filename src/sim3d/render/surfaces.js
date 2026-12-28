// surfaces.js: tiling PBR texture sets (albedo, OpenGL normal, roughness) for the
// named surfaces of the world. Sources and licenses: src/assets/world/pbr_textures.md
// (all ambientCG, CC0). World meshes carry UVs in meters (buildWorld worldUVs), so a
// set's `size` is the real-world width one tile covers.
import { Texture } from "@babylonjs/core";
import { publicUrl } from "../../publicUrl.js";

const DIR = publicUrl("/textures/pbr/");
// size: meters per tile, read off the ambientCG listing's stated sample size [A], or for the
// in-house Facade* sets the real size of what they show (tools/textures/makeFacadeTextures.py);
// tint: whether the material's own color multiplies in (false = the photo's color).
const SETS = {
  grass: { id: "Grass004", size: 2.5, tint: false },
  asphalt: { id: "Asphalt026C", size: 4, tint: false },
  paving: { id: "PavingStones070", size: 2, tint: false },
  concrete: { id: "Concrete034", size: 2.5, tint: true },
  plaster: { id: "Plaster001", size: 2, tint: true },
  brick: { id: "Bricks076C", size: 1.6, tint: false },
  roof: { id: "RoofingTiles006", size: 2, tint: true },
  wood: { id: "WoodFloor041", size: 1.5, tint: false },
  tile: { id: "Tiles074", size: 1.2, tint: false },
  // Made in house (tools/textures/makeFacadeTextures.py); 512 px.
  brickRed: { id: "FacadeBrick", size: 0.8, tint: false },
  siding: { id: "FacadeSiding", size: 0.712, tint: true },
  shingle: { id: "FacadeShingle", size: 1, tint: true },
  corrugated: { id: "FacadeCorrugated", size: 0.76, tint: true },
  brownstone: { id: "FacadeBrownstone", size: 1.2, tint: false },
  facadeTile: { id: "FacadeTile", size: 0.5, tint: true },
  sidewalk: { id: "Sidewalk", size: 3, tint: false },
};

// Near-white grain and weave that multiply a piece's own color (tools/textures/makeFurnitureTextures.py).
// level: 1 over the map's mean linear value, so the texture does not darken the color.
const DETAIL = {
  furnWood: { id: "FurnitureWood", size: 0.6, level: 1.33 },
  furnCloth: { id: "FurnitureCloth", size: 0.2, level: 1.25 },
};
// The room boxes (furniture.js) painted its WOOD and CLOTH.
const DETAIL_RULES = [[/^w_furn_#8A6A48$/, "furnWood", 0.45], [/^w_furn_#4F6070$/, "furnCloth", 0.95]];

const details = new WeakMap(); // scene -> Map(set and UV scale -> texture)
/** The detail texture `set` for a mesh whose UVs are in units of `metersPerUV` meters. */
export function detailTexture(scene, set, metersPerUV = 1) {
  let c = details.get(scene);
  if (!c) details.set(scene, c = new Map());
  const key = `${set}|${metersPerUV}`, s = DETAIL[set];
  if (!c.has(key)) {
    const t = new Texture(`${DIR}${s.id}_Color.jpg`, scene, false, false, Texture.TRILINEAR_SAMPLINGMODE);
    t.uScale = t.vScale = metersPerUV / s.size; t.anisotropicFilteringLevel = 4; t.level = s.level;
    c.set(key, { texture: t });
  }
  return c.get(key);
}

// World material name (buildWorld's `w_<key>`) -> set. Order matters: first match wins.
const RULES = [
  [/^w_ground$/, "grass"],
  [/^w_(asphalt|intersection|apron)$/, "asphalt"],
  [/^w_sidewalk$/, "sidewalk"],
  [/^w_plaza$/, "paving"],
  [/^w_curb$/, "concrete"],
  // Building walls, roofs and facade pieces, by surface (buildWorld colors them per vertex).
  [/^w_bld_brick$/, "brickRed"],
  [/^w_bld_stone$/, "brownstone"],
  [/^w_bld_siding$/, "siding"],
  [/^w_bld_metal$/, "corrugated"],
  [/^w_bld_tile$/, "facadeTile"],
  [/^w_bld_stucco$/, "plaster"],
  [/^w_bld_concrete$/, "concrete"],
  [/^w_bld_curtain$/, ""],
  [/^w_roof_shingle$/, "shingle"],
  [/^w_roof_metal$/, "corrugated"],
  [/^w_roof_flat$/, "concrete"],
  [/^w_roof_/, "roof"],
  [/^w_fx_stone$/, "concrete"],
  [/^w_floor_wood$/, "wood"],
  [/^w_floor_tile$/, "tile"],
  [/^w_floor_(concrete|vinyl)$/, "concrete"],
  [/^w_(interiorWall|ceiling|slab)$/, "plaster"],
  [/^w_(stair|hred)$/, "concrete"],
];
function pick(name) {
  for (const [re, set] of RULES) if (re.test(name)) return set || null; // "" = untextured on purpose
  return null;
}

/** Whether the texture of material `name` takes the material's color (so a color must be blended for it). */
export const surfaceTints = (name) => !!SETS[pick(name)]?.tint;

const caches = new WeakMap(); // scene -> Map(set -> textures)
function textures(scene, key) {
  let c = caches.get(scene);
  if (!c) caches.set(scene, c = new Map());
  if (!c.has(key)) {
    const s = SETS[key], k = 1 / s.size;
    const load = (suffix) => {
      const t = new Texture(`${DIR}${s.id}_${suffix}.jpg`, scene, false, true, Texture.TRILINEAR_SAMPLINGMODE);
      t.uScale = k; t.vScale = k; t.anisotropicFilteringLevel = 8;
      return t;
    };
    c.set(key, { albedo: load("Color"), normal: load("NormalGL"), rough: load("Roughness") });
  }
  return c.get(key);
}

/** A function that dresses a PBR material for `name`, or null when the name has no set. */
export function surfaceFor(scene, name) {
  const detail = DETAIL_RULES.find(([re]) => re.test(name));
  if (detail) return (m) => { m.albedoTexture = detailTexture(scene, detail[1]).texture; m.roughness = detail[2]; };
  const key = pick(name);
  if (!key) return null;
  return (m) => {
    const t = textures(scene, key);
    m.albedoTexture = t.albedo;
    m.bumpTexture = t.normal;
    // ambientCG normals are OpenGL (+Y up); Babylon's default convention is DirectX.
    m.invertNormalMapY = true;
    // Roughness in the green channel of the metallic texture; metallic forced to 0.
    m.metallicTexture = t.rough;
    m.useRoughnessFromMetallicTextureGreen = true;
    m.useRoughnessFromMetallicTextureAlpha = false;
    m.useMetallnessFromMetallicTextureBlue = false;
    m.metallic = 0; m.roughness = 1;
    // Keep a lighter tint so the palette still separates buildings without darkening the photo.
    if (!SETS[key].tint) m.albedoColor.set(1, 1, 1);
    else m.albedoColor = m.albedoColor.scale(0.6).add(new m.albedoColor.constructor(0.4, 0.4, 0.4));
  };
}

/**
 * UVs in meters from world position, projected along each vertex's dominant normal axis
 * (box mapping). Merged world meshes have only 0-1 per-box UVs or none.
 */
export function worldUVs(mesh) {
  const pos = mesh.getVerticesData("position"), nor = mesh.getVerticesData("normal");
  if (!pos || !nor) return;
  mesh.computeWorldMatrix(true);
  const w = mesh.getWorldMatrix().m, uv = new Float32Array((pos.length / 3) * 2);
  for (let i = 0, j = 0; i < pos.length; i += 3, j += 2) {
    const x = pos[i], y = pos[i + 1], z = pos[i + 2];
    const wx = w[0] * x + w[4] * y + w[8] * z + w[12];
    const wy = w[1] * x + w[5] * y + w[9] * z + w[13];
    const wz = w[2] * x + w[6] * y + w[10] * z + w[14];
    const ax = Math.abs(nor[i]), ay = Math.abs(nor[i + 1]), az = Math.abs(nor[i + 2]);
    if (ay >= ax && ay >= az) { uv[j] = wx; uv[j + 1] = wz; }
    else if (ax >= az) { uv[j] = wz; uv[j + 1] = wy; }
    else { uv[j] = wx; uv[j + 1] = wy; }
  }
  mesh.setVerticesData("uv", uv, false);
}
