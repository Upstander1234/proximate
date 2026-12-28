// hospitals.js: where the patient of a call could be taken, by drive time, with the hospitals
// equipped for what has been reported first. It only informs: the crew and dispatch choose.
import { timesTo } from "./travel.js";

// The capability a call type asks of a hospital (the map's `capabilities`). [G]
const WANTED = { trauma: "trauma", mvc: "trauma", assault: "trauma", fire: "trauma", stroke: "stroke", chestPain: "cardiac", cardiacArrest: "cardiac" };
const CHILD_UNDER = 15;

/** Returns [{ id, name, etaS, suited }], suited first, then nearest. */
export function hospitalsFor(map, node, { type, age = null, hour = 12, weather = "clear", closed = null } = {}) {
  const child = age != null && age < CHILD_UNDER;
  const wanted = WANTED[type];
  return map.buildings
    .filter((b) => b.type === "hospital" && b.kind !== "psychiatric" && (child || !b.designations?.pediatricOnly))
    .map((b) => ({
      id: b.id, name: b.name,
      etaS: Math.round(timesTo(map, b.node, { hour, weather, closed })(node)),
      suited: (!wanted || (b.capabilities ?? []).includes(wanted)) && (!child || !!b.designations?.pediatric),
    }))
    .filter((h) => Number.isFinite(h.etaS))
    .sort((a, b) => b.suited - a.suited || a.etaS - b.etaS);
}
