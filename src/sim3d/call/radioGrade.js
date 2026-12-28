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
  aedShock: "an AED shock", cardiovert: "synchronized cardioversion", pacing: "transcutaneous pacing",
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
  // What the crew found and what they examined. Left out until the record carried findings at all,
  // which meant the reference a report is graded against described a patient with no scene around
  // him: a medic who searched the apartment, found the bottle and said so on the radio was scored
  // against a reference that never mentioned it. The clue's own words are used rather than a
  // summary of them, because they are what the medic would relay.
  const findings = record.findings ?? [];
  const scene = findings.filter((f) => String(f.what ?? "").startsWith("scene:"));
  const exam = findings.filter((f) => !String(f.what ?? "").startsWith("scene:"));
  if (scene.length) parts.push(`On scene: ${scene.map((f) => f.text).filter(Boolean).join(" ")}`);
  if (exam.length) parts.push(`Exam: ${exam.map((f) => f.text).filter(Boolean).join(" ")}`);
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
 * Every balanced {...} in a piece of text, in the order they start. Scanned rather than matched,
 * because a single greedy match from the first brace to the last swallows any prose brace around
 * the answer and any object the model wrote before it. Braces inside a string are skipped, so a
 * reason that happens to contain one does not end the object early.
 */
export function jsonObjects(raw) {
  const t = String(raw ?? "");
  const out = [];
  let depth = 0, start = -1, inStr = false, esc = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (inStr) {
      if (esc) esc = false;
      else if (c === "\\") esc = true;
      else if (c === '"') inStr = false;
      continue;
    }
    if (c === '"') { inStr = true; continue; }
    if (c === "{") { if (depth === 0) start = i; depth++; continue; }
    if (c === "}" && depth > 0) {
      depth--;
      if (depth === 0 && start >= 0) { out.push(t.slice(start, i + 1)); start = -1; }
    }
  }
  return out;
}

/**
 * The model's answer, or null if it did not give one. It still has to be a score in a JSON object,
 * and anything else falls to the rule below; what changed is that a usable answer is no longer
 * thrown away for the shape of what surrounds it. A model reasoning in the open writes its answer
 * last, so the candidates are tried from the end backwards, and a trailing comma, which models
 * produce often, is forgiven.
 */
export function parseGrade(raw) {
  if (!raw) return null;
  const cands = jsonObjects(raw);
  for (let i = cands.length - 1; i >= 0; i--) {
    let o;
    try { o = JSON.parse(cands[i]); } catch {
      try { o = JSON.parse(cands[i].replace(/,\s*([}\]])/g, "$1")); } catch { continue; }
    }
    if (!o || typeof o !== "object") continue;
    const score = normalizeScore(o.score);
    if (score === null) continue;
    const list = (x) => (Array.isArray(x) ? x.filter((v) => typeof v === "string" && v.trim()).slice(0, 6).map((v) => v.trim().slice(0, 80)) : []);
    return { score, missing: list(o.missing), good: list(o.good), by: "model" };
  }
  return null;
}

/**
 * A score out of 100 from what the model wrote, or null if it wrote nothing usable. [G] A number
 * that is not whole and sits between 0 and 1 is read as a fraction of 100: the prompt asks for
 * 0-100, so 0.78 is not a grade anyone means, and reading it as 78 is the only reading under which
 * it says anything. A whole 0 or 1 is left alone, because a report can genuinely be worth that.
 */
export function normalizeScore(raw) {
  const n = Number(raw);
  if (!Number.isFinite(n)) return null;
  const v = n > 0 && n < 1 && !Number.isInteger(n) ? n * 100 : n;
  return Math.max(0, Math.min(100, Math.round(v)));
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
 * The words a model is asked to check the patch's gaps against. Each gap is numbered so the answer
 * can be a list of numbers rather than a restatement, which is the one thing a small model does
 * reliably. Same shape as the chart's own review prompt, for the same reason.
 */
export function gapPrompt(said, missed = []) {
  return [
    "A paramedic gave this radio report to a hospital. Some things look like they were left out, but",
    "the check only knows a fixed list of words. Say which of them the report does convey, in any",
    "words. Judge the content, not the wording.",
    "",
    `REPORT: ${said}`,
    "",
    ...missed.map((m, i) => `${i + 1}. ${GAP_WORDS[m] ?? m}`),
    "",
    'Answer with one line of JSON only: {"said":[numbers]}. An empty list is a fine answer.',
  ].join("\n");
}

/** What each gap tag is, in words a model can match against a report. */
export const GAP_WORDS = {
  naloxoneGiven: "that naloxone was given",
  ventilating: "that the patient was being ventilated or bagged",
  oxygen: "that the patient is on oxygen",
  airway: "that an airway was managed, held or suctioned",
  access: "that intravenous or intraosseous access is in",
  arrest: "that the patient arrested",
  vitals: "any vital signs",
  age: "the patient's age",
  sex: "the patient's sex",
  eta: "an ETA",
};

/** The numbers a model answered with, as a set of indices into the list it was shown. */
export function parseGapAnswer(raw, count) {
  for (const text of jsonObjects(String(raw ?? "")).reverse()) {
    let o;
    try { o = JSON.parse(text); } catch { try { o = JSON.parse(text.replace(/,\s*([}\]])/g, "$1")); } catch { continue; } }
    const list = o?.said ?? o?.answered ?? o?.conveyed;
    if (!Array.isArray(list)) continue;
    const out = new Set();
    for (const n of list) {
      const i = Math.round(Number(n)) - 1;
      if (Number.isInteger(i) && i >= 0 && i < count) out.add(i);
    }
    return out;
  }
  return null;
}

/**
 * The same gaps, with the ones a model can find in the player's own words taken out. Used where a
 * gap is about to be SAID OUT LOUD to the player, so the receiving team does not ask about what the
 * crew plainly told them in words the table does not carry.
 *
 * Deliberately not used for the bay's own preparation (hospitalPrep reads the tags directly), which
 * must not depend on a model being there, nor for the fallback grade, which is the answer for when
 * there is no model at all. Without a judge, or if it answers with nothing usable, the keyword
 * reading stands unchanged.
 *
 * The model can only move a gap out of `missed`. It is never shown `unsupported`, because a claim
 * the record does not hold is a fact about the record and not a question of wording.
 */
export async function judgeReportGaps({ said = "", gaps = {}, judge = null } = {}) {
  const missed = gaps.missed ?? [];
  if (!judge || !missed.length || !String(said).trim()) return gaps;
  let answered = null;
  try { answered = parseGapAnswer(await judge(gapPrompt(String(said), missed)), missed.length); }
  catch { /* the keyword reading stands */ }
  if (!answered || !answered.size) return gaps;
  const kept = [], said2 = [...(gaps.said ?? [])];
  missed.forEach((m, i) => { if (answered.has(i)) said2.push(m); else kept.push(m); });
  return { ...gaps, missed: kept, said: said2, by: "model" };
}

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
