// skillPanic.js: how well a caller can describe what they see and how panic changes it. Separate
// from temperament: a calm layperson still misses details, and a trained caller who becomes
// terrified still breaks up until somebody steadies them. Pure rules; no clinical data and no
// patient engine.

const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, Number.isFinite(v) ? v : lo));

export const CALLER_SKILLS = Object.freeze({
  lay: { id: "lay", label: "layperson", clarity: 0.55, detail: 0.35, canCount: false, canColor: false, canCheckPulse: false },
  trained: { id: "trained", label: "first-aid trained", clarity: 0.78, detail: 0.65, canCount: true, canColor: true, canCheckPulse: false },
  clinical: { id: "clinical", label: "clinician", clarity: 0.95, detail: 0.9, canCount: true, canColor: true, canCheckPulse: true },
});
export const SKILL_IDS = Object.freeze(Object.keys(CALLER_SKILLS));

export function skillTraits(skill) {
  return CALLER_SKILLS[skill] ?? CALLER_SKILLS.lay;
}

/** The 3D caller roles map onto the same three skill levels. */
export function skillForRole(role) {
  if (role === "firstAid") return "trained";
  if (role === "nurse" || role === "medic") return "clinical";
  return "lay";
}

export function skillForSource(source, relation = "") {
  if (source === "careHome" || source === "clinic") return "clinical";
  if (relation === "aide" || relation === "staff" || relation === "teacher") return "trained";
  return "lay";
}

/** Four plain panic bands, from the caller's own distress number. */
export function panicBand(distress = 0) {
  const d = clamp(distress);
  return d < 0.3 ? "calm" : d < 0.55 ? "uneasy" : d < 0.78 ? "panicked" : "terrified";
}

/**
 * A caller who cannot answer at once. Existing rushed and broken styles always deflect as before;
 * a terrified lay or trained caller also needs steadying before answering a first question.
 * A clinician can give a short answer even when frightened.
 */
export function callerDeflects({ distress = 0, skill = "lay", talk = "plain", intent = "" } = {}) {
  if (intent === "what") return false;
  if ((talk === "rushed" && distress >= 0.7) || talk === "broken") return true;
  if (skillTraits(skill).id === "clinical") return false;
  return panicBand(distress) === "terrified";
}

/** At the top panic band a non-clinician gives a fragment, then trails off. */
export function fragmentLine(text, { distress = 0, skill = "lay" } = {}) {
  const line = String(text ?? "");
  if (skillTraits(skill).id === "clinical" || panicBand(distress) !== "terrified") return line;
  const first = line.split(/(?<=[.!?])\s+/)[0] || line;
  return `${first} I... I can't...`;
}

/** A trained or clinical caller can give a counted breathing rate the layperson cannot. */
export function breathingDetail(breathing, skill) {
  if (!skillTraits(skill).canCount) return "";
  const rate = breathing === "normal" ? 15 : breathing === "labored" ? 30 : breathing === "agonal" ? 5 : null;
  if (!rate) return "";
  return skillTraits(skill).id === "clinical"
    ? `About ${rate} breaths a minute.`
    : `I counted about ${rate} a minute.`;
}

/** A panicked lay or trained caller can first call a blue or pale patient normal, then correct it. */
export function misguessColor({ distress = 0, skill = "lay", rng = Math.random } = {}) {
  if (skillTraits(skill).canColor) return false;
  if (panicBand(distress) === "calm") return false;
  return rng() < 0.35;
}
