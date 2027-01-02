// handsOn.js: the hands-on work seen in the 3D call. It reads what is really going on (the
// partner's job and its timer, the player's devices and keys, the call's event record, the kit
// and the cot) and shows it: the partner's hands on the right part of the patient, the player's
// own gloved hands, and the things held. It changes no timing and no outcome.
import { Vector3, MeshBuilder, TransformNode, Color3, Quaternion, Ray } from "@babylonjs/core";
import { toonMaterial } from "../render/toon.js";
import { HAND_POSES } from "./handPoses.js";
import { loadGlove, createGlove } from "./gloveHand.js";
import { cprPush, CPR_KNEEL_OFF_M, CPR_KNEEL_TURN } from "./cprStroke.js";
import { gloveHex } from "./wearGrime.js";

const V = (x, y, z) => new Vector3(x, y, z);
const ease = (rate, dt) => 1 - Math.exp(-rate * dt);
const UP = V(0, 1, 0);
const GLOVE = "#6B54B4";
// The skin texture's mean color (the patient models'), tinted the way customize.js tints the body.
const SKIN_BASE = Color3.FromHexString("#D9A47E");
export const bareHex = (tint) => SKIN_BASE.multiply(Color3.FromHexString(tint ?? "#FFFFFF")).toHexString();
// Pulling on both gloves takes a few seconds (reference: one glove pulled on in about 2 s); off is quicker.
const GLOVES_ON_S = 5, GLOVES_OFF_S = 3;
const smooth = (u) => { u = Math.max(0, Math.min(1, u)); return u * u * (3 - 2 * u); };

/** Where things are on the patient, in the world. Offsets are in each joint's own frame. */
export function bodySites(patient) {
  const j = patient.joints, f = patient.face;
  const on = (node, x, y, z) => { node.computeWorldMatrix(true); return Vector3.TransformCoordinates(V(x, y, z), node.getWorldMatrix()); };
  const mid = (a, b) => Vector3.Center(j[a].getAbsolutePosition(), j[b].getAbsolutePosition());
  const underL = on(j.Spine, 0.15, 0.18, 0), underR = on(j.Spine, -0.15, 0.18, 0);
  return {
    // World-space hand offsets below scale with the patient's body height; joint offsets above are
    // already in each joint's frame and follow the rig's own scaling.
    scale: patient.profile?.heightScale ?? patient.child?.heightScale ?? 1,
    underL, underR, kneeL: mid("Thigh_L", "Shin_L"), kneeR: mid("Thigh_R", "Shin_R"),
    mouth: on(j.Head, ...(f?.mouth ?? [0, 0, 0.1])), nose: on(j.Head, ...(f?.nose ?? [0, 0.034, 0.104])), // measured on the models
    eyeL: on(j.Head, ...(f?.eye ?? [0.035, 0.07, 0.095])), eyeR: on(j.Head, -(f?.eye[0] ?? 0.035), ...(f?.eye.slice(1) ?? [0.07, 0.095])),
    shoulderL: on(j.UpperArm_L, 0, -0.03, 0.05), shoulderR: on(j.UpperArm_R, 0, -0.03, 0.05),
    armL: mid("UpperArm_L", "LowerArm_L"), elbowL: on(j.LowerArm_L, 0, 0, 0.05),
    // Where a hand goes to roll somebody: the point of the hip, not the waist. Pulling on a waist
    // folds them; pulling on the hip and the shoulder together brings the whole body over.
    hipL: on(j.Thigh_L, 0, 0.03, 0.04), hipR: on(j.Thigh_R, 0, 0.03, 0.04),
    fingerR: on(j.Hand_R, 0, -0.075, 0.005), chest: on(j.Spine, 0, 0.22, 0.12),
    // Hand places on the head, a little off the skin (head frame: y up the face, z out of it).
    forehead: on(j.Head, 0, 0.125, 0.12), chin: on(j.Head, 0, -0.065, 0.085),
    jawL: on(j.Head, 0.072, -0.03, 0.03), jawR: on(j.Head, -0.072, -0.03, 0.03),
    // Over the ears, where the head is held in line, and a point past the crown to kneel level with.
    earL: on(j.Head, 0.082, 0.06, 0.01), earR: on(j.Head, -0.082, 0.06, 0.01), crown: on(j.Head, 0, 0.3, 0),
  };
}

