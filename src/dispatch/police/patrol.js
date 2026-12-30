// patrol.js: the police calls that come in besides medical calls, and what the officers find at
// them. attachPatrol(dispatch, opts) rings a call, files the caller's answers as the incident's
// own reported fields, opens the incident, and once a patrol unit has been on scene a short while
// files the outcome on the record, says it on the radio and closes the incident.
//
// Nothing here reads a patient: a police call has none (the ring's truth says patients: 0, and the
// caller module ignores a ring whose truth carries `police`). Missing-person searches and crowds
// are left to missing.js and crowd.js; officer-initiated stops and pursuits to their own files.
//
// attachPatrol(dispatch, { rng, pace, firstAtS, saved }) ->
//   { spawn(t, type, at), step(t), status(incidentId), save(), dispose() }
//   pace multiplies the real call rate of a city this size [G]; firstAtS is when the first
//   generated call rings.
import { INCIDENT_TYPES } from "../core/types.js";
import { census } from "../generate/places.js";
import { daytimeAt, occupiedAt } from "../generate/clock.js";
import { NAME_POOL } from "../../names.js";
import { PATROL_CALLS, PATROL_CALL_TYPES, PATROL_STREAM_TYPES, callFields } from "./patrolTypes.js";

// [G] Police calls for each medical call the city takes, and the cap on open generated ones.
export const PATROL_PER_MEDICAL = 1.5;
export const MAX_OPEN = 8;

// [G] About 120 EMS calls per 1,000 residents a year (NEMSIS), the same figure generate/calls.js
// uses; police calls are counted as a multiple of that rate so the two streams follow the hour.
const CALLS_PER_RESIDENT_YEAR = 0.12;
const HOURS_PER_YEAR = 8760;

/** Police calls an hour the whole city produces at this hour of the day, at pace 1. */
export function patrolCallsPerHour(map, hour) {
  const residents = census(map).districts.reduce((a, d) => a + d.residents, 0);
  const volume = [0.75, 0.66, 0.6, 0.52, 0.5, 0.54, 0.66, 0.85, 1.05, 1.2, 1.3, 1.34,
    1.36, 1.33, 1.3, 1.3, 1.32, 1.34, 1.3, 1.23, 1.15, 1.07, 0.97, 0.86];
  const h = ((hour % 24) + 24) % 24, i = Math.floor(h), f = h - i;
  const at = volume[i] * (1 - f) + volume[(i + 1) % 24] * f;
  return (residents * CALLS_PER_RESIDENT_YEAR / HOURS_PER_YEAR) * at * PATROL_PER_MEDICAL;
}

// [G] Seconds from the officer saying "on scene" to the outcome being filed, by call type.
export const OUTCOME_S = {
  welfareCheck: [30, 60], suspicious: [40, 80], noise: [35, 70], domestic: [60, 120],
  alarm: [35, 70], theft: [50, 100], publicAssist: [30, 60],
};
const OUTCOME_DEFAULT_S = [40, 80];

const pick = (items, weightOf, rng) => {
  const weights = items.map(weightOf);
  let roll = rng() * weights.reduce((a, b) => a + b, 0);
  if (!(roll > 0)) return null;
  for (let i = 0; i < items.length; i++) {
    roll -= weights[i];
    if (roll <= 0 && weights[i] > 0) return items[i];
  }
  return items[items.length - 1];
};

const wrap = (h) => ((h % 24) + 24) % 24;
const inHours = (hour, from, to) => {
  const h = wrap(hour);
  return from <= to ? h >= from && h < to : h >= from || h < to;
};
const hourWeight = (row, hour) => row.hours.find(([a, b]) => inHours(hour, a, b))?.[2] ?? 1;

const nearestCache = new WeakMap();
/** The building nearest a road node, for a call that happens in the street. Kept per node and per
 * map: looking one up scans every building, and a call picks one spot, not every spot on the road. */
