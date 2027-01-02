// scenarioHeadlessChild.mjs: runs a broad cross-section of the case pool through the real
// patient runtime and the scenario's own resolve, headless and with a bounded number of steps.
// This helper imports the engine on purpose; verifyScenarioHeadless.mjs is the allow-listed check
// and only spawns this file as a child process.
import { CASES, loadScenario } from "../sim3d/call/scenario3d.js";
import { createPatientRuntime } from "../sim3d/call/patientRuntime.js";

const SAMPLE = 36;
const MAX_STEPS = 120; // [G] 0.5 s steps, one minute of call time per scenario
const DT = 0.5;

const picked = [];
const seen = new Set();
const n = Math.min(SAMPLE, CASES.length);
for (let i = 0; i < n; i++) {
  const idx = Math.min(CASES.length - 1, Math.floor((i + 0.5) * CASES.length / n));
  const key = CASES[idx];
  if (!seen.has(key)) { seen.add(key); picked.push(key); }
}

let passed = 0, maxSteps = 0;
const failures = [];
for (const key of picked) {
  let steps = 0;
  try {
    const sc = loadScenario(key, { fixed: true });
    const rt = createPatientRuntime(sc, { hour: 12 });
    rt.arrive();
    const impression = sc.S?.imps?.[0] ?? null;
    for (; steps < MAX_STEPS; steps++) {
      rt.update(DT);
      rt.takeEvents();
      rt.takeChanges();
    }
    const verdict = rt.conclude(impression);
    if (!verdict || typeof verdict !== "object") throw new Error("resolve returned no result");
    if (!("truth" in verdict)) throw new Error("resolve returned no truth");
    if (!Number.isFinite(steps) || steps > MAX_STEPS) throw new Error(`exceeded ${MAX_STEPS} steps`);
    passed++;
    maxSteps = Math.max(maxSteps, steps);
  } catch (err) {
    failures.push({ key, steps, error: err?.message ?? String(err) });
  }
}
console.log(`SCENARIO_HEADLESS_JSON ${JSON.stringify({ total: picked.length, passed, failed: failures.length, failures, maxSteps, maxAllowed: MAX_STEPS, keys: picked })}`);
process.exit(failures.length ? 1 : 0);
