// Crew orders leave a trace; feedback cleanup. Run: node src/scripts/verifyZth2Trace.mjs
import fs from "node:fs";
import { TASKS } from "../gear.js";
import { LIB } from "../actions.js";
import { DEVICES } from "../devices.js";
import { pron } from "../pronouns.js";
import { completionLine, taskDoneKey, stampTask, startHold, dropReleasedHolds, visibleDone, doneRowsFor,
  overviewEntries, recordDeviceReadings, isRepeatArrival, isNearBottom } from "../traceRules.js";

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log("FAIL " + m); } };

ok(TASKS.length > 80, "task count " + TASKS.length);
const INFO = ["fetch", "prep", "airwayKit", "report", "crowd"];
for (const t of TASKS) {
  for (const who of ["he", "she", "they"]) {
    const line = completionLine("Sam", t, pron({ pronouns: who }));
    ok(line.length > "SAM: ".length + 2 && !line.includes("—") && !/[{}]/.test(line), `${t.id} ${who}: ${line}`);
  }
  if (t.neoAction || INFO.includes(t.id)) { ok(taskDoneKey(t, { limb: "legR", lib: LIB }) === null, `${t.id} should leave no done key`); continue; }
  const key = taskDoneKey(t, { limb: "legR", lib: LIB });
  ok(!!key, `${t.id} has a done key`);
  const done = stampTask({}, t, 5, { limb: "legR", lib: LIB, devices: DEVICES });
  const region = done[key]?.region;
  // Drugs by needle or mouth act on no body region; everything else must have a labeled row.
  if (region) {
    const rows = doneRowsFor(done, LIB.filter((a) => a.region === region), region, "Region");
    ok(rows.some((r) => r.key === key && r.label), `${t.id} has a labeled row in ${region}`);
  } else ok(!!t.dose, `${t.id} acts on the body but has no region`);
}
const T = (id) => TASKS.find((t) => t.id === id);
ok(completionLine("Sam", T("cspine"), pron({})) === 'SAM: "Hold manual C-spine, done."', "fallback line");
ok(completionLine("Sam", T("cpr"), pron({})).includes("Compressions running"), "own report kept, not doubled");

// Overview: a refusal shows until its region is exposed; other warnings stay.
const log = [{ kind: "warn", text: "covered", staleWhenExposed: "torso" }, { kind: "warn", text: "other" }];
ok(overviewEntries(log, {}).length === 2, "refusal visible while covered");
const after = overviewEntries(log, { torso: 1 });
ok(after.length === 1 && after[0].text === "other", "refusal filtered after exposure, unrelated kept");

// In-progress player action is hidden, shows when finished; a repeat keeps the earlier time.
const done = { suction: { at: 9 } };
ok(!visibleDone(done, { doneKey: "suction" }, {}).suction, "running action hidden");
ok(visibleDone(done, null, {}).suction.at === 9, "finished action shown");
ok(visibleDone(done, { doneKey: "suction", prevDone: { at: 2 } }, {}).suction.at === 2, "earlier completion kept");

// Holds: entry at assignment, gone once the hand is released.
const held = startHold({}, T("cspine"), "c1", 3);
ok(held.cspine?.hold === "c1", "hold entry written at assignment");
ok(dropReleasedHolds(held, { c1: { taskId: "cspine" } }).cspine, "active hold kept");
ok(!dropReleasedHolds(held, {}).cspine, "released hold dropped");
ok(!dropReleasedHolds(held, { c1: { taskId: "cpr" } }).cspine, "redirected hold dropped");
ok(!Object.keys(startHold({}, T("cpr"), "c1", 3)).length, "timed task writes nothing at assignment");

// Vitals record follows the devices.
const v = { hr: 100, sbp: 120, dbp: 80, spo2: 97, etco2: 38, temp: 37 };
ok(!Object.keys(recordDeviceReadings({}, {}, v, 1, DEVICES)).length, "nothing attached, nothing recorded");
ok(!Object.keys(recordDeviceReadings({}, { bpcuff: 1 }, v, 1, DEVICES)).length, "uncycled cuff records nothing");
const rec = recordDeviceReadings({}, { pulseox: 1, thermometer: 1 }, v, 1, DEVICES);
ok(rec["SpO₂"]?.value === "97%" && rec.PR && rec.Temp?.at === 1, "attached devices record");
ok(!recordDeviceReadings({}, { pulseox: 1 }, { ...v, sbp: 40 }, 1, DEVICES)["SpO₂"], "no pulse signal, no SpO2");

ok(isRepeatArrival(["Squad 3"], { name: "Squad 3" }) && !isRepeatArrival(["Squad 3"], { name: "Medic 3" }), "arrival once per unit");
ok(isNearBottom({ scrollHeight: 500, scrollTop: 400, clientHeight: 100 }) && !isNearBottom({ scrollHeight: 500, scrollTop: 100, clientHeight: 100 }), "stick only at bottom");

// Source wiring.
const app = fs.readFileSync(new URL("../App.jsx", import.meta.url), "utf8");
// The auto-director's two startHold calls moved with it to src/call/crewAutonomy.js (shared with 3D).
const auto = fs.readFileSync(new URL("../call/crewAutonomy.js", import.meta.url), "utf8");
ok(auto.split("startHold(").length - 1 >= 2 && app.includes("crewAutonomyTick("), "the shared auto-director holds the tasks it starts");
// Unit arrivals moved to src/call/unitArrivals.js too: a pre-assigned task's hold and the once-per-unit arrival.
const arr = fs.readFileSync(new URL("../call/unitArrivals.js", import.meta.url), "utf8");
ok(arr.split("startHold(").length - 1 >= 1 && arr.includes("isRepeatArrival(") && app.includes("unitArrivalsTick("), "the shared unit arrivals hold pre-assigned tasks and log each unit once");
// The hands' timers moved to src/call/hands.js (shared with the 3D call): holds are released there.
const hands = fs.readFileSync(new URL("../call/hands.js", import.meta.url), "utf8");
ok(hands.includes("dropReleasedHolds(") && app.includes("handsTick("), "the shared hand timers release finished holds");
for (const [fn, n] of [["completionLine", 3], ["stampTask", 6], ["startHold", 2], ["visibleDone", 1],
  ["doneRowsFor", 2], ["overviewEntries", 1], ["recordDeviceReadings", 4]])
  ok(app.split(fn + "(").length - 1 >= n, `App.jsx calls ${fn} at least ${n} times`);
ok(!/return t\.report\?/.test(app), "no silent null completion path");
ok((app.match(/<StickyLog count=/g) || []).length === 2, "both logs stick to the newest line");
ok((app.match(/staleWhenExposed:/g) || []).length >= 4, "refusals are tagged");
ok(/staleWhenExposed:r\.staleWhenExposed/.test(app), "apply() keeps the tag");

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
