// raycastVehicle.js: raycast-suspension vehicle on Babylon.js + Havok.
//
// Phase 0 spike S1 (docs/design/3d.md). The
// chassis is one Havok rigid body; each wheel is a downward raycast from its
// suspension mount. Per physics step every wheel in contact produces:
//   - a suspension force (spring + damper) along the chassis up axis,
//   - a lateral tire force from slip angle, linear then saturating,
//   - a longitudinal force (drive on the driven axle, braking on all),
// with lateral and longitudinal limited together by a friction circle of
// mu * Fz. Forces are applied at the contact point, so weight transfer, body
// roll and pitch emerge from the rigid-body solve; nothing is scripted.
//
// Deliberately absent (first-release scope tiers): wheel spin state, a
// transmission, a load-sensitive tire curve, ABS logic. The friction-circle
// cap stands in for ABS (wheels never lock). Each is a replaceable part.
//
// This module never touches patient physiology. It publishes the chassis
// acceleration (`accel`) for the call runtime to read (proposal 6.2).
//
// Evidence tags per proposal 7.3a: every parameter in AMBULANCE_TYPE_III is
// marked [E] evidence-based, [A] approximation, or [G] gameplay abstraction.

import { Vector3, Quaternion, Matrix, PhysicsBody, PhysicsMotionType, PhysicsShapeBox, PhysicsRaycastResult } from "@babylonjs/core";
import { createTireSkid, stepTireSkid } from "./skid.js";
import { loadedMassProperties, boxLoad } from "./load.js";
import { createWheelDamage, applyKerbStrike, KERB, wheelGripFactor, rollingResistanceFactor, pullFactor, repairWheel } from "./damage.js";
import { createFuel, burnFuel, refuel as addFuel, fuelIsEmpty } from "./fuel.js";
import { createEngineTemp, updateEngineTemp } from "./engineTemp.js";
import { AMBULANCE_BOX } from "../world/dimensions.js";

const clamp01 = (x) => Math.max(0, Math.min(1, x));

