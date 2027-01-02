// peopleAnim.js: drives the patient and the bystander each frame from pose.js. It reads the
// patient runtime (vitals, breath), where the crew are and who is speaking, and writes only
// joint angles and the bystander's place on the floor.
import { WALK_CYCLE_M } from "./clipPose.js";
import { Vector3, Matrix, Ray, Quaternion } from "@babylonjs/core";
import { bodyState, patientPose, bystanderPose, basePose } from "./pose.js";
import { createLimpState, observeLimp, limpPose } from "./limp.js";
import { dragLimpWeight } from "../call/dragPose.js";
import { leanPose } from "./sitLean.js";
import { sharedLensWeather } from "../render/lensWeather.js";
import { positionForPosture } from "../../call/position.js";
import { ROLL_RAD, approach, bodyRollQuat } from "./rollPose.js";
import { showArms } from "./showPose.js";
import { eyeGaze } from "./patientFace.js";

const PERSONAL_M = 0.95;    // closer than this and the bystander gives way
const RETURN_M = 1.7;       // and goes back once the crew is this far from where they stood
// A6: a frightened bystander wants to be nearer the patient than a calm one, and crowding beats
// giving the crew room. How near is family.js's own `wantDistance`; this is the band around it
// inside which they stop moving, so they do not jitter on the spot.
const DISTANCE_BAND_M = 0.25;
const STEP_SPEED = 0.9;     // m/s
const PACE_SPEED = 1.2;     // m/s, a restless walk [A]
const PACE_STOP_M = 2.4;    // the crew this close: a pacing patient stops and turns to them [G]
// [A] Head-tilt extension at the head joint, about 20 degrees: the sniffing-to-extended range for an
// adult; no measured anchor for the model's neck split between joints.
const HEAD_TILT_RAD = -0.35;
// A quarter turn is "on their side". The root is laid down by a pitch, and the roll is a turn
// about the body's own long axis applied BEFORE that pitch (rollPose.js, the same order as
// placeScene.layDown and the cot). Left is positive, right is negative.

const ease = (rate, dt) => 1 - Math.exp(-rate * dt);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/** Head turn toward a world point, in the frame of the spine (mirrored roots come out right). */
function headDir(person, world) {
  const { Spine, Head } = person.joints;
  Spine.computeWorldMatrix(true);
  const inv = Matrix.Invert(Spine.getWorldMatrix());
  return Vector3.TransformCoordinates(world, inv).subtract(Vector3.TransformCoordinates(Head.getAbsolutePosition(), inv));
}

function headTurn(person, world) {
  const d = headDir(person, world);
  const flat = Math.hypot(d.x, d.z), yaw = Math.atan2(d.x, d.z);
  if (Math.abs(yaw) > 2.2) return null; // behind them
  return [clamp(-Math.atan2(d.y, flat), -0.5, 0.6), clamp(yaw, -1.1, 1.1)];
}

