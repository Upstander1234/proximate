// careReport.js: the patient care report, the chart the player writes after the call.
//
// This is the third thing the player writes about one patient and it is not the other
// two. The radio patch buys the bay minutes and is graded on how much use it was
// (radioGrade.js). The bedside handoff is spoken, and what matters is that the team
// hears what it needs. The chart is the record: it is read months later by people who
// were not there, and the only thing that matters about it is whether it is true and
// complete. So it is not graded on how well it reads. It is AUDITED against the
// observation record, line by line, the way a chart review is, and the audit comes back
// as three lists: what the record holds that the chart left out, what the chart claims
// that the record does not support, and where a number in the chart disagrees with the
// number that was actually measured.
//
// Rules, the same ones the rest of this folder holds to:
//   - no physiology. The chart is checked against what somebody measured, gave or saw,
//     never against the patient. A chart that says the saturation was 98% is wrong if
//     nobody measured 98%, and right if somebody did, whatever the patient's own blood
//     was doing at the time.
//   - nothing is written for the player and nothing is hinted at. The audit happens
//     after they file it.
//   - it reports, it does not grade. There is no score in this file.
//
// What a chart has to carry is the NEMSIS minimum in spirit rather than to the letter:
// who the patient was, what was wrong, what was found, what was done, and where they
// went. The narrative shape taught in the US is CHART or SOAP, but this file does not
// check for headings, because a heading is not a fact. It checks for the facts.

import { TREATMENT_CLAIMS } from "./radioReport.js";
import { jsonObjects } from "./radioGrade.js";
import { measuredNumber } from "../../orderGates.js";
import { writeBonus } from "./emsDesk.js";

/**
 * How a chart refers to each thing the monitor records. The keys are the observation
 * record's own keys (devices.js writes them), so a device whose readings are not listed
 * here is audited for being mentioned at all and not for its number.
 *
 * PR, the oximeter's own pulse rate, shares HR's words on purpose: nobody charts the
 * two separately, and demanding both would mark a correct chart incomplete.
 */
export const VITAL_WORDS = {
  "HR": /\b(?:hr|heart rate|pulse rate|pulse)\b/i,
  "PR": /\b(?:hr|heart rate|pulse rate|pulse)\b/i,
  "RR": /\b(?:rr|resp(?:iration|iratory)?s?(?:\s*rate)?|breathing rate)\b/i,
  "SpO\u2082": /\b(?:spo2|spo\u2082|sats?|saturations?|pulse ox(?:imetry)?)\b/i,
  "BP (R)": /\b(?:bp|b\/p|blood pressure)\b/i,
  "EtCO\u2082": /\b(?:etco2|etco\u2082|end.?tidal|capnograph\w*)\b/i,
  "Temp": /\b(?:temp(?:erature)?)\b/i,
};

/**
 * How far past a vital's name a chart's number for it can sit, and where that window stops
 * early. A chart separates its readings, so the window ends at the first comma, semicolon,
 * line break or sentence end: without that, "SpO2 low, BP 88/50" reads the pressure as the
 * saturation and reports a chart as lying when it is only incomplete. Our setting, no anchor.
 */
export const NUMBER_WINDOW = 34;
const WINDOW_END = /[,;\n]|\.\s/;

/** Everything a chart is audited for carrying, in the order a chart review reads them. */
export const ELEMENTS = ["age", "sex", "complaint", "vitals", "treatment", "disposition", "capacity"];

const num = (s) => {
  const m = String(s ?? "").match(/-?\d+(?:\.\d+)?/g);
  return m ? m.map(Number) : [];
};

/**
 * The same, from a chart, where a four-digit token is a time and not a reading. "BP 88/50 at
 * 0412" holds two numbers and a clock, and no vital this game measures is four digits.
 */
const chartNum = (s) => {
  const m = String(s ?? "").match(/-?\d+(?:\.\d+)?/g);
  return m ? m.filter((x) => !/^\d{4}$/.test(x)).map(Number) : [];
};

