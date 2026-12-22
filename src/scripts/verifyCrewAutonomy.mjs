// verifyCrewAutonomy.mjs: protocol-driven crew direction (src/call/crewAutonomy.js), moved out of
// App.jsx's tick so the 2D game and the 3D call share one copy. Two-sided checks on real scenario
// patients under the national protocol.
//   node src/scripts/verifyCrewAutonomy.mjs
import { readFileSync } from "node:fs";
import { crewAutonomyTick, exclConflict, URGENT_TASKS, MONITOR_DEVICES } from "../call/crewAutonomy.js";
import { createCrewTask } from "../call/crewTask.js";
import { physio } from "../physiology.js";
import national from "../protocols/national.js";

let pass = 0, fail = 0;
const ok = (c, name, info = "") => { if (c) pass++; else { fail++; console.log(`FAIL ${name}${info ? "  " + info : ""}`); } };

const crewFn = createCrewTask();
const opt = (rng = () => 0.99) => ({ crewFn, getProtocol: () => national, rng });
const person = (id, name, level, extra = {}) => ({ id, name, level, morale: 90, fatigue: 0, ...extra });
const call = (scen, { level = "emt", crew = null, onSceneAt = 1, t = 6, ...rest } = {}) => {
  const n = { scen, t, doses: [], given: {}, devices: {}, vitals: {}, log: [], level, cBusy: {}, done: {}, onSceneAt, morale: 80,
    crew: crew ?? [person("p0", "Avery", "emt"), person("p1", "Sam", "emt")], ...rest };
  physio(n);
  return n;
};
const tasks = (n) => Object.values(n.cBusy).map((b) => b.taskId);

// 1. Nothing happens before the crew is on scene.
{
  const n = call("respArrest", { onSceneAt: null });
  crewAutonomyTick(n, physio, opt());
  ok(tasks(n).length === 0 && n.log.length === 0, "no direction before arrival");
}

// 2. Respiratory arrest: the lead puts the partner on the bag first; the lead takes the next task.
{
  const n = call("respArrest");
  crewAutonomyTick(n, physio, opt());
  ok(n.cBusy.p1?.taskId === "bvm", "the partner is put on the bag", JSON.stringify(tasks(n)));
  ok(!!n.cBusy.p0 && n.cBusy.p0.taskId !== "bvm", "the lead takes another task, never the same one twice", JSON.stringify(tasks(n)));
  ok(n.log[0]?.text.startsWith("Avery directs Sam"), "the log says who directed whom", n.log[0]?.text);
  ok(n.lastProtocol === n.t, "the cycle is stamped");
}

// 3. Throttled: within 4 s of an assignment the protocol is not read again.
{
  const n = call("od");
  crewAutonomyTick(n, physio, opt());
  const before = JSON.stringify(n.cBusy);
  n.cBusy = {}; n.t += 3;
  crewAutonomyTick(n, physio, opt());
  ok(tasks(n).length === 0, "no new direction within 4 s", before);
  n.t += 1;
  crewAutonomyTick(n, physio, opt());
  ok(tasks(n).length > 0, "direction resumes at 4 s");
}

// 4. Only a provider at or above the player's own level runs the protocol.
{
  const n = call("respArrest", { level: "paramedic" });
  crewAutonomyTick(n, physio, opt());
  ok(tasks(n).length === 0, "EMTs do not direct a paramedic's call");
  const m = call("respArrest", { level: "paramedic", crew: [person("p0", "Avery", "paramedic"), person("p1", "Sam", "emt")] });
  crewAutonomyTick(m, physio, opt());
  ok(tasks(m).length > 0, "a paramedic on the crew does");
}

// 5. A pilot is never put on a patient task.
{
  const n = call("respArrest", { crew: [person("p0", "Avery", "emt"), person("p1", "Kim", "emt", { pilot: true })] });
  crewAutonomyTick(n, physio, opt());
  ok(!n.cBusy.p1, "the pilot stays out of patient care");
  ok(n.cBusy.p0?.taskId === "bvm", "with nobody else, the lead bags", JSON.stringify(tasks(n)));
}

