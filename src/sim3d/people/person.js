// person.js: 3D people from the Blender-built rigs (public/models/person_a|b.glb,
// spec src/assets/characters/people3d.md). Each person is an instance with its
// own toon materials (skin, hair, clothes) and one hair style, posed by
// rotating joint nodes: standing, walking (a procedural gait) and seated.
import "@babylonjs/loaders/glTF";
import { LoadAssetContainerAsync, Quaternion, Color3, Vector3, Matrix, Mesh, VertexData, VertexBuffer } from "@babylonjs/core";
import { applyToon, toonMaterial, TOON_STYLE } from "../render/toon.js";
import { basePose } from "./pose.js";
import { publicUrl } from "../../publicUrl.js";

// One loaded model per scene and build. A container belongs to the scene it was
// loaded into and is disposed with it, so a second 3D session must load its own.
const containers = new WeakMap();
async function container(scene, build) {
  let byBuild = containers.get(scene);
  if (!byBuild) containers.set(scene, (byBuild = new Map()));
  if (!byBuild.has(build)) {
    const p = LoadAssetContainerAsync(publicUrl(`/models/${/^(patient|player)_/.test(build) ? build : `person_${build}`}.glb`), scene);
    // A failed load is not kept, so the next spawn tries again.
    p.catch(() => { if (byBuild.get(build) === p) byBuild.delete(build); });
    byBuild.set(build, p);
  }
  return byBuild.get(build);
}

const JOINTS = ["Hips", "Spine", "Neck", "Head", "UpperArm_L", "UpperArm_R", "LowerArm_L", "LowerArm_R",
  "Thigh_L", "Thigh_R", "Shin_L", "Shin_R", "Foot_L", "Foot_R", "Hand_L", "Hand_R", "Chest"];
// Face points of the skinned models, relative to the head joint; printed by tools/blender/patient_mh.py.
const FACES = {
  patient_m: { nose: [0, -0.002, 0.129], mouth: [0, -0.025, 0.117], eye: [0.031, 0.039, 0.1] },
  patient_f: { nose: [0, 0, 0.122], mouth: [0, -0.026, 0.11], eye: [0.031, 0.029, 0.089] },
};
const HAIR = ["Hair_Short", "Hair_Bob", "Hair_Pony", "Hair_Long"];

export const SKIN_TONES = ["#F6D5BC", "#EDC2A0", "#D9A47E", "#B97F57", "#8E5A3A", "#6A4029"];
export const HAIR_COLORS = ["#1E1A1A", "#3A2A24", "#5E4030", "#8A6A48", "#C9A76E", "#9A9A9A"];
export const EYE_COLORS = ["#4C8A6A", "#3F6FA8", "#6A4A2E", "#3A2A20", "#8A7A50", "#5A6A7A"];
export const CLOTHES = ["#5B7FA6", "#A65B5B", "#4F7A55", "#D9C27A", "#7A6AA6", "#E8E4DA", "#2E3440", "#B0753F"];

const hex = (h) => Color3.FromHexString(h).toLinearSpace();

const FAR_FRAMES = 8;
const farMaterials = new WeakMap();
function farMaterial(scene, lightDir) {
  if (!farMaterials.has(scene)) {
    const m = toonMaterial(scene, "toon_personFar", null, { ...(lightDir ? { lightDir } : {}), vertexColors: true });
    m.backFaceCulling = false;
    farMaterials.set(scene, m);
  }
  return farMaterials.get(scene);
}

/** Draw a random look from an rng (0..1). */
export function randomLook(rng) {
  const pick = (a) => a[Math.floor(rng() * a.length)];
  return {
    build: rng() < 0.5 ? "a" : "b",
    skin: pick(SKIN_TONES), hair: pick(HAIR_COLORS), hairStyle: pick(HAIR), eyes: pick(EYE_COLORS),
    top: pick(CLOTHES), bottom: pick(["#3A4150", "#2E3440", "#5E5248", "#465A7A", "#1E1E22"]),
    shoes: pick(["#2A2A2E", "#E8E4DA", "#5E4030"]),
  };
}

/** EMS crew uniform: navy shirt and pants, black boots. */
export const EMS_UNIFORM = { top: "#26344F", bottom: "#1F2A40", shoes: "#16161A" };

/**
 * Spawn one person. look: { build, skin, hair, hairStyle, eyes, top, bottom, shoes }.
 * Returns { root, joints, setPose(name, phase), dispose() }.
 */