/**
 * The numbers the record holds for one reading. A blood pressure is two, and a chart
 * that gives either of them has given the pressure, because a systolic alone is a real
 * way to chart one.
 */
export function recordNumbers(value) {
  const n = num(value);
  return n.length ? n : (measuredNumber({ value }) == null ? [] : [measuredNumber({ value })]);
}

/**
 * The numbers a chart puts next to a vital's name. All of them, not the first: a chart
 * that documents a series ("BP 88/50, then 104/62") is a better chart than one that
 * gives the last set only, and the record keeps only the latest reading, so any match
 * among them counts.
 */
export function chartedNumbers(text, re) {
  const s = String(text ?? "");
  const out = [];
  const g = new RegExp(re.source, re.flags.includes("g") ? re.flags : re.flags + "g");
  let m;
  while ((m = g.exec(s)) !== null) {
    const from = m.index + m[0].length;
    let win = s.slice(from, from + NUMBER_WINDOW);
    const end = win.search(WINDOW_END);
    if (end > 0) win = win.slice(0, end);
    out.push(...chartNum(win));
    if (g.lastIndex === m.index) g.lastIndex++;   // zero-length guard
  }
  return out;
}

/**
 * What to call a treatment tag in a sentence the player reads. The tags themselves are the radio
 * patch's own vocabulary keys, and most of them read as English already; this covers the one that
 * does not. Found while auditing the chart's order, which puts two of them in one sentence.
 */
export const CLAIM_NAME = { naloxoneGiven: "naloxone", ventilating: "ventilating", oxygen: "oxygen", airway: "the airway", access: "IV access", arrest: "the arrest" };
export const claimName = (tag) => CLAIM_NAME[tag] ?? tag;

/**
 * [G] How far apart two acts have to be before the chart can be wrong about their order. Two
 * things done inside half a minute of each other happened together as far as a narrative is
 * concerned, and a chart is free to write them in either order.
 */
export const ORDER_TOL_S = 30;

/**
 * Where a chart puts two treatments in an order the record contradicts. Each entry carried the
 * position the chart names it at and the time it happened, so this is a sort against a sort: the
 * pairs that disagree in both, by more than the tolerance, are the ones a reader months later
 * would get wrong. Only the first inversion for each treatment is reported, because one thing
 * written in the wrong place puts it out of order against everything it passed.
 */
export function outOfOrder(told = []) {
  const out = [], seen = new Set();
  const list = told.filter((x) => x && Number.isFinite(x.pos) && Number.isFinite(x.t)).sort((a, b) => a.pos - b.pos);
  for (let i = 0; i < list.length; i++) {
    for (let j = i + 1; j < list.length; j++) {
      const first = list[i], later = list[j];
      if (later.t >= first.t - ORDER_TOL_S) continue;
      if (seen.has(later.tag)) continue;
      seen.add(later.tag);
      const mins = Math.round((first.t - later.t) / 60) || 1;
      out.push([`the order of ${claimName(later.tag)}`,
        `The chart puts ${claimName(first.tag)} before ${claimName(later.tag)} and ${claimName(later.tag)} came first, by ${mins} minute${mins === 1 ? "" : "s"}.`]);
      break;
    }
  }
  return out;
}

/**
 * Audit a chart against the record.
 *
 * record is the same observation record the handoff and the patch are built from, plus
 * what the call itself knows: { observed, treatments, age, sex, complaint, hospital,
 * refusal: { capacity, blockers } | null, handoff: boolean }.
 *
 * Returns { filed, missing, unsupported, wrong, carried }. Each entry in missing,
 * unsupported and wrong is { what, why } so a screen can print the sentence without
 * holding a second copy of the reasoning.
 */
