// cprScore.js: what one compression is worth and how the rescuer tires, shared by the 2D CPR
// minigame (components/CprMinigame.jsx) and the 3D call (sim3d/call/compressions.js). Pure.
export const DEPTH_LO = 5, DEPTH_HI = 6; // cm
const clamp01 = (x) => Math.max(0, Math.min(1, x));
const depthScore = (d) => (d >= DEPTH_LO && d <= DEPTH_HI ? 1 : clamp01(1 - (d < DEPTH_LO ? DEPTH_LO - d : d - DEPTH_HI) / 2));
const rateScore = (r) => (r == null ? 1 : r < 100 ? clamp01(1 - (100 - r) / 40) : r > 120 ? clamp01(1 - (r - 120) / 40) : 1);

export const REGEN_PER_SEC = 100 / 60; // a full bar back in a minute of rest
export const staminaDrain = (fitness) => 100 / (120 + 12 * (fitness ?? 10)); // per compression
/** 1 above half stamina, falling to 0.55 when empty. */
export const fatigueMult = (st) => (st >= 50 ? 1 : 0.55 + 0.45 * (st / 50));
/** 0 to 1 for one compression of `depth` cm at `rate` per minute, by a rescuer with that fatigue. */
export const compressionScore = (depth, rate, fm = 1) => (0.6 * depthScore(depth) + 0.4 * rateScore(rate)) * (0.7 + 0.3 * fm);
