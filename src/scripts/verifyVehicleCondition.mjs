// verifyVehicleCondition.mjs: node checks for what hurts the truck and what it runs on.
//   - tire and suspension damage from a kerb strike (vehicle/damage.js, raycastVehicle.js):
//     a fast hit wrecks the tire, a moderate hit hurts it, a crawl is harmless, and the
//     truck pulls to the hurt side until repair()
//   - diesel in the tank (vehicle/fuel.js, raycastVehicle.js): idle sipping, a drink under
//     load, an empty tank that will not drive, and refuel
// Run: node src/scripts/verifyVehicleCondition.mjs   (plain node, about 6 s)
import fs from "node:fs";
import HavokPhysics from "@babylonjs/havok";
import { NullEngine, Scene, Vector3, HavokPlugin, MeshBuilder, PhysicsAggregate, PhysicsShapeType, Logger } from "@babylonjs/core";
import { createRaycastVehicle, AMBULANCE_TYPES } from "../sim3d/vehicle/raycastVehicle.js";
import {
  KERB, SUSPENSION_SHARE, createWheelDamage, kerbImpactSpeed, kerbDamage, applyKerbStrike,
  wheelGripFactor, rollingResistanceFactor, pullFactor, repairWheel, wheelServiceable,
} from "../sim3d/vehicle/damage.js";
import { TANK_L, IDLE_LPS, LOW_FRAC, createFuel, fuelRateLps, burnFuel, refuel as refuelTank, fuelFrac, fuelIsLow, fuelIsEmpty } from "../sim3d/vehicle/fuel.js";

Logger.LogLevels = Logger.ErrorLogLevel;
let pass = 0, fail = 0;
function ok(name, cond, detail = "") {
  if (cond) pass++;
  else { fail++; console.log(`FAIL ${name}${detail ? ": " + detail : ""}`); }
}
const near = (a, b, tol) => Math.abs(a - b) <= tol;
const fx = (x, n = 2) => Number(x).toFixed(n);

// ---------- kerb damage rule (pure) ----------
{
  // A 0.40 m tire rolling over a 0.15 m curb (6 in) at 10 m/s meets it at 0.78 x that speed.
  const impact = kerbImpactSpeed(10, 0.15, 0.40);
  ok("curb impact speed follows the step height", near(impact, 7.81, 0.03), fx(impact, 3));
  ok("no step, no impact", kerbImpactSpeed(10, 0, 0.40) === 0 && kerbImpactSpeed(0, 0.15, 0.40) === 0);
  ok("a step as tall as the tire stops the wheel dead", near(kerbImpactSpeed(10, 0.40, 0.40), 10, 1e-9) && near(kerbImpactSpeed(10, 1, 0.40), 10, 1e-9));
  ok("kerbDamage is 0 at or under the safe speed", kerbDamage(0) === 0 && kerbDamage(KERB.safeMps) === 0 && kerbDamage(KERB.safeMps - 1) === 0);
  ok("kerbDamage is 1 at or over the full speed", kerbDamage(KERB.fullMps) === 1 && kerbDamage(KERB.fullMps + 5) === 1);
  let prev = 0, mono = true;
  for (let s = 2; s <= 8; s += 0.25) { const d = kerbDamage(s); if (d < prev) mono = false; prev = d; }
  ok("kerbDamage climbs with impact speed", mono && near(kerbDamage(2 + (8 - 2) / 2), 0.5, 1e-9) && kerbDamage(3) > 0 && kerbDamage(3) < 0.1, `d(5) ${kerbDamage(5)}`);

  const d = createWheelDamage();
  ok("a fresh wheel is sound", d.tire === 0 && d.suspension === 0 && wheelGripFactor(d) === 1 && rollingResistanceFactor(d) === 1 && pullFactor(d) === 0);
  const gentle = applyKerbStrike(d, { speedMps: 1.0, stepM: 0.15, wheelRadius: 0.40 });
  ok("a crawl over the kerb does nothing", gentle.damage === 0 && d.tire === 0 && d.suspension === 0);
  const hit = applyKerbStrike(d, { speedMps: 10, stepM: 0.15, wheelRadius: 0.40 });
  ok("a fast strike wrecks the tire", hit.damage > 0.95 && d.tire > 0.95 && near(d.suspension, d.tire * SUSPENSION_SHARE, 1e-9), `dmg ${fx(hit.damage, 3)} tire ${fx(d.tire, 3)} susp ${fx(d.suspension, 3)}`);
  const cap = { tire: 0.8, suspension: 0.4 };
  const again = applyKerbStrike(cap, { speedMps: 6, stepM: 0.15, wheelRadius: 0.40 });
  ok("damage adds up and caps at 1", cap.tire === 1 && near(cap.suspension, 0.4 + again.damage * SUSPENSION_SHARE, 1e-9) && again.damage > 0.2, `tire ${cap.tire} susp ${fx(cap.suspension, 3)}`);
  const mid = applyKerbStrike(createWheelDamage(), { speedMps: 6, stepM: 0.15, wheelRadius: 0.40 });
  ok("a moderate strike hurts partway", mid.damage > 0.25 && mid.damage < 0.65, `dmg ${fx(mid.damage, 3)}`);
  const wrecked = { tire: 1, suspension: 1 };
  ok("a wrecked tire loses grip", near(wheelGripFactor(wrecked), 1 - 0.35 - 0.15, 1e-9) && wheelGripFactor({ tire: 1, suspension: 0 }) < 1);
  ok("grip never falls below the floor", wheelGripFactor({ tire: 5, suspension: 5 }) >= 0.2);
  ok("a wrecked tire drags like a flat", rollingResistanceFactor({ tire: 1, suspension: 0 }) > 10 && rollingResistanceFactor({ tire: 0.5, suspension: 0 }) > 1 && rollingResistanceFactor({ tire: 0, suspension: 1 }) > 1);
  ok("bent suspension pulls", pullFactor({ tire: 0, suspension: 1 }) > 0.05 && pullFactor({ tire: 1, suspension: 0 }) === 0);
  ok("a wheel is fit for a shift under the limit", wheelServiceable({ tire: 0.4, suspension: 0.2 }) && !wheelServiceable({ tire: 0.6, suspension: 0 }) && !wheelServiceable({ tire: 0, suspension: 0.6 }));
  const copy = repairWheel({ tire: 1, suspension: 1 });
  ok("repair makes a wheel sound", copy.tire === 0 && copy.suspension === 0);
}

