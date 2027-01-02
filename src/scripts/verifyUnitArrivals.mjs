// verifyUnitArrivals.mjs: units arriving on scene (src/call/unitArrivals.js), moved out of
// App.jsx's tick so the 2D game and the 3D call share one copy. Two-sided checks.
//   node src/scripts/verifyUnitArrivals.mjs
import { readFileSync } from "node:fs";
import { unitArrivalsTick, pickForcedOrder } from "../call/unitArrivals.js";
import { createCrewTask } from "../call/crewTask.js";
import { physio } from "../physiology.js";
import { STANDARD_BAG_KEYS } from "../gear.js";
import { LEVELS } from "../scope.js";

let pass = 0, fail = 0;
const ok = (c, name, info = "") => { if (c) pass++; else { fail++; console.log(`FAIL ${name}${info ? "  " + info : ""}`); } };

const crewFn = createCrewTask();
const opt = { crewFn };
const staff = (name, level, extra = {}) => ({ name, level, fatigue: 0, morale: 90, baseSkill: 50, yearsExp: 5, ...extra });
const unit = (id, name, eta, personnel, vehicle = { type: "als", transport: true }) => ({ id, name, eta, personnel, vehicle });
const call = ({ scen = "od", level = "emt", t = 100, onSceneAt = 10, units = [], crew = null, ...rest } = {}) => {
  const n = { scen, t, doses: [], given: {}, devices: {}, vitals: {}, log: [], level, cBusy: {}, done: {}, onSceneAt, morale: 80,
    crew: crew ?? [{ id: "me", name: "You", level, role: "player" }], sceneUnits: units, arrivedUnits: [], planned: {},
    commandLevel: LEVELS[level].n, bags: [], pockets: [], ...rest };   // as the kit Roll starts every call
  physio(n);
  return n;
};
const medic = () => unit("u1", "Medic 4", 90, [staff("Riley", "paramedic"), staff("Jo", "emt")]);

// 1. Nothing arrives before its ETA, before the crew is on scene, or once cancelled.
{
  const n = call({ t: 50, units: [medic()] });
  unitArrivalsTick(n, physio, opt);
  ok(n.crew.length === 1 && n.log.length === 0, "nothing before the ETA");
  const m = call({ onSceneAt: null, units: [medic()] });
  unitArrivalsTick(m, physio, opt);
  ok(m.crew.length === 1, "nothing before the player is on scene");
  const c = call({ units: [{ ...medic(), cancelled: true }] });
  unitArrivalsTick(c, physio, opt);
  ok(c.crew.length === 1, "a cancelled unit never arrives");
}

// 2. At its ETA a unit's people join the crew, once.
{
  const n = call({ units: [medic()] });
  unitArrivalsTick(n, physio, opt);
  ok(n.crew.length === 3 && n.crew.some((c) => c.name === "Riley" && c.unitId === "u1"), "the unit's people join the crew", n.crew.map((c) => c.name).join());
  ok(n.sceneUnits[0].arrived && n.arrivedUnits.includes("Medic 4"), "the unit is marked arrived");
  ok(/Medic 4 on scene/.test(n.log[0]?.text ?? ""), "its arrival is logged", n.log[0]?.text);
  unitArrivalsTick(n, physio, opt);
  ok(n.crew.length === 3, "an arrived unit does not arrive again");
  const twice = call({ units: [medic(), { ...medic(), id: "u2" }] });
  unitArrivalsTick(twice, physio, opt);
  ok(twice.crew.length === 3, "a second record of the same unit adds nobody");
}

// 3. A higher-scope unit takes command from an EMT and gives an order; the unit screen shows it.
{
  const n = call({ units: [medic()] });
  unitArrivalsTick(n, physio, opt);
  ok(n.commandLevel === 4 && n.commander?.name === "Riley", "the paramedic takes command", JSON.stringify(n.commander));
  ok(!!n.forcedTask && n.forcedTask.by === "Riley", "and gives the player an order", JSON.stringify(n.forcedTask));
  ok(n.newUnit?.unit?.id === "u1", "the arrival raises the unit screen");
  n.newUnit = null;
  n.sceneUnits = [...n.sceneUnits, unit("u5", "Medic 9", 90, [staff("Sam", "paramedic")])];
  unitArrivalsTick(n, physio, opt);
  ok(n.crew.some((c) => c.name === "Sam") && !n.newUnit, "a later arrival does not raise it again");
}

// 4. Medical Education's "always have medical authority" keeps command with the player: a log line, no screen.
{
  const n = call({ units: [medic()], gmode: "sandbox", alwaysCommand: true });
  unitArrivalsTick(n, physio, opt);
  ok(!n.forcedTask && !n.newUnit, "no order and no screen", JSON.stringify(n.forcedTask));
  ok(n.log.some((l) => /reports to you\. You keep medical command/.test(l.text)), "a log line says the player keeps command");
}

