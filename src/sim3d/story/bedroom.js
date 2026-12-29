// bedroom.js: your room at your family's house, the first place in Zero-To-Hero. The shell, the view
// out of the window and the diploma are built here; the furniture is public/models/story/family_bedroom.glb
// (tools/blender/story_family_bedroom.py). Meters, +y up: the room is 3.4 x 3.6 x 2.44 m with x in the
// middle, z = 0 at the door end and the desk under the window at z = 3.6.
import { HemisphericLight, DirectionalLight, PointLight, ShadowGenerator, Vector3, Color3, MeshBuilder, PBRMaterial,
  StandardMaterial, DynamicTexture, HDRCubeTexture, TransformNode, LoadAssetContainerAsync } from "@babylonjs/core";
import "@babylonjs/loaders/glTF";
import { surfaceFor, worldUVs } from "../render/surfaces.js";
import { publicUrl } from "../../publicUrl.js";

const W = 3.4, D = 3.6, H = 2.44;
const WIN = { x: 0.65, lo: 1.0, hi: 2.05 };

export const linear = (hex) => Color3.FromHexString(hex).toLinearSpace();
const SERIF = "Georgia, 'Times New Roman', serif";

function drawOutside(ctx, w, h) {
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, "#8fbbe0"); sky.addColorStop(0.75, "#e3edf2");
  ctx.fillStyle = sky; ctx.fillRect(0, 0, w, h);
  const roofs = [[0, 0.34, "#9d7b68"], [0.2, 0.42, "#8a8f94"], [0.43, 0.3, "#b59b7c"], [0.62, 0.45, "#7d6a70"], [0.84, 0.36, "#8f9a8a"]];
  for (const [x, tall, color] of roofs) {
    const x0 = x * w, bw = 0.2 * w, top = h * (1 - tall);
    ctx.fillStyle = color; ctx.fillRect(x0, top, bw, h - top);
    ctx.fillStyle = "#5b4a44";
    ctx.beginPath(); ctx.moveTo(x0 - 6, top); ctx.lineTo(x0 + bw / 2, top - h * 0.09); ctx.lineTo(x0 + bw + 6, top); ctx.fill();
    ctx.fillStyle = "#dbe6ee";
    for (let i = 0; i < 2; i++) ctx.fillRect(x0 + bw * (0.18 + i * 0.44), top + h * 0.08, bw * 0.2, h * 0.1);
  }
  for (const [x, r] of [[0.14, 0.16], [0.74, 0.21]]) {
    ctx.fillStyle = "#5e4632"; ctx.fillRect(x * w - 6, h * 0.68, 12, h * 0.32);
    for (let i = 0; i < 26; i++) {
      const a = i * 2.4, d = r * h * Math.sqrt((i + 1) / 27);
      ctx.fillStyle = ["#4f7a44", "#628f4e", "#476a3d"][i % 3];
      ctx.beginPath(); ctx.arc(x * w + Math.cos(a) * d, h * 0.62 + Math.sin(a) * d * 0.8, r * h * 0.36, 0, 7); ctx.fill();
    }
  }
}

function drawDiploma(ctx, w, h) {
  ctx.fillStyle = "#f6f0dc"; ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = "#a88a3c"; ctx.lineWidth = 10; ctx.strokeRect(24, 24, w - 48, h - 48);
  ctx.textAlign = "center"; ctx.fillStyle = "#2a2318";
  ctx.font = `700 96px ${SERIF}`; ctx.fillText("Diploma", w / 2, h * 0.34);
  ctx.font = `400 44px ${SERIF}`;
  ctx.fillText("has completed the course of study", w / 2, h * 0.52);
  ctx.fillText("of high school", w / 2, h * 0.61);
  ctx.fillStyle = "#a32e2e"; ctx.beginPath(); ctx.arc(w * 0.5, h * 0.78, 58, 0, 7); ctx.fill();
}

/**
 * Light and build the room into `scene`. Returns { ready, shadows, paint, box, printed }: ready settles
 * once the furniture is in (or has failed to load).
 */
