// dragPose.js: the player's grip and the patient's limp slide during the shade drag.
// Pure values plus the existing limp module, so verifyPatrolDrag.mjs can check it.
import { limpPose } from "../people/limp.js";

const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));

/** How much limp the patient shows: their own unresponsiveness, and at least a loose drag. */
export function dragLimpWeight(out = 0, drag = null) {
  if (!drag?.active) return out;
  return Math.max(out, clamp(0.55 + 0.45 * (drag.effort ?? 1)));
}

/** The patient pose with limp motion added, using people/limp.js. */
export function dragPatientPose(pose, limp, { out = 0, drag = null, posture = "supine" } = {}) {
  return limpPose(pose, limp, { out: dragLimpWeight(out, drag), posture });
}

/** Both hands under the patient's arms, gripping and pulling with a small working wobble. */
export function dragHandSites(sites, { t = 0, effort = 1 } = {}) {
  const e = clamp(effort);
  const wobble = 0.012 * Math.sin(t * 7) * e;
  return {
    L: { x: sites.underL.x, y: sites.underL.y + wobble, z: sites.underL.z },
    R: { x: sites.underR.x, y: sites.underR.y - wobble, z: sites.underR.z },
    grip: 0.85 + 0.15 * e, pose: "wrap", poseL: "wrap", effort: e,
  };
}
