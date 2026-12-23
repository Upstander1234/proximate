// radioGrade.js: grading the radio report the player gives the receiving hospital.
//
// The player either types the patch or dictates it (the browser's own speech recognition, so the
// words that arrive are a transcript, not what they meant). The in-browser model grades it against a
// reference patch for that call, and the grade is one part of the end-of-shift score (shift/shiftScore.js).
//
// Three things hold this file together:
//   - the reference invents nothing. It is built from the scenario's own words, the patient's own age
//     and sex, and the observation record: what somebody measured, gave and saw. It is the yardstick,
//     and the player never sees it before they write. The debrief shows it afterward, which is
//     teaching rather than prompting.
//   - the model grades, it does not decide anything in the world. A grade is a judgment about the
//     player's words, not physiology, and nothing in the call reads it. If the model is unavailable,
//     slow, or answers with something that is not a grade, the deterministic rule below stands in,
//     which is the same degradation every other use of the model in this project follows.
//   - a dictated report is marked and judged more gently. Speech recognition drops numbers, mangles
//     drug names and leaves no punctuation, so the content is what counts, not the wording.

import { parseRadioReport, reportGaps } from "./radioReport.js";

/** The words the record's own ids read as in a sentence. */
const SAID_AS = {
  naloxone: "naloxone", naloxoneIN: "naloxone", naloxoneIM: "naloxone", naloxoneIV: "naloxone",
  naloxone_iv: "naloxone", naloxone_in: "naloxone",
  bvm: "bag-mask ventilation", mouthMask: "pocket-mask ventilation", vent: "a ventilator",
  o2nc: "oxygen by cannula", o2nrb: "high-flow oxygen", o2mask: "oxygen by mask",
  opa: "an oral airway", npa: "a nasal airway", suction: "suctioning",
  headTilt: "a head tilt", jawThrust: "a jaw thrust", recovery: "the recovery position", iv: "an IV", io: "an IO",
  cpr: "CPR", lucas: "mechanical CPR", defib: "defibrillation",
};

/**
 * The reference patch for this call: what a good report would have carried. Built from the
 * scenario's own complaint and the record, so it can only ever say what was true of this call.
 * `record` is { treatments: [{id}], observed: {key: {value}}, age, sex, complaint, hospital, etaMin }.
 */
export function referenceReport(record = {}) {
  const { age = null, sex = null, complaint = "", hospital = null, etaMin = null } = record;
  const who = age != null && sex ? `${age} year old ${sex}` : age != null ? `${age} year old patient` : "adult patient";
  const parts = [];
  parts.push(`${hospital ? `${hospital}, ` : ""}inbound with a ${who}${complaint ? `, ${complaint}` : ""}.`);
  const obs = Object.entries(record.observed ?? {});
  if (obs.length) parts.push(`Vitals: ${obs.map(([k, v]) => `${k} ${v?.value ?? v}`).join(", ")}.`);
  const given = [...new Set((record.treatments ?? []).map((d) => SAID_AS[d.id] ?? d.id))];
  if (given.length) parts.push(`Given: ${given.join(", ")}.`);
  if (etaMin != null) parts.push(`ETA ${etaMin} minutes.`);
  return parts.join(" ");
}

/** The prompt the in-browser model grades with. Short, because the model is small. */
export function gradePrompt(player, reference, via = "typed") {
  const dictated = via === "speech";
  return [
    "You are grading a paramedic's radio report to a hospital. Compare what the medic said with the reference.",
    "Score 0 to 100 for how much of the reference the medic conveyed. Judge the content, not the wording or the order.",
    dictated
      ? "The medic's report was spoken and transcribed, so expect missing punctuation, wrong numbers and mangled drug names. Be generous: if the meaning is there, it counts."
      : "The medic typed the report.",
    "",
    `REFERENCE: ${reference}`,
    `MEDIC SAID: ${player}`,
    "",
    'Answer with one line of JSON only: {"score": <0-100>, "missing": ["..."], "good": ["..."]}',
  ].join("\n");
}

/**
 * The model's answer, or null if it did not give one. Strict on purpose: anything that is not a
 * score in a JSON object is treated as no answer, and the rule below stands in.
 */
