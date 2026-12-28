// partnerMover.js: where the partner's body is. Seated in the cab, walking the path the player
// walked (so doors and stairs are the ones the player used), or kneeling beside the patient with
// their hands on the work. Presentation only: what a task does is call/partner.js.
import { WALK_CYCLE_M, SIT_IDLE, SIT_TALK } from "./clipPose.js";
import { Vector3, Ray, Matrix } from "@babylonjs/core";
import { basePose, kneelPose, kneelSpot, leanFor, lockedLean, inLeanedSpine, handsTo, handTo, torsoFrame, ARM_REACH_M, KNEEL_S, KNEEL_UP_S, KNEEL_LUNGE_M } from "./pose.js";
import { CPR_ARM_STRAIGHT, CPR_MAX_LEAN } from "./cprStroke.js";
import { descent, stairCarryPose, stairBackPose } from "./stairCarry.js";
import { standIdle } from "./standIdle.js";

const WALK = 1.5;     // m/s, ordinary walking pace
const HURRY = 3.0;    // m/s, when left well behind
const FOLLOW_M = 1.6; // how close they stand to the player
const SPACING = 0.35; // m between remembered footsteps
const KNEEL_OFF = 0.55; // m from the patient's midline to the kneeling hips
// How far the legs' lunge points away from the patient, measured at the hips. The patient is on the
// floor to the side, so the lead leg runs along them; straight at them it would be through them.
// Chosen so the lead knee, 0.4 m ahead of the hips, stays about 0.3 m from the patient's midline at
// the usual 0.55 m kneel distance (a chest is about 0.2 m either side): no anchor beyond that.
const KNEEL_TURN = 0.9;
const CLEAR_M = 0.55;   // never closer to the player than this
const FOLLOW_RATE = 30; // how tightly the body follows a kneel pose: a planted foot must not drift
// While compressing, the body has to follow a 5.5 cm push at 110 per minute: a first-order follow at
// rate k keeps 1 / sqrt(1 + (2 pi f / k)^2) of it, 93 percent at 30 and 98 percent at 80.
const STROKE_RATE = 80;
const STAND_TURN_RATE = 2.5; // how fast a partner standing by turns to face the player: a quarter turn in about a second (a choice)
const HOLD_GAIN = 0.4;    // of the palm's miss fed back each frame (a first-order loop: stable below about 0.8)
const HOLD_RATE = 80;     // while something is held by its handle, the pose is followed tightly enough that the hand stays on it
const CARRY_RATE = 200;   // how fast the pose is followed on a flight: tight enough that a planted foot does not slide on its tread

/**
 * @param {object} o.person   spawned person, already seated
 * @param {Function} o.seat   () => put them back in the cab seat
 * @param {Function} o.door   () => world point beside their cab door
 * @param {Function} o.ground (x, z, fromY) => floor height
 */
