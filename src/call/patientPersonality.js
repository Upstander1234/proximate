// patientPersonality.js: six patient personalities that change how a patient answers, follows
// instructions and shows pain. Pure rules, no Babylon, no DOM, no physiology. Wording is short,
// plain and has no em dash. Existing protocols still decide every clinical step; this only changes
// how the person takes part.
import { mulberry32 } from "../mapGraph.js";
import { orientationAnswer } from "../sim3d/call/refusalForm.js";

const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, Number.isFinite(v) ? v : lo));
const hashText = (text) => {
  let h = 2166136261 >>> 0;
  for (const ch of String(text)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  return h;
};

export const PATIENT_ARCHETYPES = Object.freeze({
  stoic: {
    id: "stoic", label: "stoic", talk: 0.2, cooperation: 0.92, pain: 0.15, awareness: 0.95,
    answer: "It's not that bad.",
    painLine: "clenches their jaw and says nothing.",
    openOk: "opens their mouth without a word.",
    openHard: "opens their mouth after a short pause.",
    tabletsOk: "takes them without a word.",
    tabletsHard: "takes them slowly, jaw set.",
    orientation: "normal",
  },
  frightened: {
    id: "frightened", label: "frightened", talk: 0.55, cooperation: 0.65, pain: 0.9, awareness: 0.8,
    answer: "Please, I'm scared.",
    painLine: "gasps and grips your arm.",
    openOk: "opens their mouth, watching your hands.",
    openHard: "opens their mouth, then stops and asks if it will hurt.",
    tabletsOk: "takes them quickly and holds your sleeve.",
    tabletsHard: "takes them, then asks if that was enough.",
    orientation: "frightened",
  },
  angry: {
    id: "angry", label: "angry", talk: 0.45, cooperation: 0.35, pain: 0.7, awareness: 0.85,
    answer: "What?",
    painLine: "swears under their breath and pulls away.",
    openOk: "opens their mouth with a sigh.",
    openHard: "stares back and keeps their mouth shut for a moment.",
    tabletsOk: "snatches them and takes them.",
    tabletsHard: "turns their face away before taking them.",
    orientation: "angry",
  },
  confused: {
    id: "confused", label: "confused", talk: 0.5, cooperation: 0.45, pain: 0.55, awareness: 0.35,
    answer: "I think...",
    painLine: "moans and looks around the room.",
    openOk: "opens their mouth, unsure what you want.",
    openHard: "frowns and asks what you mean.",
    tabletsOk: "takes them slowly and looks at your face.",
    tabletsHard: "holds them in their hand and looks confused.",
    orientation: "confused",
  },
  chatty: {
    id: "chatty", label: "chatty", talk: 0.95, cooperation: 0.8, pain: 0.6, awareness: 0.9,
    answer: "I can tell you more.",
    painLine: "talks faster and winces between words.",
    openOk: "opens their mouth and keeps talking.",
    openHard: "keeps talking before opening their mouth.",
    tabletsOk: "takes them and keeps talking.",
    tabletsHard: "takes them mid-sentence, still talking.",
    orientation: "chatty",
  },
  withdrawn: {
    id: "withdrawn", label: "withdrawn", talk: 0.15, cooperation: 0.45, pain: 0.35, awareness: 0.6,
    answer: "",
    painLine: "turns away and stays quiet.",
    openOk: "slowly opens their mouth.",
    openHard: "turns their head away and waits.",
    tabletsOk: "takes them slowly, eyes down.",
    tabletsHard: "keeps their lips closed and looks away.",
    orientation: "withdrawn",
  },
});

export const PATIENT_ARCHETYPE_IDS = Object.freeze(Object.keys(PATIENT_ARCHETYPES));
const WEIGHT = Object.freeze({ stoic: 18, frightened: 20, angry: 14, confused: 16, chatty: 16, withdrawn: 16 });

/** Draw one personality from a seeded stream. */
export function drawPatientArchetype(rng = Math.random) {
  const total = PATIENT_ARCHETYPE_IDS.reduce((s, id) => s + WEIGHT[id], 0);
  let roll = clamp(rng()) * total;
  for (const id of PATIENT_ARCHETYPE_IDS) {
    roll -= WEIGHT[id];
    if (roll <= 0) return id;
  }
  return "frightened";
}

/** The same scenario and seed always produce the same patient personality. */
export function patientArchetypeFor(key = "call", seed = 0) {
  return drawPatientArchetype(mulberry32(hashText(`${seed}:${key}:patient`)));
}

export function patientPersonality(archetype) {
  if (archetype && typeof archetype === "object" && PANTRY_ID(archetype.id)) return archetype;
  return PATIENT_ARCHETYPES[archetype] ?? PATIENT_ARCHETYPES.frightened;
}
function PANTRY_ID(id) { return typeof id === "string" && id in PATIENT_ARCHETYPES; }

function shapeBody(body, style, pain) {
  const id = style.id;
  if (id === "stoic") {
    if (pain) return "I can take it.";
    return body.replace(/!+/g, ".").replace(/\s+please\b/gi, "").trim() || "It's fine.";
  }
  if (id === "frightened") {
    return /scared|please/i.test(body) ? body : `${body} Please, I'm scared.`;
  }
  if (id === "angry") {
    return /^what\?/i.test(body) ? body : `What? ${body} Just get on with it.`;
  }
  if (id === "confused") {
    return body ? `I think... ${body} That's right, isn't it?` : "I don't know. Where am I?";
  }
  if (id === "chatty") {
    return `${body} I can tell you more. I was just saying to my neighbor, this sort of thing always happens at once.`;
  }
  if (id === "withdrawn") {
    const first = body.split(/(?<=[.!?])\s+/)[0] || body;
    if (!first) return "I don't know.";
    return first === body ? `... ${body}` : first;
  }
  return body;
}

/** Shape one patient answer line for the personality. Other lines pass through unchanged. */
export function shapePatientAnswer(say, archetype, { pain = false } = {}) {
  const style = patientPersonality(archetype);
  const text = String(say ?? "");
  if (!text.startsWith("PATIENT:")) return text;
  const prefix = "PATIENT:";
  const rest = text.slice(prefix.length).trimStart();
  const quoted = rest.length >= 2 && rest.startsWith("\"") && rest.endsWith("\"");
  const body = quoted ? rest.slice(1, -1) : rest;
  const next = shapeBody(body, style, pain);
  return `${prefix} ${quoted ? `"${next}"` : next}`;
}

/**
 * How easily the patient takes part in a hand action. `ok` is easy cooperation; when false the
 * action still happens, but with visible reluctance or a short delay. No action is blocked here.
 */
export function patientCooperation(archetype, { action = "instruction", reassured = 0, pain = false } = {}) {
  const style = patientPersonality(archetype);
  const threshold = action === "tablets" ? 0.55 : action === "still" ? 0.45 : 0.5;
  const score = clamp(style.cooperation + clamp(reassured) * 0.25 - (pain ? style.pain * 0.15 : 0));
  const ok = score >= threshold;
  const line = action === "open" ? (ok ? style.openOk : style.openHard)
    : action === "tablets" ? (ok ? style.tabletsOk : style.tabletsHard)
    : action === "chew" ? (ok ? "chews them as asked." : "chews them slowly, with a look.")
    : action === "still" ? (ok ? "stays still as asked." : "shifts a little before staying still.")
    : (ok ? "does as asked." : "does it, but not easily.");
  return { ok, score: Math.round(score * 100) / 100, line };
}

/** Orientation answers in the patient's own voice and level of awareness. */
export function patientOrientationAnswer(id, facts = {}, archetype) {
  const style = patientPersonality(archetype);
  const base = orientationAnswer(id, facts);
  if (!base) return base;
  const inner = base.replace(/^"|"$/g, "");
  if (style.id === "stoic") return base;
  if (style.id === "confused") {
    if (id === "place") return "\"Is this the hospital?\"";
    if (id === "time") return "\"I don't know... is it Monday?\"";
    if (id === "event") return "\"I don't remember. What happened?\"";
    return `"I'm... I think I'm ${inner.replace(/^It's\s+/i, "").replace(/\.$/, "")}?"`;
  }
  if (style.id === "withdrawn") {
    if (id === "person") return base;
    return "\"I don't know.\"";
  }
  if (style.id === "frightened") return `"${inner} Please, am I okay?"`;
  if (style.id === "angry") return `"What? ${inner} Just get me out of here."`;
  if (style.id === "chatty") return `"${inner} I was just saying to my neighbor, you never know when something like this happens."`;
  return base;
}

/** What a painful moment looks like for this personality. */
export function patientPainBehavior(archetype) {
  return patientPersonality(archetype).painLine;
}

export function patientPainBehaviorLine(archetype, subject = "They") {
  return `${subject} ${patientPainBehavior(archetype)}`;
}
