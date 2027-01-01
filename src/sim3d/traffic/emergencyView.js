// emergencyView.js: Babylon side of emergencyTraffic.js. Each background unit is one street model
// (nw_rescue, nw_engine, nw_police) with two flashing roof lamps. The fleet is at most four units,
// so each one is its own mesh; distant units are hidden and their model is not updated.
import { MeshBuilder, StandardMaterial, Color3, TransformNode } from "@babylonjs/core";
import { loadCarMesh } from "./carModels.js";
import { VEHICLE_SIZE } from "../world/streetRules.js";
import { flashPattern } from "../vehicle/emergencyLights.js";

export async function createEmergencyView(scene, units) {
  const root = new TransformNode("backgroundEmergency", scene);
  const red = new StandardMaterial("bg_em_red", scene);
  red.disableLighting = true; red.emissiveColor = new Color3(1, 0.08, 0.05); red.diffuseColor = new Color3(0, 0, 0);
  const blue = new StandardMaterial("bg_em_blue", scene);
  blue.disableLighting = true; blue.emissiveColor = new Color3(0.08, 0.3, 1); blue.diffuseColor = new Color3(0, 0, 0);
  const views = [];
  for (const unit of units) {
    const mesh = await loadCarMesh(scene, unit.model, `bg_${unit.id}`, root);
    const size = VEHICLE_SIZE[unit.model] ?? VEHICLE_SIZE.rescue;
    const lampY = Math.max(1.4, size.h - 0.18);
    const lampZ = unit.kind === "police" ? 0.1 : 0.45;
    const mkLamp = (name, material, x) => {
      const lamp = MeshBuilder.CreateBox(name, { width: 0.34, height: 0.16, depth: 0.34 }, scene);
      lamp.material = material; lamp.parent = mesh; lamp.position.set(x, lampY, lampZ);
      lamp.isPickable = false;
      return lamp;
    };
    const redLamp = mkLamp(`bg_${unit.id}_red`, red, -0.4);
    const blueLamp = mkLamp(`bg_${unit.id}_blue`, blue, 0.4);
    views.push({ unit, mesh, redLamp, blueLamp });
  }
  function sync(t = 0) {
    const flash = flashPattern(t);
    for (const v of views) {
      const u = v.unit;
      const on = !!u.active;
      v.mesh.setEnabled(on);
      if (!on) { v.redLamp.setEnabled(false); v.blueLamp.setEnabled(false); continue; }
      v.mesh.position.set(u.x, 0, u.y);
      v.mesh.rotationQuaternion = null;
      v.mesh.rotation.y = Math.atan2(u.hx, u.hy);
      const lit = !!u.lights;
      v.redLamp.setEnabled(lit && flash.red > 0.5);
      v.blueLamp.setEnabled(lit && flash.blue > 0.5);
    }
  }
  sync(0);
  return {
    root, views, sync,
    dispose() {
      for (const v of views) { v.mesh.dispose(); }
      red.dispose(); blue.dispose(); root.dispose();
    },
  };
}
