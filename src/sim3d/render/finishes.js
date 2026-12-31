// finishes.js: surface finishes for the imported CC0 models, which arrive flat and fully matte:
// glazed porcelain, grain on wood, weave on cloth and gloss on car paint. Roughness values are [A]
// ordinary values for the surface, set by eye. Cost: one more texture read per furniture or car
// pixel, no extra lights, passes or clear coat.
import { PBRMaterial, Texture } from "@babylonjs/core";
import { publicUrl } from "../../publicUrl.js";
import { detailTexture } from "./surfaces.js";
import { quietMaterial } from "./materialQuiet.js";

const PORCELAIN_FILES = /(toilet|bathtub|bathroomSink)/i;
const SOFT_FILES = /(bed|lounge|chair|bench|pillow|rug|bear)/i;
// A glaze or lacquer mirrors more than a bare dielectric's 4%: its sky reflection is raised to
// match, which costs nothing (a clear coat would add a second reflection per pixel). Set by eye.
const GLOSS_ENV = 2;
// Meters per UV unit of the Kenney Furniture Kit once stretched to real size (its UVs are planar
// and in inches of the finished piece, near enough).
const KIT_UV = 0.0254;

function dress(m, set, roughness) {
  const d = detailTexture(m.getScene(), set, KIT_UV);
  m.albedoTexture = d.texture;
  m.roughness = roughness;
}

function furniture(m, file) {
  if (PORCELAIN_FILES.test(file) && /^(carpetWhite|_defaultMat)/.test(m.name)) { m.roughness = 0.07; m.metallic = 0.15; m.environmentIntensity = GLOSS_ENV; }
  else if (/^wood/.test(m.name)) dress(m, "furnWood", 0.45);
  else if (/^(carpet|fur)/.test(m.name) && SOFT_FILES.test(file)) dress(m, "furnCloth", 0.95);
}

let paintMaps = new WeakMap(); // scene -> the Car Kit palette's roughness map
function paintMap(scene) {
  if (!paintMaps.has(scene)) {
    // Same palette layout as the models' own atlas (not flipped), so no mipmaps.
    paintMaps.set(scene, new Texture(publicUrl("/models/vehicles/Textures/colormap_roughness.png"), scene, true, false, Texture.NEAREST_SAMPLINGMODE));
  }
  return paintMaps.get(scene);
}

/** Car Kit atlas (paint glossy, tires not), suv2's named parts and the Blender ambulances' paint. */
export function finishCarMaterial(m) {
  if (!(m instanceof PBRMaterial)) return;
  const n = m.name;
  if (n === "nw_palette") m.environmentIntensity = 1.4; // street vehicles: roughness and metal are in their own map
  else if (/colormap/i.test(n)) {
    m.metallicTexture = paintMap(m.getScene());
    m.useRoughnessFromMetallicTextureGreen = true;
    m.useRoughnessFromMetallicTextureAlpha = false;
    m.useMetallnessFromMetallicTextureBlue = true;
    m.metallic = 1; m.roughness = 1; // factors on the map: tires rough, the rest a metallic lacquer
    m.environmentIntensity = 1.4;
  } else if (/^body /i.test(n) || /Body_White|Stripe_/.test(n)) { m.roughness = 0.2; m.metallic = 0; m.environmentIntensity = GLOSS_ENV; }
  else if (/^windows/i.test(n)) { m.roughness = 0.08; m.metallic = 0; }
  else if (/^(tires|Tire)/.test(n)) { m.roughness = 0.9; m.metallic = 0; }
}

/**
 * Finish the materials of a loaded model container, by the file it came from. Safe to call again.
 * Returns the container.
 */
export function finishModel(container, url) {
  const vehicle = url.includes("/models/vehicles/"), kit = url.includes("/library/furniture/");
  if (!vehicle && !kit) return container;
  const file = url.slice(url.lastIndexOf("/") + 1);
  // The container is not placed in the scene yet: its materials can be dressed without each
  // property set walking every mesh in the scene.
  quietMaterial(container.scene, () => {
    for (const m of container.materials) {
      if (!(m instanceof PBRMaterial) || m.metadata?.finished) continue;
      m.metadata = { ...(m.metadata ?? {}), finished: true };
      if (vehicle) finishCarMaterial(m); else furniture(m, file);
    }
  });
  return container;
}
