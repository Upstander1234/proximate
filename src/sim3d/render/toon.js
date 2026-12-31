// toon.js: the material entry point for the 3D world. The art direction moved from
// anime cel shading to photorealism (user direction, 2026-12-21), so this module now
// hands out physically based (PBR) materials; the names stay so every caller keeps
// working. Lighting, sky, shadows and post-processing live in photoreal.js; tiling
// textures for named world surfaces in surfaces.js.
//
// Compatibility: callers drove the old ShaderMaterial with setColor3("base", c),
// setFloat("emissive", k) and setFloat("alpha", a), and read metadata.base. The PBR
// material carries the same three setters.
import { PBRMaterial, Color3 } from "@babylonjs/core";
import { surfaceFor } from "./surfaces.js";
import { quietMaterial } from "./materialQuiet.js";

// Kept for importers. Outlines are gone with the cel look.
export const TOON_STYLE = { outlineColor: new Color3(0.1, 0.11, 0.13), outlineWidth: 0, outlineMaxDist: 40 };

/** No outlines in the photoreal look; kept so old callers still link. */
export function installOutlineCulling() { return null; }

// Emissive gain for a lamp switched on. Above 1 so the bloom pass picks it up; no anchor,
// set by eye against the daylight exposure in photoreal.js.
const LAMP_GAIN = 2.2;

// Surface response by material name when nothing better is known. Values are typical
// measured roughness for the class of surface (painted plaster ~0.8, car paint ~0.3,
// glass ~0.05); [A] approximations, no per-asset measurement.
function responseFor(name) {
  if (/glass|pane|windshield|lens/i.test(name)) return { roughness: 0.05, metallic: 0 };
  if (/chrome|steel|metal|rail|pole|rim|alum/i.test(name)) return { roughness: 0.35, metallic: 0.8 };
  if (/paint|body|car/i.test(name)) return { roughness: 0.35, metallic: 0 };
  if (/plastic|monitor|screen|case/i.test(name)) return { roughness: 0.45, metallic: 0 };
  if (/skin|hand/i.test(name)) return { roughness: 0.55, metallic: 0 };
  return { roughness: 0.8, metallic: 0 };
}

/** Give a PBR material the old shader's setter surface. */
function addShims(m, base) {
  let emis = 0;
  m.metadata = { ...(m.metadata ?? {}), base };
  const refresh = () => {
    if (emis > 0) m.emissiveColor = m.albedoColor.scale(emis * LAMP_GAIN);
    else m.emissiveColor = Color3.Black();
  };
  m.setColor3 = (n, c) => {
    if (n !== "base" || !c) return m;
    m.albedoColor = c.clone(); m.metadata.base = c; refresh();
    return m;
  };
  m.setFloat = (n, v) => {
    if (n === "emissive") { emis = v; refresh(); }
    else if (n === "alpha") m.alpha = v;
    return m;
  };
  m.setVector3 = () => m;
  return m;
}

/**
 * One material. color is a Color3 (linear) or [r, g, b]; vertexColors reads it from the
 * mesh instead. lightDir is ignored now (the scene's sun lights PBR materials).
 */
export function toonMaterial(scene, name, color, { emissive = 0, alpha = 1, vertexColors = false } = {}) {
  // A new material has no submeshes yet: set it up with the per-mesh dirty scan held back.
  return quietMaterial(scene, () => {
    const m = new PBRMaterial(name, scene);
    const c = vertexColors || !color ? Color3.White() : Array.isArray(color) ? new Color3(...color) : color.clone();
    m.albedoColor = c;
    const r = responseFor(name);
    m.roughness = r.roughness; m.metallic = r.metallic;
    const surf = surfaceFor(scene, name);
    if (surf) surf(m);
    addShims(m, c);
    if (emissive) m.setFloat("emissive", emissive);
    if (alpha < 1) {
      m.alpha = alpha; m.backFaceCulling = false; m.disableDepthWrite = true;
      m.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHABLEND;
      // Glass keeps its reflection when nearly clear.
      m.useRadianceOverAlpha = true; m.useSpecularOverAlpha = true;
    }
    return m;
  });
}

/**
 * Imported glTF models already carry PBR materials: keep them, add the setters for
 * lamps, make glass see-through, and return the cache keyed by source material name
 * (emergencyControls drives lamps through it).
 */
export function applyToon(root, scene) {
  // Models are dressed before their first frame: hold back the per-mesh dirty scan per material.
  return quietMaterial(scene, () => {
    const cache = new Map();
    for (const mesh of root.getChildMeshes(false)) {
      const src = mesh.material;
      if (!src) continue;
      let m = cache.get(src.name);
      if (!m) {
        const glass = /Glass/i.test(src.name), lamp = /^Lamp_/.test(src.name);
        if (src instanceof PBRMaterial) m = src;
        else m = toonMaterial(scene, `pbr_${src.name}`, (src.albedoColor ?? src.diffuseColor ?? Color3.White()).clone());
        addShims(m, (m.albedoColor ?? Color3.White()).clone());
        if (lamp) m.setFloat("emissive", 0.85);
        if (glass) {
          m.alpha = Math.min(m.alpha ?? 1, 0.25); m.roughness = 0.05; m.metallic = 0;
          m.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHABLEND;
          m.useRadianceOverAlpha = true; m.useSpecularOverAlpha = true;
        } else if (m.metallic == null && m.roughness == null) {
          const r = responseFor(src.name); m.roughness = r.roughness; m.metallic = r.metallic;
        }
        // Double-sided: from the driver's seat the cab shell is seen from inside.
        m.backFaceCulling = false;
        cache.set(src.name, m);
      }
      mesh.material = m;
      // Glass must not block picking the controls from inside the cab.
      if (/Glass/i.test(src.name)) mesh.isPickable = false;
    }
    return cache;
  });
}
