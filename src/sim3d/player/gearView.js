// gearView.js: the responder's own badge, stethoscope and shears on the player model, and the
// little shapes left on the ground when an item is put down. The state lives in
// equipment/personalGear.js; this only shows it. Materials use the existing toonMaterial entry
// point, with a DynamicTexture for the name and service on the badge.
import { MeshBuilder, TransformNode, Color3, PBRMaterial, DynamicTexture } from "@babylonjs/core";
import { toonMaterial } from "../render/toon.js";

function mat(scene, name, hex, opts) { return toonMaterial(scene, name, Color3.FromHexString(hex).toLinearSpace(), opts); }
function attach(scene, name, mesh, parent, position = [0, 0, 0], rotation = [0, 0, 0]) {
  mesh.parent = parent;
  mesh.position.set(...position);
  mesh.rotation.set(...rotation);
  mesh.isPickable = false;
  return mesh;
}
function badgeMaterial(scene, name, service) {
  const tex = new DynamicTexture("personal_badge_tex", { width: 256, height: 160 }, scene, true);
  const c = tex.getContext();
  c.fillStyle = "#E8EDF2"; c.fillRect(0, 0, 256, 160);
  c.fillStyle = "#1F3E66"; c.fillRect(0, 0, 256, 42);
  c.fillStyle = "#FFFFFF"; c.font = "bold 26px sans-serif"; c.textAlign = "center";
  c.fillText("NORTHWOOD EMS", 128, 30);
  c.fillStyle = "#16202C"; c.font = "bold 25px sans-serif";
  c.fillText(String(name || "Responder").slice(0, 22), 128, 86);
  c.fillStyle = "#3A4654"; c.font = "20px sans-serif";
  c.fillText(String(service || "EMS").slice(0, 24), 128, 122);
  tex.update();
  const m = new PBRMaterial("personal_badge_mat", scene);
  m.albedoTexture = tex; m.albedoColor = Color3.White();
  m.metallic = 0; m.roughness = 0.42; m.backFaceCulling = false;
  return { material: m, texture: tex };
}

