// order.js: who is transported first, where each casualty goes, and which staged ambulance takes
// them. Pure functions over plain casualty and hospital rows; no DOM, no engine, no patient state.
//
// Loading order follows START triage tags: Immediate, then Delayed, then Minor, then Expectant.
// Expectant casualties and casualties not yet tagged are never loaded while a tagged, transportable
// casualty waits. Within one tag the longest waiting (earliest tag time) goes first, then id.
import { TAGS, isTag, UNTAGGED_RANK } from "./triage.js";

/** [G] Casualties one hospital takes in a mass casualty plan before it counts as over capacity. */
export const DEFAULT_HOSPITAL_CAPACITY = 4;

const labelOf = (c) => c.label || c.name || c.id;
const rankOf = (c) => (isTag(c.tag) ? TAGS[c.tag].rank : UNTAGGED_RANK);
const waitStart = (c) => (Number.isFinite(c.taggedAt) ? c.taggedAt : Number.POSITIVE_INFINITY);

/** Sort order for casualties waiting: START tag, then longest wait, then id. */
export function compareCasualties(a, b) {
  const d = rankOf(a) - rankOf(b);
  if (d) return d;
  const wa = waitStart(a), wb = waitStart(b);
  if (wa !== wb) return wa < wb ? -1 : 1;
  return String(a.id).localeCompare(String(b.id));
}

const reasonOf = (c) => {
  if (!isTag(c.tag)) return "not tagged yet";
  if (!TAGS[c.tag].transportable) return "expectant";
  if (c.unit) return "already aboard";
  return null;
};

/**
 * Every casualty not yet delivered, in loading order, with whether they can be loaded now.
 * now (optional): report how long each has waited since being tagged.
 */
export function transportOrder(casualties = [], { now = null } = {}) {
  return casualties
    .filter((c) => !c.delivered)
    .sort(compareCasualties)
    .map((c) => {
      const tagged = isTag(c.tag);
      const reason = reasonOf(c);
      const waitS = now != null && Number.isFinite(c.taggedAt) ? Math.max(0, now - c.taggedAt) : null;
      return { id: c.id, label: labelOf(c), tag: tagged ? c.tag : null, rank: rankOf(c), transportable: reason === null,
        aboard: !!c.unit, waitS, reason };
    });
}

/** The casualty to load next: the first in order who is tagged, transportable and not aboard. */
export function nextToLoad(casualties = []) {
  return transportOrder(casualties).find((e) => e.transportable) ?? null;
}

const isPsych = (h) => h.kind === "psychiatric" || !!h.designations?.psychiatric;
const pediatricOnly = (h) => !!h.designations?.pediatricOnly;

/**
 * Hospitals that can take this casualty: not psychiatric, and a children's hospital only for a
 * child. With a capability need (trauma, burn, cardiac, stroke...), the hospitals that hold it
 * when there are any; otherwise every eligible hospital.
 */
export function eligibleHospitals(hospitals = [], { child = false, need = null } = {}) {
  const base = hospitals.filter((h) => !isPsych(h) && (child || !pediatricOnly(h)));
  if (!need) return base;
  const capable = base.filter((h) => (h.capabilities ?? []).includes(need));
  return capable.length ? capable : base;
}

function cmpKey(a, b) {
  for (let i = 0; i < a.length; i++) {
    if (a[i] < b[i]) return -1;
    if (a[i] > b[i]) return 1;
  }
  return 0;
}

/**
 * Where each outbound casualty goes, in loading order, to spread the load over the hospitals.
 * outbound: [{ id, tag, need, child }] in transport order (need: a hospital capability, optional).
 * hospitals: [{ id, name, capabilities, designations, etaS }].
 * inbound: { hospitalId: count } already bound there and not delivered.
 * capacity: casualties one hospital should take before it is over capacity (number or per-hospital map [G]).
 * Order of choice: holds the capability, under capacity, lowest load, shortest drive, id.
 */
