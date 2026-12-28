// medicalHistory.js: what people close to the patient could tell a dispatcher about their health.
// Only what the scenario's own history answer says; a sentence that denies something is not counted.

const CONDITIONS = [
  [/diabet/, "diabetes"], [/high blood pressure|hypertens/, "high blood pressure"], [/cholesterol/, "high cholesterol"],
  [/heart (attack|failure|disease|problem|condition)|angina|stent|bypass|irregular heart/, "heart trouble"],
  [/asthma/, "asthma"], [/copd|emphysema/, "COPD"], [/seizure|epilep/, "seizures"], [/cancer/, "cancer"],
  [/dialysis|kidney failure/, "kidney failure"], [/cirrhosis|liver/, "liver disease"], [/thyroid/, "a thyroid problem"],
  [/had a stroke|history of stroke/, "a past stroke"], [/sickle cell/, "sickle cell"], [/brain tumor/, "a brain tumor"],
];
const MEDS = [
  [/insulin/, "insulin"], [/metformin/, "metformin"], [/albuterol|inhaler/, "an inhaler"], [/nitro/, "nitroglycerin"],
  [/aspirin/, "aspirin"], [/warfarin|eliquis|thinner/, "a blood thinner"], [/blood[- ]pressure (pill|med)/, "blood pressure pills"],
  [/cholesterol pill|statin/, "a cholesterol pill"], [/tegretol|keppra|seizure med/, "seizure medicine"],
  [/metoprolol|diltiazem|heart (pill|med)/, "a heart medicine"], [/lisinopril/, "lisinopril"], [/oxygen/, "home oxygen"],
];
const ALLERGENS = /\b(peanut|penicillin|augmentin|amoxicillin|sulfa|latex|bee(?= sting|s\b)|shellfish|iodine|codeine|morphine)/;
const DENIED = /\b(no|not|never|none|nothing|denies|without|doesn't|don't|isn't)\b/;

function answerText(S) {
  let text = "";
  for (const probe of [S.probes?.sample, S.probes?.history]) {
    try { text += ` ${probe?.({}, { _cons: "awake", rr: 16, spo2: 98 })?.say ?? ""}`; } catch { /* a probe that needs a live call says nothing here */ }
  }
  return text.toLowerCase();
}

export function historyOf(S) {
  const sentences = answerText(S).split(/[.!?;]+/);
  const conditions = new Set(), meds = new Set();
  let allergy = null;
  for (const s of sentences) {
    const allergen = ALLERGENS.exec(s);
    if (/allerg/.test(s)) {
      if (/\bno (known )?(drug )?allerg|not allergic/.test(s)) allergy = allergy ?? "none";
      else if (allergen) allergy = allergen[1];
    } else if (allergen && /peanut|bee|shellfish/.test(allergen[1]) && /allerg/.test(sentences.join(" "))) allergy = allergen[1];
    if (DENIED.test(s)) continue;
    for (const [re, label] of CONDITIONS) if (re.test(s)) conditions.add(label);
    for (const [re, label] of MEDS) if (re.test(s)) meds.add(label);
  }
  return { history: [...conditions], meds: [...meds], allergy };
}
