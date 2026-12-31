// roster.js: the units on the books, read off the vehicles each station on the map lists. A
// station the map gains, or a vehicle it gains, is on the books without a change here.
// Crews come from the same generator the rest of the game uses (fleet.js).
import { KINDS, MODES } from "../../fleet.js";
import { UNIT_KINDS } from "./types.js";
import { assignRoles } from "./crewRoles.js";

/** The stations round the old core. They are booked first, so their unit numbers never move: saved
 * shifts and the 3D call's Medic 1 go by them. */
export const CORE_STATIONS = ["ems-1", "ems-2", "ems-3", "fire-1", "fire-2", "fire-3", "police-hq", "police-east", "police-west"];
// The helicopter is here: it flies point to point from the air base. The rescue boat and campus
// carts are still not booked: they have no unit kind yet.
const CREW_FROM = {
  ambALS: "ambALS", ambBLS: "ambBLS", engine: "engine", truck: "ladder", rescue: "rescue", patrol: "pd", supervisor: "supervisor",
  heavyRescue: "rescue", hazmat: "engine", swiftwater: "rescue", brush: "engine", waterTender: "engine", arff: "engine",
  lifeguardTruck: "ambBLS", qrv: "campusEmr", helicopter: "flight",
};

export function crewFor(kind) {
  return KINDS[CREW_FROM[kind]].crewFn(MODES.city).map((p) => ({ name: p.name, fullName: p.fullName, level: p.level, ...(p.pilot ? { pilot: true } : {}) }));
}

export function unitRecord(kind, number, home) {
  const k = UNIT_KINDS[kind], personnel = crewFor(kind);
  return { id: `${k.name}${number}`.replaceAll(" ", "").toLowerCase(), callsign: `${k.name} ${number}`, agency: k.agency, kind, level: k.level, home,
    personnel, roles: assignRoles(personnel), equipment: k.equipment };
}

/** stations: building ids, or "all". Medic 1 (the first ALS rig at EMS 1) is the player's in the field. */
export function buildRoster(map, stations = "all") {
  const order = stations === "all" ? CORE_STATIONS : stations;
  const rank = (b) => (order.indexOf(b.id) + 1 || order.length + 1);
  const count = {}, taken = new Set();
  const out = [];
  const list = map.buildings.filter((b) => b.vehicles && (stations === "all" || stations.includes(b.id)));
  list.sort((a, b) => rank(a) - rank(b));
  for (const b of list) {
    for (const [kind, n] of Object.entries(b.vehicles)) {
      if (!UNIT_KINDS[kind]) continue;
      // Fire companies carry their station's number, as on the real street.
      const own = b.type === "fireStation" ? Number(/Station (\d+)/.exec(b.name)?.[1]) : null;
      for (let i = 0; i < n; i++) {
        let number = own || (count[kind] = (count[kind] ?? 0) + 1);
        // A second rig of a kind in one house: Brush 51, then Brush 51B.
        if (taken.has(`${kind}${number}`)) number = `${number}B`;
        taken.add(`${kind}${number}`);
        out.push(unitRecord(kind, number, b.id));
      }
    }
  }
  return out;
}