export function createPartnerMover({ person, seat, door, ground }) {
  let seatT = 0, mode = "seat", trail = [], phase = 0, workT = 0, kneel = 0, spot = null, high = false, turnBy = 0;
  const scene = person.root.getScene();
  /** The kneeling pose, with the hands put on the task's two world points once they are down. */
  function working(work) {
    const pose = kneelPose(kneel, workT, high, turnBy);
    const w = Math.min(1, Math.max(0, (kneel - 0.5) / 0.4));
    return !work.hands || w <= 0 ? pose : leanTo(pose, work.hands, w, work.compress);
  }
  /** Lean and put both hands on two world points, from whatever the legs are doing. */
  function leanTo(pose, hands, w, compress = false) {
    const { Spine } = person.joints, V = Vector3;
    person.root.computeWorldMatrix(true);
    const root = person.root.getWorldMatrix().clone().invert();
    Spine.computeWorldMatrix(true);
    const spineAt = V.TransformCoordinates(Spine.getAbsolutePosition(), root);
    const feet = hands.map((h) => V.TransformCoordinates(h, root));
    // The torso's own frame: from the spine joint, with the twist toward the patient undone.
    const stroke = !!compress, points = feet.map((v) => [v.x, v.y, v.z]), from = [spineAt.x, spineAt.y, spineAt.z];
    let yaw = pose.a.Spine?.[1] ?? 0, aim = torsoFrame(points, from, yaw);
    // Compressions square up to the sternum, so both shoulders are the same distance from the hands.
    if (stroke) {
      yaw += Math.atan2((aim[0][0] + aim[1][0]) / 2, (aim[0][2] + aim[1][2]) / 2) * w;
      aim = torsoFrame(points, from, yaw);
    }
    // Compressions: the arms stay locked and the trunk carries the push (see lockedLean).
    const want = stroke ? lockedLean(aim, spineAt.y, CPR_ARM_STRAIGHT * ARM_REACH_M, CPR_MAX_LEAN) : leanFor(aim, spineAt.y);
    const posed = pose.a.Spine?.[0] ?? 0, lean = posed + (want - posed) * w;
    pose.a.Spine = [lean, yaw, 0];
    const head = pose.a.Head?.[0] ?? 0;
    pose.a.Head = [head + (0.45 - 0.5 * lean - head) * w, 0, 0];
    // Spine frame at that lean: the joint turns about its own origin.
    return handsTo(pose, inLeanedSpine(aim, spineAt.y, lean), w, stroke ? 0.005 : 0.02);
  }
  const pos = () => person.root.position;

  // Standing by: the clock of the idle (breath, weight shift), how far the head has turned, and how far into a line they are.
  let idleT = 0, talk = 0;
  const gaze = [0, 0];
  /** [pitch, yaw] the head needs to face a world point, in the spine's frame (as peopleAnim does for the bystander); null behind them. */
  function headToward(world) {
    const { Spine, Head } = person.joints;
    Spine.computeWorldMatrix(true);
    const inv = Matrix.Invert(Spine.getWorldMatrix());
    const d = Vector3.TransformCoordinates(world, inv).subtract(Vector3.TransformCoordinates(Head.getAbsolutePosition(), inv));
    const yaw = Math.atan2(d.x, d.z);
    if (Math.abs(yaw) > 2.2) return null;
    return [Math.max(-0.5, Math.min(0.6, -Math.atan2(d.y, Math.hypot(d.x, d.z)))), Math.max(-1.1, Math.min(1.1, yaw))];
  }
  /** Standing next to the player: face them, breathe, shift weight, gesture when speaking, look at them. */
  function standBy(player, speaking, dt) {
    idleT += dt;
    turnTo(Math.atan2(player.x - pos().x, player.z - pos().z), dt, STAND_TURN_RATE);
    talk += ((speaking ? 1 : 0) - talk) * (1 - Math.exp(-6 * dt));
    const want = headToward(new Vector3(player.x, (player.y ?? pos().y) + 1.55, player.z)) ?? [0, 0], k = 1 - Math.exp(-4 * dt);
    gaze[0] += (want[0] - gaze[0]) * k; gaze[1] += (want[1] - gaze[1]) * k;
    show(standIdle(idleT, { speaking: talk, look: gaze }), dt, 9);
  }

  /**
   * Down a flight behind a stair chair (stairCarry.js). The caller owns where the flight is and how
   * far down it the carry has got; this puts the body there and shows it stepping.
   * @param {object} c  { origin: the first tread's middle on the pitch line, yaw: the way down, steps: how far
   *   into the flight (fractional), rise, run, hands: the two world points the hands go to, back: true for the
   *   rescuer at the foot end, who faces up the flight and backs down it }
   */
  function carrying(c, dt) {
    const d = descent(c.steps, c), dx = Math.sin(c.yaw), dz = Math.cos(c.yaw);
    pos().set(c.origin.x + dx * d.root.fwd, c.origin.y + d.root.up, c.origin.z + dz * d.root.fwd);
    person.root.rotation.set(0, c.back ? c.yaw + Math.PI : c.yaw, 0);
    person.root.computeWorldMatrix(true);
    const into = person.root.getWorldMatrix().clone().invert();
    const hands = c.hands?.map((h) => { const v = Vector3.TransformCoordinates(h, into); return [v.x, v.y, v.z]; }) ?? null;
    mode = "carrying";
    show((c.back ? stairBackPose : stairCarryPose)(c.steps, { hands, rise: c.rise, run: c.run }).pose, dt, CARRY_RATE);
    return true;
  }

  function stepOut() {
    person.root.parent = null;
    person.root.rotationQuaternion = null;
    person.root.scaling.setAll(1);
    const d = door();
    pos().set(d.x, ground(d.x, d.z, 1), d.z);
    trail = [];
    kneel = 0; spot = null;
    person.setPose("stand");
    mode = "out";
  }
  /** Out of the cab and standing at a point already, facing `to` (the on-scene test start). */
  function join(at, to) {
    person.root.parent = null;
    person.root.rotationQuaternion = null;
    person.root.scaling.setAll(1);
    pos().set(at.x, at.y, at.z);
    face(to);
    trail = [];
    kneel = 0; spot = null;
    person.setPose("stand");
    mode = "out";
  }
  // Something held in the right hand by its handle (a case): `held()` is the handle's place in the world. The arm
  // does not swing with the walk then; it hangs from the shoulder to the handle, solved against the spine joint as the
  // rig has it this frame (one frame behind, which the pose blend hides), so the hand stays on a handle that is fixed
  // to the body while the trunk bobs and turns. The arm model in pose.js is a few centimeters off the rig (the rig's
  // upper arm rests about 4 degrees out, and the build b arms are 5 percent shorter), more than a hand on a handle
  // can be, so the aim is corrected by where the palm actually is: each frame the miss is read off the rig's own
  // joints and fed back (anti-windup at 8 cm, so an unreachable handle settles at the nearest reach, not a runaway).
  let held = null;
  const corr = new Vector3();
  const PALM = 0.05;   // the solver's forearm is 0.3 with the palm; the rig's elbow-to-wrist joint distance is 0.25 (person_a.glb)
  function holdOn(pose) {
    const { Spine, LowerArm_L, Hand_L } = person.joints;
    person.root.computeWorldMatrix(true);
    for (const j of [Spine, LowerArm_L, Hand_L]) j.computeWorldMatrix(true);
    const into = Spine.getWorldMatrix().clone().invert();
    const want = Vector3.TransformCoordinates(held(), into);
    const wrist = Vector3.TransformCoordinates(Hand_L.getAbsolutePosition(), into), elbow = Vector3.TransformCoordinates(LowerArm_L.getAbsolutePosition(), into);
    const palm = wrist.add(wrist.subtract(elbow).normalize().scale(PALM));
    corr.addInPlace(want.subtract(palm).scale(HOLD_GAIN));
    for (const k of ["x", "y", "z"]) corr[k] = Math.max(-0.08, Math.min(0.08, corr[k]));
    const aim = want.add(corr);
    handTo(pose, "L", [aim.x, aim.y, aim.z], 1);
  }
  /** Drive toward a pose with a short blend, so stand, walk and kneel never snap. */
  const show = (pose, dt, rate = 14) => { if (held) { holdOn(pose); rate = Math.max(rate, HOLD_RATE); } person.drive(pose, 1 - Math.exp(-rate * dt)); };
  /** Turn the body toward a heading; returns how far off it still is. */
  const turnTo = (want, dt, rate = 8) => {
    const d = Math.atan2(Math.sin(want - person.root.rotation.y), Math.cos(want - person.root.rotation.y));
    person.root.rotation.y += d * (1 - Math.exp(-rate * dt));
    return Math.abs(d);
  };
  /** Gets up if down. True once on their feet: nothing walks before that. */
  function rise(dt) {
    if (kneel <= 0) return true;
    kneel = Math.max(0, kneel - dt / KNEEL_UP_S);
    show(kneelPose(kneel, workT, high, turnBy), dt, FOLLOW_RATE);
    return false;
  }
  const face = (to) => { person.root.rotation.set(0, Math.atan2(to.x - pos().x, to.z - pos().z), 0); };
  function walkTo(to, speed, dt) {
    const dx = to.x - pos().x, dz = to.z - pos().z, d = Math.hypot(dx, dz), step = Math.min(d, speed * dt);
    if (d > 1e-3) {
      face(to);
      pos().x += (dx / d) * step; pos().z += (dz / d) * step;
      pos().y = ground(pos().x, pos().z, pos().y + 0.5);
      phase += step / WALK_CYCLE_M; // one stride cycle per WALK_CYCLE_M
      show(basePose("walk", phase % 1), dt, 18);
    }
    return d - step;
  }

  return {
    join,
    /** On foot somewhere other than beside the cab door: the start of a shift, in quarters. */
    place(x, z, yaw) { stepOut(); pos().set(x, ground(x, z, 1), z); person.root.rotation.set(0, yaw, 0); },
    get mode() { return mode; },
    get position() { return person.root.getAbsolutePosition(); },
    get head() { return person.joints.Head.getAbsolutePosition(); },
    get kneeling() { return kneel; },
    /** Carry something by a handle in the right hand: `handle` () => the handle's world point, or null to let go. */
    hold(handle) { held = handle; corr.set(0, 0, 0); },
    /**
     * @param {object} o.player  feet position while on foot, else null (the player is in the truck)
     * @param {object} o.work    { at, along } the patient's chest and head direction, while a job is on;
     *                           { walk, at } for an errand; { hold, at, face, hands } for the end of the cot
     * @returns true while their hands are on the patient
     */
    update(dt, { player, work, speaking = false }) {
      if (!player) {
        if (mode !== "seat") { seat(); mode = "seat"; trail = []; kneel = 0; seatT = 0; }
        else { seatT += dt; show(speaking ? basePose("sitTalk", (seatT / SIT_TALK.seconds) % 1) : basePose("sitIdle", (seatT / SIT_IDLE.seconds) % 1), dt, 10); }   // breathing and shifting in the cab
        return false;
      }
      if (mode === "seat") stepOut();
      if (work?.carry) { spot = null; trail = []; return rise(dt) && carrying(work.carry, dt); }
      const last = trail[trail.length - 1];
      if (!last || Math.hypot(player.x - last.x, player.z - last.z) > SPACING) trail.push({ x: player.x, z: player.z });
      if (work?.walk) {
        // An errand: walk to the point and say so on arrival. Nobody kneels on the way.
        spot = null;
        if (!rise(dt)) return false;
        mode = "going";
        return walkTo(work.at, WALK, dt) <= 0.05;
      }
      if (work?.hold) {
        // The other end of the cot: get there, then stay with it, hands on it, as it moves.
        spot = null;
        if (!rise(dt)) return false;
        const gap = Math.hypot(work.at.x - pos().x, work.at.z - pos().z);
        if (gap > 0.6) { mode = "going"; walkTo(work.at, HURRY, dt); return false; }
        mode = "holding";
        const k = 1 - Math.exp(-12 * dt), step = gap * k;
        pos().x += (work.at.x - pos().x) * k; pos().z += (work.at.z - pos().z) * k;
        pos().y = ground(pos().x, pos().z, pos().y + 0.5);
        turnTo(Math.atan2(work.face.x - pos().x, work.face.z - pos().z), dt);
        const moving = step > 0.2 * dt;
        if (moving) phase += step / WALK_CYCLE_M;
        show(leanTo(basePose(moving ? "walk" : "stand", phase % 1), work.hands, 1), dt, 18);
        trail = [];
        return false;
      }
      if (work) {
        // Kneel where the player is not. The place is kept until the player moves onto it.
        if (!spot || spot.key !== work.key || Math.hypot(player.x - spot.x, player.z - spot.z) < CLEAR_M) {
          const chest = work.at.add(new Vector3(0, 0.45, 0));
          spot = kneelSpot(work.at, work.along, player, work.off ?? work.near ?? KNEEL_OFF, (x, z) => {
            const to = new Vector3(x, chest.y, z).subtract(chest), len = to.length();
            return !!scene.pickWithRay(new Ray(chest, to.scale(1 / len), len + 0.2), (m) => m.checkCollisions && m.isEnabled())?.hit;
          }, work.prefer);
          spot.key = work.key;
        }
        // The legs lunge along the patient, so the body stands back from the kneel spot by the
        // length of the lunge, on the line the legs will take, and turns to that heading.
        const dx = work.at.x - spot.x, dz = work.at.z - spot.z, dn = Math.hypot(dx, dz) || 1;
        const fx = -work.along.x, fz = -work.along.z;        // toward the patient's feet
        // Heading: the patient's direction swung toward the feet by KNEEL_TURN. The legs' frame is
        // turned the other way from there to the patient, and the torso's twist (in the rig's frame,
        // positive toward its +x) is how far round it has to come back.
        const way = fx * dz - fz * dx < 0 ? -1 : 1;
        const swing = work.turn ?? KNEEL_TURN;
        turnBy = -way * swing;
        const heading = Math.atan2(dx / dn, dz / dn) + way * swing;
        const stand = { x: spot.x - Math.sin(heading) * KNEEL_LUNGE_M, z: spot.z - Math.cos(heading) * KNEEL_LUNGE_M };
        const there = Math.hypot(stand.x - pos().x, stand.z - pos().z);
        if (there > 0.08) {
          mode = "going";
          if (rise(dt)) walkTo(stand, WALK, dt);
          return false;
        }
        high = !!work.off; // up on the bed
        const off = turnTo(heading, dt);
        if (off < 0.12 || kneel > 0) kneel = Math.min(1, kneel + dt / KNEEL_S);
        if (kneel >= 1) { workT += dt; mode = "working"; } else mode = "going";
        show(working(work), dt, work.compress && kneel >= 1 ? STROKE_RATE : kneel > 0 ? FOLLOW_RATE : 9);
        trail = [];
        return mode === "working";
      }
      spot = null;
      if (!rise(dt)) return false;
      mode = "out";
      const gap = Math.hypot(player.x - pos().x, player.z - pos().z);
      if (gap < CLEAR_M && gap > 1e-3) { // the player has walked into them: step back
        const step = Math.min(CLEAR_M - gap, WALK * dt);
        pos().x += ((pos().x - player.x) / gap) * step; pos().z += ((pos().z - player.z) / gap) * step;
        phase += step / 1.4;
        show(basePose("walk", phase % 1), dt, 18);
        return false;
      }
      if (gap <= FOLLOW_M) { trail = [{ x: player.x, z: player.z }]; standBy(player, speaking, dt); return false; }
      while (trail.length > 1 && Math.hypot(trail[0].x - pos().x, trail[0].z - pos().z) < 0.1) trail.shift();
      walkTo(trail[0] ?? player, gap > 6 ? HURRY : WALK, dt);
      return false;
    },
  };
}
