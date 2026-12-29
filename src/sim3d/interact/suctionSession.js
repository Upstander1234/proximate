// suctionSession.js: suctioning the mouth, with the player's own hands. They kneel at the crown
// and look down the face. The mouse aims the rigid catheter at the mouth; holding the left button
// grips it, and with it held the mouse pushes the catheter in and draws it back out. Space is the
// thumb on the suction port. Q and E turn the vacuum dial. Escape or the right button puts the
// catheter down.
//
// Nothing tells the player how deep is too deep, how long is too long, or which way to be
// suctioning. What they get instead is the real thing: the motor, the gurgle of fluid actually
// coming up the tube, the chest, and a patient whose rate can fall while a catheter sits at the
// back of their throat.
import { onKeysLost } from "../player/keyGuard.js";
import { Vector3, FreeCamera, MeshBuilder, StandardMaterial, Color3 } from "@babylonjs/core";
import { createMoves } from "./moves.js";
import {
  YANKAUER, DEPTH_PER_PIXEL, TRAVEL_FACTOR, VACUUM_MAX_MMHG, VACUUM_WINDOW,
  pass, liveStimulus,
} from "./suction.js";
import { COMMISSURE_DX, JAW_ANGLE } from "./adjuncts.js";
import { HAND_POSES } from "../people/handPoses.js";
import { mixPose } from "../people/handsOn.js";

const V = (x, y, z) => new Vector3(x, y, z);
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
// Degrees of dial a second while the key is held, in mmHg. Feel setting.
const DIAL_PER_S = 90;
// Where the unit is left set between calls: the middle of the adult window. Real units are left
// where the last crew left them, which is why this is a starting point and not a target.
const DIAL_START = 120;

/**
 * runtime: the call's patient runtime (patientRuntime.js) for the stimulation and the pass.
 * sceneUi: the overlay, which owns the record and the wording.
 */
