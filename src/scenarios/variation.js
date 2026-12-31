// variation.js: the same written case, not always the same call.
//
// A case's clinical facts (condition, probes, resolve) are fixed by data/scenarios.js. What a
// 2D scenario never needed to say is the scene around them: where the person with the patient
// is standing, which of the scenario's own history paragraphs they are holding back until
// somebody settles them, and when dispatch passes on the scenario's own update lines. This file
// varies only those, and only where the scenario's text permits it:
//   - bystanderRoom moves the person with the patient between rooms that the scenario's own
//     text leaves open (a roommate "holding a game controller" may be in the living room or the
//     hall). Rows whose text pins the room keep it (od's friend "is in the hallway").
//   - withhold changes which of the scenario's own history paragraphs (SAMPLE, OPQRST) the
//     bystander holds back until reassured (sim3d/call/interview.js). The words are always the
//     scenario's own; only when they come out changes.
//   - dynamic events (dynamicEvents.js): the scenario's `update` lines sent at a seeded time,
//     plus any scene beat it has, so a call has a middle that the 2D call never had in 3D.
// Nothing varies anything clinical. Nothing is invented.
//
// A case code pins one variation: seven characters, "ABC-DEFG" (three for the scenario, three
// for the seed, one check character). encodeCase/decodeCase round-trip every written scenario,
// so a friend can play the exact same variation. It does not pin the patient's name or the
// body's drawn traits, which loadScenario and the engine still draw fresh.
//
// Pure: no DOM, no engine, no protected imports, so node can check it.
import { SCEN } from "../data/scenarios.js";
import { dynamicEvents, UPDATE_GAP_S, DEFAULT_UPDATE_AT } from "./dynamicEvents.js";
import { apartmentProbes, apartmentStaging, pickApartmentPresent } from "../sim3d/call/apartmentCall.js";

// Crockford-style alphabet: no I, L, O or U, so a code read aloud or typed back is not misread.
const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
const SCEN_BITS = 15, SCEN_SLOTS = 1 << SCEN_BITS;   // 32,768 slots: 3 characters

function hash32(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h >>> 0;
}

const charsOf = (value, n) => {
  let v = value, out = "";
  for (let i = 0; i < n; i++) { out = ALPHABET[v % 32] + out; v = Math.floor(v / 32); }
  return out;
};

// Scenario key -> 3-character slot, and back. A hash collision takes the next free slot, so the
// table is built once, in sorted key order, and every written scenario decodes to itself.
const SLOT_OF = new Map(), KEY_OF = new Map();
for (const key of Object.keys(SCEN).filter((k) => k !== "baseline").sort()) {
  let slot = hash32(key) % SCEN_SLOTS;
  while (KEY_OF.has(slot)) slot = (slot + 1) % SCEN_SLOTS;
  SLOT_OF.set(key, slot); KEY_OF.set(slot, key);
}

const checkChar = (body) => {
  let sum = 0;
  for (const ch of body) sum += ALPHABET.indexOf(ch);
  return ALPHABET[(sum * 7 + 11) % 32];
};

/** The case code for a scenario and seed: "ABC-DEFG". Null when the key is not a written scenario. */
export function encodeCase(scenKey, seed = 0) {
  const slot = SLOT_OF.get(scenKey);
  if (slot == null) return null;
  const s = Math.abs(Math.trunc(Number(seed) || 0)) % SCEN_SLOTS;
  const body = charsOf(slot, 3) + charsOf(s, 3);
  return `${body.slice(0, 3)}-${body.slice(3)}${checkChar(body)}`;
}

/** A case code back to { scen, seed, code }, or null when it is not a valid code. */
export function decodeCase(code) {
  const raw = String(code ?? "").toUpperCase().replace(/[^0-9A-Z]/g, "").replace(/O/g, "0").replace(/[IL]/g, "1");
  if (raw.length !== 7) return null;
  const body = raw.slice(0, 6);
  if ([...raw].some((ch) => !ALPHABET.includes(ch))) return null;
  if (checkChar(body) !== raw[6]) return null;
  const val = (s) => [...s].reduce((a, ch) => a * 32 + ALPHABET.indexOf(ch), 0);
  const scen = KEY_OF.get(val(body.slice(0, 3)));
  if (!scen) return null;
  const seed = val(body.slice(3, 6));
  return { scen, seed, code: `${body.slice(0, 3)}-${body.slice(3)}${raw[6]}` };
}

