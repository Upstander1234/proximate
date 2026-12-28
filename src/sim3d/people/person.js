// person.js: 3D people, posed by rotating joint nodes: standing, walking (a procedural gait) and seated.
// Each person is one of the skinned models built from the CC0 MakeHuman body (public/models/npc_*.glb,
// patient_*.glb, player_*.glb; spec src/assets/characters/people3d.md) with its own skin, hair and shoe
// colors. look.lite keeps the small rigid rigs (person_a|b.glb), for crowds on phones.
import "@babylonjs/loaders/glTF";
import { LoadAssetContainerAsync, Quaternion, Color3, Vector3, Matrix, Mesh, VertexData, VertexBuffer } from "@babylonjs/core";
import { applyToon, toonMaterial, TOON_STYLE } from "../render/toon.js";
import { basePose } from "./pose.js";
import { publicUrl } from "../../publicUrl.js";
import { npcFor } from "./npcLook.js";
import { dressHair } from "./hairSwing.js";

// One loaded model per scene and build. A container belongs to the scene it was
// loaded into and is disposed with it, so a second 3D session must load its own.
const containers = new WeakMap();
async function container(scene, build) {
  let byBuild = containers.get(scene);
  if (!byBuild) containers.set(scene, (byBuild = new Map()));
  if (!byBuild.has(build)) {
    const p = LoadAssetContainerAsync(publicUrl(`/models/${/^(patient|player|npc)_/.test(build) ? build : `person_${build}`}.glb`), scene);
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
export const EMS_UNIFORM = { top: "#26344F", bottom: "#1F2A40", shoes: "#16161A", role: "ems" };

// The rigs the poses were measured on (person_a.glb): thigh joint height, and how far the upper arm
// stands out from straight down, radians. The skinned bodies' rest pose holds the arms further out.
const RIG_LEG_M = 0.9, ARM_OUT = 0.166;
// Half a thigh: how far under the hip joint a seat's top is.
const SEAT_UNDER_HIP_M = 0.085;

/**
 * Spawn one person. look: { build, skin, hair, hairStyle, eyes, top, bottom, shoes }.
 * Returns { root, joints, setPose(name, phase), dispose() }.
 */
export async function spawnPerson(scene, look, { name = "person", lightDir } = {}) {
  const npc = look.model || look.lite ? null : npcFor(look, SKIN_TONES);
  const c = await container(scene, look.model ?? npc?.model ?? look.build ?? "a");
  const inst = c.instantiateModelsToScene((n) => `${name}_${n}`, false, { doNotInstantiate: true });
  const root = inst.rootNodes[0];
  root.name = name;
  // Recolor the source PBR materials (cloned per instance) before toon conversion.
  const colors = npc
    ? { MH_skin: npc.tint.skin, MH_brows: npc.tint.hair, MH_shoes01: npc.tint.shoes }
    : { P_Skin: look.skin, P_Hair: look.hair, P_Top: look.top, P_Bottom: look.bottom, P_Shoes: look.shoes, P_Iris: look.eyes };
  // One clone per color, not per mesh: the body is split into several meshes that
  // share a material name, and cloning per mesh made six identical skin materials
  // per person (a material each, and a draw call each, for the same color).
  const recolored = new Map();
  for (const m of root.getChildMeshes(false)) {
    const base = m.material?.name?.replace(`${name}_`, "");
    if (npc?.tint.clothes && /^G_/.test(base)) colors[base] = npc.tint.clothes;
    if (m.material && colors[base]) {
      if (!recolored.has(base)) {
        const mat = m.material.clone(`${name}_${base}`);
        mat.albedoColor = hex(colors[base]);
        recolored.set(base, mat);
      }
      m.material = recolored.get(base);
    }
  }
  const byName = (n) => root.getDescendants(false).find((d) => d.name === `${name}_${n}`);
  const hair = npc?.hair && byName("Head") ? await wearHair(scene, npc, byName("Head"), name) : null;
  applyToon(root, scene, lightDir ? { lightDir } : {});
  const joints = Object.fromEntries(JOINTS.map((j) => [j, byName(j)]).filter(([, v]) => v));
  for (const j of Object.values(joints)) if (!j.rotationQuaternion) j.rotationQuaternion = Quaternion.Identity();
  for (const h of HAIR) { const n = byName(h); if (n) n.setEnabled(h === (look.hairStyle ?? "Hair_Short")); }
  const restHips = joints.Hips?.position.clone() ?? Vector3.Zero();
  // The skinned bodies' legs are not the rig's: hip travel scales with the leg, so a knee that meets the
  // floor on the rig meets it on this body too.
  let legs = 1, seatDrop = null;
  if (npc && joints.Thigh_L) {
    for (const n of [root, ...root.getDescendants(false)]) n.computeWorldMatrix(true);
    const hipY = joints.Thigh_L.getAbsolutePosition().y - root.getAbsolutePosition().y;
    legs = hipY / RIG_LEG_M;
    seatDrop = hipY - SEAT_UNDER_HIP_M;
  }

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
      const out = npc && j === "UpperArm_L" ? -ARM_OUT : npc && j === "UpperArm_R" ? ARM_OUT : 0;
      Quaternion.RotationYawPitchRollToRef(a[1], a[0], a[2] + out, joints[j].rotationQuaternion);
    }
    for (let i = 0; i < 3; i++) cur.hips[i] += (pose.hips[i] - cur.hips[i]) * k;
    cur.lift += (pose.lift - cur.lift) * k;
    joints.Hips?.position.set(restHips.x + cur.hips[0] * legs, restHips.y + cur.hips[1] * legs, restHips.z + cur.hips[2] * legs);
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
    if (look.model || npc) return; // skinned models cannot be baked into the static far mesh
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
  return { root, joints, face: FACES[look.model], seatDrop, setPose, drive, lod, dispose: () => { hair?.dispose(); inst.dispose(); } };
}

/** Hang a built hair style on the head joint (the file is in that joint's frame) and color it. */
async function wearHair(scene, npc, head, name) {
  const c = await container(scene, npc.hair);
  const inst = c.instantiateModelsToScene((n) => `${name}_${n}`, false, { doNotInstantiate: true });
  const meshes = inst.rootNodes.flatMap((r) => r.getChildMeshes(false));
  let mat = null;
  for (const m of meshes) {
    m.parent = head;
    m.position.setAll(0);
    m.rotationQuaternion = Quaternion.Identity();
    m.scaling.setAll(1);
    mat ??= m.material.clone(`${name}_MH_Hair`);
    mat.albedoColor = hex(npc.tint.hair);
    m.material = mat;
  }
  if (mat) dressHair(mat);
  for (const r of inst.rootNodes) r.dispose(true);
  return { dispose: () => { for (const m of meshes) m.dispose(); mat?.dispose(); } };
}
