// bodyPlacement.js: one shared set of body placement figures for the walk-up flat and the
// generic call house, so a sitter or a lying body is put on a surface the same way in both.
// Plain numbers, no Babylon, no physiology.
import { bodyMetrics, hipHeightFor, statureFor } from "../people/childBody.js";

/** [A] Half the depth of a trunk lying on its back. */
export const BODY_HALF = 0.09;
/** Hip joint above the feet of a standing rig: build a is 1.75 m tall, build b 1.65 m. */
export const HIP = { a: 0.9, b: 0.849 };
/** [A] The hips sit about 10 cm in front of the middle of a seat, on its cushion. */
export const SEAT_IN = 0.1;
/** [A] Sitting on an edge, the hips are about 15 cm in from it. */
export const EDGE_IN = 0.15;
/** Standing height of each rig, which is how long it is lying down. */
export const STATURE = { a: 1.75, b: 1.65 };

/** The hip height, trunk depth and stature of one rig at a patient profile. */
export function bodySize(build = "a", profile = null) {
  const m = bodyMetrics(profile);
  return {
    hip: hipHeightFor(HIP[build] ?? HIP.a, profile),
    bodyHalf: m.bodyHalf,
    stature: statureFor(STATURE[build] ?? STATURE.a, profile),
  };
}

/** Root height for a body lying on a surface whose top is at `surfaceTop`. */
export function lyingUp(surfaceTop = 0, profile = null) {
  return surfaceTop + bodyMetrics(profile).bodyHalf;
}

/** Root height for a body sitting on a surface whose top is at `surfaceTop`. */
export function sittingUp(surfaceTop = 0, build = "a", profile = null) {
  const { hip, bodyHalf } = bodySize(build, profile);
  return surfaceTop + bodyHalf - hip;
}

/** Half the length kept back from the middle of a lying body, so its feet end at the middle. */
export function baseStatureShift(baseStature, profile = null) {
  const heightScale = profile?.heightScale ?? 1;
  return (baseStature - baseStature * heightScale) / 2;
}

/** Where the rig faces at yaw `t`: the rig faces local -z at yaw 0. */
export function facingAt(t) {
  return { x: -Math.sin(t), z: -Math.cos(t) };
}

/** How far in front of a piece's middle the hips sit, in or in from the near edge. */
export function seatOutset(piece, yaw, onEdge = false) {
  if (!onEdge) return SEAT_IN;
  const f = facingAt(yaw);
  return (Math.abs(f.x) > Math.abs(f.z) ? piece.w / 2 : piece.d / 2) - EDGE_IN;
}

/**
 * Where to put a rig's root, and how to turn it, for a lying or seated body.
 * The rig's origin is its feet, and `local` is the middle of a body lying down, so a lying root
 * goes half a body back from it, away from the head.
 */
export function bodyRootAt({ local, yaw, lying, onFloor }, build = "a", profile = null) {
  if (!lying) return { x: local.x, z: local.z, yaw };
  const turn = onFloor ? Math.PI / 2 - yaw : yaw;
  const back = statureFor(STATURE[build] ?? STATURE.a, profile) / 2;
  return { x: local.x - Math.sin(turn) * back, z: local.z - Math.cos(turn) * back, yaw: turn };
}

/** A complete placement for a posture on the floor or on a piece, shared by both house paths. */
export function placePosture({ piece, anchor, surfaceTop = 0, build = "a", profile = null, lying = false, onFloor = true }) {
  const { hip, bodyHalf } = bodySize(build, profile);
  if (onFloor) {
    const yaw = lying ? anchor.lieYaw ?? Math.PI / 2 : Math.PI;
    return { x: anchor.x, z: anchor.z, yaw, lying, onFloor: true,
      up: lying ? bodyHalf : bodyHalf - hip };
  }
  const surface = surfaceTop;
  if (lying) {
    const alongX = piece.w >= piece.d;
    return { x: piece.x, z: piece.z, yaw: alongX ? -Math.PI / 2 : Math.PI, lying, onFloor: false,
      up: lyingUp(surface, profile) };
  }
  const yaw = anchor.yaw ?? 0;
  const out = seatOutset(piece, yaw, !!anchor.onEdge);
  const f = facingAt(yaw);
  return { x: piece.x + f.x * out, z: piece.z + f.z * out, yaw, lying, onFloor: false,
    up: sittingUp(surface, build, profile) };
}
