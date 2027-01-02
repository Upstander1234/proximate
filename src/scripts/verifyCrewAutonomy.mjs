// verifyCrewAutonomy.mjs: protocol-driven crew direction (src/call/crewAutonomy.js), moved out of
// App.jsx's tick so the 2D game and the 3D call share one copy. Two-sided checks on real scenario
// patients under the Northwood protocol.
//   node src/scripts/verifyCrewAutonomy.mjs
import { readFileSync } from "node:fs";
import { crewAutonomyTick, exclConflict, URGENT_TASKS, MONITOR_DEVICES, ORDER_ONLY_TASKS } from "../call/crewAutonomy.js";
import { createCrewTask } from "../call/crewTask.js";
import { physio } from "../physiology.js";
import northwood from "../protocols/northwood.js";
import { evaluateProtocol } from "../protocols/engine.js";

let pass = 0, fail = 0;
const ok = (c, name, info = "") => { if (c) pass++; else { fail++; console.log(`FAIL ${name}${info ? "  " + info : ""}`); } };

const crewFn = createCrewTask();
const opt = (rng = () => 0.99) => ({ crewFn, getProtocol: () => northwood, rng });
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
  const loop = readFileSync(new URL("../call/gameLoop.js", import.meta.url), "utf8");
  ok(loop.includes("crewAutonomyTick(n, physio, { crewFn, getProtocol });"), "the shared game loop calls crewAutonomyTick");
  ok(app.includes("tickGame") && !app.includes("const assignHand=") && !app.includes("const URGENT_TASKS=") && !loop.includes("const assignHand=") && !loop.includes("const URGENT_TASKS="), "App and the loop keep no copy of the rules");
}

// 12. Northwood's own choices, on made-up vitals (rule ids that should be running).
{
  const run = (v, s = {}, patient = {}) => evaluateProtocol(northwood, {
    v: { hr: 90, sbp: 120, dbp: 80, rr: 16, spo2: 98, rhythm: "sinus", _cons: "awake", temp: 37, pain: 0, ...v },
    s: { t: 100, doses: [], done: {}, devices: {}, vitals: {}, ...s, _roster: [{ id: "a", patient }], activePatientId: "a" },
  }, []).map((r) => r.ruleId);
  ok(run({ rr: 6, spo2: 88, _cons: "unconscious" }).includes("opioidNaloxone"), "slow breathing gets naloxone");
  ok(!run({ rr: 26, spo2: 88 }).includes("opioidNaloxone"), "low oxygen with fast breathing does not get naloxone");
  ok(!run({ rr: 0, spo2: 60, _cons: "unconscious" }).includes("opioidNaloxone"), "not breathing without opioid signs does not get naloxone");
  ok(run({ rr: 0, spo2: 60, _cons: "unconscious" }, {}, { respDriveSuppression: 0.8 }).includes("opioidNaloxone"), "opioid apnea gets naloxone");
  const bleed = run({ hr: 130, sbp: 80, pain: 6 }, {}, { activeBleedRate: 0.3 });
  ok(bleed.includes("traumaMinorSaline"), "active bleeding gets the small bolus");
  ok(!bleed.some((id) => /Saline$/.test(id) && id !== "traumaMinorSaline"), "and no full bolus", bleed.join(","));
  ok(run({ hr: 130, sbp: 80 }).includes("shockSaline"), "shock without bleeding gets a full bolus");
  ok(run({ rhythm: "torsades", hr: 180, sbp: 70 }).includes("torsadesShock"), "unstable torsades is shocked");
  ok(!run({ rhythm: "torsades", hr: 180, sbp: 70 }).includes("cardiovertNow"), "and not synchronized");
  ok(!run({ rhythm: "afib", hr: 140 }).some((id) => /Diltiazem|Metoprolol/i.test(id)), "stable AF gets no rate control");
  ok(run({ pain: 8 }, { ivSites: ["armL"] }).includes("painFentanyl"), "severe pain gets fentanyl");
  ok(!run({ spo2: 85, _cons: "unconscious", bronch: 0.5 }).includes("asthmaCpap"), "no CPAP when not awake");
  ok(run({ spo2: 85, bronch: 0.5 }).includes("asthmaCpap"), "CPAP when awake");
}

// 13. Sedating drugs wait for the player's order: an active seizure gets one ask, never an auto-assigned push.
{
  const crew = [person("p0", "Avery", "paramedic"), person("p1", "Sam", "paramedic")];
  const n = call("statusEpilepticus", { level: "paramedic", crew, devices: { pulseox: { at: 0 } } });
  while (!n.patient.seizing && n.t < 180) { n.t += 5; physio(n); }
  const log = [];
  for (let i = 0; i < 4; i++) { n.t += 5; n.cBusy = {}; crewAutonomyTick(n, physio, opt()); log.push(...tasks(n)); }
  ok(!!n.patient.seizing, "the patient is seizing");
  ok(!log.some((id) => ORDER_ONLY_TASKS.has(id)), "no sedating drug without an order", JSON.stringify(log));
  ok(n.log.filter((l) => /I'd give midazolam here/.test(l.text)).length === 1, "the crew asks once", JSON.stringify(n.log.map((l) => l.text)));
}

console.log(`${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
