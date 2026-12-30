// verifyVehicleDynamics.mjs: node checks for the ambulance's grip, load and skids.
//   - ice is a weather of its own (render/weatherTable.js) that settles onto the road and
//     melts after (render/weatherCycle.js), lower than snow, rain and dry
//   - braking from 30 and 60 mph on the real raycast vehicle: dry, rain, snow, ice
//   - the skid state (vehicle/skid.js) and a truck that slides on ice and recovers
//   - the box load (vehicle/load.js): heavier truck slower off the line, leaning more in a turn
// Run: node src/scripts/verifyVehicleDynamics.mjs   (plain node, about 10 s)
import fs from "node:fs";
import HavokPhysics from "@babylonjs/havok";
import { NullEngine, Scene, Vector3, HavokPlugin, MeshBuilder, PhysicsAggregate, PhysicsShapeType, Logger } from "@babylonjs/core";
import { createRaycastVehicle, AMBULANCE_TYPES } from "../sim3d/vehicle/raycastVehicle.js";
import { stepTireSkid, createTireSkid, SLIDE_GRIP } from "../sim3d/vehicle/skid.js";
import { boxLoad, loadedMassProperties, LOAD_MASS } from "../sim3d/vehicle/load.js";
import { WEATHER } from "../sim3d/render/weatherTable.js";
import { createWeatherCycle, ICE_FREEZE_S, MELT_S, CHANGE_NOTE, nextKind, ICE_LOSS } from "../sim3d/render/weatherCycle.js";

Logger.LogLevels = Logger.ErrorLogLevel;
let pass = 0, fail = 0;
function ok(name, cond, detail = "") {
  if (cond) pass++;
  else { fail++; console.log(`FAIL ${name}${detail ? ": " + detail : ""}`); }
}
const near = (a, b, tol) => Math.abs(a - b) <= tol;
const fx = (x, n = 2) => Number(x).toFixed(n);
const noEmDash = (s) => !String(s).includes("\u2014");

// ---------- weather: ice in the table and on the calendar ----------
ok("ice is a weather kind", !!WEATHER.ice && WEATHER.ice.falls === null);
ok("grip order ice < snow < rain < dry", WEATHER.ice.grip < WEATHER.snow.grip && WEATHER.snow.grip < WEATHER.rain.grip && WEATHER.rain.grip < WEATHER.clear.grip,
  `ice ${WEATHER.ice.grip} snow ${WEATHER.snow.grip} rain ${WEATHER.rain.grip}`);
ok("ice grippable but poor", WEATHER.ice.grip >= 0.2 && WEATHER.ice.grip <= 0.3);
ok("drivers slow most on ice", WEATHER.ice.drive < WEATHER.snow.drive && WEATHER.snow.drive < WEATHER.rain.drive && WEATHER.rain.drive < WEATHER.clear.drive);
ok("ice change note", typeof CHANGE_NOTE.ice === "string" && CHANGE_NOTE.ice.length > 8 && noEmDash(CHANGE_NOTE.ice));

