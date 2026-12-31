// walkUpPosture.js: where in a walk-up flat a patient is found, and on what.
//
// Plain numbers, no Babylon, the same split walkUpPlan.js and walkUp.js already use, so
// src/scripts/verifyWalkUpPosture.mjs can measure the same points the game places a body at.
//
// Before this, call3d.js put every patient on the bathroom floor, whatever the scenario said:
// of the fifteen calls written for this flat, one is found there and fourteen are sitting or
// lying somewhere else. The room and the posture are both the scenario's to say
// (src/sim3d/call/scenario3d.js), and the same two words already drive the body's own joints
// through peopleAnim.js. All this does is put the root where those joints belong.
//
// The arithmetic is callStage.js's, deliberately: it is the same body on the same rig, and two
// files disagreeing about how high a hip sits is how a patient ends up kneeling through a sofa.

import { bodyMetrics, hipHeightFor, statureFor } from "../people/childBody.js";

/** [A] Half the depth of a trunk lying on its back. callStage.js's own figure. */
export const BODY_HALF = 0.09;
/** Hip joint above the feet of a standing rig: build a is 1.75 m tall, build b 1.65 m. */
export const HIP = { a: 0.9, b: 0.849 };
/** [A] The hips sit about 10 cm in front of the middle of a seat, on its cushion. */
export const SEAT_IN = 0.1;
/** [A] Sitting on an edge, the hips are about 15 cm in from it. */
export const EDGE_IN = 0.15;

/**
 * The pieces a body can be on, by the plan's own id.
 *   seat: where the sitting or lying surface is, as a fraction of the piece's own box height.
 *   yaw:  degrees the body faces in the building's local frame. 0 faces local -z, which is the
 *         rig's own rest facing, so these read as compass points on the plan, not as offsets.
 * The fraction rather than a height, because the box height is the plan's to choose and a seat
 * keeps its proportion when it changes. Both real numbers are in each line.
 */
export const SURFACES = {
  // A sofa seat cushion sits at about 0.43 m under a 0.82 m back. Backs onto the -z wall with the
  // coffee table in front of it, so whoever is on it faces the room, +z.
  couch: { seat: 0.43 / 0.82, yaw: 180 },
  // An armchair cushion at about 0.45 m under a 0.85 m back, facing the room like the couch.
  armchair: { seat: 0.45 / 0.85, yaw: 180 },
  // A dining chair seat is about 0.45 m under a 0.92 m back. It stands at the living room's +x
  // side, a spare chair out of the nook, turned back across the room toward the sofa: from the
  // chair at (4.15, -2.95) to the coffee table at (1.90, -3.60) is mostly -x and a little -z.
  diningChair: { seat: 0.45 / 0.92, yaw: 75 },
  // A mattress on the floor: the box is the mattress, so its top is the surface. Head to the -z
  // wall, which is away from the bedroom door, so a sitter on its near edge faces +z.
  mattress: { seat: 1, yaw: 180 },
};

/** Which piece each posture is on. A posture absent from this is on the floor. */
export const POSTURE_PIECE = {
  bed: "mattress", bedProp: "mattress", bedLegUp: "mattress", bedLeft: "mattress", bedRight: "mattress", bedSit: "mattress", sofaSit: "couch", sofaLie: "couch", chairSit: "armchair",
};

/** The postures that lie flat rather than sit up. pose.js groups them the same way. */
export const LYING = new Set(["supine", "bed", "sofaLie", "bedProp", "bedLegUp", "bedLeft", "bedRight"]);
/** The postures that sit on the edge of something rather than back in it. */
const ON_EDGE = new Set(["bedSit"]);
/**
 * Where someone sitting on the floor is turned. They have their back to the nearest thing to lean
 * on, and in every room of this flat that puts the room itself in front of them, which is local +z.
 */
const FLOOR_SIT_YAW = 180;

/** Standing height of each rig, which is how long it is lying down. */
export const STATURE = { a: 1.75, b: 1.65 };