/** The case code in a page address ("?case=ABC-DEFG"), decoded, or null. */
export function caseFromUrl(search) {
  try { return decodeCase(new URLSearchParams(String(search ?? "")).get("case")); }
  catch { return null; }
}

/** Small deterministic random generator (mulberry32), seeded. Returns floats in [0, 1). */
export function seededRandom(seed) {
  let a = (Number(seed) || 0) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pickWeighted(rand, list) {
  const total = list.reduce((sum, v) => sum + (v.weight ?? 1), 0);
  let roll = rand() * total;
  for (const v of list) { roll -= v.weight ?? 1; if (roll < 0) return v; }
  return list[list.length - 1];
}

const STANDARD = { id: "standard", label: "Standard", weight: 1 };

// Where the person with the patient stands, and what they hold back, per scenario. The first
// row of each list is the staging the case already had (sim3d/call/scenario3d.js), so no
// variation removes the default call.
const STANDARD_WITHHOLD = ["sample"];
export const VARIATIONS = {
  od: [
    { id: "hallway", label: "Friend in the hallway", weight: 2, staging: { bystanderRoom: "hall", withhold: STANDARD_WITHHOLD } },
    { id: "guarded", label: "Guarded friend in the hallway", weight: 1, staging: { bystanderRoom: "hall", withhold: ["sample", "opqrst"] } },
  ],
  respArrest: [
    { id: "hall", label: "Family in the hall", weight: 1, staging: { bystanderRoom: "hall" } },
    { id: "living", label: "Family in the living room", weight: 1, staging: { bystanderRoom: "living" } },
    { id: "guarded", label: "Frightened family member in the hall", weight: 1, staging: { bystanderRoom: "hall", withhold: STANDARD_WITHHOLD } },
  ],
  panicAttackHyperventilation: [
    { id: "hall", label: "Roommate in the hall", weight: 1, staging: { bystanderRoom: "hall" } },
    { id: "living", label: "Roommate in the living room", weight: 1, staging: { bystanderRoom: "living" } },
  ],
  benignFaint: [
    { id: "living", label: "Roommate in the living room", weight: 1, staging: { bystanderRoom: "living" } },
    { id: "hall", label: "Roommate in the hall", weight: 1, staging: { bystanderRoom: "hall" } },
  ],
  chronicBackPain: [
    { id: "living", label: "Wife in the living room", weight: 1, staging: { bystanderRoom: "living" } },
    { id: "kitchen", label: "Wife in the kitchen", weight: 1, staging: { bystanderRoom: "kitchen" } },
  ],
  hyperkalemiaMissedDialysis: [
    { id: "living", label: "Son in the living room", weight: 1, staging: { bystanderRoom: "living" } },
    { id: "hall", label: "Son in the hall", weight: 1, staging: { bystanderRoom: "hall" } },
  ],
  hypothyroidSluggish: [
    { id: "living", label: "Daughter in the living room", weight: 1, staging: { bystanderRoom: "living" } },
    { id: "hall", label: "Daughter in the hall", weight: 1, staging: { bystanderRoom: "hall" } },
  ],
  copdExacerbationCall: [
    { id: "living", label: "Wife in the living room", weight: 1, staging: { bystanderRoom: "living" } },
    { id: "hall", label: "Wife in the hall", weight: 1, staging: { bystanderRoom: "hall" } },
  ],
  symptomaticBradycardia: [
    { id: "hall", label: "Home health aide in the hall", weight: 1, staging: { bystanderRoom: "hall" } },
    { id: "living", label: "Home health aide in the living room", weight: 1, staging: { bystanderRoom: "living" } },
  ],
  pleuralEffusionCall: [
    { id: "hall", label: "Daughter in the hall", weight: 1, staging: { bystanderRoom: "hall" } },
    { id: "living", label: "Daughter in the living room", weight: 1, staging: { bystanderRoom: "living" } },
  ],
  deepVeinThrombosis: [
    { id: "hall", label: "Daughter in the hall", weight: 1, staging: { bystanderRoom: "hall" } },
    { id: "living", label: "Daughter in the living room", weight: 1, staging: { bystanderRoom: "living" } },
  ],
  bowelObstruction: [
    { id: "living", label: "Daughter in the living room", weight: 1, staging: { bystanderRoom: "living" } },
    { id: "hall", label: "Daughter in the hall", weight: 1, staging: { bystanderRoom: "hall" } },
  ],
  firstDegreeAVBlock: [
    { id: "living", label: "Home health aide in the living room", weight: 1, staging: { bystanderRoom: "living" } },
    { id: "hall", label: "Home health aide in the hall", weight: 1, staging: { bystanderRoom: "hall" } },
  ],
  covidPneumonia: [
    { id: "living", label: "Son in the living room", weight: 1, staging: { bystanderRoom: "living" } },
    { id: "hall", label: "Son in the hall", weight: 1, staging: { bystanderRoom: "hall" } },
  ],
};

// When the first dispatch update arrives, seconds after the crew reach the patient.
export const UPDATE_MIN_S = 40, UPDATE_MAX_S = 100;

/**
 * One call's variation. `scenKey` is a key into SCEN (an unknown or custom key gets the
 * standard variation and no code). `opts`:
 *   code  a case code (encodeCase) to reproduce that variation; ignored if it names another case
 *   seed  a number to pin the variation without a code
 *   rng   0..1 generator used when neither is given (defaults to Math.random)
 *   varyApartment  vary who is in the flat and what they know on the first apartment call
 * Returns { scen, seed, code, id, label, staging: { bystanderRoom?, withhold?, present? }, events: [ { id, at, fire } ] }.
 */
export function varyCall(scenKey, { code, seed, rng, varyApartment = false } = {}) {
  const S = SCEN[scenKey];
  let decoded = code ? decodeCase(code) : null;
  if (decoded && decoded.scen !== scenKey) decoded = null;
  const sd = decoded ? decoded.seed
    : Number.isFinite(seed) ? Math.abs(Math.trunc(seed)) % SCEN_SLOTS
      : Math.floor((rng ?? Math.random)() * SCEN_SLOTS);
  const rand = seededRandom((sd ^ 0x9e3779b9) >>> 0);
  if (!S) return { scen: scenKey, seed: sd, code: null, id: "standard", label: "Standard", staging: {}, events: [] };
  const variant = pickWeighted(rand, VARIATIONS[scenKey] ?? [STANDARD]);
  const updateAt = UPDATE_MIN_S + Math.floor(rand() * (UPDATE_MAX_S - UPDATE_MIN_S + 1));
  const events = dynamicEvents(scenKey, S, { updateAt });
  const staging = { ...(variant.staging ?? {}) };
  if (scenKey === "od" && varyApartment) staging.present = pickApartmentPresent(rand).id;
  return {
    scen: scenKey, seed: sd, code: encodeCase(scenKey, sd), id: variant.id, label: variant.label,
    staging, events,
  };
}

/**
 * A variation applied to a staging row and a scenario, without changing either: returns new
 * objects. The bystander moves; withheld paragraphs replace the staging's own list; the
 * scenario's event list keeps its scripted events and gains the variation's dynamic ones.
 */
export function applyVariant(staging, S, variant) {
  if (!variant) return { staging, S };
  const next = { ...staging };
  const room = variant.staging?.bystanderRoom;
  if (room && next.bystander) next.bystander = { ...next.bystander, room };
  if (Array.isArray(variant.staging?.withhold)) next.withhold = [...variant.staging.withhold];
  const extra = variant.events ?? [];
  let nextS = extra.length ? { ...S, events: [...(S.events ?? []), ...extra] } : S;
  const present = variant.staging?.present;
  if (present && present !== "friend") {
    const changed = apartmentStaging(next, present);
    Object.assign(next, changed);
    if (present !== "alone") nextS = { ...nextS, probes: apartmentProbes(present, nextS.probes) };
  }
  return { staging: next, S: nextS };
}

export { UPDATE_GAP_S, DEFAULT_UPDATE_AT };
