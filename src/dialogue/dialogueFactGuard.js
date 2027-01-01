// dialogueFactGuard.js: a line may use only the patient's known state, what the speaker can
// see or hear, and what the player has said (W073). It may not invent a past visit, a
// diagnosis, a reading, a family member or a clinical finding. Pure: takes the line and the
// context that is actually held, returns the line unchanged or the violations it found.
const HISTORY = [
  /\b(?:last|previous|prior)\s+(?:night|week|month|year|time|visit|admission)\b/gi,
  /\b(?:yesterday|two days ago|three days ago|a few days ago|earlier today|years ago|since childhood|since birth|used to)\b/gi,
  /\b(?:history of|past medical history|medical history|hospitalized|admitted before|last admitted|previous visits?)\b/gi,
  /\b(?:been|went|came|back)\s+to\s+(?:the\s+)?(?:hospital|er|clinic|doctor|office)\b/gi,
];
const DIAGNOSES = ["diabetes", "diabetic", "asthma", "copd", "emphysema", "heart attack", "heart disease", "stroke",
  "seizure", "epilepsy", "cancer", "pneumonia", "infection", "allergy", "allergic", "hypertension", "kidney disease",
  "liver disease", "pregnant", "pregnancy", "depression", "anxiety disorder"];
const FINDINGS = ["bleeding", "bruise", "bruising", "rash", "lump", "wound", "fracture", "broken bone", "swelling",
  "wheeze", "wheezing", "crackles", "murmur", "fever", "cyanosis", "burn", "cut", "laceration", "vomiting", "seizure"];
const FAMILY = /\b(?:your|his|her|their)\s+(wife|husband|son|daughter|mother|father|sister|brother|kids?|children|family|partner|girlfriend|boyfriend|parents?)\b/gi;
const MEASURE = /\b\d{1,3}(?:\.\d+)?\s*(?:bpm|mmhg|mg\/dl|mmol\/l|%|degrees?|°\s*[fc]?)\b/gi;
const BP = /\b\d{2,3}\s*(?:over|\/)\s*\d{2,3}\b/gi;
const MEASURE_VALUE = /\b(?:blood pressure|blood sugar|glucose|heart rate|pulse|oxygen|sats?|saturation|temperature|respirations?|breathing rate)\b[^.!?]{0,30}\b(?:is|was|are|looks?|seems?|feels?|runs?|reading)\s+(?:a\s+)?(high|low|normal|fine|okay|bad|great|elevated|through the roof|off the charts)\b/gi;
const MEASURE_NUMBER = /\b(?:blood pressure|blood sugar|glucose|heart rate|pulse|oxygen|sats?|saturation|temperature|respirations?|breathing rate)\b[^.!?]{0,30}\b\d{1,3}\b/gi;

/** Flatten only held values into one lowercase allowed string. Keys are not facts; true values are. */
function allowedText(context) {
  const parts = [];
  const seen = new WeakSet();
  const collect = (v, key = "") => {
    if (v == null || v === false) return;
    if (typeof v === "string") { if (v.trim()) parts.push(v); return; }
    if (typeof v === "number") { if (Number.isFinite(v)) parts.push(String(v)); return; }
    if (typeof v === "boolean") { if (v && key) parts.push(key); return; }
    if (Array.isArray(v)) { for (const item of v) collect(item, key); return; }
    if (typeof v === "object") {
      if (seen.has(v)) return;
      seen.add(v);
      for (const [k, val] of Object.entries(v)) {
        if (/^(question|asked|input|text|event|type)$/i.test(k)) continue;
        collect(val, k);
      }
    }
  };
  collect(context);
  return parts.join(" ").toLowerCase().replace(/\s+/g, " ");
}

const hasTerm = (low, term) => new RegExp(`\\b${term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(low);

/**
 * Check one line against held context.
 * @param {string} text
 * @param {object} context held facts: { facts, known, patient, state, vitals, observed, heard, relations, player, recent, restate }
 * @returns {{ok:boolean, text:string, violations:{category:string, term:string}[]}}
 */
export function truthfulLine(text, context = {}) {
  const line = String(text ?? "");
  const lowLine = line.toLowerCase();
  const allowed = allowedText(context);
  const allowedNums = new Set(allowed.match(/\d+/g) ?? []);
  const questionLow = String(context.question ?? "").toLowerCase();
  const negated = /\b(?:no|not|nope|never|none|nothing|don't|doesn't|haven't|hasn't|isn't|aren't|wasn't|didn't|do not|unsure|not sure|i don't know)\b/i.test(lowLine);
  const deniedQuestion = (term) => negated && questionLow.includes(term);
  const violations = [];
  const add = (category, term) => {
    if (!violations.some((v) => v.category === category && v.term === term)) violations.push({ category, term });
  };

  for (const re of HISTORY) {
    re.lastIndex = 0;
    for (const m of lowLine.matchAll(re)) {
      const phrase = m[0].replace(/\s+/g, " ").trim();
      if (!allowed.includes(phrase)) add("history", phrase);
    }
  }
  for (const term of DIAGNOSES) {
    if (hasTerm(lowLine, term) && !hasTerm(allowed, term) && !deniedQuestion(term)) add("diagnosis", term);
  }
  if (/\bdiagnosed with\b/i.test(lowLine) && !allowed.includes("diagnosed with") && !deniedQuestion("diagnos")) add("diagnosis", "diagnosed with");
  for (const term of FINDINGS) {
    if (hasTerm(lowLine, term) && !hasTerm(allowed, term) && !allowed.includes(term) && !deniedQuestion(term)) add("finding", term);
  }
  FAMILY.lastIndex = 0;
  for (const m of lowLine.matchAll(FAMILY)) {
    const relation = m[1].toLowerCase();
    if (!hasTerm(allowed, relation)) add("family", relation);
  }
  for (const re of [MEASURE, BP, MEASURE_NUMBER]) {
    re.lastIndex = 0;
    for (const m of lowLine.matchAll(re)) {
      const phrase = m[0].replace(/\s+/g, " ").trim();
      const nums = phrase.match(/\d+/g) ?? [];
      if (nums.some((n) => !allowedNums.has(n))) add("reading", phrase);
    }
  }
  MEASURE_VALUE.lastIndex = 0;
  for (const m of lowLine.matchAll(MEASURE_VALUE)) {
    const phrase = m[0].replace(/\s+/g, " ").trim();
    const value = m[1].toLowerCase();
    if (!allowed.includes(phrase) && !hasTerm(allowed, value)) add("reading", phrase);
  }
  return { ok: violations.length === 0, text: line, violations };
}

/** True when the line only states what the context holds. */
export function isTruthfulLine(text, context = {}) {
  return truthfulLine(text, context).ok;
}

/** Replace an unheld line with a safe fallback rather than letting it reach the player. */
export function safeTruthfulLine(text, context = {}, fallback = "I'm not sure.") {
  const checked = truthfulLine(text, context);
  return checked.ok ? checked.text : fallback;
}

/** Build guard context from a brain fact sheet plus extra held state. */
export function contextFromSheet(sheet = {}, extra = {}) {
  return {
    facts: (sheet.facts ?? []).map((f) => f.text ?? f),
    name: sheet.name, age: sheet.age, sex: sheet.sex, speaker: sheet.speaker,
    restate: extra.restate ?? null,
    ...extra,
  };
}
