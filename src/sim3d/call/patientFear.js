// patientFear.js: a fear of needles or masks that reassurance and explanation can get past.
// Pure rules: no Babylon, no DOM, no physiology writes and no new physiology values.
//
// Some patients carry a fear flag for needles or for masks, drawn from the call key and seed so the
// same patient always has the same fear. When a needle or a mask comes near they tense, pull away
// or refuse, and the scene shows it on the body. A short reassurance or explanation action drops
// the fear one level, enough to allow the procedure; the drop is better when the player's existing
// relationship with patients and the patient's own cooperation are good. Ignoring the refusal
// leaves it on the call record, where the existing care-point rule counts it (shiftScore.js).

export const FEAR_NONE = 0;
export const FEAR_TENSE = 1;
export const FEAR_REFUSE = 2;
export const FEAR_KINDS = Object.freeze(["needle", "mask"]);
/** [G] Short action time, seconds: about the length of a calm sentence and an answer. */
export const REASSURE_S = 4;
/** [G] Existing relationship (0..1 after clamping) and cooperation (0..1) that make one reassurance worth two levels. */
export const STRONG_BOND_AT = 0.5;
export const STRONG_COOPERATION_AT = 0.8;

const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, Number.isFinite(v) ? v : lo));

const hashText = (text) => {
  let h = 2166136261 >>> 0;
  for (const ch of String(text)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  return h;
};

/** Deterministic fear flag: { needle, mask }, each 0 (none), 1 (tense, pulls away) or 2 (refuses). */
export function fearProfileFor({ key = "call", seed = 0 } = {}) {
  const h = hashText(`${seed}:${key}:patientFear`);
  const a = (h % 1000) / 1000;
  const b = ((h >>> 10) % 1000) / 1000;
  // About a third of patients fear the needle and a quarter fear the mask; most of those tense and
  // pull away rather than refuse outright. Gameplay setting, no anchor.
  const needle = a < 0.32 ? (a < 0.10 ? FEAR_REFUSE : FEAR_TENSE) : FEAR_NONE;
  const mask = b < 0.26 ? (b < 0.08 ? FEAR_REFUSE : FEAR_TENSE) : FEAR_NONE;
  return { needle, mask };
}

export const fearLevel = (profile, kind) => clamp(profile?.[kind] ?? 0, FEAR_NONE, FEAR_REFUSE);

export const FEAR_ACTION = Object.freeze({
  needle: {
    tense: "They go tense and pull the arm back as the needle comes near.",
    refuse: "They clamp the arm to their chest and shake their head at the needle.",
    explain: "You show them the needle and explain what it is for and how quick it is.",
    explainShort: "You tell them the needle only takes a second and that you will steady the arm.",
    ready: "All right. Go ahead.",
    stillWaiting: "Just... give me a second.",
    line: "No needles. Please.",
  },
  mask: {
    tense: "They lean their head away and lift a hand to keep the mask off.",
    refuse: "They turn their face into the pillow and push the mask away.",
    explain: "You hold the mask where they can see it and explain how it helps their breathing.",
    explainShort: "You tell them the mask is only air and that you will keep it loose.",
    ready: "Okay. Put it on.",
    stillWaiting: "Not yet. Just a moment.",
    line: "Don't put that on me.",
  },
});

/**
 * What happens when a needle or mask comes near this patient. Blocks while the fear level is above
 * zero. An unresponsive patient has no fear response and the procedure goes ahead.
 */
export function approachFear({ kind = null, level = 0, awake = true } = {}) {
  const a = FEAR_ACTION[kind];
  if (!a || !awake || !(level > FEAR_NONE)) return { allowed: true, reaction: "none", block: false, action: "", line: "" };
  if (level >= FEAR_REFUSE) return { allowed: false, reaction: "refuse", block: true, action: a.refuse, line: a.line };
  return { allowed: false, reaction: "pullAway", block: true, action: a.tense, line: a.line };
}

/**
 * The player reassures or explains. The fear drops one level; it drops two when the existing
 * relationship standing (0..1) and the patient's own cooperation (0..1) are both strong.
 */
export function reassureFear({ kind = null, level = 0, relationship = 0, cooperation = 0.5 } = {}) {
  const a = FEAR_ACTION[kind];
  const before = clamp(level, FEAR_NONE, FEAR_REFUSE);
  if (!a || before <= 0) return { level: 0, drop: 0, allowed: true, action: "", line: "" };
  const strong = clamp(relationship) >= STRONG_BOND_AT && clamp(cooperation) >= STRONG_COOPERATION_AT;
  const drop = strong ? 2 : 1;
  const next = Math.max(0, before - drop);
  return { level: next, drop, allowed: next <= 0, action: a.explain, line: next <= 0 ? a.ready : a.stillWaiting };
}

/**
 * Running state for one call. `attempt(kind, ctx)` tries to bring the needle or mask near;
 * `reassure(kind, ctx)` is the player's short reassurance action; `summary` reports what stayed
 * unanswered for the care-point rule. A kind the player never tried to use does not count as
 * ignored, because the patient was never put in that position.
 */
export function createPatientFear({ profile = { needle: 0, mask: 0 } } = {}) {
  const levels = { needle: fearLevel(profile, "needle"), mask: fearLevel(profile, "mask") };
  const blocked = new Set();
  let attempts = 0, reassured = 0;
  function attempt(kind, { awake = true } = {}) {
    if (!FEAR_KINDS.includes(kind)) return { allowed: true, reaction: "none", block: false, action: "", line: "" };
    attempts += 1;
    const r = approachFear({ kind, level: levels[kind], awake });
    if (r.block) blocked.add(kind);
    return r;
  }
  function reassure(kind, ctx = {}) {
    if (!FEAR_KINDS.includes(kind)) return { level: 0, drop: 0, allowed: true, action: "", line: "" };
    const r = reassureFear({ kind, level: levels[kind], ...ctx });
    levels[kind] = r.level; reassured += 1;
    if (r.allowed) blocked.delete(kind);
    return r;
  }
  const unresolvedKinds = () => [...blocked].filter((k) => levels[k] > 0);
  return {
    attempt, reassure,
    get levels() { return { ...levels }; },
    get pending() { return unresolvedKinds().map((kind) => ({ kind, level: levels[kind] })); },
    get summary() {
      return { profile: { needle: fearLevel(profile, "needle"), mask: fearLevel(profile, "mask") },
        levels: { ...levels }, attempts, reassured,
        refusals: [...blocked], unresolved: unresolvedKinds().length };
    },
  };
}