export function planDestinations({ outbound = [], hospitals = [], inbound = {}, capacity = DEFAULT_HOSPITAL_CAPACITY } = {}) {
  const planned = {}, assignments = [], unplaced = [];
  const capOf = (h) => (typeof capacity === "number" ? capacity : capacity?.[h.id] ?? DEFAULT_HOSPITAL_CAPACITY);
  for (const c of outbound) {
    const eligible = eligibleHospitals(hospitals, c);
    if (!eligible.length) { unplaced.push(c.id); continue; }
    const need = c.need ?? null;
    let best = null;
    for (const h of eligible) {
      const load = (inbound[h.id] ?? 0) + (planned[h.id] ?? 0);
      const capable = need && (h.capabilities ?? []).includes(need) ? 0 : 1;
      const room = load < capOf(h) ? 0 : 1;
      const eta = Number.isFinite(h.etaS) ? h.etaS : Number.POSITIVE_INFINITY;
      const key = [capable, room, load, eta, String(h.id)];
      if (!best || cmpKey(key, best.key) < 0) best = { h, key, load, capable: capable === 0 };
    }
    planned[best.h.id] = (planned[best.h.id] ?? 0) + 1;
    assignments.push({ casualtyId: c.id, tag: c.tag ?? null, hospitalId: best.h.id, hospitalName: best.h.name ?? best.h.id,
      need, load: best.load + 1, overCapacity: best.load + 1 > capOf(best.h), capable: best.capable });
  }
  return { assignments, byHospital: planned, unplaced };
}

/**
 * Pair the transport order with the ambulances on scene.
 * casualties: every casualty of the incident. ambulances: [{ id, callsign }] free transport units
 * on scene, in staging order; pass null to plan destinations without naming units.
 * limit: at most this many loads (default: every transportable casualty).
 * Returns { loads, waiting, holding, ready, byHospital, unplaced }. loads[0] is next to load.
 */
export function loadingPlan({ casualties = [], ambulances = [], hospitals = [], inbound = {}, capacity = DEFAULT_HOSPITAL_CAPACITY, limit = Infinity } = {}) {
  const order = transportOrder(casualties);
  const ready = order.filter((e) => e.transportable);
  const holding = order.filter((e) => !e.transportable);
  const byId = new Map(casualties.map((c) => [c.id, c]));
  const room = Number.isFinite(limit) ? Math.max(0, Math.floor(limit)) : ready.length;
  const count = Math.min(ready.length, room, ambulances == null ? ready.length : ambulances.length);
  const toLoad = ready.slice(0, count);
  const outbound = toLoad.map((e) => {
    const c = byId.get(e.id);
    return { id: c.id, tag: c.tag, need: c.need ?? null, child: c.child === true };
  });
  const dest = planDestinations({ outbound, hospitals, inbound, capacity });
  const destOf = new Map(dest.assignments.map((a) => [a.casualtyId, a]));
  const loads = [];
  for (let i = 0; i < toLoad.length; i++) {
    const e = toLoad[i], a = destOf.get(e.id);
    if (!a) continue;
    const cab = ambulances == null ? null : ambulances[i] ?? null;
    loads.push({ order: loads.length + 1, casualtyId: e.id, label: e.label, tag: e.tag, rank: e.rank,
      ambulanceId: cab?.id ?? null, callsign: cab?.callsign ?? null,
      hospitalId: a.hospitalId, hospitalName: a.hospitalName, overCapacity: a.overCapacity, need: a.need });
  }
  const loadedIds = new Set(loads.map((l) => l.casualtyId));
  const waiting = [
    // Transportable casualties left without an ambulance because the staged ones ran out.
    ...(ambulances == null ? [] : ready.slice(count).map((e) => ({ ...e, reason: "no ambulance staged" }))),
    // Paired with an ambulance, but no hospital can take them.
    ...ready.slice(0, count).filter((e) => !loadedIds.has(e.id)).map((e) => ({ ...e, reason: "no hospital can take them" })),
    ...holding,
  ].map((e) => ({ id: e.id, label: e.label, tag: e.tag, reason: e.reason }));
  return { loads, waiting, holding, ready: ready.length, byHospital: dest.byHospital, unplaced: dest.unplaced };
}