export function buildBedroom(scene) {
  scene.environmentTexture = new HDRCubeTexture(publicUrl("/env/kloofendal_48d_partly_cloudy_puresky_1k.hdr"), scene, 128, false, true, false, true);
  scene.environmentIntensity = 0.35;
  const sky = new HemisphericLight("sky", new Vector3(0, 1, 0), scene);
  sky.intensity = 0.55; sky.groundColor = new Color3(0.5, 0.45, 0.4); sky.specular = Color3.Black();
  // Morning sun in through the window.
  const sun = new DirectionalLight("sun", new Vector3(-0.28, -0.72, -0.64), scene);
  sun.position = new Vector3(1.2, 4, 6); sun.intensity = 1.3;
  const lamp = new PointLight("lamp", new Vector3(0.47, 1.08, 3.33), scene);
  lamp.diffuse = Color3.FromHexString("#ffd39a"); lamp.intensity = 0.25; lamp.range = 1.4;
  const shadows = new ShadowGenerator(1024, sun);
  shadows.usePercentageCloserFiltering = true; shadows.bias = 0.002; shadows.normalBias = 0.01; shadows.darkness = 0.5;

// ── The room shell ──────────────────────────────────────────────────────
  const mats = new Map();
  function paint(hex, { rough = 0.85, metal = 0, surface = null, glow = 0 } = {}) {
    const key = `${hex}_${rough}_${metal}_${surface}_${glow}`;
    let m = mats.get(key);
    if (!m) {
      m = new PBRMaterial(surface ?? `lp_${key}`, scene);
      m.albedoColor = linear(hex); m.roughness = rough; m.metallic = metal;
      if (glow) m.emissiveColor = linear(hex).scale(glow);
      if (surface) surfaceFor(scene, surface)?.(m);
      mats.set(key, m);
    }
    return m;
  }
  function box(w, h, d, x, y, z, material) {
    const mesh = MeshBuilder.CreateBox("shell", { width: w, height: h, depth: d }, scene);
    mesh.position.set(x, y, z); mesh.material = material; mesh.isPickable = false; mesh.receiveShadows = true;
    if (material.name.startsWith("w_")) worldUVs(mesh);
    return mesh;
  }
  const floor = paint("#ffffff", { surface: "w_floor_wood" });
  const wall = paint("#c3ccbf", { surface: "w_interiorWall" });
  const trim = paint("#ecebe4", { rough: 0.5 });
  box(W, 0.1, D, 0, -0.05, D / 2, floor);
  box(W, 0.1, D, 0, H + 0.05, D / 2, paint("#eeece4", { glow: 0.12 }));
  for (const s of [-1, 1]) {
    box(0.1, H, D, s * (W / 2 + 0.05), H / 2, D / 2, wall);
    box(0.014, 0.09, D, s * (W / 2 - 0.007), 0.045, D / 2, trim);
  }
  box(W, H, 0.1, 0, H / 2, -0.05, wall);
  // The window wall, in four pieces round the opening.
  const side = W / 2 - WIN.x;
  for (const s of [-1, 1]) box(side, H, 0.12, s * (WIN.x + side / 2), H / 2, D + 0.06, wall);
  box(WIN.x * 2, WIN.lo, 0.12, 0, WIN.lo / 2, D + 0.06, wall);
  box(WIN.x * 2, H - WIN.hi, 0.12, 0, (H + WIN.hi) / 2, D + 0.06, wall);
  box(W, 0.09, 0.014, 0, 0.045, D - 0.007, trim);
  // The door, on the right wall by the way in (0.81 x 2.03 m).
  box(0.02, 2.03, 0.81, W / 2 - 0.012, 1.015, 0.75, paint("#d9d6cc", { rough: 0.55 }));
  for (const z of [0.31, 1.19]) box(0.035, 2.1, 0.06, W / 2 - 0.018, 1.05, z, trim);
  box(0.035, 0.06, 0.94, W / 2 - 0.018, 2.07, 0.75, trim);
  box(0.06, 0.05, 0.05, W / 2 - 0.05, 1.0, 1.05, paint("#b59455", { rough: 0.3, metal: 0.9 }));

  /** A flat printed face, unlit so the print stays readable. */
  function printed(name, w, h, pixelsPerMeter, draw) {
    const tw = Math.round(w * pixelsPerMeter), th = Math.round(h * pixelsPerMeter);
    const texture = new DynamicTexture(name, { width: tw, height: th }, scene, true);
    texture.anisotropicFilteringLevel = 16;
    draw(texture.getContext(), tw, th);
    texture.update();
    const m = new StandardMaterial(name, scene);
    m.emissiveTexture = texture; m.disableLighting = true;
    m.diffuseColor = Color3.Black(); m.specularColor = Color3.Black();
    const mesh = MeshBuilder.CreatePlane(name, { width: w, height: h }, scene);
    mesh.material = m;
    return mesh;
  }
  const outside = printed("outside", 2.4, 1.7, 400, drawOutside);
  outside.position.set(0, 1.55, D + 0.4); outside.isPickable = false;
  const glass = box(WIN.x * 2, WIN.hi - WIN.lo, 0.006, 0, (WIN.lo + WIN.hi) / 2, D + 0.07, paint("#cfe3ee", { rough: 0.05 }));
  glass.material.alpha = 0.14; glass.receiveShadows = false;
  const diploma = printed("diploma", 0.34, 0.26, 2200, drawDiploma);
  diploma.position.set(-1.13, 1.53, D - 0.021); diploma.isPickable = false;

  // ── Furniture ───────────────────────────────────────────────────────────
  const ready = LoadAssetContainerAsync(publicUrl("/models/story/family_bedroom.glb"), scene).then((c) => {
    if (scene.isDisposed) return;
    c.addAllToScene();
    const holder = new TransformNode("furniture", scene);
    holder.rotation.y = Math.PI; // the loader's flip undone, so Blender's x and y are this room's x and z
    c.meshes[0].parent = holder;
    for (const m of c.meshes) {
      if (!m.getTotalVertices()) continue;
      m.isPickable = false; m.receiveShadows = true;
      shadows.addShadowCaster(m);
    }
  }).catch((e) => console.warn("3D bedroom furniture:", e));

  return { ready, shadows, paint, box, printed };
}
