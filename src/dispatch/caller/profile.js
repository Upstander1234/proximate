// profile.js: who is on the phone. The relation decides what they can know; the temperament decides
// how hard it is to get it out of them.
import { drawNameByGender, firstName } from "../../names.js";
import { pick } from "./truth.js";
import { CALL_SOURCES } from "./sources.js";

// The caller's relation to the patient: what they call a female or a male patient, and what they know.
export const RELATIONS = {
  self: ["I", "I", "family"],
  husband: ["my wife", "my husband", "family"], wife: ["my wife", "my husband", "family"],
  daughter: ["my mom", "my dad", "family"], son: ["my mom", "my dad", "family"],
  mother: ["my daughter", "my son", "family"], father: ["my daughter", "my son", "family"],
  brother: ["my sister", "my brother", "family"], sister: ["my sister", "my brother", "family"],
  girlfriend: ["my girlfriend", "my boyfriend", "family"], boyfriend: ["my girlfriend", "my boyfriend", "family"],
  roommate: ["my roommate", "my roommate", "friend"], friend: ["my friend", "my friend", "friend"],
  teammate: ["my teammate", "my teammate", "friend"], neighbor: ["my neighbor", "my neighbor", "friend"],
  coworker: ["my coworker", "my coworker", "friend"], aide: ["my client", "my client", "family"],
  teacher: ["one of my students", "one of my students", "friend"],
  staff: ["this woman", "this man", "stranger"], bystander: ["this woman", "this man", "stranger"],
};
export const referredAs = (relation, sex) => RELATIONS[relation][sex === "female" ? 0 : 1];

const WORDS = [
  ["self", /called it in (him|her)self|talking on the phone with dispatch|requesting evaluation/],
  ["husband", /husband|spouse called(?=.*\b\d+m)/], ["wife", /\bwife|spouse/],
  ["daughter", /daughter/], ["son", /\bson\b/], ["mother", /mother|mom\b/], ["father", /father|parents/],
  ["brother", /brother/], ["sister", /sister/], ["girlfriend", /girlfriend/], ["boyfriend", /boyfriend/],
  ["roommate", /roommate/], ["teammate", /teammate/], ["neighbor", /neighbor/], ["coworker", /co-?worker/],
  ["friend", /friends?\b/], ["aide", /aide|caregiver/], ["teacher", /teacher/],
  ["staff", /staff|volunteer|sending (hospital|facility)/], ["bystander", /bystander/],
];

export function relationFor(S, truth, rng) {
  const text = (S.dispatch ?? []).join(" ").toLowerCase();
  const found = WORDS.find(([, re]) => re.test(text))?.[0];
  if (found) return found;
  if (truth.age < 12) return pick(rng, ["mother", "father"]);
  // Nobody is named: someone who can't make the call didn't make it.
  const canSelfCall = truth.conscious && truth.breathing !== "agonal" && truth.breathing !== "none" && !truth.seizing;
  return pick(rng, [...(canSelfCall ? ["self", "self"] : []), "friend", "roommate", "neighbor", "bystander", truth.sex === "female" ? "husband" : "wife"]);
}

// start: how upset they are when the line opens. sight: how well they notice things. patience: seconds
// on hold before they give up.
export const TEMPERAMENTS = {
  calm: { weight: 22, start: 0.15, sight: 0.85, talk: "plain", patience: 180 },
  anxious: { weight: 26, start: 0.45, sight: 0.7, talk: "plain", patience: 90 },
  panicked: { weight: 18, start: 0.8, sight: 0.45, talk: "rushed", patience: 45 },
  confused: { weight: 9, start: 0.35, sight: 0.4, talk: "unsure", patience: 120 },
  intoxicated: { weight: 6, start: 0.35, sight: 0.3, talk: "slurred", patience: 40 },
  hostile: { weight: 7, start: 0.55, sight: 0.55, talk: "curt", patience: 30 },
  reserved: { weight: 6, start: 0.3, sight: 0.65, talk: "short", patience: 120 },
  chatty: { weight: 6, start: 0.3, sight: 0.65, talk: "rambling", patience: 150 },
  // Can hardly get the words out: one thing at a time, and often only when asked again.
  unable: { weight: 3, start: 0.5, sight: 0.45, talk: "broken", patience: 90 },
};

function temperamentFor(rng) {
  let n = rng() * Object.values(TEMPERAMENTS).reduce((a, t) => a + t.weight, 0);
  for (const [key, t] of Object.entries(TEMPERAMENTS)) { n -= t.weight; if (n <= 0) return key; }
  return "anxious";
}

/** A caller for this truth. `over` pins any field (a test, a written scene, a repeat caller). */
export function profileFor(S, truth, rng, over = {}) {
  const relation = over.relation ?? relationFor(S, truth, rng);
  const temperament = over.temperament ?? temperamentFor(rng);
  const t = TEMPERAMENTS[temperament];
  const female = relation === "self" ? truth.sex === "female"
    : ["wife", "daughter", "mother", "sister", "girlfriend"].includes(relation) ? true
    : ["husband", "son", "father", "brother", "boyfriend"].includes(relation) ? false : rng() < 0.5;
  const name = over.name ?? (relation === "self" ? truth.name : drawNameByGender(female ? "female" : "male").name);
  const house = truth.place?.type === "house";
  const source = CALL_SOURCES[over.source] ? over.source : "person";
  const worse = (!truth.conscious || truth.breathing === "none" ? 0.15 : 0) + (truth.bleeding === "heavy" ? 0.1 : 0);
  return {
    relation, temperament, name, first: firstName(name),
    source,
    // A pendant or alarm account and a care home chart carry the patient's own details; a clinic
    // receptionist knows the patient by sight but not the clinical record. The source's own
    // knows list in sources.js still decides every answer.
    knows: source === "person" ? RELATIONS[relation][2] : (source === "clinic" ? "friend" : "family"),
    start: Math.min(1, t.start + (relation === "staff" ? 0 : worse)),
    sight: over.sight ?? Math.min(1, t.sight + (["aide", "staff", "teacher"].includes(relation) ? 0.15 : 0)),
    patience: t.patience,
    talk: t.talk,
    skill: source === "careHome" || source === "clinic" ? "clinical"
      : ["aide", "staff", "teacher"].includes(relation) ? "trained" : "lay",
    withPatient: over.withPatient ?? (relation === "self" || rng() < 0.75),
    phoneType: over.phoneType ?? (house && rng() < 0.3 ? "wireline" : "wireless"),
    // 555-0100 to 555-0199 are reserved for fiction.
    callback: over.callback ?? `(${pick(rng, ["213", "312", "415", "617"])}) 555-01${String(Math.floor(rng() * 100)).padStart(2, "0")}`,
    dropsAfter: over.dropsAfter ?? (rng() < 0.05 ? 25 + rng() * 60 : null),
    ...over,
  };
}
