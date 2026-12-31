// patrolDistricts.js: the city split into police patrol areas (beats), the trust people in each
// beat have in the police, and the patrol shift clock with its handover and summary.
// Plain data and functions over the dispatch core, so a node check can run it and the status board
// can read it. No real department's beats or policy: every number is a game value [G].
//
// attachPatrolShift(dispatch, { saved, stops }) ->
//   { districts, trustOf, addTrust, districtFor, officers, clock, summary, handover, setNote,
//     notes, log, step, save, dispose }
import { census } from "../generate/places.js";
import { regionDistrictAt } from "../../sim3d/world/maps/region.js";
import { POLICE_TYPES } from "./patrolTypes.js";

// [G] One patrol shift is 8 hours. The clock follows the shift's start hour.
export const SHIFT_LENGTH_S = 8 * 3600;
export const TRUST_DEFAULT = 50;
export const TRUST_MIN = 0;
export const TRUST_MAX = 100;
// [G] Trust bands people in a district respond at.
export const TRUST_BANDS = [
  { id: "low", min: 0, max: 34, label: "Low", text: "People here are wary of the police and give little help." },
  { id: "steady", min: 35, max: 64, label: "Steady", text: "People here answer questions and mostly go along." },
  { id: "high", min: 65, max: 100, label: "High", text: "People here know the officers and are ready to help." },
];

const wrap = (h) => ((h % 24) + 24) % 24;
const SHIFT_NAMES = ["Day shift", "Swing shift", "Night shift"];
const labelForIndex = (index) => SHIFT_NAMES[((index % 3) + 3) % 3];

/** The shift name for an hour of the day. */
export function shiftLabel(hour) {
  const h = wrap(hour);
  if (h >= 6 && h < 14) return "Day shift";
  if (h >= 14 && h < 22) return "Swing shift";
  return "Night shift";
}

/** The shift with a given index, for the shift that just ended at a handover. */
export function shiftOfIndex(startHour, index, lengthS = SHIFT_LENGTH_S) {
  const startT = 6 * 3600 + index * lengthS - startHour * 3600;
  return { index, label: labelForIndex(index), startT, endT: startT + lengthS, elapsedS: lengthS, remainingS: 0, startHour: wrap(startHour + startT / 3600) };
}

/** The trust band for a district's trust score (0 to 100). */
export function trustLevel(trust = TRUST_DEFAULT) {
  const n = Math.max(TRUST_MIN, Math.min(TRUST_MAX, Number(trust)));
  return TRUST_BANDS.find((b) => n >= b.min && n <= b.max) ?? TRUST_BANDS[1];
}

/**
 * The city's patrol districts as plain data: one beat per district, with its name, residents and
 * starting trust. Beat numbers stay in the census order, so a saved shift keeps the same beats.
 */
export function createPatrolDistricts(map) {
  const city = census(map);
  return city.districts.map((d, i) => {
    const beat = i + 1;
    return {
      id: d.id, name: d.name, beat, beatName: `Beat ${beat}`, residents: Math.round(d.residents ?? 0),
      trust: TRUST_DEFAULT, contacts: 0, trustLog: [],
    };
  });
}

/** The district a building address sits in, or null. */
export function districtOfPlace(map, addressId) {
  if (!map || addressId == null) return null;
  const b = map.buildings.find((x) => x.id === addressId);
  if (!b) return null;
  const p = b.pos ?? map.nodes.find((n) => n.id === b.node);
  if (!p) return null;
  return regionDistrictAt(p.x, p.y)?.id ?? null;
}

/** The shift clock at sim time t: which shift, its label, and how much time is left. */
export function shiftAt(startHour, t, lengthS = SHIFT_LENGTH_S) {
  // Shifts change at 06:00, 14:00 and 22:00, matching the day, swing and night labels.
  const total = startHour * 3600 + t;
  const index = Math.floor((total - 6 * 3600) / lengthS);
  const startT = 6 * 3600 + index * lengthS - startHour * 3600;
  const elapsedS = Math.max(0, Math.min(lengthS, t - startT));
  const hour = wrap((total % 86400) / 3600);
  return {
    index, label: shiftLabel(hour), startT, endT: startT + lengthS, elapsedS,
    remainingS: Math.max(0, lengthS - elapsedS),
    startHour: wrap(startHour + startT / 3600),
  };
}