// ---------- fuel rule (pure) ----------
{
  const f = createFuel();
  ok("tank is 208 L, full by default", TANK_L === 208 && f.tankL === 208 && f.litres === 208 && fuelFrac(f) === 1 && !fuelIsEmpty(f) && !fuelIsLow(f));
  ok("fraction clamps", near(createFuel({ frac: 0.2 }).litres, 41.6, 1e-9) && createFuel({ frac: 9 }).litres === 208 && createFuel({ frac: -1 }).litres === 0 && createFuel({ frac: NaN }).litres === 208);
  ok("idle rate is a liter an hour", near(fuelRateLps(0), IDLE_LPS, 1e-12) && near(IDLE_LPS * 3600, 1.0, 1e-9) && near(fuelRateLps(-50), IDLE_LPS, 1e-12));
  ok("more power, more fuel", fuelRateLps(60000) > fuelRateLps(20000) && fuelRateLps(20000) > IDLE_LPS);
  const g = createFuel();
  const idle = burnFuel(g, 3600, 0);
  ok("an hour at idle burns about a liter", near(idle, 1.0, 0.01) && near(g.litres, TANK_L - idle, 1e-9));
  const h = createFuel();
  const work = burnFuel(h, 3600, 50000);
  ok("an hour at 50 kW burns several liters", work > 14 && work < 18 && work > idle * 10, `${fx(work)} L`);
  ok("no time or no fuel burns nothing", burnFuel(createFuel(), 0, 50000) === 0 && burnFuel(createFuel({ frac: 0 }), 10, 50000) === 0);
  const low = createFuel({ frac: 0.001 });
  const drained = burnFuel(low, 3600, 0);
  ok("the tank empties and stops there", near(drained, 0.001 * TANK_L, 1e-6) && low.litres === 0 && fuelIsEmpty(low) && fuelIsLow(low));
  ok("low warning at or under 15 percent", fuelIsLow(createFuel({ frac: LOW_FRAC })) && fuelIsLow(createFuel({ frac: 0.05 })) && !fuelIsLow(createFuel({ frac: 0.2 })));
  const t = createFuel({ frac: 0 });
  ok("refuel fills to the cap", refuelTank(t) === 208 && refuelTank(t, 50) === 208 && fuelFrac(t) === 1);
  const e = createFuel({ frac: 0 });
  ok("refuel by liters adds and caps", refuelTank(e, 52) === 52 && e.litres === 52 && refuelTank(e, -5) === 52);
}

// ---------- the truck (Havok) ----------
const hk = await HavokPhysics({ wasmBinary: fs.readFileSync(new URL("../../node_modules/@babylonjs/havok/lib/esm/HavokPhysics.wasm", import.meta.url)) });
const DT = 1 / 60, MPH = 0.44704;
const ticks = (s) => Math.round(s / DT);
const BASE = AMBULANCE_TYPES.III;