{
  // Ice drawn on a warm-hour roll falls back to clear; in the cool hours it stays ice.
  const drawIce = (hour) => nextKind("clear", { rng: () => 0.99, hour });
  ok("ice only in cool hours", drawIce(2) === "ice" && drawIce(21) === "ice" && drawIce(12) === "clear" && drawIce(17) === "clear");

  // Start on ice at 02:00 with a generator that always ends the spell at its shortest and
  // picks clear next: the road starts dry, glazes in about ICE_FREEZE_S, then thaws.
  const cyc = createWeatherCycle({ rng: () => 0, start: "ice", hour: 2 });
  ok("ice starts on a dry road", cyc.kind === "ice" && near(cyc.gripNow(), 1, 1e-9), `grip ${fx(cyc.gripNow(), 3)}`);
  for (let t = 0; t < 30; t += 1) cyc.update(1);
  ok("ice glazes partway", cyc.gripNow() > 0.45 && cyc.gripNow() < 0.75, `grip ${fx(cyc.gripNow(), 3)} at 30 s`);
  for (let t = 30; t < ICE_FREEZE_S + 2; t += 1) cyc.update(1);
  ok("ice settles to its table grip", near(cyc.gripNow(), WEATHER.ice.grip, 1e-6), `grip ${fx(cyc.gripNow(), 3)}`);
  ok("ice holds on beyond the freeze", cyc.kind === "ice" && cyc.iceCover === 1);
  let changed = null, to = ICE_FREEZE_S + 2 + 179;
  while (cyc.kind === "ice" && to < 400) { changed = cyc.update(1); to++; }
  ok("spell turns to clear", cyc.kind === "clear" && changed?.changed === true && changed.note === CHANGE_NOTE.clear, `kind ${cyc.kind}`);
  ok("icy road outlasts the ice spell", cyc.gripNow() < WEATHER.ice.grip + 0.06, `grip ${fx(cyc.gripNow(), 3)} right after the thaw starts`);
  for (let t = 0; t < 90; t += 1) cyc.update(1);
  const mid = cyc.gripNow();
  ok("ice thaws slowly", mid > WEATHER.ice.grip + 0.03 && mid < 0.75, `grip ${fx(mid, 3)} at 90 s`);
  for (let t = 0; t < MELT_S; t += 1) cyc.update(1);
  ok("thawed road is dry again", near(cyc.gripNow(), 1, 1e-6), `grip ${fx(cyc.gripNow(), 3)}`);
  ok("ice loss constant", near(ICE_LOSS, 1 - WEATHER.ice.grip, 1e-12));
  cyc.reset("clear");
  ok("reset clears the ice", cyc.iceCover === 0 && near(cyc.gripNow(), 1, 1e-9));
}

// ---------- skid rule (pure) ----------
{
  const dry = { mu: 0.8, stiffness: 10, speed: 10 };
  let t = createTireSkid();
  let r = stepTireSkid(t, { ...dry, alpha: 0.04 });
  ok("dry small slip grips", !r.sliding && r.factor === 1 && r.capFactor === 1 && near(r.peak, 0.08, 1e-9));
  r = stepTireSkid(t, { ...dry, alpha: 0.085 }); // just past the peak, not yet broken loose
  ok("dry just past peak still grips, force easing off", !r.sliding && r.factor < 1 && r.factor > SLIDE_GRIP, `factor ${fx(r.factor, 3)}`);
  r = stepTireSkid(t, { ...dry, alpha: 0.14 });
  ok("dry past breakaway slides", r.sliding && r.factor === SLIDE_GRIP && r.capFactor === SLIDE_GRIP);
  r = stepTireSkid(t, { ...dry, alpha: 0.07 }); // back under the peak but above the exit line
  ok("slide holds its hysteresis", r.sliding && r.factor === SLIDE_GRIP, `ratio ${fx(r.ratio, 2)}`);
  r = stepTireSkid(t, { ...dry, alpha: 0.04 });
  ok("unwound wheel grips again", !r.sliding && r.factor === 1);

  // Same steering angle on ice: breakaway at a smaller slip angle unless stiffness scales with grip.
  const iceUnscaled = stepTireSkid(createTireSkid(), { mu: 0.2, stiffness: 10, speed: 10, alpha: 0.03 });
  const iceScaled = stepTireSkid(createTireSkid(), { mu: 0.2, stiffness: 2.5, speed: 10, alpha: 0.03 });
  ok("ice breaks loose early without stiffness scaling", iceUnscaled.sliding && near(iceUnscaled.peak, 0.02, 1e-9));
  ok("matching stiffness keeps the peak angle", !iceScaled.sliding && near(iceScaled.peak, 0.08, 1e-9));
  // Too slow to slide.
  const crawl = stepTireSkid(createTireSkid(), { mu: 0.8, stiffness: 10, speed: 1, alpha: 0.5 });
  ok("no slide at walking pace", !crawl.sliding && crawl.factor >= SLIDE_GRIP);
}