/** The two hand places of a partner task, p = fraction of the job done. */
export function taskHands(id, s, t, p, squeeze) {
  const k = s.scale ?? 1;
  const near = (v, x, y, z) => v.add(V(x * k, y * k, z * k));
  const wrap = (c) => [near(c, 0.07 * Math.cos(t * 5), 0.05 + 0.04 * Math.sin(t * 5), 0), near(c, -0.07 * Math.cos(t * 5), 0.03, 0.04 * Math.sin(t * 5))];
  if (id === "vitals") id = p < 0.55 ? "attachBpCuff" : "attachPulseOx";
  if (id === "attachBpCuff") return { at: s.armL, hands: wrap(s.armL), key: "arm" };
  if (id === "attachPulseOx") return { at: s.fingerR, hands: [near(s.fingerR, 0, 0.04, 0), near(s.fingerR, 0.05, 0.02, 0.05)], key: "finger" };
  if (id === "cpr") {
    // Heel of one hand on the lower half of the sternum, the other hand on top of it, both pushed
    // straight down by the stroke (see cprStroke.js). The patient lies on their back.
    const c = s.chest.subtract(UP.scale(cprPush(t)));
    return { at: s.chest, hands: [near(c, 0.012, 0, 0), near(c, -0.012, 0.025, 0)], key: "chest", compress: true, near: CPR_KNEEL_OFF_M, turn: CPR_KNEEL_TURN };
  }
  if (id === "assessPupils") {
    const eye = Math.sin(t * 2.2) > 0 ? s.eyeL : s.eyeR;
    return { at: s.eyeL, hands: [near(eye, 0, 0.11, 0), near(s.eyeR, 0, 0.045, -0.02)], key: "head", light: eye };
  }
  // Electrodes and pads go on the chest; a temperature is taken at the head.
  if (id === "leads" || id === "applyPads") return { at: s.chest, hands: [near(s.chest, 0.09, 0.02, 0.03), near(s.chest, -0.09, 0.02, -0.03)], key: "chest" };
  if (id === "attachThermo") return { at: s.forehead, hands: [near(s.forehead, 0.05, 0.02, 0.02), near(s.forehead, -0.07, -0.02, 0)], key: "head" };
  // Settling a mask on the face, both hands at the sides of it.
  if (id === "o2") return { at: s.mouth, hands: [near(s.mouth, 0.06, 0.05, 0), near(s.mouth, -0.06, 0.05, 0)], key: "head" };
  // Holding the head in line: from the top end, a hand over each ear, well clear of the neck.
  if (id === "cspine") return { at: s.crown, hands: [s.earL, s.earR], key: "head" };
  // Bag and mask: one hand seals the mask, the other works the bag above it.
  return { at: s.mouth, hands: [near(s.mouth, 0, 0.07, 0), near(s.mouth, 0, 0.2 - 0.05 * squeeze, 0).addInPlace(s.chest.subtract(s.mouth).normalize().scale(-0.12 * k))], key: "head", bag: true };
}

/**
 * The two hand places for moving a patient by hand: under the arms, and at the knees when there
 * are two rescuers. Built from bodySites so a child's smaller body puts the hands where it is.
 */
export function carryGripSites(s, two = true) {
  return two ? { L: s.underL, R: s.kneeR } : { L: s.underL, R: s.underR };
}

/** How much longer the sleeve is when the whole arm shows, as in compressions. */
const ARM_REACH = 2.4;