function world({ kerb = null, fuel = 1 } = {}) {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  scene.enablePhysics(new Vector3(0, -9.81, 0), new HavokPlugin(false, hk));
  const ground = MeshBuilder.CreateBox("ground", { width: 4000, height: 1, depth: 4000 }, scene);
  ground.position.y = -0.5;
  const agg = new PhysicsAggregate(ground, PhysicsShapeType.BOX, { mass: 0, friction: 0.8 }, scene);
  agg.shape.filterMembershipMask = 1;
  if (kerb) {
    // A 6 in curb (world/units.js CURB_HEIGHT_M) running along the road under the left wheels.
    const box = MeshBuilder.CreateBox("kerb", { width: kerb.x1 - kerb.x0, height: kerb.h, depth: kerb.z1 - kerb.z0 }, scene);
    box.position.set((kerb.x0 + kerb.x1) / 2, kerb.h / 2, (kerb.z0 + kerb.z1) / 2);
    const ka = new PhysicsAggregate(box, PhysicsShapeType.BOX, { mass: 0, friction: 0.8 }, scene);
    ka.shape.filterMembershipMask = 1;
  }
  const mesh = MeshBuilder.CreateBox("chassis", { width: 1, height: 1, depth: 1 }, scene);
  const veh = createRaycastVehicle(scene, mesh, BASE, { fuel });
  const pe = scene.getPhysicsEngine();
  const tick = (n = 1) => { for (let i = 0; i < n; i++) { veh.step(DT); pe._step(DT); } };
  tick(ticks(3)); // settle on the springs
  return { engine, veh, mesh, tick, dispose: () => engine.dispose() };
}
const yawOf = (w) => {
  const f = Vector3.TransformNormal(new Vector3(0, 0, 1), w.mesh.computeWorldMatrix(true)).normalize();
  return Math.atan2(f.x, f.z) * 180 / Math.PI;
};
const dmgOf = (w) => Object.fromEntries(w.veh.state.wheels.map((x) => [x.name, { ...x.damage }]));

// Drive straight over the kerb strip: "fast" is full throttle from rest; a number is the
// speed in m/s the throttle holds on the way to the kerb.
function kerbRun(mode, kerbZ) {
  const w = world({ kerb: { x0: -1.7, x1: -0.85, z0: kerbZ - 0.5, z1: kerbZ + 0.5, h: 0.15 } });
  let crossedAt = 0;
  for (let i = 0; i < ticks(90); i++) {
    const v = w.veh.forwardSpeed(), z = w.mesh.position.z;
    w.veh.input.throttle = mode === "fast" ? 1 : Math.max(0, Math.min(0.35, (mode - v) * 0.6 + 0.05));
    w.tick();
    if (!crossedAt && z > kerbZ - 3.5) crossedAt = v;
    if (z > kerbZ + 6) break;
  }
  const res = { events: w.veh.takeEvents(), dmg: dmgOf(w), strikes: w.veh.state.kerbStrikes, crossedAt, zEnd: w.mesh.position.z, kerbZ };
  w.dispose();
  return res;
}

