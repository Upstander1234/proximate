// person.js: 3D people, posed by rotating joint nodes: standing, walking (a procedural gait) and seated.
// Each person is one of the skinned models built from the CC0 MakeHuman body (public/models/npc_*.glb,
// patient_*.glb, player_*.glb; spec src/assets/characters/people3d.md) with its own skin, hair and shoe
// colors.
import "@babylonjs/loaders/glTF";
import { LoadAssetContainerAsync, Quaternion, Color3, Vector3 } from "@babylonjs/core";
import { applyToon } from "../render/toon.js";
import { basePose } from "./pose.js";
import { childProfile } from "./childBody.js";
import { elderlyProfile, greyHair, agedSkin } from "./bodyProfile.js";
import { publicUrl } from "../../publicUrl.js";
import { npcFor, tintFor } from "./npcLook.js";
import { dressHair } from "./hairSwing.js";

// One loaded model per scene and build. A container belongs to the scene it was
// loaded into and is disposed with it, so a second 3D session must load its own.
const containers = new WeakMap();
async function container(scene, build) {
  let byBuild = containers.get(scene);
  if (!byBuild) containers.set(scene, (byBuild = new Map()));
  if (!byBuild.has(build)) {
    const p = LoadAssetContainerAsync(publicUrl(`/models/${build}.glb`), scene);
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
 * Spawn one person. look: { build, skin, hair, hairStyle, shoes, role?, topTint?, model? }. npcLook.js picks
 * the built model for a look without one.
 * Returns { root, joints, setPose(name, phase), dispose() }.
 */
export async function spawnPerson(scene, look, { name = "person", lightDir, age = null } = {}) {
  const npc = look.model ? null : npcFor(look, SKIN_TONES);
  const patient = /^patient_/.test(look.model ?? "");
  const c = await container(scene, look.model ?? npc.model);
  const inst = c.instantiateModelsToScene((n) => `${name}_${n}`, false, { doNotInstantiate: true });
  const root = inst.rootNodes[0];
  root.name = name;
  // Color this person's own skin, brows, shoes and staff shirt: a clone of each material per color.
  // Patients differ in skin and hair too; the player's model is dressed by ui/customize.js instead.
  const elderly = elderlyProfile(age);
  const tint = npc?.tint ?? (patient ? tintFor(look, SKIN_TONES) : null);
  const colors = tint ? { MH_skin: tint.skin, MH_Lid: tint.skin } : {};
  if (npc) Object.assign(colors, { MH_brows: tint.brows, MH_shoes01: tint.shoes });
  if (elderly && tint) {
    const skin = agedSkin(tint.skin, elderly.skinGrey);
    colors.MH_skin = skin; colors.MH_Lid = skin;
  }
  const recolored = new Map();
  for (const m of root.getChildMeshes(false)) {
    const base = m.material?.name?.replace(`${name}_`, "").replace(/\.\d+$/, "");
    const color = tint?.top && /^G_\w+_1$/.test(base) ? tint.top : colors[base];
    if (!color) continue;
    if (!recolored.has(base)) {
      const mat = m.material.clone(`${name}_${base}`);
      mat.albedoColor = hex(color);
      recolored.set(base, mat);
    }
    m.material = recolored.get(base);
  }
  // A patient's own proxy hair gives way to the built styles; lying down, only the ones that stay off the pillow.
  let style = npc?.hair;
  if (patient) {
    for (const m of root.getChildMeshes(false)) if (/(^|_)hair$/.test(m.name)) m.setEnabled(false);
    const long = look.hairStyle === "Hair_Long" || look.hairStyle === "Hair_Pony";
    style = `npc_hair_${look.model.slice(-1)}_${long ? "bob" : "short"}`;
  }
  const byName = (n) => root.getDescendants(false).find((d) => d.name === `${name}_${n}`);
  const hairColor = elderly && tint ? greyHair(tint.hair, elderly.hairGrey) : tint?.hair;
  const hair = style && byName("Head") ? await wearHair(scene, style, hairColor, byName("Head"), name) : null;
  applyToon(root, scene, lightDir ? { lightDir } : {});
  const joints = Object.fromEntries(JOINTS.map((j) => [j, byName(j)]).filter(([, v]) => v));
  for (const j of Object.values(joints)) if (!j.rotationQuaternion) j.rotationQuaternion = Quaternion.Identity();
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
      const stoop = elderly && j === "Spine" ? elderly.stoop : 0;
      Quaternion.RotationYawPitchRollToRef(a[1], a[0] + stoop, a[2] + out, joints[j].rotationQuaternion);
    }
    for (let i = 0; i < 3; i++) cur.hips[i] += (pose.hips[i] - cur.hips[i]) * k;
    cur.lift += (pose.lift - cur.lift) * k;
    joints.Hips?.position.set(restHips.x + cur.hips[0] * legs, restHips.y + cur.hips[1] * legs, restHips.z + cur.hips[2] * legs);
    arms.forEach((n, i) => { n.position.y = armY[i] + cur.lift; });
  }

  // A child patient is built at child stature and proportions: the whole body is scaled by age,
  // and the head stays proportionately larger than an adult's shrunk down. Scenario clinical
  // data is untouched; only the 3D body is scaled.
  const child = childProfile(age);
  if (child) {
    root.scaling.set(child.widthScale, child.heightScale, child.heightScale);
    if (joints.Head) joints.Head.scaling.set(child.headScale, child.headScale, child.headScale);
  } else if (elderly) {
    root.scaling.set(elderly.widthScale, elderly.heightScale, elderly.heightScale);
  }
  const profile = child ?? elderly;
  /** Poses by name (pose.js basePose): stand, walk (phase in cycles), sit, floorSit, work. */
  const setPose = (pose, phase = 0) => drive(basePose(pose, phase));
  setPose("stand");

  return { root, joints, face: FACES[look.model], seatDrop, child, elderly, profile, setPose, drive, dispose: () => { hair?.dispose(); inst.dispose(); recolored.forEach((m) => m.dispose()); } };
}

/** Hang a built hair style on the head joint (the file is in that joint's frame) and color it. */
async function wearHair(scene, style, color, head, name) {
  const c = await container(scene, style);
  const inst = c.instantiateModelsToScene((n) => `${name}_${n}`, false, { doNotInstantiate: true });
  const meshes = inst.rootNodes.flatMap((r) => r.getChildMeshes(false));
  let mat = null;
  for (const m of meshes) {
    m.parent = head;
    m.position.setAll(0);
    m.rotationQuaternion = Quaternion.Identity();
    m.scaling.setAll(1);
    mat ??= m.material.clone(`${name}_MH_Hair`);
    mat.albedoColor = hex(color);
    m.material = mat;
  }
  if (mat) dressHair(mat);
  for (const r of inst.rootNodes) r.dispose(true);
  return { dispose: () => { for (const m of meshes) m.dispose(); mat?.dispose(); } };
}
