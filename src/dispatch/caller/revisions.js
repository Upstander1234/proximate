// revisions.js: a caller changing their story. A 911 caller (./caller.js) answers from what they can
// see, and what they can see changes, or they first say the easy thing. Every claim the caller
// makes passes through attachCaller (./index.js) into the call record; this file compares a new
// claim with the one before it and says in plain words where the account moved, so the dispatcher
// reads "the caller changed their account" instead of finding it between two lines of the log.
//
// Pure text and data. The field names are the record's own (core/types.js, incident/domains), which
// is what attachCaller files a caller's claims under (toRecord there).

// Facts about the patient or the scene, as opposed to a way of reaching the caller. Address is left
// out on purpose: a house number that comes out wrong and is corrected on a second ask is a
// correction, not a changed story. So are callback, name, relation and the clue they add later.
const STORY = new Set([
  "conscious", "breathing", "bleeding", "seizing", "patients", "drugs", "complaint", "type",
  "sceneSafe", "hazard", "color", "stroke", "pain", "pregnant", "meds", "history", "allergies",
]);

// Values that are not a claim at all: the caller could not tell, or was not asked for this.
const NO_CLAIM = new Set(["", "unknown", "cannot check", "cant check", "can't check"]);

const LABEL = {
  conscious: "the patient", breathing: "breathing", bleeding: "bleeding", seizing: "seizure activity",
  patients: "patient count", drugs: "drug use", complaint: "the complaint", type: "the call type",
  sceneSafe: "the scene", hazard: "the hazard", color: "color", stroke: "the stroke check", pain: "pain",
  pregnant: "pregnancy", meds: "the medicine list", history: "the medical history", allergies: "the allergy list",
};

// One value, as a person would say it in the note. A value with no entry is read as it was stored.
const WORDS = {
  conscious: { yes: "awake", no: "not awake" },
  breathing: { normal: "normal", difficult: "difficult", abnormal: "abnormal", none: "not breathing" },
  bleeding: { none: "none", some: "some", heavy: "heavy" },
  seizing: { true: "present", false: "none" },
  drugs: { denied: "denied", suspected: "suspected" },
  sceneSafe: { yes: "safe", no: "not safe" },
  pregnant: { true: "yes", false: "no" },
  allergies: { "none known": "none" },
  meds: { "none known": "none" },
  history: { "none known": "none" },
};

const norm = (v) => (Array.isArray(v) ? v.join(", ") : typeof v === "string" ? v.trim().toLowerCase() : String(v));
const noClaim = (v) => v == null || NO_CLAIM.has(norm(v));

/** Whether `to` says something different from `from` about the same field. */
export function isChange(field, from, to) {
  if (!STORY.has(field) || from == null || to == null) return false;
  if (noClaim(from) || noClaim(to)) return false;
  return norm(from) !== norm(to);
}

/** Every field in `next` that contradicts the claim already on record (`prior`). */
export function revisionsIn(prior = {}, next = {}) {
  const out = [];
  for (const [field, value] of Object.entries(next ?? {})) {
    const was = prior?.[field];
    if (isChange(field, was, value)) out.push({ field, from: was, to: value });
  }
  return out;
}

/** One value, in words. */
export function valueWords(field, value) {
  const key = norm(value);
  return WORDS[field]?.[key] ?? key;
}

/** One revision as a sentence piece: "breathing was normal, now not breathing". */
export function revisionWords({ field, from, to }) {
  return `${LABEL[field] ?? field} was ${valueWords(field, from)}, now ${valueWords(field, to)}`;
}

/** The note filed on the incident for one or more revisions (player-facing text, no dashes). */
export function revisionNote(revisions = []) {
  const parts = revisions.map(revisionWords);
  return parts.length ? `Caller changed their account: ${parts.join("; ")}.` : "";
}