export function reviewCareReport(text, record = {}) {
  const s = String(text ?? "");
  const filed = s.trim().length > 0;
  const missing = [], unsupported = [], wrong = [], carried = [];
  if (!filed) return { filed, missing: [{ what: "the chart", why: "Nothing was written." }], unsupported, wrong, carried };

  const add = (list, what, why) => list.push({ what, why });

  // Who the patient was.
  const ageM = s.match(/\b(\d{1,3})\s*(?:y\/?o|yo\b|yof\b|yom\b|year|yr)/i);
  if (record.age != null) {
    if (!ageM) add(missing, "age", "The chart does not say how old the patient was.");
    else if (Number(ageM[1]) !== record.age) add(wrong, "age", `Charted ${ageM[1]}, the patient was ${record.age}.`);
    else carried.push("age");
  }
  const sexWord = /\b(male|man|gentleman|yom\b)/i.test(s) ? "male"
    : /\b(female|woman|lady|yof\b)/i.test(s) ? "female" : null;
  if (record.sex) {
    if (!sexWord) add(missing, "sex", "The chart does not say whether the patient was male or female.");
    else if (sexWord !== ({ man: "male", woman: "female" }[record.sex] ?? record.sex)) add(wrong, "sex", `Charted ${sexWord}, the patient was ${record.sex}.`);
    else carried.push("sex");
  }

  // What they called us for. Matched on the words of the complaint itself rather than on a
  // heading: a chart that says what was wrong has given the complaint, whatever it calls it.
  const complaint = String(record.complaint ?? "").trim();
  if (complaint) {
    const words = complaint.toLowerCase().match(/[a-z]{4,}/g) ?? [];
    const hit = words.some((w) => s.toLowerCase().includes(w));
    if (hit) carried.push("complaint");
    else add(missing, "complaint", "The chart does not say what we were called for.");
  }

  // Every reading somebody actually took. A measured vital that is not in the chart was,
  // as far as anyone reading it later can tell, never measured.
  const observed = record.observed ?? {};
  const seenPattern = new Set();
  for (const [key, entry] of Object.entries(observed)) {
    const re = VITAL_WORDS[key];
    if (!re) {
      if (!new RegExp(key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i").test(s)) {
        add(missing, key, `${key} was measured and is not in the chart.`);
      } else carried.push(key);
      continue;
    }
    if (!re.test(s)) {
      // HR and PR share their words; only say it once.
      if (!seenPattern.has(re.source)) add(missing, key, `${key} was measured and is not in the chart.`);
      seenPattern.add(re.source);
      continue;
    }
    seenPattern.add(re.source);
    const want = recordNumbers(entry?.value);
    const got = chartedNumbers(s, re);
    if (!want.length) { carried.push(key); continue; }
    if (!got.length) add(missing, key, `${key} is named in the chart with no reading next to it.`);
    else if (want.some((w) => got.includes(w))) carried.push(key);
    else add(wrong, key, `Charted ${got.join(", ")}; the record reads ${entry.value}.`);
  }

  // What was done, and what was claimed. Both directions, against the same vocabulary the
  // radio patch is checked against.
  const given = new Set((record.treatments ?? []).map((d) => d.id));
  const told = [];
  for (const [tag, ids] of Object.entries(TREATMENT_CLAIMS)) {
    const named = ids.map((id) => s.search(new RegExp(`\\b${id}\\b`, "i"))).filter((i) => i >= 0 && !negated(s, i));
    const worded = s.search(claimWords(tag));
    if (worded >= 0 && !negated(s, worded)) named.push(worded);
    const claimed = named.length > 0;
    const done = ids.some((id) => given.has(id));
    if (claimed && !done) add(unsupported, tag, `The chart says ${claimName(tag)} and the record has no record of it.`);
    else if (done && !claimed) add(missing, tag, `${claimName(tag)} was given and is not in the chart.`);
    else if (done) {
      carried.push(tag);
      // Where the chart puts it, and when it actually happened, for the order check below.
      const at = (record.treatments ?? []).filter((d) => ids.includes(d.id) && Number.isFinite(d.t)).map((d) => d.t);
      if (at.length) told.push({ tag, pos: Math.min(...named), t: Math.min(...at) });
    }
  }
  for (const [what, why] of outOfOrder(told)) add(wrong, what, why);

  // Where the patient went. A chart with no disposition is not a chart.
  if (record.disposition === "refused") {
    if (/\b(refus\w*|against medical advice|ama|declined)\b/i.test(s)) carried.push("disposition");
    else add(missing, "disposition", "The chart does not say the patient refused transport.");
  } else if (record.disposition === "deceased") {
    if (/\b(dead|death|deceased|died|pronounced)\b/i.test(s)) carried.push("disposition");
    else add(missing, "disposition", "The chart does not record the death.");
  } else if (record.hospital && !s.toLowerCase().includes(String(record.hospital).toLowerCase().split(" ")[0])) {
    add(missing, "disposition", "The chart does not say where the patient was taken.");
  } else if (record.hospital) carried.push("disposition");

  // A refusal is the one place the chart carries a decision rather than an observation, so
  // the capacity assessment that stood at the time has to be in it.
  if (record.refusal) {
    if (/\b(capacity|oriented|refus|against medical advice|ama\b|competen)/i.test(s)) carried.push("capacity");
    else add(missing, "capacity", "The patient refused and the chart does not record the capacity assessment.");
  }

  return { filed, missing, unsupported, wrong, carried };
}

/**
 * Whether a match in a chart is a claim or its denial. A chart that says "no IV access" or "unable
 * to ventilate" names the thing in order to say it did not happen, and reading that as a claim the
 * record does not support is the audit calling a careful chart a false one. Found while working out
 * what a chart is worth, where a false positive here is the most expensive kind. The window is
 * short on purpose: "no" a few words back negates, and "no" a sentence back is about something
 * else, so it stops at the first sentence end.
 */
export const NEGATION = /\b(no|not|none|never|without|unable to|could not|couldn't|denied|declined|refused|failed to|unsuccessful)\b[^.;:\n]{0,24}$/i;
export const negated = (text, at) => at > 0 && NEGATION.test(String(text).slice(Math.max(0, at - 40), at));

/** How a chart says each treatment, beyond naming the drug or device outright. */
function claimWords(tag) {
  return ({
    naloxoneGiven: /\b(narcan|naloxone)\b/i,
    ventilating: /\b(bagg(?:ed|ing)|bag.?mask|bvm\b|ventilat)/i,
    oxygen: /\b(oxygen|o2\b|non.?rebreather|nrb\b|cannula)\b/i,
    airway: /\b(airway|opa\b|npa\b|oral airway|nasal airway|suction)/i,
    access: /\b(iv\b|i\.v\.|io\b|intraosseous|line (?:is |was )?(?:in|placed))/i,
    arrest: /\b(cpr|compressions?|defib|shock(?:ed)?)\b/i,
  })[tag] ?? /$^/;
}

/**
 * What to ask a model about a chart the audit has already read. It is asked one narrow question,
 * and it can only take a complaint away: which of these does the chart answer in words, where the
 * audit wanted a number next to a name? Everything the model is not asked stays exactly as the
 * audit found it, and a chart with no model behind it is read the way it is today.
 */
export function reviewPrompt(text, review) {
  const items = (review.missing ?? []).map((m, i) => `${i + 1}. ${m.what}: ${m.why}`);
  return [
    "You are checking a prehospital care report against a list of things an automatic audit says it",
    "left out. The audit matches words and numbers, so it marks a thing as left out when the chart",
    "says it in prose instead. For each numbered item below, say whether the chart genuinely says",
    "that thing, in any words. Do not judge whether the chart is accurate, complete or well written,",
    "and do not add anything to the list.",
    "",
    "CHART:",
    text,
    "",
    "THE AUDIT SAYS THESE WERE LEFT OUT:",
    ...items,
    "",
    'Answer with JSON only: {"answered": [<the numbers of the items the chart does say>]}',
  ].join("\n");
}

/**
 * The numbers a model said the chart answers, as a set of indexes into the list it was given, or
 * null if it did not answer with any. Out-of-range and repeated numbers are dropped rather than
 * clamped, because a number that names no item is not an answer about one.
 */
export function parseReview(raw, count = 0) {
  for (const cand of jsonObjects(raw).reverse()) {
    let o;
    try { o = JSON.parse(cand); } catch {
      try { o = JSON.parse(cand.replace(/,\s*([}\]])/g, "$1")); } catch { continue; }
    }
    if (!o || !Array.isArray(o.answered)) continue;
    const out = new Set();
    for (const n of o.answered) {
      const i = Math.round(Number(n));
      if (Number.isFinite(i) && i >= 1 && i <= count) out.add(i - 1);
    }
    return out;
  }
  return null;
}

