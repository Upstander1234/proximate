// hairSwing.js: hair that hangs and swings. The hair cards (tools/blender/hair_groom.py) carry a second
// UV whose u says how free each point is to move: 0 where the hair is held (scalp, tie, bun), rising to
// 1 far down a lock. One damped pendulum per head follows the head: when the head moves the hair lags
// and swings back, and when the head tips the hair still hangs toward the ground. The vertex shader
// moves each point by the pendulum's offset times u squared, so a lock bends rather than slides.
// Also sets up the hair material: soft strand edges and a highlight that runs across the strands.
import { MaterialPluginBase, Vector3, Vector2, Matrix, PBRMaterial } from "@babylonjs/core";
import { quietMaterial } from "../render/materialQuiet.js";

class HairSwingPlugin extends MaterialPluginBase {
  constructor(material) {
    super(material, "HairSwing", 200, { HAIRSWING: false });
    this.offset = new Vector3();
    this._enable(true);
  }
  prepareDefines(defines) { defines.HAIRSWING = true; }
  getClassName() { return "HairSwingPlugin"; }
  getUniforms() { return { ubo: [{ name: "hairOffset", size: 3, type: "vec3" }], vertex: "uniform vec3 hairOffset;" }; }
  bindForSubMesh(ubo) { ubo.updateVector3("hairOffset", this.offset); }
  getAttributes(attributes) { if (!attributes.includes("uv2")) attributes.push("uv2"); }
  getCustomCode(shaderType) {
    if (shaderType !== "vertex") return null;
    return {
      CUSTOM_VERTEX_DEFINITIONS: "#ifndef UV2\nattribute vec2 uv2;\n#endif",
      CUSTOM_VERTEX_UPDATE_POSITION: "positionUpdated += hairOffset * (uv2.x * uv2.x);",
    };
  }
}

const plugins = new WeakMap();

/** Hair card material: alpha tested where strands are solid, blended at their thin edges and tips,
 * highlights stretched across the strands (v runs along them), both sides drawn. */
export function dressHair(material) {
  if (!(material instanceof PBRMaterial) || plugins.has(material)) return plugins.get(material);
  let p;
  quietMaterial(material.getScene?.(), () => {
    material.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHATESTANDBLEND;
    material.alphaCutOff = 0.3;
    material.useAlphaFromAlbedoTexture = true;
    material.backFaceCulling = false;
    material.twoSidedLighting = true;
    material.roughness = material.metallicTexture ? 1 : 0.45; // the per-strand roughness map (G) carries it
    material.metallic = 0;
    material.anisotropy.isEnabled = true;
    material.anisotropy.intensity = 0.55;
    material.anisotropy.direction = new Vector2(0, 1);
    material.environmentIntensity = 0.45; // hair is dense and self-shadowed: much less sky reaches inside it
    material.specularIntensity = 0.7;
    p = new HairSwingPlugin(material);
    plugins.set(material, p);
  });
  return p;
}

// A pendulum of this length swings at about 0.8 Hz, like long hair; damping ratio 0.35 [A]: hair
// rubbing on hair and air drag, chosen by eye against video of hair settling after a head turn.
const LENGTH_M = 0.35, ZETA = 0.35, GRAVITY = 0.85, MAX_M = 0.22;

/**
 * @param meshes the character's meshes (the hair ones are found by material name)
 * @param head   the head joint node
 */
export function createHairSwing(meshes, head) {
  const mats = new Set(meshes.map((m) => m.material).filter((m) => /^MH_Hair$/.test(m?.name ?? "")));
  const ps = [...mats].map(dressHair).filter(Boolean);
  const w = Math.sqrt(9.81 / LENGTH_M), k = w * w, c = 2 * ZETA * w;
  const down = new Vector3(0, -1, 0);
  let restLocal = null, tip = null, vel = new Vector3();
  const inv = new Matrix(), off = new Vector3();
  return {
    update(dt) {
      if (!ps.length || !(dt > 0)) return;
      head.computeWorldMatrix(true);
      const world = head.getWorldMatrix(), pivot = head.getAbsolutePosition();
      world.invertToRef(inv);
      // Where "down along the hair" is in the head's own frame, taken once, standing.
      restLocal ??= Vector3.TransformNormal(down, inv).normalize();
      const carried = Vector3.TransformNormal(restLocal, world).normalize();
      const hangDir = carried.scale(1 - GRAVITY).addInPlace(down.scale(GRAVITY)).normalize();
      const target = pivot.add(hangDir.scale(LENGTH_M));
      tip ??= target.clone();
      for (let left = Math.min(dt, 0.1); left > 1e-5; left -= 1 / 120) {
        const h = Math.min(left, 1 / 120);
        const acc = target.subtract(tip).scaleInPlace(k).subtractInPlace(vel.scale(c));
        vel.addInPlace(acc.scaleInPlace(h));
        tip.addInPlace(vel.scale(h));
      }
      // The swing is how far the tip is from where the head alone would carry it.
      tip.subtractToRef(pivot.add(carried.scale(LENGTH_M)), off);
      if (off.length() > MAX_M) off.scaleInPlace(MAX_M / off.length());
      const local = Vector3.TransformNormal(off, inv);
      local.z = Math.min(local.z, 0.03); // the head frame's +z is out of the face: back hair cannot swing into the back
      for (const p of ps) p.offset.copyFrom(local);
    },
    /** Start from rest: after the body has jumped (shown again somewhere else), the old tip is meaningless. */
    reset() { tip = null; vel.setAll(0); },
    get offset() { return ps[0]?.offset ?? null; },
  };
}
