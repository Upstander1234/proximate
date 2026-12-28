// radioReport.js: the report the player gives the receiving hospital by radio, on the way in.
//
// The bedside handoff (transport.js, transportUi.js) is already the player's own words. This is the
// other half of it: the patch en route, which is what gives an emergency department the minutes it
// needs to put a bed, a team and the right kit in the bay before the doors open. Nothing here writes
// the report for the player and nothing hints at what to say. What the report does for them comes
// only from what they actually said, so a patch that leaves out the airway leaves the bay without an
// airway, and a patch that claims a saturation nobody measured is on the record as having claimed it.
//
// Two rules, the same two transport.js holds to:
//   - no physiology. The report is judged against the OBSERVATION RECORD, never against the patient,
//     because a report can only be as good as what somebody actually measured and did.
//   - it reports, it does not grade. The three lists below are what was said, what was left out and
//     what was not backed by the record; which of those matters is the debrief's business.
//
// The parser reads what it recognizes and no more. It is a vocabulary, not an understanding: real
// radio traffic is clipped and the words below are the ones this call's own patients produce. A
// report that says something real in words the list does not hold counts as not having said it,
// which is honest about the parser rather than generous about the player.

/** Things the receiving team can have ready, and the words that call for each. */
const PREP = {
  bed: { needs: null, label: "a bed" },                                   // any report at all gets a bed
  monitor: { needs: ["vitals", "unstable", "critical"], label: "a monitor" },
  airway: { needs: ["airway", "apneic", "ventilating", "unresponsive"], label: "an airway kit" },
  naloxone: { needs: ["opioid"], label: "naloxone" },
  resus: { needs: ["critical", "arrest", "apneic"], label: "the resuscitation room" },
  team: { needs: ["critical", "arrest", "unstable", "apneic"], label: "a team at the bedside" },
};