// 6. Nothing to monitor until a device is on; then the monitor task can start.
{
  const n = call("od");
  for (let i = 0; i < 3; i++) { n.t += 5; crewAutonomyTick(n, physio, opt()); }
  ok(!tasks(n).includes("monitor"), "no monitor task with nothing attached", JSON.stringify(tasks(n)));
  const m = call("od", { devices: { pulseox: { at: 0 } } });
  crewAutonomyTick(m, physio, opt());
  ok(tasks(m).includes("monitor") && m.monitorBy, "the monitor task starts once a device is on", JSON.stringify(tasks(m)));
  ok(MONITOR_DEVICES.includes("pulseox"), "the oximeter counts as a monitor device");
}

// 7. A genuine life threat pulls a hand off busywork; busywork never pulls a hand off a life threat.
{
  const busy = (task) => ({ name: "x", task, taskId: task, dur: 60, left: 60, fn: () => null });
  const n = call("respArrest", { cBusy: { p0: busy("vitals"), p1: busy("vitals") } });
  crewAutonomyTick(n, physio, opt());
  ok(n.cBusy.p1?.taskId === "bvm", "the partner is pulled off vitals to bag", JSON.stringify(tasks(n)));
  ok(n.log.some((l) => /pulls Sam off/.test(l.text)), "the pull is logged");
  const m = call("respArrest", { cBusy: { p0: busy("vitals"), p1: busy("cspine") } });
  crewAutonomyTick(m, physio, opt());
  ok(m.cBusy.p1?.taskId === "cspine", "a held C-spine is never preempted");
  ok(URGENT_TASKS.has("bvm") && !URGENT_TASKS.has("vitals"), "bagging is urgent, vitals are not");
}

// 8. One ventilation method at a time: the crew does not bag while the player pocket-masks.
{
  const n = call("respArrest", { busy: { id: "mouthMask", left: 30 } });
  ok(exclConflict(n, "bvm", null) === "mouthMask", "the bag conflicts with the pocket mask");
  crewAutonomyTick(n, physio, opt());
  ok(!tasks(n).includes("bvm"), "the crew does not start the bag over it", JSON.stringify(tasks(n)));
}

// 9. Auto-directed work carries the same fumble risk as an order: a failed roll costs morale and does nothing.
{
  const n = call("od");
  crewAutonomyTick(n, physio, opt(() => 0));
  const b = n.cBusy.p1;
  ok(!!b && /didn't go right/.test(b.fn(n, physio(n))?.say ?? ""), "a failed roll's task says so when it ends");
  ok(n.crew.find((c) => c.id === "p1").morale <= 90, "and can cost the hand morale");
  const m = call("od");
  crewAutonomyTick(m, physio, opt(() => 0.99));
  ok(!/didn't go right/.test(m.cBusy.p1.fn(m, physio(m))?.say ?? ""), "a good roll's task does its work");
}

// 10. The same seed gives the same assignments.
{
  const a = call("respArrest"), b = call("respArrest");
  crewAutonomyTick(a, physio, opt(() => 0.5)); crewAutonomyTick(b, physio, opt(() => 0.5));
  ok(JSON.stringify(tasks(a)) === JSON.stringify(tasks(b)) && a.log.length === b.log.length, "deterministic for a given rng");
}

// 11. The 2D game runs this module, not a second copy.
{
  const app = readFileSync(new URL("../App.jsx", import.meta.url), "utf8");
  ok(app.includes("crewAutonomyTick(n,physio,{crewFn,getProtocol})"), "App.jsx calls crewAutonomyTick in its tick");
  ok(!app.includes("const assignHand=") && !app.includes("const URGENT_TASKS="), "App.jsx keeps no copy of the rules");
}

console.log(`${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