{
  const fast = kerbRun("fast", 60);
  const fastFL = fast.events.find((e) => e.wheel === "FL");
  console.log(`kerb fast: speed ${fx(fastFL?.speed, 1)} m/s impact ${fx(fastFL?.impact, 1)} m/s dmg ${fx(fastFL?.damage, 2)} -> FL tire ${fx(fast.dmg.FL.tire)} susp ${fx(fast.dmg.FL.suspension)}, FR ${fx(fast.dmg.FR.tire)}`);
  ok("fast kerb hit strikes the left front", !!fastFL && fast.zEnd > 66 && fast.strikes >= 1);
  ok("fast kerb hit wrecks the tire", fastFL.damage > 0.95 && fast.dmg.FL.tire === 1 && fast.dmg.FL.suspension >= 0.45 && fast.dmg.FL.suspension <= 0.55, `tire ${fast.dmg.FL.tire} susp ${fast.dmg.FL.suspension}`);
  ok("the right wheels miss the kerb", fast.dmg.FR.tire === 0 && fast.dmg.FR.suspension === 0 && fast.dmg.RR.tire === 0 && fast.dmg.RR.suspension === 0);
  ok("the kerb event says what it did", fastFL.type === "kerbStrike" && fastFL.tire === 1 && fastFL.impact > 8 && noNaN(fastFL.speed) && fastFL.step >= 0.1, JSON.stringify(fastFL));

  const mid = kerbRun(6, 60);
  const midFL = mid.events.find((e) => e.wheel === "FL");
  console.log(`kerb at 6 m/s: speed ${fx(midFL?.speed, 2)} impact ${fx(midFL?.impact, 2)} dmg ${fx(midFL?.damage, 2)} -> FL tire ${fx(mid.dmg.FL.tire)} susp ${fx(mid.dmg.FL.suspension)}`);
  ok("a 6 m/s kerb strike lands on the left front", !!midFL && mid.crossedAt > 5 && mid.crossedAt < 7, `approach ${fx(mid.crossedAt, 2)} m/s`);
  ok("a 6 m/s kerb strike hurts the tire partway", midFL.damage > 0.25 && midFL.damage < 0.65 && near(mid.dmg.FL.tire, midFL.damage, 1e-9), `dmg ${fx(midFL.damage, 3)}`);
  ok("a 6 m/s strike hurts less than a fast one", mid.dmg.FL.tire < fast.dmg.FL.tire * 0.7 && mid.dmg.FR.tire === 0);

  const crawl = kerbRun(1.5, 12);
  console.log(`kerb crawl: approach ${fx(crawl.crossedAt, 2)} m/s, strikes ${crawl.strikes}, FL tire ${fx(crawl.dmg.FL.tire)}`);
  ok("a crawl over the kerb reaches the far side", crawl.zEnd > 18, `z ${fx(crawl.zEnd, 1)}`);
  ok("a crawl over the kerb does no harm", crawl.events.length === 0 && crawl.strikes === 0 && crawl.dmg.FL.tire === 0 && crawl.dmg.FL.suspension === 0 && crawl.dmg.RL.tire === 0);
  ok("the crawl was slow", crawl.crossedAt > 1.0 && crawl.crossedAt < 2.0, `${fx(crawl.crossedAt, 2)} m/s`);

  // A truck that has been down to the kerb events once, then reports none.
  const w = world({ kerb: { x0: -1.7, x1: -0.85, z0: 59.5, z1: 60.5, h: 0.15 } });
  w.veh.input.throttle = 1;
  for (let i = 0; i < ticks(20) && w.mesh.position.z < 68; i++) w.tick();
  ok("kerb events drain through takeEvents", w.veh.takeEvents().length >= 1 && w.veh.takeEvents().length === 0);
  w.dispose();
}

function noNaN(x) { return typeof x === "number" && Number.isFinite(x); }

// A hurt left front pulls the truck left and slows it; repair puts it right.
{
  const sound = world();
  sound.veh.input.throttle = 1;
  sound.tick(ticks(20));
  const s = { x: sound.mesh.position.x, yaw: yawOf(sound), v: sound.veh.speed() };
  sound.dispose();

  const w = world();
  const fl = w.veh.state.wheels.find((x) => x.name === "FL");
  fl.damage.tire = 1; fl.damage.suspension = 0.5;
  w.veh.input.throttle = 1;
  w.tick(ticks(20));
  const mid = { x: w.mesh.position.x, yaw: yawOf(w), v: w.veh.speed() };
  w.veh.repair();
  const clean = w.veh.state.wheels.every((x) => x.damage.tire === 0 && x.damage.suspension === 0);
  w.tick(ticks(15));
  const end = { x: w.mesh.position.x, yaw: yawOf(w), v: w.veh.speed() };
  w.dispose();
  console.log(`hurt FL, 20 s full throttle: x ${fx(mid.x, 1)} yaw ${fx(mid.yaw, 1)} deg v ${fx(mid.v, 1)} m/s (sound x ${fx(s.x, 2)} yaw ${fx(s.yaw, 2)} v ${fx(s.v, 1)}); after repair yaw ${fx(end.yaw, 1)} v ${fx(end.v, 1)}`);
  ok("a sound truck drives straight", Math.abs(s.x) < 1.5 && Math.abs(s.yaw) < 2 && s.v > 29, `x ${fx(s.x)} yaw ${fx(s.yaw)}`);
  ok("a wrecked front tire drags the truck left", mid.x < -5 && mid.yaw < -5, `x ${fx(mid.x, 1)} yaw ${fx(mid.yaw, 1)}`);
  ok("a wrecked front tire slows the truck", mid.v < s.v - 2, `${fx(mid.v, 1)} vs ${fx(s.v, 1)} m/s`);
  ok("repair clears every wheel", clean);
  ok("after repair the truck stops pulling", Math.abs(end.yaw - mid.yaw) < 3, `yaw ${fx(mid.yaw, 1)} -> ${fx(end.yaw, 1)}`);
  ok("after repair the truck gets its speed back", end.v > mid.v + 1 && end.v > 28, `${fx(end.v, 1)} m/s`);
}

