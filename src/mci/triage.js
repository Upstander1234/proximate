// triage.js: START (Simple Triage and Rapid Treatment) mass casualty triage as plain rules.
//
// START was published in 1983 by Hoag Memorial Hospital Presbyterian and the Newport Beach Fire
// Department in California for sorting casualties at a multiple-casualty incident. It is a
// published triage scheme, not code from any project: the rules below are written from the
// published algorithm as taught in FEMA's CERT basic training and the US government's CHEMM and
// REMm references, and as this game's own education bank asks it. No external code is copied.
// SALT (Lerner et al., 2008) is named in the education bank too, but it is not implemented here.
//
// Criteria [E]:
//   - Can the casualty walk? A walking casualty is tagged Minor (green) and moved out of the way.
//   - Not walking: is the casualty breathing?
//       - No: open the airway once. Still not breathing: Expectant (black).
//         Breathing again: Immediate (red).
//       - Yes: more than 30 breaths a minute: Immediate (red).
//   - Perfusion: no radial pulse, or capillary refill over 2 seconds: Immediate (red).
//   - Mental status: does not follow simple commands: Immediate (red).
//   - None of the above: Delayed (yellow).
//
// Everything here is pure data and functions. No DOM, no engine, no patient.

/** START categories. rank is the loading order among transportable casualties. [E] for the four. */
export const TAGS = {
  immediate: { key: "immediate", label: "Immediate", color: "red", colorName: "Red", letter: "R", rank: 1, transportable: true,
    meaning: "Needs a life-saving intervention now" },
  delayed: { key: "delayed", label: "Delayed", color: "yellow", colorName: "Yellow", letter: "Y", rank: 2, transportable: true,
    meaning: "Serious, but treatment and transport can wait" },
  minor: { key: "minor", label: "Minor", color: "green", colorName: "Green", letter: "G", rank: 3, transportable: true,
    meaning: "Walking wounded" },
  expectant: { key: "expectant", label: "Expectant", color: "black", colorName: "Black", letter: "B", rank: 4, transportable: false,
    meaning: "Deceased or expected not to survive with the resources at hand" },
};
export const TAG_KEYS = ["immediate", "delayed", "minor", "expectant"];
/** Sort rank for a casualty with no tag yet: never ahead of a tagged casualty. [G] */
export const UNTAGGED_RANK = 9;

/** [E] START: more than 30 breaths a minute is Immediate. */
export const RESP_RATE_MAX = 30;
/** [E] START: capillary refill over 2 seconds (or no radial pulse) is Immediate. */
export const CAP_REFILL_MAX_S = 2;

/** Tag colours for the dark screens. The black tag is drawn a readable gray; its label says Black. */
export const TAG_CSS = { immediate: "#D6453D", delayed: "#E0B02A", minor: "#4FA357", expectant: "#7D837B" };

export const isTag = (t) => typeof t === "string" && TAG_KEYS.includes(t);
export const rankOf = (t) => (isTag(t) ? TAGS[t].rank : UNTAGGED_RANK);
/** "Immediate (Red)" or "Not tagged". */
export const tagLabel = (t) => (isTag(t) ? `${TAGS[t].label} (${TAGS[t].colorName})` : "Not tagged");
/** "Immediate" or "Not tagged". */
export const tagShort = (t) => (isTag(t) ? TAGS[t].label : "Not tagged");
/** The tag for a scenario's colour role ("red", "yellow", "green", "black"), or null. */
export function tagFromColor(name) {
  const key = String(name ?? "").toLowerCase();
  return TAG_KEYS.find((t) => TAGS[t].color === key) ?? null;
}

/** What each unfinished START step asks. Player-facing text: no em dashes. */
export const STEP_QUESTIONS = {
  walking: "Can the casualty walk?",
  breathing: "Is the casualty breathing?",
  breathingAfterPosition: "Open the airway once. Is the casualty breathing now?",
  respiratoryRate: "Count the breaths in a minute.",
  perfusion: "Check a radial pulse and capillary refill.",
  mentalStatus: "Ask the casualty to follow a simple command.",
};

const done = (tag, step, reason) => ({ complete: true, tag, step, reason });
const pending = (next) => ({ complete: false, tag: null, next, question: STEP_QUESTIONS[next] });

/**
 * START triage from scene findings.
 * findings: {
 *   walking: true | false,                 can the casualty walk on their own?
 *   breathing: true | false,               breathing on their own?
 *   breathingAfterPosition: true | false,  only when breathing is false: after one airway position
 *   respiratoryRate: number per minute,    only when breathing is true
 *   radialPulse: true | false,             radial pulse present?
 *   capillaryRefillS: number seconds,      capillary refill time
 *   followsCommands: true | false,         follows a simple command?
 * }
 * Returns { complete: true, tag, step, reason } at the first deciding step, or
 * { complete: false, tag: null, next, question } when a finding is still missing.
 */
export function startTriage(f = {}) {
  if (f.walking === true) return done("minor", "walking", "Walking: minor (walking wounded)");
  if (f.walking !== false) return pending("walking");

  if (f.breathing === false) {
    if (f.breathingAfterPosition === true) return done("immediate", "breathingAfterPosition", "Breathing again after the airway was opened");
    if (f.breathingAfterPosition === false) return done("expectant", "breathingAfterPosition", "Still not breathing after the airway was opened");
    return pending("breathingAfterPosition");
  }
  if (f.breathing !== true) return pending("breathing");

  const rr = f.respiratoryRate == null ? NaN : Number(f.respiratoryRate);
  if (!Number.isFinite(rr)) return pending("respiratoryRate");
  if (rr > RESP_RATE_MAX) return done("immediate", "respiratoryRate", `Breathing ${rr} a minute, over ${RESP_RATE_MAX}`);

  // Perfusion: a radial pulse that is not there, or a refill over 2 seconds, is inadequate.
  // Either sign alone is enough to call it inadequate; either alone can call it adequate.
  const pulse = typeof f.radialPulse === "boolean" ? f.radialPulse : null;
  const refill = f.capillaryRefillS == null ? NaN : Number(f.capillaryRefillS);
  const refillKnown = Number.isFinite(refill);
  if (pulse === false) return done("immediate", "perfusion", "No radial pulse");
  if (refillKnown && refill > CAP_REFILL_MAX_S) return done("immediate", "perfusion", `Capillary refill ${refill} s, over ${CAP_REFILL_MAX_S} s`);
  if (pulse !== true && !refillKnown) return pending("perfusion");

  if (f.followsCommands === false) return done("immediate", "mentalStatus", "Does not follow simple commands");
  if (f.followsCommands !== true) return pending("mentalStatus");
  return done("delayed", "mentalStatus", "Not walking, breathing under 30 a minute, good perfusion, follows commands");
}
