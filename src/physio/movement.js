// movement.js — what being jolted does to a body.
//
// The stair chair and the ED bed transfer both emit a jolt, count it, and until now nothing read
// it: a rough carry cost time and said so, and the patient on the chair felt nothing. A jolt
// through an injured body is a real nociceptive input, and the one the crew can see: it is why a
// limb is splinted before it is moved and why a careful lift is taught as care rather than
// courtesy.
//
// pat.moveStim (0-1) is how hard the body is being jolted right now, written by the 3D layer each
// time a jolt lands, the same contract pat.suctionStim already uses for the pharynx. This module
// turns it into pat.movementPain, which pk.js adds to the patient's own pain before the nerve
// block, the central-sensitization gain and the painSensitivity trait touch it. So a jolt through
// a sensitized body hurts more, a blocked limb hurts less, and an opioid on board blunts the
// result, all through the mechanisms that were already there.
//
// WHAT IS NOT MODELED, and should not be read as modeled: the clot at a wound. A jolt that
// restarts bleeding is real, and it cannot be built on what the engine holds today.
// pat.clotStrength is whole-body coagulation competence, derived every tick in coagulation.js from
// thrombin and fibrinogen, so writing it would be both overwritten and wrong in kind: a jolt does
// not change how well blood clots, it tears the plug off one wound. That needs a per-wound plug
// state the engine does not have. Nor is a displaced tube or line modeled, for the same reason:
// pat.artificialAirway is a fraction of dead space bypassed, set from the device dose, with
// nothing that represents how well seated it is. Head and spine are out too, there being no
// per-region injury anywhere in the engine (docs/design/3d.md says the same of the survey).

// Feel settings, no anchor [A]: a hard jolt through a badly hurt body is worth a few points out of
// ten, short of what the injury itself is already worth, and it fades over tens of seconds rather
// than lingering. The floor is what a jolt costs a body with nothing wrong with it, which is
// nearly nothing: a healthy person carried roughly is jostled, not hurt.
const MOVE_PAIN_MAX = 4;
const MOVE_PAIN_FLOOR = 0.15;
const MOVE_PAIN_TAU_S = 20;
const MOVE_STIM_TAU_S = 2;

/**
 * Turn the jolt landing right now into a pain input, and let both fade.
 * dt is MINUTES, like every other updateX in this directory.
 */
export function updateMovementInsult(pat, dt) {
  const stim = Math.max(0, Math.min(1, pat.moveStim || 0));
  // How much there is to hurt. A patient's own pain is the engine's only statement that something
  // on this body is injured, so it stands in for one: a fractured femur presents at 8 or 9, a
  // settled overdose at 0. The floor keeps a jolt from being free on a patient who reports none.
  const injured = MOVE_PAIN_FLOOR + (1 - MOVE_PAIN_FLOOR) * Math.min(1, (pat.intrinsicPain || 0) / 10);
  const target = MOVE_PAIN_MAX * stim * injured;
  const secs = Math.max(0, dt) * 60;
  // Pain rises to the jolt at once and falls away after it, so the spike lands on the tick the
  // jolt does rather than ramping into it.
  const now = pat.movementPain || 0;
  pat.movementPain = target > now ? target : now + (target - now) * (1 - Math.exp(-secs / MOVE_PAIN_TAU_S));
  // The stimulus itself is an impulse: the 3D layer sets it when a jolt lands and the engine
  // spends it, so a single wrench is a single spike and a bumped descent is a run of them.
  pat.moveStim = stim * Math.exp(-secs / MOVE_STIM_TAU_S);
}

// How hard a jolt is, as a stimulus. Both devices that emit one say only whether it was hard: the
// stair chair calls it hard when the chair drops a whole flight or a wheel leaves the nosing with
// one hand on it, and soft when the descent is merely rushed. Kept here rather than in either
// device so the chair, the bed transfer and the cot, when it has jolts of its own, cannot drift
// apart on what a jolt is worth. Feel settings, no anchor [A].
export const joltStimulus = (hard = false) => (hard ? 1 : 0.45);