/** On-body meshes, parented to the player's joints. state() returns { badge, scope, shears } locations. */
export function createPersonalGearView(scene, joints, { name, service, state = () => ({}) } = {}) {
  const groups = {};
  const made = [];
  const group = (id, jointName, position, rotation) => {
    const joint = joints?.[jointName];
    if (!joint) return null;
    const g = new TransformNode(`personal_${id}`, scene);
    g.parent = joint; g.position.set(...position); g.rotation.set(...rotation);
    groups[id] = g; made.push(g);
    return g;
  };
  // Badge: clipped to the left chest, facing forward.
  const badge = group("badge", "Spine", [0.07, 0.16, 0.135], [0, 0, 0]);
  if (badge) {
    const bm = badgeMaterial(scene, name, service);
    const card = MeshBuilder.CreatePlane("personal_badge_card", { width: 0.072, height: 0.048 }, scene);
    card.material = bm.material; attach(scene, "badge", card, badge, [0, 0, 0.001]);
    const clip = MeshBuilder.CreateBox("personal_badge_clip", { width: 0.016, height: 0.02, depth: 0.008 }, scene);
    clip.material = mat(scene, "personal_badge_clip_mat", "#20242A"); attach(scene, "badge_clip", clip, badge, [0, 0.024, -0.001]);
    made.push(card, clip);
    badge.metadata = { texture: bm.texture };
  }
  // Stethoscope: tubing round the neck and down the chest, chest piece at the left side.
  const scope = group("scope", "Chest", [0, 0, 0], [0, 0, 0]);
  if (scope) {
    const dark = mat(scene, "personal_scope_mat", "#1B1C20"), metal = mat(scene, "personal_scope_metal", "#C8CCD2");
    const loop = MeshBuilder.CreateTorus("personal_scope_loop", { diameter: 0.17, thickness: 0.014, tessellation: 20 }, scene);
    loop.material = dark; attach(scene, "scope_loop", loop, scope, [0, 0.26, 0.02], [Math.PI / 2, 0, 0]);
    for (const side of [-1, 1]) {
      const tube = MeshBuilder.CreateCylinder("personal_scope_tube", { height: 0.2, diameter: 0.012, tessellation: 8 }, scene);
      tube.material = dark; attach(scene, "scope_tube", tube, scope, [side * 0.055, 0.16, 0.115], [0.08, 0, side * 0.06]);
      made.push(tube);
    }
    const chest = MeshBuilder.CreateCylinder("personal_scope_chest", { height: 0.022, diameter: 0.046, tessellation: 14 }, scene);
    chest.material = metal; attach(scene, "scope_chest", chest, scope, [0.075, 0.045, 0.125], [Math.PI / 2, 0, 0]);
    made.push(loop, chest);
  }
  // Trauma shears: folded at the right hip.
  const shears = group("shears", "Hips", [0.19, 0.06, 0.02], [0, 0, 0.35]);
  if (shears) {
    const steel = mat(scene, "personal_shears_steel", "#C8CDD2"), grip = mat(scene, "personal_shears_grip", "#A32632");
    for (const side of [-1, 1]) {
      const blade = MeshBuilder.CreateBox("personal_shears_blade", { width: 0.008, height: 0.1, depth: 0.004 }, scene);
      blade.material = steel; attach(scene, "shears_blade", blade, shears, [side * 0.004, 0.035, side * 0.002], [0, side * 0.35, 0]);
      const loop = MeshBuilder.CreateTorus("personal_shears_loop", { diameter: 0.036, thickness: 0.008, tessellation: 14 }, scene);
      loop.material = grip; attach(scene, "shears_loop", loop, shears, [side * 0.014, -0.04, 0], [Math.PI / 2, 0, 0]);
      made.push(blade, loop);
    }
  }
  function update() {
    const s = state() ?? {};
    for (const id of ["badge", "scope", "shears"]) groups[id]?.setEnabled(s[id] === "on");
  }
  update();
  return {
    update,
    dispose() {
      const tex = groups.badge?.metadata?.texture;
      for (const g of made) g.dispose();
      try { tex?.dispose(); } catch { /* already gone */ }
    },
  };
}

/** Small shapes for items left on scene (not spares in the rig). Sync with personal gear items(). */
export function createGearDropView(scene) {
  const nodes = new Map();
  const colors = { badge: "#E8EDF2", scope: "#1B1C20", shears: "#A32632" };
  function make(id) {
    const root = new TransformNode(`gear_drop_${id}`, scene);
    const body = MeshBuilder.CreateBox(`gear_drop_${id}_body`, { width: 0.075, height: 0.012, depth: 0.05 }, scene);
    body.parent = root; body.material = mat(scene, `gear_drop_${id}_mat`, colors[id] ?? "#888888"); body.isPickable = false;
    if (id === "shears") {
      const h = MeshBuilder.CreateTorus(`gear_drop_${id}_handle`, { diameter: 0.045, thickness: 0.01, tessellation: 14 }, scene);
      h.parent = root; h.position.set(0.02, 0.018, 0); h.rotation.x = Math.PI / 2; h.material = body.material; h.isPickable = false;
    }
    root.setEnabled(false);
    return { root, body };
  }
  function sync(items = []) {
    const sceneItems = new Map((items ?? []).filter((i) => i.location === "scene" && i.at).map((i) => [i.id, i]));
    for (const [id, item] of sceneItems) {
      const n = nodes.get(id) ?? nodes.set(id, make(id)).get(id);
      n.root.position.set(item.at.x, item.at.y + 0.02, item.at.z);
      n.root.setEnabled(true);
    }
    for (const [id, n] of nodes) if (!sceneItems.has(id)) n.root.setEnabled(false);
  }
  return { sync, dispose() { for (const n of nodes.values()) n.root.dispose(false, true); nodes.clear(); } };
}
