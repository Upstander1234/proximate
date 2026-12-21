// adjunctSession.js: putting an oropharyngeal or nasopharyngeal airway in, with the player's own
// hands. They kneel at the crown and look down the face. The mouse carries the device over the
// mouth or the nose, the left button pushes it in, Q and E roll it in the fingers, W and S pitch
// the tip (which is what decides whether an NPA runs along the floor of the nose or into the
// turbinates), T holds a tongue depressor on the tongue, and Escape or the right button takes it
// back out. Nothing is drawn to aim at and nothing says what size to use: the device is in front
// of the face and the player can see both.
//
// The clinical rules are in adjuncts.js, the reflex is the engine's (physio/airwayAttempt.js), and
// what reaches the patient goes through the engine's own opa/npa procedures.
import { Vector3, FreeCamera } from "@babylonjs/core";
import { createMoves } from "./moves.js";
import { createOpa, createNpa } from "../equipment/airwayAdjuncts.js";
import {
  OPA_LEN_MM, NPA_LEN_MM, PALATE_DEPTH, SEAT_DEPTH, insertion,
  COMMISSURE_DX, JAW_ANGLE, TRAGUS, NOSTRIL,
} from "./adjuncts.js";
import { HAND_POSES } from "../people/handPoses.js";
import { mixPose } from "../people/handsOn.js";

const V = (x, y, z) => new Vector3(x, y, z);
const DEG = Math.PI / 180;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// How fast the device turns and pitches in the fingers while a key is held, in degrees a second.
// Feel settings, no anchor: fast enough to rotate through 180 in about a second and a half.
const ROLL_PER_S = 130, PITCH_PER_S = 55;
// Seconds of pushing against something that will not give before it counts as forcing it.
const FORCE_STALL_S = 1.5;

/** The seat move both devices use: carried to one opening and pushed in. */
const seatMove = (targets) => ({
  id: "insert", kind: "seat", metersPerPixel: 0.00022, range: 0.09, tolerance: 0.011,
  pushPerSecond: 0.55, seated: SEAT_DEPTH, yank: 3000, targets,
});
const RULES = {
  opa: { id: "opa_in", yank: 2600, start: [0.045, -0.05], moves: [seatMove([{ id: "mouth", x: 0, y: 0 }])] },
  npa: { id: "npa_in", yank: 2600, start: [0.04, -0.055], moves: [seatMove([{ id: "right", x: -0.009, y: 0 }, { id: "left", x: 0.009, y: 0 }])] },
};

/**
 * sceneUi: the call's overlay, which owns the record and the wording.
 * onResult: ({ kind, size, result, reflex }) once the device is in or has been taken back out.
 */