// Type III ambulance on a Ford E-450 cutaway chassis (the most common US
// Type III platform). Babylon axes: +x right, +y up, +z forward.
export const AMBULANCE_TYPE_III = {
  // [E] E-450 cutaway GVWR is 14,500 lb (6,577 kg); a stocked Type III with
  // crew and patient operates close to it. 5,900 kg ~ 13,000 lb. Verify
  // against the builder's weight slip for the modeled unit.
  mass: 5900,
  // [A] Box body plus cab treated as one box: 2.4 m wide (box is ~96 in),
  // 2.6 m tall, 7.43 m long: front plate to rear dock bumpers as modeled (~24 ft
  // overall with the rear step, the long end of a 170 in module on this chassis).
  halfExtents: { x: AMBULANCE_BOX.III.width / 2, y: AMBULANCE_BOX.III.height / 2, z: AMBULANCE_BOX.III.length / 2 },
  // Box center along z from the model's origin, m. The rear step reaches 3.81 m
  // behind it and the front plate 3.62 m ahead.
  boxZ: -0.095,
  // [A] Center of mass height above ground ~1.2 m: box ambulances are
  // top-heavy relative to cars (~0.55 m). No published per-unit figure.
  comHeight: 1.2,
  // [E] E-450 wheelbase options are 158 and 176 in; Type III modules mostly
  // ride the 158 in (4.01 m). Track ~2.0 m (dual rear wheels, rounded).
  wheelbase: 4.01,
  track: 2.0,
  // [A] Rear overhang 2.26 m, to the back of the box above. Puts the rear axle
  // 1.55 m behind the model's origin, matching the Blender model's axles
  // (src/assets/vehicles/ambulance_type3.md).
  rearOverhang: 2.26,
  wheelRadius: 0.40, // [E] 225/75R16 tire: ~0.39 m loaded radius
  // [A] Suspension: rest length and a spring rate giving ~0.08 m static
  // compression at a corner load of mass*g/4 (k = 5900*9.81/4/0.08).
  restLength: 0.30,
  springRate: 181000,
  // [A] Damping near 0.35 of critical per corner (sqrt(k*m/4) ~ 16,300).
  damperRate: 11500,
  // [A] Anti-roll (stabilizer) bar rates per axle, N per m of left-right
  // compression difference. The E-450 has front and rear stabilizer bars;
  // no published rate, so these are set to keep steady-state roll near
  // 4-6 deg at 0.4 g, a typical figure for heavy vans.
  antiRollFront: 160000,
  antiRollRear: 120000,
  // [A] Peak friction on dry asphalt for truck tires ~0.8. `mu` is the road's friction
  // now (call3d.js scales it by the settled weather grip); `muDry` is dry asphalt's, so
  // the tire's cornering stiffness can fall with the grip without touching its peak angle.
  mu: 0.8,
  muDry: 0.8,
  // [A] Cornering stiffness per unit load (1/rad); truck tires ~8-12.
  corneringStiffness: 10,
  // [E] Max front wheel angle from the curb-to-curb turning circle: the
  // E-450 158 in WB spec lists ~50 ft (15.2 m) diameter; outer front wheel
  // radius 7.6 m gives asin(4.01/7.6) = 32 deg. Verify against Ford's chart.
  maxSteer: 32 * Math.PI / 180,
  // [E] 7.3 L V8: 350 hp (261 kW) at the crank; ~80% reaches the wheels.
  wheelPower: 209000,
  // [A] Low-speed drive force cap (first gear torque, ~0.3 g at this mass).
  maxDriveForce: 17500,
  // [A] Service brake force cap per wheel, before the friction circle.
  maxBrakeForcePerWheel: 16000,
  // [A] Fraction of peak friction realized in a full ABS stop (front/rear
  // balance plus ABS cycling); commonly quoted 0.85-0.9 of peak.
  absEfficiency: 0.85,
  rollingResistance: 0.010, // [A] truck tire Crr on asphalt
  // [A] Box body drag: Cd ~0.6 on ~6.2 m^2 frontal area.
  dragCdA: 3.7,
  airDensity: 1.2,
  // [G] Keyboard steering filter: full lock shrinks with speed so a digital
  // key does not snap the wheels to 32 deg at 60 mph. Analog wheels skip it.
  keyboardSteerFalloff: 6, // m/s at which keyboard lock is halved
};

// Type I: box module on a conventional heavy pickup chassis cab (F-450/Ram
// 4500 class). Model: src/assets/vehicles/ambulance_type1.md. Fields not
// listed are inherited from Type III with the same evidence tags.
export const AMBULANCE_TYPE_I = {
  ...AMBULANCE_TYPE_III,
  // [E] F-450 chassis cab GVWR 16,500 lb (7,484 kg); a stocked Type I runs
  // close to it. 7,000 kg ~ 15,400 lb.
  mass: 7000,
  // [A] Overall ~7.7 m (bumper to rear step), 2.44 m box, 2.7 m body height.
  halfExtents: { x: AMBULANCE_BOX.I.width / 2, y: AMBULANCE_BOX.I.height / 2, z: AMBULANCE_BOX.I.length / 2 },
  boxZ: 0,
  comHeight: 1.3, // [A] taller, heavier box than Type III; no published figure
  // [E] Type I chassis are commonly the 169 in wheelbase; the model uses 170 in.
  wheelbase: 4.32,
  track: 2.05,
  rearOverhang: 2.15, // [A] from the model: box rear 3.85 m behind center, rear axle 1.70 m
  wheelRadius: 0.42, // [E] 225/70R19.5 tire, ~0.41 m loaded radius
  springRate: 214600, // [A] same 0.08 m static compression rule as Type III
  damperRate: 13600, // [A] ~0.35 of critical, as Type III
  antiRollFront: 190000, // [A] Type III rates scaled by mass
  antiRollRear: 142000,
  // [A] ~16 m (52 ft) curb-to-curb diameter for this wheelbase; asin(4.32/8.0).
  maxSteer: 32.7 * Math.PI / 180,
  // [E] 6.7 L diesel in chassis-cab tune ~330 hp (246 kW); ~80% at the wheels.
  wheelPower: 197000,
  maxDriveForce: 20600, // [A] ~0.3 g at this mass, as Type III
  maxBrakeForcePerWheel: 19000, // [A] Type III cap scaled by mass
  dragCdA: 4.1, // [A] Cd ~0.6 on ~6.8 m^2
};