/** A clear summary of one shift's work from the incidents it handled. */
export function summarizeShift({ startT, endT, incidents = [], stops = [], starts = null }) {
  const inShift = (i) => (i.times?.created ?? 0) >= startT && (i.times?.created ?? 0) < endT;
  const policeRelated = incidents.filter((i) => POLICE_TYPES.has(i.type) || i.type === "mvc" || (i.units ?? []).some((u) => String(u).startsWith("patrol")));
  const handled = policeRelated.filter(inShift);
  const closed = handled.filter((i) => i.status === "closed" || i.status === "cleared");
  const byOutcome = {};
  for (const i of closed) if (i.disposition) byOutcome[i.disposition] = (byOutcome[i.disposition] ?? 0) + 1;
  const openAtEnd = policeRelated.filter((i) => !(i.status === "closed" || i.status === "cleared"));
  void starts;
  const stopsDone = stops ?? [];
  return {
    created: handled.length, closed: closed.length, stillOpen: openAtEnd.length,
    byOutcome, stops: stopsDone.filter((s) => s.closed).length, stopsOpen: stopsDone.filter((s) => !s.closed).length,
  };
}

/**
 * attachPatrolShift: patrol beats, district trust, the shift clock, the handover at a shift change
 * and a plain summary. stops is a function returning the stop list (trafficStop.js list()).
 */
