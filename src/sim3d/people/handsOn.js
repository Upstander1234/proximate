// handsOn.js: the hands-on work seen in the 3D call. It reads what is really going on (the
// partner's job and its timer, the player's devices and keys, the call's event record, the kit
// and the cot) and shows it: the partner's hands on the right part of the patient, the player's
// own gloved hands, and the things held. It changes no timing and no outcome.
import { Vector3, MeshBuilder, TransformNode, Color3, Quaternion } from "@babylonjs/core";
import { toonMaterial } from "../render/toon.js";
import { HAND_POSES } from "./handPoses.js";

const V = (x, y, z) => new Vector3(x, y, z);
const ease = (rate, dt) => 1 - Math.exp(-rate * dt);
const UP = V(0, 1, 0);

/** Where things are on the patient, in the world. Offsets are in each joint's own frame. */
export function bodySites(patient) {
  const j = patient.joints, f = patient.face;
  const on = (node, x, y, z) => { node.computeWorldMatrix(true); return Vector3.TransformCoordinates(V(x, y, z), node.getWorldMatrix()); };
  const mid = (a, b) => Vector3.Center(j[a].getAbsolutePosition(), j[b].getAbsolutePosition());
  return {
    mouth: on(j.Head, ...(f?.mouth ?? [0, 0, 0.1])), nose: on(j.Head, ...(f?.nose ?? [0, 0.034, 0.104])), // measured on the models
    eyeL: on(j.Head, ...(f?.eye ?? [0.035, 0.07, 0.095])), eyeR: on(j.Head, -(f?.eye[0] ?? 0.035), ...(f?.eye.slice(1) ?? [0.07, 0.095])),
    shoulderL: on(j.UpperArm_L, 0, -0.03, 0.05), shoulderR: on(j.UpperArm_R, 0, -0.03, 0.05),
    armL: mid("UpperArm_L", "LowerArm_L"), elbowL: on(j.LowerArm_L, 0, 0, 0.05),
    fingerR: on(j.Hand_R, 0, -0.075, 0.005), chest: on(j.Spine, 0, 0.22, 0.12),
  };
}

/** The two hand places of a partner task, p = fraction of the job done. */
function taskHands(id, s, t, p, squeeze) {
  const near = (v, x, y, z) => v.add(V(x, y, z));
  const wrap = (c) => [near(c, 0.07 * Math.cos(t * 5), 0.05 + 0.04 * Math.sin(t * 5), 0), near(c, -0.07 * Math.cos(t * 5), 0.03, 0.04 * Math.sin(t * 5))];
  if (id === "vitals") id = p < 0.55 ? "attachBpCuff" : "attachPulseOx";
  if (id === "attachBpCuff") return { at: s.armL, hands: wrap(s.armL), key: "arm" };
  if (id === "attachPulseOx") return { at: s.fingerR, hands: [near(s.fingerR, 0, 0.04, 0), near(s.fingerR, 0.05, 0.02, 0.05)], key: "finger" };
  if (id === "assessPupils") {
    const eye = Math.sin(t * 2.2) > 0 ? s.eyeL : s.eyeR;
    return { at: s.eyeL, hands: [near(eye, 0, 0.11, 0), near(s.eyeR, 0, 0.045, -0.02)], key: "head", light: eye };
  }
  // Bag and mask: one hand seals the mask, the other works the bag above it.
  return { at: s.mouth, hands: [near(s.mouth, 0, 0.07, 0), near(s.mouth, 0, 0.2 - 0.05 * squeeze, 0).addInPlace(s.chest.subtract(s.mouth).normalize().scale(-0.12))], key: "head", bag: true };
}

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
  part(cyl("cushion", 0.045, 0, { diameterBottom: 0.11, diameterTop: 0.05 }), "#BFD8E8", mask, 0, 0.022, 0);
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

  /** A gloved hand and forearm along +z, with jointed fingers posed from HAND_POSES. */
  function arm(name) {
    const n = group(`arm_${name}`);
    const sleeve = part(cyl("sleeve", 0.28, 0.064, { diameterBottom: 0.078, diameterTop: 0.056 }), "#26344F", n, 0, 0, -0.23); sleeve.rotation.x = Math.PI / 2;
    const wrist = part(cyl("wrist", 0.08, 0.05), "#6B54B4", n, 0, 0, -0.075); wrist.rotation.x = Math.PI / 2;
    const bones = BONE_SIZE.map(([len, radius], i) => part(MeshBuilder.CreateCapsule(`bone${i}`, { height: len + 2 * radius, radius, tessellation: 8, subdivisions: 1, capSubdivisions: 3 }, scene), "#6B54B4", n));
    const hand = { n, bones, side: name === "L" ? -1 : 1, dirs: null, at: null };
    poseHand(hand, HAND_POSES.open, 1);
    return hand;
  }
  return { penlight, mask, bag, balloon, cuff, bulb, squeezy, ox, steth, L: arm("L"), R: arm("R"),
    dispose: () => { for (const n of made) n.dispose(); for (const m of mats.values()) m.dispose(); } };
}

