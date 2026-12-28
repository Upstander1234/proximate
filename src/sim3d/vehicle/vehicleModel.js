// vehicleModel.js: attach a Blender-built glTF body (public/models/*.glb) to a
// raycast vehicle and keep its wheels in step with the physics: suspension
// travel, steering and rolling spin. The physics box mesh is hidden; the model
// is a child of it, so it follows the body exactly.
import "@babylonjs/loaders/glTF";
import { ImportMeshAsync, TransformNode, Quaternion, Vector3 } from "@babylonjs/core";
import { applyToon } from "../render/toon.js";
import { finishCarMaterial } from "../render/finishes.js";
import { GRAVITY } from "../../world/units.js";

const NAMES = { FL: "Wheel_FL", FR: "Wheel_FR", RL: "Wheel_RL", RR: "Wheel_RR" };

/**
 * Load url and attach it to veh (from createRaycastVehicle). Returns { root,
 * sync(dt) }; call sync after each physics step or once per rendered frame.
 */
export async function attachVehicleModel(scene, veh, url, { toon = true, lightDir } = {}) {
  const p = veh.params;
  const he = p.halfExtents;
  const res = await ImportMeshAsync(url, scene);
  const root = res.meshes[0]; // glTF __root__ (handles the handedness flip)
  // Model frame: ground at y = 0, mid-wheelbase near z = 0, +z forward.
  // Chassis frame: box center at the origin. At rest the wheel center sits
  // restLength - static compression below the box bottom.
  const cStatic = (p.mass * GRAVITY) / 4 / p.springRate;
  const host = new TransformNode("vehicleModel", scene);
  host.parent = veh.mesh;
  host.position.set(0, -he.y - p.restLength + cStatic - p.wheelRadius, 0);
  root.parent = host;
  const materials = toon ? applyToon(root, scene, lightDir ? { lightDir } : {}) : new Map();
  materials.forEach(finishCarMaterial); // types I and II came matte
  veh.mesh.isVisible = false;

  host.computeWorldMatrix(true);
  root.computeWorldMatrix(true);
  const invChassis = veh.mesh.getWorldMatrix().clone().invert();
  const wheels = [];
  for (const wh of veh.state.wheels) {
    const node = scene.getNodeById(NAMES[wh.name]) ?? scene.getNodeByName(NAMES[wh.name]);
    if (!node) continue;
    node.computeWorldMatrix(true);
    const pivot = new TransformNode(`pivot_${wh.name}`, scene);
    pivot.parent = veh.mesh;
    pivot.position = Vector3.TransformCoordinates(node.getAbsolutePosition(), invChassis);
    pivot.rotationQuaternion = Quaternion.Identity();
    node.setParent(pivot); // keeps the wheel's world transform
    wheels.push({ wh, pivot, restY: pivot.position.y, spin: 0 });
  }

  // The cab's steering wheel and speedometer needle, where the model has them as their
  // own nodes. The wheel turns about its column (local y) at 17:1, a usual cutaway van
  // ratio [A]; the needle sweeps 240 degrees from 0 to 120 mph about the dial's face.
  const turnable = (name, axis, angle) => {
    const node = root.getDescendants(false).find((n) => n.name === name);
    const rest = node?.rotationQuaternion?.clone();
    return rest ? () => rest.multiplyToRef(Quaternion.RotationAxis(axis, angle()), node.rotationQuaternion) : null;
  };
  const gauges = [
    turnable("SteeringWheel", new Vector3(0, 1, 0), () => -veh.state.steerAngle * 17),
    turnable("SpeedoNeedle", new Vector3(0, 0, 1), () => (Math.min(120, Math.abs(veh.forwardSpeed()) * 2.23694) / 120) * (4 * Math.PI / 3)),
  ].filter(Boolean);

  function sync(dt) {
    for (const turn of gauges) turn();
    const v = veh.forwardSpeed();
    for (const w of wheels) {
      // Contact: compression above static raises the wheel; airborne: full droop.
      const c = w.wh.contact ? w.wh.compression : 0;
      w.pivot.position.y = w.restY + (c - cStatic);
      // Positive rotation about +x rolls the top toward +z (forward).
      w.spin = (w.spin + (v * dt) / p.wheelRadius) % (2 * Math.PI);
      const steer = w.wh.front ? veh.state.steerAngle : 0;
      Quaternion.RotationYawPitchRollToRef(steer, w.spin, 0, w.pivot.rotationQuaternion);
    }
  }
  return { root, host, sync, materials, wheelCount: wheels.length };
}

/**
 * Attach an interior body (public/models/*_interior.glb) to a model's `host` node.
 * The interiors are modeled in the same frame as their exterior (ground at y = 0,
 * mid-wheelbase at z = 0), which is exactly the host frame, so it goes on at the
 * origin and rides with the body. Returns { root, materials }.
 */
export async function attachVehicleInterior(scene, host, url, { toon = true, lightDir } = {}) {
  const res = await ImportMeshAsync(url, scene);
  const root = res.meshes[0]; // glTF __root__ again
  root.parent = host;
  root.position.set(0, 0, 0);
  const materials = toon ? applyToon(root, scene, lightDir ? { lightDir } : {}) : new Map();
  return { root, materials };
}
