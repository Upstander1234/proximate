// npcLives.js: the small lives model for named civilians and bystanders. Pure rules and data,
// no Babylon, no DOM, no physiology. src/scripts/verifyNpcLives.mjs checks it in Node.
//
// A life is built from a citizen or bystander record that the game already has (a place-person
// role, a building, a call bystander label or id). Each record gets a stable name drawn from the
// shared name pool, a job, a home address, a daily routine with times, one or two relationships
// with other named people, and a personality drawn from a small deck. The same seed and id always
// give the same person, so a civilian is the same on every load.
//
// The routine decides where the person is: at home, on the street, at work or at a shop. A person
// who should be at work is not standing at home. A person home at 3 a.m. is home for a reason
// their record can state (asleep before a shift, retired, home in the evening after a night
// shift). The existing placement code asks whereIs/presentAt/isOnStreet instead of placing
// everybody everywhere.
//
// First-aid knowledge, risk tolerance and trust in each service (EMS, fire, police) are numbers
// on the person. They are read by the existing civilian reaction, family, door, job and fire
// crew rules. Trust in each service is moved by runMemory's service history, so a familiar
// responder is greeted, trusted more and helped sooner, while a service that had a bad run with
// this person gets a cooler reaction. No clinical fact or history is created here.

import { NAME_POOL } from "../../names.js";
import { memoryAttitude, serviceTrust, obeyDelay as memoryObeyDelay, greetingFor } from "./runMemory.js";

export const SERVICES = Object.freeze(["ems", "fire", "police"]);

// [G] A small deck, not a survey. Each trait is 0..1: firstAid is extra knowledge, riskTolerance
// is how near danger they will go, trust is their starting trust in a service, panic is how
// quickly they get frightened, help is how much they lean toward helping, obey is how readily
// they follow an instruction.
export const PERSONALITY_DECK = Object.freeze([
  { id: "steady", title: "steady", firstAid: 0.12, riskTolerance: 0.45, trust: 0.55, panic: 0.45, help: 0.10, obey: 0.70 },
  { id: "helper", title: "helper", firstAid: 0.25, riskTolerance: 0.55, trust: 0.65, panic: 0.40, help: 0.35, obey: 0.80 },
  { id: "bold", title: "bold", firstAid: 0.10, riskTolerance: 0.85, trust: 0.50, panic: 0.35, help: 0.25, obey: 0.60 },
  { id: "cautious", title: "cautious", firstAid: 0.15, riskTolerance: 0.15, trust: 0.45, panic: 0.55, help: -0.10, obey: 0.80 },
  { id: "anxious", title: "anxious", firstAid: 0.08, riskTolerance: 0.25, trust: 0.50, panic: 0.75, help: 0.00, obey: 0.55 },
  { id: "guarded", title: "guarded", firstAid: 0.10, riskTolerance: 0.30, trust: 0.25, panic: 0.50, help: -0.15, obey: 0.35 },
  { id: "kind", title: "kind", firstAid: 0.20, riskTolerance: 0.50, trust: 0.70, panic: 0.40, help: 0.30, obey: 0.85 },
  { id: "impatient", title: "impatient", firstAid: 0.10, riskTolerance: 0.60, trust: 0.35, panic: 0.45, help: 0.15, obey: 0.45 },
]);

