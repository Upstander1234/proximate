// inspections.js: station inspections and pump tests for fire apparatus before the shift.
// Pure rules over plain data: an inspection checklist per role, a pump test reading checked against
// the pump's rating, and a readiness result that says whether the apparatus may go in service.
// A failed result takes the apparatus out of service; a later pass puts it back.
// [G] thresholds and checklist wording are game settings, written from usual US pump-test practice
// (NFPA 1901-style 150 psi service test and vacuum/leak check). Check them before relying on them.
import { roleForKind, isPumpingKind, resolveKind } from "./roles.js";

/** [G] Rated pump flow in gpm and the test window per pumping kind. */
export const PUMP_TEST = {
  engine: { ratedGpm: 1000 },
  truck: { ratedGpm: 750 },
  brush: { ratedGpm: 150 },
  waterTender: { ratedGpm: 500 },
  arff: { ratedGpm: 1000 },
};

/** [G] A service pump test: rated flow at 150 psi (+/- 15) for 10 minutes with no leak. */
export const TEST_RULES = { pressurePsi: 150, pressureTolerancePsi: 15, minDurationMin: 10, maxLeakMlMin: 20 };

const COMMON = [
  { id: "tires", label: "Tires and brakes" },
  { id: "lights", label: "Lights and siren" },
  { id: "fluids", label: "Fluid levels" },
  { id: "radio", label: "Radio check" },
];

const BY_KIND = {
  engine: [
    { id: "pump", label: "Pump and gauges" },
    { id: "tank", label: "Tank level" },
    { id: "hose", label: "Hose load and couplings" },
    { id: "lines", label: "Discharge lines and nozzles" },
    { id: "scba", label: "SCBA seats and air" },
  ],
  truck: [
    { id: "aerial", label: "Aerial ladder operation" },
    { id: "outriggers", label: "Outriggers and turntable" },
    { id: "groundLadders", label: "Ground ladders" },
    { id: "pump", label: "Pump and gauges" },
    { id: "tank", label: "Tank level" },
  ],
  rescue: [
    { id: "extrication", label: "Extrication tools and fuel" },
    { id: "rope", label: "Rope and rigging" },
    { id: "cribbing", label: "Cribbing and struts" },
    { id: "trauma", label: "Trauma bag and AED" },
  ],
  brush: [
    { id: "pump", label: "Pump and gauges" },
    { id: "tank", label: "Tank level" },
    { id: "hose", label: "Forestry line and nozzles" },
    { id: "tools", label: "Hand tools" },
  ],
  waterTender: [
    { id: "pump", label: "Pump and gauges" },
    { id: "tank", label: "Tank and dump valve" },
    { id: "hose", label: "Supply hose and couplings" },
  ],
  hazmat: [
    { id: "suits", label: "Chemical suits and gloves" },
    { id: "air", label: "SCBA cylinders and air supply" },
    { id: "detectors", label: "Gas detectors calibrated" },
    { id: "decon", label: "Decontamination kit" },
  ],
  arff: [
    { id: "pump", label: "Pump and gauges" },
    { id: "tank", label: "Water and foam levels" },
    { id: "turret", label: "Roof turret and bumper line" },
    { id: "foam", label: "Foam system" },
  ],
};

/** The checklist for a kind of apparatus: common items plus the role's own items. */
export function itemsFor(kind) {
  const k = resolveKind(kind);
  if (!k) return [];
  return [...COMMON, ...(BY_KIND[k] ?? [])];
}

/**
 * Check a station inspection. checks: { itemId: true | false }. A missing item counts as not done.
 * Returns { pass, items: [{ id, label, ok }], failed: [ids], missing: [ids] }.
 */
export function evaluateInspection(kind, checks = {}) {
  const items = itemsFor(kind).map((it) => ({ ...it, ok: checks[it.id] === true }));
  const failed = items.filter((it) => checks[it.id] !== undefined && checks[it.id] !== null && checks[it.id] !== true).map((it) => it.id);
  const missing = items.filter((it) => checks[it.id] === undefined || checks[it.id] === null).map((it) => it.id);
  return { pass: items.length > 0 && items.every((it) => it.ok), items, failed, missing };
}

