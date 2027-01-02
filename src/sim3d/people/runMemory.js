// runMemory.js: what people other than the caller remember about the player from one call to the
// next. Partner, ED staff, a patient seen before, and neighbors each keep a small record: how the
// last few calls ended (calm, rough, refusal, save, loss), whether the player listened or brushed
// them off, and at most two details they could know in their own words. It is plain state, kept on
// the call's saved state with the run. Read only through what that person could know: callers pass
// in only what happened in their sight. No Babylon, no DOM.
export const RUN_MEMORY_FIELD = "relationMemory";
export const MEMORY_OUTCOMES = Object.freeze(["calm", "rough", "refusal", "save", "loss", "abandoned"]);
export const MEMORY_SERVICES = Object.freeze(["ems", "fire", "police"]);
// the player's standing with each group, kept beside the per-person trust numbers in the
// same run memory. A group starts neutral at 50 and moves with what the player actually did.
export const REPUTATION_GROUPS = Object.freeze(["patients", "coworkers", "supervisors", "hospitals", "community"]);
export const REPUTATION_START = 50;
export const REPUTATION_LATE_RESPONSE_S = 480; // [G] eight minutes from dispatch to arrival
const OUTCOME_LABEL = {
  calm: "a calm one", rough: "a rough one", refusal: "a refusal", save: "a save", loss: "a loss", abandoned: "an abandoned call",
};
const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
const clampRep = (x) => Math.max(0, Math.min(100, Math.round(x)));

const blank = () => ({ version: 1, people: {}, reputation: {} });
const copy = (v) => JSON.parse(JSON.stringify(v));
const clean = (store) => {
  if (!store || typeof store !== "object" || store.version !== 1 || typeof store.people !== "object" || !store.people) return blank();
  if (!store.reputation || typeof store.reputation !== "object") store.reputation = {};
  for (const g of REPUTATION_GROUPS) if (!Number.isFinite(store.reputation[g])) store.reputation[g] = REPUTATION_START;
  return store;
};

/** The player's reputation with each group, 0..100, neutral at 50. Missing groups start neutral. */
export function reputationOf(store) {
  const s = clean(store);
  return Object.fromEntries(REPUTATION_GROUPS.map((g) => [g, clampRep(s.reputation[g])]));
}

/** Replace saved group values without touching the people records. */
export function seedReputation(store, values) {
  const s = clean(store);
  if (!values || typeof values !== "object") return reputationOf(s);
  for (const g of REPUTATION_GROUPS) if (Number.isFinite(values[g])) s.reputation[g] = clampRep(values[g]);
  return reputationOf(s);
}

/** Add deltas from one call to the player's group reputation. */
export function recordReputation(store, deltas = {}) {
  const s = clean(store);
  for (const g of REPUTATION_GROUPS) if (Number.isFinite(deltas[g])) s.reputation[g] = clampRep(s.reputation[g] + deltas[g]);
  return reputationOf(s);
}

/**
 * What each group's standing does, as signed numbers about neutral. Higher is always the warmer
 * or easier end: patients more open, a coworker backs you up more, a supervisor grades easier,
 * an ED handover is smoother, a bystander is quicker to help. supervisorStrict is the one inverted
 * value, 0..1, so it can be handed straight to supervisorEvaluation as strictness.
 */
export function reputationEffects(store) {
  const r = reputationOf(store);
  const norm = (g) => clamp((r[g] - REPUTATION_START) / 50, -1, 1);
  return {
    patientOpen: norm("patients"),
    coworkerBackup: norm("coworkers"),
    supervisorStrict: clamp(0.5 - norm("supervisors") * 0.4),
    edWarmth: norm("hospitals"),
    bystanderSpeed: norm("community"),
  };
}

/**
 * The deltas one finished call leaves on the five groups, from what is already on its result:
 * a good call, treatment or transport refusals, roughness or an exposure, a death, and a late
 * arrival. Nothing here reads physiology or invents a fact.
 */