/** The vocabulary. Each tag is one thing a report can convey; the patterns are how people say it. */
export const WORDS = {
  unresponsive: /\b(unresponsive|unconscious|not responding|won'?t wake|obtunded|gcs\s*[3-8]\b)/i,
  opioid: /\b(opioid|opiate|heroin|fentanyl|narcan|naloxone|overdose|od\b|track marks?|needle)/i,
  apneic: /\b(apnei?c|not breathing|no respirations?|agonal|barely breathing|respirations? of [0-5]\b|rr (?:of )?[0-5]\b)/i,
  // "bagged" as well as "bagging": the past tense is the natural one in a handoff ("we bagged him
  // on the way in"), and leaving it out marked a crew who said so as having left it out. The chart
  // audit's own vocabulary (careReport.js claimWords) always covered both.
  airway: /\b(airway|opa\b|npa\b|oral airway|nasal airway|suction|bagg(?:ed|ing)|bag.?mask|bvm\b|ventilat)/i,
  ventilating: /\b(bagg(?:ed|ing)|bag.?mask|bvm\b|ventilat|assisted (?:his |her |their )?breathing)/i,
  arrest: /\b(cardiac arrest|in arrest|pulseless|cpr|compressions?)\b/i,
  seizure: /\b(seiz|postictal|convuls)/i,
  chestPain: /\b(chest pain|chest pressure|chest tightness)\b/i,
  trauma: /\b(trauma|fall|struck|assault|stab|gunshot|gsw\b|mva|mvc|collision)\b/i,
  bleeding: /\b(bleeding|haemorrhag|hemorrhag|blood loss)\b/i,
  vitals: /\b(sat|sats|spo2|pulse ox|b\/?p\b|blood pressure|heart rate|hr\b|pulse of|respirations?|rr\b|glucose|sugar|etco2|end.?tidal|gcs\b)/i,
  critical: /\b(critical|priority (?:one|1)|code (?:3|three)|unstable|serious|emergent)\b/i,
  unstable: /\b(unstable|deteriorat|getting worse|worsening)\b/i,
  stable: /\b(stable|improving|better|alert and oriented|a and o)\b/i,
  oxygen: /\b(oxygen|o2\b|non.?rebreather|nrb\b|cannula|nasal prongs)\b/i,
  access: /\b(iv\b|i\.v\.|io\b|i\.o\.|intraosseous|line (?:is |was )?in)\b/i,
  naloxoneGiven: /\b(narcan|naloxone)\b/i,
  // What was taken, named. Separate from `opioid`, which fires on "overdose" alone: the
  // receiving team can guess the class from the presentation, and what they cannot guess is
  // the agent, the dose and how long ago. Naming the drug fires both, which is correct.
  substance: /\b(oxycodone|oxycontin|oxy\b|percocet|hydrocodone|vicodin|morphine|methadone|xanax|benzo|heroin|fentanyl|pill bottle|prescription bottle|empty bottle|blister|syringe|needle|took (?:about )?\d|ingested|\d+\s?mg\b)/i,
  pupils: /\b(pupils?|pinpoint|constricted|miosis|mydriasis|blown|reactive to light)\b/i,
  lastSeen: /\b(last seen|last known|found (?:him|her|them|at)|down (?:for|since)|unwitnessed|witnessed)\b/i,
  // Ongoing treatment at home: the dialysis run, the concentrator beside the chair, the machine at
  // the bedside. Named apart from `oxygen`, which means oxygen the crew put on, because the two are
  // different facts and the receiving team wants both. A medic who says "home oxygen" does fire
  // `oxygen` as well and will be asked to account for it, which is a rough edge this does not fix;
  // "concentrator" and the rest of these words do not.
  treatment: /\b(dialysis|dialyzed|dialyzing|concentrator|home oxygen|oxygen at home|nebulizer|cpap|bipap|infusion center|chemo|insulin|pen needles?|lancets?|glucose meter)\b/i,
  age: null, sex: null, eta: null,   // read as numbers below, not as words
};

/**
 * Which record entries each spoken treatment stands for, so a claim can be checked against it.
 * Exported because the patient care report (careReport.js) checks its own claims against the same
 * record, and two vocabularies for the same thing would drift apart.
 */
export const TREATMENT_CLAIMS = {
  naloxoneGiven: ["naloxone", "naloxoneIN", "naloxoneIM", "naloxoneIV", "naloxone_iv", "naloxone_in"],
  ventilating: ["bvm", "mouthMask", "mouthMouth", "vent", "cric"],
  oxygen: ["o2nc", "o2nrb", "o2mask"],
  airway: ["opa", "npa", "adjunct", "headTilt", "jawThrust", "recovery", "suction", "bvm"],
  access: ["iv", "io"],
  arrest: ["cpr", "lucas", "defib", "aedShock"],
};

/**
 * What a typed report conveys. `tags` is the set of things it says; the rest are the numbers it
 * carries. Everything is read off the player's own words: this never looks at the patient.
 */
export function parseRadioReport(text) {
  const s = String(text ?? "");
  const tags = new Set();
  for (const [tag, re] of Object.entries(WORDS)) if (re && re.test(s)) tags.add(tag);
  // "38 year old", "38yo", "38 y/o", "38 yof"
  const ageM = s.match(/\b(\d{1,3})\s*(?:y\/?o|yo\b|yof\b|yom\b|year|yr)/i);
  const age = ageM ? Number(ageM[1]) : null;
  const sex = /\b(male|man|gentleman|yom\b|\bm\/)/i.test(s) ? "male"
    : /\b(female|woman|lady|yof\b|\bf\/)/i.test(s) ? "female" : null;
  // "eta 8", "8 minutes out", "about 10 out"
  const etaM = s.match(/\beta\s*(?:of\s*)?(\d{1,2})/i) || s.match(/\b(\d{1,2})\s*(?:min(?:ute)?s?\s*)?out\b/i);
  const eta = etaM ? Number(etaM[1]) : null;
  if (age != null) tags.add("age");
  if (sex) tags.add("sex");
  if (eta != null) tags.add("eta");
  return { text: s, tags, age, sex, eta, empty: s.trim().length === 0 };
}

// --- The readback -------------------------------------------------------------------------------
// The hospital says the patch back so the medic can hear what arrived and key up again if it was
// wrong. It is built from the player's words alone: nothing from the record, nothing left out is
// asked for and nothing is corrected. Where the words are doubtful (denied, failed, about home)
// the item is skipped, because reading back something that was not said is worse than a short one.

const NEGATED_BEFORE = /\b(?:no longer|no|not|denies|denied|without|negative for|never|unable to|failed to|failed|couldn'?t|can'?t|didn'?t|hasn'?t|haven'?t|isn'?t|wasn'?t|ruled out)\s+(?:(?:a|an|the|any|his|her|their|been|being|get|getting|got|give|given|giving|obtain|start|started|establish|on|signs? of|history of|evidence of|complaints? of|complaining of|responding to|response to|obvious)\s+){0,3}$/i;
const NEGATED_AFTER = /^\s*(?:(?:is|was|has|been)\s+)*(?:not (?:given|established|obtained|in|done|started)|unsuccessful|failed|missed|held|refused)\b/i;
const HISTORY_BEFORE = /\b(?:history of|hx of|h\/o|past)\s+(?:[a-z]+\s+)?$/i;

/** Every use of `re` in `s` that was not denied, in the order said. */
export function affirmed(s, re) {
  const out = [];
  for (const m of s.matchAll(new RegExp(re.source, "gi"))) {
    const before = s.slice(0, m.index).split(/[.,;:!?]|\bbut\b/i).pop();
    if (NEGATED_BEFORE.test(before) || NEGATED_AFTER.test(s.slice(m.index + m[0].length))) continue;
    out.push({ at: m.index, word: m[0], value: m[1], history: HISTORY_BEFORE.test(before) });
  }
  return out;
}

/** The medic's own terms for what is wrong. */
const PROBLEMS = [
  /\b(?:unresponsive|unconscious|not responding|won'?t wake|obtunded)\b(?! to\b)/,
  /\b(?:apn(?:o?e)ic|not breathing|no respirations|agonal(?: (?:breathing|respirations))?|barely breathing)\b/,
  /\b(?:cardiac arrest|in arrest|pulseless)\b/,
  /\b(?:overdose|od|heroin|fentanyl|opioid|opiate)\b/,
  /\bchest (?:pain|pressure|tightness)\b/,
  /\b(?:seizures?|seizing|seized|postictal|convulsions?|convulsing)\b/,
  /\b(?:trauma|fall|fell|struck|assault(?:ed)?|stab(?:bed| wound)?|gunshot(?: wound)?|gsw|mva|mvc|collision)\b/,
  /\b(?:bleeding|ha?emorrhage|ha?emorrhaging|blood loss)\b/,
];
const UPPER = { gsw: "GSW", mva: "MVA", mvc: "MVC", od: "overdose" };

/** Treatments, each said one way whichever word the medic used. */
const TREATMENTS = [
  [/\b(?:bagg(?:ed|ing)|bag.?(?:valve.?)?mask|bvm|ventilat(?:ed|ing|ion|ions)|assisted (?:his |her |their )?breathing)\b/, "assisted ventilation"],
  [/\b(?:opa|oral airway)\b/, "oral airway"],
  [/\b(?:npa|nasal airway)\b/, "nasal airway"],
  [/\bsuction(?:ed|ing)?\b/, "suction"],
  [/\b(?:non.?rebreather|nrb)\b/, "non-rebreather"],
  [/\b(?:nasal cannula|cannula|nasal prongs)\b/, "nasal cannula"],
  [/(?<!\bhome )\b(?:oxygen|o2)\b(?!\s*(?:sat|at home|concentrator))/, "oxygen"],
  [/\b(?:iv\b|i\.v\.)(?!\s*(?:drug|abuse|use))/, "IV"],
  [/\b(?:io\b|i\.o\.|intraosseous)/, "IO"],
  [/\b(?:cpr|compressions)\b/, "CPR"],
];
const GAVE = /\b(?:gave|given|administered|pushed|sprayed|got|received|had)\b[^.,;]{0,25}(?:narcan|naloxone)|(?:narcan|naloxone)\b[^.,;]{0,25}\b(?:given|administered|pushed|on board|in)\b|\d\s*(?:mg|milligrams?)?\s*(?:of )?(?:narcan|naloxone)/i;

const LINK = String.raw`\s*(?:(?:is|was|were|are|of|at|about|now)\s+|:\s*)*`;
/** Numbers the medic gave, each only where the number follows its own name. */
const NUMBERS = [
  [String.raw`\b(?:o2 sats?|sats?|spo2|pulse ox|saturations?)`, "sats"],
  [String.raw`\b(?:pulse(?! ox)|heart rate|hr)`, "pulse"],
  [String.raw`\b(?:blood pressure|b\/?p|(?<!chest )pressure)`, "BP"],
  [String.raw`\b(?:respiratory rate|resp rate|respirations?|rr)`, "respirations"],
  [String.raw`\b(?:blood sugar|glucose|sugar|bgl)`, "glucose"],
  [String.raw`\b(?:etco2|end.?tidal(?: co2)?)`, "end-tidal"],
  [String.raw`\bgcs`, "GCS"],
].map(([name, say]) => [new RegExp(`${name}${LINK}(\\d{1,3}(?:\\s*(?:\\/|over)\\s*\\d{1,3})?)(?!\\d)`), say]);

const SEVERITY = /\b(?:critical|unstable|stable|deteriorating|getting worse|worsening|improving|priority (?:one|1)|code (?:3|three)|emergent|serious)\b/;

const sentence = (items) => {
  const s = [...new Set(items)].join(", ");
  return s ? `${s[0].toUpperCase()}${s.slice(1)}.` : "";
};

/** What the receiving nurse says back to a patch. Empty string for an empty patch. */
export function radioReadback(parsed) {
  if (!parsed || parsed.empty) return "";
  const s = parsed.text.replace(/\s+/g, " ");
  const who = [
    parsed.age != null ? `${parsed.age}-year-old${parsed.sex ? ` ${parsed.sex}` : ""}` : parsed.sex ? `${parsed.sex} patient` : "",
  ].filter(Boolean);

  const problems = PROBLEMS.flatMap((re) => affirmed(s, re)).sort((a, b) => a.at - b.at)
    .map(({ word, history }) => {
      const w = word.toLowerCase();
      return `${history ? "history of " : ""}${UPPER[w] ?? w}`;
    });

  const done = [];
  for (const [re, say] of TREATMENTS) {
    const hit = affirmed(s, re)[0];
    if (hit) done.push({ at: hit.at, say });
  }
  const nalox = affirmed(s, /\b(?:narcan|naloxone)\b/)[0];
  if (nalox) done.push({ at: nalox.at, say: GAVE.test(s) ? "naloxone given" : "naloxone" });
  done.sort((a, b) => a.at - b.at);

  const numbers = [];
  for (const [re, say] of NUMBERS) {
    for (const hit of affirmed(s, re)) {
      numbers.push({ at: hit.at, say: `${say} ${hit.value.replace(/\s*\/\s*/, "/")}` });
    }
  }
  numbers.sort((a, b) => a.at - b.at);

  const lines = [
    sentence(who), sentence(problems), sentence(done.map((d) => d.say)), sentence(numbers.map((n) => n.say)),
    sentence(affirmed(s, SEVERITY).map((h) => h.word.toLowerCase())),
    parsed.eta != null ? `ETA ${parsed.eta} ${parsed.eta === 1 ? "minute" : "minutes"}.` : "",
  ].filter(Boolean);
  return lines.length ? `Copy. ${lines.join(" ")}` : "Copy, you're inbound.";
}

/**
 * What the receiving team puts in the bay, from the report alone. An empty patch gets nothing: they
 * learn about the patient when the doors open.
 */
export function hospitalPrep(parsed) {
  if (!parsed || parsed.empty) return [];
  const out = [];
  for (const [key, p] of Object.entries(PREP)) {
    if (p.needs == null || p.needs.some((n) => parsed.tags.has(n))) out.push(key);
  }
  return out;
}

/** The words for what is waiting, for a note the player reads. */
export function prepLabels(prep) {
  return prep.map((k) => PREP[k]?.label).filter(Boolean);
}

/**
 * How long the receiving team takes to be assembled, in seconds from arrival.
 *
 * [G] Game settings, not measured: a patch that names who is coming and how sick they are lets the
 * department have the bay standing by, so nothing is waited for. A patch that says the patient is
 * coming and little else still gets a bed found. No patch at all and the team meets the patient cold,
 * which is the minute and a half this models.
 */
export const BAY_DELAY_S = { full: 0, partial: 35, bare: 60, none: 90 };

export function bayDelay(parsed) {
  if (!parsed || parsed.empty) return BAY_DELAY_S.none;
  const t = parsed.tags;
  const said = (...k) => k.some((x) => t.has(x));
  const whoItIs = t.has("age") || t.has("sex");
  const whatIsWrong = said("unresponsive", "apneic", "arrest", "seizure", "chestPain", "trauma", "bleeding", "opioid");
  const howSick = said("critical", "unstable", "stable");
  if (whoItIs && whatIsWrong && howSick) return BAY_DELAY_S.full;
  if (whatIsWrong && (whoItIs || howSick)) return BAY_DELAY_S.partial;
  if (whatIsWrong || whoItIs) return BAY_DELAY_S.bare;
  return BAY_DELAY_S.none;
}

/**
 * The report against the record: what it said, what it left out, and what it claimed that nobody
 * measured or gave. `record` is { treatments: [{id}], observed: {key: ...}, age, sex }, the same
 * observation record the bedside handoff is built from. No patient, no engine.
 */
export function reportGaps(parsed, record = {}) {
  const said = [], missed = [], unsupported = [];
  if (!parsed || parsed.empty) return { said, missed: ["the whole report"], unsupported };
  const given = new Set((record.treatments ?? []).map((d) => d.id));
  const observed = Object.keys(record.observed ?? {});
  // What the crew saw, which until now never reached this reading at all: the scene search and
  // the exam both land in the call's record as findings, and the clues carry a "scene:" prefix
  // (apartmentSearch.js records what: `scene:${clue.what}`). Splitting on the prefix keeps one
  // field doing both jobs rather than two that can drift apart.
  const findings = record.findings ?? [];
  const sceneKinds = new Set(findings.map((f) => String(f.what ?? ""))
    .filter((w) => w.startsWith("scene:")).map((w) => w.slice(6)));
  const examined = new Set(findings.map((f) => String(f.what ?? "")).filter((w) => !w.startsWith("scene:")));

  for (const tag of parsed.tags) said.push(tag);

  // Claimed and not on the record. Saying it was done when it was not is the one that matters.
  for (const [tag, ids] of Object.entries(TREATMENT_CLAIMS)) {
    if (!parsed.tags.has(tag)) continue;
    if (!ids.some((id) => given.has(id))) unsupported.push(tag);
  }
  // A number quoted with nothing measured behind it.
  if (parsed.tags.has("vitals") && !observed.length) unsupported.push("vitals");

  // On the record and never mentioned. Treatment first: it is what changes the receiving team's plan.
  for (const [tag, ids] of Object.entries(TREATMENT_CLAIMS)) {
    if (parsed.tags.has(tag)) continue;
    if (ids.some((id) => given.has(id))) missed.push(tag);
  }
  if (observed.length && !parsed.tags.has("vitals")) missed.push("vitals");
  if (record.age != null && parsed.age == null) missed.push("age");
  if (record.sex && !parsed.sex) missed.push("sex");
  if (parsed.eta == null) missed.push("eta");

  // Scene work the crew did and then kept to themselves. The bottle on the shelf is the one
  // thing the receiving team cannot work out from the patient in front of them, so a crew who
  // found it and did not say so has left out the most useful thing they have.
  if ((sceneKinds.has("medications") || sceneKinds.has("paraphernalia")) && !parsed.tags.has("substance"))
    missed.push("what they took");
  if (sceneKinds.has("lastSeen") && !parsed.tags.has("lastSeen")) missed.push("when they were last seen");
  if (sceneKinds.has("treatment") && !parsed.tags.has("treatment")) missed.push("their treatment at home");
  if (examined.has("pupils") && !parsed.tags.has("pupils")) missed.push("pupils");

  // Claiming an examination that was never done. One-directional on purpose for the substance:
  // a player can learn what was taken from the daughter, and interview.js records nothing, so a
  // named drug with no bottle found is not evidence of invention. Pupils are different, because
  // the only way to know them is to have looked, and looking is on the record.
  if (parsed.tags.has("pupils") && !examined.has("pupils")) unsupported.push("pupils");
  return { said, missed, unsupported };
}
