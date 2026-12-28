// verifyPatientLight.mjs: the light that reaches the patient, and what can be judged by it.
//
// Until call/patientLight.js the dark only mattered to a hand (scenePpe.js): the look at the
// patient read "severe cyanosis" on an unlit bathroom floor. The checks that matter here are the
// ones that move a single thing (the lamp, the room, the hour, the door) with the same patient,
// and the one that proves the dim line says the same whatever color the patient is.
import { createPatientLight, roomAt, windowArea, wallBetween, skyLux, skinByTouch, signsInLight, SEE_COLOR_LUX, TOO_DIM }
  from "../sim3d/call/patientLight.js";
import { patientSigns, signsLine } from "../sim3d/call/patientSigns.js";
import { createExam } from "../sim3d/call/exam.js";
import { installInteriorLight, TARGET_LUX } from "../sim3d/render/interiorLight.js";
import { walkUpPlan } from "../sim3d/world/walkUpPlan.js";
import { NullEngine, Scene } from "@babylonjs/core";

let pass = 0, fail = 0;
const check = (what, ok, note = "") => {
  if (ok) { pass++; console.log(`PASS ${what}`, note); }
  else { fail++; console.log(`FAIL ${what}`, note); }
};

const plan = walkUpPlan(5.5, 7, 3);
const R = plan.rooms, U = plan.unitFloor;
const WINTER = new Date(2026, 11, 21), SUMMER = new Date(2026, 5, 21);
// The game's own fixtures, so a lamp here hangs where the call hangs it.
const scene = new Scene(new NullEngine());
const lampsOn = (...on) => {
  const li = installInteriorLight(scene, plan, (x, z, f) => ({ x, y: f * 3, z }), { on });
  return () => li.lit();
};
const light = (on, { hour = 2, date = WINTER, open = ["bath", "bedroom", "closet", "apt2a"] } = {}) =>
  createPatientLight({ plan, hour, date, lamps: lampsOn(...on), doorOpen: (id) => open.includes(id) });
const lx = (l, room) => l.luxAt(R[room], U);
const say = (n) => `${n.toFixed(1)} lx`;

// ---- the plan is what this file says it is ---------------------------------------------------
check("the bathroom has no window", windowArea(plan, "bathroom") === 0);
check("neither has the kitchen", windowArea(plan, "kitchen") === 0);
for (const r of ["living", "nook", "bedroom", "closet"]) check(`the ${r} has one`, windowArea(plan, r) > 0.5, `${windowArea(plan, r).toFixed(2)} m2`);
check("nothing stands between the living room and the kitchen or the nook",
  !wallBetween(plan, U, { x: 0.25, z: -3 }, R.kitchen) && !wallBetween(plan, U, { x: 4.4, z: -3 }, R.nook));
check("the bathroom is walled off from the living room", wallBetween(plan, U, R.living, R.bathroom, () => false));
{
  const d = plan.doors.find((q) => q.id === "bath"), a = { x: d.at, z: d.fixed - 0.5 }, b = { x: d.at, z: d.fixed + 0.5 };
  check("a line through its doorway is stopped by the shut door", wallBetween(plan, U, a, b, () => false));
  check("and not by the open one", !wallBetween(plan, U, a, b, () => true));
}
check("every room anchor of the flat is in its own room",
  ["kitchen", "bathroom", "living", "nook", "bedroom", "closet", "landing"].every((r) => roomAt(plan, R[r], U) === r));

// ---- lamps ------------------------------------------------------------------------------------
{
  const arrive = light(["floorLamp"]);
  check("two in the morning, as the crew find it: no color on the bathroom floor", !arrive.seesColor(R.bathroom, U), say(lx(arrive, "bathroom")));
  const lit = light(["floorLamp", "bathroom"]);
  check("the bathroom light on: color", lit.seesColor(R.bathroom, U), say(lx(lit, "bathroom")));
  check("and about the light that fixture is meant to give", Math.abs(lx(lit, "bathroom") - TARGET_LUX.bathroom) < 0.15 * TARGET_LUX.bathroom);
  check("the bathroom light does nothing for the bedroom", !lit.seesColor(R.bedroom, U), say(lx(lit, "bedroom")));
  const lamp = plan.props.find((q) => q.id === "floorLamp");
  const by = arrive.luxAt({ x: lamp.x - 0.8, z: lamp.z + 0.4 }, U), far = arrive.luxAt({ x: -0.5, z: -2.6 }, U);
  check("beside the floor lamp there is light enough", by >= SEE_COLOR_LUX, say(by));
  check("across the same room from it there is not", far < SEE_COLOR_LUX, say(far));
  let mono = true, last = Infinity;
  for (let x = lamp.x; x > -1; x -= 0.25) { const v = arrive.luxAt({ x, z: lamp.z + 0.4 }, U); if (v > last + 1e-9) mono = false; last = v; }
  check("walking away from a lamp never gets brighter", mono);
  check("the ceiling light does the whole living room it hangs over", light(["living"]).seesColor(R.living, U));
  const kitchen = light(["kitchen"]);
  // The bathroom stands between the kitchen fixture and the nook, so only the bounce gets round.
  check("the kitchen light carries to the living room but only thinly round into the nook",
    kitchen.seesColor({ x: 1, z: -2.8 }, U) && !kitchen.seesColor(R.nook, U) && lx(kitchen, "nook") > 20, say(lx(kitchen, "nook")));
  check("the kitchen and living room lights together do the nook", light(["kitchen", "living"]).seesColor(R.nook, U));
  check("a lamp a storey down does not reach the flat", lx(light(["entry", "stair0"]), "living") < 0.1);
  check("with nothing on at night there is next to nothing", lx(light([]), "living") < 0.1);
}