export function attachPatrolShift(dispatch, { saved = null, stops = () => [] } = {}) {
  const map = dispatch.map;
  const startHour = dispatch.hourAt(0);
  let now = dispatch.time;
  const fresh = () => ({
    districts: createPatrolDistricts(map),
    notes: [],
    carriedNotes: [],
    handover: null,
    summaries: [],
    log: [],
    handoverAt: null,
  });
  const state = saved?.districts ? { ...fresh(), ...structuredClone(saved) } : fresh();
  // A district added to the map since the save gets its own beat at the default trust.
  for (const d of createPatrolDistricts(map)) if (!state.districts.some((x) => x.id === d.id)) state.districts.push(d);
  let lastShift = shiftAt(startHour, now).index;

  const district = (id) => state.districts.find((d) => d.id === id) ?? null;
  const beatOf = (id) => district(id)?.beatName ?? "No beat";
  const logLine = (text, t = now) => {
    const entry = { t, text };
    state.log.push(entry);
    if (state.log.length > 200) state.log.shift();
    dispatch.radio({ from: "dispatch", kind: "info", text }, t);
    return entry;
  };

  /** A district's trust after a change, clamped to 0 to 100. */
  function addTrust(districtId, delta, reason = "Patrol contact", t = now) {
    const d = district(districtId);
    if (!d || !Number.isFinite(delta) || delta === 0) return d?.trust ?? null;
    const before = d.trust;
    d.trust = Math.max(TRUST_MIN, Math.min(TRUST_MAX, Math.round(d.trust + delta)));
    if (d.trust !== before) d.trustLog.push({ t, delta: d.trust - before, reason, trust: d.trust });
    return d.trust;
  }

  /** Officers on duty with their beat for this shift. */
  function officers(t = now) {
    const shift = shiftAt(startHour, t);
    const police = dispatch.units().filter((u) => u.agency === "police");
    return police.map((u, i) => {
      const d = state.districts.length ? state.districts[(i + shift.index) % state.districts.length] : null;
      return {
        id: u.id, callsign: u.callsign, status: u.status, label: u.label, incident: u.incident,
        onDuty: u.status !== "unavailable", beat: d?.beat ?? null, beatName: d?.beatName ?? "No beat",
        districtId: d?.id ?? null, districtName: d?.name ?? "", at: u.at ?? u.home,
      };
    });
  }

  const openCalls = () => dispatch.incidents({ open: true })
    .filter((i) => POLICE_TYPES.has(i.type) || i.type === "mvc")
    .map((i) => ({
      id: i.id, type: i.type, priority: i.priority, status: i.status,
      address: i.address, addressName: i.address ? dispatch.placeOf(i.address)?.name ?? "" : "",
      units: i.units ?? [],
    }));

  /** The shift summary for the shift running at time t, or for the shift given. */
  function summary(t = now, shiftOverride = null) {
    const shift = shiftOverride ?? shiftAt(startHour, t);
    const live = summarizeShift({
      startT: shift.startT, endT: shift.endT,
      incidents: dispatch.incidents(), stops: stops(),
    });
    return {
      label: shift.label, fromT: shift.startT, toT: shift.endT, closedAt: t,
      handled: live.created, closed: live.closed, stillOpen: live.stillOpen, byOutcome: live.byOutcome,
      stops: live.stops, stopsOpen: live.stopsOpen,
      employees: officers(t).filter((o) => o.onDuty).length,
      openCalls: openCalls().length,
      districts: state.districts.map((d) => ({ id: d.id, beatName: d.beatName, name: d.name, trust: d.trust, level: trustLevel(d.trust).label })),
      notes: state.notes.map((n) => n.text).concat(state.carriedNotes.map((n) => n.text)),
    };
  }

  /**
   * Change the shift at t: pass every open call, ongoing stop and note to the next officer and
   * store a plain summary. Returns the handover record.
   */
  function handover(t = now, { stopsList = stops() } = {}) {
    const from = shiftOfIndex(startHour, lastShift);
    const next = shiftOfIndex(startHour, lastShift + 1);
    const pack = {
      at: t, fromShift: from.label, toShift: next.label,
      openCalls: openCalls(),
      ongoingStops: (stopsList ?? []).filter((s) => !s.closed).map((s) => ({
        incident: s.incident, unit: s.unit, kind: s.kind, at: s.at, phase: s.phase, reason: s.reason,
      })),
      notes: [...state.carriedNotes, ...state.notes].map((n) => ({ t: n.t, text: n.text })),
      officers: officers(t).map((o) => ({ id: o.id, callsign: o.callsign, beatName: o.beatName, districtName: o.districtName })),
      districts: state.districts.map((d) => ({ id: d.id, beatName: d.beatName, name: d.name, trust: d.trust, level: trustLevel(d.trust).id })),
    };
    state.handover = pack;
    state.handoverAt = t;
    state.summaries.push(summary(t, from));
    if (state.summaries.length > 12) state.summaries.shift();
    // What the outgoing officer wrote is carried by the next officer.
    state.carriedNotes = [...pack.notes];
    state.notes = [];
    lastShift = next.index;
    logLine(`Shift handover: ${from.label} to ${next.label}. ${pack.openCalls.length} open call${pack.openCalls.length === 1 ? "" : "s"}, ${pack.ongoingStops.length} ongoing stop${pack.ongoingStops.length === 1 ? "" : "s"}, ${pack.notes.length} note${pack.notes.length === 1 ? "" : "s"} passed on.`, t);
    return pack;
  }

  const setNote = (text, t = now) => {
    const clean = String(text ?? "").trim();
    if (!clean) return null;
    if (clean.includes("\u2014")) return null;
    const n = { t, text: clean };
    state.notes.push(n);
    return n;
  };

  function step(t) {
    now = Math.max(now, t);
    const index = shiftAt(startHour, now).index;
    if (index > lastShift) handover(now, { stopsList: stops() });
  }

  const clock = (t = now) => shiftAt(startHour, t);

  if (saved) now = Math.max(now, saved.now ?? now);
  const save = () => structuredClone({ ...state, now });
  const dispose = () => {};

  return {
    get districts() { return state.districts; },
    trustOf: (id) => district(id)?.trust ?? TRUST_DEFAULT,
    addTrust, districtFor: (addressId) => districtOfPlace(map, addressId), beatOf,
    officers, clock, summary, handover, setNote, log: logLine,
    get notes() { return [...state.carriedNotes, ...state.notes]; },
    get handoverPack() { return state.handover; },
    get summaries() { return state.summaries; },
    step, save, dispose,
  };
}
