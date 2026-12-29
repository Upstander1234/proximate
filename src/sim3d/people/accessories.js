// accessories.js: the wardrobe's accessories and legwear on a 3D body: accessoryShapes.js geometry as meshes
// skinned to the person's own skeleton, like the garments of playerOutfit.js.
import { Mesh, VertexData, VertexBuffer, PBRMaterial, Color3, DynamicTexture, Texture } from "@babylonjs/core";
import { measureBody, buildAccessory, ACCESSORIES } from "./accessoryShapes.js";

const BONES = ["Hips", "Spine", "Chest", "Neck", "Head", "UpperArm_L", "LowerArm_L", "Hand_L", "UpperArm_R", "LowerArm_R", "Hand_R",
  "Thigh_L", "Shin_L", "Foot_L", "Thigh_R", "Shin_R", "Foot_R"];
const slotOf = (bone, i) => (bone._index == null || bone._index === -1 ? i : bone._index);

// A mesh's vertices as it is shaped now (the body sliders are shape keys).
function shaped(mesh) {
  const positions = Float32Array.from(mesh.getVerticesData(VertexBuffer.PositionKind));
  const base = mesh.getVerticesData(VertexBuffer.PositionKind);
  const mm = mesh.morphTargetManager;
  for (let i = 0; i < (mm?.numTargets ?? 0); i++) {
    const t = mm.getTarget(i), p = t.influence ? t.getPositions() : null;
    if (p) for (let k = 0; k < positions.length; k++) positions[k] += t.influence * (p[k] - base[k]);
  }
  return {
    positions, normals: mesh.getVerticesData(VertexBuffer.NormalKind),
    joints: mesh.getVerticesData(VertexBuffer.MatricesIndicesKind), weights: mesh.getVerticesData(VertexBuffer.MatricesWeightsKind),
    indices: mesh.getIndices(),
  };
}

// Fishnet: diamonds of clear and thread.
function netTexture(scene, color) {
  const t = new DynamicTexture("fishnet", 64, scene, true);
  const c = t.getContext();
  c.clearRect(0, 0, 64, 64);
  c.strokeStyle = color; c.lineWidth = 7;
  c.beginPath(); c.moveTo(0, 0); c.lineTo(64, 64); c.moveTo(64, 0); c.lineTo(0, 64); c.stroke();
  t.update();
  t.hasAlpha = true;
  t.wrapU = t.wrapV = Texture.WRAP_ADDRESSMODE;
  return t;
}

function material(scene, name, p, like) {
  const m = new PBRMaterial(name, scene);
  m.albedoColor = Color3.FromHexString(p.color).toLinearSpace();
  m.metallic = p.metallic; m.roughness = p.roughness; m.alpha = p.alpha;
  m.backFaceCulling = false;
  if (p.alpha < 1) m.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHABLEND;
  if (p.glow) m.emissiveColor = m.albedoColor.scale(0.8);
  if (p.net) {
    m.albedoColor = Color3.White();
    m.albedoTexture = netTexture(scene, p.color);
    m.useAlphaFromAlbedoTexture = true;
    m.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHATEST;
    m.alphaCutOff = 0.4;
  }
  if (like?.sideOrientation != null) m.sideOrientation = like.sideOrientation;
  return m;
}

/**
 * One person's accessories. wear(list, meshes): list of { id, color } (color optional), meshes the person's
 * meshes as dressed now; returns the new meshes. They are rebuilt on each call, to fit the clothes and shapes.
 */
export function createAccessorySlot(scene, body, prefix = "") {
  const bones = []; // matrix slot -> bone name, the person's prefix taken off
  body.skeleton?.bones.forEach((b, i) => { bones[slotOf(b, i)] = BONES.find((n) => b.name === n || b.name.endsWith(`_${n}`)); });
  let now = [];
  function clear() {
    for (const m of now) { m.material?.albedoTexture?.dispose(); m.material?.dispose(); m.dispose(); }
    now = [];
  }
  function wear(list, meshes) {
    clear();
    const wanted = (list ?? []).filter((a) => Object.hasOwn(ACCESSORIES, a.id));
    if (!wanted.length || body.isDisposed()) return now;
    const skinned = meshes.filter((m) => !m.isDisposed() && m.skeleton && m.isEnabled(false) && m.getTotalVertices() > 0 && !now.includes(m));
    const eyes = skinned.find((m) => /(?:^|_)eyes$/.test(m.name));
    if (!eyes) return now;
    // What is worn over the skin: the outfit's garments (not the face's parts, the shoes or the hair).
    const garments = skinned.filter((m) => m !== body && !/(?:^|_)(eyes|brows|lashes|lids|pupils|shoes\d*)(?:_primitive\d+)?$/.test(m.name)
      && !/(?:^|_)H_|^hair_/.test(m.name) && !/MH_(Hair|skin)/.test(m.material?.name ?? ""));
    const under = garments.filter((m) => /(?:^|_)base_\d(?:_primitive\d+)?$/.test(m.name));
    const measured = measureBody({ body: shaped(body), bones, eyes: eyes.getVerticesData(VertexBuffer.PositionKind), garments: garments.map(shaped), under: under.map(shaped) });
    for (const { id, color } of wanted) {
      for (const p of buildAccessory(id, measured, color)) {
        const mesh = new Mesh(`${prefix}acc_${id}_${p.name}`, scene);
        const data = new VertexData();
        data.positions = p.positions; data.normals = p.normals; data.indices = p.indices;
        data.matricesIndices = p.joints; data.matricesWeights = p.weights;
        if (p.uvs) data.uvs = p.uvs;
        data.applyToMesh(mesh);
        mesh.skeleton = body.skeleton;
        mesh.numBoneInfluencers = 4;
        mesh.parent = body.parent;
        mesh.position.copyFrom(body.position);
        mesh.rotationQuaternion = body.rotationQuaternion?.clone() ?? null;
        mesh.rotation.copyFrom(body.rotation);
        mesh.scaling.copyFrom(body.scaling);
        mesh.sideOrientation = body.sideOrientation;
        mesh.material = material(scene, `${prefix}acc_${id}_${p.name}`, p, body.material);
        mesh.isPickable = false;
        mesh.alwaysSelectAsActiveMesh = true; // skinned: its bind box is not where it is drawn
        now.push(mesh);
      }
    }
    return now;
  }
  return { wear, clear, get meshes() { return now; } };
}