function makeProps(scene) {
  const mats = new Map();
  const mat = (hex, emissive = 0) => {
    const k = hex + emissive;
    if (!mats.has(k)) { const m = toonMaterial(scene, `hands_${k}`, Color3.FromHexString(hex).toLinearSpace(), { emissive }); m.backFaceCulling = false; mats.set(k, m); }
    return mats.get(k);
  };
  const made = [];
  const part = (mesh, hex, parent, x = 0, y = 0, z = 0, emissive = 0) => {
    mesh.material = mat(hex, emissive); mesh.parent = parent; mesh.position.set(x, y, z); mesh.isPickable = false; return mesh;
  };
  const group = (name) => { const n = new TransformNode(`prop_${name}`, scene); n.setEnabled(false); made.push(n); return n; };
  const box = (n, w, h, d) => MeshBuilder.CreateBox(n, { width: w, height: h, depth: d }, scene);
  const cyl = (n, h, d, more) => MeshBuilder.CreateCylinder(n, { height: h, diameter: d, tessellation: 12, ...more }, scene);
  const ball = (n, d) => MeshBuilder.CreateSphere(n, { diameter: d, segments: 8 }, scene);

  const penlight = group("penlight");
  part(cyl("pen", 0.11, 0.016), "#2E3440", penlight, 0, 0.055, 0);
  part(ball("lamp", 0.014), "#FFF3B0", penlight, 0, -0.004, 0, 1);
  const beam = part(cyl("beam", 0.09, 0, { diameterBottom: 0.004, diameterTop: 0.05 }), "#FFF3B0", penlight, 0, -0.05, 0, 1);
  beam.visibility = 0.3; beam.rotation.x = Math.PI;
  // The bag and mask: the mask sits on the face, the bag stands off it toward the crown.
  const mask = group("mask");
  const cushion = part(cyl("cushion", 0.045, 0, { diameterBottom: 0.11, diameterTop: 0.05 }), "#BFD8E8", mask, 0, 0.022, 0);
  part(cyl("elbow", 0.05, 0.028), "#E8E4DA", mask, 0, 0.065, 0);
  const bag = group("bvmBag");
  const balloon = part(ball("balloon", 0.12), "#3F6FA8", bag);
  balloon.scaling.set(1, 1, 1.55);
  const cuff = group("cuff");
  part(cyl("wrap", 0.13, 0.135), "#2E3440", cuff);
  part(box("tag", 0.05, 0.11, 0.006), "#8A8F99", cuff, 0, 0, 0.069);
  const bulb = group("bulb");
  const squeezy = part(ball("pumpBulb", 0.055), "#16161A", bulb); squeezy.scaling.y = 1.4;
  part(cyl("valve", 0.025, 0.018), "#C7CBD1", bulb, 0, 0.048, 0);
  const ox = group("ox");
  part(box("clip", 0.034, 0.055, 0.042), "#26344F", ox);
  part(box("screen", 0.02, 0.03, 0.002), "#8CE0A0", ox, 0, 0.004, 0.023, 1);
  const steth = group("steth");
  part(cyl("piece", 0.018, 0.045), "#C7CBD1", steth);
  part(cyl("tube", 0.16, 0.01), "#16161A", steth, 0, 0.08, 0.02);

  // Sizes are an adult's: hand about 18 cm wrist to fingertip, forearm 26 cm elbow to wrist, cuff 7 cm across.
  /** A gloved hand and forearm along +z, with jointed fingers posed from HAND_POSES. */
  function arm(name) {
    const n = group(`arm_${name}`);
    // The cuff laps over the glove's cut edge, wide enough that the wrist never pokes through it as the fingers move.
    const sleeve = part(cyl("sleeve", 0.248, 0.079, { diameterBottom: 0.09, diameterTop: 0.072 }), "#26344F", n, 0, -0.013, -0.196); sleeve.rotation.x = Math.PI / 2;
    const hand = { n, side: name === "L" ? -1 : 1, dirs: null, at: null, glove: null, hex: GLOVE,
      /** A longer sleeve, for a straight arm that runs out of the bottom of the picture. */
      stretch(k) { sleeve.scaling.y = k; sleeve.position.z = -0.072 - 0.124 * k; },
      /** Glove or bare skin: the same hand mesh, recolored. */
      paint(hex) { if (hex === hand.hex) return; hand.hex = hex; if (hand.glove) hand.glove.mesh.material = mat(hex); } };
    poseHand(hand, HAND_POSES.open, 1);
    loadGlove().then((data) => {
      if (n.isDisposed()) return;
      hand.glove = createGlove(scene, data, hand.side);
      part(hand.glove.mesh, hand.hex, n);
      poseHand(hand, HAND_POSES.open, 0);
    });
    return hand;
  }
  return { penlight, mask, cushion, bag, balloon, cuff, bulb, squeezy, ox, steth, L: arm("L"), R: arm("R"),
    dispose: () => { for (const n of made) n.dispose(); for (const m of mats.values()) m.dispose(); } };
}