// Bone length and radius in meters, in HAND_POSES order (thumb, then index to little finger).
// Approximate adult hand with a glove; no anchor.
const BONE_SIZE = [[0.035, 0.014], [0.042, 0.013], [0.032, 0.0115], [0.026, 0.0105]].concat(
  [[0.088, 0.04, 0.025, 0.022], [0.085, 0.044, 0.028, 0.023], [0.08, 0.041, 0.027, 0.022], [0.076, 0.032, 0.021, 0.021]]
    .flatMap(([a, b, c, d]) => [[a, 0.0135], [b, 0.0105], [c, 0.0095], [d, 0.0088]]));
const WRIST_Z = -0.06; // keeps straight fingertips near z = 0.09 to 0.11, where the placement code expects them

/** Move a hand's fingers toward a captured pose; k = 1 snaps. */
export function poseHand(hand, pose, k) {
  hand.dirs ??= pose.map((d) => d.slice());
  let at = null;
  for (let i = 0; i < 20; i++) {
    const d = hand.dirs[i];
    for (let a = 0; a < 3; a++) d[a] += (pose[i][a] - d[a]) * k;
    const dir = V(d[0] * hand.side, d[1], d[2]).normalize();
    if (i % 4 === 0) at = V(0, 0, WRIST_Z); // each chain starts at the wrist
    const len = BONE_SIZE[i][0], end = at.add(dir.scale(len));
    alongY(hand.bones[i], dir);
    hand.bones[i].position.copyFrom(at.addInPlace(end).scaleInPlace(0.5));
    at = end;
  }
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

export function createHandsOn({ scene, patient }) {
  const props = makeProps(scene);
  const show = (n, on, at) => { n.setEnabled(on); if (on && at) n.position.copyFrom(at); };
  let t = 0, seen = null, act = null, kitWas = null, cotWas = null, lastTask = null, out = { L: null, R: null };
  let held = null; // hands placed by a hands-on interaction (../interact/), which wins over everything else

  /** The player's one-off actions, from the record of what was done. */
  function watch({ events, partnerDid, kit, cot }) {
    seen ??= events.length;
    for (const e of events.slice(seen)) {
      let name = null, dur = 1.4;
      if (e.kind === "finding" && e.what === "response") [name, dur] = ["rouse", 2.4];
      else if (e.kind === "finding" && e.what === "pupils") [name, dur] = ["pupils", 3.2];
      else if ((e.kind === "attach" || e.kind === "detach") && e.id === "bpcuff" && !partnerDid) [name, dur] = ["cuff", 2.4];
      else if ((e.kind === "attach" || e.kind === "detach") && e.id === "pulseox" && !partnerDid) name = "ox";
      if (name) act = { name, dur, t0: t };
    }
    seen = events.length;
    if (kit) { if (kitWas && kitWas !== kit.where) act = { name: "kit", dur: 1.1, t0: t, at: kit.position().add(V(0, 0.2, 0)) }; kitWas = kit.where; }
    if (cot) {
      const now = JSON.stringify([cot.state.site, cot.state.height, cot.state.straps, cot.state.brake]);
      if (cotWas && cotWas !== now) act = { name: "cot", dur: 0.9, t0: t };
      cotWas = now;
    }
    if (act && t - act.t0 > act.dur) act = null;
  }

  /** Where the player's two hands are wanted now: { L, R, grip } or null for hands out of view. */
  function playerWants(ctx, s, near) {
    const h = ctx.sceneUi.hands, plus = (v, x, y, z) => v.add(V(x, y, z));
    const a = act, u = a ? (t - a.t0) / a.dur : 0;
    if (ctx.holdingCot || a?.name === "cot") {
      const pts = ctx.cotHandle?.();
      return pts ? { L: pts[0], R: pts[1], grip: 1 } : null;
    }
    if (a?.name === "kit") return { L: plus(a.at, -0.12, 0, 0), R: plus(a.at, 0.12, 0, 0), grip: u > 0.5 ? 1 : 0 };
    if (!near) return null;
    if (a?.name === "rouse") { const k = 0.035 * Math.sin((t - a.t0) * 14) * (u > 0.2 ? 1 : 0); return { L: plus(s.shoulderL, 0, k, 0), R: plus(s.shoulderR, 0, -k, 0), grip: 0.6, pose: "wrap" }; }
    if (a?.name === "pupils") { const eye = u < 0.5 ? s.eyeL : s.eyeR; return { L: plus(eye, 0, 0.04, 0), R: plus(eye, 0.03, 0.12, 0), grip: 1, light: eye, pose: "pinch", poseL: "cradle" }; }
    if (a?.name === "cuff") { const c = Math.cos(u * 12), d = Math.sin(u * 12); return { L: plus(s.armL, 0.07 * c, 0.05 + 0.04 * d, 0), R: plus(s.armL, -0.07 * c, 0.04, 0.05 * d), grip: 0.7, pose: "packet" }; }
    if (a?.name === "ox") return { L: plus(s.fingerR, 0.06, 0.02, 0), R: plus(s.fingerR, 0, 0.04, 0), grip: 0.7, pose: "pinch" };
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

  function placePlayer(want, eye, forward, dt) {
    const right = Vector3.Cross(UP, forward).normalize();
    for (const side of ["L", "R"]) {
      const arm = props[side], to = want?.[side];
      const elbow = eye.add(forward.scale(0.12)).addInPlace(right.scale(side === "L" ? -0.27 : 0.27)).addInPlace(V(0, -0.48, 0));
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
      out[side] = arm.at;
    }
  }

  /**
   * @param {object} ctx  { rt, sceneUi, events, partner, mover, foot, camera, kit, cot, holdingCot, cotHandle }
   * @returns the partner's work on the patient ({ at, hands, key, prefer }) or null
   */
  function update(dt, ctx) {
    t += dt;
    const { sceneUi, partner, mover, rt, foot, camera } = ctx;
    if (!sceneUi || !rt) return null;
    const visible = patient.root.isEnabled();
    const s = bodySites(patient);
    const job = partner?.job ?? null;
    const partnerDid = /attach|vitals/.test(job?.task.id ?? lastTask ?? "");
    lastTask = job?.task.id ?? null;
    watch({ events: ctx.events, partnerDid, kit: ctx.kit, cot: ctx.cot });

    // The partner: the job in hand, or else the bagging they were left doing.
    const partnerBags = !!mover && !job && !sceneUi.bagging && rt.state.doses.some((d) => d.id === "bvm");
    const breathing = rt.pres.breathPhase < 0.4 ? Math.sin((rt.pres.breathPhase / 0.4) * Math.PI) : 0;
    const id = job?.task.id ?? (partnerBags ? "bvm" : null);
    let work = null;
    if (id && visible) {
      work = taskHands(id, s, t, job ? 1 - job.left / job.task.dur : 1, partnerBags ? breathing : 0);
      work.squeeze = partnerBags ? breathing : 0;
      work.prefer = work.at;
    }

    const eye = foot?.active ? camera.globalPosition : null;
    const near = !!eye && visible && Vector3.Distance(eye, s.chest) < sceneUi.reach + 0.6;
    const want = held ?? (eye ? playerWants(ctx, s, near) : null);
    placePlayer(want, eye ?? Vector3.Zero(), eye ? camera.getForwardRay(1).direction : V(0, 0, 1), dt);

    // Things held and things left on the patient.
    const theirs = !!work && mover?.mode === "working";
    const pHands = theirs ? work.hands : null;
    const h = sceneUi.hands;
    const light = want?.light ?? (theirs ? work.light : null);
    const holder = want?.light ? out.R : pHands?.[0];
    show(props.penlight, !!light && !!holder, holder);
    if (light && holder) alongY(props.penlight, holder.subtract(light));
    const masked = visible && (sceneUi.bagging || partnerBags || (theirs && !!work.bag));
    show(props.mask, masked, s.mouth);
    if (masked) {
      const off = s.mouth.subtract(patient.joints.Head.getAbsolutePosition()).normalize();
      alongY(props.mask, off);
      const bagAt = taskHands("bvm", s, t, 0, 0).hands[1];
      show(props.bag, true, bagAt);
      const k = want?.bag ?? (partnerBags ? breathing : 0);
      props.balloon.scaling.set(1 - 0.35 * k, 1 - 0.35 * k, 1.55);
      props.bag.lookAt(s.mouth);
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
    /** { L, R, pose, poseL, grip } in world space, or null to give the hands back. */
    hold(want) { held = want; } };
}
