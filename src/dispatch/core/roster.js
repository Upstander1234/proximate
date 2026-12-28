// roster.js: the units on the books, read off the vehicles each station on the map lists.
// Crews come from the same generator the rest of the game uses (fleet.js).
import { KINDS, MODES } from "../../fleet.js";
import { UNIT_KINDS } from "./types.js";

/** The stations round the old core: enough units to choose from, few enough to run short. */
export const CORE_STATIONS = ["ems-1", "ems-2", "ems-3", "fire-1", "fire-2", "fire-3", "police-hq", "police-east", "police-west"];
const CREW_FROM = { ambALS: "ambALS", ambBLS: "ambBLS", engine: "engine", truck: "ladder", rescue: "rescue", patrol: "pd", supervisor: "supervisor" };

export function crewFor(kind) {
  return KINDS[CREW_FROM[kind]].crewFn(MODES.city).map((p) => ({ name: p.name, fullName: p.fullName, level: p.level }));
}

export function unitRecord(kind, number, home) {
  const k = UNIT_KINDS[kind];
  return { id: `${k.name.toLowerCase()}${number}`, callsign: `${k.name} ${number}`, agency: k.agency, kind, level: k.level, home, personnel: crewFor(kind), equipment: k.equipment };
}

/** stations: building ids, or "all". Medic 1 (the first ALS rig at EMS 1) is the player's in the field. */
export function buildRoster(map, stations = CORE_STATIONS) {
  const count = {};
  const out = [];
  const list = map.buildings.filter((b) => b.vehicles && (stations === "all" || stations.includes(b.id)));
  list.sort((a, b) => (stations === "all" ? 0 : stations.indexOf(a.id) - stations.indexOf(b.id)));
  for (const b of list) {
    for (const [kind, n] of Object.entries(b.vehicles)) {
      if (!UNIT_KINDS[kind]) continue;
      // Fire companies carry their station's number, as on the real street.
      const own = b.type === "fireStation" ? Number(/(\d+)$/.exec(b.name)?.[1]) : null;
      for (let i = 0; i < n; i++) out.push(unitRecord(kind, own || (count[kind] = (count[kind] ?? 0) + 1), b.id));
    }
  }
  return out;
}
