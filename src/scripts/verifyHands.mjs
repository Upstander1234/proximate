// verifyHands.mjs: the player's and the crew's task timers (src/call/hands.js), moved out of
// App.jsx's tick so the 2D game and the 3D call share one copy. Two-sided checks.
//   node src/scripts/verifyHands.mjs
import { readFileSync } from "node:fs";
import { handsTick, stockIdForId } from "../call/hands.js";

let pass = 0, fail = 0;
const ok = (c, name, info = "") => { if (c) pass++; else { fail++; console.log(`FAIL ${name}${info ? "  " + info : ""}`); } };

const physioFn = () => ({ hr: 80 });
// apply() as App.jsx uses it: a result lands as a log line; null changes nothing.
const landed = [];
const apply = (s, r) => { if (!r) return s; landed.push(r.say); return { ...s, log: [...s.log, { t: s.t, kind: r.kind ?? "good", text: r.say }] }; };
const call = (extra = {}) => ({ t: 50, log: [], done: {}, cBusy: {}, busy: null, gmode: "sandbox", ...extra });
const task = (id, left, extra = {}) => ({ id, left, fn: () => ({ say: `${id} done` }), ...extra });

// 1. The player's timer counts down, then the action lands once.
{
  let n = call({ busy: task("vitals", 1) });
  ({ n } = handsTick(n, 0.4, physioFn, { apply }));
  ok(n.busy?.left === 0.6 && !n.log.length, "the timer counts down without landing");
  const r = handsTick(n, 0.6, physioFn, { apply });
  ok(!r.n.busy && r.n.log.at(-1)?.text === "vitals done" && !r.commit, "at zero the action lands and the hands are free");
}

// 2. A finished action stamps its done entry at completion; a mishap gives the old entry back.
{
  const { n } = handsTick(call({ busy: task("glucose", 0.1, { doneKey: "glucose" }), done: { glucose: { at: 1 } } }), 0.1, physioFn, { apply });
  ok(n.done.glucose?.at === 50, "the done entry is re-stamped at completion", JSON.stringify(n.done));
  const m = handsTick(call({ busy: task("glucose", 0.1, { doneKey: "glucose", mishap: true, prevDone: { at: 7 } }) }), 0.1, physioFn, { apply }).n;
  ok(m.done.glucose?.at === 7, "a fumbled attempt gives back what was there before", JSON.stringify(m.done));
}

// 3. Limited items: a finished action uses one up; with limited items off, nothing is counted.
{
  ok(stockIdForId("naloxone_in") === "naloxone_in" && stockIdForId("vitals") === null, "only stocked actions use stock");
  const { n } = handsTick(call({ limitedItems: true, supplyStock: { naloxone_in: 2 }, busy: task("naloxone_in", 0.1) }), 0.1, physioFn, { apply });
  ok(n.supplyStock.naloxone_in === 1, "a finished dose uses one up", JSON.stringify(n.supplyStock));
  const off = handsTick(call({ supplyStock: { naloxone_in: 2 }, busy: task("naloxone_in", 0.1) }), 0.1, physioFn, { apply }).n;
  ok(off.supplyStock.naloxone_in === 2, "with limited items off nothing is used up");
  const cancelled = handsTick(call({ limitedItems: true, supplyStock: { naloxone_in: 2 }, busy: task("naloxone_in", 5) }), 0.1, physioFn, { apply }).n;
  ok(cancelled.supplyStock.naloxone_in === 2, "nothing is used up while the action is still running");
}

// 4. Finishing the order an outranking unit gave closes it.
{
  const { n } = handsTick(call({ forcedTask: { actId: "iv", label: "Get me a line." }, busy: task("iv", 0.1) }), 0.1, physioFn, { apply });
  ok(n.forcedTask === null && n.log.some((l) => /Order complete\. Command returns to you\./.test(l.text)), "the order is closed and logged");
  const m = handsTick(call({ forcedTask: { actId: "iv" }, busy: task("vitals", 0.1) }), 0.1, physioFn, { apply }).n;
  ok(!!m.forcedTask, "another action leaves the order open");
}

// 5. A committing action ends the call at once; the crew's timers wait for the caller.
{
  const r = handsTick(call({ busy: task("declare", 0.1, { commit: true }), cBusy: { p1: task("bvm", 0.1) } }), 0.1, physioFn, { apply });
  ok(r.commit === true, "the caller is told to resolve the call");
  ok(r.n.cBusy.p1?.left === 0.1, "the crew's timers are not run that tick");
}

// 6. Crew timers: each counts down and lands through apply(); a held task's done entry is released when its hand leaves.
{
  landed.length = 0;
  let { n } = handsTick(call({ cBusy: { p1: task("bpcuff", 0.1), p2: task("vitals", 3) } }), 0.1, physioFn, { apply });
  ok(!n.cBusy.p1 && landed.includes("bpcuff done"), "a finished crew task lands and frees the hand");
  ok(Math.abs(n.cBusy.p2.left - 2.9) < 1e-9, "an unfinished one counts down");
  const held = call({ done: { monitor: { at: 1, hold: "p1", taskId: "monitor" } }, cBusy: {} });
  ok(!handsTick(held, 0.1, physioFn, { apply }).n.done.monitor, "a hold whose hand has left is dropped");
  const still = call({ done: { monitor: { at: 1, hold: "p1", taskId: "monitor" } }, cBusy: { p1: { ...task("monitor", 9999), taskId: "monitor" } } });
  ok(!!handsTick(still, 0.1, physioFn, { apply }).n.done.monitor, "a hold whose hand is still on it stays");
}

// 7. The 2D game runs this module, not a second copy.
{
  const app = readFileSync(new URL("../App.jsx", import.meta.url), "utf8");
  const loop = readFileSync(new URL("../call/gameLoop.js", import.meta.url), "utf8");
  ok(loop.includes("const h = handsTick(n, dt, physio, { apply }); n = h.n; if (h.commit) return resolve(n, null);"), "the shared game loop calls handsTick");
  ok(app.includes("tickGame") && !app.includes("const stockIdForId=") && !app.includes("Object.entries(cb).forEach(([cid,b])=>") && !loop.includes("const stockIdForId=") && !loop.includes("Object.entries(cb).forEach(([cid,b])=>"), "App and the loop keep no copy of the rules");
}

console.log(`${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
