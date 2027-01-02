// verifyScenarioHeadless.mjs: W115 scenario pool check. This allow-listed script imports no
// protected module; it spawns scenarioHeadlessChild.mjs, which runs a broad cross-section of the
// existing cases through the real patient runtime and resolve to completion with bounded steps.
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const child = join(here, "scenarioHeadlessChild.mjs");
const run = spawnSync(process.execPath, [child], { encoding: "utf8", timeout: 240000, maxBuffer: 4 * 1024 * 1024 });
const line = (run.stdout ?? "").split(/\r?\n/).find((x) => x.startsWith("SCENARIO_HEADLESS_JSON "));
let data = null;
if (line) { try { data = JSON.parse(line.slice("SCENARIO_HEADLESS_JSON ".length)); } catch { data = null; } }

let pass = 0, fail = 0;
const ok = (cond, what) => { if (cond) pass++; else { fail++; console.log("FAIL", what); } };
ok(run.error == null, `child process ran (${run.error?.message ?? "ok"})`);
ok(!!data, `child returned its JSON summary (stderr: ${(run.stderr ?? "").trim().slice(0, 300)})`);
if (data) {
  ok(data.total >= 24, `broad cross-section picked (${data.total})`);
  ok(data.passed === data.total, `every sampled scenario completed (${data.passed} of ${data.total})`);
  ok(data.failed === 0, `no scenario failures (${JSON.stringify(data.failures)})`);
  ok(data.maxSteps <= data.maxAllowed, `bounded steps (${data.maxSteps} <= ${data.maxAllowed})`);
  console.log(`Scenarios covered: ${data.passed} of ${data.total} (${data.maxSteps} steps max, bound ${data.maxAllowed}).`);
  if (data.failures?.length) for (const f of data.failures) console.log(`SCENARIO FAILURE ${f.key} after ${f.steps} steps: ${f.error}`);
}
ok(run.status === 0 || (data && data.passed === data.total), `child exit status (${run.status})`);
console.log(`verifyScenarioHeadless: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
