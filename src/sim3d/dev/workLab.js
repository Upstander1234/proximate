// workLab.js: dev page for looking at the partner's body at work on a patient (/sim3d-work.html), with
// the real partner mover and the real hand places (handsOn.js taskHands) on a flat floor, stepped at a
// fixed 1/60 s so a screenshot is the same every time. No game, no walls, no wall clock.
//   ?task=cpr   &view=side|end|out|top   (the camera)   &player=x,z  (where the player stands: the partner kneels on the other side)
//   ?task=idle         the partner standing by the player, with no job (&player=x,z, default 1.2 m off; __work.setSpeaking(true) for a line)
//   ?task=stairchair   the partner walks a flight of stairs behind a stair chair, the chair's top handle in their hands
//                      (no patient; &chair=1 puts the real chair model in the hands; __work.chairLab has the flight)
//                      &role=foot  the rescuer at the foot end instead, facing up the flight and backing down it, a bar in the hands
//   ?task=gear         the partner walking up and down carrying the monitor by its handle in their right hand (no patient)
// window.__work: { step(seconds), settle(), joints(), view(name), snap() }, and __workReady once loaded.
import { Engine, Scene, FreeCamera, Vector3, Color4, HemisphericLight, DirectionalLight, MeshBuilder, TransformNode } from "@babylonjs/core";
import { spawnPerson, EMS_UNIFORM } from "../people/person.js";
import { createPartnerMover } from "../people/partnerMover.js";
import { createMonitor } from "../equipment/monitor.js";
import { bodySites, taskHands } from "../people/handsOn.js";
import { carryHands, footHands, descent, STEP_S } from "../people/stairCarry.js";
import { createStairChair, pitchDeg, idealTilt } from "../equipment/stairChair.js";
import { createStairChairView } from "../equipment/stairChairView.js";

const q = new URLSearchParams(location.search);
const canvas = document.getElementById("c");
const engine = new Engine(canvas, true, { preserveDrawingBuffer: true }, true);
const scene = new Scene(engine);
scene.clearColor = new Color4(0.36, 0.38, 0.4, 1);
const hemi = new HemisphericLight("h", new Vector3(0.2, 1, 0.3), scene); hemi.intensity = 0.9;
const sun = new DirectionalLight("s", new Vector3(-0.4, -0.7, -0.6), scene); sun.intensity = 0.8;
const floor = MeshBuilder.CreateBox("floor", { width: 40, depth: 40, height: 0.2 }, scene);
floor.position.y = -0.1; floor.checkCollisions = true;

// ---- the stair chair task: a flight, the chair, and the partner carrying it down -------------------------
const FLIGHT = { rise: 0.19, run: 0.25, n: 14, width: 1.1 };           // stairChair.js's own flight (its defaults)
let chairLab = null;
if (q.get("task") === "stairchair") {
  const top = FLIGHT.n * FLIGHT.rise;
  for (let k = 0; k < FLIGHT.n; k++) {                                  // tread k: its top at top - k * rise, from k * run to (k + 1) * run
    const h = top - k * FLIGHT.rise, b = MeshBuilder.CreateBox("tread" + k, { width: FLIGHT.width, depth: FLIGHT.run, height: h }, scene);
    b.position.set(0, h / 2, (k + 0.5) * FLIGHT.run); b.checkCollisions = true;
  }
  const landing = MeshBuilder.CreateBox("landing", { width: 3, depth: 3, height: top }, scene);
  landing.position.set(0, top / 2, -1.5);
  chairLab = { top, ...FLIGHT, pitch: pitchDeg(FLIGHT.rise, FLIGHT.run), idealTilt: idealTilt(pitchDeg(FLIGHT.rise, FLIGHT.run)), handleGap: null };
}

const BODY_HALF = 0.09; // the same half trunk depth callStage.js lays the patient at
const task = q.get("task") ?? "cpr";
const patient = await spawnPerson(scene, { build: "a", model: "patient_m", skin: "#c68863", hair: "#2b1d14", eyes: "#3a2a1c", top: "#3F6FA8", bottom: "#1F2A40", shoes: "#16161A", hairStyle: "Hair_Short" }, { name: "patient" });
patient.setPose("stand");
patient.root.rotationQuaternion = null;
patient.root.position.set(0, BODY_HALF, 0);
patient.root.rotation.set(Math.PI / 2, 0, 0);   // face up, head toward +z
if (chairLab || task === "idle" || task === "gear") patient.root.setEnabled(false);
const partner = await spawnPerson(scene, { ...EMS_UNIFORM, build: q.get("build") ?? "b", skin: "#EDC2A0", hair: "#5E4030", eyes: "#3A2A1C", hairStyle: "Hair_Pony" }, { name: "partner" });
partner.setPose("stand");
const mover = createPartnerMover({ person: partner, seat() { partner.root.position.set(4, 0, 4); }, door: () => new Vector3(1.8, 0, -2.2), ground: () => 0 });

