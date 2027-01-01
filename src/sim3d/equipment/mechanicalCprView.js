// mechanicalCprView.js: the mechanical CPR device on the patient's chest, as simple meshes.
// The rules (call/mechanicalCpr.js) decide the step and whether it runs; this only draws what
// has been fitted so far: the back plate, the band and piston, the straps, and a status lamp.
import { MeshBuilder, TransformNode, Color3 } from "@babylonjs/core";
import { toonMaterial } from "../render/toon.js";

export function createMechanicalCprView(scene, parent) {
  const root = new TransformNode("mechanical_cpr", scene);
  root.parent = parent;
  root.position.set(0, 0.2, 0.02);

  const mat = (name, hex, alpha = 1) => {
    const m = toonMaterial(scene, `mech_${name}`, Color3.FromHexString(hex));
    m.alpha = alpha;
    return m;
  };
  const plate = MeshBuilder.CreateBox("mech_plate", { width: 0.36, height: 0.035, depth: 0.36 }, scene);
  plate.parent = root; plate.position.set(0, -0.1, 0); plate.material = mat("plate", "#2B2E33");
  const band = MeshBuilder.CreateCylinder("mech_band", { diameter: 0.36, height: 0.12, tessellation: 18 }, scene);
  band.parent = root; band.position.set(0, 0.02, 0); band.material = mat("band", "#B9BDC1", 0.72);
  const piston = MeshBuilder.CreateCylinder("mech_piston", { diameter: 0.09, diameterTop: 0.07, height: 0.2, tessellation: 14 }, scene);
  piston.parent = root; piston.position.set(0, 0.15, 0); piston.material = mat("piston", "#353A40");
  const head = MeshBuilder.CreateCylinder("mech_head", { diameter: 0.11, height: 0.04, tessellation: 14 }, scene);
  head.parent = root; head.position.set(0, 0.26, 0); head.material = mat("head", "#D9772B");
  const lamp = MeshBuilder.CreateSphere("mech_lamp", { diameter: 0.035, segments: 8 }, scene);
  lamp.parent = root; lamp.position.set(0, 0.31, 0);
  const lampMat = toonMaterial(scene, "mech_lamp", Color3.FromHexString("#333A33"));
  lamp.material = lampMat;
  const straps = [];
  for (const side of [-1, 1]) {
    const s = MeshBuilder.CreateBox("mech_strap", { width: 0.035, height: 0.03, depth: 0.34 }, scene);
    s.parent = root; s.position.set(side * 0.17, 0.08, 0); s.rotation.z = side * 0.18;
    s.material = mat("strap", "#1E2124");
    straps.push(s);
  }
  for (const m of [plate, band, piston, head, lamp, ...straps]) m.isPickable = false;

  function sync({ step = 0, running = false, visible = false, t = 0 } = {}) {
    root.setEnabled(!!visible);
    plate.setEnabled(step >= 1);
    band.setEnabled(step >= 2);
    piston.setEnabled(step >= 2);
    head.setEnabled(step >= 2);
    for (const s of straps) s.setEnabled(step >= 3);
    lamp.setEnabled(step >= 3 || running);
    if (running) {
      const on = Math.floor(t * 2) % 2 === 0;
      lampMat.albedoColor = Color3.FromHexString(on ? "#5CFF7A" : "#1C4A26");
      lampMat.emissiveColor = on ? Color3.FromHexString("#3CFF5E") : Color3.Black();
    } else {
      lampMat.albedoColor = Color3.FromHexString("#3A403A");
      lampMat.emissiveColor = Color3.Black();
    }
  }
  sync({});
  return { root, sync, dispose() { root.dispose(false, true); } };
}
