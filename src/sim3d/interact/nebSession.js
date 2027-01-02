// nebSession.js: a nebulizer treatment in the player's own hands. The mask and nebulizer cup sit
// in front of the patient's face; dragging the mask seats it over the nose and mouth. The oxygen
// flow has to be dialed on the regulator block on the device itself: Q and E step the detents, or
// the dial circle is dragged. Mist at the mask scales with the flow the dial actually passes, and
// pressing Enter starts the treatment at that flow. Nothing is a slider; neb.js grades the flow.
import { Vector3 } from "@babylonjs/core";
import { createCloseup, faceFrame, readNose, clamp } from "./closeup.js";
import { createCircles } from "./circles.js";
import { onKeysLost } from "../player/keyGuard.js";
import { playHand } from "../audio/handSounds.js";
import { NEB_FLOW_STEPS, nebFlowAt, turnNebFlow, checkNebFlow } from "./neb.js";

const DEPTH = 0.42, ON_FACE_M = 0.035, DIAL_DRAG_PX = 18, MIST = 14;
const DIAL = { x: 0.085, y: -0.032, z: 0.044 };

export function createNebSession({ scene, canvas, patient, handsOn, sceneUi, signal }) {
  let active = null, frame = null, onFace = false, pos = { x: 0.13, y: -0.02 };
  let step = 2, dragAccum = 0, time = 0, finished = false;
  let dialHeld = false;

  const hands = createCloseup({
    scene, canvas, signal, name: "neb",
    onDown: () => ring.down(),
    onUp: () => ring.up(),
    onKey: (code) => key(code),
    onMove: (dx, dy, dt) => ring.move(dx, dy, dt),
    onEnd: () => { ring.hide(); hideAll(); handsOn?.hold?.(null); },
  });
  onKeysLost(() => { ring.up(); hands.keys.clear(); dialHeld = false; }, { signal });

  const shell = hands.mat("#d7e3e8", { glow: 0.55, alpha: 0.9 }), cupMat = hands.mat("#e6eef0", { alpha: 0.55 });
  const tubing = hands.mat("#cfd8dc"), block = hands.mat("#1e6f4a"), knobMat = hands.mat("#f0f3f4"), ink = hands.mat("#20262a");
  const red = hands.mat("#b3261e"), mistMat = hands.mat("#dfe9f2", { alpha: 0.42, glow: 0.4 });
  const nebNode = hands.node();

  // Mask cone, cushion and the nebulizer cup hanging below it, all in the node's local frame
  // where +Z points out from the face and +Y is up the face.
  const mask = hands.cyl(0.05, 0.05, 0.1, shell, nebNode, 0, 0, 0.022);
  mask.rotation.x = Math.PI / 2;
  const cushion = hands.cyl(0.012, 0.105, 0.105, cupMat, nebNode, 0, 0, 0.004);
  cushion.rotation.x = Math.PI / 2;
  hands.cyl(0.055, 0.032, 0.038, cupMat, nebNode, 0, -0.055, 0.018);
  // A short corrugated supply tube down the side and the flow regulator block with its dial.
  const line = hands.cyl(0.13, 0.008, 0.008, tubing, nebNode, 0.062, -0.045, 0.01);
  line.rotation.z = 0.32;
  hands.box(0.06, 0.05, 0.032, block, nebNode, DIAL.x, DIAL.y, DIAL.z - 0.012);
  const face = hands.cyl(0.008, 0.04, 0.04, knobMat, nebNode, DIAL.x, DIAL.y, DIAL.z);
  face.rotation.x = Math.PI / 2;
  for (let i = 0; i < 7; i++) {
    const a = (-110 + i * (220 / 6)) * Math.PI / 180;
    const tick = hands.box(0.0025, 0.006, 0.002, ink, nebNode, DIAL.x + Math.sin(a) * 0.017, DIAL.y + Math.cos(a) * 0.017, DIAL.z + 0.005);
    tick.rotation.z = -a;
  }
  const pointer = hands.box(0.004, 0.018, 0.003, red, nebNode, DIAL.x, DIAL.y + 0.006, DIAL.z + 0.007);

  const mists = Array.from({ length: MIST }, () => { const m = hands.ball(0.006, mistMat); m.parent = nebNode; return m; });
  function hideAll() {
    for (const m of [nebNode, ...nebNode.getChildMeshes(), ...mists]) m.setEnabled(false);
  }
  hideAll();
  function show(on) {
    for (const m of [nebNode, ...nebNode.getChildMeshes()]) m.setEnabled(on);
    if (!on) for (const m of mists) m.setEnabled(false);
  }

  const inView = (x, y, d = DEPTH) => frame.eye.add(frame.fwd.scale(d)).add(frame.right.scale(x)).add(frame.top.scale(y));
  const flow = () => nebFlowAt(step);
  const facePos = (f) => f.mouth.add(f.up.scale(0.018)).add(f.out.scale(0.008));
  function seat(node, at, f) {
    node.position.copyFrom(at);
    node.rotationQuaternion = null;
    node.rotation = Vector3.RotationFromAxis(Vector3.Cross(f.up, f.out).normalize(), f.up, f.out);
  }
  function mouthInView() {
    const v = faceFrame(patient).mouth.subtract(frame.eye);
    const d = Math.max(0.05, Vector3.Dot(v, frame.fwd)), k = DEPTH / d;
    return { x: Vector3.Dot(v, frame.right) * k, y: Vector3.Dot(v, frame.top) * k };
  }
  function dialWorld() {
    nebNode.computeWorldMatrix(true);
    return Vector3.TransformCoordinates(new Vector3(DIAL.x, DIAL.y, DIAL.z + 0.006), nebNode.getWorldMatrix());
  }
  function deviceWorld() {
    nebNode.computeWorldMatrix(true);
    return Vector3.TransformCoordinates(new Vector3(0, 0, 0.02), nebNode.getWorldMatrix());
  }

  const ring = createCircles({
    scene, canvas, cam: hands.cam,
    circles: () => [
      { id: "mask", part: onFace ? "mask on the face" : "nebulizer mask", at: deviceWorld() },
      { id: "dial", part: "flow dial", at: dialWorld() },
    ],
    onGrab: (id) => { if (id === "dial") { dialHeld = true; dragAccum = 0; } },
    onDrag: drag,
    onDrop: drop,
  });

  const perPixel = () => (2 * DEPTH * Math.tan(hands.cam.fov / 2)) / Math.max(1, canvas.getBoundingClientRect().height);

  function drag(id, dx, dy) {
    if (id === "dial") {
      dragAccum += dx + dy * 0.6;
      while (Math.abs(dragAccum) >= DIAL_DRAG_PX) {
        const by = dragAccum > 0 ? 1 : -1;
        dragAccum -= by * DIAL_DRAG_PX;
        setStep(step + by);
      }
      return;
    }
    if (id === "mask") {
      if (onFace) { const m = mouthInView(); pos = { x: m.x, y: m.y }; onFace = false; }
      const k = perPixel();
      pos.x = clamp(pos.x + dx * k, -0.22, 0.22);
      pos.y = clamp(pos.y - dy * k, -0.16, 0.16);
    }
  }
  function drop(id) {
    if (id === "dial") { dialHeld = false; dragAccum = 0; return; }
    if (id !== "mask") return;
    const m = mouthInView();
    if (Math.hypot(pos.x - m.x, pos.y - m.y) <= ON_FACE_M) {
      onFace = true; pos = { x: m.x, y: m.y };
      playHand("strap", 0.4);
    } else onFace = false;
  }

  function setStep(next) {
    const prev = flow();
    const r = turnNebFlow(next, 0);
    step = r.step;
    if (flow() !== prev) { playHand("ratchet", 0.32); refreshItems(); }
  }

  function key(code) {
    if (!hands.live || finished) return;
    if (code === "KeyQ") setStep(step - 1);
    else if (code === "KeyE") setStep(step + 1);
    else if (code === "Enter" || code === "NumpadEnter") finish();
  }

  function items() { return [{ key: "Q E", label: "Turn the flow dial" }, { key: "Enter", label: "Start the treatment" }]; }
  function refreshItems() { hands.showItems(items(), null, `Flow: ${flow()} L/min`); }

  function start(opts = {}) {
    if (!hands.open()) return;
    active = { actionId: opts.actionId ?? "albuterolNeb", drugId: opts.drugId ?? "albuterol",
      doseId: opts.doseId ?? "albuterol", drugName: opts.drugName ?? "Albuterol 5 mg", assist: opts.assist ?? "standard" };
    finished = false; onFace = false; pos = { x: 0.13, y: -0.02 }; step = 2; dragAccum = 0; dialHeld = false; time = 0;
    readNose(patient);
    const f = faceFrame(patient), cam = hands.cam;
    cam.position = f.mouth.add(f.out.scale(0.5)).add(f.up.scale(-0.04));
    cam.upVector = f.up;
    cam.setTarget(f.mouth.add(f.up.scale(-0.01)));
    cam.computeWorldMatrix(true);
    const fwd = cam.getForwardRay(1).direction;
    const right = Vector3.Cross(cam.upVector, fwd).normalize(), top = Vector3.Cross(fwd, right).normalize();
    frame = { eye: cam.position.clone(), fwd, right, top };
    show(true);
    ring.reset();
    refreshItems();
  }

  function report(flowLpm) {
    if (!active || finished) return;
    finished = true;
    const result = checkNebFlow(flowLpm, active.assist);
    sceneUi.nebResult?.({ ...active, flow: flowLpm, ok: result.ok, why: result.why, how: "flow" });
    hands.close();
  }

  function finish() {
    if (onFace) report(flow());
  }
  const end = () => hands.close();

  function update(dt) {
    time += dt;
    if (!hands.live || !active || finished) return;
    const f = faceFrame(patient);
    const at = onFace ? facePos(f) : inView(pos.x, pos.y);
    seat(nebNode, at, f);
    // The dial pointer turns with the detent; the mist count and size follow the flow it passes.
    const fSup = flow();
    const angle = (-110 + 220 * clamp(step / (NEB_FLOW_STEPS.length - 1), 0, 1)) * Math.PI / 180;
    pointer.position.set(DIAL.x + Math.sin(angle) * 0.017, DIAL.y + Math.cos(angle) * 0.017, DIAL.z + 0.007);
    pointer.rotation.z = -angle;
    for (let i = 0; i < MIST; i++) {
      const m = mists[i];
      const on = fSup > 0 && i < Math.min(MIST, Math.round(fSup * 1.1));
      m.setEnabled(on);
      if (!on) continue;
      const phase = (time * (0.35 + fSup * 0.035) + i * 0.29) % 1;
      const spread = 0.03 + phase * 0.06;
      const a = i * 2.399 + phase * 2.2;
      m.position.set(Math.cos(a) * spread, -0.025 + phase * 0.11, 0.07 + phase * 0.1);
      const s = 0.55 + (fSup / 15) * 0.9 + phase * 0.5;
      m.scaling.set(s, s, s);
    }
    ring.draw();
    handsOn?.hold?.({
      R: deviceWorld().add(frame.right.scale(onFace ? 0.07 : 0.03)),
      pose: "wrap", grip: onFace ? 0.45 : 0.8,
      L: dialWorld().add(frame.right.scale(-0.012)),
      poseL: dialHeld ? "pinch" : "open", gripL: dialHeld ? 0.8 : 0.2,
    });
  }

  return {
    start, end, update,
    get active() { return hands.live; },
    get onFace() { return onFace; },
    get flow() { return flow(); },
    get step() { return step; },
    get dial() { return { ...DIAL }; },
    dispose() { hands.dispose(); ring.hide(); },
  };
}