export function reputationDeltaForCall(result = {}, rating = null) {
  const deltas = Object.fromEntries(REPUTATION_GROUPS.map((g) => [g, 0]));
  const add = (g, n) => { deltas[g] += n; };
  const grade = rating?.grade ?? null;
  const good = grade ? grade === "A" || grade === "B"
    : !!(result.correct && !result.died && result.handoff && !(result.stuck?.length));
  if (good) { add("patients", 1); add("coworkers", 2); add("supervisors", 2); add("hospitals", 2); add("community", 1); }
  const rough = (result.stuck?.length ?? 0) > 0 || result.rough === true;
  if (rough) { add("patients", -1); add("coworkers", -2); add("supervisors", -3); add("hospitals", -2); add("community", -2); }
  const refused = (result.treatmentRefusals?.length ?? 0) > 0 || result.disposition === "refused";
  if (refused) { add("patients", -2); add("coworkers", -1); add("supervisors", -1); add("community", -1); }
  if (result.abandoned || result.disposition === "abandoned") {
    add("patients", -3); add("coworkers", -2); add("supervisors", -4); add("hospitals", -2); add("community", -2);
  }
  if (result.died) { add("patients", -2); add("coworkers", -1); add("supervisors", -2); add("hospitals", -2); add("community", -1); }
  const response = result.dispatchedAt != null && result.arrivedAt != null ? Math.max(0, result.arrivedAt - result.dispatchedAt) : null;
  const late = result.late === true || (response != null && response > (result.responseTargetS ?? REPUTATION_LATE_RESPONSE_S));
  if (late) { add("patients", -1); add("coworkers", -1); add("supervisors", -3); add("hospitals", -1); add("community", -1); }
  return deltas;
}

/** One player-facing line for the shift debrief and the call review. */
export function reputationLine(store) {
  const r = reputationOf(store);
  return `Reputation: patients ${r.patients}, coworkers ${r.coworkers}, supervisors ${r.supervisors}, hospitals ${r.hospitals}, community ${r.community}.`;
}

/** Plain snapshot for a call result and its shift screens. */
export function reputationSummary(store) {
  return { groups: reputationOf(store), effects: reputationEffects(store), line: reputationLine(store) };
}

export function createRunMemory(initial = null) {
  const state = clean(initial);
  return {
    state,
    about(id) { return readRunMemory(state, id); },
    remember(id, event) { return recordMemory(state, id, event); },
    reset() { state.version = 1; state.people = {}; },
    toJSON() { return copy(state); },
  };
}

/** The small record for one person; a stranger is met 0 with nothing remembered. */
export function readRunMemory(store, id) {
  const s = clean(store), p = s.people[id];
  if (!p) return { id, role: "npc", met: 0, outcomes: [], listened: 0, brushed: 0, details: [], lastAt: null, services: {}, responders: {}, attitude: "stranger" };
  const rec = { ...copy(p), id, services: copy(p.services ?? {}), responders: copy(p.responders ?? {}), attitude: memoryAttitude(p) };
  return rec;
}

export function memoryAttitude(p) {
  if (!p?.met) return "stranger";
  const warm = (p.listened ?? 0) > (p.brushed ?? 0) && (p.outcomes ?? []).some((o) => o === "save" || o === "calm");
  const cool = (p.brushed ?? 0) > (p.listened ?? 0) || (p.outcomes ?? []).at(-1) === "loss" || (p.outcomes ?? []).at(-1) === "rough" || (p.outcomes ?? []).at(-1) === "refusal" || (p.outcomes ?? []).at(-1) === "abandoned";
  if (warm) return "friendly";
  if (cool) return "cool";
  return "familiar";
}

/**
 * Record what happened in one person's sight. event: { outcome, listened, brushed, detail, at, role }.
 * Only the last three outcomes and last two details are kept, and a detail is their own words.
 */
export function recordMemory(store, id, { outcome = null, listened = false, brushed = false, detail = null, at = 0, role = "npc", service = null, responder = null } = {}) {
  const s = clean(store);
  const p = (s.people[id] ??= { role, met: 0, outcomes: [], listened: 0, brushed: 0, details: [], lastAt: null });
  p.role = role || p.role;
  p.met = (p.met ?? 0) + 1;
  p.lastAt = at;
  if (MEMORY_OUTCOMES.includes(outcome)) p.outcomes = [...(p.outcomes ?? []), outcome].slice(-3);
  if (listened) p.listened = (p.listened ?? 0) + 1;
  if (brushed) p.brushed = (p.brushed ?? 0) + 1;
  if (detail) {
    const d = String(detail).trim();
    if (d && !(p.details ?? []).includes(d)) p.details = [...(p.details ?? []), d].slice(-2);
  }
  // Per-service history, so the same person can trust EMS and still be cool with fire or police.
  const svc = MEMORY_SERVICES.includes(service) ? service
    : (role === "fire" ? "fire" : role === "police" ? "police" : "ems");
  p.services ??= {};
  const rec = (p.services[svc] ??= { met: 0, outcomes: [], listened: 0, brushed: 0 });
  rec.met += 1;
  if (MEMORY_OUTCOMES.includes(outcome)) rec.outcomes = [...(rec.outcomes ?? []), outcome].slice(-3);
  if (listened) rec.listened = (rec.listened ?? 0) + 1;
  if (brushed) rec.brushed = (rec.brushed ?? 0) + 1;
  // Who they dealt with: the player or a named partner. Kept with the same record, not a new store.
  if (responder) {
    p.responders ??= {};
    const who = (p.responders[responder] ??= { met: 0, listened: 0, brushed: 0 });
    who.met += 1;
    if (listened) who.listened += 1;
    if (brushed) who.brushed += 1;
  }
  return readRunMemory(s, id);
}