// ---------- load rule (pure) ----------
const BASE = AMBULANCE_TYPES.III;
const FULL_LOAD = boxLoad(BASE, { cot: true, patient: true, attendant: true, bags: true });
{
  ok("nothing aboard is no load", boxLoad(BASE, {}) === null && boxLoad(BASE) === null);
  ok("full box load is 230 kg", FULL_LOAD && FULL_LOAD.kg === LOAD_MASS.cot + LOAD_MASS.patient + LOAD_MASS.attendant + LOAD_MASS.bags && FULL_LOAD.kg === 230, `kg ${FULL_LOAD?.kg}`);
  ok("load rides in the box, low and behind center", FULL_LOAD.at.z < -0.2 && FULL_LOAD.at.y < 0 && Math.abs(FULL_LOAD.at.x) < 0.5, JSON.stringify(FULL_LOAD.at));
  ok("patient and cot alone is lighter", boxLoad(BASE, { cot: true, patient: true }).kg === 130);
  const base = loadedMassProperties(BASE, null), loaded = loadedMassProperties(BASE, FULL_LOAD);
  ok("loaded mass adds up", base.mass === 5900 && loaded.mass === 6130);
  ok("loaded center of mass moves back and down", loaded.centerOfMass.z < -0.01 && loaded.centerOfMass.y < base.centerOfMass.y,
    `z ${fx(loaded.centerOfMass.z, 3)} y ${fx(loaded.centerOfMass.y, 3)} vs ${fx(base.centerOfMass.y, 3)}`);
  ok("loaded roll and yaw inertia rise", loaded.mass * loaded.inertia.z > base.mass * base.inertia.z && loaded.mass * loaded.inertia.y > base.mass * base.inertia.y);
}

// ---------- the truck on the road (Havok) ----------
const hk = await HavokPhysics({ wasmBinary: fs.readFileSync(new URL("../../node_modules/@babylonjs/havok/lib/esm/HavokPhysics.wasm", import.meta.url)) });
const DT = 1 / 60, MPH = 0.44704;
const ticks = (s) => Math.round(s / DT);

function world({ grip = 1, load = null } = {}) {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  scene.enablePhysics(new Vector3(0, -9.81, 0), new HavokPlugin(false, hk));
  const ground = MeshBuilder.CreateBox("ground", { width: 4000, height: 1, depth: 4000 }, scene);
  ground.position.y = -0.5;
  const agg = new PhysicsAggregate(ground, PhysicsShapeType.BOX, { mass: 0, friction: 0.8 }, scene);
  agg.shape.filterMembershipMask = 1;
  const mesh = MeshBuilder.CreateBox("chassis", { width: 1, height: 1, depth: 1 }, scene);
  // The truck takes the road's grip the way call3d.js sets it: base mu times the weather's grip.
  const veh = createRaycastVehicle(scene, mesh, { ...BASE, mu: BASE.mu * grip }, { load });
  const pe = scene.getPhysicsEngine();
  const tick = (n = 1) => { for (let i = 0; i < n; i++) { veh.step(DT); pe._step(DT); } };
  tick(ticks(3)); // settle on the springs
  return { engine, veh, mesh, tick, dispose: () => engine.dispose() };
}
const rollDeg = (w) => {
  const up = Vector3.TransformNormal(new Vector3(0, 1, 0), w.mesh.computeWorldMatrix(true)).normalize();
  return Math.acos(Math.min(1, Math.max(-1, up.y))) * 180 / Math.PI;
};
const yawOf = (w) => {
  const f = Vector3.TransformNormal(new Vector3(0, 0, 1), w.mesh.computeWorldMatrix(true)).normalize();
  return Math.atan2(f.x, f.z);
};
const yawRate = (w) => w.veh.body.getAngularVelocity().y;

