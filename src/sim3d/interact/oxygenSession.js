// oxygenSession.js: oxygen, with the player's own hands. The cylinder and its regulator are in
// one hand and the device in the other. F opens and closes the cylinder valve, Q and E step the
// flow dial through its detents, C swaps the regulator onto another cylinder, the mouse carries the
// device to the face and the left button settles it there, and Escape leaves it on and steps back.
//
// Nothing prints a target flow and nothing says the reservoir needs filling first. What the player
// has instead is what is really in front of them: the gauge needle falling as the cylinder empties,
// the hiss when the valve opens, a reservoir bag that visibly collapses on every breath when the
// flow is too low for it, and the patient.
//
// The cylinder belongs to the call, not to one visit to this screen, so the session is made once
// and keeps stepping after the player walks away: a mask stays on a face. So does the rest of the
// supply: a spare cylinder in the bag and the onboard one in the ambulance, which is only there to
// change to once the patient is in the back of it (oxygen.js's own createOxygenSupply).
import { Vector3, FreeCamera, MeshBuilder, StandardMaterial, Color3 } from "@babylonjs/core";
import {
  O2_DEVICES, FLOW_STEPS, FULL_PSI, RESIDUAL_PSI, createOxygenSupply, startChange, stepSupply, supplyFlow, available, createReservoir,
  stepReservoir, reservoirBreath, freshFraction, delivery, flowing, turnFlow,
} from "./oxygen.js";
import { HAND_POSES } from "../people/handPoses.js";
import { mixPose } from "../people/handsOn.js";

const V = (x, y, z) => new Vector3(x, y, z);
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
// Inspiration is the first 40% of the breath cycle, the same split patientRuntime.js publishes.
const INSP_FRACTION = 0.4;
// Within this of the face the elastic goes behind the head and it is on. Feel setting.
const ON_FACE_M = 0.03;

