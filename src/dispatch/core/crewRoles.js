// crewRoles.js: who does what on a unit's crew. On an ambulance one provider attends to the patient
// and the other drives; the same split tells the desk who is in charge of the patient and who is at
// the wheel on an engine or a patrol car. Plain data and functions: no DOM, no engine.
//
// The rule: the provider with the highest certification is the attendant in charge (patient care,
// the report, the handoff at the hospital); the next one drives. With a single provider the same
// person has to do both, and the record says so rather than pretending there are two.
import { LEVELS } from "../../scope.js";

const levelN = (p) => LEVELS[p?.level]?.n ?? 0;

/**
 * personnel: [{ name, level, ... }] as core/roster.js books them from fleet.js.
 * Returns { attendant, driver, single, names } or null when the unit has nobody on it.
 * Ties go to whoever is listed first, which is how the crew was drawn.
 */
export function assignRoles(personnel = []) {
  const crew = (personnel ?? []).filter(Boolean);
  if (!crew.length) return null;
  const pilot = crew.find((p) => p.pilot);
  // An aircraft has a pilot and a medical crew. The pilot flies; the senior provider runs care.
  const providers = crew.filter((p) => !p.pilot);
  const ranked = providers.map((p, i) => ({ p, i, n: levelN(p) })).sort((a, b) => b.n - a.n || a.i - b.i);
  if (pilot) {
    const attendant = ranked[0]?.p.name ?? "the attendant";
    return { attendant, pilot: pilot.name, driver: pilot.name, second: ranked[1]?.p.name ?? null, single: crew.length === 1, names: crew.map((p) => p.name ?? "unnamed") };
  }
  const attendant = ranked[0].p.name ?? "the attendant";
  const driver = ranked[1]?.p.name ?? attendant;
  return { attendant, driver, single: ranked.length === 1, names: crew.map((p) => p.name ?? "unnamed") };
}

/** A unit's roles, worked out for a saved unit booked before roles were recorded. */
export function rolesOf(unit) {
  return unit?.roles ?? assignRoles(unit?.personnel ?? []);
}