// Type II: high-roof van (Sprinter 3500 class, 144 in wheelbase). Model:
// src/assets/vehicles/ambulance_type2.md.
export const AMBULANCE_TYPE_II = {
  ...AMBULANCE_TYPE_III,
  // [A] Sprinter 3500 GVWR is about 9,000-11,000 lb depending on the
  // version; a stocked Type II ~4,300 kg (9,500 lb).
  mass: 4300,
  halfExtents: { x: AMBULANCE_BOX.II.width / 2, y: AMBULANCE_BOX.II.height / 2, z: AMBULANCE_BOX.II.length / 2 }, // [A] from the model: 6.3 m long, 2.0 m wide
  boxZ: 0,
  comHeight: 1.0, // [A] no published figure
  wheelbase: 3.66, // [E] 144 in
  track: 1.75, // [E] ~1.72 m rear track
  rearOverhang: 1.44, // [A] from the model
  wheelRadius: 0.36, // [E] 245/75R16, ~0.36 m loaded
  springRate: 131800, // [A] 0.08 m static compression rule
  damperRate: 8300, // [A] ~0.35 of critical
  antiRollFront: 117000, // [A] Type III rates scaled by mass
  antiRollRear: 87500,
  // [E] Sprinter 144 in curb-to-curb turning circle ~13.6 m (44.6 ft); asin(3.66/6.8).
  maxSteer: 32.6 * Math.PI / 180,
  // [E] 2.0 L four-cylinder diesel, high output ~211 hp (157 kW); ~80% at the wheels.
  wheelPower: 126000,
  maxDriveForce: 12650, // [A] ~0.3 g
  maxBrakeForcePerWheel: 11700, // [A] Type III cap scaled by mass
  dragCdA: 2.4, // [A] Cd ~0.45 on ~5.4 m^2
};

export const AMBULANCE_TYPES = { I: AMBULANCE_TYPE_I, II: AMBULANCE_TYPE_II, III: AMBULANCE_TYPE_III };

const UP = new Vector3(0, 1, 0);
const Z_AXIS = new Vector3(0, 0, 1);
const tmp = { r: new PhysicsRaycastResult() };

/**
 * Create the vehicle. `scene` must have a Havok physics engine enabled.
 * Returns { body, mesh, state, input, step(dt), speed(), dispose() }.
 * `input` fields: throttle 0..1, brake 0..1, steer -1..1 (+ = right),
 * reverse boolean, analogSteer boolean.
 */
