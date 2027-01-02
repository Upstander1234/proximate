// smells.js: smells a crew can notice close to the patient, as pure rules.
//
// Nothing here adds a physiology value. Each smell is read from data that already exists:
//   - alcohol: the scenario's own dispatch or impression says a strong smell of alcohol;
//   - fruity breath: the existing patient anion gap is above the same >16 threshold actions.js
//     uses for ketotic breath, or the scenario's own impression says a fruity odor;
//   - urine (uremic) breath: the existing patient BUN is above the same >60 mg/dL threshold
//     actions.js uses for uremic fetor, or the scenario text says it directly.
// Smoke and gas have no supporting scenario or patient data in any existing case and are
// deliberately absent rather than invented.

/** How close the eye has to be for an odour to be noticed, in meters. [G] */
export const SMELL_RANGE_M = 1.8;

/** The same thresholds actions.js already uses for breath odour. */
export const KETONE_GAP = 16;
export const UREMIC_BUN = 60;

const caseText = (sc = {}) => {
  const S = sc.S ?? sc;
  return [
    sc.key, S.id, S.title, S.condition,
    ...(Array.isArray(S.dispatch) ? S.dispatch : []),
    ...(Array.isArray(S.update) ? S.update : []),
    S.impression, S.bystanders,
  ].filter(Boolean).join(" ");
};

/** The smells that existing scenario or patient data implies, in a stable order. */
export function smellsFor(sc = {}, patient = {}) {
  const text = caseText(sc);
  const out = [];
  if (/\b(?:strong (?:odor|smell) of alcohol|smells strongly of alcohol|alcohol on (?:his|her|their) breath)\b/i.test(text)) {
    out.push({ id: "alcohol", caption: "A strong smell of alcohol on the breath and clothes." });
  }
  const fruityText = /\bfruity\b[^.]{0,30}\b(?:odor|smell)\b|\b(?:odor|smell)\b[^.]{0,30}\bfruity\b|\bketotic\b[^.]{0,30}\bbreath\b/i.test(text);
  if (fruityText || Number(patient?.anionGap) > KETONE_GAP) {
    out.push({ id: "breath_ketones", caption: "A sweet, fruity smell on the breath: ketones." });
  }
  const uremicText = /\bammonia-like\b|\burine-like\b|\buremic fetor\b/i.test(text);
  if (uremicText || Number(patient?.bun) > UREMIC_BUN) {
    out.push({ id: "breath_uremic", caption: "A faint ammonia-like, urine smell near the patient." });
  }
  return out;
}

/** The first smell close enough to notice at `distance` meters, or null. */
export function nearbySmell(smells = [], distance = Infinity, range = SMELL_RANGE_M) {
  if (!(distance <= range)) return null;
  return smells[0] ?? null;
}