// ?task=gear: the monitor in the partner's right hand, the way the call's fetch has it (call3d.js fetchArrived).
let monitor = null;
const GEAR_ENDS = [new Vector3(0, 0, -1.5), new Vector3(0, 0, 4.5)];
let gearLeg = 1;
if (task === "gear") {
  monitor = createMonitor(scene, new TransformNode("gearHost", scene));
  monitor.carryBy(partner.root);
  mover.hold(() => monitor.handlePoint());
}

const [px, pz] = (q.get("player") ?? (task === "idle" ? "0.4,-1.0" : "0.2,-3.5")).split(",").map(Number);
const player = { x: px, z: pz };               // by default the player stands off at the patient's feet, out of the way
const along = new Vector3(0, 0, 1);            // patient's head direction
let t = 0, speaking = false;
const DT = 1 / 60;

// What the hands hold. By default a bar between them (so a screenshot shows where the hands are meant to be); with
// &chair=1 the stair chair instead, standing on the nosings at stairChair.js's own idealTilt with its top handle
// at the hands' z, and __work.chairLab.handleGap says how far its handle is from the hands in height. The
// body's hold (stairCarry.js carryHands) comes from the video; the chair's handle comes from the model.
let chair = null, chairView = null, bar = null;
const START_STEP = 2;   // the carry starts two treads down, with the feet on treads 1 and 2
const lineY = (z) => chairLab.top - chairLab.rise * (z / chairLab.run - 0.5);   // the pitch line, which runs through every tread middle
function carryNow() {
  const steps = START_STEP + t / STEP_S, d = descent(steps, chairLab);
  const root = new Vector3(0, chairLab.top + d.root.up, d.root.fwd);
  // The foot-end rescuer faces up the flight, so the hold (in his own frame) is turned half way round into the flight's.
  const back = q.get("role") === "foot", hold = back ? footHands().map(([x, y, z]) => [-x, y, -z]) : carryHands();
  return { origin: { x: 0, y: chairLab.top, z: 0 }, yaw: 0, back, steps, rise: chairLab.rise, run: chairLab.run, hands: hold.map(([x, y, z]) => root.add(new Vector3(x, y, z))), root };
}
function holdChair(c) {
  const want = c.hands[0].add(c.hands[1]).scale(0.5);
  if (!chairView) { bar.position.copyFrom(want); return; }
  chair.state.tilt = chairLab.idealTilt; chairView.sync(chair);
  chairView.host.rotation.y = c.yaw; chairView.host.position.set(0, 0, 0); chairView.host.computeWorldMatrix(true);
  const { min, max } = chairView.node.ChairTopHandle.getHierarchyBoundingVectors(true), grip = min.add(max).scale(0.5);
  const z = want.z - grip.z;                       // the axle goes where the handle comes under the hands' z
  chairView.host.position.set(0, lineY(z), z); chairView.host.computeWorldMatrix(true);
  const g = chairView.node.ChairTopHandle.getHierarchyBoundingVectors(true);
  chairLab.handleGap = (g.min.y + g.max.y) / 2 - want.y;   // handle height minus hands height
}
if (chairLab) {
  if (q.get("chair") === "1" && q.get("role") !== "foot") {
    chair = createStairChair({ rise: FLIGHT.rise, run: FLIGHT.run });
    Object.assign(chair.state, { open: true, topHandle: "extended", liftBar: "out", tracks: "deployed", patient: { massKg: 70, cons: "awake" }, straps: { chest: true, legs: true } });
    chairView = await createStairChairView(scene, { toon: false });
  } else {
    bar = MeshBuilder.CreateCylinder("bar", { diameter: 0.035, height: 0.4 }, scene); bar.rotation.z = Math.PI / 2;
  }
  holdChair(carryNow());
}
function workNow() {
  if (task === "idle") return undefined;
  if (task === "gear") return { at: GEAR_ENDS[gearLeg], walk: true };
  if (chairLab) { const c = carryNow(); return { at: new Vector3(0, 0, 0), along, carry: c, key: "carry" }; }
  patient.root.computeWorldMatrix(true);
  for (const j of Object.values(patient.joints)) j.computeWorldMatrix(true);
  const s = bodySites(patient);
  const w = taskHands(task, s, t, 0.5, 0);
  const at = new Vector3(s.chest.x, 0, s.chest.z);
  return { at, along, hands: w.hands, key: w.key, prefer: w.at, compress: w.compress, near: w.near, turn: w.turn, off: w.off };
}
function step(seconds) {
  const n = Math.round(seconds / DT);
  for (let i = 0; i < n; i++) {
    t += DT;
    scene.render();   // joint world matrices refresh on render, which the mover reads
    const w = workNow();
    if (mover.update(DT, { player, work: w, speaking }) && task === "gear") gearLeg ^= 1;   // arrived: turn round and go back
    if (chairLab) holdChair(w.carry);
  }
  scene.render();
  return { t, mode: mover.mode, kneel: mover.kneeling };
}
/** Run until the partner has settled into the work. */
function settle(limit = 40) {
  let n = 0;
  while (mover.mode !== (chairLab ? "carrying" : task === "idle" ? "out" : task === "gear" ? "going" : "working") && n++ < limit / DT) step(DT);
  return { t, mode: mover.mode };
}
const j = (o, n) => { o.root.computeWorldMatrix(true); for (const k of Object.values(o.joints)) k.computeWorldMatrix(true); const p = o.joints[n].getAbsolutePosition(); return [p.x, p.y, p.z]; };
const joints = () => {
  const out = { t, mode: mover.mode };
  for (const n of Object.keys(partner.joints)) out["P_" + n] = j(partner, n);
  for (const n of ["Head", "Hips", "Spine"]) out["T_" + n] = j(patient, n);
  return out;
};

