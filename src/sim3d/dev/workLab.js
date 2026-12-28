// workLab.js: dev page for looking at the partner's body at work on a patient (/sim3d-work.html), with
// the real partner mover and the real hand places (handsOn.js taskHands) on a flat floor, stepped at a
// fixed 1/60 s so a screenshot is the same every time. No game, no walls, no wall clock.
//   ?task=cpr   &view=side|end|out|top   (the camera)   &player=x,z  (where the player stands: the partner kneels on the other side)
// window.__work: { step(seconds), settle(), joints(), view(name), snap() }, and __workReady once loaded.
import { Engine, Scene, FreeCamera, Vector3, Color4, HemisphericLight, DirectionalLight, MeshBuilder } from "@babylonjs/core";
import { spawnPerson, EMS_UNIFORM } from "../people/person.js";
import { createPartnerMover } from "../people/partnerMover.js";
import { bodySites, taskHands } from "../people/handsOn.js";

const q = new URLSearchParams(location.search);
const canvas = document.getElementById("c");
const engine = new Engine(canvas, true, { preserveDrawingBuffer: true }, true);
const scene = new Scene(engine);
scene.clearColor = new Color4(0.36, 0.38, 0.4, 1);
const hemi = new HemisphericLight("h", new Vector3(0.2, 1, 0.3), scene); hemi.intensity = 0.9;
const sun = new DirectionalLight("s", new Vector3(-0.4, -0.7, -0.6), scene); sun.intensity = 0.8;
const floor = MeshBuilder.CreateBox("floor", { width: 40, depth: 40, height: 0.2 }, scene);
floor.position.y = -0.1; floor.checkCollisions = true;

const BODY_HALF = 0.09; // the same half trunk depth callStage.js lays the patient at
const task = q.get("task") ?? "cpr";
const patient = await spawnPerson(scene, { build: "a", model: "patient_m", skin: "#c68863", hair: "#2b1d14", eyes: "#3a2a1c", top: "#3F6FA8", bottom: "#1F2A40", shoes: "#16161A", hairStyle: "Hair_Short" }, { name: "patient" });
patient.setPose("stand");
patient.root.rotationQuaternion = null;
patient.root.position.set(0, BODY_HALF, 0);
patient.root.rotation.set(Math.PI / 2, 0, 0);   // face up, head toward +z
const partner = await spawnPerson(scene, { ...EMS_UNIFORM, build: "b", skin: "#EDC2A0", hair: "#5E4030", eyes: "#3A2A1C", hairStyle: "Hair_Pony" }, { name: "partner" });
partner.setPose("stand");
const mover = createPartnerMover({ person: partner, seat() { partner.root.position.set(4, 0, 4); }, door: () => new Vector3(1.8, 0, -2.2), ground: () => 0 });

const [px, pz] = (q.get("player") ?? "0.2,-3.5").split(",").map(Number);
const player = { x: px, z: pz };               // by default the player stands off at the patient's feet, out of the way
const along = new Vector3(0, 0, 1);            // patient's head direction
let t = 0, speaking = false;
const DT = 1 / 60;

function workNow() {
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
    mover.update(DT, { player, work: workNow(), speaking });
  }
  scene.render();
  return { t, mode: mover.mode, kneel: mover.kneeling };
}
/** Run until the partner has settled into the work. */
function settle(limit = 40) {
  let n = 0;
  while (mover.mode !== "working" && n++ < limit / DT) step(DT);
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
window.__work = { step, settle, joints, view, setSpeaking: (v) => { speaking = v; }, get t() { return t; }, scene, partner, patient, mover };
window.__workReady = true;