function nearestBuilding(map, nodeId) {
  let near = nearestCache.get(map);
  if (!near) {
    const nodes = new Map(map.nodes.map((n) => [n.id, n]));
    const list = map.buildings.filter((b) => b.pos || nodes.has(b.node)).map((b) => ({ id: b.id, p: b.pos ?? nodes.get(b.node) }));
    const memo = new Map();
    near = (id) => {
      if (memo.has(id)) return memo.get(id);
      const n = nodes.get(id);
      let best = null, bd = Infinity;
      if (n) for (const b of list) {
        const d = Math.hypot(b.p.x - n.x, b.p.y - n.y);
        if (d < bd) { bd = d; best = b; }
      }
      const out = best?.id ?? null;
      memo.set(id, out);
      return out;
    };
    nearestCache.set(map, near);
  }
  return near(nodeId);
}

/** A spot's building: its own address, or the nearest one for a call in the street. */
function addressOf(map, spot) {
  return spot.at ?? (spot.node ? nearestBuilding(map, spot.node) : null);
}

/**
 * One police call drawn from the city: the district by how many people are there this hour, the
 * type by its weight and the hour, the place tag by how full it is, the spot by size. A type given
 * picks that type. busy: building ids already on an open call. Returns
 * { type, tag, address, district, hour } or null.
 */
export function drawPatrolCall(map, rng, { hour = 12, busy = new Set(), type = null } = {}) {
  const city = census(map);
  const present = (d) => d.residents * (1 + (d.daytime - 1) * daytimeAt(hour));
  const district = pick(city.districts, present, rng);
  if (!district) return null;
  // Buildings on another open call are skipped up front; a street spot's nearest building is only
  // looked up when that spot is picked.
  const spotsIn = (tag) => city.at(district.id, tag).filter((s) => (s.at ? !busy.has(s.at) : true));
  const rows = PATROL_STREAM_TYPES
    .filter((key) => !type || key === type)
    .map((key) => ({ key, row: PATROL_CALLS[key], tags: PATROL_CALLS[key].places.filter((t) => spotsIn(t).length) }))
    .filter((r) => r.tags.length);
  const chosen = pick(rows, (r) => r.row.weight * hourWeight(r.row, hour), rng);
  if (!chosen) return null;
  const sizeOf = (tag) => spotsIn(tag).reduce((a, s) => a + s.size, 0);
  const tag = pick(chosen.tags, (t) => Math.sqrt(sizeOf(t)) * occupiedAt(t, hour), rng);
  const spot = pick(spotsIn(tag), (s) => s.size, rng);
  if (!spot) return null;
  const at = addressOf(map, spot);
  if (!at || busy.has(at)) return null;
  return {
    type: chosen.key, tag, address: at,
    district: { id: district.id, name: district.name }, hour,
  };
}

/**
 * attachPatrol: the police call stream and the outcomes of the calls it rings.
 * opts: rng, pace (call rate multiplier [G], default 1.5), firstAtS, saved.
 */