const cam = new FreeCamera("cam", new Vector3(3, 1, 0), scene);
cam.minZ = 0.05; cam.maxZ = 100; cam.fov = 0.55;
scene.activeCamera = cam;
function view(name) {
  if (task === "idle") {   // from where the player stands, at eye height, and from the side
    const at = partner.joints.Spine.getAbsolutePosition(), eye = name === "side" ? [at.x + 2.6, 1.3, at.z] : [player.x, 1.62, player.z];
    cam.position.set(...eye); cam.setTarget(new Vector3(at.x, 1.15, at.z)); cam.fov = 0.7; scene.render(); return;
  }
  if (chairLab) {   // side: along the flight from the right; front: from the foot of the flight looking up; top: over it
    const r = carryNow().root, side = name === "front" ? [0.5, r.y + 0.6, r.z + 3.2] : name === "top" ? [0.01, r.y + 4.5, r.z] : [-4, r.y + 0.35, r.z];
    cam.position.set(...side); cam.setTarget(new Vector3(0, r.y + 0.35, r.z)); cam.fov = 0.6; scene.render(); return;
  }
  if (task === "gear") {   // from the carrying side, level with them, following along the walk
    const at = partner.joints.Spine.getAbsolutePosition();
    cam.position.set(at.x + 3.4, 1.0, at.z); cam.setTarget(new Vector3(at.x, 0.85, at.z)); cam.fov = 0.55; scene.render(); return;
  }
  const pj = partner.joints.Spine.getAbsolutePosition(), at = new Vector3(0, 0.4, 0.15);
  const side = Math.sign(pj.x) || 1;
  const eye = { side: [3.6 * side * 0, 0.65, 3.4], end: [0, 0.65, -3.4], out: [3.2 * side, 0.7, 0.15], top: [0.01, 4.2, 0.15], head: [side * 1.7, 1.6, 2.4] }[name] ?? [0, 0.65, 3.4];
  cam.position.set(eye[0], eye[1], eye[2]);
  cam.setTarget(name === "top" ? new Vector3(0, 0, 0.15) : at);
  cam.fov = name === "top" ? 0.7 : 0.5;
  scene.render();
}
view(q.get("view") ?? "side");
engine.runRenderLoop(() => scene.render());
window.__work = { chairLab, chair, chairView, monitor, step, settle, joints, view, setPlayer: (x, z) => { player.x = x; player.z = z; }, setSpeaking: (v) => { speaking = v; }, get t() { return t; }, scene, partner, patient, mover };
window.__workReady = true;
