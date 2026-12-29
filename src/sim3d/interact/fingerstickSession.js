// fingerstickSession.js: taking a blood sugar with the player's own hands. They kneel at the
// patient's hand and look down at it. The mouse carries whatever is in their fingers; the left
// button grips. A strip out of the pot and into the meter, the swab across a fingertip, the
// lancet against it, a squeeze to raise a drop, and the strip's edge to the drop. Q and E set the
// lancet depth. Space wipes a drop away. Escape or the right button puts it all down.
//
// Nothing tells the player which finger, which part of it, how deep, how hard to squeeze, or that
// the first drop is the one to wipe away. What they get instead is the real thing: alcohol that is
// still wet, a tip that will not bleed, a hand that comes back when it hurts, and a number on the
// meter's own screen that can be lower than the blood actually is.
import { onKeysLost } from "../player/keyGuard.js";
import { Vector3, FreeCamera, MeshBuilder, StandardMaterial, Color3 } from "@babylonjs/core";
import { createMoves } from "./moves.js";
import {
  FINGER_KEYS, FINGER_X, SIDE_DY, DEPTH_ADULT_MM, DEPTH_DIAL, DIAL_PER_S, READ_S,
  fingerAt, fingerstickDef, lance, technique,
} from "./fingerstick.js";
import { meterReading } from "../../call/glucometer.js";
import { playHand } from "../audio/handSounds.js";
import { HAND_POSES } from "../people/handPoses.js";
import { mixPose } from "../people/handsOn.js";

const V = (x, y, z) => new Vector3(x, y, z);
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
/** How much of a full drop a second a flinching hand costs: it smears and has to re-form. [A] */
const FLINCH_LOSS = 0.8;

