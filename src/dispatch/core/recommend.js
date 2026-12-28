// recommend.js: which units would suit an incident, and why. It only advises: the dispatcher
// assigns. Not simply the closest: capability, coverage and what the unit is already doing count.
import { INCIDENT_TYPES, FILLS, NEED_LABELS } from "./types.js";

// [G] Seconds added to a unit's score.
const UNCOVERS = 150, OVERQUALIFIED = 120, TURNOUT = 60;
const ASSIGNABLE = ["available", "clear"];

/**
 * units: the roster view (dispatch.units()). eta(unit) -> seconds or null.
 * Returns { needs: [{ need, label, wanted, assigned: [unit ids], options: [{ unit, etaS, why }] }], short: [need] }.
 * options are best first and hold only units that can be assigned now.
 */
export function recommend(type, units, { incident, eta, stationName = (id) => id }) {
  const wants = INCIDENT_TYPES[type]?.needs ?? INCIDENT_TYPES.other.needs;
  const free = units.filter((u) => !u.incident && ASSIGNABLE.includes(u.status));
  const used = new Set();
  const needs = [], short = [];
  for (const [need, wanted] of Object.entries(wants)) {
    const assigned = units.filter((u) => u.incident === incident && FILLS[need].includes(u.kind) && !used.has(u.id)).slice(0, wanted).map((u) => u.id);
    for (const id of assigned) used.add(id);
    const options = free.filter((u) => FILLS[need].includes(u.kind)).map((u) => {
      const drive = eta(u);
      if (drive == null) return null;
      const etaS = Math.round(drive + (u.status === "available" ? TURNOUT : 0));
      let score = etaS;
      const why = [];
      const ambulance = u.kind === "ambALS" || u.kind === "ambBLS";
      if (ambulance && u.status === "available" && !free.some((o) => o.id !== u.id && o.home === u.home && (o.kind === "ambALS" || o.kind === "ambBLS"))) {
        score += UNCOVERS;
        why.push(`Leaves ${stationName(u.home)} with no ambulance`);
      }
      if (need === "bls" && u.kind === "ambALS") { score += OVERQUALIFIED; why.push("ALS unit on a BLS job"); }
      if (u.status === "clear") why.push("Returning from the last call");
      return { unit: u.id, etaS, score, why };
    }).filter(Boolean).sort((a, b) => a.score - b.score);
    if (assigned.length + options.length < wanted) short.push(need);
    needs.push({ need, label: NEED_LABELS[need], wanted, assigned, options });
  }
  return { needs, short };
}
