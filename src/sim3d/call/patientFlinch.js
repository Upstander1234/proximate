// patientFlinch.js: flinching, groaning and pulling away when a hurt part is touched or moved.
// Pure rules over the existing injury and pain data: the case's own hurt area (staging painAt and
// the complaint) and the patient's existing pain score. No new physiology value and no physiology
// write. The scene shows the reaction on the body and can interrupt or slow an act that needs the
// part still.
import { hurtAreas } from "./patientComfort.js";

export { hurtAreas };

/** [G] Pain bands on the existing 0 to 10 pain score. bodyState (people/pose.js) starts showing pain above 2. */
export const PAIN_WINCE = 2;
export const PAIN_FLINCH = 4;
export const PAIN_PULL = 7;
/** [G] Extra seconds an act takes when the patient flinches, as a fraction of the act's own time. */
export const FLINCH_SLOW = 0.5;

export const FLINCH_LINE = Object.freeze({
  wince: "Ow.",
  flinch: "Careful, that hurts.",
  groan: "Ahh... that hurts.",
  pullAway: "Stop. Give me a second.",
});

export const PART_LABEL = Object.freeze({
  head: "head", chest: "chest", abdo: "belly", back: "back",
  armR: "right arm", armL: "left arm", legR: "right leg", legL: "left leg",
});

const NONE = Object.freeze({ react: "none", part: null, strength: 0, slow: 0, interrupt: false, action: "", line: "" });

/**
 * What the patient does when `area` is touched, moved or worked on.
 * `hurt` is the list from hurtAreas; `pain` is the existing 0 to 10 pain score; `sensitivity` is the
 * existing painSensitivity trait (default 1). Returns a reaction:
 *   wince    small, no slowdown
 *   flinch   pulls back, slows an act that needs the part still
 *   groan    curled or breath-held complaint, slows the act
 *   pullAway strong withdrawal, interrupts an act that needs the part still
 */
export function flinchFor({ area = null, hurt = [], pain = 0, sensitivity = 1, awake = true } = {}) {
  if (!awake || !area || !hurt.includes(area)) return NONE;
  const p = Math.max(0, Number(pain) || 0);
  const s = Math.max(0.5, Math.min(1.5, Number(sensitivity) || 1));
  // An area the case already says is hurt counts as at least a wince even before the pain score climbs.
  const score = Math.max(p, PAIN_WINCE) * s;
  const label = PART_LABEL[area] ?? "part";
  if (score >= PAIN_PULL) {
    const action = area === "abdo" || area === "chest" || area === "back"
      ? `They curl away and cry out as you touch the ${label}.`
      : `They cry out and pull the ${label} away from you.`;
    return { react: "pullAway", part: area, strength: 1, slow: 0, interrupt: true, action, line: FLINCH_LINE.pullAway };
  }
  if (score >= PAIN_FLINCH) {
    const coiled = area === "abdo" || area === "chest" || area === "back";
    const react = coiled ? "groan" : "flinch";
    const action = coiled ? `They groan and guard the ${label}.` : `They flinch and draw the ${label} back.`;
    return { react, part: area, strength: 0.7, slow: FLINCH_SLOW, interrupt: false, action, line: FLINCH_LINE[react] };
  }
  if (score >= PAIN_WINCE) {
    return { react: "wince", part: area, strength: 0.35, slow: 0, interrupt: false,
      action: `They wince as you touch the ${label}.`, line: FLINCH_LINE.wince };
  }
  return NONE;
}

/**
 * Which body area an exam or procedure id works on, or null. Exam ids are the sweep and field ids
 * the 3D scene already uses; limb ids carry their side.
 */
export function areaForAction(id = "") {
  const s = String(id);
  if (/^(sweep_)?abdo\b/.test(s)) return "abdo";
  if (/^(sweep_)?(chest|torso)\b/.test(s)) return "chest";
  if (/^(sweep_)?head\b/.test(s)) return "head";
  if (/^(sweep_)?neck\b/.test(s)) return null;
  if (/^(sweep_)?armR\b/.test(s)) return "armR";
  if (/^(sweep_)?armL\b/.test(s)) return "armL";
  if (/^(sweep_)?legR\b/.test(s)) return "legR";
  if (/^(sweep_)?legL\b/.test(s)) return "legL";
  if (/^(lung_|heart_)/.test(s)) return "chest";
  if (/^fast_/.test(s)) return "armR";
  if (/^(iv|io)_armR/.test(s)) return "armR";
  if (/^(iv|io)_armL/.test(s)) return "armL";
  if (/^(iv|io)_legR/.test(s)) return "legR";
  if (/^(iv|io)_legL/.test(s)) return "legL";
  if (/^(im|epi|glucagon|inject)/.test(s)) return "legR";
  if (/^(gluc|fingerstick)/.test(s)) return "armR";
  if (/^(bvm|neb|oxygen|o2)/.test(s)) return null;
  return null;
}

/** The time multiplier for an act that the patient flinched during. 1 when there is no slowdown. */
export const slowFactor = (result) => 1 + Math.max(0, Math.min(1, Number(result?.slow) || 0));
