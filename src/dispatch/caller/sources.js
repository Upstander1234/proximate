// sources.js: who is on the line besides an ordinary person. A medical alert pendant, an alarm
// company, a care home nurse and a clinic receptionist each know a different slice of the call.
// Pure data and text: no DOM, no dispatch engine, no patient state. Address and access details
// come with the source so the crew can get in, and nothing here adds a clinical field.
import { COMPLAINT } from "./phrases.js";
import { mulberry32 } from "../../mapGraph.js";

// A small deterministic stream of its own, so this file stays free of scenario and patient imports.
const seeded = (key) => {
  let h = 2166136261 >>> 0;
  for (const c of String(key)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); }
  return mulberry32(h >>> 0);
};
const pick = (rng, list) => list[Math.floor(rng() * list.length) % list.length];

export const CALL_SOURCES = Object.freeze({
  person: {
    id: "person", label: "caller", recorded: false, noVoice: false,
    knows: null, access: [],
  },
  pendant: {
    id: "pendant", label: "medical alert pendant", recorded: true, noVoice: true, keyholder: true,
    // A pendant record can carry the address, who wears it and the medical card on file.
    knows: ["what", "address", "verify", "callback", "patientName", "age", "sex", "history", "meds", "allergies", "access", "gate", "count", "cross", "landmark", "unit"],
    unsure: ["conscious", "breathing", "breathingCount", "bleeding", "color", "seizure", "stroke", "pain", "drugs", "pregnant", "onset", "safety", "relation", "callerName"],
    access: ["key safe", "locked lobby", "night bell"],
  },
  alarm: {
    id: "alarm", label: "alarm company", recorded: false, noVoice: true, holdsCode: true,
    // The alarm company reads the account script: address, name and access. No eyes on the patient.
    knows: ["what", "address", "verify", "callback", "patientName", "access", "gate", "cross", "landmark", "unit"],
    unsure: ["conscious", "breathing", "breathingCount", "bleeding", "color", "seizure", "stroke", "pain", "drugs", "pregnant", "onset", "safety", "relation", "callerName", "age", "sex", "history", "meds", "allergies", "count"],
    access: ["key safe"],
  },
  careHome: {
    id: "careHome", label: "care home nurse", recorded: false, noVoice: false,
    // The nurse knows the resident and what is on the chart, and can see them.
    knows: ["what", "address", "verify", "callback", "patientName", "age", "sex", "history", "meds", "allergies", "access", "gate", "conscious", "breathing", "breathingCount", "bleeding", "color", "seizure", "stroke", "pain", "onset", "pregnant", "count", "cross", "landmark", "unit", "safety", "relation", "callerName"],
    unsure: ["drugs"],
    access: ["locked lobby", "night bell"],
  },
  clinic: {
    id: "clinic", label: "clinic receptionist", recorded: false, noVoice: false,
    // The receptionist is calling for a patient waiting in the room: they can see them and read
    // the booking, but not the clinical record.
    knows: ["what", "address", "verify", "callback", "patientName", "age", "sex", "access", "gate", "conscious", "breathing", "breathingCount", "bleeding", "color", "pain", "onset", "count", "cross", "landmark", "unit", "safety", "relation", "callerName"],
    unsure: ["history", "meds", "allergies", "drugs", "seizure", "stroke", "pregnant"],
    access: ["locked lobby", "night bell"],
  },
});

const KEYHOLDERS = ["Dana Reed", "Ellen Price", "Marcus Bell", "Priya Shah", "Rosa Diaz", "Tomas Green"];

/** Which source a drawn call comes from. Care homes and clinics always use their own desk. */
export function sourceForCall({ call = null, place = null, scen = null, relation = null, seed = null } = {}) {
  const tag = place ?? call?.place ?? null;
  if (tag === "careHome") return "careHome";
  if (tag === "clinic") return "clinic";
  if (call?.scen === "prankCall" || scen === "prankCall") return "person";
  if (!["home", "dorm", "street", "park", "store", "restaurant"].includes(tag) && tag != null) return "person";
  if (tag !== "home" && relation !== "self") return "person";
  const roll = seeded(`${seed ?? scen ?? "call"}:source:${tag ?? "place"}`)();
  if (roll < 0.12) return "pendant";
  if (roll < 0.24) return "alarm";
  return "person";
}

