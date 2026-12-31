// verifyApparatusInspections.mjs: station inspections and pump tests before the shift
// (src/dispatch/fireground/inspections.js): checklists per role, pump test windows, and the
// readiness result that takes an apparatus out of service or puts it back.
// node src/scripts/verifyApparatusInspections.mjs
import { TEST_RULES, PUMP_TEST, itemsFor, evaluateInspection, evaluatePumpTest, apparatusReadiness, defaultPumpReading, roleSummary } from "../dispatch/fireground/inspections.js";

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };
const allOk = (kind, extra = {}) => ({ ...Object.fromEntries(itemsFor(kind).map((it) => [it.id, true])), ...extra });

// 1. Checklists per role.
{
  const engine = itemsFor("engine").map((i) => i.id);
  check("every apparatus has the four common station checks", ["tires", "lights", "fluids", "radio"].every((id) => engine.includes(id)));
  check("an engine checklist covers pump, tank, hose, lines and SCBA", ["pump", "tank", "hose", "lines", "scba"].every((id) => engine.includes(id)));
  check("the ladder truck checklist covers the aerial, outriggers and ground ladders", ["aerial", "outriggers", "groundLadders"].every((id) => itemsFor("truck").some((i) => i.id === id)));
  check("the rescue checklist covers extrication, rope and cribbing", ["extrication", "rope", "cribbing"].every((id) => itemsFor("rescue").some((i) => i.id === id)));
  check("the hazmat checklist covers suits, air, detectors and decon", ["suits", "air", "detectors", "decon"].every((id) => itemsFor("hazmat").some((i) => i.id === id)));
  check("the tender checklist covers the pump, tank and supply hose", ["pump", "tank", "hose"].every((id) => itemsFor("tender").some((i) => i.id === id)));
  check("every checklist item has a label and unique id", itemsFor("engine").every((i) => i.id && i.label) && new Set(itemsFor("engine").map((i) => i.id)).size === itemsFor("engine").length);
  check("an unknown kind has no checklist", itemsFor("ambulance").length === 0);
}

// 2. Inspection results: all items true passes; a false or unchecked item fails.
{
  check("all items checked true passes", evaluateInspection("engine", allOk("engine")).pass === true);
  const one = evaluateInspection("engine", allOk("engine", { pump: false }));
  check("one failed item fails the inspection and names it", one.pass === false && one.failed.includes("pump") && one.missing.length === 0);
  const short = evaluateInspection("engine", { tires: true, lights: true });
  check("unchecked items count as missing and fail the inspection", short.pass === false && short.missing.length > 0 && short.failed.length === 0);
  check("a non-boolean truthy value is not a check", evaluateInspection("engine", allOk("engine", { pump: "yes" })).pass === false);
  check("an empty check set fails", evaluateInspection("engine", {}).pass === false);
  check("a rescue passes its own checklist with no pump item", evaluateInspection("rescue", allOk("rescue")).pass && !itemsFor("rescue").some((i) => i.id === "pump"));
}

// 3. Pump test: rated flow at 150 psi (+/- 15) for 10 min, leak <= 20 ml/min.
{
  const reading = defaultPumpReading("engine");
  check("the default engine reading is at the rated 1000 gpm and 150 psi for 10 min", reading.flowGpm === PUMP_TEST.engine.ratedGpm && reading.pressurePsi === TEST_RULES.pressurePsi && reading.durationMin === TEST_RULES.minDurationMin && reading.leakMlMin === 0);
  check("the standard reading passes", evaluatePumpTest("engine", reading).pass === true);
  check("flow below the rated gpm fails and says why", (() => { const r = evaluatePumpTest("engine", { ...reading, flowGpm: 999 }); return !r.pass && r.reasons.some((x) => /Flow/.test(x)); })());
  check("pressure under the window fails", evaluatePumpTest("engine", { ...reading, pressurePsi: 134 }).pass === false);
  check("pressure over the window fails", evaluatePumpTest("engine", { ...reading, pressurePsi: 166 }).pass === false);
  check("pressure at the window edges passes", evaluatePumpTest("engine", { ...reading, pressurePsi: 135 }).pass && evaluatePumpTest("engine", { ...reading, pressurePsi: 165 }).pass);
  check("a short test fails", evaluatePumpTest("engine", { ...reading, durationMin: 9.9 }).pass === false);
  check("too much leakage fails", evaluatePumpTest("engine", { ...reading, leakMlMin: 21 }).pass === false && evaluatePumpTest("engine", { ...reading, leakMlMin: 20 }).pass === true);
  check("a missing reading fails", evaluatePumpTest("engine", {}).pass === false);
  check("each pumping kind has its own rated flow", evaluatePumpTest("brush", defaultPumpReading("brush")).ratedGpm === 150 && evaluatePumpTest("truck", defaultPumpReading("truck")).ratedGpm === 750 && evaluatePumpTest("waterTender", defaultPumpReading("waterTender")).ratedGpm === 500);
  check("a rescue and a hazmat unit have no pump to test", evaluatePumpTest("rescue", reading).pass === false && /no pump/.test(evaluatePumpTest("hazmat", reading).reasons[0]));
}

// 4. Readiness: no records is still available, a failed record takes it out, a pass puts it back.
{
  check("no records: available and not inspected yet", (() => { const r = apparatusReadiness("engine", null); return r.ready && r.state === "not inspected" && r.reasons.length === 0; })());
  const passRec = { inspection: { checks: allOk("engine") }, pumpTest: { reading: defaultPumpReading("engine") } };
  check("passed inspection and pump test: ready", (() => { const r = apparatusReadiness("engine", passRec); return r.ready && r.state === "ready"; })());
  const badInspect = { inspection: { checks: allOk("engine", { tires: false }) }, pumpTest: { reading: defaultPumpReading("engine") } };
  check("failed inspection: not ready, even with a passing pump test", (() => { const r = apparatusReadiness("engine", badInspect); return !r.ready && r.state === "out of service" && r.reasons.some((x) => /Inspection failed/.test(x)); })());
  const badPump = { inspection: { checks: allOk("engine") }, pumpTest: { reading: { ...defaultPumpReading("engine"), pressurePsi: 90 } } };
  check("failed pump test: not ready, even with a passing inspection", (() => { const r = apparatusReadiness("engine", badPump); return !r.ready && r.state === "out of service" && r.reasons.some((x) => /Pump test failed/.test(x)); })());
  const partial = { inspection: { checks: allOk("engine") } };
  check("a pumping kind with only its inspection done is not ready: pump test not done", (() => { const r = apparatusReadiness("engine", partial); return !r.ready && r.state === "out of service" && r.reasons.some((x) => /Pump test not done/.test(x)); })());
  const pumpOnly = { pumpTest: { reading: defaultPumpReading("engine") } };
  check("a pumping kind with only its pump test done is not ready: inspection not done", (() => { const r = apparatusReadiness("engine", pumpOnly); return !r.ready && r.reasons.some((x) => /Inspection not done/.test(x)); })());
  check("a non-pumping rescue only needs its inspection", (() => { const r = apparatusReadiness("rescue", { inspection: { checks: allOk("rescue") } }); return r.ready && r.state === "ready"; })());
  check("role summary names the role and its jobs", /Engine \(4 seats\): fire attack/.test(roleSummary("engine")) && roleSummary("ambulance") === "");
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