export function createSuctionSession({ scene, canvas, patient, handsOn, runtime, sceneUi, signal, onSpent }) {
  let unpacked = false;
  const cam = new FreeCamera("suctionHead", V(0, 1, 0), scene);
  cam.minZ = 0.02; cam.fov = 0.9;

  // A rigid tip: a tube with a bend and a thumb port, our own shape, in meters.
  const made = [], mats = [];
  const mat = (hex) => { const m = new StandardMaterial("sx", scene); m.diffuseColor = Color3.FromHexString(hex); m.specularColor = new Color3(0.2, 0.2, 0.2); mats.push(m); return m; };
  const clear = mat("#D8E4E8"), grey = mat("#3A4248");
  const node = MeshBuilder.CreateBox("sx_root", { size: 0.001 }, scene); node.isVisible = false; made.push(node);
  const part = (mesh, material, x, y, z, rx = 0) => { mesh.material = material; mesh.parent = node; mesh.position.set(x, y, z); mesh.rotation.x = rx; mesh.isPickable = false; made.push(mesh); return mesh; };
  const tube = (h, d) => MeshBuilder.CreateCylinder("sx", { height: h, diameter: d, tessellation: 14 }, scene);
  // The working end runs along -Z from the origin (the lips), the handle back out along +Z.
  part(tube(0.085, 0.009), clear, 0, 0.004, -0.042, Math.PI / 2);
  part(MeshBuilder.CreateSphere("sx", { diameter: 0.012, segments: 10 }, scene), clear, 0, 0.004, -0.086);
  part(tube(0.06, 0.011), clear, 0, 0.022, 0.012, Math.PI / 3);
  part(tube(0.07, 0.013), grey, 0, 0.048, 0.055, Math.PI / 2.4);
  const port = part(MeshBuilder.CreateCylinder("sx", { height: 0.004, diameter: 0.009, tessellation: 12 }, scene), grey, 0, 0.062, 0.04);
  node.setEnabled(false);

  let moves = null, live = false, before = null, locked = false, lastT = 0;
  let depth = 0, maxDepth = 0, thumb = false, dial = DIAL_START, since = 0;
  let inS = 0, outS = 0, running = false, lastReport = null;
  const keys = new Set();

  let audio = null, noise = null, motor = null, motorGain = null;
  function startMotor() {
    try {
      audio ??= new AudioContext();
      if (motor) return;
      // The pump: a low buzz that is there whenever the unit is on.
      motor = audio.createOscillator(); motorGain = audio.createGain();
      motor.type = "sawtooth"; motor.frequency.value = 96;
      const f = audio.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 420;
      motorGain.gain.value = 0;
      motor.connect(f).connect(motorGain).connect(audio.destination);
      motor.start();
    } catch { /* no audio device */ }
  }
  function gurgle(seconds, gain) {
    try {
      audio ??= new AudioContext();
      noise ??= (() => { const b = audio.createBuffer(1, audio.sampleRate, audio.sampleRate); const d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return b; })();
      const src = audio.createBufferSource(), f = audio.createBiquadFilter(), g = audio.createGain(), t = audio.currentTime;
      src.buffer = noise; f.type = "bandpass"; f.frequency.value = 700; f.Q.value = 1.4;
      g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
      src.connect(f).connect(g).connect(audio.destination); src.start(t, Math.random() * 0.5, seconds);
    } catch { /* no audio device */ }
  }

  /** The face, and this patient's own catheter limit: corner of the mouth to the angle of the jaw. */
  function face() {
    const head = patient.joints.Head; head.computeWorldMatrix(true);
    const m = head.getWorldMatrix();
    const at = (x, y, z) => Vector3.TransformCoordinates(V(x, y, z), m);
    const dir = (x, y, z) => Vector3.TransformNormal(V(x, y, z), m).normalize();
    const f = patient.face ?? { nose: [0, 0.034, 0.104], mouth: [0, 0, 0.1] };
    const mouth = at(...f.mouth);
    const commissure = at(f.mouth[0] + COMMISSURE_DX, f.mouth[1], f.mouth[2] - 0.007);
    return { mouth, up: dir(0, 1, 0), out: dir(0, 0, 1), limitMm: Vector3.Distance(commissure, at(...JAW_ANGLE)) * 1000 };
  }

  const depthMm = () => depth * face().limitMm * TRAVEL_FACTOR;

  function start() {
    if (live) return;
    live = true; since = 0; keys.clear();
    moves = createMoves(YANKAUER);
    if (!unpacked) { unpacked = true; onSpent?.("wrapper"); } // one catheter to a patient
    depth = 0; maxDepth = 0; thumb = false; inS = 0; outS = 0; running = false; lastReport = null;
    node.setEnabled(true);
    startMotor();
    before = scene.activeCamera;
    const f = face();
    cam.position = f.mouth.add(f.up.scale(0.44)).add(f.out.scale(0.34));
    cam.upVector = f.out;
    cam.setTarget(f.mouth.add(f.up.scale(-0.03)));
    scene.activeCamera = cam;
    canvas.requestPointerLock?.()?.catch?.(() => {});
  }

  /** Finish whatever pass is in progress and hand the result to the patient. */
  function finishPass() {
    if (!running) return null;
    running = false;
    const f = face();
    const r = pass({ depthMm: maxDepth * f.limitMm * TRAVEL_FACTOR, maxDepthMm: f.limitMm,
      onWaySeconds: inS, outSeconds: outS, vacuumMmHg: dial, who: "adult" });
    inS = 0; outS = 0; maxDepth = 0;
    runtime.suctionPass(r);
    lastReport = r;
    sceneUi.suctioned?.(r);
    return r;
  }

  function end() {
    if (!live) return;
    finishPass();
    runtime.suctionStimulus(0);
    live = false;
    moves.grip(false);
    node.setEnabled(false);
    if (motorGain) motorGain.gain.value = 0;
    scene.activeCamera = before;
    if (document.pointerLockElement === canvas) document.exitPointerLock();
    locked = false;
    handsOn.hold(null);
    sceneUi.suctionOff?.();
  }

  // Key releases pass on: a key held or let go during the close-up must still come up for the feet, the
  // free look and the microphone.
  const listen = (type, fn) => addEventListener(type, (e) => { if (!live) return; if (type !== "keyup") e.stopImmediatePropagation(); e.preventDefault(); fn(e); }, { capture: true, signal });
  listen("mousemove", (e) => {
    const dt = Math.max(1 / 240, (e.timeStamp - (lastT || e.timeStamp - 16)) / 1000);
    lastT = e.timeStamp;
    if (moves.state.grip) {
      // Gripped: the mouse drives the catheter in and out. Up the screen, with the camera looking
      // down the face, is further in.
      moves.drag(e.movementX, 0, dt);
      depth = clamp(depth - e.movementY * DEPTH_PER_PIXEL, 0, 1);
    } else moves.drag(e.movementX, e.movementY, dt);
  });
  listen("mousedown", (e) => { if (e.button === 0) moves.grip(true); else end(); });
  listen("mouseup", (e) => { if (e.button === 0) moves.grip(false); });
  listen("contextmenu", () => {});
  listen("click", () => { if (document.pointerLockElement !== canvas) canvas.requestPointerLock?.()?.catch?.(() => {}); });
  listen("keydown", (e) => {
    if (e.code === "Escape") { end(); return; }
    if (e.code === "Space") thumb = true;
    keys.add(e.code);
  });
  listen("keyup", (e) => { if (e.code === "Space") thumb = false; keys.delete(e.code); });
  onKeysLost(() => { keys.clear(); thumb = false; }, { signal });
  addEventListener("pointerlockchange", () => {
    if (document.pointerLockElement === canvas) locked = true; else if (live && locked) end();
  }, { signal });

  function update(dt) {
    if (!live) return;
    since += dt;
    if (keys.has("KeyQ")) dial = clamp(dial - DIAL_PER_S * dt, 0, VACUUM_MAX_MMHG);
    if (keys.has("KeyE")) dial = clamp(dial + DIAL_PER_S * dt, 0, VACUUM_MAX_MMHG);
    const prev = depth;
    moves.tick(dt);
    // moves.js pulls the tip out if the hand goes well away from the mouth; follow it.
    if (moves.state.depth === 0 && depth > 0) depth = 0;
    moves.state.depth = depth;

    const f = face();
    const inAirway = depth > 0.05;
    if (inAirway) {
      if (!running) running = true;
      maxDepth = Math.max(maxDepth, depth);
      if (thumb) { if (depth > prev + 1e-6) inS += dt; else if (depth < prev - 1e-6) outS += dt; }
      // The reflex is the engine's: it decides what this patient can do about a tip down there.
      runtime.suctionStimulus(liveStimulus({ depthMm: depthMm(), maxDepthMm: f.limitMm, inAirway: true }));
    } else {
      runtime.suctionStimulus(0);
      if (running) finishPass();
    }
    // The motor runs the whole time; the gurgle is fluid actually moving, so it needs the thumb
    // on the port, usable vacuum, and something down there to move.
    const fluid = runtime.patient?.airwayFluid ?? 0;
    if (motorGain) motorGain.gain.value = 0.035 + (thumb && dial > 20 ? 0.03 : 0);
    const working = thumb && dial >= (VACUUM_WINDOW.adult[0] * 0.5) && inAirway && fluid > 0.02;
    if (working && since - (update._last ?? -1) > 0.3) { update._last = since; gurgle(0.3, 0.05 + 0.08 * Math.min(1, fluid)); }

    // The catheter: origin at the lips, the working end along -Z, carried by the mouse and run in
    // and out along the face.
    const fwd = cam.getForwardRay(1).direction;
    const right = Vector3.Cross(cam.upVector, fwd).normalize();
    const top = Vector3.Cross(fwd, right).normalize();
    const s = moves.state;
    const travelM = (f.limitMm * TRAVEL_FACTOR) / 1000;
    const at = f.mouth.add(right.scale(s.x)).add(top.scale(s.y)).add(f.out.scale((1 - depth) * travelM));
    node.position.copyFrom(at);
    node.rotationQuaternion = null;
    const z = f.out, y = f.up, x = Vector3.Cross(y, z).normalize();
    node.rotation = Vector3.RotationFromAxis(x, y, z);
    port.scaling.y = thumb ? 0.3 : 1;

    const hold = at.add(f.out.scale(0.07)).add(f.up.scale(0.05));
    handsOn.hold({
      R: hold, pose: mixPose(HAND_POSES.wrap, HAND_POSES.bagSqueeze, thumb ? 0.5 : 0), grip: 1,
      L: f.mouth.add(f.up.scale(-0.02)).add(right.scale(-0.06)).add(f.out.scale(0.02)), poseL: "cradle",
    });
  }

  return {
    start, end, update,
    get active() { return live; },
    /** For checks and the scene: the dial, how deep it is, and the last pass. */
    get vacuum() { return dial; },
    get depth() { return depth; },
    get report() { return lastReport; },
    get moves() { return moves; },
    dispose() {
      end();
      try { motor?.stop(); } catch { /* already stopped */ }
      for (const n of made) n.dispose(); for (const m of mats) m.dispose();
      cam.dispose(); audio?.close();
    },
  };
}