/**
 * The audit, read once more by a model where one can be reached. `judge` is the same async
 * function the patch's own grade takes: a prompt in, the model's raw text out.
 *
 * The model can only clear something out of `missing`, and only into `carried` with a note saying
 * the chart said it in words. It is never shown `wrong` or `unsupported`, because those are facts
 * about the record rather than questions of wording: a number that disagrees disagrees however
 * well it is written, and a claim the record does not hold is not made true by prose. So the worst
 * a model can do here is be generous about what a chart says, never wrong about what happened.
 */
export async function reviewCareReportJudged({ text, record = {}, judge = null } = {}) {
  const review = reviewCareReport(text, record);
  if (!judge || !review.filed || !(review.missing ?? []).length) return review;
  let answered = null;
  try {
    answered = parseReview(await judge(reviewPrompt(String(text ?? ""), review)), review.missing.length);
  } catch {
    // No model, no answer, or an answer that is not one. The audit stands as it read the chart.
  }
  if (!answered || !answered.size) return review;
  const missing = [], carried = [...(review.carried ?? [])];
  review.missing.forEach((m, i) => {
    if (answered.has(i)) carried.push(`${m.what} (in words)`);
    else missing.push(m);
  });
  return { ...review, missing, carried, by: "model" };
}

/**
 * [G] What each kind of fault costs a chart, out of 100. The ordering is the one `reviewLines`
 * already states and for the same reason: a gap is incompleteness, a wrong number is a chart that
 * will be believed and is not true, and a claim the record does not hold is the worst of the three
 * because the other two are omissions and that one is an assertion. A chart with nothing written is
 * not a chart at a discount; it is zero.
 */