export function createRaycastVehicle(scene, mesh, params = AMBULANCE_TYPE_III, opts = {}) {
  const p = params;
  const groundMask = opts.groundMask ?? 1;
  // The body takes the mesh transform at creation; placing the mesh afterward
  // does not move the body, so the start position is applied first.
  const he0 = p.halfExtents;
  const start = opts.position ?? { x: 0, z: 0 };
  mesh.position.set(start.x, p.wheelRadius + p.restLength + he0.y, start.z);
  // Optional heading (radians about +y; 0 faces +z), applied before the body copies the transform.
  if (opts.yaw) mesh.rotationQuaternion = Quaternion.RotationAxis(Vector3.Up(), opts.yaw);
  const body = new PhysicsBody(mesh, PhysicsMotionType.DYNAMIC, false, scene);
  const he = p.halfExtents;
  // Chassis box bottom sits restLength above the axle line so the wheels hang
  // below it; the body origin is the box center.
  const shape = new PhysicsShapeBox(new Vector3(0, 0, p.boxZ), Quaternion.Identity(), new Vector3(he.x * 2, he.y * 2, he.z * 2), scene);
  shape.filterMembershipMask = opts.membership ?? 2;
  shape.filterCollideMask = opts.collideWith ?? 0xffffffff;
  body.shape = shape;
  // Box center height above ground at rest = wheelRadius + restLength - static
  // compression + he.y. Center of mass offset puts it at comHeight. The mass
  // properties are load.js's: the solid box alone (an approximation [A]) or the
  // box plus the load aboard (a patient and cot in the box, an attendant with them).
  const centerY = p.wheelRadius + p.restLength + he.y;
  const comOf = (c) => new Vector3(c.x, c.y, c.z);
  const inertiaOf = (q) => new Vector3(q.x, q.y, q.z);
  const props = loadedMassProperties(p, opts.load ?? null);
  let m = props.mass; // total mass; setLoad changes it
  let comLocal = comOf(props.centerOfMass);
  // Havok's `inertia` is per unit mass (IPhysicsEnginePlugin.d.ts), so no factor m.
  body.setMassProperties({ mass: props.mass, centerOfMass: comLocal, inertia: inertiaOf(props.inertia), inertiaOrientation: Quaternion.Identity() });
  let iRollPerKg = props.inertia.z; // about the long axis, per kg
  body.setLinearDamping(0);
  body.setAngularDamping(0.05);

  const rearZ = p.boxZ - he.z + p.rearOverhang;
  const frontZ = rearZ + p.wheelbase;
  const mountY = -he.y; // chassis bottom
  const wheels = [
    { name: "FL", local: new Vector3(-p.track / 2, mountY, frontZ), front: true },
    { name: "FR", local: new Vector3(p.track / 2, mountY, frontZ), front: true },
    { name: "RL", local: new Vector3(-p.track / 2, mountY, rearZ), front: false },
    { name: "RR", local: new Vector3(p.track / 2, mountY, rearZ), front: false },
  ].map((wh) => ({ ...wh, contact: false, compression: 0, fz: 0, slip: 0, skidding: false,
    damage: createWheelDamage(), skid: createTireSkid(), prevCompression: null }));

  const input = { throttle: 0, brake: 0, steer: 0, reverse: false, analogSteer: false };
  const state = { steerAngle: 0, accel: new Vector3(), lastVel: new Vector3(), wheels, skidding: false, skidWheels: 0,
    loadKg: props.mass - p.mass, mass: props.mass, kerbStrikes: 0,
    fuel: opts.fuel && typeof opts.fuel === "object" ? opts.fuel : createFuel({ frac: Number.isFinite(opts.fuel) ? opts.fuel : 1 }),
    engineTemp: createEngineTemp() };
  const events = []; // kerb strikes, drained by takeEvents()

  const wm = () => { mesh.computeWorldMatrix(true); return mesh.getWorldMatrix(); };

  // Scratch vectors for step() and the speed getters. The truck is stepped at a fixed 60 Hz even
  // while the player is on foot, and each step used to allocate a few dozen temporary vectors
  // (clones, scales, the steering rotation's Quaternion and Matrix), thousands of short-lived
  // objects a second that brought the garbage collector in as a hitch in both walking and
  // driving. Every temporary is now one of these, reused each step.
  const S = {
    v: new Vector3(), omega: new Vector3(), up: new Vector3(), fwd: new Vector3(),
    com: new Vector3(), reachUp: new Vector3(), from: new Vector3(), to: new Vector3(),
    hit: new Vector3(), n: new Vector3(), rArm: new Vector3(), vp: new Vector3(),
    fw: new Vector3(), side: new Vector3(), F: new Vector3(), tmp: new Vector3(),
    qSteer: new Quaternion(), steerMat: new Matrix(),
  };
  const RAY = { collideWith: groundMask };

  function step(dt) {
    const M = wm();
    const up = S.up; Vector3.TransformNormalToRef(UP, M, up); up.normalize();
    const fwdChassis = S.fwd; Vector3.TransformNormalToRef(Z_AXIS, M, fwdChassis); fwdChassis.normalize();
    const v = S.v; body.getLinearVelocityToRef(v);
    const omega = S.omega; body.getAngularVelocityToRef(omega);
    const comWorld = S.com; Vector3.TransformCoordinatesToRef(comLocal, M, comWorld);
    const speedFwd = Vector3.Dot(v, fwdChassis);

    // Steering: analog input maps straight to the wheel angle; keyboard input
    // is filtered by speed [G].
    const lockScale = input.analogSteer ? 1 : 1 / (1 + Math.abs(speedFwd) / p.keyboardSteerFalloff);
    const target = input.steer * p.maxSteer * lockScale;
    // Steering slew [A]: about 1.5 s lock to lock for an analog wheel; a
    // keyboard key ramps slower [G] so a tap is a small correction.
    const rate = input.analogSteer ? 1.2 : 0.6;
    state.steerAngle += Math.max(-rate * dt, Math.min(rate * dt, target - state.steerAngle));

    // Drive force for the whole axle: power-limited, capped at low speed. An empty
    // tank drives nothing (fuel.js).
    const dir = input.reverse ? -1 : 1;
    const driveTotal = fuelIsEmpty(state.fuel) ? 0 : input.throttle * Math.min(p.maxDriveForce, p.wheelPower / Math.max(1, Math.abs(speedFwd)));

    const pe = scene.getPhysicsEngine();
    const reach = p.restLength + p.wheelRadius;
    const reachUp = S.reachUp; reachUp.copyFrom(up).scaleInPlace(reach);
    // The steering rotation is the same for both front wheels, so build it once per step.
    if (state.steerAngle !== 0) {
      Quaternion.RotationAxisToRef(up, state.steerAngle, S.qSteer);
      S.qSteer.toRotationMatrix(S.steerMat);
    }
    let contacts = 0;
    // Pre-pass: this step's compression for every wheel, so the anti-roll
    // bar compares both sides of an axle at the same instant.
    for (const wh of wheels) {
      Vector3.TransformCoordinatesToRef(wh.local, M, S.from);
      S.to.copyFrom(S.from).subtractInPlace(reachUp);
      pe.raycastToRef(S.from, S.to, tmp.r, RAY);
      wh.pre = tmp.r.hasHit ? Math.max(0, reach - Vector3.Distance(S.from, tmp.r.hitPointWorld)) : 0;
    }
    let skidWheels = 0;
    for (const wh of wheels) {
      Vector3.TransformCoordinatesToRef(wh.local, M, S.from);
      S.to.copyFrom(S.from).subtractInPlace(reachUp);
      pe.raycastToRef(S.from, S.to, tmp.r, RAY);
      if (!tmp.r.hasHit) { wh.contact = false; wh.compression = 0; wh.fz = 0; wh.skidding = false; wh.prevCompression = null; continue; }
      contacts++;
      const hit = S.hit.copyFrom(tmp.r.hitPointWorld);
      const n = S.n.copyFrom(tmp.r.hitNormalWorld).normalize();
      const dist = Vector3.Distance(S.from, hit);
      const compression = Math.max(0, reach - dist);
      // Kerb strike: the ground contact jumps up under a rolling wheel by more than a
      // bump (damage.js). The impact speed follows from the height of the step climbed.
      if (wh.prevCompression != null) {
        const step = compression - wh.prevCompression;
        const roadSpeed = Math.hypot(v.x, v.z);
        if (step > KERB.stepM && roadSpeed > KERB.minSpeed) {
          const struck = applyKerbStrike(wh.damage, { speedMps: roadSpeed, stepM: step, wheelRadius: p.wheelRadius });
          if (struck.damage > 0) {
            state.kerbStrikes++;
            events.push({ type: "kerbStrike", wheel: wh.name, speed: roadSpeed, step, impact: struck.impact, damage: struck.damage, tire: wh.damage.tire, suspension: wh.damage.suspension });
          }
        }
      }
      wh.prevCompression = compression;
      const rArm = S.rArm.copyFrom(hit).subtractInPlace(comWorld);
      const vp = S.vp; Vector3.CrossToRef(omega, rArm, vp); vp.addInPlace(v);
      const compVel = -Vector3.Dot(vp, up); // + when the corner moves toward the ground
      // Anti-roll bar: resists the difference in compression across the axle.
      const partner = wheels[wheels.indexOf(wh) ^ 1];
      const arb = (wh.front ? p.antiRollFront : p.antiRollRear) * (compression - partner.pre);
      const fz = Math.max(0, p.springRate * compression + p.damperRate * compVel + arb);
      wh.contact = true; wh.compression = compression; wh.fz = fz;

      // Wheel heading on the ground plane.
      const fw = S.fw.copyFrom(fwdChassis);
      if (wh.front && state.steerAngle !== 0) Vector3.TransformNormalToRef(fwdChassis, S.steerMat, fw);
      S.tmp.copyFrom(n).scaleInPlace(Vector3.Dot(fw, n));
      fw.subtractInPlace(S.tmp).normalize();
      const side = S.side; Vector3.CrossToRef(n, fw, side); side.normalize(); // +right in Babylon's left-handed frame
      const vLong = Vector3.Dot(vp, fw);
      const vLat = Vector3.Dot(vp, side);

      // This wheel's road: the vehicle's friction, less what damage has taken (damage.js).
      // The linear cornering stiffness falls with the grip (a tire on ice builds side
      // force slowly), so the peak slip angle stays the same and the force falls off past it.
      const muWheel = p.mu * wheelGripFactor(wh.damage);
      const absEff = input.brake > 0 ? p.absEfficiency : 1;
      const stiffness = p.corneringStiffness * Math.min(1, muWheel / p.muDry);

      // Lateral: slip angle with a low-speed floor so parking speeds stay stable.
      // Past the peak slip angle the tire breaks loose and slides (skid.js): the side
      // force falls to its sliding value and stays there until the slip angle comes
      // back down, so easing off the brake and unwinding the wheel recovers it.
      const alpha = Math.atan2(vLat, Math.max(Math.abs(vLong), 1.0));
      wh.slip = alpha;
      const capGrip = muWheel * fz * absEff;
      const skid = stepTireSkid(wh.skid, { alpha, mu: muWheel, stiffness, speed: Math.abs(vLong), effective: absEff });
      wh.skidding = skid.sliding;
      if (skid.sliding) skidWheels++;
      let fLat = -stiffness * alpha * fz;
      const sideMax = capGrip * skid.factor;
      if (Math.abs(fLat) > sideMax) fLat = Math.sign(fLat) * sideMax;
      // Hurt suspension pulls its own way (damage.js); left wheels sit at -x.
      const pull = pullFactor(wh.damage);
      if (pull > 0) fLat += (wh.local.x < 0 ? -1 : 1) * pull * fz;
      // Near standstill the slip model is a stiff damper (force per m/s of side
      // slip = stiffness * fz) and an explicit 60 Hz step overshoots it: the force
      // flipped sign every step and the residue walked the parked vehicle sideways
      // and turned it (measured 2026-12-14: about 7 cm/s at a 90 degree start
      // heading). Cap it at the force that stops this corner's slide in one step.
      // The contact sits below the center of mass, so a side force also rolls the
      // body: the effective mass at the contact is 1 / (1/m + h^2 / I_roll), and
      // ignoring it left a step-to-step roll flip. Half of the one-step value, for
      // margin with four corners acting at once.
      const hArm = Vector3.Dot(rArm, up);
      const mEff = 1 / (1 / m + (hArm * hArm) / (m * iRollPerKg));
      const latStop = 0.5 * (mEff / 4) * Math.abs(vLat) / Math.max(dt, 1e-3);
      if (Math.abs(fLat) > latStop) fLat = Math.sign(fLat) * latStop;

      // Longitudinal.
      let fLong = 0;
      if (!wh.front) fLong += dir * driveTotal / 2;
      if (input.brake > 0) {
        const brake = input.brake * p.maxBrakeForcePerWheel;
        // Fade the brake near standstill so it holds without oscillating.
        fLong -= Math.sign(vLong) * brake * Math.min(1, Math.abs(vLong) / 0.3);
        if (Math.abs(vLong) < 0.3) fLong -= vLong * m / 4 / Math.max(dt, 1e-3) * input.brake * 0.5;
      }
      // Rolling resistance climbs on a hurt or flat tire and on bent suspension (damage.js).
      fLong -= Math.sign(vLong) * p.rollingResistance * rollingResistanceFactor(wh.damage) * fz * Math.min(1, Math.abs(vLong) / 0.3);

      // Friction circle. Under braking the usable peak is reduced by brake
      // balance and ABS cycling [A] (absEfficiency); a sliding tire has only its
      // sliding friction left (skid.js).
      const cap = capGrip * skid.capFactor;
      const mag = Math.hypot(fLong, fLat);
      if (mag > cap && mag > 0) { fLong *= cap / mag; fLat *= cap / mag; }

      const F = S.F.copyFrom(n).scaleInPlace(fz);
      S.tmp.copyFrom(fw).scaleInPlace(fLong); F.addInPlace(S.tmp);
      S.tmp.copyFrom(side).scaleInPlace(fLat); F.addInPlace(S.tmp);
      body.applyForce(F, hit);
    }
    state.skidWheels = skidWheels;
    state.skidding = skidWheels > 0;
    // Fuel: the work put down at the wheels this step, plus idle (fuel.js).
    if (dt > 0) burnFuel(state.fuel, dt, driveTotal * Math.abs(speedFwd));
    // Coolant: warms while the engine has fuel, runs hotter under load (engineTemp.js).
    if (dt > 0) updateEngineTemp(state.engineTemp, dt, {
      running: !fuelIsEmpty(state.fuel),
      load: clamp01(input.throttle) + 0.35 * Math.min(1, Math.abs(speedFwd) / 18),
    });

    // Aerodynamic drag at the center of mass.
    const vMag = v.length();
    if (vMag > 0.01) {
      S.tmp.copyFrom(v).scaleInPlace(-0.5 * p.airDensity * p.dragCdA * vMag);
      body.applyForce(S.tmp, comWorld);
    }

    state.contacts = contacts;
    // Published chassis acceleration (world frame), for the call runtime.
    S.tmp.copyFrom(v).subtractInPlace(state.lastVel).scaleInPlace(1 / Math.max(dt, 1e-6));
    state.accel.copyFrom(S.tmp);
    state.lastVel.copyFrom(v);
  }

  return {
    body, mesh, state, input, step, params: p,
    speed: () => { body.getLinearVelocityToRef(S.v); return S.v.length(); },
    forwardSpeed: () => {
      Vector3.TransformNormalToRef(Z_AXIS, wm(), S.fwd); S.fwd.normalize();
      body.getLinearVelocityToRef(S.v);
      return Vector3.Dot(S.v, S.fwd);
    },
    restHeight: centerY,
    /**
     * Change what the truck carries: { cot, patient, attendant, bags } flags, a ready
     * { kg, at } load (load.js), or null to empty it. Rebuilds the body's mass
     * properties: the truck accelerates slower and rolls and turns differently loaded.
     */
    setLoad(load) {
      const next = load && typeof load.kg === "number" ? load : boxLoad(p, load ?? {});
      const q = loadedMassProperties(p, next);
      m = q.mass; iRollPerKg = q.inertia.z;
      comLocal = comOf(q.centerOfMass);
      body.setMassProperties({ mass: q.mass, centerOfMass: comLocal, inertia: inertiaOf(q.inertia), inertiaOrientation: Quaternion.Identity() });
      state.mass = q.mass; state.loadKg = q.mass - p.mass;
      return q;
    },
    /** Refuel: liters to add (default fills the tank). Returns liters in the tank. */
    refuel(litres) { return addFuel(state.fuel, litres); },
    /** Repair tire and suspension damage on one wheel by name, or all four (null). */
    repair(wheel = null) { for (const wh of wheels) if (!wheel || wh.name === wheel) repairWheel(wh.damage); },
    /** Kerb strikes since the last call: { type, wheel, speed, step, impact, damage, tire, suspension }. */
    takeEvents() { return events.splice(0, events.length); },
    dispose: () => { body.dispose(); shape.dispose(); },
  };
}
