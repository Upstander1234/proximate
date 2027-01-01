// vehicleModel.js: attach a Blender-built glTF body (public/models/*.glb) to a
// raycast vehicle and keep its wheels in step with the physics: suspension
// travel, steering and rolling spin. The physics box mesh is hidden; the model
// is a child of it, so it follows the body exactly.
import "@babylonjs/loaders/glTF";
import { ImportMeshAsync, TransformNode, Quaternion, Vector3, VertexBuffer, DynamicTexture, ParticleSystem, Color3, Color4, MeshBuilder, StandardMaterial } from "@babylonjs/core";
import { applyToon } from "../render/toon.js";
import { finishCarMaterial } from "../render/finishes.js";
import { GRAVITY } from "../../world/units.js";
import { engineRpm } from "../audio/ambient.js";
import { applyCrumple, createCrumpleState, CRUMPLE } from "./crumple.js";
import { fuelFrac } from "./fuel.js";
import { tempFrac } from "./engineTemp.js";
import { createWipers, sharedLensWeather } from "../render/lensWeather.js";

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
    if (!node) return () => {};
    if (!node.rotationQuaternion) node.rotationQuaternion = Quaternion.Identity();
    const rest = node.rotationQuaternion.clone();
    return (angle) => rest.multiplyToRef(Quaternion.RotationAxis(axis, angle), node.rotationQuaternion);
  };
  const X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1);
  const wheel = turn("SteeringWheel", Y);
  const speedo = turn("SpeedoNeedle", Z);
  const tach = turn("TachNeedle", Z);
  const fuelNeedle = turn("FuelNeedle", Z);
  const tempNeedle = turn("TempNeedle", Z);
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
    // Fuel and coolant needles read the truck's own state (fuel.js, engineTemp.js).
    if (veh.state?.fuel) fuelNeedle(fuelFrac(veh.state.fuel) * SWEEP);
    if (veh.state?.engineTemp) tempNeedle(tempFrac(veh.state.engineTemp) * SWEEP);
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
/** Two wiper arms on the windshield, turning about the glass's own rake when it rains. */
function makeWipers(scene, host, root) {
  const hasGlass = root.getChildMeshes?.(false)?.some((m) => /windshield/i.test(m.name));
  const sweeps = [];
  if (hasGlass) {
    const mat = new StandardMaterial("wiper_rubber", scene);
    mat.diffuseColor = Color3.FromHexString("#15171A").toLinearSpace(); mat.specularColor = new Color3(0.04, 0.04, 0.04);
    // Windshield spans y 1.5 to 2.16 and z 2.10 to 1.62: base at the lower edge, raked back.
    for (const x of [-0.42, 0.42]) {
      const base = new TransformNode(`wiper_base_${x}`, scene);
      base.parent = host; base.position.set(x, 1.53, 2.04); base.rotation.x = -0.61;
      const sweep = new TransformNode(`wiper_sweep_${x}`, scene);
      sweep.parent = base; sweep.rotation.z = -1.05;
      const arm = MeshBuilder.CreateBox(`wiper_arm_${x}`, { width: 0.022, height: 0.29, depth: 0.014 }, scene);
      arm.parent = sweep; arm.position.y = 0.145; arm.material = mat; arm.isPickable = false;
      const blade = MeshBuilder.CreateBox(`wiper_blade_${x}`, { width: 0.028, height: 0.52, depth: 0.022 }, scene);
      blade.parent = sweep; blade.position.set(0, 0.43, 0.006); blade.material = mat; blade.isPickable = false;
      sweeps.push(sweep);
    }
  }
  return { set(angle) { for (const s of sweeps) s.rotation.z = angle; }, count: sweeps.length };
}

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
  const wipers = makeWipers(scene, host, root), wipeState = createWipers();

  function sync(dt, cab) {
    cabSync(dt, cab);
    const v = veh.forwardSpeed();
    wipeState.update(dt, { rain: sharedLensWeather.isRaining(), driving: Math.abs(v) > 0.2, speed: v });
    wipers.set(wipeState.angle);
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
  return { root, host, sync, materials, wipers, wheelCount: wheels.length, crumple: createCrumpleState() };
}

// --- Crumple zones (vehicle/crumple.js) ----------------------------------------------
// One call per impact from call3d when the chassis hits something solid. Vehicles that
// are not hit do no work: there is no per-frame crumple update.

const dustTextures = new WeakMap();
function dustTexture(scene) {
  let tex = dustTextures.get(scene);
  if (tex && !tex.isDisposed?.()) return tex;
  try {
    tex = new DynamicTexture("crumple_dust", { width: 32, height: 32 }, scene, true);
    const g = tex.getContext();
    g.clearRect(0, 0, 32, 32);
    const grad = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    grad.addColorStop(0, "rgba(255,255,255,0.6)");
    grad.addColorStop(0.55, "rgba(255,255,255,0.28)");
    grad.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = grad; g.fillRect(0, 0, 32, 32);
    tex.update();
  } catch { return null; }
  dustTextures.set(scene, tex);
  return tex;
}