/** The source's own access detail and, where there is one, the keyholder the crew can call. */
export function sourceDetails(source, truth = {}, seed = "call") {
  if (!source || source === "person" || !CALL_SOURCES[source]) return null;
  const cfg = CALL_SOURCES[source];
  const r = seeded(`${seed}:source-details:${source}`);
  const kinds = cfg.access ?? ["locked lobby"];
  const kind = pick(r, kinds);
  const code = String(1000 + Math.floor(r() * 9000));
  const text = kind === "key safe" ? `The key safe is by the door. The code is ${code}.`
    : kind === "locked lobby" ? "The lobby door is locked. Buzz the front desk to be let in."
      : "The front door is locked. Ring the night bell.";
  const keyholderName = pick(r, KEYHOLDERS);
  const phone = `555-01${String(Math.floor(r() * 100)).padStart(2, "0")}`;
  return {
    source, label: cfg.label, access: { kind, text, code }, keyholder: { name: keyholderName, phone },
    address: truth.place?.address ?? null,
  };
}

/** The opening line for a source. Only what that source can know is in it. */
export function sourceOpening(source, truth, c, who, details) {
  const name = truth.name ?? "the patient";
  const place = truth.place?.name ?? truth.place?.address ?? "the address";
  const addr = truth.place?.address ?? "the address";
  const line = details?.access?.text ?? "";
  if (source === "pendant") {
    return `Medical alert pendant activation for ${name} at ${addr}. This is a recorded message. Keyholder ${details?.keyholder?.name ?? "the keyholder"} has been notified. ${line}`.trim();
  }
  if (source === "alarm") {
    return `This is an alarm company. We received a medical alarm activation at ${addr} for ${name}. ${line} ${details?.access?.kind === "key safe" ? `The alarm account holds the code ${details.access.code}.` : ""}`.replace(/\s+/g, " ").trim();
  }
  if (source === "careHome") {
    const what = COMPLAINT[truth.kind]?.(c, truth) ?? "They are not well.";
    return `This is ${who?.name ?? "the nurse"}, a nurse at ${place}, ${addr}. I'm with ${name}. ${what} ${line}`.replace(/\s+/g, " ").trim();
  }
  if (source === "clinic") {
    const what = COMPLAINT[truth.kind]?.(c, truth) ?? "They are not well.";
    return `This is ${who?.name ?? "reception"}, at reception at ${place}, ${addr}. ${name} is waiting in the room. ${what} ${line}`.replace(/\s+/g, " ").trim();
  }
  return "";
}

/** What the source says when asked what happened, from its own slice of the call. */
export function sourceWhat(source, truth, c) {
  if (source === "pendant") return "The pendant record only says it was activated. It does not say what happened.";
  if (source === "alarm") return "The alarm company script only says a medical alarm was activated. There is no one on scene to check.";
  if (source === "careHome" || source === "clinic") return COMPLAINT[truth.kind]?.(c, truth) ?? "They are not well.";
  return "";
}

/** What a source says when asked something outside what it could know. */
export function sourceDoubt(source, intent = "") {
  if (source === "pendant") return "The pendant cannot answer that. There is no voice on the line.";
  if (source === "alarm") return "The account script does not cover that. We only have the alarm account and the access details.";
  if (source === "careHome") return "I don't know about that from here. I can tell you what is on their chart and what I can see.";
  if (source === "clinic") return intent === "history" || intent === "meds" || intent === "allergies"
    ? "That is not on the reception screen. I can see the patient, but not their record."
    : "I don't know that from reception.";
  return "I don't know.";
}

/** The short line a source uses to describe itself. */
export function sourceRelation(source) {
  if (source === "pendant") return "This is a pendant activation. There is no one on the line.";
  if (source === "alarm") return "I'm with the alarm company. The account holder is the patient.";
  if (source === "careHome") return "I'm the nurse looking after them here.";
  if (source === "clinic") return "I'm on reception. The patient is waiting in the room.";
  return "";
}

/** Player-facing source text for the fact guard. */
export const SOURCE_LINES = Object.freeze([
  "Medical alert pendant activation. This is a recorded message.",
  "This is an alarm company. We received a medical alarm activation.",
  "The account script does not cover that. We only have the alarm account and the access details.",
  "I don't know about that from here. I can tell you what is on their chart and what I can see.",
  "That is not on the reception screen. I can see the patient, but not their record.",
  "The front door is locked. Ring the night bell.",
]);
