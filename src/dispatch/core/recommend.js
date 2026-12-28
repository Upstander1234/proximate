// recommend.js: which units would suit an incident, and why. It only advises: the dispatcher
// assigns, and may send anything. Not simply the closest: capability, what the city loses and
// what a unit is already doing count. What a call needs is ../generate/needs.js; what sending an
// ambulance costs the rest of town is ../generate/coverage.js.
import { FILLS, NEED_LABELS } from "./types.js";
import { needsFor } from "../generate/needs.js";

// [G] Seconds added to a unit's score.
const OVERQUALIFIED = 120, TURNOUT = 60, LAST_AT_STATION = 30;
// [G] How much a second of lost coverage counts against a second of this patient's wait.
const COVERAGE_WEIGHT = { 1: 0.5, 2: 1.5, 3: 2, 4: 2.5 };
const COVERAGE_SAID_S = 120;          // only a loss worth saying is said
const FIRST_RESPONSE_S = 480;         // [A] NFPA 1710: ALS within 8 minutes
const DIVERT_GAIN_S = 120;            // [G] pulling a unit off a lesser call has to be worth it
const ASSIGNABLE = ["available", "clear"];
const DIVERTABLE = ["assigned", "dispatched", "enroute"];
const AMBULANCE = ["ambALS", "ambBLS"];

/**
 * units: the roster view (dispatch.units()). eta(unit) -> seconds or null.
 *   reported    { field: value } the incident's reports so far
 *   priority    the dispatcher's priority for the incident
 *   priorityOf  (incident id) -> priority, for units already on another call
 *   coverage    (ambulances free) -> Map id -> { costS, worst } (generate/coverage.js)
 * Returns { needs: [{ need, label, wanted, assigned: [unit ids], options: [{ unit, etaS, score,
 * why, fallback? }] }], short: [need], add: [{ need, label, count }], reasons: [text], priority,
 * divert: [{ unit, from, etaS }], mutualAid: [{ kind, need }] }.
 * options are best first and hold only units that can be assigned now.
 */
export function recommend(type, units, { incident, eta, stationName = (id) => id, reported = {}, priority = null, priorityOf = () => null, coverage = null }) {
  const call = needsFor(type, reported);
  const urgency = priority ?? call.priority;
  const wants = { ...call.wants };
  const reasons = [...call.reasons];
  const free = units.filter((u) => !u.incident && ASSIGNABLE.includes(u.status));
  const cost = coverage?.(free.filter((u) => AMBULANCE.includes(u.kind))) ?? new Map();
  const driven = new Map();
  const drive = (u) => (driven.has(u.id) ? driven : driven.set(u.id, eta(u))).get(u.id);
  const arrival = (u) => {
    const s = drive(u);
    return s == null ? null : Math.round(s + (u.status === "available" ? TURNOUT : 0));
  };

  // A priority 1 call with no ambulance near gets the closest engine to start care.
  if (urgency === 1 && wants.als && !wants.engine && !units.some((u) => u.incident === incident)) {
    const soonest = Math.min(...free.filter((u) => AMBULANCE.includes(u.kind)).map((u) => arrival(u) ?? Infinity));
    if (soonest > FIRST_RESPONSE_S) { wants.engine = 1; reasons.push("No ambulance within 8 minutes: an engine gets there first"); }
  }

  const used = new Set();
  const needs = [], short = [], add = [], mutualAid = [];
  // Paramedic jobs are filled first, so an ALS unit on scene is not spent on a BLS one.
  for (const need of ["als", "bls", "engine", "rescue", "police", "supervisor"]) {
    const wanted = wants[need] ?? 0;
    if (!wanted) continue;
    const assigned = units.filter((u) => u.incident === incident && FILLS[need].includes(u.kind) && !used.has(u.id)).slice(0, wanted).map((u) => u.id);
    for (const id of assigned) used.add(id);
    const option = (u) => {
      const etaS = arrival(u);
      if (etaS == null) return null;
      let score = etaS;
      const why = [];
      if (AMBULANCE.includes(u.kind)) {
        const lost = cost.get(u.id);
        if (lost) {
          score += lost.costS * (COVERAGE_WEIGHT[urgency] ?? 1.5);
          if (lost.worst?.addedS >= COVERAGE_SAID_S) why.push(`${lost.worst.name} waits ${Math.round(lost.worst.addedS / 60)} min longer for the next ambulance`);
        }
        if (u.status === "available" && !free.some((o) => o.id !== u.id && o.home === u.home && AMBULANCE.includes(o.kind))) {
          score += LAST_AT_STATION;
          why.push(`Leaves ${stationName(u.home)} with no ambulance`);
        }
      }
      if (need === "bls" && u.kind === "ambALS") { score += OVERQUALIFIED; why.push("ALS unit on a BLS job"); }
      if (u.status === "clear") why.push("Returning from the last call");
      return { unit: u.id, etaS, score: Math.round(score), why };
    };
    const ranked = (list) => list.map(option).filter(Boolean).sort((a, b) => a.score - b.score);
    const options = ranked(free.filter((u) => FILLS[need].includes(u.kind)));
    if (assigned.length + options.length < wanted) {
      short.push(need);
      // Out of paramedics: a basic ambulance can still start care.
      if (need === "als") {
        options.push(...ranked(free.filter((u) => u.kind === "ambBLS")).map((o) => ({ ...o, fallback: true, why: ["No paramedic unit free: BLS can start care", ...o.why] })));
      }
      mutualAid.push({ need, kind: FILLS[need][0] });
    }
    if (assigned.length < wanted) add.push({ need, label: NEED_LABELS[need], count: wanted - assigned.length });
    needs.push({ need, label: NEED_LABELS[need], wanted, assigned, options });
  }

  // Units still on their way to a lesser call that could be turned round for this one.
  const divert = [];
  if (urgency <= 2) {
    for (const n of needs.filter((x) => x.assigned.length < x.wanted)) {
      const best = n.options.find((o) => !o.fallback)?.etaS ?? Infinity;
      for (const u of units) {
        if (!u.incident || u.incident === incident || !DIVERTABLE.includes(u.status) || !FILLS[n.need].includes(u.kind)) continue;
        if (!(priorityOf(u.incident) - urgency >= 2) || divert.some((d) => d.unit === u.id)) continue;
        const etaS = drive(u);
        if (etaS != null && etaS + DIVERT_GAIN_S < best) divert.push({ unit: u.id, from: u.incident, etaS: Math.round(etaS) });
      }
    }
    divert.sort((a, b) => a.etaS - b.etaS);
  }
  return { needs, short, add, reasons, priority: call.priority, divert, mutualAid };
}
