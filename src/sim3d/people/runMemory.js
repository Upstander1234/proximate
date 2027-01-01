// runMemory.js: what people other than the caller remember about the player from one call to the
// next. Partner, ED staff, a patient seen before, and neighbors each keep a small record: how the
// last few calls ended (calm, rough, refusal, save, loss), whether the player listened or brushed
// them off, and at most two details they could know in their own words. It is plain state, kept on
// the call's saved state with the run. Read only through what that person could know: callers pass
// in only what happened in their sight. No Babylon, no DOM.
export const RUN_MEMORY_FIELD = "relationMemory";
export const MEMORY_OUTCOMES = Object.freeze(["calm", "rough", "refusal", "save", "loss"]);
export const MEMORY_SERVICES = Object.freeze(["ems", "fire", "police"]);
const OUTCOME_LABEL = {
  calm: "a calm one", rough: "a rough one", refusal: "a refusal", save: "a save", loss: "a loss",
};

const blank = () => ({ version: 1, people: {} });
const copy = (v) => JSON.parse(JSON.stringify(v));
const clean = (store) => {
  if (!store || typeof store !== "object" || store.version !== 1 || typeof store.people !== "object" || !store.people) return blank();
  return store;
};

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
  const cool = (p.brushed ?? 0) > (p.listened ?? 0) || (p.outcomes ?? []).at(-1) === "loss" || (p.outcomes ?? []).at(-1) === "rough" || (p.outcomes ?? []).at(-1) === "refusal";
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
    t += o === "save" || o === "calm" ? 0.12 : o === "loss" ? -0.22 : o === "rough" ? -0.16 : o === "refusal" ? -0.14 : 0;
  }
  return Math.max(0, Math.min(1, t));
}

/** True when this person has met the responder before. */
export function familiarResponder(record) {
  return (record?.met ?? 0) > 0;
}

/** How they greet the player on the next meeting, or "" for a stranger. */
export function greetingFor(record, { name = "", role = "npc" } = {}) {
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
export function outcomeOf({ died = false, refusal = false, saved = false, rough = false } = {}) {
  if (died) return "loss";
  if (refusal) return "refusal";
  if (rough) return "rough";
  if (saved) return "save";
  return "calm";
}
