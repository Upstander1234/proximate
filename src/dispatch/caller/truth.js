// truth.js: what is really going on at the other end of a 911 call, read off a written scenario and
// a building on the map. A caller (caller.js) only ever sees part of this, and can get it wrong.
// Plain data: no physiology is run and nothing here is shown to the dispatcher.
import { SCEN } from "../../data/scenarios.js";
import { scenarioSex } from "../../physio/patient.js";
import { drawNameByGender, firstName } from "../../names.js";
import { mulberry32 } from "../../mapGraph.js";
import { historyOf } from "./medicalHistory.js";

export function seeded(key) {
  let h = 2166136261 >>> 0;
  for (const c of String(key)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); }
  return mulberry32(h >>> 0);
}
export const pick = (rng, list) => list[Math.floor(rng() * list.length) % list.length];

// The kind of emergency a lay person would see. First match wins, so the most obvious thing leads.
// Read from the scenario's dispatch lines, never its title.
const KINDS = [
  ["collision", /collision|pedestrian struck|vs car|motorcycle|pileup|rider thrown/],
  ["assault", /\bstab|gunshot|\bgsw\b|assault/],
  ["fall", /\bfall\b|\bfell\b|fall from|near-fall/],
  ["drown", /from a (backyard )?pool|submersion|diving accident|drown/],
  ["crush", /trapped under|crush|girder/],
  ["choking", /choking/],
  ["seizure", /seiz|actively seizing|jerking/],
  ["pregnancy", /weeks pregnant|home delivery|having the baby|baby is out|vaginal bleeding/],
  ["allergy", /allergic|bee sting|after she ate|after he ate/],
  ["bite", /snakebite|\bsting\b|jellyfish/],
  ["poison", /chemical|pesticide|chlorine|carbon monoxide|ingestion|lighter fluid|vitamins|plant tea|power has been out/],
  ["overdose", /overdose|pill bottle|medication error|incorrect rate|pinpoint/],
  ["diabetic", /diabetic|insulin|hypoglyc/],
  ["stroke", /slurred|one side|sided weakness|facial drooping|speech/],
  ["chest", /chest (pain|pressure|tightness|discomfort)|defibrillator|clutched her chest/],
  ["breathing", /breath|wheez|cough|hypervent|choke/],
  ["heart", /palpitation|heart (racing|is racing)|heart 'skipping'|racing heart|slow pulse/],
  ["bleeding", /bleed|vomiting blood|coughing up blood/],
  ["faint", /syncop|fainted|passed out|near-syncope|nearly passed out|collapsed/],
  ["headache", /headache|facial pain|facial\/|eye\/facial/],
  ["behavior", /combative|agitated|altered behavior|pacing|excited/],
  ["belly", /abdominal|abdomen|belly|groin|pelvic|flank/],
  ["confusion", /confus|altered mental|not herself|not himself|delirium|out of it|not responding appropriately/],
  ["temperature", /hypothermia|heat|freezing|fever|chills/],
  ["pain", /pain|spasm|sprain|injury|leg/],
  ["weak", /weak|fatigue|dizz|lightheaded|thirst|numb/],
  ["unresponsive", /unresponsive|found down|not moving/],
  ["sick", /./],
];

// Where the words alone would mislead.
const OVERRIDE = {
  od: { kind: "unresponsive", clue: "there's a needle on the floor", fears: ["police"], breathing: "agonal" },
  respArrest: { kind: "unresponsive", breathing: "agonal" },
  prankCall: { prank: true },
  doa: { kind: "unresponsive", conscious: false, breathing: "none", clue: "there's mail piled up all over the porch" },
  crush: { hazard: "fire" },
  mciPileup: { patients: 3, hazard: "traffic" },
  activeShooter: { patients: 3, hazard: "assailant" },
  stabbingPair: { hazard: "assailant" },
  unsafeSceneAssault: { hazard: "assailant" },
  cyanidePoisoning: { hazard: "chemical", conscious: false },
  toxicInhalationChlorine: { hazard: "chemical" },
  organophosphatePoisoning: { hazard: "chemical" },
  carbonMonoxidePoisoning: { hazard: "gas", clue: "the power's been out and I've got a headache too" },
  severeHypoglycemiaFound: { kind: "diabetic", clue: "there's an insulin pen right next to him" },
  metoprololOverdose: { breathing: "normal", clue: "there are empty pill bottles everywhere" },
  tricyclicOverdose: { clue: "there's an empty prescription bottle" },
  anaph: { kind: "allergy", clue: "it started right after she ate something" },
  choking40: { conscious: false, breathing: "none" },
  drowning: { kind: "drown", conscious: false, breathing: "none" },
  electricalStorm: { kind: "faint", conscious: false, breathing: "normal", bleeding: "none", clue: "this is the second time he's gone down" },
  hypoxicBrainInjuryPostArrest: { kind: "unresponsive", conscious: false, breathing: "labored" },
  absenceSeizureChild: { kind: "behavior", conscious: true, clue: "she just stops and stares" },
  febrileSeizureToddler: { conscious: false, seizing: true },
  heatStroke: { kind: "temperature", clue: "he stopped sweating" },
};

const has = (re, t) => re.test(t);

function breathingOf(text, kind) {
  if (has(/not breathing|pulseless|cpr in progress(?!.*breathing again)/, text) && !has(/breathing again/, text)) return "none";
  if (has(/barely breathing|agonal|gasps|slow and shallow/, text)) return "agonal";
  if (kind === "choking" || has(/short(ness)? of breath|difficulty breathing|trouble breathing|wheez|struggling|dyspnea|hypervent|working (harder )?to breathe|breathing (fast|appears labored)|gurgl|noisy breathing|unusual breathing|increasingly short/, text)) return "labored";
  return "normal";
}