export function createOxygenSession({ scene, canvas, patient, handsOn, runtime, sceneUi, signal, onSpent,
  cylinderKind = "D", spareKinds = ["D"], onboardKind = "M", aboard = () => false } = {}) {
  const unpacked = new Set();
  const cam = new FreeCamera("o2Head", V(0, 1, 0), scene);
  cam.minZ = 0.02; cam.fov = 0.95;

  // The cylinder on the regulator, the spare in the bag, and the onboard cylinder in the ambulance.
  const supply = createOxygenSupply({ portable: cylinderKind, spares: spareKinds, onboard: onboardKind });
  const cyl = supply.inUse;
  cyl.step = FLOW_STEPS.indexOf(15);
  let device = null;            // key of O2_DEVICES, once one has been chosen
  let res = createReservoir(0);
  let onFace = false, live = false, before = null, locked = false;
  let x = 0.06, y = -0.05, lastPhase = 0, lastFio2 = -1, lastRe = -1;
  const keys = new Set();

  // The props: a cylinder with a regulator and a gauge, a mask with a bag, a cannula.
  const made = [], mats = [];
  const mat = (hex, alpha = 1) => { const m = new StandardMaterial("ox", scene); m.diffuseColor = Color3.FromHexString(hex); m.specularColor = new Color3(0.25, 0.25, 0.25); m.alpha = alpha; mats.push(m); return m; };
  const green = mat("#1E6F4A"), steel = mat("#9AA3A8"), shell = mat("#D7E3E8", 0.55), tubing = mat("#CFD8DC"), bagMat = mat("#DDE7EA", 0.7);
  const group = (n) => { const g = MeshBuilder.CreateBox(n, { size: 0.001 }, scene); g.isVisible = false; g.isPickable = false; made.push(g); return g; };
  const part = (mesh, material, parent, px = 0, py = 0, pz = 0, rx = 0) => { mesh.material = material; mesh.parent = parent; mesh.position.set(px, py, pz); mesh.rotation.x = rx; mesh.isPickable = false; made.push(mesh); return mesh; };
  const tube = (h, d) => MeshBuilder.CreateCylinder("ox", { height: h, diameter: d, tessellation: 16 }, scene);

  // Cylinder: a D is about 43 cm tall and 11 cm across.
  const tank = group("ox_tank");
  part(tube(0.43, 0.11), green, tank);
  part(tube(0.05, 0.03), steel, tank, 0, 0.235, 0);
  const gauge = part(MeshBuilder.CreateCylinder("ox", { height: 0.008, diameter: 0.055, tessellation: 20 }, scene), steel, tank, 0.045, 0.245, 0);
  gauge.rotation.z = Math.PI / 2;
  const needle = part(MeshBuilder.CreateBox("ox", { width: 0.002, height: 0.022, depth: 0.002 }, scene), mat("#B3261E"), gauge, 0, 0.006, 0.011);
  const knob = part(MeshBuilder.CreateCylinder("ox", { height: 0.016, diameter: 0.034, tessellation: 14 }, scene), steel, tank, -0.04, 0.235, 0);
  knob.rotation.z = Math.PI / 2;

  // Mask: a cone with a cushion, and a reservoir bag hanging below it.
  const maskNode = group("ox_mask");
  part(MeshBuilder.CreateCylinder("ox", { height: 0.05, diameterTop: 0.05, diameterBottom: 0.1, tessellation: 18 }, scene), shell, maskNode, 0, 0, 0.022, Math.PI / 2);
  const bag = part(MeshBuilder.CreateSphere("ox", { diameter: 0.1, segments: 10 }, scene), bagMat, maskNode, 0, -0.085, 0.01);
  bag.scaling.set(0.8, 1.5, 0.8);
  part(tube(0.5, 0.008), tubing, maskNode, 0, -0.17, -0.02, Math.PI / 2.2);

  // Cannula: two short prongs on a loop of tubing.
  const cannulaNode = group("ox_cannula");
  for (const sx of [-1, 1]) part(tube(0.012, 0.005), tubing, cannulaNode, sx * 0.008, 0.008, 0.004);
  part(tube(0.05, 0.006), tubing, cannulaNode, 0, 0, 0, Math.PI / 2);
  part(tube(0.4, 0.007), tubing, cannulaNode, 0, -0.1, -0.03, Math.PI / 2.4);
  for (const g of [tank, maskNode, cannulaNode]) g.setEnabled(false);

  let audio = null, noise = null, flowSrc = null, flowGain = null;
  function flowNoise(on, gain) {
    try {
      audio ??= new AudioContext();
      if (on && !flowSrc) {
        noise ??= (() => { const b = audio.createBuffer(1, audio.sampleRate, audio.sampleRate); const d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return b; })();
        flowSrc = audio.createBufferSource(); flowGain = audio.createGain();
        const f = audio.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = 4200; f.Q.value = 0.7;
        flowSrc.buffer = noise; flowSrc.loop = true; flowGain.gain.value = 0;
        flowSrc.connect(f).connect(flowGain).connect(audio.destination); flowSrc.start();
      }
      if (flowGain) flowGain.gain.value = on ? gain : 0;
    } catch { /* no audio device */ }
  }

  function face() {
    const head = patient.joints.Head; head.computeWorldMatrix(true);
    const m = head.getWorldMatrix();
    const at = (a, b, c) => Vector3.TransformCoordinates(V(a, b, c), m);
    const dir = (a, b, c) => Vector3.TransformNormal(V(a, b, c), m).normalize();
    const f = patient.face ?? { nose: [0, 0.034, 0.104], mouth: [0, 0, 0.1] };
    return { mouth: at(...f.mouth), nose: at(...f.nose), up: dir(0, 1, 0), out: dir(0, 0, 1), side: dir(1, 0, 0) };
  }

  const props = () => (device === "cannula" ? cannulaNode : maskNode);

  /** The device and the cylinder follow the face. */
  function seat(node, at, f) {
    node.position.copyFrom(at);
    node.rotationQuaternion = null;
    node.rotation = Vector3.RotationFromAxis(Vector3.Cross(f.up, f.out).normalize(), f.up, f.out);
  }

  /** The partner's job: valve open, dial set, the bag filled, then on the face. */
  function place(which, lpm) {
    if (device && device !== which) { props().setParent(null); props().setEnabled(false); }
    device = which;
    res = createReservoir(O2_DEVICES[device].reservoirL);
    res.level = res.capacityL;
    const c = supply.inUse;
    c.open = true;
    turnFlow(c, FLOW_STEPS.indexOf(lpm) - c.step);
    onFace = true; x = 0; y = 0; lastFio2 = -1; lastRe = -1;
    const node = props(), f = face();
    node.setParent(null);
    node.setEnabled(true);
    seat(node, (device === "cannula" ? f.nose : f.mouth).add(f.out.scale(0.004)), f);
    node.setParent(patient.joints.Head);
    sceneUi.oxygenPlaced?.({ device, flowLpm: c.flowLpm, by: "partner" });
  }

  function start(which) {
    if (live) return;
    if (which && which !== device) {
      if (device) { props().setParent(null); props().setEnabled(false); }
      device = which;
      res = createReservoir(O2_DEVICES[device].reservoirL);
      if (!unpacked.has(which)) { unpacked.add(which); onSpent?.("wrapper"); } // the mask or cannula out of its bag
      onFace = false;
      x = 0.06; y = -0.05;
    }
    if (!device) return;
    live = true;
    tank.setEnabled(true); props().setEnabled(true);
    props().setParent(null); // loose in the hand again while the hands are on it
    before = scene.activeCamera;
    const f = face();
    cam.position = f.mouth.add(f.up.scale(0.4)).add(f.out.scale(0.5));
    cam.upVector = f.out;
    cam.setTarget(f.mouth);
    scene.activeCamera = cam;
    canvas.requestPointerLock?.()?.catch?.(() => {});
  }

  function end() {
    if (!live) return;
    live = false;
    tank.setEnabled(false);
    // The device stays where it was left: on the face, or back in the bag. On the face it goes
    // where the head goes (rolled, loaded, driven).
    if (onFace) props().setParent(patient.joints.Head);
    props().setEnabled(onFace);
    scene.activeCamera = before;
    if (document.pointerLockElement === canvas) document.exitPointerLock();
    locked = false;
    handsOn.hold(null);
    flowNoise(false, 0);
  }

  /** The ring's "take it off". */
  function takeOff() {
    onFace = false;
    props().setParent(null);
    props().setEnabled(false);
    res = createReservoir(device ? O2_DEVICES[device].reservoirL : 0);
    lastFio2 = -1; lastRe = -1;
    const id = runtime.oxygenOff();
    return id;
  }

  // Key releases pass on: a key held or let go during the close-up must still come up for the feet, the
  // free look and the microphone.
  const listen = (type, fn) => addEventListener(type, (e) => { if (!live) return; if (type !== "keyup") e.stopImmediatePropagation(); e.preventDefault(); fn(e); }, { capture: true, signal });
  listen("mousemove", (e) => {
    if (onFace) return;
    x = clamp(x + e.movementX * 0.00025, -0.14, 0.14);
    y = clamp(y - e.movementY * 0.00025, -0.14, 0.14);
  });
  listen("mousedown", (e) => {
    if (e.button !== 0) { end(); return; }
    // Pressed against the face: the elastic goes behind the head.
    if (!onFace && Math.hypot(x, y) <= ON_FACE_M) {
      onFace = true; x = 0; y = 0;
      sceneUi.oxygenPlaced?.({ device, flowLpm: flowing(cyl) });
    } else if (onFace) sceneUi.oxygenRemoved?.({ device, id: takeOff() });
  });
  listen("contextmenu", () => {});
  listen("click", () => { if (document.pointerLockElement !== canvas) canvas.requestPointerLock?.()?.catch?.(() => {}); });
  listen("keydown", (e) => {
    if (e.code === "Escape") { end(); return; }
    if (e.code === "KeyF" && !e.repeat) supply.inUse.open = !supply.inUse.open;
    // Change the cylinder. The onboard one is only there once the patient is in the back.
    if (e.code === "KeyC" && !e.repeat) startChange(supply, null, { aboard: !!aboard() });
    if (e.code === "KeyQ" && !e.repeat) turnFlow(supply.inUse, -1);
    if (e.code === "KeyE" && !e.repeat) turnFlow(supply.inUse, 1);
    keys.add(e.code);
  });
  listen("keyup", (e) => keys.delete(e.code));
  addEventListener("pointerlockchange", () => {
    if (document.pointerLockElement === canvas) locked = true; else if (live && locked) end();
  }, { signal });

  /**
   * Runs every tick whether or not the player is looking at it: the cylinder empties and the
   * reservoir fills or collapses for as long as the device is on the face.
   */
  function update(dt) {
    if (!device) return;
    const flow = stepSupply(supply, dt);
    const v = runtime.vitals ?? {};
    const rr = Math.max(0, v.rr ?? 0), vt = Math.max(0, v.tv ?? 0);
    const phase = runtime.pres?.breathPhase ?? 0;
    // How fast the patient is pulling right now. Nothing is drawn through a device that is not on
    // the face, which is exactly why a reservoir fills while it is held off it.
    const inspiring = onFace && rr > 0 && phase < INSP_FRACTION;
    const drawLps = inspiring ? (vt * rr) / (60 * INSP_FRACTION) : 0;
    stepReservoir(res, dt, { flowLpm: flow, drawLps });
    if (phase < lastPhase || (lastPhase < INSP_FRACTION && phase >= INSP_FRACTION)) reservoirBreath(res);
    lastPhase = phase;

    if (onFace) {
      const d = delivery(device, flow, { fresh: freshFraction(res) });
      // Only tell the engine when something changed, so the dose record is not rewritten every
      // tick for nothing. The engine's own onset ramp keeps running either way.
      if (Math.abs(d.fio2 - lastFio2) > 0.005 || Math.abs(d.rebreathedL - lastRe) > 0.002) {
        lastFio2 = d.fio2; lastRe = d.rebreathedL;
        runtime.oxygenOn(O2_DEVICES[device].proc, d.fio2, d.rebreathedL);
      }
    }

    // What it looks like. The gauge needle sweeps 240 degrees over the cylinder's range, and the
    // bag deflates as it empties.
    const frac = clamp(supply.inUse.psi / FULL_PSI, 0, 1);
    needle.parent.rotation.y = (-120 + 240 * frac) * Math.PI / 180;
    if (res.capacityL > 0) {
      const fill = clamp(res.level / res.capacityL, 0, 1);
      bag.scaling.set(0.35 + 0.45 * fill, 0.6 + 0.9 * fill, 0.35 + 0.45 * fill);
    }
    flowNoise(live && flow > 0, 0.012 + 0.0016 * flow);
    if (!live) return;

    const f = face();
    const fwd = cam.getForwardRay(1).direction;
    const right = Vector3.Cross(cam.upVector, fwd).normalize();
    const top = Vector3.Cross(fwd, right).normalize();
    const anchor = device === "cannula" ? f.nose : f.mouth;
    const lift = onFace ? 0.004 : 0.06;
    const at = anchor.add(right.scale(x)).add(top.scale(y)).add(f.out.scale(lift));
    const node = props();
    node.setEnabled(true);
    seat(node, at, f);
    // The cylinder stands beside the patient's head, within reach of the hand on the dial.
    tank.position.copyFrom(f.mouth.add(right.scale(-0.3)).add(top.scale(-0.26)).add(f.out.scale(-0.1)));
    tank.rotationQuaternion = null;
    tank.rotation = Vector3.RotationFromAxis(Vector3.Cross(f.up, f.out).normalize(), f.out, f.up.scale(-1));

    handsOn.hold({
      R: onFace ? at.add(f.out.scale(0.05)) : at.add(f.out.scale(0.06)),
      pose: mixPose(HAND_POSES.open, HAND_POSES.wrap, onFace ? 0.3 : 0.8), grip: onFace ? 0.3 : 0.8,
      L: tank.position.add(top.scale(0.22)).add(right.scale(0.05)), poseL: "pinch",
    });
  }

  return {
    start, end, update, takeOff, place,
    get active() { return live; },
    get device() { return device; },
    get onFace() { return onFace; },
    /** For checks and the record: the cylinder, the dial and what the device is delivering. */
    get cylinder() {
      const c = supply.inUse;
      return { kind: c.kind, psi: c.psi, open: c.open, flowLpm: supplyFlow(supply), residual: RESIDUAL_PSI,
        changing: supply.changing, changes: supply.changes, spares: available(supply, { aboard: !!aboard() }).length };
    },
    /** For checks only: the cylinders the crew has. */
    get supply() { return supply; },
    get reservoir() { return { level: res.level, capacityL: res.capacityL, fresh: freshFraction(res) }; },
    get delivering() { return device && onFace ? delivery(device, flowing(cyl), { fresh: freshFraction(res) }) : null; },
    dispose() {
      end();
      try { flowSrc?.stop(); } catch { /* already stopped */ }
      for (const n of made) n.dispose(); for (const m of mats) m.dispose();
      cam.dispose(); audio?.close();
    },
  };
}