function dustPuff(scene, at) {
  try {
    const tex = dustTexture(scene);
    if (!tex) return;
    const ps = new ParticleSystem("crumpleDust", 18, scene);
    ps.particleTexture = tex;
    ps.emitter = at.clone();
    ps.minEmitBox = new Vector3(-0.25, -0.1, -0.25);
    ps.maxEmitBox = new Vector3(0.25, 0.2, 0.25);
    ps.color1 = new Color4(0.62, 0.59, 0.52, 0.5);
    ps.color2 = new Color4(0.72, 0.69, 0.62, 0.35);
    ps.colorDead = new Color4(0.7, 0.68, 0.62, 0);
    ps.minSize = 0.18; ps.maxSize = 0.55;
    ps.minLifeTime = 0.25; ps.maxLifeTime = 0.7;
    ps.direction1 = new Vector3(-0.5, 0.4, -0.5);
    ps.direction2 = new Vector3(0.5, 1.0, 0.5);
    ps.minEmitPower = 0.4; ps.maxEmitPower = 1.1;
    ps.gravity = new Vector3(0, 0.2, 0);
    ps.emitRate = 0; ps.manualEmitCount = 14;
    ps.blendMode = ParticleSystem.BLENDMODE_STANDARD;
    ps.targetStopDuration = 0.35; ps.disposeOnStop = true;
    ps.start();
  } catch { /* no canvas or particles available: the crush still happened */ }
}

function deformFront(model, squashM) {
  const { root, host } = model;
  if (!root || !host || !(squashM > 0)) return;
  const hostWorld = host.computeWorldMatrix(true);
  const hostInv = hostWorld.clone().invert();
  const from = CRUMPLE.frontFromZ, to = CRUMPLE.frontToZ;
  const span = Math.max(0.1, to - from);
  const local = new Vector3(), worldPos = new Vector3(), out = new Vector3();
  const meshes = [root, ...(root.getChildMeshes?.(false) ?? [])];
  for (const mesh of meshes) {
    if (!mesh?.getTotalVertices?.()) continue;
    const positions = mesh.getVerticesData(VertexBuffer.PositionKind);
    if (!positions?.length) continue;
    const meshWorld = mesh.computeWorldMatrix(true);
    const meshInv = meshWorld.clone().invert();
    let changed = false;
    for (let i = 0; i < positions.length; i += 3) {
      const px = positions[i], py = positions[i + 1], pz = positions[i + 2];
      if (!Number.isFinite(px + py + pz)) continue;
      local.set(px, py, pz);
      Vector3.TransformCoordinatesToRef(local, meshWorld, worldPos);
      Vector3.TransformCoordinatesToRef(worldPos, hostInv, local);
      if (local.z <= from) continue;
      const t = Math.min(1, Math.max(0, (local.z - from) / span));
      const shift = squashM * t * t * (3 - 2 * t);
      local.z -= shift;
      local.x *= 1 - 0.06 * (shift / Math.max(0.01, CRUMPLE.maxSquashM)) * t;
      Vector3.TransformCoordinatesToRef(local, meshInv, out);
      positions[i] = out.x; positions[i + 1] = out.y; positions[i + 2] = out.z;
      changed = true;
    }
    if (changed) {
      mesh.updateVerticesData(VertexBuffer.PositionKind, positions, false);
      mesh.refreshBoundingInfo?.();
    }
  }
}

function scuffPaint(model) {
  const wear = Math.min(1, model.crumple?.paint ?? 0);
  if (!(wear > 0)) return;
  const scuff = new Color3(0.24, 0.23, 0.21);
  const mix = Math.min(0.55, wear * 2.2);
  for (const [name, m] of model.materials ?? []) {
    if (!/Body_White|^body |Stripe_|paint/i.test(name)) continue;
    const base = m.metadata?.base?.clone?.() ?? m.albedoColor?.clone?.();
    if (!base) continue;
    const c = Color3.Lerp(base, scuff, mix);
    m.metadata = { ...(m.metadata ?? {}), base: c.clone() };
    m.albedoColor = c;
    m.roughness = Math.min(0.85, (m.roughness ?? 0.2) + wear * 1.8);
  }
}

/**
 * One impact on a vehicle model: impact = { speed (m/s), point?, direction? }.
 * Squashes the front end along the hit direction up to CRUMPLE.maxSquashM, adds a
 * little paint scuff and a small dust puff. Returns the crumple result, or null when
 * the hit is too soft or the body is already at its limit. Tune in vehicle/crumple.js.
 */
export function applyVehicleImpact(vehicle, impact = {}) {
  if (!vehicle?.root || !vehicle.crumple) return null;
  const hit = applyCrumple(vehicle.crumple, impact);
  if (!hit) return null;
  deformFront(vehicle, hit.squashM);
  scuffPaint(vehicle);
  if (hit.dust) {
    const scene = vehicle.root.getScene?.();
    let at = impact.point;
    if (!at && vehicle.host) {
      const m = vehicle.host.computeWorldMatrix?.(true);
      at = m ? Vector3.TransformCoordinates(new Vector3(0, -0.3, 2.9), m) : vehicle.host.getAbsolutePosition?.();
    }
    if (scene && at) dustPuff(scene, at);
  }
  return hit;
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