export function createFingerstickSession({ scene, canvas, patient, handsOn, runtime, sceneUi, signal, onSpent }) {
  const cam = new FreeCamera("stickHand", V(0, 1, 0), scene);
  cam.minZ = 0.01; cam.fov = 0.8;

  // The props, in meters: the patient's fingertips drawn over the model's own hand (the rig has a
  // single Hand joint, so there is nothing at this zoom to aim at), the meter, and the three
  // things that get carried. Skin comes from the patient's own material so the drawn tips match
  // the hand they sit on.
  const made = [], mats = [];
  const mat = (hex) => { const m = new StandardMaterial("fs", scene); m.diffuseColor = Color3.FromHexString(hex); m.specularColor = new Color3(0.15, 0.15, 0.15); mats.push(m); return m; };
  const skinHex = (() => {
    const m = patient.root?.getChildMeshes?.(false)?.find((x) => x.material?.name?.endsWith("P_Skin"));
    const c = m?.material?.albedoColor;
    return c ? `#${[c.r, c.g, c.b].map((v) => Math.round(clamp(v, 0, 1) * 255).toString(16).padStart(2, "0")).join("")}` : "#D9A684";
  })();
  const skin = mat(skinHex), shell = mat("#1E262C"), strip = mat("#E9EDE6"), swab = mat("#F4F6F2"),
    steel = mat("#9AA4AC"), blood = mat("#8A1F2A"), lcd = mat("#0B0F12"), litLcd = mat("#8FE3A8");

  const hand = MeshBuilder.CreateBox("fs_hand", { size: 0.001 }, scene); hand.isVisible = false; made.push(hand);
  const part = (mesh, material, parent, x, y, z, rx = 0) => { mesh.material = material; mesh.parent = parent; mesh.position.set(x, y, z); mesh.rotation.x = rx; mesh.isPickable = false; made.push(mesh); return mesh; };
  // The palm, then five tips at the x positions the rules lay out.
  part(MeshBuilder.CreateBox("fs", { width: 0.09, height: 0.022, depth: 0.085 }, scene), skin, hand, -0.004, 0, -0.055);
  const tips = {};
  for (const k of FINGER_KEYS) {
    const len = k === "thumb" ? 0.035 : k === "little" ? 0.038 : 0.05;
    const t = part(MeshBuilder.CreateCapsule("fs", { height: len, radius: 0.0085, tessellation: 10 }, scene), skin, hand, FINGER_X[k], 0, -len / 2, Math.PI / 2);
    tips[k] = t;
  }
  // The meter sits on the floor beside the hand, LCD up, with a slot in its end.
  const meter = MeshBuilder.CreateBox("fs_meter", { size: 0.001 }, scene); meter.isVisible = false; made.push(meter);
  part(MeshBuilder.CreateBox("fs", { width: 0.05, height: 0.016, depth: 0.095 }, scene), shell, meter, 0, 0, 0);
  const screen = part(MeshBuilder.CreateBox("fs", { width: 0.036, height: 0.002, depth: 0.028 }, scene), lcd, meter, 0, 0.009, 0.012);
  const slot = part(MeshBuilder.CreateBox("fs", { width: 0.014, height: 0.004, depth: 0.004 }, scene), lcd, meter, 0, 0, -0.049);
  // Carried: a strip, a swab, a lancet.
  const held = MeshBuilder.CreateBox("fs_held", { size: 0.001 }, scene); held.isVisible = false; made.push(held);
  const stripMesh = part(MeshBuilder.CreateBox("fs", { width: 0.012, height: 0.001, depth: 0.03 }, scene), strip, held, 0, 0, 0);
  const swabMesh = part(MeshBuilder.CreateBox("fs", { width: 0.02, height: 0.004, depth: 0.02 }, scene), swab, held, 0, 0, 0);
  const lancetMesh = part(MeshBuilder.CreateCylinder("fs", { height: 0.055, diameter: 0.011, tessellation: 12 }, scene), steel, held, 0, 0, 0, Math.PI / 2);
  const dropMesh = part(MeshBuilder.CreateSphere("fs", { diameter: 0.006, segments: 8 }, scene), blood, hand, 0, 0, 0);
  hand.setEnabled(false); meter.setEnabled(false); held.setEnabled(false); dropMesh.setEnabled(false);

  let moves = null, def = null, live = false, before = null, locked = false, lastT = 0;
  let depthMm = DEPTH_ADULT_MM, cleaned = null, wetSince = -1, stuck = null, stripIn = false;
  let drop = 0, peakSqueeze = 0, firstDrop = true, reading = null, readAt = -1, since = 0;
  const keys = new Set();

  /** Where the hand is, and the frame the props are laid out in. */
  function site() {
    const j = patient.joints.Hand_R ?? patient.joints.Hand_L ?? patient.joints.Chest;
    j.computeWorldMatrix(true);
    const at = j.getAbsolutePosition();
    // Laid out in the world's own horizontal plane: a hand on the floor or on a cot, palm up.
    return { at, up: V(0, 1, 0), out: V(0, 0, 1), right: V(1, 0, 0) };
  }
  const alcoholDry = () => wetSince < 0 || since - wetSince > 12; // [A] a wipe air-dries in ~12 s
  /** Wet means wet where the lancet is going: a tip the swab never touched is dry and dirty. */
  const wet = (finger = stuck?.finger) => !!cleaned && cleaned === finger && !alcoholDry();

  /**
   * Put the apply move's target where the drop actually is. createMoves closes over the def and
   * does not hand it back, so the session keeps its own copy, which is why the def is built per
   * session: editing a shared one would carry one call's lanced finger into the next.
   */
  function moveApplyTo(finger, onSide) {
    const t = def?.moves?.find((x) => x.id === "apply")?.targets?.[0];
    if (t) { t.x = FINGER_X[finger]; t.y = onSide ? SIDE_DY : -SIDE_DY; }
  }

  function start() {
    if (live) return;
    live = true; since = 0; keys.clear();
    def = fingerstickDef();
    moves = createMoves(def);
    cleaned = null; wetSince = -1; stripIn = false; stuck = null; drop = 0; peakSqueeze = 0; firstDrop = true;
    reading = null; readAt = -1;
    hand.setEnabled(true); meter.setEnabled(true); held.setEnabled(true);
    before = scene.activeCamera;
    const s = site();
    cam.position = s.at.add(s.up.scale(0.34)).add(s.out.scale(0.1));
    cam.upVector = s.out;
    cam.setTarget(s.at);
    scene.activeCamera = cam;
    canvas.requestPointerLock?.()?.catch?.(() => {});
  }

  function end() {
    if (!live) return;
    live = false;
    moves.grip(false);
    hand.setEnabled(false); meter.setEnabled(false); held.setEnabled(false); dropMesh.setEnabled(false);
    scene.activeCamera = before;
    if (document.pointerLockElement === canvas) document.exitPointerLock();
    locked = false;
    handsOn.hold(null);
    if (stripIn) onSpent?.("strip"); // out of the meter and thrown down
    sceneUi.fingerstickOff?.(reading);
  }

  /** The strip has drawn the drop: the meter counts, then shows whatever it shows. */
  function readMeter() {
    const t = technique({ drop, squeeze: peakSqueeze, wet: wet(), firstDrop });
    reading = meterReading(runtime.patient ?? {}, t);
    reading.technique = t;
    reading.site = stuck ? { finger: stuck.finger, onSide: stuck.onSide, depthMm } : null;
    readAt = since;
    playHand("beep");
  }

  // Key releases pass on: a key held or let go during the close-up must still come up for the feet, the
  // free look and the microphone.
  const listen = (type, fn) => addEventListener(type, (e) => { if (!live) return; if (type !== "keyup") e.stopImmediatePropagation(); e.preventDefault(); fn(e); }, { capture: true, signal });
  listen("mousemove", (e) => {
    const dt = Math.max(1 / 240, (e.timeStamp - (lastT || e.timeStamp - 16)) / 1000);
    lastT = e.timeStamp;
    moves.drag(e.movementX, e.movementY, dt);
  });
  listen("mousedown", (e) => {
    if (e.button !== 0) { end(); return; }
    moves.grip(true);
    // The lancet fires on the press, wherever it is held. One lancet, one stick: a second needs a
    // fresh one, which is a fresh session, the same as reaching for another in a real kit.
    if (moves.step === "lance") {
      const fired = moves.trigger();
      if (!fired) return;
      playHand("lancet");
      onSpent?.("sharp");
      const at = fired.inside ? fired.target : null;
      stuck = lance({ target: at, depthMm, wet: wet(at ? String(at).split("_")[0] : null),
        pat: runtime.patient ?? {}, consciousness: runtime.vitals?._cons });
      stuck.cleaned = !!stuck.finger && cleaned === stuck.finger;
      sceneUi.lanced?.(stuck);
      if (stuck.broke) {
        moves.state.i++;
        moves.state.spent = false; moves.state.force = 0; moves.state.fatigue = 0;
        moveApplyTo(stuck.finger, stuck.onSide);
      }
    }
  });
  listen("mouseup", () => moves.grip(false));
  listen("contextmenu", () => {});
  listen("click", () => { if (document.pointerLockElement !== canvas) canvas.requestPointerLock?.()?.catch?.(() => {}); });
  listen("keydown", (e) => {
    if (e.code === "Escape") { end(); return; }
    // Wiping a drop away costs it and starts the next one clean.
    if (e.code === "Space" && moves.step === "squeeze" && drop > 0) { drop = 0; firstDrop = false; }
    // The player decides the drop is enough and takes the strip to it.
    if (e.code === "Enter" && moves.step === "squeeze") { moves.state.i++; moves.state.depth = 0; }
    keys.add(e.code);
  });
  listen("keyup", (e) => keys.delete(e.code));
  onKeysLost(() => keys.clear(), { signal });
  addEventListener("pointerlockchange", () => {
    if (document.pointerLockElement === canvas) locked = true; else if (live && locked) end();
  }, { signal });

  function update(dt) {
    if (!live) return;
    since += dt;
    const s = moves.state;
    if (moves.step === "lance") {
      if (keys.has("KeyQ")) depthMm = clamp(depthMm - DIAL_PER_S * dt, DEPTH_DIAL[0], DEPTH_DIAL[1]);
      if (keys.has("KeyE")) depthMm = clamp(depthMm + DIAL_PER_S * dt, DEPTH_DIAL[0], DEPTH_DIAL[1]);
    }
    moves.tick(dt);

    // The strip is in once it is pushed home in the slot.
    if (moves.step === "insert" && s.depth >= 0.8) { s.i++; s.depth = 0; stripIn = true; playHand("click"); }
    // The swab is across a tip once the pull is done. Which tip is wherever the hand was holding
    // it, so cleaning one finger and lancing another leaves the lanced one untouched.
    for (const e of moves.take()) {
      if (e.type === "done" && e.step === "wipe") { cleaned = fingerAt(s.x); wetSince = since; playHand("wipe"); onSpent?.("swab"); }
    }

    if (moves.step === "squeeze" && stuck?.broke) {
      // The drop grows at the rate this tip can give, helped by a squeeze and set back every time
      // the hand comes away.
      peakSqueeze = Math.max(peakSqueeze, moves.pressing);
      const helped = 0.4 + 0.9 * moves.pressing; // [A] a squeeze roughly doubles what a tip gives
      drop = clamp(drop + stuck.rate * helped * dt, 0, 1);
      if (stuck.flinch > 0 && moves.pressing > 0.2) drop = Math.max(0, drop - stuck.flinch * FLINCH_LOSS * dt);
    }
    // The strip's edge reaches the drop, and the meter starts counting.
    if (moves.step === "apply" && reading == null && s.depth >= 0.5 && moves.lined) readMeter();
    if (reading && readAt >= 0 && since - readAt >= READ_S && !reading.shown) {
      reading.shown = true;
      sceneUi.fingerstickRead?.(reading);
    }

    // Lay the props out: the hand at the patient's own, the meter beside it, and whatever is in
    // the player's fingers carried by the mouse.
    const f = site();
    hand.position.copyFrom(f.at);
    hand.rotation = Vector3.RotationFromAxis(f.right, f.up, f.out);
    meter.position.copyFrom(f.at.add(f.right.scale(-0.13)).add(f.out.scale(-0.02)));
    meter.rotation = hand.rotation.clone();
    const step = moves.step;
    stripMesh.setEnabled(step === "strip" || step === "insert" || step === "apply");
    swabMesh.setEnabled(step === "wipe");
    lancetMesh.setEnabled(step === "lance");
    screen.material = reading?.shown ? litLcd : lcd;
    slot.scaling.z = step === "strip" ? 1 : 0.4;
    const carry = f.at.add(f.right.scale(s.x)).add(f.out.scale(-s.y)).add(f.up.scale(0.02 + (1 - s.depth) * 0.03));
    held.position.copyFrom(carry);
    held.rotation = hand.rotation.clone();
    // The drop sits on the tip that was lanced, and grows with it.
    dropMesh.setEnabled(drop > 0.02 && !!stuck?.finger);
    if (stuck?.finger) {
      dropMesh.position.set(FINGER_X[stuck.finger], 0.009, stuck.onSide ? -SIDE_DY : -0.02);
      dropMesh.scaling.setAll(0.6 + drop * 1.6);
    }

    handsOn.hold({
      R: carry.add(f.up.scale(0.05)), pose: mixPose(HAND_POSES.pinch ?? HAND_POSES.wrap, HAND_POSES.bagSqueeze, step === "squeeze" ? moves.pressing : 0), grip: 1,
      L: f.at.add(f.up.scale(0.03)).add(f.right.scale(0.05)), poseL: "cradle",
    });
  }

  return {
    start, end, update,
    get active() { return live; },
    /** For checks and the scene: the dial, the stick, the drop and the reading. */
    get depthMm() { return depthMm; },
    get stick() { return stuck; },
    get drop() { return drop; },
    get wet() { return wet(); },
    get step() { return moves?.step ?? null; },
    get reading() { return reading; },
    get moves() { return moves; },
    dispose() {
      end();
      for (const n of made) n.dispose(); for (const m of mats) m.dispose();
      cam.dispose();
    },
  };
}
