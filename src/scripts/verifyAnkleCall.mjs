// verifyAnkleCall.mjs: the ankle call's leg exam and ice pack rules (src/sim3d/call/ankleExam.js).
//   node src/scripts/verifyAnkleCall.mjs
import { ANKLE_LEG_STEPS, ankleIceAction, ankleLegSteps, hasAnkleInjury } from "../sim3d/call/ankleExam.js";

let pass = 0, fail = 0;
const check = (name, ok, detail = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${name}${ok ? "" : "  " + detail}`); };

// The sprained ankle is the only call that gets the extra exam and ice.
check("the sprained ankle call carries the ankle injury", hasAnkleInjury("minorSprain") === true);
check("a condition list with the sprain carries it", hasAnkleInjury(["minorSprain"]) === true);
for (const other of ["od", "chestPain", "snakebite", ["asthma"], null, undefined]) {
  check(`no ankle injury for ${JSON.stringify(other)}`, hasAnkleInjury(other) === false);
  check(`no leg exam for ${JSON.stringify(other)}`, ankleLegSteps(other).length === 0);
  check(`no ice pack for ${JSON.stringify(other)}`, ankleIceAction(other) === null);
}

// The leg exam covers the whole leg above the injury and both checks below it.
const ids = ANKLE_LEG_STEPS.map((s) => s.id);
for (const id of ["leg_thigh", "leg_knee", "leg_calf", "leg_pulse", "leg_feeling"]) {
  check(`the leg exam has ${id}`, ids.includes(id), JSON.stringify(ids));
}
check("every leg step has a label and an observation", ANKLE_LEG_STEPS.every((s) => s.label && s.text && s.find));
check("the steps read as the right leg", ANKLE_LEG_STEPS.every((s) => !/left leg|left ankle/i.test(s.text)));
check("the above-injury steps say where they are", ["leg_thigh", "leg_knee", "leg_calf"].every((id) => {
  const step = ANKLE_LEG_STEPS.find((s) => s.id === id);
  return /no swelling|non-tender|full range/i.test(step.text) && /right/i.test(step.text);
}));
check("the pulse step says present and equal", /present and equal/i.test(ANKLE_LEG_STEPS.find((s) => s.id === "leg_pulse").text));
check("the feeling step covers sensation and movement", /sensation and movement intact/i.test(ANKLE_LEG_STEPS.find((s) => s.id === "leg_feeling").text));
check("the ankle finding stays at the outer ankle", /outer ankle/i.test(ANKLE_LEG_STEPS.find((s) => s.id === "leg_feeling").text));
check("no player-facing em dash in the exam text", ANKLE_LEG_STEPS.every((s) => !/[—–]/.test(`${s.label} ${s.text} ${s.find}`)));

// Ice is a treatment step only for the ankle call, with the right wording.
{
  const ice = ankleIceAction("minorSprain");
  check("ice is offered on the ankle call", !!ice);
  check("ice keeps the 2D action wording", ice.label === "Ice pack on the right ankle" && /right ankle/i.test(ice.note));
  check("ice is wrapped in a cloth", /cloth/i.test(ice.note));
  check("no em dash in the ice text", !/[—–]/.test(`${ice.label} ${ice.note}`));
  check("the ankle call's leg exam is the full step list", ankleLegSteps("minorSprain") === ANKLE_LEG_STEPS);
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