/** Standard test reading for a kind, for the UI defaults and checks. */
export function defaultPumpReading(kind) {
  const k = resolveKind(kind);
  const rated = PUMP_TEST[k]?.ratedGpm ?? 0;
  return { pressurePsi: TEST_RULES.pressurePsi, flowGpm: rated, durationMin: TEST_RULES.minDurationMin, leakMlMin: 0 };
}

/**
 * Check a pump test reading: { pressurePsi, flowGpm, durationMin, leakMlMin }.
 * Pass needs the pump at rated flow or more, pressure in the service window, the test run for the
 * full time, and leakage within the limit. Non-pumping kinds have no pump and always fail the test.
 */
export function evaluatePumpTest(kind, reading = {}) {
  const k = resolveKind(kind);
  if (!k || !isPumpingKind(k)) {
    return { pass: false, reasons: ["This apparatus has no pump to test."], ratedGpm: 0 };
  }
  const ratedGpm = PUMP_TEST[k].ratedGpm;
  const reasons = [];
  const { pressurePsi, flowGpm, durationMin, leakMlMin } = reading;
  const lo = TEST_RULES.pressurePsi - TEST_RULES.pressureTolerancePsi;
  const hi = TEST_RULES.pressurePsi + TEST_RULES.pressureTolerancePsi;
  if (!Number.isFinite(pressurePsi) || pressurePsi < lo || pressurePsi > hi) reasons.push(`Pressure must be ${lo} to ${hi} psi.`);
  if (!Number.isFinite(flowGpm) || flowGpm < ratedGpm) reasons.push(`Flow must reach the rated ${ratedGpm} gpm.`);
  if (!Number.isFinite(durationMin) || durationMin < TEST_RULES.minDurationMin) reasons.push(`Test must run at least ${TEST_RULES.minDurationMin} minutes.`);
  if (!Number.isFinite(leakMlMin) || leakMlMin > TEST_RULES.maxLeakMlMin) reasons.push(`Leakage must be ${TEST_RULES.maxLeakMlMin} ml/min or less.`);
  return { pass: reasons.length === 0, reasons, ratedGpm };
}

/**
 * Whether an apparatus is ready for service from its records.
 * records: { inspection: { checks } | null, pumpTest: { reading } | null } or null.
 * No records means not inspected yet and still available (the shift may start without a check).
 * A recorded failure makes it not ready; a recorded pass does not clear another failure.
 * Returns { ready, state: "not inspected" | "ready" | "out of service", reasons }.
 */
export function apparatusReadiness(kind, records = null) {
  const hasInspect = !!records?.inspection, hasPump = !!records?.pumpTest;
  // Nothing recorded yet: the shift may start without a check.
  if (!hasInspect && !hasPump) return { ready: true, state: "not inspected", reasons: [] };
  const reasons = [];
  if (!hasInspect) reasons.push("Inspection not done.");
  else {
    const r = evaluateInspection(kind, records.inspection.checks ?? {});
    if (!r.pass) reasons.push(`Inspection failed: ${r.failed.length ? r.failed.join(", ") : "items not checked"}.`);
  }
  if (isPumpingKind(resolveKind(kind))) {
    if (!hasPump) reasons.push("Pump test not done.");
    else {
      const r = evaluatePumpTest(kind, records.pumpTest.reading ?? {});
      if (!r.pass) reasons.push(...r.reasons.map((x) => `Pump test failed: ${x}`));
    }
  }
  if (reasons.length) return { ready: false, state: "out of service", reasons };
  return { ready: true, state: "ready", reasons: [] };
}

/** Role summary line for status and the roster. */
export function roleSummary(kind) {
  const r = roleForKind(kind);
  return r ? `${r.role} (${r.seats} seats): ${r.jobs.join(", ")}` : "";
}
