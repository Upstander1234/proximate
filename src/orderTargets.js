// orderTargets.js: where a crew-ordered tourniquet or IV goes.
//
// WHY THIS EXISTS. Crew orders used to pick "the first free limb" in list
// order: on the roof-fall call the crew put a tourniquet on the LEFT ARM while
// the arterial bleed was in the RIGHT THIGH, and every crew IV was an 18 in
// the first limb without a line, even one with a tourniquet already on it.
// A crew order that acts on the body now goes where the player chose, or, with
// no choice, to a default derived only from what the player can see (an
// exposed, bleeding limb). Never an arbitrary limb.
//
// Pure: no React, no patient object, no condition reads. The caller builds
// `observed` from the wounds it already shows on the body map, using the same
// exposure rule (a wound under clothing is not observable).

export const LIMBS = ["armL", "armR", "legL", "legR"];
// Same catheter sizes AccessMinigame.jsx offers the player (and access.js's
// per-gauge flow table covers).
export const IV_GAUGES = [14, 16, 18, 20, 22, 24];
export const DEFAULT_IV_GAUGE = 18;
// Preferred IV order: arms before legs, dominant-side-agnostic right first,
// matching the player's own procActs() fallback site ("armR").
const IV_ORDER = ["armR", "armL", "legR", "legL"];
const LIMB_WORDS = { armL: "left arm", armR: "right arm", legL: "left leg", legR: "right leg" };

export const NO_TQ_LIMB_LINE = "Which limb? I can't see where it's bleeding from.";

const has = (list, l) => Array.isArray(list) && list.includes(l);
const tqOn = (done, l) => !!(done && done[`tq@${l}`]);

// observed: { [limb]: {type, severity, bleed} } for exposed limbs with a wound.
// `woundDef` is injected (physio/wounds.js) so this module reads no physio.
export function observedLimbWounds(wounds, exposed, woundDef) {
  const observed = {};
  for (const limb of LIMBS) {
    const w = wounds && wounds[limb];
    if (!w || !(exposed && exposed[limb])) continue;
    const d = typeof woundDef === "function" ? woundDef(w) : null;
    observed[limb] = { type: w.type, severity: w.severity, bleed: d && d.bleed > 0 ? d.bleed : 0 };
  }
  return observed;
}

// Limbs with no tourniquet on and none being applied by another hand.
export function tqTargets({ done, pending } = {}) {
  return LIMBS.filter((l) => !tqOn(done, l) && !has(pending, l));
}

// The observed limb bleeding hardest that still has no tourniquet (ties go to
// LIMBS order). No observed bleeding limb: null.
export function defaultTqLimb({ observed, done, pending } = {}) {
  let best = null, bestBleed = 0;
  for (const l of tqTargets({ done, pending })) {
    const b = (observed && observed[l] && observed[l].bleed) || 0;
    if (b > bestBleed) { best = l; bestBleed = b; }
  }
  return best;
}

// Limbs with no line, no tourniquet (nothing given below it reaches the
// circulation) and none being worked by another hand.
export function ivTargets({ ivSites, done, pending } = {}) {
  return LIMBS.filter((l) => !has(ivSites, l) && !tqOn(done, l) && !has(pending, l));
}

// Unwounded limbs first, arms before legs; every candidate wounded: the first
// candidate; none: null.
export function defaultIvSite({ observed, ivSites, done, pending } = {}) {
  const free = ivTargets({ ivSites, done, pending });
  const ordered = IV_ORDER.filter((l) => free.includes(l));
  if (!ordered.length) return null;
  return ordered.find((l) => !(observed && observed[l])) || ordered[0];
}

// null when the crew can carry out taskId on limb, else the crew's spoken
// refusal. state: {done, ivSites, pending}.
export function validateTarget(taskId, limb, state = {}) {
  const { done, ivSites, pending } = state;
  if (taskId === "tq") {
    if (!limb) return NO_TQ_LIMB_LINE;
    if (!LIMBS.includes(limb)) return "A tourniquet goes on an arm or a leg.";
    if (tqOn(done, limb)) return `There's already a tourniquet on the ${LIMB_WORDS[limb]}.`;
    if (has(pending, limb)) return `Someone's already putting one on the ${LIMB_WORDS[limb]}.`;
    return null;
  }
  if (taskId === "iv") {
    if (!limb) return "No good site left for a line.";
    if (!LIMBS.includes(limb)) return "I need an arm or a leg for a line.";
    if (tqOn(done, limb)) return `There's a tourniquet on the ${LIMB_WORDS[limb]}. Nothing I push there gets past it.`;
    if (has(ivSites, limb)) return `There's already a line in the ${LIMB_WORDS[limb]}.`;
    if (has(pending, limb)) return `Someone's already working a line in the ${LIMB_WORDS[limb]}.`;
    return null;
  }
  return null;
}