// [G] Job deck. `place` is the kind of place they work at; `shift` shapes the routine; firstAid is
// the job's own extra knowledge before the personality is added. "homemaker" keeps a person home
// at any hour so a call bystander can always have a routine that places them at home.
export const JOB_DECK = Object.freeze([
  { id: "nurse", title: "nurse", place: "hospital", shift: "night", firstAid: 0.85 },
  { id: "aide", title: "care aide", place: "hospital", shift: "day", firstAid: 0.45 },
  { id: "paramedic", title: "paramedic", place: "station", shift: "night", firstAid: 0.90 },
  { id: "firefighter", title: "firefighter", place: "station", shift: "night", firstAid: 0.60 },
  { id: "teacher", title: "teacher", place: "school", shift: "day", firstAid: 0.20 },
  { id: "clerk", title: "shop clerk", place: "shop", shift: "day", firstAid: 0.15 },
  { id: "cook", title: "cook", place: "shop", shift: "day", firstAid: 0.10 },
  { id: "barista", title: "barista", place: "shop", shift: "day", firstAid: 0.15 },
  { id: "shopkeeper", title: "shopkeeper", place: "shop", shift: "day", firstAid: 0.10 },
  { id: "driver", title: "driver", place: "any", shift: "day", firstAid: 0.15 },
  { id: "mechanic", title: "mechanic", place: "garage", shift: "day", firstAid: 0.15 },
  { id: "cleaner", title: "cleaner", place: "any", shift: "night", firstAid: 0.10 },
  { id: "office", title: "office worker", place: "office", shift: "day", firstAid: 0.10 },
  { id: "security", title: "security guard", place: "any", shift: "night", firstAid: 0.15 },
  { id: "student", title: "student", place: "school", shift: "student", firstAid: 0.15 },
  { id: "retiree", title: "retired worker", place: "home", shift: "retired", firstAid: 0.10 },
  { id: "caregiver", title: "caregiver", place: "hospital", shift: "night", firstAid: 0.40 },
  { id: "librarian", title: "librarian", place: "school", shift: "day", firstAid: 0.15 },
  { id: "warehouse", title: "warehouse worker", place: "any", shift: "day", firstAid: 0.10 },
  { id: "courier", title: "courier", place: "any", shift: "split", firstAid: 0.12 },
  { id: "dogwalker", title: "dog walker", place: "any", shift: "split", firstAid: 0.12 },
  { id: "homemaker", title: "homemaker", place: "home", shift: "home", firstAid: 0.20 },
]);

const STREETS = Object.freeze([
  "Harbor Boulevard", "Alameda Boulevard", "Central Boulevard", "Vermont Boulevard",
  "Crenshaw Boulevard", "Olympic Boulevard", "Wilshire Boulevard", "Franklin Boulevard",
  "Larch Street", "Beacon Street", "Mercer Street", "Hillside Avenue",
]);

const RELATION_TYPES = Object.freeze(["partner", "roommate", "neighbor", "coworker", "friend", "sibling", "parent", "adult child"]);

const DEFAULT_RECORDS = Object.freeze([
  { id: "citizen:clerk", role: "clerk", label: "clerk" },
  { id: "citizen:resident", role: "resident", label: "resident" },
  { id: "citizen:customer", role: "customer", label: "customer" },
  { id: "citizen:crew", role: "crew", label: "crew" },
  { id: "bystander:neighbor", role: "neighbor", label: "neighbor" },
  { id: "bystander:friend", role: "friend", label: "friend" },
  { id: "bystander:roommate", role: "roommate", label: "roommate" },
  { id: "citizen:passerby", role: "passerby", label: "passerby" },
]);

const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, Number.isFinite(x) ? x : lo));
const normHour = (hour) => ((Number(hour) % 24) + 24) % 24;