export function attachPatrol(dispatch, { rng = Math.random, pace = 1.5, firstAtS = 45, saved = null } = {}) {
  const map = dispatch.map;
  const state = new Map(); // incident id -> what the patrol module knows about that call
  let now = dispatch.time;
  let nextAt = saved?.nextAt ?? null;

  const between = ([a, b]) => a + rng() * (b - a);
  const open = () => dispatch.incidents({ open: true });
  const openPolice = () => open().filter((i) => i.calls.some((c) => dispatch.truth(c)?.police)).length;

  /** Ring one police call now and open its incident. Returns the incident id, or null. */
  function spawn(t, type = null, at = null) {
    const hour = dispatch.hourAt(t);
    let draw;
    if (at != null) {
      if (!type || !PATROL_STREAM_TYPES.includes(type) || !dispatch.placeOf(at)) return null;
      draw = { type, tag: "street", address: at, hour };
    } else {
      const busy = new Set(open().map((i) => i.address).filter(Boolean));
      draw = drawPatrolCall(map, rng, { hour, busy, type });
    }
    if (!draw) return null;
    const row = PATROL_CALLS[draw.type], typeDef = INCIDENT_TYPES[draw.type];
    if (!row || !typeDef) return null;
    const { truth, fields } = callFields(draw.type, rng);
    const place = dispatch.placeOf(draw.address);
    if (!place) return null;
    // The phone ping lands within about 80 m of the address [G]; the caller reads calm.
    const acc = 15 + Math.round(rng() * 65), ang = rng() * Math.PI * 2;
    const callerName = NAME_POOL[Math.min(NAME_POOL.length - 1, Math.floor(rng() * NAME_POOL.length))].name;
    const situation = {
      at: draw.address, type: draw.type, priority: typeDef.priority, patients: 0,
      nature: "police", place: draw.tag, hour,
      caller: { name: callerName, relation: "caller", phone: `555-01${String(Math.floor(rng() * 100)).padStart(2, "0")}`, persona: "calm", location: "exact" },
      ali: { x: place.x + Math.cos(ang) * acc, y: place.y + Math.sin(ang) * acc, accuracyM: acc },
      // The facts behind the call, for the modules that run it. Never shown on a dispatcher screen.
      police: { type: draw.type, truth, fields },
    };
    const callId = dispatch.ring(situation, { t });
    dispatch.heard(callId, { address: draw.address, ...fields }, t);
    const incident = dispatch.create(callId, { type: draw.type, priority: typeDef.priority, patients: 0 }, t);
    dispatch.hangUp(callId, "dispatcher", t);
    state.set(incident, {
      incident, type: draw.type, address: draw.address, truth, unit: null, dueAt: null,
      resolved: false, outcome: null, disposition: null,
    });
    return incident;
  }

  // A patrol unit on scene starts the clock on the outcome, from the time of the status change.
  const off = dispatch.on("unit.status", (e) => {
    const { id, status } = e.fact;
    if (status !== "onscene") return;
    const view = dispatch.unit(id);
    if (!view || view.agency !== "police" || !view.incident) return;
    const s = state.get(view.incident);
    if (!s || s.resolved || s.dueAt != null || !PATROL_CALL_TYPES.includes(s.type)) return;
    const inc = dispatch.incidentById(s.incident);
    if (!inc || inc.disposition) return;
    s.unit = id;
    s.dueAt = (e.t ?? dispatch.time) + between(OUTCOME_S[s.type] ?? OUTCOME_DEFAULT_S);
  });

  function resolve(s, t) {
    const inc = dispatch.incidentById(s.incident);
    const officerOn = inc && inc.units.some((u) => { const v = dispatch.unit(u); return v?.agency === "police" && v.incident === s.incident; });
    if (!inc || inc.disposition || !officerOn) { s.dueAt = null; return; }
    const out = PATROL_CALLS[s.type].outcomes[s.truth.kind];
    if (!out) { s.resolved = true; return; }
    s.resolved = true; s.outcome = out.text; s.disposition = out.disposition;
    dispatch.report(s.incident, { outcome: out.text }, { from: s.unit, t });
    dispatch.radio({ from: s.unit, kind: "report", incident: s.incident, text: out.radio }, t);
    dispatch.close(s.incident, out.disposition, t);
  }

  const waitS = (ratePerHour) => {
    const u = Math.min(1 - 1e-9, Math.max(1e-9, rng()));
    return ratePerHour > 0 ? Math.max(5, -(Math.log(1 - u) * 3600) / ratePerHour) : 600;
  };

  function step(t) {
    now = Math.max(now, t);
    for (const s of state.values()) {
      if (!s.resolved && s.dueAt != null && s.dueAt <= now) resolve(s, now);
    }
    if (nextAt == null) nextAt = now + firstAtS;
    let guard = 0;
    while (now >= nextAt && guard++ < 10000) {
      if (openPolice() < MAX_OPEN) spawn(nextAt);
      nextAt += waitS(patrolCallsPerHour(map, dispatch.hourAt(nextAt)) * pace);
    }
  }

  /** What the patrol module knows about an incident: { type, unit, dueAt, resolved, outcome, disposition } or null. */
  function status(incidentId) {
    const s = state.get(incidentId);
    if (!s) return null;
    return { incident: s.incident, type: s.type, address: s.address, unit: s.unit, dueAt: s.dueAt, resolved: s.resolved, outcome: s.outcome, disposition: s.disposition };
  }

  if (saved) for (const s of saved.calls) state.set(s.incident, structuredClone(s));
  const save = () => structuredClone({ nextAt, calls: [...state.values()] });

  return { spawn, step, status, save, dispose() { off(); state.clear(); } };
}