// ---- daylight ---------------------------------------------------------------------------------
{
  check("skylight falls all the way to the end of twilight",
    [60, 30, 5, 0, -3, -6, -12].every((e, i, a) => i === 0 || skyLux(e) < skyLux(a[i - 1])) && Math.abs(skyLux(-6) - 3.4) < 1e-9);
  for (const [name, date] of [["winter", WINTER], ["summer", SUMMER]]) {
    // The first call: 10:30 in the morning, one floor lamp on, the patient on the bathroom floor.
    const day = light(["floorLamp"], { hour: 10.5, date });
    check(`${name}, 10:30: the inside bathroom is still too dim with its light off`, !day.seesColor(R.bathroom, U), say(lx(day, "bathroom")));
    check(`${name}, 10:30: but not black, with the door open on a daylit room`, lx(day, "bathroom") > 5);
    const dragged = light([], { hour: 10.5, date });
    for (const r of ["living", "kitchen", "nook", "bedroom"]) check(`${name}, 10:30: color in the ${r} with no lamp at all`, dragged.seesColor(R[r], U), say(lx(dragged, r)));
    check(`${name}, 10:30: color in the bathroom with its light on`, light(["bathroom"], { hour: 10.5, date }).seesColor(R.bathroom, U));
  }
  const shut = light(["floorLamp"], { hour: 10.5, open: [] });
  check("shut the bathroom door and it is dark by day too", lx(shut, "bathroom") === 0);
  check("the bedroom by its window at night is dark", !light([], { hour: 2 }).seesColor(R.bedroom, U));
}

// ---- what the look says -----------------------------------------------------------------------
const seen = (v, pat, color) => signsLine(patientSigns(v, pat), "his", { color });
{
  const od = { _cons: "unconscious", spo2: 72, rr: 6, tv: 0.2 };
  const lit = seen(od, {}, true), dim = seen(od, {}, false);
  check("lit, the look names the cyanosis", /cyanosis/i.test(lit) && !lit.includes(TOO_DIM), lit);
  check("dim, it does not, and says why", !/cyanosis/i.test(dim) && dim.includes(TOO_DIM), dim);
  check("the breathing and the noise still come through", /slow, shallow/.test(dim) && /snor/i.test(dim));
  check("the dim line is the same for a patient who is not blue", dim === seen({ ...od, spo2: 99 }, {}, false));
  check("pallor goes, the cool skin does not", !/pale/i.test(seen(od, { skinDO2: 0.4 }, false)) && /cool to the touch/i.test(seen(od, { skinDO2: 0.4 }, false)));
  check("flush goes, the warm skin does not", !/flush/i.test(seen(od, { vasodilation: 0.4 }, false)) && /warm to the touch/i.test(seen(od, { vasodilation: 0.4 }, false)));
  check("left alone, the line is what it always was", signsLine(patientSigns(od, {})) === lit);
  check("the partner loses the color with everybody else", signsInLight(patientSigns(od, {}), false).cyanosis === "none"
    && signsInLight(patientSigns(od, {}), true).cyanosis === "mild");
}

// ---- the hands-on exam -----------------------------------------------------------------------
check("a skin finding keeps what a hand can feel", skinByTouch("Gray. Cool. Wringing wet.") === "Cool, wringing wet to the touch."
  && skinByTouch("Warm, dry, normal color.") === "Warm, dry to the touch.");
check("a denial is not turned into a finding", !/soaked/i.test(skinByTouch("Cool and a little damp. Not soaked, but not right.")) && skinByTouch("Not soaked.") === "");
check("welts are felt, their color is not", skinByTouch("Raised, red welts scattered across the skin.") === "Raised welts.");
{
  const run = (color) => {
    const notes = [], recs = [];
    const vitals = { sbp: 78, hr: 120, spo2: 72, _cons: "unconscious" };
    const runtime = { state: { scen: "od", patient: { skinDO2: 0.4 } }, vitals, patient: {}, scenario: { staging: { posture: "supine" } } };
    const exam = createExam({ runtime, note: (t) => notes.push(t), record: (k, d) => recs.push(d), seesColor: () => color });
    exam.skin();
    const refill = exam.sweep().find((r) => r.id === "sweep_armR").children().find((c) => c.id === "sweep_capRefill");
    refill.run();
    return { text: notes.join(" "), recs, done: exam.done };
  };
  const lit = run(true), dim = run(false);
  const COLOR = /gray|pale|blue|cyanosis|flush|dusky|crawls back/i;
  check("lit, skin and lips give their color", COLOR.test(lit.text), lit.text);
  check("dim, neither does, nor the refill", !COLOR.test(dim.text) && dim.text.includes(TOO_DIM), dim.text);
  check("nothing about color reaches the record in the dim", dim.recs.length === 1 && !COLOR.test(JSON.stringify(dim.recs)), dim.recs[0]?.text);
  check("and a refill nobody saw is not ticked off as done", lit.done.has("capRefill") && !dim.done.has("capRefill"));
  check("no em dash in any of it", !/\u2014/.test(dim.text + TOO_DIM));
}

console.log(`\n${pass} passed, ${fail} failed.`);
process.exit(fail ? 1 : 0);
