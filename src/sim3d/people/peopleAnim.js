// peopleAnim.js: drives the patient and the bystander each frame from pose.js. It reads the
// patient runtime (vitals, breath), where the crew are and who is speaking, and writes only
// joint angles and the bystander's place on the floor.
import { Vector3, Matrix, Ray } from "@babylonjs/core";
import { bodyState, patientPose, bystanderPose, basePose } from "./pose.js";

const EYE_M = 1.6;          // standing eye height of the player
const PERSONAL_M = 0.95;    // closer than this and the bystander gives way
const RETURN_M = 1.7;       // and goes back once the crew is this far from where they stood
const STEP_SPEED = 0.9;     // m/s
// [A] Head-tilt extension at the head joint, about 20 degrees: the sniffing-to-extended range for an
// adult; no measured anchor for the model's neck split between joints.
const HEAD_TILT_RAD = -0.35;

const ease = (rate, dt) => 1 - Math.exp(-rate * dt);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/** Head turn toward a world point, in the frame of the spine (mirrored roots come out right). */
function headTurn(person, world) {
  const { Spine, Head } = person.joints;
  Spine.computeWorldMatrix(true);
  const inv = Matrix.Invert(Spine.getWorldMatrix());
  const d = Vector3.TransformCoordinates(world, inv).subtract(Vector3.TransformCoordinates(Head.getAbsolutePosition(), inv));
  const flat = Math.hypot(d.x, d.z), yaw = Math.atan2(d.x, d.z);
  if (Math.abs(yaw) > 2.2) return null; // behind them
  return [clamp(-Math.atan2(d.y, flat), -0.5, 0.6), clamp(yaw, -1.1, 1.1)];
}

export function createPeopleAnim({ scene, patient, posture, facing, bystander, painAt = null }) {
  const airway = { k: 0, tilt: 0 };
  let t = 0, levels = null, sceneUi = null, talkUntil = 0, byUntil = 0, talker = "player";
  const look = { pt: [0, 0], by: [0, 0] };
  const home = bystander.root.position.clone();
  let stride = 0, walking = 0, yaw = bystander.root.rotation.y;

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

  function moveBystander(dt, crew, ptAt) {
    const at = bystander.root.position;
    const near = crew.map((c) => ({ c, d: Math.hypot(c.x - at.x, c.z - at.z) })).sort((a, b) => a.d - b.d)[0];
    let goal = null;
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
    stride += step / 1.4;
    return true;
  }

  /**
   * @param {object} pres  the runtime's presentation values
   * @param {object} o     { rt: patient runtime, foot, mover, sceneUi }
   */
  function update(pres, dt, { rt, foot, mover, sceneUi: ui } = {}) {
    if (!rt || !(dt > 0)) return;
    t += dt;
    listen(ui);
    const v = rt.vitals;
    const now = bodyState({ cons: pres.cons, rr: v.rr, spo2: v.spo2 ?? undefined, etco2: v.etco2 ?? undefined, pain: v.pain });
    // Bodies change posture over seconds, not frames.
    if (!levels) levels = { ...now, out: +now.out, drowsy: +now.drowsy };
    for (const k of ["out", "drowsy", "dyspnea", "panic", "cramp", "pain"]) levels[k] += (+now[k] - levels[k]) * ease(1.2, dt);
    levels.awake = now.awake;

    const feet = foot?.active ? foot.position : null;
    const eye = feet ? new Vector3(feet.x, feet.y + EYE_M, feet.z) : null;
    const partnerAt = mover && mover.mode !== "seat" ? mover.position : null;
    const ptHead = patient.joints.Head.getAbsolutePosition();

    const pose = patientPose({ posture, levels, t, breath: pres.chest, painAt });
    const speaker = t < talkUntil ? (talker === "partner" ? mover?.head : eye) : eye && Vector3.Distance(eye, ptHead) < 3 ? eye : null;
    turnHead(patient, pose, look.pt, speaker, now.awake ? 1 - 0.6 * levels.panic : now.drowsy && t < talkUntil ? 0.4 : 0, dt);
    // Hands on the head: brought to midline, and tipped back for a head tilt (a jaw thrust keeps it neutral).
    const hold = ui?.hands?.airway;
    airway.k += ((hold ? 1 : 0) - airway.k) * ease(3, dt);
    if (hold) airway.tilt = hold === "headTilt" ? HEAD_TILT_RAD : 0;
    if (airway.k > 0.001) {
      const h = (pose.a.Head ??= [0, 0, 0]);
      h[0] += (airway.tilt - h[0]) * airway.k; h[1] *= 1 - airway.k; h[2] *= 1 - airway.k;
    }
    patient.drive(pose, ease(7, dt));

    const crew = [feet, partnerAt].filter(Boolean);
    const moved = moveBystander(dt, crew, ptHead);
    walking += ((moved ? 1 : 0) - walking) * ease(10, dt);
    // Turn to watch: the crew when one is close by, else the patient.
    const watch = feet && Vector3.Distance(feet, bystander.root.position) < 4.5 ? eye : ptHead;
    const dx = watch.x - bystander.root.position.x, dz = watch.z - bystander.root.position.z;
    const off = wrap(Math.atan2(-dx, -dz) - yaw); // the unrotated model faces local -z
    if (Math.abs(off) > 0.3) yaw += Math.sign(off) * Math.min(Math.abs(off) - 0.3, 1.8 * dt);
    bystander.root.rotation.y = yaw;
    const speaking = t < byUntil ? 1 : 0;
    const worry = now.awake ? 0.25 + 0.75 * Math.max(levels.panic, levels.dyspnea) : 1;
    const bp = moved ? basePose("walk", stride % 1) : bystanderPose({ t, worry: speaking ? 0 : worry, speaking });
    turnHead(bystander, bp, look.by, watch, 1, dt);
    bystander.drive(bp, ease(moved || walking > 0.3 ? 18 : 6, dt));
  }

  return { update, get levels() { return levels; }, facing, get speaking() { return t < byUntil; } };
}
