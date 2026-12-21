// Phase 0 spike S1: headless validation of the raycast ambulance
// (src/sim3d/vehicle/raycastVehicle.js) on Havok in Node.
// Targets are ranges, each with its basis; see the parameter tags in the
// vehicle module. Run: node src/scripts/verifyVehicle.mjs
import fs from "node:fs";
import HavokPhysics from "@babylonjs/havok";
import { NullEngine, Scene, Vector3, HavokPlugin, MeshBuilder, PhysicsAggregate, PhysicsShapeType, Logger } from "@babylonjs/core";
import { createRaycastVehicle, AMBULANCE_TYPES } from "../sim3d/vehicle/raycastVehicle.js";
// --type=I|II|III (default III)
const TYPE = (process.argv.find((a) => a.startsWith("--type=")) || "--type=III").slice(7);
const VEHICLE = AMBULANCE_TYPES[TYPE];
if (!VEHICLE) throw new Error(`unknown type ${TYPE}`);
console.log(`vehicle type ${TYPE}`);

Logger.LogLevels = Logger.ErrorLogLevel;
const hk = await HavokPhysics({ wasmBinary: fs.readFileSync(new URL("../../node_modules/@babylonjs/havok/lib/esm/HavokPhysics.wasm", import.meta.url)) });
const DT = 1 / 60;
const MPH = 0.44704;

let passed = 0, failed = 0;
const ok = (name, cond, detail = "") => { if (cond) passed++; else failed++; console.log(`${cond ? "PASS" : "FAIL"} ${name}${detail ? "  " + detail : ""}`); };

function world(yaw = 0) {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  scene.enablePhysics(new Vector3(0, -9.81, 0), new HavokPlugin(false, hk));
  const ground = MeshBuilder.CreateBox("ground", { width: 4000, height: 1, depth: 4000 }, scene);
  ground.position.y = -0.5;
  const agg = new PhysicsAggregate(ground, PhysicsShapeType.BOX, { mass: 0, friction: 0.8 }, scene);
  agg.shape.filterMembershipMask = 1;
  const mesh = MeshBuilder.CreateBox("chassis", { width: 1, height: 1, depth: 1 }, scene);
  const veh = createRaycastVehicle(scene, mesh, VEHICLE, { yaw });
  const pe = scene.getPhysicsEngine();
  const tick = () => { veh.step(DT); pe._step(DT); };
  return { scene, veh, mesh, tick, dispose: () => engine.dispose() };
}

function settle(w, s = 3) { for (let i = 0; i < s / DT; i++) w.tick(); }

// 1. Static rest: four contacts, static compression ~ m g / 4 / k, no drift.
{
  const w = world(); settle(w);
  const p = VEHICLE;
  const expect = p.mass * 9.81 / 4 / p.springRate;
  const comp = w.veh.state.wheels.map((x) => x.compression);
  const avg = comp.reduce((a, b) => a + b, 0) / 4;
  ok("rest: all four wheels in contact", w.veh.state.contacts === 4);
  ok("rest: static compression matches m*g/(4k)", Math.abs(avg - expect) < 0.015, `avg=${avg.toFixed(3)} expected=${expect.toFixed(3)}`);
  const x0 = w.mesh.position.clone(); settle(w, 5);
  ok("rest: no drift over 5 s", Vector3.Distance(x0, w.mesh.position) < 0.05, `moved=${Vector3.Distance(x0, w.mesh.position).toFixed(3)} m`);
  ok("rest: two-sided, idle with no throttle stays below 0.05 m/s", Math.abs(w.veh.forwardSpeed()) < 0.05, `v=${w.veh.forwardSpeed().toFixed(3)}`);
  w.dispose();
}

// 1b. Parked at other headings. Regression (2026-12-14): the low-speed side-slip
// force overshot each step and walked the parked vehicle sideways at any start
// heading but 0 (7 cm/s at 90 degrees).
for (const yaw of [0.3, Math.PI / 2, 2.4]) {
  const w = world(yaw); settle(w);
  const x0 = w.mesh.position.clone(); settle(w, 5);
  ok(`rest at heading ${yaw.toFixed(2)} rad: no drift over 5 s`, Vector3.Distance(x0, w.mesh.position) < 0.05, `moved=${Vector3.Distance(x0, w.mesh.position).toFixed(3)} m`);
  w.dispose();
}

// 2. 0-60 mph. [A], NO PUBLISHED ANCHOR FOUND: a loaded gasoline Type III ambulance is believed to take
// roughly the mid-teens of seconds; the range is wide on purpose until measured data exists.
let t60 = Infinity;
{
  const w = world(); settle(w);
  w.veh.input.throttle = 1;
  for (let i = 0; i < 40 / DT; i++) { w.tick(); if (w.veh.forwardSpeed() >= 60 * MPH) { t60 = i * DT; break; } }
  ok("0-60 mph in 11-20 s", t60 >= 11 && t60 <= 20, `t=${t60.toFixed(1)} s`);
  w.dispose();
}