export function parseGrade(raw) {
  if (!raw) return null;
  const m = String(raw).match(/\{[\s\S]*\}/);
  if (!m) return null;
  let o;
  try { o = JSON.parse(m[0]); } catch { return null; }
  const score = Number(o.score);
  if (!Number.isFinite(score)) return null;
  const list = (x) => (Array.isArray(x) ? x.filter((s) => typeof s === "string" && s.trim()).slice(0, 6).map((s) => s.trim().slice(0, 80)) : []);
  return { score: Math.max(0, Math.min(100, Math.round(score))), missing: list(o.missing), good: list(o.good), by: "model" };
}

/**
 * [G] Game settings. What each part of a patch is worth, out of 100, and how much latitude a
 * dictated one gets. These are a judgment about what a receiving department needs to hear, not a
 * measured figure: who is coming and what is wrong are most of it, because they are what sets the
 * bay; the treatment given is next, because it is what the team must not repeat or undo.
 */
export const WEIGHTS = { who: 15, problem: 30, severity: 15, treatment: 25, vitals: 10, eta: 5 };
export const SPEECH_ALLOWANCE = 8;

/**
 * The deterministic grade, used when the model cannot be reached or does not answer with one. It
 * reads the same three-way split the report module already produces: what was said, what the record
 * holds that was left out, and what was claimed with nothing behind it.
 */
export function ruleGrade(text, record = {}, via = "typed") {
  const parsed = parseRadioReport(text);
  const gaps = reportGaps(parsed, record);
  if (parsed.empty) return { score: 0, missing: ["the whole report"], good: [], by: "rule" };
  const t = parsed.tags;
  const dictated = via === "speech";
  const said = (...k) => k.some((x) => t.has(x));
  let score = 0;
  const good = [], missing = [];
  const take = (ok, w, what) => { if (ok) { score += w; good.push(what); } else missing.push(what); };
  take(parsed.age != null || parsed.sex != null, WEIGHTS.who, "who the patient is");
  take(said("unresponsive", "apneic", "arrest", "seizure", "chestPain", "trauma", "bleeding", "opioid"), WEIGHTS.problem, "what is wrong");
  take(said("critical", "unstable", "stable"), WEIGHTS.severity, "how sick they are");
  // Treatment counts only against what was actually given: a call with nothing done loses nothing here.
  const gave = (record.treatments ?? []).length > 0;
  take(!gave || !gaps.missed.some((m) => m !== "vitals" && m !== "age" && m !== "sex" && m !== "eta"), WEIGHTS.treatment, "what was done for them");
  const measured = Object.keys(record.observed ?? {}).length > 0;
  take(!measured || t.has("vitals"), WEIGHTS.vitals, "the vitals");
  // A dictated patch loses nothing for an ETA the transcript dropped.
  if (dictated) score += WEIGHTS.eta; else take(parsed.eta != null, WEIGHTS.eta, "an ETA");
  // Claiming something nobody did is the one thing that costs rather than simply not earning.
  const claimed = gaps.unsupported.filter((u) => u !== "vitals");
  if (claimed.length) { score -= 15 * claimed.length; missing.push("said something the record does not show"); }
  if (dictated) score += SPEECH_ALLOWANCE;
  return { score: Math.max(0, Math.min(100, Math.round(score))), missing, good, by: "rule" };
}

/**
 * Grade the patch: the model first, the rule if it cannot or will not. `judge` is an async function
 * that takes a prompt and returns the model's raw text; pass none and the rule is used directly.
 */
export async function gradeRadioReport({ text, via = "typed", record = {}, judge = null } = {}) {
  const reference = referenceReport(record);
  const rule = ruleGrade(text, record, via);
  if (!judge || !String(text ?? "").trim()) return { ...rule, reference, via };
  try {
    const raw = await judge(gradePrompt(text, reference, via));
    const fromModel = parseGrade(raw);
    if (fromModel) return { ...fromModel, reference, via };
  } catch {
    // The model is unavailable, timed out, or answered with something that is not a grade. The rule
    // stands in, exactly as the dialogue layer falls back to its own template tier.
  }
  return { ...rule, reference, via };
}
