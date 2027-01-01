// patrolWalkUp.js: where the two PATROL volunteers come from, when they walk and when
// they kneel beside the heat stroke patient. Pure numbers and poses (people/pose.js);
// no Babylon. The call draws and moves them; call/bystander.js keeps the timing.
import { basePose, kneelPose, KNEEL_S } from "../people/pose.js";
import { WALK_CYCLE_M } from "../people/clipPose.js";

export const PATROL_OFFICERS = 2;
export const PATROL_APPROACH_M = 7;
export const PATROL_WALK_MPS = 1.4;
export const PATROL_SPACING_M = 1.0;
export const PATROL_KNEEL_OFFSET_M = 0.65;

const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));

export function patrolApproachS(approachM = PATROL_APPROACH_M) {
  return approachM / PATROL_WALK_MPS;
}

/**
 * Start and kneeling points for the PATROL officers. `from` is the direction from the
 * patient toward where they come from; the two walk in side by side and kneel at the
 * patient's two sides.
 */
export function patrolPlan({ patient, from = { x: 1, z: 0 }, count = PATROL_OFFICERS, approachM = PATROL_APPROACH_M } = {}) {
  const px = patient?.x ?? 0, pz = patient?.z ?? 0;
  const fl = Math.hypot(from?.x ?? 0, from?.z ?? 0) || 1;
  const fx = (from?.x ?? 0) / fl, fz = (from?.z ?? 0) / fl;
  const sx = -fz, sz = fx;
  return Array.from({ length: count }, (_, index) => {
    const side = count === 1 ? 0 : index === 0 ? -1 : index === 1 ? 1 : (index - (count - 1) / 2);
    const start = { x: px + fx * approachM + sx * side * PATROL_SPACING_M, z: pz + fz * approachM + sz * side * PATROL_SPACING_M };
    const target = { x: px + sx * side * PATROL_KNEEL_OFFSET_M, z: pz + sz * side * PATROL_KNEEL_OFFSET_M };
    return {
      index, start, target, distance: Math.hypot(start.x - target.x, start.z - target.z),
      approachS: patrolApproachS(approachM),
      yaw: Math.atan2(px - target.x, pz - target.z) + Math.PI,
    };
  });
}

/** The timing of one arrival, from the 911 call onward. */
export function patrolOfficerState(t, calledAt, { eta = 60, approachS = patrolApproachS(), kneelS = KNEEL_S } = {}) {
  if (calledAt == null) return { visible: false, phase: "waiting", walk: 0, kneel: 0, handoverS: 0 };
  const walkStart = calledAt + eta - approachS, walkEnd = calledAt + eta;
  if (t < walkStart) return { visible: false, phase: "waiting", walk: 0, kneel: 0, handoverS: 0 };
  if (t < walkEnd) return { visible: true, phase: "walking", walk: clamp((t - walkStart) / approachS), kneel: 0, handoverS: 0 };
  const handoverS = t - walkEnd;
  const kneel = clamp(handoverS / kneelS);
  return { visible: true, phase: kneel < 1 ? "kneeling" : "handover", walk: 1, kneel, handoverS };
}

/** Where the officer stands or kneels at this state. */
export function patrolPlace(plan, state) {
  if (!state?.visible) return { visible: false, x: plan.target.x, z: plan.target.z, yaw: plan.yaw };
  const k = state.phase === "walking" ? state.walk : 1;
  return {
    visible: true,
    x: plan.start.x + (plan.target.x - plan.start.x) * k,
    z: plan.start.z + (plan.target.z - plan.start.z) * k,
    yaw: plan.yaw,
  };
}

/** The existing pose for this officer: a walk cycle on the way, then the half kneel. */
export function patrolOfficerPose(t, state, plan) {
  if (state.phase === "walking") return basePose("walk", ((state.walk * plan.distance) / WALK_CYCLE_M + (plan.index ?? 0) * 0.5) % 1);
  if (state.phase === "kneeling" || state.phase === "handover") return kneelPose(state.kneel, t, false, 0.75);
  return basePose("stand");
}
