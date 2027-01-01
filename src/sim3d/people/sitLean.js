// sitLean.js: sitting on a real surface, getting up from it, and leaning on a wall or
// furniture, as pure numbers (no Babylon). A seated root sits so the hip joint is a
// thigh's radius above the seat; the legs are solved to keep both feet flat on the
// floor, and getting up moves the root over the planted feet instead of sliding them.
import { basePose, handsTo, lockedLean, inLeanedSpine, STAND_HIP, ARM_REACH_M } from "./pose.js";
import { legIK, ANKLE_H, legPoints } from "./legs.js";

const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
const smooth = (x) => x * x * (3 - 2 * x);

/** Half a thigh: how far under the hip joint a seat's top surface is, m (person.js). */
export const SEAT_UNDER_HIP_M = 0.085;
/** Standard curb top above the road, m (world/units.js CURB_HEIGHT_M). */
export const CURB_TOP_M = 0.15;
/** Foot forward of the hips when seated, and the root travel to stand over them, m. */
export const SEAT_FOOT_Z = 0.38;
/** Seat top heights, meters. Furniture dimensions match the models and fixtures. */
export const SEATS = {
  chair: 0.46,
  sofa: 0.45,
  bed: 0.60,
  curb: CURB_TOP_M,
  cot: 0.34,
  carSeat: 0.66,
};
export const seatTopOf = (seat) => (typeof seat === "number" ? seat : SEATS[seat] ?? SEATS.chair);

/** Root height above the floor for a seated person: hip joint at seat top plus a thigh radius. */
export const sitRootY = (seatOrTop, hip = STAND_HIP) => seatTopOf(seatOrTop) + SEAT_UNDER_HIP_M - hip;

/** Both legs to put the ankles on the floor in the root's own frame, flat feet. */
function plantSeatedLegs(p, rootY, rootZ = 0, footZ = SEAT_FOOT_Z, out = 0.08) {
  const hy = STAND_HIP + p.hips[1], hz = p.hips[2];
  const ankleY = ANKLE_H - rootY, ankleZ = footZ - rootZ;
  const leg = legIK(hy, hz, ankleY, ankleZ);
  for (const s of ["L", "R"]) {
    const side = s === "L" ? out : -out;
    p.a[`Thigh_${s}`] = [leg.thigh, 0, side];
    p.a[`Shin_${s}`] = [leg.shin, 0, 0];
    p.a[`Foot_${s}`] = [-(leg.thigh + leg.shin), 0, -side];
  }
  return leg;
}

/**
 * Sit on `seat` (chair, sofa, bed, curb, cot or carSeat), or get up from it.
 * rise 0..1: seated, then weight shifts over the planted feet and the root rises
 * and moves forward over them. Returns the pose and the root offset the host puts
 * under the body. While seated the hips do not move on the seat, and both soles
 * stay on the floor through the whole rise.
 */
export function sitPose({ seat = "chair", t = 0, rise = 0 } = {}) {
  const top = seatTopOf(seat), r = clamp(rise), e = smooth(r);
  const rootY = sitRootY(top) * (1 - e);
  const rootZ = SEAT_FOOT_Z * e;
  const p = basePose(seat === "curb" ? "curbSit" : "sit", 0);
  // During the rise the trunk leans over the feet, then straightens.
  const lean = 0.42 * Math.sin(Math.PI * e);
  p.hips[2] -= 0.10 * Math.sin(Math.PI * e);
  p.lift = 0.003 * Math.sin(t * 1.55) * (1 - e);
  p.a.Spine = [(p.a.Spine?.[0] ?? 0) + lean, 0, 0];
  p.a.Head = [(p.a.Head?.[0] ?? 0) - 0.55 * lean, 0, 0];
  plantSeatedLegs(p, rootY, rootZ);
  // Hands press on the thighs and then the seat edge on the way up.
  const push = Math.sin(Math.PI * e);
  if (push > 0.001) {
    handsTo(p, [[0.14, 0.07, 0.34], [-0.14, 0.07, 0.34]], push * 0.8);
  }
  const hy = STAND_HIP + p.hips[1], hz = p.hips[2];
  return { pose: p, root: { y: rootY, z: rootZ }, hip: { x: p.hips[0], y: rootY + hy, z: rootZ + hz }, seatTop: top };
}

/** Where each sole is in the world for a sitPose frame (root offset applied). */
export function sitFeet(sit) {
  const { pose, root } = sit;
  const hy = STAND_HIP + pose.hips[1], hz = pose.hips[2];
  return ["L", "R"].map((s) => {
    const pts = legPoints(hy, hz, pose.a[`Thigh_${s}`][0], pose.a[`Shin_${s}`][0], pose.a[`Foot_${s}`][0]);
    return { side: s, y: root.y + pts.sole, z: root.z + pts.ankle.z, ankleY: root.y + pts.ankle.y };
  });
}

/**
 * Lean on a wall or piece of furniture with both hands and weight on it.
 * surface: { height (m above the floor), distance (m in front of the spine) }.
 * The trunk leans until both straight arms reach their hand targets; the hips
 * shift back over the planted feet, and the legs are solved so the feet stay put.
 */
export function leanPose({ surface = { height: 1.05, distance: 0.52 }, t = 0, spread = 0.15 } = {}) {
  const spineY = STAND_HIP + 0.18; // spine joint above the floor, 1.08 m (pose.js SPINE_Y)
  const { height = 1.05, distance = 0.52 } = surface;
  const targets = [[spread, height, distance], [-spread, height, distance]];
  const lean = clamp(lockedLean(targets, spineY, ARM_REACH_M * 0.96, 0.9), 0.08, 0.9);
  const p = basePose("stand");
  // Weight goes onto the hands: hips ease back over the heels as the trunk comes forward.
  p.hips[2] = -0.13 * Math.sin(lean);
  const hy = STAND_HIP + p.hips[1], hz = p.hips[2];
  const leg = legIK(hy, hz, ANKLE_H, 0);
  for (const s of ["L", "R"]) {
    const out = s === "L" ? 0.07 : -0.07;
    p.a[`Thigh_${s}`] = [leg.thigh, 0, out];
    p.a[`Shin_${s}`] = [leg.shin, 0, 0];
    p.a[`Foot_${s}`] = [-(leg.thigh + leg.shin), 0, -out];
  }
  p.a.Spine = [lean, 0, 0];
  p.a.Head = [-0.35 * lean + 0.02 * Math.sin(t * 0.8), 0, 0];
  p.lift = 0.003 * Math.sin(t * 1.55);
  handsTo(p, inLeanedSpine(targets, spineY, lean), 1);
  return { pose: p, lean, spineY, targets, hipsBack: -p.hips[2] };
}
