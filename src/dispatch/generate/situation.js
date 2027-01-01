// situation.js: a drawn call (calls.js) filled out into what is really happening behind the phone:
// who the patient is, who is calling, how well they can talk and where the phone says they are.
// The shape is the core's SITUATION (../core/dispatch.js). Seeded, plain data.
import { SCEN } from "../../data/scenarios.js";
import { NAME_POOL } from "../../names.js";
import { scenarioSex } from "../../physio/patient.js";
import { incidentTypeOf } from "./callTypes.js";
import { sourceForCall } from "../caller/sources.js";

const from = (list, rng) => list[Math.floor(rng() * list.length)];

// Who the written dispatch lines say is on the phone.
const RELATIONS = [
  [/called it in himself|called it in herself|with dispatch (her|him)self|reports he|per patient|patient reports/i, "self"],
  [/\bhusband\b/i, "husband"], [/\bwife\b/i, "wife"], [/\bspouse\b/i, "spouse"], [/\bdaughter\b/i, "daughter"], [/\bson\b/i, "son"],
  [/\bmother\b/i, "mother"], [/\bfather\b/i, "father"], [/\bparents\b/i, "parent"], [/\bsister\b/i, "sister"], [/\bbrother\b/i, "brother"],
  [/\broommate\b/i, "roommate"], [/\bgirlfriend\b/i, "girlfriend"], [/\bneighbou?r\b/i, "neighbor"], [/\bco-?worker/i, "coworker"],
  [/\bfriend/i, "friend"], [/\bteammate/i, "teammate"], [/\bteacher\b/i, "teacher"], [/\baide\b/i, "home aide"],
  [/\bstaff\b|sending (hospital|facility)/i, "staff"], [/\bbystander/i, "bystander"], [/\bcaregiver\b/i, "caregiver"],
];
const RELATION_AT = {
  street: ["bystander"], park: ["bystander"], beach: ["bystander"], store: ["bystander", "employee"], restaurant: ["bystander", "employee"],
  bar: ["bystander", "bartender"], work: ["coworker"], industrial: ["coworker"], farm: ["coworker"], school: ["teacher"],
  careHome: ["staff"], hospital: ["staff"], clinic: ["staff"], pharmacy: ["staff"],
  home: ["husband", "wife", "daughter", "son", "roommate", "neighbor"], dorm: ["roommate"],
};
const PROFESSIONAL = new Set(["staff", "teacher", "home aide"]);

// [G] How the caller comes across, before anything happens on the call.
function personaOf({ relation, scen, nature, tag, hour }, rng) {
  if (scen === "prankCall") return "uncooperative";
  if (PROFESSIONAL.has(relation)) return rng() < 0.85 ? "calm" : "panicked";
  const night = hour >= 21 || hour < 4;
  const drunk = tag === "bar" || nature === "overdose" || nature === "alcohol" ? (night ? 0.2 : 0.1) : night ? 0.06 : 0.02;
  const upset = nature === "assault" || nature === "drowning" || relation === "mother" || relation === "father" || relation === "parent" ? 0.45 : 0.22;
  const roll = rng();
  if (roll < drunk) return "intoxicated";
  if (roll < drunk + upset) return "panicked";
  if (roll < drunk + upset + 0.12) return "confused";
  if (roll < drunk + upset + 0.19) return "uncooperative";
  if (roll < drunk + upset + 0.23) return "unable";
  return "calm";
}

// How well somebody can say where they are.
const VAGUE_AT = { street: 0.6, park: 0.7, beach: 0.7, farm: 0.6, industrial: 0.35, encampment: 0.6, store: 0.15, bar: 0.15, restaurant: 0.1 };