/**
 * Trust in one service, 0..1, from this person's own history. A stranger is neutral (0.5).
 * The overall record's EMS history counts when no per-service record exists, so old saves work.
 */
export function serviceTrust(record, service = "ems") {
  if (!record?.met) return 0.5;
  const svc = MEMORY_SERVICES.includes(service) ? service : "ems";
  const own = record.services?.[svc];
  const use = own && own.met ? own : (svc === "ems" ? { met: record.met, listened: record.listened, brushed: record.brushed, outcomes: record.outcomes } : null);
  if (!use || !use.met) return 0.5;
  let t = 0.5 + 0.18 * (use.listened ?? 0) - 0.22 * (use.brushed ?? 0);
  for (const o of use.outcomes ?? []) {
    t += o === "save" || o === "calm" ? 0.12 : o === "loss" ? -0.22 : o === "abandoned" ? -0.3 : o === "rough" ? -0.16 : o === "refusal" ? -0.14 : 0;
  }
  return Math.max(0, Math.min(1, t));
}

/** True when this person has met the responder before. */
export function familiarResponder(record) {
  return (record?.met ?? 0) > 0;
}

/** How they greet the player on the next meeting, or "" for a stranger. */
export function greetingFor(record, { name = "", role = "npc", warmth = null } = {}) {
  // the player's standing with hospitals moves the ED handoff tone even for a first meeting.
  if (role === "ed" && warmth != null) {
    const w = Math.max(-1, Math.min(1, Number(warmth) || 0));
    if (w >= 0.35) return record?.met ? "Good to see you again. We're ready for your handoff." : "Welcome in. We're ready for your handoff.";
    if (w <= -0.35) return record?.met ? "You again. Keep it short and have your numbers ready." : "Hand over when you're ready.";
  }
  if (!record?.met) return "";
  const a = memoryAttitude(record);
  const last = record.outcomes?.at(-1) ?? null;
  if (a === "friendly") {
    if (role === "partner") return "Good to see you again. Same seat?";
    if (role === "ed") return "Good to see you again. I remember your handoff.";
    if (role === "patient") return "You came back. I remember you were good to me.";
    if (role === "neighbor") return "Good to see you again. Thank you for last time.";
    return "It's you. Good to see you again.";
  }
  if (a === "cool") {
    if (last === "loss") return role === "ed" ? "Back again. Let's be careful with this one." : "Last time was a loss. I remember that.";
    if (last === "refusal") return "You again. Last time I said no, and I meant it.";
    if (last === "abandoned") return "You again. Last time you left before the call was done.";
    if (role === "partner") return "I'm here. Let's just get this done.";
    if (role === "ed") return "You again. Have your numbers ready this time.";
    if (role === "neighbor") return "Oh. It's you.";
    return "You again. I remember how last time went.";
  }
  if (last && OUTCOME_LABEL[last]) return `${name || "You"} again. Last time was ${OUTCOME_LABEL[last]}.`;
  return "You've been here before.";
}

/** Seconds before they do what the player asks: warmer sooner, cooler later. */
export function obeyDelay(record) {
  const a = memoryAttitude(record);
  if (a === "friendly") return 0.3;
  if (a === "cool") return 1.2;
  return 0;
}

/** A record merged into the caller memory shape (people/memory.js) family.js reads. */
export function memoryPast(record) {
  if (!record?.met) return null;
  const a = memoryAttitude(record);
  return {
    met: record.met,
    trust: a === "friendly" ? 0.6 : 0,
    frustration: a === "cool" ? 0.35 : 0,
    attitude: a === "cool" ? "frustrated" : a,
  };
}

/** The outcome a call ended with, from what the call record already knows. */
export function outcomeOf({ died = false, refusal = false, saved = false, rough = false, abandoned = false } = {}) {
  if (abandoned) return "abandoned";
  if (died) return "loss";
  if (refusal) return "refusal";
  if (rough) return "rough";
  if (saved) return "save";
  return "calm";
}