export function createPeopleAnim({ scene, patient, posture: posture0, facing, bystander, painAt = null, legUp = false, holds = null, pace = null, seatTop = null, bystanderLean = null }) {
  // The posture can change mid-call: a patient sitting on a sofa gets laid flat on the floor
  // (life/apartmentSearch.js's lower), and the joints have to follow the root or they stay folded
  // into a sofa that is no longer under them.
  let posture = posture0;
  const airway = { k: 0, tilt: 0 };
  // How far over the body is, smoothed. The scene decides the target (call/sceneUi.js posture.lean);
  // this only keeps the body from snapping when a roll finishes.
  // A patient staged on a side is already over: starting from 0 would show them rolling at the first frame.
  const roll = { k: { left: 1, right: -1 }[positionForPosture(posture0)] ?? 0, baseQ: null, hostRolls: false };
  // A6: where the bystander wants to stand, in metres from the patient. Null until the runtime
  // publishes one, which is when the scene starts; until then they keep their staged spot.
  let wantDistance = null;
  let t = 0, levels = null, sceneUi = null, talkUntil = 0, byUntil = 0, talker = "player";
  const look = { pt: [0, 0], by: [0, 0] };
  const home = bystander ? bystander.root.position.clone() : null;
  let stride = 0, walking = 0, yaw = bystander?.root.rotation.y ?? 0;
  const limp = createLimpState();

  /** Hear who speaks: the player's questions, the answers, and the partner's lines. */
  function listen(ui) {
    if (ui === sceneUi || !ui) return;
    sceneUi = ui;
    const { ask, note } = ui;
    ui.ask = (text, o = {}) => {
      const heard = ask(text, o);
      if (heard.length || heard.pending) {
        talker = "player"; talkUntil = t + 6;
        if (o.toBystander || !levels?.awake) byUntil = t + 1.5 + Math.min(4, heard.reduce((n, h) => n + (h.say?.length ?? 0), 0) / 15);
      }
      return heard;
    };
    ui.note = (text) => { if (/^[A-Z]+: "/.test(text) && !/^YOU:/.test(text)) { talker = "partner"; talkUntil = t + 3; } return note(text); };
  }

  function turnHead(person, pose, state, target, weight, dt) {
    const want = (target && headTurn(person, target)) || [0, 0];
    const k = ease(4, dt);
    state[0] += (want[0] * weight - state[0]) * k;
    state[1] += (want[1] * weight - state[1]) * k;
    const h = (pose.a.Head ??= [0, 0, 0]);
    h[0] += state[0]; h[1] += state[1];
  }

  function blocked(from, dir, len) {
    const hit = scene.pickWithRay(new Ray(from.add(new Vector3(0, 0.6, 0)), dir, len), (m) => m.checkCollisions && m.isEnabled());
    return !!hit?.hit;
  }

  // A patient found pacing ("stand" with two ends): back and forth until the crew reach them, and
  // on their feet facing the crew from then on.
  const pacing = { on: !!pace, to: 1, stride: 0, yaw: null };
  function pacePatient(dt, crew, awake) {
    const at = patient.root.position;
    pacing.yaw ??= patient.root.rotation.y;
    const near = crew.map((c) => ({ c, d: Math.hypot(c.x - at.x, c.z - at.z) })).sort((a, b) => a.d - b.d)[0];
    if (!awake || near?.d < PACE_STOP_M) pacing.on = false;
    let to = pacing.on ? pace[pacing.to] : near?.d < 4 ? near.c : null;
    if (pacing.on && Math.hypot(to.x - at.x, to.z - at.z) < 0.1) { pacing.to = 1 - pacing.to; to = pace[pacing.to]; }
    if (!to || !awake) return false;
    const dx = to.x - at.x, dz = to.z - at.z, d = Math.hypot(dx, dz), off = wrap(Math.atan2(-dx, -dz) - pacing.yaw);
    pacing.yaw += Math.sign(off) * Math.min(Math.abs(off), 4 * dt);
    patient.root.rotation.y = pacing.yaw;
    facing?.set(-Math.sin(pacing.yaw), 0, -Math.cos(pacing.yaw));
    if (!pacing.on || Math.abs(off) > 0.6) return false;       // turned round before walking back
    const step = Math.min(d, PACE_SPEED * dt);
    at.x += (dx / d) * step; at.z += (dz / d) * step;
    pacing.stride += step / WALK_CYCLE_M;
    return true;
  }

  function moveBystander(dt, crew, ptAt, toHome = false) {
    const at = bystander.root.position;
    if (toHome && home && Math.hypot(home.x - at.x, home.z - at.z) > 0.05) {
      const dx = home.x - at.x, dz = home.z - at.z, d = Math.hypot(dx, dz);
      const step = Math.min(d, STEP_SPEED * dt);
      at.x += (dx / d) * step; at.z += (dz / d) * step;
      stride += step / WALK_CYCLE_M;
      return true;
    }
    const near = crew.map((c) => ({ c, d: Math.hypot(c.x - at.x, c.z - at.z) })).sort((a, b) => a.d - b.d)[0];
    let goal = null;
    // A6, and it comes FIRST: somebody frightened enough to crowd in does it whether or not they
    // are standing on the crew's feet, which is the whole reason they are in the way. The giving-way
    // and going-home rules below still apply once they are no longer crowding.
    if (wantDistance != null && ptAt) {
      const d = Math.hypot(ptAt.x - at.x, ptAt.z - at.z);
      if (Math.abs(d - wantDistance) > DISTANCE_BAND_M) {
        const k = (d - wantDistance) / (d || 1);
        const gx = at.x + (ptAt.x - at.x) * k, gz = at.z + (ptAt.z - at.z) * k;
        if (!blocked(at, new Vector3(gx - at.x, 0, gz - at.z).normalize(), Math.min(0.6, Math.abs(d - wantDistance)))) {
          goal = new Vector3(gx, at.y, gz);
        }
      }
    }
    if (goal) {
      const dd = Math.hypot(goal.x - at.x, goal.z - at.z);
      if (dd < 0.04) return false;
      const step = Math.min(dd, STEP_SPEED * dt);
      at.x += ((goal.x - at.x) / dd) * step; at.z += ((goal.z - at.z) / dd) * step;
      stride += step / WALK_CYCLE_M;
      return true;
    }
    if (near && near.d < PERSONAL_M) {
      const away = Math.atan2(at.x - near.c.x, at.z - near.c.z);
      for (const off of [0, 0.8, -0.8, 1.6, -1.6]) {
        const dir = new Vector3(Math.sin(away + off), 0, Math.cos(away + off));
        if (ptAt && Math.hypot(at.x + dir.x * 0.4 - ptAt.x, at.z + dir.z * 0.4 - ptAt.z) < 1) continue;
        if (!blocked(at, dir, 0.55)) { goal = at.add(dir.scale(0.4)); break; }
      }
    } else if (crew.every((c) => Math.hypot(c.x - home.x, c.z - home.z) > RETURN_M)) goal = home;
    const d = goal ? Math.hypot(goal.x - at.x, goal.z - at.z) : 0;
    if (d < 0.04) return false;
    const step = Math.min(d, STEP_SPEED * dt);
    at.x += ((goal.x - at.x) / d) * step; at.z += ((goal.z - at.z) / d) * step;
    stride += step / WALK_CYCLE_M;
    return true;
  }

  /**
   * @param {object} pres  the runtime's presentation values
   * @param {object} o     { rt: patient runtime, foot, mover, sceneUi }
   */
  function update(pres, dt, { rt, foot, mover, sceneUi: ui, drag = null } = {}) {
    if (!rt || !(dt > 0)) return;
    t += dt;
    listen(ui);
    const v = rt.vitals;
    const now = bodyState({ cons: pres.cons, rr: v.rr, spo2: v.spo2 ?? undefined, etco2: v.etco2 ?? undefined, pain: v.pain });
    // Bodies change posture over seconds, not frames.
    if (!levels) levels = { ...now, out: +now.out, drowsy: +now.drowsy, up: 0, retch: 0 };
    for (const k of ["out", "drowsy", "dyspnea", "panic", "cramp", "pain"]) levels[k] += (+now[k] - levels[k]) * ease(1.2, dt);
    levels.awake = now.awake;
    // A6: coming up off the floor, and retching. Both come from the runtime's own signs, which are
    // engine fields and nothing else (patientSigns.js); this only smooths them so the body moves
    // over a second or two instead of snapping. Sitting up is slower than folding over to be sick.
    levels.up += ((pres.signs?.sitUp ?? 0) - levels.up) * ease(0.8, dt);
    levels.retch += ((pres.retch ?? 0) - levels.retch) * ease(4, dt);
    levels.jerk = pres.jerk ?? 0; // a shock is instant: nothing to smooth
    if (pres.family?.wantDistance != null) wantDistance = pres.family.wantDistance;
    const actionKind = pres.family?.action?.kind ?? null;
    const job = pres.job ?? null;
    // W301: holding the light or the bag brings them to the patient's side; gathering medicines
    // takes them back toward where they came from; meeting the fire crew sends them to the door side.
    if (job?.phase === "walking" || job?.phase === "working") {
      if (job.job === "light" || job.job === "fluidBag") wantDistance = job.phase === "walking" ? 1.3 : 0.8;
      else if (job.job === "meetFire") wantDistance = 3.2;
      else if (job.job === "gatherMeds") wantDistance = null;
    }

    const eye = foot?.active ? foot.position.clone() : null; // foot.position is already at the eyes
    const partnerAt = mover && mover.mode !== "seat" ? mover.position : null;
    const ptHead = patient.joints.Head.getAbsolutePosition();

    const strolling = !!pace && posture === "stand" && pacePatient(dt, [eye, partnerAt].filter(Boolean), now.awake);
    const flinch = pres.flinch > 0.001 ? { part: pres.flinchPart, k: pres.flinch, react: pres.flinchReact } : null;
    const fear = pres.fear > 0.001 ? { kind: pres.fearKind, k: pres.fear } : null;
    const pose = strolling ? basePose("walk", pacing.stride % 1)
      : patientPose({ posture, levels, t, breath: pres.chest, painAt, legUp, holds, seatTop, comfort: pres.comfort ?? null, flinch, fear });
    // An unresponsive body that is moved, turned or carried hangs and swings loosely.
    {
      const r = patient.root;
      const m = r.computeWorldMatrix(true);
      const fw = Vector3.TransformNormal(new Vector3(0, 0, -1), m), at = r.getAbsolutePosition();
      observeLimp(limp, { x: at.x, y: at.y, z: at.z, yaw: Math.atan2(fw.x, fw.z), posture }, dt);
      if (drag) limpPose(pose, limp, { out: dragLimpWeight(levels.out, drag), posture });
      else limpPose(pose, limp, { out: levels.out, posture });
    }
    // A patient breathing out close to the responder fogs the body camera lens.
    sharedLensWeather.setBreath(eye && Vector3.Distance(eye, ptHead) < 1.4 ? clamp(pres.chest ?? 0, 0, 1) : 0);
    const speaker = t < talkUntil ? (talker === "partner" ? mover?.head : eye) : eye && Vector3.Distance(eye, ptHead) < 3 ? eye : null;
    // Eyes follow the responder when the patient can see them.
    const sees = !!speaker && !!pres.eyesOpen && Vector3.Distance(speaker, ptHead) < 5;
    pres.gaze = eyeGaze(sees ? headDir(patient, speaker) : null, sees);
    turnHead(patient, pose, look.pt, speaker, now.awake ? 1 - 0.6 * levels.panic : now.drowsy && t < talkUntil ? 0.4 : 0, dt);
    // Hands on the head: brought to midline, and tipped back for a head tilt (a jaw thrust keeps it neutral).
    const hold = ui?.hands?.airway;
    airway.k += ((hold ? 1 : 0) - airway.k) * ease(3, dt);
    if (hold) airway.tilt = hold === "headTilt" ? HEAD_TILT_RAD : 0;
    if (airway.k > 0.001) {
      const h = (pose.a.Head ??= [0, 0, 0]);
      h[0] += (airway.tilt - h[0]) * airway.k; h[1] *= 1 - airway.k; h[2] *= 1 - airway.k;
    }
    showArms(pose, pres.show); // asked to hold their arms out (call/strokeCheck.js)
    patient.drive(pose, ease(strolling ? 18 : levels.jerk > 0.3 ? 30 : 7, dt));
    // ROLLING. The joints are posed in the body's own frame, so the roll is the root's, not theirs:
    // the body comes over as one piece, which is what two hands on a shoulder and a hip actually do.
    // Only lying patients roll; someone sitting up is laid down first and arrives here supine.
    const post = ui?.posture;
    if (post && ["supine", "left", "right"].includes(positionForPosture(posture))) {   // a patient staged on a side starts rolled: post.lean is 1
      if (roll.baseQ == null) {
        const r = patient.root;
        roll.baseQ = (r.rotationQuaternion ?? Quaternion.FromEulerAngles(r.rotation.x, r.rotation.y, r.rotation.z)).clone();
      }
      const want = post.lean * (post.side === "left" ? 1 : -1);
      roll.k = approach(roll.k, want, 6, dt);
      if (!roll.hostRolls) {
        const q = bodyRollQuat(roll.k * ROLL_RAD);
        patient.root.rotationQuaternion = roll.baseQ.multiply(new Quaternion(q[0], q[1], q[2], q[3]));
      }
    }

    const crew = [eye, partnerAt].filter(Boolean);
    if (bystander) {
      const moved = moveBystander(dt, crew, ptHead, job?.job === "gatherMeds" && job.phase === "walking" || actionKind === "runDoor");
      walking += ((moved ? 1 : 0) - walking) * ease(10, dt);
      // Turn to watch: the crew when one is close by, else the patient.
      const watch = eye && Vector3.Distance(eye, bystander.root.position) < 4.5 ? eye : ptHead;
      const dx = watch.x - bystander.root.position.x, dz = watch.z - bystander.root.position.z;
      const off = wrap(Math.atan2(-dx, -dz) - yaw); // the unrotated model faces local -z
      if (!bystanderLean || moved) {
        if (Math.abs(off) > 0.3) yaw += Math.sign(off) * Math.min(Math.abs(off) - 0.3, 1.8 * dt);
        bystander.root.rotation.y = yaw;
      }
      const speaking = t < byUntil ? 1 : 0;
      // A6: the bystander's own panic (family.js), which is derived from what they can see of the
      // patient, rather than from the patient's own distress levels standing in for it.
      const worry = pres.family ? clamp(pres.family.panic, 0, 1)
        : now.awake ? 0.25 + 0.75 * Math.max(levels.panic, levels.dyspnea) : 1;
      const poseAction = actionKind === "compress" || actionKind === "holdPressure" ? actionKind
        : job?.phase === "working" && (job.job === "light" || job.job === "fluidBag") ? "hold"
          : job?.phase === "working" && job.job === "gatherMeds" ? "hold" : null;
      const bp = moved ? basePose("walk", stride % 1)
        : bystanderLean ? leanPose({ ...bystanderLean, t }).pose
          : bystanderPose({ t, worry: speaking ? 0 : worry, speaking, action: poseAction });
      turnHead(bystander, bp, look.by, watch, 1, dt);
      bystander.drive(bp, ease(moved || walking > 0.3 ? 18 : 6, dt));
    }
  }

  return { update, get levels() { return levels; }, facing, get speaking() { return t < byUntil; },
    /** The posture the body is in now. pose.js knows supine, bed, bedSit, floorSit and stand. */
    get posture() { return posture; }, setPosture(p) { posture = p; },
    /** How far the body is turned onto a side, radians about its own long axis. A host that places the root itself every frame adds this to its heading (hostRolls) instead of the body writing it. */
    get rollAngle() { return roll.k * ROLL_RAD; }, set hostRolls(v) { roll.hostRolls = !!v; } };
}