// [A] A wireless 911 fix is good to tens of meters and now and then to a few hundred; a
// landline gives the address. [G] the shares.
function aliOf(x, y, tag, rng) {
  const roll = rng();
  if (roll < 0.03) return null;
  if (roll < 0.15 && (tag === "home" || tag === "careHome" || tag === "work" || tag === "clinic" || tag === "hospital")) return { x, y, accuracyM: 0 };
  const accuracyM = Math.round(rng() < 0.9 ? 15 + rng() * 110 : 300 + rng() * 900);
  const r = Math.sqrt(rng()) * accuracyM, a = rng() * Math.PI * 2;
  return { x: x + r * Math.cos(a), y: y + r * Math.sin(a), accuracyM };
}

function patientOf(S, rng) {
  const text = S.dispatch?.[0] ?? "";
  const written = scenarioSex(S, S.patient);
  const sex = written ?? (rng() < 0.5 ? "male" : "female");
  const age = S.patient?.age ?? (Number(/\b(\d{1,3})[FM]\b/.exec(text)?.[1]) || null);
  const pool = NAME_POOL.filter((n) => n.gender === sex);
  return { age, sex, name: S.patientName ?? from(pool.length ? pool : NAME_POOL, rng).name };
}

function hazardsOf(call, S) {
  const out = [];
  if (/fire on scene/i.test((S?.dispatch ?? []).join(" ")) || call.nature === "fire") out.push("fire");
  if (call.nature === "assault") out.push("violence");
  if (call.onRoad) out.push("traffic");
  if (call.nature === "hazmat") out.push("hazmat");
  if (call.scen === "drowning" || call.scen === "neurogenicShock") out.push("water");
  return out;
}

/**
 * call: what drawCall returned. building: the building the unit is sent to (the nearest one, for a
 * call in the road). Returns a SITUATION.
 */
export function situationOf(call, { building, point, rng }) {
  const S = call.scen ? SCEN[call.scen] : null;
  const patient = S ? patientOf(S, rng) : null;
  const said = (S?.dispatch ?? []).join(" ");
  const written = RELATIONS.find(([pattern]) => pattern.test(said))?.[1];
  // A patient too young to make the call has a parent or a teacher do it.
  const child = patient?.age != null && patient.age < 12;
  const relation = written && !(child && written === "self") ? written
    : child ? (call.place === "school" ? "teacher" : from(["mother", "father"], rng))
      : from(RELATION_AT[call.place] ?? ["bystander"], rng);
  // W309: a call from a care home or clinic has its own desk on the line, and some home calls
  // come from a pendant or an alarm company. The source is drawn from the call alone.
  const source = sourceForCall({ call, place: call.place, scen: call.scen, relation, seed: `${call.scen ?? "call"}:${building}` });
  const callerRelation = source === "person" ? relation
    : source === "careHome" || source === "clinic" ? "staff" : "bystander";
  const name = source === "person" ? (relation === "self" && patient ? patient.name
    : from(NAME_POOL.filter((n) => n.name !== patient?.name), rng).name)
    : from(NAME_POOL.filter((n) => n.name !== patient?.name), rng).name;
  return {
    at: building, type: incidentTypeOf(call.scen, call.nature), scen: call.scen, patients: call.truth.patients,
    patient, hazards: hazardsOf(call, S),
    caller: {
      name, relation: callerRelation, phone: `555-01${String(Math.floor(rng() * 100)).padStart(2, "0")}`,
      ...(source !== "person" ? { source } : {}),
      persona: personaOf({ relation: callerRelation, scen: call.scen, nature: call.nature, tag: call.place, hour: call.hour }, rng),
      location: rng() < (VAGUE_AT[call.place] ?? 0.03) ? "vague" : "exact",
    },
    ali: aliOf(point.x, point.y, call.place, rng),
    // Beyond the core's shape: the kind of place, the cross streets for a call in the road, the
    // district, and the fire in the world that raised the call.
    place: call.place, landmark: call.onRoad ? call.address : null, district: call.district?.id ?? null,
    ...(call.truth.fire ? { fire: call.truth.fire } : {}),
  };
}