// 3. 60-0 mph stopping distance. [A] target 45-75 m, from d = v^2 / (2 a) at a = 0.5-0.8 g for a loaded
// ABS-equipped 6-ton vehicle (peak tire-road friction on dry asphalt is about 0.8-0.9; a heavy box
// vehicle does not reach it). CORRECTION 2026-12-20: this comment used to cite FMVSS 105 for a 335 ft
// (102 m) limit. A search of the Federal Register found 335 ft at 60 mph for air-braked single-unit
// trucks in FMVSS 121 (the air-brake standard), not in 105, and could not confirm any hydraulic-brake
// figure. 102 m is kept only as an outer sanity bound, labeled as that. The FMVSS 105 hydraulic table
// (49 CFR 571.105, Table II) has not been read; do not quote a number from it until it has.
{
  const w = world(); settle(w);
  w.veh.input.throttle = 1;
  for (let i = 0; i < 60 / DT && w.veh.forwardSpeed() < 60 * MPH; i++) w.tick();
  w.veh.input.throttle = 0; w.veh.input.brake = 1;
  const start = w.mesh.position.clone();
  let i = 0;
  for (; i < 30 / DT && w.veh.speed() > 0.2; i++) w.tick();
  const d = Vector3.Distance(start, w.mesh.position);
  ok("60-0 mph stop within 45-75 m", d >= 45 && d <= 75, `d=${d.toFixed(1)} m in ${(i * DT).toFixed(1)} s`);
  ok("60-0 mph stop inside the 102 m outer bound (the FMVSS 121 air-brake figure, used only as a sanity bound)", d < 102);
  w.dispose();
}

// 3b. 30-0 mph stopping distance, bracketed by physics rather than a regulation: no better than the
// friction limit (mu 0.9 on dry asphalt, d = v^2 / (2 mu g) = 10.2 m) and no worse than the design
// deceleration highway geometry assumes drivers can use (AASHTO Green Book, 3.4 m/s^2, 26.4 m). [E]
{
  const w = world(); settle(w);
  w.veh.input.throttle = 1;
  for (let i = 0; i < 40 / DT && w.veh.forwardSpeed() < 30 * MPH; i++) w.tick();
  w.veh.input.throttle = 0; w.veh.input.brake = 1;
  const start = w.mesh.position.clone();
  for (let i = 0; i < 20 / DT && w.veh.speed() > 0.2; i++) w.tick();
  const d = Vector3.Distance(start, w.mesh.position);
  const v = 30 * MPH;
  ok("30-0 mph stop is no shorter than the friction limit and no longer than the AASHTO design stop", d >= (v * v) / (2 * 0.9 * 9.81) && d <= (v * v) / (2 * 3.4), `d=${d.toFixed(1)} m (${((v * v) / (2 * 0.9 * 9.81)).toFixed(1)} to ${((v * v) / (2 * 3.4)).toFixed(1)})`);
  w.dispose();
}

// 3c. Static stability factor, NHTSA's definition: track / (2 x center-of-mass height); a rigid vehicle
// rolls over at a sustained lateral acceleration of SSF x g. [E] definition. The value for THIS ambulance
// is [A]: no published figure for ambulances was found (the module's own comHeight says so). It must sit
// in the band between a loaded bus (about 0.5-0.7) and a passenger van (about 1.0-1.2); the owner's
// "flips too easily" report (2026-12-14) was a handling problem, fixed by anti-roll bars, not this number.
{
  const ssf = VEHICLE.track / (2 * VEHICLE.comHeight);
  ok("static stability factor is between a loaded bus and a passenger van", ssf > 0.6 && ssf < 1.25, `SSF ${ssf.toFixed(2)} (rolls at ${(ssf).toFixed(2)} g sustained)`);
}

// 4. Coast-down, two-sided: with throttle and brake released at 30 mph the
// vehicle slows from drag and rolling resistance only, and does not stop as
// fast as braking does.
{
  const w = world(); settle(w);
  w.veh.input.throttle = 1;
  for (let i = 0; i < 40 / DT && w.veh.forwardSpeed() < 30 * MPH; i++) w.tick();
  w.veh.input.throttle = 0;
  const v0 = w.veh.forwardSpeed();
  for (let i = 0; i < 5 / DT; i++) w.tick();
  const v5 = w.veh.forwardSpeed();
  const decel = (v0 - v5) / 5;
  ok("coast: decelerates without brakes", decel > 0.05, `${decel.toFixed(2)} m/s^2`);
  ok("coast: much gentler than braking (< 1.0 m/s^2)", decel < 1.0);
  w.dispose();
}