// 30 or 60 mph to a stop with the brakes full on.
function brakeRun(grip, fromMph) {
  const w = world({ grip });
  let v = 0;
  for (let i = 0; i < ticks(90); i++) {
    v = w.veh.forwardSpeed();
    if (v >= fromMph * MPH) break;
    w.veh.input.throttle = v > fromMph * MPH - 2 ? 0.4 : 1;
    w.tick();
  }
  const v0 = w.veh.forwardSpeed(), x0 = w.mesh.position.x, z0 = w.mesh.position.z;
  w.veh.input.throttle = 0; w.veh.input.brake = 1;
  let t = 0;
  while (w.veh.forwardSpeed() > 0.05 && t < 40) { w.tick(); t += DT; }
  const dist = Math.hypot(w.mesh.position.x - x0, w.mesh.position.z - z0);
  w.dispose();
  return { dist, time: t, v0 };
}

// 0 to 60 mph, full throttle, standing start.
function accelTime(load) {
  const w = world({ load });
  w.veh.input.throttle = 1;
  let t = NaN;
  for (let i = 0; i < ticks(45); i++) {
    w.tick();
    if (w.veh.forwardSpeed() >= 60 * MPH) { t = (i + 1) * DT; break; }
  }
  w.dispose();
  return t;
}

// Hold a speed, then steer for a time and report what the truck did.
function cornerRun({ grip = 1, load = null, steer = 0.2, mph = 25, seconds = 1.5, hold = 0.35 }) {
  const w = world({ grip, load });
  for (let i = 0; i < ticks(60); i++) {
    const v = w.veh.forwardSpeed();
    if (v >= mph * MPH) break;
    w.veh.input.throttle = v > mph * MPH - 2 ? 0.35 : 1;
    w.tick();
  }
  w.veh.input.throttle = hold; w.veh.input.analogSteer = true; w.veh.input.steer = steer;
  const y0 = yawOf(w), n = ticks(seconds);
  let skidSteps = 0, maxRoll = 0, frontSkid = false, wheelsSeen = 0, speed = 0;
  for (let i = 0; i < n; i++) {
    w.tick();
    if (w.veh.state.skidding) { skidSteps++; wheelsSeen = Math.max(wheelsSeen, w.veh.state.skidWheels); }
    if (w.veh.state.wheels[0].skidding || w.veh.state.wheels[1].skidding) frontSkid = true;
    maxRoll = Math.max(maxRoll, rollDeg(w));
    speed = w.veh.forwardSpeed();
  }
  let yaw = yawOf(w) - y0;
  while (yaw > Math.PI) yaw -= 2 * Math.PI;
  while (yaw < -Math.PI) yaw += 2 * Math.PI;
  return { w, yawDeg: yaw * 180 / Math.PI, skidFrac: skidSteps / n, frontSkid, maxRoll, wheelsSeen, speed, inMph: mph };
}

