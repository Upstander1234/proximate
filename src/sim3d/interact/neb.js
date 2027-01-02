// neb.js: nebulizer flow as rules only, no rendering and no DOM, so a plain Node check can drive
// it. The dial stops at the regulator's real detents; the flow it passes decides the mist, and the
// accepted band and the messages are the 2D medication minigame's own.
import { assistToleranceMult } from "../../procedureAssist.js";

export const NEB_MIN_LPM = 6;
export const NEB_MAX_LPM = 10;
export const NEB_TOL_LPM = 2;

/** The detents the flow dial stops at, 0 to 15 liters a minute. */
export const NEB_FLOW_STEPS = Object.freeze([0, 1, 2, 3, 4, 5, 6, 8, 10, 12, 15]);

/** What the patient gets from the dial's current detent. */
export const nebFlowAt = (step) => NEB_FLOW_STEPS[Math.max(0, Math.min(NEB_FLOW_STEPS.length - 1, step))] ?? 0;

/** Move the dial by detents. Returns the new detent index and the flow it passes. */
export function turnNebFlow(step, by) {
  const next = Math.max(0, Math.min(NEB_FLOW_STEPS.length - 1, step + by));
  return { step: next, flowLpm: nebFlowAt(next) };
}

/** Accepted flow band in liters a minute for an assist tier. */
export function nebFlowRange(assist = "standard") {
  const tol = NEB_TOL_LPM * assistToleranceMult(assist);
  return { min: NEB_MIN_LPM - tol, max: NEB_MAX_LPM + tol };
}

/** Check the flow set on the device itself. */
export function checkNebFlow(flow, assist = "standard") {
  const { min, max } = nebFlowRange(assist);
  if (flow < min) return { ok: false, why: "Barely any mist comes out of the mouthpiece." };
  if (flow > max) return { ok: false, why: "The mist blows out of the mouthpiece in a stream and the cup is running dry." };
  return { ok: true, why: "Mist is flowing, patient is breathing it in." };
}
