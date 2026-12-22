// partnerMover.js: where the partner's body is. Seated in the cab, walking the path the player
// walked (so doors and stairs are the ones the player used), or kneeling beside the patient with
// their hands on the work. Presentation only: what a task does is call/partner.js.
import { Vector3, Ray } from "@babylonjs/core";
import { basePose, kneelPose, kneelSpot, leanFor, handsTo } from "./pose.js";

const WALK = 1.5;     // m/s, ordinary walking pace
const HURRY = 3.0;    // m/s, when left well behind
const FOLLOW_M = 1.6; // how close they stand to the player
const SPACING = 0.35; // m between remembered footsteps
const KNEEL_OFF = 0.55; // m from the patient's midline to the kneeling hips
const KNEEL_S = 0.9;    // seconds to get down, or up
const CLEAR_M = 0.55;   // never closer to the player than this

/**
 * @param {object} o.person   spawned person, already seated
 * @param {Function} o.seat   () => put them back in the cab seat
 * @param {Function} o.door   () => world point beside their cab door
 * @param {Function} o.ground (x, z, fromY) => floor height
 */
export function createPartnerMover({ person, seat, door, ground }) {
  let mode = "seat", trail = [], phase = 0, workT = 0, kneel = 0, spot = null, high = false;
  const scene = person.root.getScene();
  /** The kneeling pose, with the hands put on the task's two world points once they are down. */
  function working(work) {
    const pose = kneelPose(kneel, workT, high);
    if (!work.hands || kneel < 0.6) return pose;
    const { Spine } = person.joints, V = Vector3;
    person.root.computeWorldMatrix(true);
    const root = person.root.getWorldMatrix().clone().invert();
    Spine.computeWorldMatrix(true);
    const spineAt = V.TransformCoordinates(Spine.getAbsolutePosition(), root);
    const feet = work.hands.map((h) => V.TransformCoordinates(h, root));
    const lean = leanFor(feet.map((v) => [v.x, v.y, v.z]), spineAt.y);
    pose.a.Spine = [lean, 0, 0];
    pose.a.Head = [0.45 - 0.5 * lean, 0, 0];
    // Spine frame at that lean: the joint turns about its own origin.
    const c = Math.cos(lean), s = Math.sin(lean);
    const local = feet.map((v) => { const y = v.y - spineAt.y, z = v.z - spineAt.z; return [v.x, y * c + z * s, z * c - y * s]; });
    return handsTo(pose, local, (kneel - 0.6) / 0.4);
  }
  const pos = () => person.root.position;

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
  /** Drive toward a pose with a short blend, so stand, walk and kneel never snap. */
  const show = (pose, dt, rate = 14) => person.drive(pose, 1 - Math.exp(-rate * dt));
  const turn = (to, dt) => {
    const want = Math.atan2(to.x - pos().x, to.z - pos().z), d = want - person.root.rotation.y;
    person.root.rotation.y += Math.atan2(Math.sin(d), Math.cos(d)) * (1 - Math.exp(-8 * dt));
  };
  /** Gets up if down. True once on their feet: nothing walks before that. */
  function rise(dt) {
    if (kneel <= 0) return true;
    kneel = Math.max(0, kneel - dt / KNEEL_S);
    show(kneelPose(kneel, workT, high), dt);
    return false;
  }
  const face = (to) => { person.root.rotation.set(0, Math.atan2(to.x - pos().x, to.z - pos().z), 0); };
  function walkTo(to, speed, dt) {
    const dx = to.x - pos().x, dz = to.z - pos().z, d = Math.hypot(dx, dz), step = Math.min(d, speed * dt);
    if (d > 1e-3) {
      face(to);
      pos().x += (dx / d) * step; pos().z += (dz / d) * step;
      pos().y = ground(pos().x, pos().z, pos().y + 0.5);
      phase += step / 1.4; // one stride cycle per 1.4 m
      show(basePose("walk", phase % 1), dt, 18);
    }
    return d - step;
  }

  return {
    get mode() { return mode; },
    get position() { return person.root.getAbsolutePosition(); },
    get head() { return person.joints.Head.getAbsolutePosition(); },
    get kneeling() { return kneel; },
    /**
     * @param {object} o.player  feet position while on foot, else null (the player is in the truck)
     * @param {object} o.work    { at, along } the patient's chest and head direction, while a job is on
     * @returns true while their hands are on the patient
     */
    update(dt, { player, work }) {
      if (!player) {
        if (mode !== "seat") { seat(); mode = "seat"; trail = []; kneel = 0; }
        return false;
      }
      if (mode === "seat") stepOut();
      const last = trail[trail.length - 1];
      if (!last || Math.hypot(player.x - last.x, player.z - last.z) > SPACING) trail.push({ x: player.x, z: player.z });
      if (work?.walk) {
        // An errand: walk to the point and say so on arrival. Nobody kneels on the way.
        spot = null;
        if (!rise(dt)) return false;
        mode = "going";
        return walkTo(work.at, WALK, dt) <= 0.05;
      }
      if (work) {
        // Kneel where the player is not. The place is kept until the player moves onto it.
        if (!spot || spot.key !== work.key || Math.hypot(player.x - spot.x, player.z - spot.z) < CLEAR_M) {
          const chest = work.at.add(new Vector3(0, 0.45, 0));
          spot = kneelSpot(work.at, work.along, player, work.off ?? KNEEL_OFF, (x, z) => {
            const to = new Vector3(x, chest.y, z).subtract(chest), len = to.length();
            return !!scene.pickWithRay(new Ray(chest, to.scale(1 / len), len + 0.2), (m) => m.checkCollisions && m.isEnabled())?.hit;
          }, work.prefer);
          spot.key = work.key;
        }
        const there = Math.hypot(spot.x - pos().x, spot.z - pos().z);
        if (there > 0.08) {
          mode = "going";
          if (rise(dt)) walkTo(spot, WALK, dt);
          return false;
        }
        high = !!work.off; // up on the bed
        turn(work.at, dt);
        kneel = Math.min(1, kneel + dt / KNEEL_S);
        if (kneel >= 1) { workT += dt; mode = "working"; } else mode = "going";
        show(working(work), dt, 9);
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
      if (gap <= FOLLOW_M) { trail = [{ x: player.x, z: player.z }]; show(basePose("stand"), dt, 9); return false; }
      while (trail.length > 1 && Math.hypot(trail[0].x - pos().x, trail[0].z - pos().z) < 0.1) trail.shift();
      walkTo(trail[0] ?? player, gap > 6 ? HURRY : WALK, dt);
      return false;
    },
  };
}