export const CHART_FAULTS = { missing: 7, wrong: 14, unsupported: 20 };

/**
 * A chart's own score out of 100, from the audit of it. Deductions rather than credit, because the
 * audit is a list of what is wrong with a chart and says nothing about the quality of one that has
 * nothing wrong with it: a true, complete chart is a 100 here whether it is well written or bare.
 */
export function chartScore(review, place = null) {
  if (!review || !review.filed) return 0;
  const cost = (review.missing ?? []).length * CHART_FAULTS.missing
    + (review.wrong ?? []).length * CHART_FAULTS.wrong
    + (review.unsupported ?? []).length * CHART_FAULTS.unsupported;
  // Where the report was written adds a small bonus: the EMS room desk scores best (call/emsDesk.js).
  return Math.max(0, Math.min(100, 100 - cost + writeBonus(place)));
}

/**
 * The audit as lines a screen can print. Ordered worst first: a wrong number in a chart
 * is a bigger problem than a gap in it, and a claim that nothing supports is bigger than
 * both, because the other two are incompleteness and that one is not.
 */
export function reviewLines(review) {
  const out = [];
  for (const u of review.unsupported ?? []) out.push(`Not supported by the record: ${u.why}`);
  for (const w of review.wrong ?? []) out.push(`Does not match the record: ${w.why}`);
  for (const m of review.missing ?? []) out.push(`Left out: ${m.why}`);
  if (!out.length) out.push("The chart matches the record.");
  return out;
}