// Repair one wheel at a time: repair("FL") leaves the others alone.
{
  const w = world();
  const wheel = (n) => w.veh.state.wheels.find((x) => x.name === n);
  wheel("FL").damage.tire = 0.8; wheel("RR").damage.suspension = 0.6;
  w.veh.repair("FL");
  ok("repair of one wheel leaves the rest", wheel("FL").damage.tire === 0 && wheel("RR").damage.suspension === 0.6);
  w.veh.repair();
  ok("repair of all wheels clears them", wheel("RR").damage.suspension === 0);
  w.dispose();
}

// Fuel in the truck: idle sip, working drink, empty tank, refuel.
{
  const w = world();
  const idle = TANK_L - w.veh.state.fuel.litres;
  ok("a parked truck sips idle fuel", near(idle, 3 * IDLE_LPS, 0.004), `${idle.toFixed(4)} L in 3 s`);
  const startLitres = w.veh.state.fuel.litres;
  w.veh.input.throttle = 1;
  for (let i = 0; i < ticks(60) && w.veh.forwardSpeed() < 60 * MPH; i++) w.tick();
  const fast60 = w.veh.forwardSpeed() >= 60 * MPH ? 1 : 0;
  const at60 = w.veh.state.fuel.litres;
  const used = startLitres - at60;
  // Hold 60 mph for 10 s: the throttle only feeds drag and rolling resistance.
  for (let i = 0; i < ticks(10); i++) {
    const v = w.veh.forwardSpeed();
    w.veh.input.throttle = Math.max(0, Math.min(0.6, (60 * MPH - v) * 0.5 + 0.12));
    w.tick();
  }
  const cruise = at60 - w.veh.state.fuel.litres;
  const held = w.veh.forwardSpeed() / MPH;
  w.dispose();
  console.log(`fuel: 0-60 mph used ${fx(used, 3)} L; 10 s at ${fx(held, 1)} mph used ${fx(cruise, 4)} L vs idle ${fx(10 * IDLE_LPS, 4)} L`);
  ok("reaches 60 mph to measure cruise", fast60 === 1);
  ok("0-60 mph drinks a fraction of a liter", used > 0.1 && used < 0.6, `${fx(used, 3)} L`);
  ok("holding 60 mph holds 60 mph", held > 58 && held < 63, `${fx(held, 1)} mph`);
  ok("cruising drinks more than idle", cruise > 5 * 10 * IDLE_LPS && cruise < 0.08, `${fx(cruise, 4)} L in 10 s`);
  ok("low fuel shows on the gauge rule", fuelIsLow({ tankL: TANK_L, litres: 0.1 * TANK_L }) && !fuelIsLow({ tankL: TANK_L, litres: 0.5 * TANK_L }));
}
{
  const w = world({ fuel: 0 });
  w.veh.input.throttle = 1;
  w.tick(ticks(3));
  const stuck = w.veh.speed();
  ok("the tank is empty and the truck stays parked", fuelIsEmpty(w.veh.state.fuel) && w.veh.state.fuel.tankL === TANK_L);
  w.veh.refuel(10);
  w.tick(ticks(1));
  const sip = w.veh.state.fuel.litres;
  w.veh.refuel();
  w.tick(ticks(4));
  const going = w.veh.speed();
  w.dispose();
  console.log(`empty tank: v ${fx(stuck, 3)} m/s after 3 s full throttle; after refuel v ${fx(going, 1)} m/s`);
  ok("an empty tank will not drive the truck", stuck < 0.15, `${fx(stuck, 3)} m/s`);
  ok("refuel by liters adds fuel", sip > 9.9 && sip <= 10, `${fx(sip, 3)} L`);
  ok("a refuelled truck drives again", going > 5);
}
{
  // Fuel that runs out on the road leaves the truck coasting down, not pulling.
  const w = world();
  w.veh.input.throttle = 1;
  for (let i = 0; i < ticks(60) && w.veh.forwardSpeed() < 40 * MPH; i++) w.tick();
  const v0 = w.veh.forwardSpeed();
  w.veh.state.fuel.litres = 0;
  w.tick(ticks(8));
  const v1 = w.veh.forwardSpeed();
  w.dispose();
  console.log(`ran dry at ${fx(v0 / MPH, 1)} mph: ${fx(v1 / MPH, 1)} mph 8 s later`);
  ok("running dry ends the drive", v1 < v0 - 0.5 && v1 < 55 * MPH, `${fx(v1 / MPH, 1)} mph`);
}

console.log(`verifyVehicleCondition: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
