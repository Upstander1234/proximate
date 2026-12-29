// nitroSession.js: a nitroglycerin spray in the player's own hands (the canister's rules are in
// nitro.js, the circles in circles.js). The player kneels in front of the face. Circles sit on the
// cap, the button, the canister and its base: the cap comes off where it is let go and goes back on
// if it is let go on the canister, the button presses, the canister is carried, and dragging the
// base tips it. Q and E turn it in the fingers. T is what the player says. Escape or the right
// button puts it down.
//
// Nothing says what order, to take a pressure first, to ask about erectile dysfunction drugs or to
// prime it.
import { MeshBuilder, Vector3 } from "@babylonjs/core";
import { createCloseup, faceFrame, readNose } from "./closeup.js";
import { createCircles } from "./circles.js";
import { createSpray, reachOf } from "./nitro.js";
import { playHand } from "../audio/handSounds.js";
import { onKeysLost } from "../player/keyGuard.js";

const BODY_M = 0.028, HIGH_M = 0.085, NOZZLE_M = HIGH_M / 2 + 0.014; // a 4.9 g pumpspray
const CAP_M = 0.03, SEAT_M = HIGH_M / 2 + CAP_M / 2;
const DEPTH = 0.36, MIST = 10, TURN_DEG_S = 100;

export function createNitroSession({ scene, canvas, patient, handsOn, runtime, sceneUi, signal }) {
  let spray = null, pos = null, capAt = null, time = 0, pressed = 0, puff = 0, puffFrom = null, puffDir = null, puffSize = 1;
  let frame = null; // the view's own axes, set as it opens

  const hands = createCloseup({
    scene, canvas, signal, name: "nitro",
    onDown: () => ring.down(),
    onUp: () => ring.up(),
    onKey: key,
    onMove: (dx, dy, dt) => ring.move(dx, dy, dt),
    onEnd: () => { ring.hide(); show(false); handsOn.hold(null); },
  });
  onKeysLost(() => { ring.up(); hands.keys.clear(); }, { signal });

  // ---- the canister ----------------------------------------------------------
  const red = hands.mat("#a9262b"), white = hands.mat("#f3f2ee"), mist = hands.mat("#dfe9f2", { alpha: 0.5, glow: 0.4 });
  const can = hands.node();
  hands.cyl(HIGH_M, BODY_M, BODY_M, red, can, 0, 0, 0);
  const head = hands.cyl(0.014, 0.016, 0.02, white, can, 0, HIGH_M / 2 + 0.007, 0);
  const nozzle = hands.box(0.006, 0.005, 0.012, white, can, 0, NOZZLE_M, 0.007);
  const cap = hands.cyl(CAP_M, BODY_M + 0.002, BODY_M + 0.002, white);
  const label = MeshBuilder.CreatePlane("nitro_label", { width: 0.027, height: 0.062 }, scene);
  // Opposite the nozzle, so it faces the player while the nozzle faces the patient.
  hands.part(label, hands.print(256, 576, "#a9262b", (line) => {
    line("NITROGLYCERIN", 150, 38);
    line("lingual spray", 192, 32, "normal");
    line("400 mcg per spray", 260, 30);
    line("60 metered sprays", 300, 24, "normal");
    line("For use on or under", 370, 22, "normal");
    line("the tongue", 398, 22, "normal");
    line("See package insert", 450, 22, "normal");
    line("EXP 06/2028", 514, 22, "normal", "#3c4246");
  }), can, 0, -0.004, -BODY_M / 2 - 0.0008);
  const drops = Array.from({ length: MIST }, () => hands.ball(0.0035, mist));
  function show(on) {
    for (const m of [can, ...can.getChildMeshes(), cap]) m.setEnabled(on);
    for (const d of drops) d.setEnabled(false);
  }
  show(false);

  /** A point on the canister, in the world. */
  const onCan = (x, y, z) => { can.computeWorldMatrix(true); return Vector3.TransformCoordinates(new Vector3(x, y, z), can.getWorldMatrix()); };
  const ring = createCircles({
    scene, canvas, cam: hands.cam,
    circles: () => [
      { id: "cap", part: "cap", at: cap.position.clone() },
      // The button is under the cap: with the cap on there is only the cap to touch there.
      ...(spray.state.capped ? [] : [{ id: "button", part: "button", at: onCan(0, HIGH_M / 2 + 0.012, -0.012) }]),
      { id: "body", part: "canister", at: onCan(0, 0.004, -BODY_M / 2) },
      { id: "base", part: "base", at: onCan(0, -HIGH_M / 2, -BODY_M / 2) },
    ],
    onGrab: (id) => { if (id === "button") press(); },
    onDrag: drag,
    onDrop: drop,
  });

  /** Meters across the view for one pixel of the hand, at the canister's distance. */
  const perPixel = () => (2 * DEPTH * Math.tan(hands.cam.fov / 2)) / Math.max(1, canvas.getBoundingClientRect().height);

  function drag(id, dx, dy, dt) {
    const k = perPixel();
    if (id === "body") {
      pos.x = Math.max(-0.2, Math.min(0.2, pos.x + dx * k));
      pos.y = Math.max(-0.15, Math.min(0.12, pos.y - dy * k));
      spray.carried(dx, dt, time);
    } else if (id === "base") {
      spray.tilt(dx * 0.6);
    } else if (id === "cap") {
      if (!spray.state.capped) { capAt.x += dx * k; capAt.y -= dy * k; return; }
      // Still on: it lets go once the hand has drawn it far enough off.
      capAt.x += dx * k; capAt.y -= dy * k;
      const seat = seatInView();
      if (Math.hypot(capAt.x - seat.x, capAt.y - seat.y) > 0.02) { spray.uncap(); playHand("click"); }
    }
  }
  function drop(id) {
    if (id !== "cap") return;
    const seat = seatInView();
    // Let go over the top of the canister it goes back on; anywhere else it is set down.
    if (!spray.state.capped && Math.hypot(capAt.x - seat.x, capAt.y - seat.y) <= 0.018) { spray.recap(); playHand("click"); }
    else if (!spray.state.capped) capAt = { x: Math.max(-0.2, Math.min(0.2, capAt.x)), y: -0.115 };
  }

  /** The view's coordinates of a point: x right, y up, at the canister's distance. */
  function inView(x, y, d = DEPTH) { const c = frame; return c.eye.add(c.fwd.scale(d)).add(c.right.scale(x)).add(c.top.scale(y)); }
  function seatInView() {
    const t = (spray.state.tip * Math.PI) / 180;
    return { x: pos.x + Math.sin(t) * SEAT_M, y: pos.y + Math.cos(t) * SEAT_M };
  }
  /** The mouth, as x and y across the view at the canister's distance. */
  function mouthInView() {
    const c = frame, v = faceFrame(patient).mouth.subtract(c.eye);
    const d = Math.max(0.05, Vector3.Dot(v, c.fwd)), k = DEPTH / d;
    return { x: Vector3.Dot(v, c.right) * k, y: Vector3.Dot(v, c.top) * k, d };
  }
  const nozzleGap = () => {
    const m = mouthInView(), t = (spray.state.tip * Math.PI) / 180;
    return Math.hypot(pos.x + Math.sin(t) * NOZZLE_M - m.x, pos.y + Math.cos(t) * NOZZLE_M - m.y);
  };

  function start() {
    if (!hands.open()) return;
    // The same canister for the whole call: what has been primed, turned or left uncapped stays so.
    spray ??= createSpray();
    puff = 0;
    readNose(patient);
    const f = faceFrame(patient), cam = hands.cam;
    cam.position = f.mouth.add(f.out.scale(0.5)).add(f.up.scale(-0.12));
    cam.upVector = f.up;
    cam.setTarget(f.mouth.add(f.up.scale(-0.06)));
    cam.computeWorldMatrix(true);
    const fwd = cam.getForwardRay(1).direction;
    const right = Vector3.Cross(cam.upVector, fwd).normalize(), top = Vector3.Cross(fwd, right).normalize();
    frame = { eye: cam.position.clone(), fwd, right, top };
    pos ??= { x: 0.13, y: -0.1 };
    capAt = spray.state.capped ? seatInView() : (capAt ?? { x: 0.18, y: -0.115 });
    show(true);
    ring.reset();
    hands.showItems([{ key: "T", label: "Say: open up" }, { key: "Q E", label: "Turn it" }], null);
    place();
  }
  const end = () => hands.close();

  function key(code) {
    if (!hands.live || code !== "KeyT") return;
    const awake = !runtime.vitals?._cons || runtime.vitals._cons === "awake";
    spray.ask(time, awake);
    sceneUi.toldToOpen?.(awake);
  }

  function press() {
    const awake = !runtime.vitals?._cons || runtime.vitals._cons === "awake";
    const strength = spray.strength;
    const out = spray.press({ t: time, reach: reachOf(nozzleGap()), awake });
    if (out.what === "capped") { playHand("knock", 0.3); return; }
    pressed = 0.25;
    if (out.what === "dry") { playHand("click", 0.6); sceneUi.nitroSprayed?.(out); return; }
    playHand("spray", 0.4 + 0.6 * strength);
    puff = 0.35; puffSize = strength;
    nozzle.computeWorldMatrix(true);
    puffFrom = nozzle.getAbsolutePosition().clone();
    puffDir = Vector3.TransformNormal(new Vector3(0, 0, 1), can.getWorldMatrix()).normalize();
    sceneUi.nitroSprayed?.({ ...out, shaken: spray.state.shaken });
  }

  /** Put the canister and the cap where the state says. */
  function place() {
    const c = frame, m = mouthInView();
    // Brought to the face it goes in to a finger's width short of the lips.
    const near = Math.max(0, 1 - Math.hypot(pos.x - m.x, pos.y - m.y) / 0.14);
    const depth = DEPTH + (Math.max(0.2, m.d - 0.03) - DEPTH) * near;
    const at = inView(pos.x * (depth / DEPTH), pos.y * (depth / DEPTH), depth);
    const t = (spray.state.tip * Math.PI) / 180, a = (spray.state.turn * Math.PI) / 180;
    const up = c.top.scale(Math.cos(t)).add(c.right.scale(Math.sin(t))).normalize();
    const side = Vector3.Cross(up, c.fwd).normalize();
    const flat = Vector3.Cross(side, up).normalize();                 // away from the player
    const z = flat.scale(Math.cos(a)).add(side.scale(Math.sin(a))).normalize();
    can.position.copyFrom(at);
    can.rotationQuaternion = null;
    can.rotation = Vector3.RotationFromAxis(Vector3.Cross(up, z).normalize(), up, z);
    head.position.y = HIGH_M / 2 + 0.007 - (pressed > 0 ? 0.004 : 0);
    nozzle.position.y = NOZZLE_M - (pressed > 0 ? 0.004 : 0);
    if (spray.state.capped && ring.held !== "cap") capAt = seatInView();
    const seated = spray.state.capped && ring.held !== "cap";
    cap.position.copyFrom(seated ? onCan(0, SEAT_M, 0) : inView(capAt.x * (depth / DEPTH), capAt.y * (depth / DEPTH), depth));
    cap.rotationQuaternion = null;
    cap.rotation = seated ? can.rotation.clone() : Vector3.RotationFromAxis(c.right, c.top, c.fwd);
    return at;
  }

  function update(dt) {
    time += dt;
    pressed = Math.max(0, pressed - dt); puff = Math.max(0, puff - dt);
    if (!hands.live) return;
    if (hands.keys.has("KeyQ")) spray.turn(-TURN_DEG_S * dt);
    if (hands.keys.has("KeyE")) spray.turn(TURN_DEG_S * dt);
    const at = place();

    drops.forEach((d, i) => {
      const on = puff > 0;
      d.setEnabled(on);
      if (!on) return;
      const k = 1 - puff / 0.35, a = i * 2.4;
      d.position.copyFrom(puffFrom.add(puffDir.scale(0.035 * puffSize * k))
        .add(frame.right.scale(Math.cos(a) * 0.008 * k)).add(frame.top.scale(Math.sin(a) * 0.008 * k)));
      d.scaling.setAll(puffSize * (0.6 + k));
    });

    const f = faceFrame(patient);
    handsOn.hold({
      R: at.add(frame.right.scale(0.022)).add(frame.top.scale(0.012)), pose: "wrap", grip: 1,
      // The other hand under the chin, clear of the view of the mouth.
      L: f.mouth.add(f.up.scale(-0.07)).add(frame.right.scale(-0.075)), poseL: "cradle",
    });
    ring.draw();
  }

  return {
    start, end, update,
    get active() { return hands.live; },
    /** For checks and the scene. */
    get spray() { return spray; },
    get circles() { return ring; },
    mouthInView, get position() { return pos; },
    dispose() { hands.dispose(); ring.hide(); },
  };
}