/** Move a hand's fingers toward a captured pose; k = 1 snaps. */
export function poseHand(hand, pose, k) {
  hand.dirs ??= pose.map((d) => d.slice());
  let moved = 0;
  for (let i = 0; i < 20; i++) {
    const d = hand.dirs[i];
    for (let a = 0; a < 3; a++) { const step = (pose[i][a] - d[a]) * k; d[a] += step; moved += Math.abs(step); }
  }
  // Re-skinning costs a few thousand vertices, so a hand holding still is left alone.
  if (!hand.glove || (moved < 0.002 && hand.posed)) return;
  hand.posed = true;
  hand.glove.pose(hand.dirs.map((d) => V(d[0] * hand.side, d[1], d[2]).normalize()));
}

/** Whether both gloves are already on, or both have come on by this point of the glove animation. */
function glovedHands(sceneUi, act, u) {
  if (act?.name === "gloves") return u >= 0.9;
  if (act?.name === "ungloves") return u < 0.4;
  return !!sceneUi.hands.gloves;
}

/** A pose between two captured ones, t from 0 to 1. */
export const mixPose = (a, b, t) => a.map((d, i) => d.map((v, j) => v + (b[i][j] - v) * t));

/** Point a node's +y along `dir`. */
function alongY(node, dir) {
  node.rotationQuaternion ??= new Quaternion();
  const d = dir.normalizeToNew(), axis = Vector3.Cross(UP, d);
  if (axis.length() < 1e-4) Quaternion.RotationAxisToRef(V(1, 0, 0), d.y > 0 ? 0 : Math.PI, node.rotationQuaternion);
  else Quaternion.RotationAxisToRef(axis.normalize(), Math.acos(Math.max(-1, Math.min(1, d.y))), node.rotationQuaternion);
}