const rad = (deg) => (deg * Math.PI) / 180;
/** Where a body at yaw `t` is facing. The rig faces local -z at yaw 0. */
const facing = (t) => ({ x: -Math.sin(t), z: -Math.cos(t) });

/**
 * Where a patient staged as `{ room, posture }` lies or sits in this flat.
 * `build` is the person's rig ("a" or "b"), because a hip height is not the same on both.
 *
 * Returns the point in the building's local frame, the storey, the body's own yaw and pitch, how
 * far the root sits above that storey's floor, and whether they are on the floor at all, which is
 * what decides whether there is anything to drag them off.
 * Throws on a room or a piece this flat does not have, rather than quietly staging them in the
 * street: a scenario naming a room that is not here is a scenario to fix, not a patient to lose.
 */
export function walkUpPosture(plan, { room, posture, seat }, build = "a", profile = null) {
  const anchor = plan.rooms?.[room];
  if (!anchor) throw new Error(`walkUpPosture: no room "${room}" in this plan`);
  const hip = hipHeightFor(HIP[build] ?? HIP.a, profile), bh = bodyMetrics(profile).bodyHalf;
  const lying = LYING.has(posture);
  // A call that names a hard chair says so with `seat`; a chair is otherwise the armchair.
  const pieceId = (posture === "chairSit" && seat) || (POSTURE_PIECE[posture] ?? null);
  const base = { floor: anchor.floor, lying, piece: pieceId, onFloor: !pieceId };

  if (!pieceId) {
    // On the floor: flat on their back, or sitting on it with their legs out in front.
    // supine keeps the yaw the bathroom was laid out for, head toward +z along the long side.
    const yaw = lying ? anchor.lieYaw ?? Math.PI / 2 : rad(FLOOR_SIT_YAW);
    return { ...base, x: anchor.x, z: anchor.z, yaw,
      up: lying ? bh : bh - hip };
  }

  const q = plan.props?.find((p) => p.id === pieceId);
  if (!q) throw new Error(`walkUpPosture: no piece "${pieceId}" in this plan`);
  if (q.room !== room) throw new Error(`walkUpPosture: ${pieceId} is in ${q.room}, not ${room}`);
  const surface = SURFACES[pieceId].seat * q.h;

  if (lying) {
    // Along the piece's own length, head at its low end. The yaw that puts the head toward -x is
    // -90 and toward -z is 180, both measured the way SURFACES does.
    const alongX = q.w >= q.d;
    return { ...base, x: q.x, z: q.z, yaw: alongX ? -Math.PI / 2 : Math.PI,
      up: surface + bh };
  }

  // Sitting: the hips in front of the middle of the seat, or in from its near edge.
  const yaw = rad(SURFACES[pieceId].yaw), f = facing(yaw);
  // Back in a seat the hips are just in front of its middle; on an edge they are in from that
  // edge, which is half the piece measured along whichever way the body is facing.
  const out = ON_EDGE.has(posture)
    ? (Math.abs(f.x) > Math.abs(f.z) ? q.w / 2 : q.d / 2) - EDGE_IN
    : SEAT_IN;
  return { ...base, x: q.x + f.x * out, z: q.z + f.z * out, yaw,
    up: surface + bh - hip };
}

/**
 * Where to put the rig's root, and how to turn it, for the patient the search layer holds.
 *
 * The rig's origin is its feet, and `local` is the middle of a body lying down, so a lying root
 * goes half a body back from it, away from the head. The two yaws differ too: on the floor the
 * search layer measures from +x toward +z (apartmentSearch.js bodyFits), while on a piece of
 * furniture, and for the renderer, the head of a body lying down points to (sin, cos).
 */
export function bodyRoot({ local, yaw, lying, onFloor }, build = "a", profile = null) {
  if (!lying) return { x: local.x, z: local.z, yaw };
  const turn = onFloor ? Math.PI / 2 - yaw : yaw;
  const back = statureFor(STATURE[build] ?? STATURE.a, profile) / 2;
  return { x: local.x - Math.sin(turn) * back, z: local.z - Math.cos(turn) * back, yaw: turn };
}