// --- braking: grip scales stopping distance ---
const GRIPS = { dry: 1, rain: WEATHER.rain.grip, snow: WEATHER.snow.grip, ice: WEATHER.ice.grip };
const b30 = {}, b60 = {};
for (const [k, g] of Object.entries(GRIPS)) {
  b30[k] = brakeRun(g, 30);
  b60[k] = brakeRun(g, 60);
}
for (const [k, b] of Object.entries(b30)) ok(`30 mph run starts at 30 (${k})`, near(b.v0, 30 * MPH, 0.25), `${fx(b.v0 / MPH, 1)} mph`);
for (const [k, b] of Object.entries(b60)) ok(`60 mph run starts at 60 (${k})`, near(b.v0, 60 * MPH, 0.4), `${fx(b.v0 / MPH, 1)} mph`);
console.log(`braking 30-0 mph (m): dry ${fx(b30.dry.dist)}  rain ${fx(b30.rain.dist)}  snow ${fx(b30.snow.dist)}  ice ${fx(b30.ice.dist)}`);
console.log(`braking 60-0 mph (m): dry ${fx(b60.dry.dist)}  rain ${fx(b60.rain.dist)}  snow ${fx(b60.snow.dist)}  ice ${fx(b60.ice.dist)}`);
ok("30-0 dry in a plausible band", b30.dry.dist > 10 && b30.dry.dist < 17, `${fx(b30.dry.dist)} m`);
ok("30-0 rain longer than dry", b30.rain.dist > b30.dry.dist * 1.25 && b30.rain.dist < b30.dry.dist * 1.7);
ok("30-0 snow longer than rain", b30.snow.dist > b30.rain.dist * 1.2 && b30.snow.dist > b30.dry.dist * 1.7);
ok("30-0 ice far longer than snow", b30.ice.dist > b30.snow.dist * 1.6 && b30.ice.dist > 42 && b30.ice.dist < 70);
ok("30-0 order dry < rain < snow < ice", b30.dry.dist < b30.rain.dist && b30.rain.dist < b30.snow.dist && b30.snow.dist < b30.ice.dist);
ok("60-0 dry in a plausible band", b60.dry.dist > 40 && b60.dry.dist < 68, `${fx(b60.dry.dist)} m`);
ok("60-0 rain longer than dry", b60.rain.dist > b60.dry.dist * 1.25 && b60.rain.dist < b60.dry.dist * 1.7);
ok("60-0 snow longer than rain", b60.snow.dist > b60.rain.dist * 1.2 && b60.snow.dist > b60.dry.dist * 1.7);
ok("60-0 ice far longer than snow", b60.ice.dist > b60.snow.dist * 1.6 && b60.ice.dist > 165 && b60.ice.dist < 240);
ok("30-0 ice takes seconds", b30.ice.time > 5 && b30.ice.time < 9, `${fx(b30.ice.time, 1)} s`);

// --- load: slower off the line, more lean in a turn ---
{
  const tEmpty = accelTime(null), tLoaded = accelTime(FULL_LOAD);
  console.log(`0-60 mph: empty ${fx(tEmpty)} s  loaded (230 kg) ${fx(tLoaded)} s`);
  ok("empty truck 0-60 in a plausible band", tEmpty > 11 && tEmpty < 20, `${fx(tEmpty)} s`);
  ok("loaded truck is slower off the line", tLoaded > tEmpty + 0.3 && tLoaded < tEmpty + 1.5, `${fx(tLoaded - tEmpty)} s slower`);

  const w = world({ load: FULL_LOAD });
  ok("world starts with the load on", w.veh.state.mass === 6130 && w.veh.state.loadKg === 230);
  w.veh.setLoad(null);
  ok("unloading restores the bare truck", w.veh.state.mass === 5900 && w.veh.state.loadKg === 0);
  w.veh.setLoad({ cot: true, patient: true });
  ok("setLoad by flags takes 130 kg", w.veh.state.mass === 6030 && w.veh.state.loadKg === 130);
  w.dispose();

  const cEmpty = cornerRun({ load: null, steer: 0.2, mph: 25, seconds: 4 });
  const cLoaded = cornerRun({ load: FULL_LOAD, steer: 0.2, mph: 25, seconds: 4 });
  console.log(`turn 25 mph steer 0.2: roll empty ${fx(cEmpty.maxRoll)} deg, loaded ${fx(cLoaded.maxRoll)} deg; yaw ${fx(cEmpty.yawDeg, 1)} / ${fx(cLoaded.yawDeg, 1)} deg`);
  ok("sub-limit turn grips both ways", cEmpty.skidFrac === 0 && cLoaded.skidFrac === 0);
  ok("loaded truck leans more in the turn", cLoaded.maxRoll > cEmpty.maxRoll * 1.03 && cLoaded.maxRoll < 5, `${fx(cLoaded.maxRoll)} vs ${fx(cEmpty.maxRoll)} deg`);
  ok("loaded truck turns less in the same time", cLoaded.yawDeg < cEmpty.yawDeg && cLoaded.yawDeg > cEmpty.yawDeg * 0.9, `${fx(cLoaded.yawDeg, 1)} vs ${fx(cEmpty.yawDeg, 1)} deg`);
  ok("loaded truck a little slower through the turn", cLoaded.speed < cEmpty.speed, `${fx(cLoaded.speed)} vs ${fx(cEmpty.speed)} m/s`);
  cEmpty.w.dispose(); cLoaded.w.dispose();
}