export async function spawnPerson(scene, look, { name = "person", lightDir } = {}) {
  const c = await container(scene, look.model ?? look.build ?? "a");
  const inst = c.instantiateModelsToScene((n) => `${name}_${n}`, false, { doNotInstantiate: true });
  const root = inst.rootNodes[0];
  root.name = name;
  // Recolor the source PBR materials (cloned per instance) before toon conversion.
  const colors = { P_Skin: look.skin, P_Hair: look.hair, P_Top: look.top, P_Bottom: look.bottom, P_Shoes: look.shoes, P_Iris: look.eyes };
  // One clone per color, not per mesh: the body is split into several meshes that
  // share a material name, and cloning per mesh made six identical skin materials
  // per person (a material each, and a draw call each, for the same color).
  const recolored = new Map();
  for (const m of root.getChildMeshes(false)) {
    const base = m.material?.name?.replace(`${name}_`, "");
    if (m.material && colors[base]) {
      if (!recolored.has(base)) {
        const mat = m.material.clone(`${name}_${base}`);
        mat.albedoColor = hex(colors[base]);
        recolored.set(base, mat);
      }
      m.material = recolored.get(base);
    }
  }
  applyToon(root, scene, lightDir ? { lightDir } : {});
  const byName = (n) => root.getDescendants(false).find((d) => d.name === `${name}_${n}`);
  const joints = Object.fromEntries(JOINTS.map((j) => [j, byName(j)]).filter(([, v]) => v));
  for (const j of Object.values(joints)) if (!j.rotationQuaternion) j.rotationQuaternion = Quaternion.Identity();
  for (const h of HAIR) { const n = byName(h); if (n) n.setEnabled(h === (look.hairStyle ?? "Hair_Short")); }
  const restHips = joints.Hips?.position.clone() ?? Vector3.Zero();

  const arms = ["UpperArm_L", "UpperArm_R"].map((j) => joints[j]).filter(Boolean);
  const armY = arms.map((n) => n.position.y);
  const cur = { a: {}, hips: [0, 0, 0], lift: 0 }; // what the joints show now

  /**
   * Move the joints toward a pose (pose.js) by fraction k of what is left; k = 1 sets it.
   * Frame-rate independent blending is the caller's k = 1 - exp(-rate * dt).
   */
  function drive(pose, k = 1) {
    for (const j of Object.keys(joints)) {
      const to = pose.a[j] ?? [0, 0, 0], a = (cur.a[j] ??= [0, 0, 0]);
      for (let i = 0; i < 3; i++) a[i] += (to[i] - a[i]) * k;
      Quaternion.RotationYawPitchRollToRef(a[1], a[0], a[2], joints[j].rotationQuaternion);
    }
    for (let i = 0; i < 3; i++) cur.hips[i] += (pose.hips[i] - cur.hips[i]) * k;
    cur.lift += (pose.lift - cur.lift) * k;
    joints.Hips?.position.set(restHips.x + cur.hips[0], restHips.y + cur.hips[1], restHips.z + cur.hips[2]);
    arms.forEach((n, i) => { n.position.y = armY[i] + cur.lift; });
  }

  /** Poses by name (pose.js basePose): stand, walk (phase in cycles), sit, floorSit, work. */
  const setPose = (pose, phase = 0) => drive(basePose(pose, phase));
  setPose("stand");

  // Far level of detail: the walk cycle baked as FAR_FRAMES full-geometry, vertex-colored meshes (one draw
  // call for a whole person, same shape and colors). Used beyond the distance where outlines are already off.
  let far = null, farOn = false;
  function bake(phase, tag) {
    setPose("walk", phase);
    for (const n of [root, ...root.getDescendants(false)]) n.computeWorldMatrix(true);
    const toRoot = Matrix.Invert(root.getWorldMatrix());
    let merged = null;
    for (const m of root.getChildMeshes(false)) {
      if (!m.isEnabled() || !m.getTotalVertices() || m.metadata?.farLod) continue;
      const vd = VertexData.ExtractFromMesh(m, true, true);
      const n = m.getTotalVertices(), c = m.material?.metadata?.base ?? Color3.White();
      const data = new VertexData();
      data.positions = Array.from(vd.positions);
      data.normals = Array.from(vd.normals ?? m.getVerticesData(VertexBuffer.NormalKind));
      data.indices = Array.from(vd.indices);
      data.colors = [];
      for (let i = 0; i < n; i++) data.colors.push(c.r, c.g, c.b, 1);
      data.transform(m.getWorldMatrix().multiply(toRoot));
      if (merged) merged.merge(data, true); else merged = data;
    }
    const mesh = new Mesh(`${name}_far${tag}`, scene);
    merged.applyToMesh(mesh);
    mesh.material = farMaterial(scene, lightDir);
    mesh.parent = root;
    mesh.isPickable = false;
    mesh.metadata = { farLod: true };
    mesh.setEnabled(false);
    return mesh;
  }
  /** Call once a frame, after setPose: swaps to the baked mesh when the eye is far. */
  function lod(eye, phase) {
    if (look.model) return; // skinned models cannot be baked into the static far mesh
    const want = Vector3.DistanceSquared(eye, root.position) > TOON_STYLE.outlineMaxDist ** 2;
    if (want && !far) {
      const near = root.getChildMeshes(false).filter((m) => m.isEnabled());
      far = Array.from({ length: FAR_FRAMES }, (_, i) => bake(i / FAR_FRAMES, i));
      far.near = near;
      setPose("walk", phase);
    }
    if (want !== farOn) {
      farOn = want;
      for (const m of far.near) m.setEnabled(!want);
    }
    if (far) { const k = Math.floor((((phase % 1) + 1) % 1) * FAR_FRAMES); far.forEach((m, i) => m.setEnabled(farOn && i === k)); }
  }
  return { root, joints, face: FACES[look.model], setPose, drive, lod, dispose: () => inst.dispose() };
}