export function createAdjunctSession({ scene, canvas, patient, handsOn, sceneUi, signal }) {
  const cam = new FreeCamera("adjunctHead", V(0, 1, 0), scene);
  cam.minZ = 0.02; cam.fov = 0.9;
  const built = new Map();   // "opa:4" -> the model, built once and reused
  let moves = null, live = false, before = null, locked = false, kind = null, size = null;
  let roll = 0, pitch = 0, rollAtPalate = null, stall = 0, lastDepth = 0, depressor = false;
  let node = null, lastT = 0, placed = null;

  let audio = null, noise = null;
  function noiseBurst(seconds, gain, band) {
    try {
      audio ??= new AudioContext();
      noise ??= (() => { const b = audio.createBuffer(1, audio.sampleRate, audio.sampleRate); const d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return b; })();
      const src = audio.createBufferSource(), f = audio.createBiquadFilter(), g = audio.createGain(), t = audio.currentTime;
      src.buffer = noise; f.type = "bandpass"; f.frequency.value = band;
      g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
      src.connect(f).connect(g).connect(audio.destination); src.start(t, Math.random() * 0.5, seconds);
    } catch { /* no audio device */ }
  }

  /** The face in world space, plus this patient's own two measurements in millimeters. */
  function face() {
    const head = patient.joints.Head; head.computeWorldMatrix(true);
    const m = head.getWorldMatrix();
    const at = (x, y, z) => Vector3.TransformCoordinates(V(x, y, z), m);
    const dir = (x, y, z) => Vector3.TransformNormal(V(x, y, z), m).normalize();
    const f = patient.face ?? { nose: [0, 0.034, 0.104], mouth: [0, 0, 0.1] };
    const mouth = at(...f.mouth);
    const nose = at(...f.nose);
    const nostril = at(f.nose[0] + NOSTRIL[0], f.nose[1] + NOSTRIL[1], f.nose[2] + NOSTRIL[2]);
    const commissure = at(f.mouth[0] + COMMISSURE_DX, f.mouth[1], f.mouth[2] - 0.007);
    const mm = (a, b) => Vector3.Distance(a, b) * 1000;
    return {
      mouth, nose, nostril, side: dir(1, 0, 0), up: dir(0, 1, 0), out: dir(0, 0, 1),
      opaMm: mm(commissure, at(...JAW_ANGLE)),
      npaMm: mm(nostril, at(...TRAGUS)),
    };
  }

  const model = (k, n) => {
    const key = `${k}:${n}`;
    if (!built.has(key)) {
      const made = k === "opa" ? createOpa(scene, { size: n }) : createNpa(scene, { size: n });
      made.getChildMeshes().forEach((m) => { m.isPickable = false; });
      made.setEnabled(false);
      built.set(key, made);
    }
    return built.get(key);
  };

  /** The physical picture, for adjuncts.js. */
  function state() {
    const f = face();
    return {
      kind, lenMm: (kind === "opa" ? OPA_LEN_MM : NPA_LEN_MM)[size],
      measureMm: kind === "opa" ? f.opaMm : f.npaMm,
      depth: moves?.state.depth ?? 0, roll, rollAtPalate, pitch,
      // An NPA out of the airway bag is lubricated as it comes: the kit carries the jelly with it.
      // A dry insertion would need a player who went looking for one without it, which the kit
      // cannot currently express, so this is 1 and the dry case is rules-only for now.
      lubricated: 1,
      peakForce: clamp(stall / FORCE_STALL_S, 0, 1),
      depressor, child: false,
    };
  }

  function start(which, n) {
    if (live) return;
    kind = which; size = n;
    moves = createMoves(RULES[kind]);
    roll = kind === "opa" ? 180 : 0;   // an OPA comes out of the bag the way it goes in: inverted
    pitch = 0; rollAtPalate = null; stall = 0; lastDepth = 0; depressor = false; placed = null;
    live = true;
    node = model(kind, size);
    node.setEnabled(true);
    before = scene.activeCamera;
    const f = face();
    cam.position = f.mouth.add(f.up.scale(0.44)).add(f.out.scale(0.34));
    cam.upVector = f.out;
    cam.setTarget(f.mouth.add(f.up.scale(-0.03)));
    scene.activeCamera = cam;
    canvas.requestPointerLock?.()?.catch?.(() => {});
  }

  /** Let go of it. If it seated, it stays in the patient; if not, it comes away. */
  function end() {
    if (!live) return;
    live = false;
    moves.grip(false);
    const result = insertion(state());
    node?.setEnabled(false);
    scene.activeCamera = before;
    if (document.pointerLockElement === canvas) document.exitPointerLock();
    locked = false;
    handsOn.hold(null);
    const was = kind;
    placed = result.seated ? { kind: was, size, result } : null;
    sceneUi.adjunctPlaced?.({ kind: was, size, result });
    if (result.gagStimulus > 0 || result.traumaFluid > 0) noiseBurst(0.2, 0.1, 1400);
    return result;
  }

  /** Pull out whatever is in there (the ring's own "take it out"). */
  function remove() {
    const had = placed;
    placed = null;
    return had;
  }

  // Captured first, so walking, the ring and the pause menu do not also act on these.
  const keys = new Set();
  const listen = (type, fn) => addEventListener(type, (e) => { if (!live) return; e.stopImmediatePropagation(); e.preventDefault(); fn(e); }, { capture: true, signal });
  listen("mousemove", (e) => { moves.drag(e.movementX, e.movementY, Math.max(1 / 240, (e.timeStamp - (lastT || e.timeStamp - 16)) / 1000)); lastT = e.timeStamp; });
  listen("mousedown", (e) => { if (e.button === 0) moves.grip(true); else end(); });
  listen("mouseup", (e) => { if (e.button === 0) moves.grip(false); });
  listen("contextmenu", () => {});
  listen("click", () => { if (document.pointerLockElement !== canvas) canvas.requestPointerLock?.()?.catch?.(() => {}); });
  listen("keydown", (e) => {
    if (e.code === "Escape") { end(); return; }
    if (e.code === "KeyT" && !e.repeat) depressor = !depressor;
    keys.add(e.code);
  });
  listen("keyup", (e) => keys.delete(e.code));
  addEventListener("blur", () => keys.clear(), { signal });
  addEventListener("pointerlockchange", () => {
    if (document.pointerLockElement === canvas) locked = true; else if (live && locked) end();
  }, { signal });

  function update(dt) {
    if (!live) return;
    const s = moves.state;
    if (keys.has("KeyQ")) roll = (roll - ROLL_PER_S * dt + 360) % 360;
    if (keys.has("KeyE")) roll = (roll + ROLL_PER_S * dt) % 360;
    if (keys.has("KeyW")) pitch = clamp(pitch + PITCH_PER_S * dt, -40, 60);
    if (keys.has("KeyS")) pitch = clamp(pitch - PITCH_PER_S * dt, -40, 60);
    moves.tick(dt);
    // Forcing it: the button held while the device is not going anywhere.
    if (s.grip && s.depth <= lastDepth + 1e-6 && s.depth < 1) stall += dt; else stall = Math.max(0, stall - dt * 0.5);
    if (rollAtPalate == null && s.depth >= PALATE_DEPTH) rollAtPalate = roll;
    lastDepth = s.depth;

    const f = face();
    const mouthSide = kind === "opa";
    const anchor = mouthSide ? f.mouth : f.nostril;
    const lenM = ((mouthSide ? OPA_LEN_MM : NPA_LEN_MM)[size] ?? 100) / 1000;
    // The screen's right and top laid on the face carry the offset the mouse makes.
    const fwd = cam.getForwardRay(1).direction;
    const right = Vector3.Cross(cam.upVector, fwd).normalize();
    const top = Vector3.Cross(fwd, right).normalize();
    // The device's own frame: +Z out of the face, +Y cephalad, rolled about its own axis and
    // pitched about its own +X (a positive pitch lifts the tip, which for a nasal airway means
    // off the floor of the nose and into the turbinates).
    const z0 = f.out, y0 = f.up, x0 = Vector3.Cross(y0, z0).normalize();
    const r = roll * DEG;
    const x1 = x0.scale(Math.cos(r)).add(y0.scale(Math.sin(r))).normalize();
    const y1 = y0.scale(Math.cos(r)).subtract(x0.scale(Math.sin(r))).normalize();
    const p = pitch * DEG;
    const y2 = y1.scale(Math.cos(p)).add(z0.scale(Math.sin(p))).normalize();
    const z2 = z0.scale(Math.cos(p)).subtract(y1.scale(Math.sin(p))).normalize();
    const at = anchor
      .add(right.scale(s.x)).add(top.scale(s.y))
      .add(z2.scale((1 - s.depth) * lenM));
    node.position.copyFrom(at);
    node.rotationQuaternion = null;
    node.rotation = Vector3.RotationFromAxis(x1, y2, z2);

    // Hands: the device held between thumb and fingers, the other hand steadying the head or,
    // with a depressor, holding the tongue down.
    const hold = at.add(z2.scale(0.03)).add(x1.scale(0.012));
    const steady = mouthSide
      ? f.mouth.add(f.up.scale(0.1)).add(right.scale(-0.1)).add(f.out.scale(-0.05))
      : f.nose.add(f.up.scale(0.07)).add(right.scale(-0.1)).add(f.out.scale(-0.06));
    handsOn.hold({
      R: hold, pose: mixPose(HAND_POSES.pinch, HAND_POSES.wrap, s.grip ? 0.5 : 0), grip: 1,
      L: depressor ? f.mouth.add(f.out.scale(0.035)).add(right.scale(-0.03)) : steady,
      poseL: depressor ? "pinch" : "cradle",
    });
  }

  return {
    start, end, update, remove,
    get active() { return live; },
    /** What is in the patient now, or null. */
    get placed() { return placed; },
    /** For checks only: the rules and the physical picture the mouse and keys have built. */
    get moves() { return moves; },
    state,
    dispose() {
      end();
      for (const n of built.values()) n.dispose(false, true);
      built.clear(); cam.dispose(); audio?.close();
    },
  };
}