// --- skids: the same steering on dry and on ice ---
{
  const dry = cornerRun({ grip: 1, steer: 0.2, mph: 25, seconds: 1.5 });
  const ice = cornerRun({ grip: WEATHER.ice.grip, steer: 0.2, mph: 25, seconds: 1.5 });
  console.log(`steer 0.2 at 25 mph for 1.5 s: dry yaw ${fx(dry.yawDeg, 1)} deg skid ${fx(dry.skidFrac, 2)}; ice yaw ${fx(ice.yawDeg, 1)} deg skid ${fx(ice.skidFrac, 2)}`);
  ok("dry road holds the line", dry.skidFrac === 0 && dry.yawDeg > 15, `${fx(dry.yawDeg, 1)} deg`);
  ok("ice breaks the front loose", ice.skidFrac > 0.5 && ice.frontSkid && ice.wheelsSeen === 2, `skid ${fx(ice.skidFrac, 2)}, wheels ${ice.wheelsSeen}`);
  ok("a sliding truck plows wide", ice.yawDeg < dry.yawDeg * 0.6 && ice.yawDeg > 3, `${fx(ice.yawDeg, 1)} vs ${fx(dry.yawDeg, 1)} deg`);

  // Unwind and coast: the slide ends, and a gentle turn grips again.
  const w = ice.w;
  w.veh.input.steer = 0; w.veh.input.throttle = 0; w.veh.input.brake = 0;
  let rec = NaN;
  for (let i = 0; i < ticks(2); i++) {
    w.tick();
    if (Number.isNaN(rec) && !w.veh.state.skidding) rec = (i + 1) * DT;
  }
  ok("unwinding ends the slide", rec <= 1.0 && !w.veh.state.skidding, `${fx(rec, 2)} s`);
  ok("the truck rolls straight after the slide", Math.abs(yawRate(w)) < 0.15, `yaw rate ${fx(yawRate(w), 3)} rad/s`);
  w.veh.input.brake = 1;
  for (let i = 0; i < ticks(8) && w.veh.forwardSpeed() > 15 * MPH; i++) w.tick();
  w.veh.input.brake = 0; w.veh.input.throttle = 0.25; w.veh.input.steer = 0.06;
  let sk2 = 0, rate = 0;
  for (let i = 0; i < ticks(1.5); i++) { w.tick(); if (w.veh.state.skidding) sk2++; rate = Math.max(rate, Math.abs(yawRate(w))); }
  ok("grip is back at an easy pace after the skid", sk2 === 0 && rate > 0.03, `skid steps ${sk2}, yaw rate ${fx(rate, 3)}`);
  w.dispose(); dry.w.dispose();
}

// --- the same lock on ice, snow and rain: less turning the lower the grip ---
{
  const runs = {};
  for (const k of ["ice", "snow", "rain"]) runs[k] = cornerRun({ grip: WEATHER[k].grip, steer: 0.5, mph: 30, seconds: 1.5, hold: 0.35 });
  console.log(`steer 0.5 at 30 mph for 1.5 s: yaw ice ${fx(runs.ice.yawDeg, 1)}  snow ${fx(runs.snow.yawDeg, 1)}  rain ${fx(runs.rain.yawDeg, 1)} deg`);
  ok("all three low-grip roads skid the front", runs.ice.skidFrac > 0.3 && runs.snow.skidFrac > 0.3 && runs.rain.skidFrac > 0.3);
  ok("ice turns least", runs.ice.yawDeg > 3 && runs.ice.yawDeg < runs.snow.yawDeg * 0.85);
  ok("snow turns less than wet", runs.snow.yawDeg < runs.rain.yawDeg * 0.92 && runs.snow.yawDeg > runs.ice.yawDeg);
  ok("wet turns most of the three", runs.rain.yawDeg > runs.snow.yawDeg && runs.rain.yawDeg < 35);
  for (const r of Object.values(runs)) r.w.dispose();
}

console.log(`verifyVehicleDynamics: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
