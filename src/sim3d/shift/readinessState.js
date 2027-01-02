// readinessState.js: the shift's vehicle and station readiness as plain rules. It combines the
// walk-around (vehicle/readiness.js) with the station's bay and locker assignments and says
// whether the crew may go available. No protected imports, no DOM, no setup store.
import { checkReadiness, normalizeCondition, WHEEL_LABEL, REQUIRED_SUPPLIES, SUPPLY_LABEL } from "../vehicle/readiness.js";

export const RIGS = Object.freeze(["ambALS", "ambBLS"]);
export const BAYS = Object.freeze({ ambALS: "Bay 1", ambBLS: "Bay 2" });
export const LOCKERS = Object.freeze({ emt: "Locker 1", aemt: "Locker 2", paramedic: "Locker 3", student: "Student locker" });

const RIG_NAME = { ambALS: "ALS ambulance", ambBLS: "BLS ambulance" };
const ITEM_LABEL = { lights: "lights", siren: "siren", brakes: "brakes", tires: "tires", fuel: "fuel", oxygen: "oxygen",
  suction: "suction", stretcherLock: "stretcher lock", cabinetSeals: "cabinet seals", radio: "radio", supplies: "supplies" };

export function assignmentFor(setup = {}) {
  const rig = RIGS.includes(setup.rig) ? setup.rig : "ambALS";
  const locker = setup.student ? LOCKERS.student : (LOCKERS[setup.level] ?? "Locker 1");
  return { rig, rigName: RIG_NAME[rig], bay: BAYS[rig] ?? "Bay 1", locker };
}

export function assignmentLine(setup = {}) {
  const a = assignmentFor(setup);
  return `Station assignment: ${a.rigName}, ${a.bay}, ${a.locker}.`;
}

function failureLabels(ids = []) {
  return ids.map((id) => ITEM_LABEL[id] ?? String(id).replace(/([A-Z])/g, " $1").toLowerCase()).join(", ");
}

/** The exact check the player must pass before going available. */
export function readinessGate(setup = {}) {
  const cond = normalizeCondition(setup.vehicle);
  const live = checkReadiness(cond);
  const saved = setup.readiness;
  const a = assignmentFor(setup);
  if (!saved || typeof saved !== "object") {
    return { ready: false, reason: "Check the truck before going available.", failed: live.failed, assignments: a };
  }
  if (!saved.ok || live.failed.length) {
    const failed = live.failed.length ? live.failed : (Array.isArray(saved.failed) ? saved.failed : []);
    return { ready: false, reason: `Truck is not ready: ${failureLabels(failed)}. Fix or swap the truck, then check it again.`,
      failed, assignments: a };
  }
  return { ready: true, reason: "", failed: [], assignments: a };
}

/** True when the shift may go available: the truck passed its latest check and is still sound. */
export const shiftReady = (setup = {}) => readinessGate(setup).ready;

/** Rows the readiness board adds for the vehicle and station assignments. */
export function vehicleRows(setup = {}) {
  const gate = readinessGate(setup);
  const a = gate.assignments;
  const value = gate.ready ? "Ready" : (gate.failed?.length ? `Not ready: ${failureLabels(gate.failed)}` : "Not checked");
  return [
    { label: "Vehicle check", value, state: gate.ready ? "ok" : "out" },
    { label: "Station bay", value: a.bay, state: "ok" },
    { label: "Locker", value: a.locker, state: "ok" },
  ];
}

/** One line for the station feed when the player looks at their assignment. */
export function assignmentProblem(setup = {}) {
  const gate = readinessGate(setup);
  return gate.ready ? null : gate.reason;
}

/** Short checklist row label and note from the walk-around item. */
export const checklistLabel = (item) => item?.label ?? "";
export { WHEEL_LABEL, REQUIRED_SUPPLIES, SUPPLY_LABEL };
