// imSession.js: an intramuscular injection in the player's own hands at the thigh. The syringe is a
// real 3D thing in front of the skin: moving the mouse tilts it around the site, holding Space
// pinches and stretches the skin, a click drives the needle in at whatever angle it is actually
// held at, and then the same button holds steady on the plunger to inject. There is no slider and
// no angle number. What the needle actually enters at is what im.js grades.
//
// The drug, dose and action names come from the caller; this session only does the hands and
// reports what happened through sceneUi.imResult.
import { Vector3 } from "@babylonjs/core";
import { createCloseup, limbFrame, jointAt, clamp } from "./closeup.js";
import { onKeysLost } from "../player/keyGuard.js";
import { playHand } from "../audio/handSounds.js";
import { angleFromNeedle, checkImEntry, checkImPush } from "./im.js";

const NEEDLE_M = 0.028, BARREL_M = 0.075, BARREL_D = 0.016;
const PUSH_TIME_S = 1.6, FAST_TIME_S = 0.7;
const UP = new Vector3(0, 1, 0);

export function createImSession({ scene, canvas, patient, handsOn, sceneUi, signal }) {
  let active = null, frame = null, lean = { x: 0, y: 0 };
  let taut = false, inserted = false, holding = false, push = 0, holdTime = 0, stage = "idle", finished = false;
  let lastAngle = 0;

  const hands = createCloseup({
    scene, canvas, signal, name: "im",
    onDown: () => onDown(),
    onUp: () => onUp(),
    onKey: (code) => onKey(code),
    onKeyUp: (code) => { if (code === "Space" && stage === "entry") setTaut(false); },
    onMove: (dx, dy) => move(dx, dy),
    onEnd: () => { hideAll(); handsOn?.hold?.(null); },
  });
  onKeysLost(() => { taut = false; holding = false; hands.keys.clear(); }, { signal });

  const steel = hands.mat("#b8c2c8"), clear = hands.mat("#e7ecef", { alpha: 0.42 }), dark = hands.mat("#2b2f33"), red = hands.mat("#b3261e");
  const syringe = hands.node();
  // Local +Y runs from the needle tip toward the plunger, so the tip is the root's origin.
  hands.cyl(NEEDLE_M, 0.0018, 0.0018, steel, syringe, 0, NEEDLE_M / 2, 0);
  hands.cyl(0.008, 0.012, 0.012, dark, syringe, 0, NEEDLE_M + 0.004, 0);
  hands.cyl(BARREL_M, BARREL_D, BARREL_D, clear, syringe, 0, NEEDLE_M + BARREL_M / 2, 0);
  const plunger = hands.cyl(BARREL_M * 0.82, 0.007, 0.007, steel, syringe, 0, NEEDLE_M + BARREL_M / 2, 0);
  hands.cyl(0.004, BARREL_D * 1.35, BARREL_D * 1.35, clear, syringe, 0, NEEDLE_M + BARREL_M + 0.002, 0);
  hands.cyl(0.004, 0.002, 0.002, red, syringe, 0, NEEDLE_M + BARREL_M * 0.62, 0);
  const skinMat = hands.skin(patient);
  const pinch = hands.ball(0.05, skinMat); // a lifted fold of skin while the other hand stretches it
  hands.aim(pinch, new Vector3(0, 0, 0), UP);
  pinch.scaling.set(1.5, 0.16, 0.85);

  function hideAll() {
    for (const m of [syringe, ...syringe.getChildMeshes(), pinch]) m.setEnabled(false);
  }
  hideAll();

  /** The same right-thigh site the auto-injector uses. */
  function thigh() {
    const hip = jointAt(patient, "Thigh_R"), knee = jointAt(patient, "Shin_R"), other = jointAt(patient, "Thigh_L");
    const f = limbFrame(patient, knee, hip);
    const lateral = Vector3.Dot(f.right, hip.subtract(other)) < 0 ? f.right.scale(-1) : f.right;
    const up = f.n.add(lateral.scale(0.2)).normalize();
    const mid = Vector3.Lerp(knee, hip, 0.38);
    const site = mid.add(up.scale(0.082));
    const along = f.axis.subtract(up.scale(Vector3.Dot(f.axis, up))).normalize();
    const across = Vector3.Cross(up, along).normalize();
    return { site, normal: up, along, across };
  }

  /** The needle's world direction for the hand's current lean away from perpendicular. */
  function axisNow() {
    return frame.normal.add(frame.across.scale(lean.x)).add(frame.along.scale(lean.y)).normalize();
  }

  function orient(node, at, axis) {
    const y = axis.clone().normalize();
    const ref = Math.abs(y.y) < 0.95 ? Vector3.Up() : Vector3.Right();
    const x = Vector3.Cross(ref, y).normalize(), z = Vector3.Cross(x, y).normalize();
    node.rotationQuaternion = null;
    node.rotation = Vector3.RotationFromAxis(x, y, z);
    node.position.copyFrom(at);
  }

  const items = () => (stage === "inject"
    ? [{ key: "Hold", label: "Inject steadily" }]
    : [{ key: "Space", label: "Hold the skin" }, { key: "Drag", label: "Aim the needle" }, { key: "Click", label: "Insert the needle" }]);

  function start(opts = {}) {
    if (!hands.open()) return;
    active = { actionId: opts.actionId ?? "epiIM", drugId: opts.drugId ?? "epiIM", doseId: opts.doseId ?? "epiIM",
      drugName: opts.drugName ?? "Epinephrine 0.5 mg", assist: opts.assist ?? "standard" };
    finished = false; inserted = false; taut = false; holding = false; push = 0; holdTime = 0; lastAngle = 0;
    stage = "entry";
    lean = { x: 0.36, y: -0.18 };
    const t = thigh(), cam = hands.cam;
    cam.position = t.site.add(t.along.scale(-0.36)).add(t.normal.scale(0.26));
    cam.upVector = t.normal;
    cam.setTarget(t.site.add(t.normal.scale(0.08)));
    cam.computeWorldMatrix(true);
    const fwd = cam.getForwardRay(1).direction;
    let across = Vector3.Cross(t.normal, fwd).normalize();
    if (across.lengthSquared() < 0.01) across = t.across.clone();
    frame = { site: t.site, normal: t.normal, along: t.along, across };
    show(true);
    hands.showItems(items(), null);
  }

  function show(on) {
    for (const m of [syringe, ...syringe.getChildMeshes(), pinch]) m.setEnabled(on && m !== pinch);
    pinch.setEnabled(on && taut && stage === "entry");
  }
  const end = () => hands.close();

  function setTaut(on) {
    if (stage !== "entry" || inserted) return;
    if (taut === on) return;
    taut = on;
    pinch.setEnabled(taut);
    if (taut) playHand("wipe", 0.35);
  }

  function move(dx, dy) {
    if (!hands.live || stage !== "entry") return;
    lean.x = clamp(lean.x + dx * 0.0022, -1.3, 1.3);
    lean.y = clamp(lean.y - dy * 0.0022, -1.3, 1.3);
  }

  function onKey(code) {
    if (!hands.live) return;
    if (code === "Space" && stage === "entry") setTaut(true);
  }

  function onDown() {
    if (!hands.live || finished) return;
    if (stage === "entry") tryEntry();
    else if (stage === "inject" && !holding) { holding = true; playHand("press", 0.25); }
  }

  function onUp() {
    if (stage === "inject") holding = false;
  }

  function tryEntry() {
    if (!active || inserted) return;
    // Read the angle from the needle that is actually on screen, not from a stored number.
    syringe.computeWorldMatrix(true);
    const axis = Vector3.TransformNormal(UP, syringe.getWorldMatrix()).normalize();
    const angle = angleFromNeedle({ x: axis.x, y: axis.y, z: axis.z },
      { x: frame.normal.x, y: frame.normal.y, z: frame.normal.z });
    lastAngle = angle;
    const result = checkImEntry({ taut, angle, assist: active.assist });
    if (!result.ok) {
      playHand("knock", 0.25);
      report({ ok: false, why: result.why, how: !taut ? "taut" : "angle", angle, taut });
      return;
    }
    inserted = true; stage = "inject"; push = 0; holdTime = 0; holding = false;
    playHand("lancet", 0.5);
    hands.showItems(items(), null);
  }

  function report(extra) {
    if (!active || finished) return;
    finished = true;
    sceneUi.imResult?.({ ...active, angle: lastAngle, taut, fast: false, ...extra });
    end();
  }

  function completeInject() {
    if (!active || finished) return;
    const fast = holdTime < FAST_TIME_S;
    const result = checkImPush({ fast });
    if (result.ok) playHand("click", 0.4); else playHand("knock", 0.3);
    report({ ok: result.ok, why: result.why, how: fast ? "fast" : "given", angle: lastAngle, taut: true, fast });
  }

  function update(dt) {
    if (!hands.live || !active || finished) return;
    if (stage === "inject" && holding) {
      push = Math.min(1, push + dt / PUSH_TIME_S);
      holdTime += dt;
      if (push >= 1) { holding = false; completeInject(); if (finished) return; }
    }
    const axis = axisNow();
    // Before entry the tip hovers just off the skin; after entry it sits in the tissue following
    // the same axis. Either way the angle read on a click is the real axis of this mesh.
    const at = inserted
      ? frame.site.subtract(axis.scale(0.012))
      : frame.site.add(axis.scale(0.012));
    orient(syringe, at, axis);
    // The plunger travels down the barrel as the thumb pushes.
    plunger.position.y = NEEDLE_M + BARREL_M * (0.9 - 0.42 * push);
    pinch.position.copyFrom(frame.site.add(frame.normal.scale(0.003)));
    pinch.setEnabled(taut && stage === "entry");
    const handAt = frame.site.add(axis.scale(inserted ? 0.07 : 0.11));
    handsOn?.hold?.({
      R: handAt.add(frame.across.scale(0.04)), pose: "wrap", grip: 1,
      ...(taut && stage === "entry" ? { L: frame.site.subtract(frame.along.scale(0.045)), poseL: "pinch", gripL: 0.8 } : {}),
    });
  }

  return {
    start, end, update,
    get active() { return hands.live; },
    get stage() { return stage; },
    get taut() { return taut; },
    get angle() { return lastAngle; },
    get needleAxis() { syringe.computeWorldMatrix(true); const v = Vector3.TransformNormal(UP, syringe.getWorldMatrix()).normalize(); return { x: v.x, y: v.y, z: v.z }; },
    dispose() { hands.dispose(); },
  };
}