// 5. Turning circle at walking pace, full analog lock. Basis [E]: E-450
// 158 in WB curb-to-curb ~15.2 m (50 ft); allow 13-18 m.
{
  const w = world(); settle(w);
  w.veh.input.analogSteer = true; w.veh.input.steer = 1;
  for (let i = 0; i < 3 / DT; i++) w.tick(); // let the wheels slew to lock
  w.veh.input.throttle = 0.12;
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (let i = 0; i < 60 / DT; i++) {
    w.tick();
    if (w.veh.speed() > 3) w.veh.input.throttle = 0; else if (w.veh.speed() < 2) w.veh.input.throttle = 0.12;
    if (i > 10 / DT) { const p = w.mesh.position; minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x); minZ = Math.min(minZ, p.z); maxZ = Math.max(maxZ, p.z); }
  }
  // Diameter traced by the body center plus the half-track to the outer wheel.
  const dia = (maxX - minX + maxZ - minZ) / 2 + VEHICLE.track;
  ok("turning circle 13-18 m curb to curb", dia >= 13 && dia <= 18, `~${dia.toFixed(1)} m`);
  w.dispose();
}

// 6. Body roll in a steady turn is outward and bounded, and the vehicle stays
// upright at 25 mph with half analog lock (a hard but survivable turn).
{
  const w = world(); settle(w);
  w.veh.input.throttle = 1;
  for (let i = 0; i < 40 / DT && w.veh.forwardSpeed() < 25 * MPH; i++) w.tick();
  w.veh.input.throttle = 0.35; w.veh.input.analogSteer = true; w.veh.input.steer = 0.3;
  let maxRoll = 0;
  for (let i = 0; i < 4 / DT; i++) {
    w.tick();
    const up = Vector3.TransformNormal(new Vector3(0, 1, 0), w.mesh.getWorldMatrix()).normalize();
    maxRoll = Math.max(maxRoll, Math.acos(Math.min(1, up.y)) * 180 / Math.PI);
  }
  ok("turn at 25 mph: body roll 0.5-10 degrees", maxRoll > 0.5 && maxRoll < 10, `roll=${maxRoll.toFixed(1)} deg`);
  ok("turn at 25 mph: at least three wheels on the ground", w.veh.state.contacts >= 3);
  w.dispose();
}

// 6b. Keyboard driving must not roll the ambulance: full keyboard lock held
// at 30 mph (the owner reported easy rollovers, 2026-12-14). Two-sided: the
// same maneuver still turns the vehicle (heading changes).
{
  const w = world(); settle(w);
  w.veh.input.throttle = 1;
  for (let i = 0; i < 40 / DT && w.veh.forwardSpeed() < 30 * MPH; i++) w.tick();
  w.veh.input.throttle = 0.3; w.veh.input.steer = 1; // keyboard (analogSteer false)
  let maxTilt = 0;
  const f0 = Vector3.TransformNormal(new Vector3(0, 0, 1), w.mesh.getWorldMatrix()).normalize();
  for (let i = 0; i < 4 / DT; i++) {
    w.tick();
    const up = Vector3.TransformNormal(new Vector3(0, 1, 0), w.mesh.getWorldMatrix()).normalize();
    maxTilt = Math.max(maxTilt, Math.acos(Math.min(1, up.y)) * 180 / Math.PI);
  }
  const f1 = Vector3.TransformNormal(new Vector3(0, 0, 1), w.mesh.getWorldMatrix()).normalize();
  const turned = Math.acos(Math.min(1, Vector3.Dot(f0, f1))) * 180 / Math.PI;
  ok("keyboard full lock at 30 mph: stays upright (tilt < 15 deg)", maxTilt < 15, `tilt=${maxTilt.toFixed(1)} deg`);
  ok("keyboard full lock at 30 mph: still turns (> 30 deg heading)", turned > 30, `turned=${turned.toFixed(0)} deg`);
  w.dispose();
}

// 7. Reverse moves backward; brake holds on a stop.
{
  const w = world(); settle(w);
  w.veh.input.reverse = true; w.veh.input.throttle = 0.3;
  for (let i = 0; i < 3 / DT; i++) w.tick();
  ok("reverse: moves backward", w.veh.forwardSpeed() < -0.5, `v=${w.veh.forwardSpeed().toFixed(2)}`);
  w.veh.input.throttle = 0; w.veh.input.brake = 1;
  for (let i = 0; i < 4 / DT; i++) w.tick();
  ok("brake: holds at a stop", w.veh.speed() < 0.1, `v=${w.veh.speed().toFixed(3)}`);
  w.dispose();
}

console.log(`${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