export function createHandsOn({ scene, patient, skin }) {
  const props = makeProps(scene);
  const bare = bareHex(skin);
  const show = (n, on, at) => { n.setEnabled(on); if (on && at) n.position.copyFrom(at); };
  let t = 0, seen = null, act = null, cotWas = null, lastTask = null, out = { L: null, R: null };
  let held = null; // hands placed by a hands-on interaction (../interact/), which wins over everything else

  /** The player's one-off actions, from the record of what was done. */
  function watch({ events, partnerDid, cot, rt }) {
    seen ??= events.length;
    for (const e of events.slice(seen)) {
      let name = null, dur = 1.4;
      // Waking and going under are recorded as responses too: only your own check moves your hands.
      if (e.kind === "finding" && e.what === "response" && e.by === "player") [name, dur] = ["rouse", rt?.pres?.cons === "awake" ? 2.4 : 4];
      else if (e.kind === "finding" && e.what === "pupils") [name, dur] = ["pupils", 3.2];
      else if ((e.kind === "attach" || e.kind === "detach") && e.id === "bpcuff" && !partnerDid) [name, dur] = ["cuff", 2.4];
      else if ((e.kind === "attach" || e.kind === "detach") && e.id === "pulseox" && !partnerDid) name = "ox";
      else if (e.kind === "ppe" && e.id === "gloves") [name, dur] = e.on ? ["gloves", GLOVES_ON_S] : ["ungloves", GLOVES_OFF_S];
      if (name) act = { name, dur, t0: t, deep: name === "rouse" && dur > 3 };
    }
    seen = events.length;
    if (cot) {
      const now = JSON.stringify([cot.state.site, cot.state.heightIndex, cot.state.strapped, cot.state.railL, cot.state.brake]);
      if (cotWas && cotWas !== now) act = { name: "cot", dur: 0.9, t0: t };
      cotWas = now;
    }
    if (act && t - act.t0 > act.dur) act = null;
  }

  /** Where the player's two hands are wanted now: { L, R, grip } or null for hands out of view. */
  function playerWants(ctx, s, near, eye, forward) {
    const h = ctx.sceneUi.hands, k = s.scale ?? 1, plus = (v, x, y, z) => v.add(V(x * k, y * k, z * k));
    const a = act, u = a ? (t - a.t0) / a.dur : 0;
    // Gloves: one hand held out, fingers spread, the other pinching the cuff and drawing it up over
    // the wrist; then the other hand. Off: pinched at the wrist and peeled off over the fingers.
    if (a?.name === "gloves" || a?.name === "ungloves") {
      const f = V(forward.x, 0, forward.z).normalize(), r = Vector3.Cross(UP, f).normalize();
      // Facing a wall the hands come in closer and pull across instead of forward, so they stay this side of it.
      const wall = scene.pickWithRay(new Ray(eye.add(V(0, -0.36, 0)), f, 0.7), (m) => m.checkCollisions && m.isEnabled());
      const free = wall?.hit ? wall.distance - 0.12 : 1; // 0.12: fingers past the point they are placed at
      const ahead = Math.max(0.12, Math.min(0.36, free - 0.1)), room = Math.max(0, Math.min(1, (free - ahead) / 0.16));
      const base = eye.add(f.scale(ahead)).addInPlace(V(0, -0.36, 0));
      const second = u >= 0.5, v = (u % 0.5) / 0.5, on = a.name === "gloves";
      const pull = on ? 0.09 - 0.17 * smooth(v / 0.85) : -0.08 + 0.24 * smooth(v / 0.85);
      const worn = (second ? "R" : "L"), puller = second ? "L" : "R";
      const at = base.add(r.scale(second ? 0.05 : -0.05));
      const w = { grip: 0.2 };
      w[worn] = at.add(f.scale(0.02 * Math.sin(v * 20) * (on ? 1 : 0) * room));
      w[puller] = at.add(f.scale(pull * room)).addInPlace(r.scale((second ? -1 : 1) * (0.025 + Math.max(0, pull) * (1 - room)))).addInPlace(V(0, 0.03, 0));
      if (worn === "L") { w.poseL = "open"; w.pose = "pinch"; } else { w.pose = "open"; w.poseL = "pinch"; }
      return w;
    }
    if (ctx.holdingCot || ctx.cotLoading || a?.name === "cot") {
      const pts = ctx.cotHandle?.();
      return pts ? { L: pts[0], R: pts[1], grip: 1 } : null;
    }
    // A bag or the monitor, by its handle: down to it and up to the chest, or the other way to put it
    // down. The floor is out of arm's reach and often out of the picture, so the hands stop short of
    // the handle, low in the view and toward it.
    if (a?.name === "kit") {
      const r = ctx.camera.getDirection(Vector3.Right()), up = ctx.camera.getDirection(UP), f = ctx.camera.getDirection(Vector3.Forward());
      const d = a.at.subtract(eye), ahead = Math.max(0.3, Math.min(0.55, Vector3.Dot(d, f)));
      const handle = eye.add(f.scale(ahead))
        .addInPlace(r.scale(Math.max(-0.2, Math.min(0.2, Vector3.Dot(d, r)))))
        .addInPlace(up.scale(Math.max(-0.42 * ahead, Math.min(0.1, Vector3.Dot(d, up)))));
      const chest = eye.add(f.scale(0.34)).addInPlace(up.scale(-0.15));
      const at = a.lifting ? Vector3.Lerp(handle, chest, smooth((u - 0.4) / 0.6)) : Vector3.Lerp(chest, handle, smooth(u / 0.7));
      const half = r.scale(0.07);
      return { L: at.subtract(half), R: at.add(half), grip: a.lifting ? (u > 0.25 ? 1 : 0.2) : (u < 0.75 ? 1 : 0.2) };
    }
    if (!near) return null;
    // Moving the patient by hand: under the arms and, with a second rescuer, at the knees.
    if (ctx.carryGrip) {
      const g = carryGripSites(s, ctx.carryGrip.two), grip = ctx.carryGrip.grip ?? 1;
      const pose = grip > 0.6 ? "wrap" : "open";
      return { L: g.L, R: g.R, grip, pose, poseL: pose };
    }
    // No answer to the shake: knuckles rubbed hard on the breastbone, the other hand steadying the shoulder.
    if (a?.name === "rouse" && a.deep && u > 0.45) {
      const w = (t - a.t0) * 16;
      return { L: plus(s.shoulderL, 0, 0.02, 0), R: plus(s.chest, 0.018 * Math.cos(w), 0.045, 0.028 * Math.sin(w)), grip: 1, pose: "wrap", poseL: "rest" };
    }
    if (a?.name === "rouse") { const k = 0.035 * Math.sin((t - a.t0) * 14) * (u > 0.2 ? 1 : 0); return { L: plus(s.shoulderL, 0, k, 0), R: plus(s.shoulderR, 0, -k, 0), grip: 0.6, pose: "wrap" }; }
    if (a?.name === "pupils") { const eye = u < 0.5 ? s.eyeL : s.eyeR; return { L: plus(eye, 0, 0.04, 0), R: plus(eye, 0.03, 0.12, 0), grip: 1, light: eye, pose: "pinch", poseL: "cradle" }; }
    if (a?.name === "cuff") { const c = Math.cos(u * 12), d = Math.sin(u * 12); return { L: plus(s.armL, 0.07 * c, 0.05 + 0.04 * d, 0), R: plus(s.armL, -0.07 * c, 0.04, 0.05 * d), grip: 0.7, pose: "packet" }; }
    if (a?.name === "ox") return { L: plus(s.fingerR, 0.06, 0.02, 0), R: plus(s.fingerR, 0, 0.04, 0), grip: 0.7, pose: "pinch" };
    // Head tilt: a palm on the forehead pressing back, fingertips under the bony chin lifting it.
    if (h.airway === "headTilt") return { L: s.forehead, R: s.chin, grip: 0.35, gripL: 0.1, pose: "pinch", poseL: "open" };
    // Jaw thrust: from above the head, fingers hooked behind both angles of the jaw.
    if (h.airway === "jawThrust") return { L: s.jawL, R: s.jawR, grip: 0.6, gripL: 0.6 };
    // Rolling: you reach across to the FAR shoulder and the FAR hip and pull them toward you, so
    // the hands are on the side opposite the one they are going onto. Both gripping, hard.
    if (h.rolling) {
      // `rollSide` is the side in play: the one they are going onto, or the one they are coming off.
      // The hands are always on the other one, because that is the side you can reach and pull.
      const far = h.rollSide === "left" ? "R" : "L";
      return { L: s[`shoulder${far}`], R: s[`hip${far}`], grip: 0.9, gripL: 0.9, pose: "wrap", poseL: "wrap" };
    }
    // Compressions: heel of one hand on the breastbone, the other laced over it, elbows high over
    // the chest so the arms come straight down, pushed in as far as the press has got.
    if (h.compressing) {
      const c = s.chest.subtract(UP.scale(h.push));
      const right = ctx.camera.getDirection(Vector3.Right()), up = ctx.camera.getDirection(UP);
      const shoulder = (side) => eye.add(right.scale(side * 0.19)).addInPlace(up.scale(-0.3));
      return { L: plus(c, 0.012, 0, 0), R: plus(c, -0.012, 0.025, 0), grip: 0.3, pose: "open", poseL: "open",
        elbowL: shoulder(-1), elbowR: shoulder(1), reach: ARM_REACH };
    }
    if (ctx.sceneUi.bagging) {
      const k = h.squeezing ? 1 : 0, w = taskHands("bvm", s, t, 0, k).hands;
      return { L: w[0], R: w[1], grip: k, gripL: 0.7, bag: k, pose: mixPose(HAND_POSES.open, HAND_POSES.bagSqueeze, 0.45 + 0.55 * k), poseL: "cradle" };
    }
    if (h.steth || h.pumping || h.releasing) {
      const bulbAt = plus(s.elbowL, 0.14, 0.14, 0.02);
      return { L: h.steth ? plus(s.elbowL, 0, 0.035, 0) : null, R: bulbAt, grip: h.pumping ? 0.5 + 0.5 * Math.sin(t * 9) : 0.5, gripL: 0.3, poseL: "palpate",
        bulb: bulbAt, turn: h.releasing ? Math.sin(t * 3) * 0.5 : 0 };
    }
    return null;
  }

  // The elbows are placed in the view's own frame, below it and to each side, so the forearms come
  // up from the bottom of the picture whether the player stands, looks down or kneels over a face.
  function placePlayer(want, eye, camera, dt) {
    const right = camera.getDirection(Vector3.Right()), up = camera.getDirection(UP), forward = camera.getDirection(Vector3.Forward());
    for (const side of ["L", "R"]) {
      const arm = props[side], to = want?.[side];
      const elbow = want?.[`elbow${side}`] ?? eye.add(forward.scale(0.06)).addInPlace(right.scale(side === "L" ? -0.22 : 0.22)).addInPlace(up.scale(-0.4));
      if (!to) { arm.n.setEnabled(false); arm.at = null; continue; }
      arm.at ??= eye.add(forward.scale(0.3)).addInPlace(V(0, -0.4, 0));
      arm.at = Vector3.Lerp(arm.at, to, ease(12, dt));
      const dir = arm.at.subtract(elbow).normalize();
      arm.n.setEnabled(true);
      arm.n.position.copyFrom(arm.at.subtract(dir.scale(0.07)));
      arm.n.lookAt(arm.n.position.add(dir));
      arm.n.rotation.z = side === "R" ? (want.turn ?? 0) : 0;
      // A named or blended pose from the reference footage, else open to wrapped by how hard the grip is.
      let pose = (side === "L" ? want.poseL ?? (want.gripL === undefined ? want.pose : null) : want.pose) ?? null;
      if (typeof pose === "string") pose = HAND_POSES[pose];
      pose ??= mixPose(HAND_POSES.open, HAND_POSES.wrap, side === "L" ? want.gripL ?? want.grip : want.grip);
      poseHand(arm, pose, ease(14, dt));
      arm.stretch(want.reach ?? 1);
      out[side] = arm.at;
    }
  }

  /**
   * @param {object} ctx  { rt, sceneUi, events, partner, mover, foot, camera, cot, holdingCot, cotHandle }
   * @returns the partner's work on the patient ({ at, hands, key, prefer }) or null
   */
  function update(dt, ctx) {
    t += dt;
    const { sceneUi, partner, mover, rt, foot, camera } = ctx;
    if (!sceneUi || !rt) return null;
    const visible = patient.root.isEnabled();
    const s = bodySites(patient);
    // Equipment held on or against the patient follows a child's smaller body too.
    const k = s.scale ?? 1;
    for (const n of [props.mask, props.bag, props.cuff, props.ox, props.steth, props.bulb]) n.scaling.setAll(k);
    const job = partner?.job ?? null;
    const partnerDid = /attach|vitals/.test(job?.task.id ?? lastTask ?? "");
    lastTask = job?.task.id ?? null;
    watch({ events: ctx.events, partnerDid, cot: ctx.cot, rt: ctx.rt });

    // The partner: the job in hand, or else the bagging they were left doing.
    const partnerBags = !!mover && !job && !sceneUi.bagging && rt.state.doses.some((d) => d.id === "bvm");
    // Second rescuer: the player seals the mask with both hands and the partner, kneeling at the
    // side of the head, works the bag in both of theirs.
    const helper = !!mover && !job && !!sceneUi.hands.bagHelper;
    const breathing = rt.pres.breathPhase < 0.4 ? Math.sin((rt.pres.breathPhase / 0.4) * Math.PI) : 0;
    const id = job?.task.id ?? (partnerBags ? "bvm" : null);
    const defaultBag = () => taskHands("bvm", s, t, 0, 0).hands[1];
    let work = null;
    if (id && visible) {
      work = taskHands(id, s, t, job ? 1 - job.left / job.task.dur : 1, partnerBags ? breathing : 0);
      work.squeeze = partnerBags ? breathing : 0;
      work.prefer = work.at;
      // Standing clear (or not started yet): still kneeling there, both hands off the chest.
      if (id === "cpr" && !partner.compressing) {
        work.hands = [s.chest.add(V(0.1, 0.22, 0)), s.chest.add(V(-0.1, 0.22, 0))];
        work.compress = false;
      } else if (id === "cpr" && partner.lifting) {
        // The swap ask lifts the hands a little while the compressions carry on.
        work.hands = [s.chest.add(V(0.1, 0.09, 0)), s.chest.add(V(-0.1, 0.09, 0))];
        work.compress = false;
      }
    } else if (helper && visible) {
      const b = held?.bagAt ?? defaultBag(), k = sceneUi.hands.squeezing ? 1 : 0;
      const across = Vector3.Cross(UP, s.chest.subtract(s.mouth)).normalize().scale(0.06 * (1 - 0.3 * k));
      work = { at: s.mouth, hands: [b.add(across), b.subtract(across)], key: "head", bag: true, squeeze: k };
      work.prefer = work.at;
    }

    const eye = foot?.active ? camera.globalPosition : null;
    const near = !!eye && visible && Vector3.Distance(eye, s.chest) < sceneUi.reach + 0.6;
    const forward = eye ? camera.getForwardRay(1).direction : V(0, 0, 1);
    const want = held ?? (eye ? playerWants(ctx, s, near, eye, forward) : null);
    placePlayer(want, eye ?? Vector3.Zero(), camera, dt);
    // Gloved or bare, hand by hand: while gloves go on or off, each changes when its cuff is drawn.
    // A gloved hand on a bleeding patient takes blood onto the nitrile (wearGrime.js).
    const u = act ? (t - act.t0) / act.dur : 0;
    const bleeding = (rt.patient?.activeBleedRate ?? 0) > 0 || !!rt.pres?.signs?.bleeding;
    const touching = bleeding && near && glovedHands(sceneUi, act, u) && !!(want?.L || want?.R);
    if (touching) ctx.wear?.touchBleeding(dt);
    const blood = ctx.wear?.state?.gloveBlood ?? 0;
    for (const side of ["L", "R"]) {
      const first = side === "L";
      let gloved = !!sceneUi.hands.gloves;
      if (act?.name === "gloves") gloved = u > (first ? 0.4 : 0.9);
      if (act?.name === "ungloves") gloved = u < (first ? 0.4 : 0.9);
      props[side].paint(gloved ? gloveHex(GLOVE, blood) : bare);
    }

    // Things held and things left on the patient.
    const theirs = !!work && mover?.mode === "working";
    const pHands = theirs ? work.hands : null;
    const h = sceneUi.hands;
    const light = want?.light ?? (theirs ? work.light : null);
    const holder = want?.light ? out.R : pHands?.[0];
    show(props.penlight, !!light && !!holder, holder);
    if (light && holder) alongY(props.penlight, holder.subtract(light));
    const masked = visible && (sceneUi.bagging || partnerBags || (theirs && !!work.bag));
    // A hands-on mask (../interact/bvmSession.js) is where the player put it, pressed as hard as they press.
    const maskAt = held?.maskAt ?? s.mouth;
    show(props.mask, masked, maskAt);
    if (masked) {
      const off = s.mouth.subtract(patient.joints.Head.getAbsolutePosition()).normalize();
      alongY(props.mask, off);
      props.cushion.scaling.y = 1 - 0.25 * Math.min(1, held?.maskPress ?? 0.6);
      const bagAt = held?.bagAt ?? defaultBag();
      show(props.bag, true, bagAt);
      const k = want?.bag ?? (partnerBags ? breathing : 0);
      props.balloon.scaling.set(1 - 0.35 * k, 1 - 0.35 * k, 1.55);
      props.bag.lookAt(maskAt);
    } else props.bag.setEnabled(false);
    const arm = patient.joints.LowerArm_L.getAbsolutePosition().subtract(patient.joints.UpperArm_L.getAbsolutePosition());
    show(props.cuff, visible && h.cuff, s.armL); if (h.cuff) alongY(props.cuff, arm);
    show(props.ox, visible && h.ox, s.fingerR); if (h.ox) alongY(props.ox, arm);
    show(props.steth, visible && h.steth, s.elbowL);
    const bulbAt = want?.bulb ? out.R : s.elbowL.add(V(0.14, 0.03, 0.02));
    show(props.bulb, visible && h.cuff, bulbAt);
    props.squeezy.scaling.x = props.squeezy.scaling.z = h.pumping ? 0.75 + 0.25 * Math.sin(t * 9) : 1;
    return work;
  }

  return { update, props, get acting() { return act?.name ?? null; }, dispose: props.dispose,
    /** The player's hands on a carry handle at `at` (world): lifting it, or else setting it down. */
    lift(at, lifting) { act = { name: "kit", dur: 1.1, t0: t, at: at.clone(), lifting }; },
    /** { L, R, pose, poseL, grip } in world space, or null to give the hands back. */
    hold(want) { held = want; } };
}