function hashText(text) {
  let h = 2166136261 >>> 0;
  for (const ch of String(text)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  return h;
}

/** A deterministic 0..1 generator from text (FNV-1a then mulberry32). */
export function seededRng(text) {
  let a = hashText(text);
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pick = (list, rng) => list[Math.min(list.length - 1, Math.floor(clamp(rng()) * list.length))];
const round2 = (x) => Math.round(x * 100) / 100;

function drawName(rng, avoid = null) {
  for (let i = 0; i < 12; i++) {
    const entry = pick(NAME_POOL, rng);
    const name = entry?.name ?? "Alex Carter";
    if (name !== avoid) return name;
  }
  return "Alex Carter";
}

function drawAddress(rng) {
  const number = 100 + Math.floor(rng() * 900);
  const street = pick(STREETS, rng);
  const unit = rng() < 0.45 ? `, Apt ${1 + Math.floor(rng() * 8)}${"ABCD"[Math.floor(rng() * 4)]}` : "";
  return `${number} ${street}${unit}`;
}

/** The daily routine for one job. Times are local hours, 0..24. */
export function routineFor(job = JOB_DECK[0]) {
  const j = JOB_DECK.find((x) => x.id === job.id) ?? job;
  // Fixed small offset per job title so two jobs do not all start on the same minute. Deterministic.
  const off = round2(((hashText(j.id) % 7) - 3) * 0.05);
  const homeEvening = 22.5;
  if (j.shift === "night") {
    return [
      { from: 0, to: 6, place: "work", activity: "at work" },
      { from: 6, to: 6.5, place: "street", activity: "heading home" },
      { from: 6.5, to: 14, place: "home", activity: "asleep" },
      { from: 14, to: 17, place: "home", activity: "at home" },
      { from: 17, to: 17.75, place: "shop", activity: "running an errand" },
      { from: 17.75, to: 21.5, place: "home", activity: "home in the evening" },
      { from: 21.5, to: 22, place: "street", activity: "leaving for work" },
      { from: 22, to: 24, place: "work", activity: "at work" },
    ];
  }
  if (j.shift === "retired") {
    return [
      { from: 0, to: 6.5, place: "home", activity: "asleep" },
      { from: 6.5, to: 10, place: "home", activity: "at home" },
      { from: 10, to: 10.75, place: "street", activity: "out for a walk" },
      { from: 10.75, to: 11.5, place: "shop", activity: "running an errand" },
      { from: 11.5, to: homeEvening, place: "home", activity: "home in the evening" },
      { from: homeEvening, to: 24, place: "home", activity: "asleep" },
    ];
  }
  if (j.shift === "student") {
    return [
      { from: 0, to: 7, place: "home", activity: "asleep" },
      { from: 7, to: 8, place: "home", activity: "getting ready" },
      { from: 8, to: 8.5, place: "street", activity: "leaving for class" },
      { from: 8.5, to: 15, place: "work", activity: "in class" },
      { from: 15, to: 15.5, place: "street", activity: "heading home" },
      { from: 15.5, to: 22, place: "home", activity: "home in the evening" },
      { from: 22, to: 24, place: "home", activity: "asleep" },
    ];
  }
  if (j.shift === "split") {
    return [
      { from: 0, to: 6.5, place: "home", activity: "asleep" },
      { from: 6.5, to: 7.5, place: "home", activity: "getting ready" },
      { from: 7.5, to: 8.5, place: "street", activity: "leaving for work" },
      { from: 8.5, to: 9.5, place: "work", activity: "at work" },
      { from: 9.5, to: 12, place: "street", activity: "out on the rounds" },
      { from: 12, to: 15, place: "work", activity: "at work" },
      { from: 15, to: 15.5, place: "street", activity: "heading home" },
      { from: 15.5, to: homeEvening, place: "home", activity: "home in the evening" },
      { from: homeEvening, to: 24, place: "home", activity: "asleep" },
    ];
  }
  if (j.shift === "home") {
    return [
      { from: 0, to: 6.5, place: "home", activity: "asleep" },
      { from: 6.5, to: homeEvening, place: "home", activity: "home in the evening" },
      { from: homeEvening, to: 24, place: "home", activity: "asleep" },
    ];
  }
  const leave = round2(7.5 + off), start = round2(8 + off), end = round2(17 + off), back = round2(17.5 + off);
  return [
    { from: 0, to: 6.5, place: "home", activity: "asleep" },
    { from: 6.5, to: leave, place: "home", activity: "getting ready" },
    { from: leave, to: start, place: "street", activity: "leaving for work" },
    { from: start, to: end, place: "work", activity: "at work" },
    { from: end, to: back, place: "street", activity: "heading home" },
    { from: back, to: round2(back + 0.75), place: "shop", activity: "running an errand" },
    { from: round2(back + 0.75), to: homeEvening, place: "home", activity: "home in the evening" },
    { from: homeEvening, to: 24, place: "home", activity: "asleep" },
  ];
}

/** Where one life is at an hour: { place, activity }. */
export function whereIs(life, hour = 12) {
  if (!life?.routine?.length) return { place: "home", activity: "at home" };
  const h = normHour(hour);
  const slot = life.routine.find((s) => h >= s.from && h < s.to) ?? life.routine[life.routine.length - 1];
  return { place: slot.place, activity: slot.activity };
}

/** Why someone is at home at this hour, or null when they are elsewhere. */
export function homeReason(life, hour = 12) {
  if (!life) return null;
  const w = whereIs(life, hour);
  if (w.place !== "home") return null;
  const first = String(life.name ?? "They").split(" ")[0] || "They";
  const job = life.job?.title ?? "job";
  const shift = life.job?.shift === "night" ? " on nights" : life.job?.shift === "retired" ? " and are retired" : "";
  if (w.activity === "asleep") {
    return { code: "asleep", text: `${first} is home at this hour because they are asleep. They work as a ${job}${shift}.` };
  }
  return { code: "home", text: `${first} is home at this hour because their routine has them home (${w.activity}). They work as a ${job}${shift}.` };
}

function pickJob(rng, { workKind = null, mustBeHome = false, mustBeOut = false, hour = 12 } = {}) {
  let list = JOB_DECK;
  if (mustBeOut) {
    const onStreet = JOB_DECK.filter((j) => whereIs({ job: j, routine: routineFor(j) }, hour).place === "street");
    if (onStreet.length) list = onStreet;
  } else if (workKind) {
    const matching = JOB_DECK.filter((j) => j.place === workKind || j.place === "any");
    if (matching.length) list = matching;
  }
  if (mustBeHome) {
    const compatible = list.filter((j) => whereIs({ job: j, routine: routineFor(j) }, hour).place === "home");
    if (compatible.length) list = compatible;
    else {
      const anyHome = JOB_DECK.filter((j) => whereIs({ job: j, routine: routineFor(j) }, hour).place === "home");
      if (anyHome.length) list = anyHome;
    }
  }
  return pick(list, rng);
}

function makeBaseLife(record, seed, hour) {
  const id = String(record.id ?? "citizen");
  const rng = seededRng(`${seed}|${id}`);
  const name = String(record.name ?? "").trim() || drawName(rng);
  const role = record.role ?? record.label ?? "citizen";
  const label = record.label ?? null;
  const job = record.job ? JOB_DECK.find((j) => j.id === record.job) ?? JOB_DECK[0]
    : pickJob(rng, { workKind: record.workKind ?? null, mustBeHome: !!record.mustBeHome,
      mustBeOut: !!record.mustBeOut || role === "passerby", hour });
  const personality = pick(PERSONALITY_DECK, rng);
  const routine = routineFor(job);
  const home = {
    building: record.homeBuilding ?? `home-${hashText(`${seed}|${id}|home`) % 9000 + 1000}`,
    address: record.address ?? drawAddress(rng),
  };
  const serviceBias = { ems: (rng() - 0.5) * 0.3, fire: (rng() - 0.5) * 0.3, police: (rng() - 0.5) * 0.4 };
  const trust = {};
  for (const s of SERVICES) trust[s] = clamp(personality.trust + serviceBias[s] + (record.trust?.[s] ?? 0));
  const related = Array.isArray(record.related) ? record.related.filter((r) => r && r.name).map((r) => ({ id: r.id ?? `related:${r.name}`, name: r.name, relation: r.relation ?? "contact" })) : [];
  return {
    id, name, role, label,
    job: { id: job.id, title: job.title, place: job.place, shift: job.shift },
    workplace: record.workplace ?? (job.place === "any" ? null : job.place),
    home,
    routine,
    personality: personality.id,
    personalityTitle: personality.title,
    firstAid: clamp((job.firstAid ?? 0.1) + personality.firstAid * 0.25 + (record.firstAid ?? 0)),
    riskTolerance: clamp(personality.riskTolerance + (record.riskTolerance ?? 0)),
    trust,
    related,
    relationships: [],
  };
}

function addRelationships(life, cast, seed) {
  const rng = seededRng(`${seed}|${life.id}|ties`);
  const out = [...(life.related ?? [])].slice(0, 2);
  const others = cast.filter((p) => p.id !== life.id && p.name !== life.name);
  const wantMore = out.length >= 2 ? 0 : Math.max(1 - out.length, rng() < 0.5 ? 2 - out.length : 0);
  const pool = [...others];
  for (let n = 0; n < wantMore && out.length < 2; n++) {
    if (pool.length) {
      const i = Math.floor(rng() * pool.length), other = pool.splice(i, 1)[0];
      out.push({ id: other.id, name: other.name, relation: pick(RELATION_TYPES, rng) });
    } else {
      // No other record in the cast: a named person at the same address or nearby.
      let name = drawName(seededRng(`${seed}|${life.id}|tie|${n}`), life.name);
      if (out.some((r) => r.name === name)) name = drawName(seededRng(`${seed}|${life.id}|tie|alt|${n}`), life.name);
      const rel = pick(RELATION_TYPES, rng);
      out.push({ id: `household:${hashText(`${seed}|${life.id}|${n}`) % 90000 + 10000}`, name, relation: rel });
    }
  }
  if (out.length === 0) {
    const name = drawName(seededRng(`${seed}|${life.id}|tie|only`), life.name);
    out.push({ id: `household:${hashText(`${seed}|${life.id}|only`) % 90000 + 10000}`, name, relation: pick(RELATION_TYPES, rng) });
  }
  life.relationships = out.slice(0, 2);
  delete life.related;
  return life;
}

/** One life from one record, with one or two named relationships. */
export function createLife(record, { seed = 7, hour = 12 } = {}) {
  const life = makeBaseLife(record, seed, hour);
  return addRelationships(life, [life], seed);
}

/** Build lives for a set of existing citizen or bystander records. Deterministic per seed. */
export function createLives({ seed = 7, hour = 12, records = null } = {}) {
  const input = Array.isArray(records) && records.length ? records : DEFAULT_RECORDS;
  const base = input.map((r) => makeBaseLife(r, seed, hour));
  const seen = new Set();
  for (const life of base) {
    if (seen.has(life.id)) continue;
    seen.add(life.id);
    addRelationships(life, base, seed);
  }
  const people = new Map(base.filter((l, i) => base.findIndex((x) => x.id === l.id) === i).map((l) => [l.id, l]));
  return {
    seed,
    hour,
    people,
    list: () => [...people.values()],
    at: (id) => people.get(id) ?? null,
    whereIs: (id, h = hour) => whereIs(people.get(id), h),
    homeReason: (id, h = hour) => homeReason(people.get(id), h),
    traitsFor: (id, record = null) => traitsFor(people.get(id), record),
    presentAt: (id, h, place) => presentAt(people.get(id), h, place),
    isOnStreet: (id, h = hour) => isOnStreet(people.get(id), h),
  };
}

/** True only when this person's routine has them out on the street at this hour. */
export function isOnStreet(life, hour = 12) {
  return !!life && whereIs(life, hour).place === "street";
}

/**
 * Whether a place's people belong in that building at this hour. staff roles are at work,
 * residents are at home and awake, customers are out at a shop or on an errand.
 */
export function presentAt(life, hour = 12, { buildingId = null, role = null } = {}) {
  if (!life) return false;
  const w = whereIs(life, hour);
  if (role === "resident") {
    return w.place === "home" && w.activity !== "asleep"
      && (buildingId == null || !life.home?.building || life.home.building === buildingId);
  }
  if (["clerk", "staff", "triage", "nurse", "crew", "coworker"].includes(role)) {
    return w.place === "work" && (buildingId == null || !life.workplace || life.workplace === buildingId);
  }
  if (role === "customer") {
    return w.place === "shop" || (w.place === "street" && /errand|shopping/i.test(w.activity));
  }
  return w.place === "street";
}

/**
 * The numbers that change choices for one person, with service trust moved by the run memory
 * record. A stranger gets the person's base trust; someone met before is familiar, greets the
 * responder and is quicker to help; a service they had a bad run with is trusted less.
 */
export function traitsFor(life, record = null) {
  if (!life) return null;
  const familiar = !!record?.met;
  const attitude = familiar ? memoryAttitude(record) : "stranger";
  const trust = {};
  for (const s of SERVICES) {
    const base = life.trust?.[s] ?? 0.5;
    const memory = serviceTrust(record, s);
    trust[s] = clamp(base + (memory - 0.5) * 0.7 + (familiar ? 0.06 : 0));
  }
  const friendly = attitude === "friendly";
  return {
    firstAid: clamp((life.firstAid ?? 0.1) + (friendly ? 0.05 : 0)),
    riskTolerance: clamp(life.riskTolerance ?? 0.4),
    trust,
    familiar,
    attitude,
    panic: life.personalityTitle ? (PERSONALITY_DECK.find((p) => p.id === life.personality)?.panic ?? 0.45) : 0.45,
    obey: life.personalityTitle ? (PERSONALITY_DECK.find((p) => p.id === life.personality)?.obey ?? 0.6) : 0.6,
    greeting: familiar ? greetingFor(record, { name: life.name, role: life.role }) : "",
    obeyDelay: familiar ? memoryObeyDelay(record) : 0,
  };
}

/** One service's trust for a person, moved by their run memory record. */
export function trustIn(life, service = "ems", record = null) {
  return traitsFor(life, record)?.trust?.[service] ?? 0.5;
}

/** Player-facing lines this file can produce, for the W073 check. */
export const LIFE_LINES = Object.freeze([
  "I've called 911. I don't know CPR.",
  "I don't know you. I'm not doing that.",
  "They are home at this hour because they are asleep. They work as a nurse on nights.",
]);