function consciousOf(text) {
  if (has(/now conscious|awake now|conscious, |conscious\.|post-ictal/, text)) return true;
  return !has(/unresponsive|unconscious|actively seizing|seizing continuously|not breathing|barely responsive|not moving\b/, text);
}

function bleedingOf(text) {
  if (has(/heavy bleeding|large amount|bleeding from|gunshot|\bgsw\b|\bstab|amputat/, text)) return "heavy";
  if (has(/bleed|coughing up blood|vomiting blood|laceration/, text)) return "some";
  return "none";
}

/** The written case as facts about a scene. `seed` varies what the script leaves open. */
export function truthFor(scen, { map = null, at = null, seed = scen } = {}) {
  const S = SCEN[scen];
  if (!S) throw new Error(`no such scenario: ${scen}`);
  const rng = seeded(`${seed}:truth`);
  const dispatch = (S.dispatch ?? []).join(" ").toLowerCase();
  const over = OVERRIDE[scen] ?? {};
  const kind = over.kind ?? KINDS.find(([, re]) => re.test(dispatch))[0];
  const said = /\b\d+\s*f\b|female/.test(dispatch) ? "female" : /\b\d+\s*m\b|\bmale\b/.test(dispatch) ? "male" : null;
  const sex = said ?? (scenarioSex(S, S.patient) === "female" ? "female" : "male");
  const all = `${dispatch} ${String(S.impression ?? "").toLowerCase()}`;
  const name = S.patientName ?? drawNameByGender(sex).name;
  return {
    scen, cat: S.cat,
    at, place: map && at ? placeFor(map, at) : null,
    age: S.patient?.age ?? 40, sex, name, first: firstName(name),
    patients: 1,
    conscious: consciousOf(all),
    breathing: breathingOf(all, kind),
    bleeding: bleedingOf(all),
    seizing: /actively seizing|seizing continuously/.test(dispatch),
    pregnant: /pregnan|home delivery|baby/.test(dispatch),
    hazard: null,
    clue: null,
    fears: [],
    prank: false,
    onset: onsetOf(dispatch, rng),
    // Which part hurts, and which way the temperature is wrong, where the dispatch lines say.
    part: /\b(leg|ankle|knee|arm|back|neck|face|eye|hand|foot)\b/.exec(dispatch)?.[1] ?? null,
    feels: /cold|freezing|hypothermia/.test(dispatch) ? "cold" : "hot",
    ...historyOf(S, rng),
    ...over,
    kind,
  };
}

function onsetOf(t, rng) {
  if (/several (days|weeks)|over (several |the )?(weeks|months)|for weeks|months/.test(t)) return "it's been going on for weeks";
  if (/all day|since last night|this morning|x\d+ ?(day|hour)|days?\b|week/.test(t)) return "it's been building for a day or more";
  if (/sudden|just happened|witnessed|collapsed/.test(t)) return pick(rng, ["just now, a couple of minutes ago", "maybe five minutes ago, all of a sudden"]);
  return pick(rng, ["about fifteen minutes ago", "maybe half an hour", "not long ago, I'm not sure exactly"]);
}

/** A scene with no written patient (a fire somebody sees from the street). */
export function sceneTruth(kind, { map = null, at = null } = {}) {
  return {
    scen: null, cat: "scene", kind: kind === "fire" ? "fire" : "sick",
    at, place: map && at ? placeFor(map, at) : null,
    age: 0, sex: "male", name: "", first: "", patients: kind === "fire" ? 0 : 1,
    conscious: true, breathing: "normal", bleeding: "none", seizing: false, pregnant: false,
    hazard: kind === "fire" ? "fire" : null, clue: null, fears: [], prank: false,
    onset: "just now", history: [], meds: [], allergy: null,
  };
}

const placeHash = (text) => {
  let h = 2166136261 >>> 0;
  for (const ch of String(text)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
  return h >>> 0;
};

/** A building as somebody standing there would describe it. */
export function placeFor(map, id) {
  const b = map.buildings.find((x) => x.id === id);
  if (!b) throw new Error(`no such building: ${id}`);
  const raw = String(b.name);
  const address = raw.replace(/\s*\(.*\)\s*$/, "");
  const num = /^(\d+)\s+(.*)$/.exec(address);
  const node = map.nodes.find((n) => n.id === b.node);
  const streets = [...new Set(map.edges.filter((e) => e.from === b.node || e.to === b.node).map((e) => e.name))];
  const street = num?.[2] ?? streets[0] ?? address;
  const pos = b.pos ?? (node ? { x: node.x, y: node.y } : null);
  let landmark = null, best = 400;
  for (const x of map.buildings) {
    if (x.id === id || !x.pos || !pos || /^\d/.test(x.name)) continue;
    const d = Math.hypot(x.pos.x - pos.x, x.pos.y - pos.y);
    if (d < best) { best = d; landmark = x.name; }
  }
  const h = placeHash(`${id}:${address}`);
  const inParens = /^(?:apt|unit|suite|ste|#)\s*\.?\s*(.+)$/i.exec(/\s*\(([^)]*)\)\s*$/.exec(raw)?.[1] ?? "")?.[1] ?? null;
  const unit = b.unit ?? inParens ?? ((b.floors ?? 1) > 1
    ? `Apartment ${1 + (h % 8)}${String.fromCharCode(65 + ((h >>> 4) % 4))}` : null);
  const gateCode = (b.floors ?? 1) > 1 || h % 4 === 0 ? String(1000 + (h % 9000)) : null;
  return {
    id, address, number: num ? Number(num[1]) : null, street,
    cross: streets.find((s) => s !== street) ?? null,
    landmark, type: b.type, floors: b.floors ?? 1, pos, unit, gateCode,
  };
}
