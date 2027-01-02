// stationReadiness.js: reads the shift setup (./shiftSetup.js) for the readiness board
// (./readiness.js, ./readinessBoard.js): the certification, unit and department, and what is left
// in the bags and on the truck for every supply the shift counts.
import { LEVELS } from "../../scope.js";
import { SHELF_ITEMS, itemName, capacity, stockFor, rigName, departmentOf, normalizeSetup } from "./shiftSetup.js";
import { readinessReport } from "./readiness.js";
import { truckEquipment } from "../../ems/extrication/devices.js";
import { truckFluids } from "../../ems/fluids/devices.js";
import { checkReadiness, normalizeCondition } from "../vehicle/readiness.js";
import { vehicleRows, readinessGate, assignmentFor } from "./readinessState.js";

/**
 * The readiness board's content for a shift setup. A null setup (nothing signed on yet) reads as
 * the usual unit for the level. Returns readinessReport()'s fields plus `items`, the counts read.
 */
export function stationReadiness(setup, { station = "" } = {}) {
  const s = normalizeSetup(setup ?? null);
  const left = stockFor(s);
  const items = SHELF_ITEMS.map((id) => ({ id, name: itemName(id), carried: capacity(s, id) > 0, bags: left.bags[id], truck: left.truck[id] }));
  const gate = readinessGate(s);
  const checklist = checkReadiness(normalizeCondition(s.vehicle)).items;
  return {
    ...readinessReport({
      station, levelName: LEVELS[s.level]?.name ?? s.level, rigName: rigName(s.rig), department: departmentOf(s.rig),
      limited: !!s.limited, items, equipment: truckEquipment(), fluids: truckFluids(),
      vehicle: vehicleRows(s), blockers: gate.ready ? [] : [gate.reason],
    }),
    items, checklist, assignments: assignmentFor(s), gate,
  };
}
