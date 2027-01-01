// verifyPhysicalAbilityTest.mjs: the firefighter physical ability test (W365). Pure checks on
// event order, splits, faults, the gear weight and the pass/fail line, plus source wiring that
// the 3D course uses the existing on-foot walk, body and turnout gear and opens from the menu.
// No protected imports and no browser.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import {
  EVENTS, COURSE, PASS_TIME_S, FAULT_PENALTY_S, GEAR_WEIGHT, createAttempt, startAttempt, finishEvent,
  addFault, totalTime, resultOf, resultLine, gearWalkMps, createCourse,
} from "../sim3d/fitness/physicalAbility.js";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const src = (rel) => readFileSync(join(ROOT, rel), "utf8");
let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };

// ---- event order and clock ---------------------------------------------------------------------
{
  check("the four events are in order", EVENTS.map((e) => e.id).join() === "stairs,hose,ladder,carry");
  check("each event has a name, description and par time", EVENTS.every((e) => e.name && e.short && e.targetS > 0));
  check("the pass time is ten minutes", PASS_TIME_S === 600);
  let a = createAttempt();
  check("the clock does not run before the first move", totalTime(a, 50) === 0);
  a = startAttempt(a, 10);
  const early = finishEvent(a, "hose", 20);
  check("an event out of order is refused", early.ok === false && early.reason.includes("Stair climb"));
  const stairs = finishEvent(a, "stairs", 60);
  check("the first event is accepted in order", stairs.ok && stairs.attempt.done.join() === "stairs");
  const again = finishEvent(stairs.attempt, "stairs", 70);
  check("the same event cannot be done twice", again.ok === false);
  const hose = finishEvent(stairs.attempt, "hose", 110);
  const ladder = finishEvent(hose.attempt, "ladder", 150);
  const carry = finishEvent(ladder.attempt, "carry", 210);
  check("all four events finish the attempt", carry.ok && carry.attempt.done.length === 4 && carry.attempt.endedAt === 210);
  check("event splits are kept", hose.split === 50 && ladder.split === 40 && carry.split === 60);
  const r = resultOf(carry.attempt);
  check("a clean run under ten minutes passes", r.pass && r.finished && r.timeS === 200 && r.faults === 0);
  check("the result lists each event split and par", r.splits.length === 4 && r.splits[0].s === 50 && r.splits[0].targetS === 85);
  check("the pass line has the time and the limit", /Pass\. 3:20/.test(resultLine(r)));
}

// ---- failing and faults ------------------------------------------------------------------------
{
  let a = startAttempt(createAttempt(), 0);
  a = finishEvent(a, "stairs", 400).attempt;
  a = finishEvent(a, "hose", 460).attempt;
  a = finishEvent(a, "ladder", 520).attempt;
  a = finishEvent(a, "carry", 650).attempt;
  const slow = resultOf(a);
  check("a run over ten minutes fails", slow.finished && !slow.pass && slow.timeS === 650);
  check("an event far past its par fails on its own", slow.overPar.includes("stairs"));
  check("the fail line says why", /Fail\. 10:50/.test(resultLine(slow)));
  const faulted = addFault(a, "Dropped the dummy", 100);
  check("a fault adds fifteen seconds", totalTime(faulted) === 650 + FAULT_PENALTY_S && resultOf(faulted).faults === 1);
  let b = startAttempt(createAttempt(), 0);
  b = finishEvent(b, "stairs", 180).attempt;
  b = finishEvent(b, "hose", 330).attempt;
  b = finishEvent(b, "ladder", 440).attempt;
  b = finishEvent(b, "carry", 590).attempt;
  const clean = resultOf(b);
  const withFault = resultOf(addFault(b, "Foot fault", 50));
  check("a fault just over the limit turns a clean pass into a fail", clean.pass && !withFault.pass && clean.timeS === 590 && withFault.timeS === 605);
  check("gear is heavy: walking speed is capped lower than without it", gearWalkMps(1.4, true) < 1.4 && gearWalkMps(1.4, false) === 1.4);
  check("the gear weight is a real speed cut and clock scale", GEAR_WEIGHT.speedScale < 1 && GEAR_WEIGHT.clockScale > 1);
  check("the result text has no em dash or queue number", !/\u2014|\bW\d{2,}\b/.test(resultLine(clean) + resultLine(slow)));
}

// ---- the course helpers ------------------------------------------------------------------------
{
  const c = createCourse();
  check("the course starts on the stair climb", c.state().eventId === "stairs");
  check("the next event is only reached in order", c.advance("ladder") === null && c.advance("stairs")?.id === "hose");
  check("hose distance fills to the course length", c.drag(10) === 10 && c.drag(100) === COURSE.hoseDragM);
  c.advance("hose");
  check("the ladder takes eight pulls", c.pull(COURSE.ladderRaiseM * 3) === COURSE.ladderRaiseM * 3 && c.pull(100) === COURSE.ladderRaises * COURSE.ladderRaiseM);
  c.advance("ladder");
  check("the dummy only counts as carried while held", c.carryBy(5) === 0 && c.setCarrying(true) && c.carryBy(100) === COURSE.dummyCarryM);
  c.reset();
  check("reset puts the course back at the stairs", c.state().eventId === "stairs" && c.state().hose === 0 && !c.state().carrying);
}

// ---- wiring ------------------------------------------------------------------------------------
{
  const scene = src("src/sim3d/fitness/PhysicalAbility3d.jsx");
  const rules = src("src/sim3d/fitness/physicalAbility.js");
  const menu = src("src/sim3d/StartMenu3d.jsx");
  check("the course uses the existing on-foot walk", /createOnFoot/.test(scene) && /WALK_MPS/.test(scene));
  check("the walk is capped by the gear weight", /gearWalkMps\(WALK_MPS, true\)/.test(scene) && /setPace/.test(scene));
  check("the player wears the turnout outfit through the existing body", /createThirdPerson/.test(scene) && /outfit: "turnoutq"/.test(scene));
  check("the course uses the pure rules for the clock and result", ["createAttempt", "startAttempt", "finishEvent", "resultOf", "resultLine"].every((n) => scene.includes(n)));
  check("the start menu opens the physical ability test lazily", menu.includes('import("./fitness/PhysicalAbility3d.jsx")') && menu.includes('setScreen("fitness")') && menu.includes("Physical ability test"));
  check("the 3D course finishes the fourth event by its real id, carry", /finish\("carry"\)/.test(scene) && /phase === "carry"/.test(scene) && EVENTS[3].id === "carry" && !/phase === "dummy"/.test(scene));
  check("the test text has no em dash or queue number in the new rules and scene", !/\u2014|\bW\d{2,}\b/.test(rules + scene));
  check("the course has no protected physiology imports", !/(?:from|import)\s*[^;]*?(?:physiology|physio\/|ecg|twelveLead|data\/drugs|data\/procedures)/.test(rules + scene));
}

console.log(`verifyPhysicalAbilityTest: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