// 5. A unit at or below the player's level reports to the player.
{
  const n = call({ level: "paramedic", units: [unit("u3", "Engine 2", 90, [staff("Max", "emt")], { type: "engine" })] });
  unitArrivalsTick(n, physio, opt);
  ok(!n.forcedTask && !n.newUnit && n.log.some((l) => /reports to you/.test(l.text)), "an EMT unit reports to a paramedic");
}

// 6. A layperson keeps going: the ambulance is noted for the five-minute handoff, care does not transfer yet.
{
  const n = call({ level: "layperson", units: [medic()] });
  unitArrivalsTick(n, physio, opt);
  ok(n.pendingHandoffUnit === "u1", "the transporting unit is noted for the handoff");
  ok(!n.forcedTask && n.commandLevel === 4, "help arrives without ordering the layperson about");
  ok(n.log.some((l) => /five minutes/.test(l.text)), "the layperson is told how the handoff works");
  ok(!n.newUnit, "and no unit screen");
}

// 7. Chapter 1: an EMR+ unit takes over at once and the call ends.
{
  const n = call({ level: "layperson", learningMode: "zth", ch1Done: 0, units: [unit("u4", "County 7", 90, [staff("Pat", "emt")])] });
  unitArrivalsTick(n, physio, opt);
  ok(n.ch1CallEnding?.by === "Pat", "Chapter 1's takeover is marked for the tick to end the call");
  ok(!n.newUnit, "with no unit screen over the end of the call");
  const after = call({ level: "layperson", learningMode: "zth", ch1Done: 1, units: [unit("u4", "County 7", 90, [staff("Pat", "emt")])] });
  unitArrivalsTick(after, physio, opt);
  ok(!after.ch1CallEnding, "after Chapter 1 the ordinary layperson handoff applies");
}

// 8. A higher-scope unit brings its own bags and pockets, adding to what is there and never taking away.
{
  const n = call({ units: [medic()], bags: ["airway"], pockets: [] });
  unitArrivalsTick(n, physio, opt);
  ok(n.bags.includes("airway") && STANDARD_BAG_KEYS.every((b) => n.bags.includes(b)), "the unit's bags are added", n.bags.join());
  ok(n.pockets.length > 0, "and its pockets");
  const m = call({ level: "paramedic", units: [unit("u3", "Engine 2", 90, [staff("Max", "emt")], { type: "engine" })], bags: ["airway"] });
  unitArrivalsTick(m, physio, opt);
  ok(m.bags.join() === "airway", "a lower-scope unit adds nothing");
}

// 9. A pre-assigned task starts on a capable, free hand from the arriving unit.
{
  const n = call({ units: [medic()], planned: { u1: "attachPulseOx" } });
  unitArrivalsTick(n, physio, opt);
  const b = Object.values(n.cBusy)[0];
  ok(b?.taskId === "attachPulseOx", "the pre-assigned task starts", JSON.stringify(Object.values(n.cBusy).map((x) => x.taskId)));
  ok(n.log.some((l) => /pre-assigned/.test(l.text)), "and is logged as pre-assigned");
  const m = call({ units: [medic()], planned: { u1: "monitor" } });
  unitArrivalsTick(m, physio, opt);
  ok(!Object.keys(m.cBusy).length && m.log.some((l) => /Nothing's attached/.test(l.text)), "a monitor task with nothing attached is refused out loud");
}

// 10. The order an outranking unit gives: what the patient needs, within the player's scope.
{
  const n = call({ level: "emt" });
  const o = pickForcedOrder(n, { name: "Riley" }, physio);
  ok(o.by === "Riley" && o.actId === "ecgAcquire", "an EMT is told to get the twelve-lead first", JSON.stringify(o));
  const m = call({ level: "emr" });
  ok(pickForcedOrder(m, { name: "Riley" }, physio).actId !== "ecgAcquire", "an EMR is never given a twelve-lead order");
  const d = call({ level: "emt", done: { ecgAcquire: { at: 1 } } });
  ok(pickForcedOrder(d, { name: "Riley" }, physio).actId !== "ecgAcquire", "a done task is not ordered again");
}

// 11. The 2D game runs this module, not a second copy.
{
  const app = readFileSync(new URL("../App.jsx", import.meta.url), "utf8");
  const loop = readFileSync(new URL("../call/gameLoop.js", import.meta.url), "utf8");
  ok(loop.includes("unitArrivalsTick(n, physio, { crewFn });"), "the shared game loop calls unitArrivalsTick");
  ok(app.includes("tickGame") && !app.includes("const pickForcedOrder=") && !app.includes("n.newUnit={unit:u,crew:newCrew}") && !loop.includes("const pickForcedOrder=") && !loop.includes("n.newUnit={unit:u,crew:newCrew}"), "App and the loop keep no copy of the rules");
}

console.log(`${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
