// aiCrew.js: what an AI crew is allowed to do. Other ambulances, fire and police units (on the
// radio and in the world) assess and transport. They never treat: no drugs, no airway, no IV, no
// shocks, no splinting, no compressions. Pure rules and a guard so a treatment verb added later
// fails a check instead of silently reaching a patient.
export const AI_CREW_VERBS = Object.freeze(["assess", "observe", "report", "request", "wait", "transport", "handoff"]);

export const TREATMENT_VERBS = Object.freeze([
  "treat", "drug", "dose", "medicate", "airway", "intubate", "suction", "ventilate", "bvm", "oxygen",
  "iv", "line", "shock", "defib", "cardioversion", "pace", "splint", "cpr", "compress", "glucose",
  "tourniquet", "tq", "epi", "saline", "naloxone", "midazolam", "ketamine",
]);

const TREAT_RE = /\b(treat|drug|dose|medicat|airway|intubat|suction|ventilat|bvm|oxygen|\biv\b|shock|defib|cardioversion|pace|splint|\bcpr\b|compress|glucose|tourniquet|\btq\b|epi|saline|naloxone|midazolam|ketamine)\b/i;
const ASSESS_ATTACH = new Set(["pulseox", "bpcuff", "leads", "thermometer", "capno"]);

export function isTreatmentVerb(verb) {
  return TREAT_RE.test(String(verb ?? ""));
}

/** Throws on any verb that is not assess/transport or that names a treatment. */
export function guardAiCrewAction(verb) {
  const v = String(verb ?? "").trim().toLowerCase();
  if (!v || !AI_CREW_VERBS.includes(v) || isTreatmentVerb(v)) {
    throw new Error(`AI crew cannot perform "${verb}": AI crews assess and transport only.`);
  }
  return v;
}

/** A task an AI crew may do: assessment only. Transport is handled by the crew's own travel. */
export function isTreatmentTask(t) {
  if (!t) return false;
  if (t.dose || t.ivAttempt || t.tqAttempt || t.neoAction || t.fbaoClear || t.fbaoMagill || t.applyPads) return true;
  if (["cpr", "lucas", "bvm", "mouthMask", "mouthMouth", "o2", "oralGlucose", "dextrose", "suction", "prep", "airwayKit", "applyPads", "tq", "iv"].includes(t.id)) return true;
  if (t.attachDevice && !ASSESS_ATTACH.has(t.attachDevice)) return true;
  return false;
}

export function aiCrewAllowsTask(t) {
  if (!t || isTreatmentTask(t)) return false;
  return !!(t.vitals || t.glucoseCheck || t.monitor || t.assessId || (t.attachDevice && ASSESS_ATTACH.has(t.attachDevice)));
}

/** A crew member from another unit (or a crew explicitly marked AI), not the player's partner. */
export function isAiCrewMember(c) {
  return !!(c && (c.unitId || c.aiCrew) && c.id !== "partner");
}

/** The radio crew's whole step list. Every entry is checked by the same guard. */
export const AI_CREW_STEPS = Object.freeze(["assess", "report", "request", "wait", "transport", "handoff"]);
for (const step of AI_CREW_STEPS) guardAiCrewAction(step);
