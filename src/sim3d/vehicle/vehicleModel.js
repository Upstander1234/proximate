// vehicleModel.js: attach a Blender-built glTF body (public/models/*.glb) to a
// raycast vehicle and keep its wheels in step with the physics: suspension
// travel, steering and rolling spin. The physics box mesh is hidden; the model
// is a child of it, so it follows the body exactly.
import "@babylonjs/loaders/glTF";
import { ImportMeshAsync, TransformNode, Quaternion, Vector3 } from "@babylonjs/core";
import { applyToon } from "../render/toon.js";
import { finishCarMaterial } from "../render/finishes.js";
import { GRAVITY } from "../../world/units.js";
import { engineRpm } from "../audio/ambient.js";

const NAMES = { FL: "Wheel_FL", FR: "Wheel_FR", RL: "Wheel_RL", RR: "Wheel_RR" };

const SWEEP = 4 * Math.PI / 3; // every dial's scale covers 240 degrees
// The gear marker's travel from P along the lettering, and the column lever's drop, per
// gear (measured on the model's letters; the lever angles by eye).
const GEARS = { P: { mark: 0, lever: 0 }, R: { mark: -0.0143, lever: 0.12 }, D: { mark: -0.047, lever: 0.36 } };
// How far each pedal swings at the bottom of its travel, radians [A].
const PEDAL_TRAVEL = { GasPedal: 0.24, BrakePedal: 0.2, ParkPedal: 0.3 };
const BUTTON_TRAVEL_M = 0.007;

/**
 * Move the cab's controls, where the model has them as their own nodes (the Type III;
 * a part that is missing is skipped). The wheel turns about its column (local y) at
 * 17:1, a usual cutaway van ratio [A]; the needles sweep from 0 to 120 mph and 0 to
 * 5000 rpm about the dial's face, the tach on the same engine speed the sound uses.
 */
export function createCabControls(root, veh) {
  const nodes = root.getDescendants(false);
  const find = (name) => nodes.find((n) => n.name === name);
  const turn = (name, axis) => {
    const node = find(name);
    const rest = node?.rotationQuaternion?.clone();
    return rest ? (angle) => rest.multiplyToRef(Quaternion.RotationAxis(axis, angle), node.rotationQuaternion) : () => {};
  };
  const X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1);
  const wheel = turn("SteeringWheel", Y);
  const speedo = turn("SpeedoNeedle", Z);
  const tach = turn("TachNeedle", Z);
  const pedals = Object.entries(PEDAL_TRAVEL).map(([name, travel]) => ({ name, travel, set: turn(name, X), at: 0 }));
  const lever = turn("Shifter", Z);
  const mark = find("GearMark");
  const markRest = mark?.position.x;
  const buttons = nodes.filter((n) => n.name.startsWith("Ctl_")).map((n) => ({ node: n, name: n.name.slice(4), rest: n.position.y }));
  let rpm = 700, leverAt = 0;

  return (dt, { driven = true, handbrake = false, isDown } = {}) => {
    const speed = Math.abs(veh.forwardSpeed());
    const { throttle = 0, brake = 0, reverse = false } = veh.input;
    const k = Math.min(1, dt * 12); // a key is all or nothing; a foot and a needle are not
    wheel(-veh.state.steerAngle * 17);
    speedo((Math.min(120, speed * 2.23694) / 120) * SWEEP);
    rpm += (engineRpm(speed, throttle) - rpm) * k;
    tach((Math.min(5000, rpm) / 5000) * SWEEP);
    // Nobody at the wheel: in Park with the parking brake set, feet off the pedals.
    const want = {
      GasPedal: driven ? throttle : 0,
      BrakePedal: driven && !handbrake ? brake : 0,
      ParkPedal: !driven || handbrake ? 1 : 0,
    };
    for (const p of pedals) {
      p.at += (want[p.name] - p.at) * k;
      p.set(-p.at * p.travel); // the pad swings away from the seats, toward the firewall
    }
    const gear = GEARS[!driven ? "P" : reverse ? "R" : "D"];
    leverAt += (gear.lever - leverAt) * k;
    lever(leverAt);
    if (mark) mark.position.x = markRest + gear.mark;
    for (const b of buttons) b.node.position.y = b.rest - (isDown?.(b.name) ? BUTTON_TRAVEL_M : 0);
  };
}

/**
 * Load url and attach it to veh (from createRaycastVehicle). Returns { root,
 * sync(dt, cab) }; call sync after each physics step or once per rendered frame.
 * cab is what the cab's controls show beyond the vehicle's own inputs:
 * { driven: somebody is at the wheel, handbrake, isDown(name) for the console }.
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

  const cabSync = createCabControls(root, veh);

  function sync(dt, cab) {
    cabSync(dt, cab);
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
