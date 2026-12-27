// verifyScenario3d.mjs: a call loaded as data, and history taking, with no browser.
import { readFileSync } from "node:fs";
import { loadScenario, PLAYABLE, STAGING } from "../sim3d/call/scenario3d.js";
import { createPatientRuntime } from "../sim3d/call/patientRuntime.js";
import { interview } from "../sim3d/call/interview.js";

let pass = 0, fail = 0;
const check = (name, ok, extra = "") => { if (ok) pass++; else { fail++; console.log(`FAIL ${name} ${extra}`); } };
const says = (list) => list.map((h) => h.say).join(" | ");

for (const key of PLAYABLE) {
  const sc = loadScenario(key), rt = createPatientRuntime(sc);
  rt.update(1);
  check(`${key}: has dispatch, staging complaint and impressions`, sc.dispatch.length && STAGING[key].complaint && sc.S.imps.length);
  check(`${key}: the engine built this patient`, rt.patient.lastUpdate != null && rt.vitals.hr > 0 && rt.state.scen === key);
}

{ // Unresponsive: the patient cannot answer, the friend can.
  const sc = loadScenario("od"), rt = createPatientRuntime(sc);
  rt.update(1);
  const own = says(interview(rt.state, rt.vitals, "Any allergies?", sc));
  check("od: an unresponsive patient says nothing", /unable to respond/.test(own), own);
  const by = says(interview(rt.state, rt.vitals, "Does he have any allergies?", sc, { toBystander: true }));
  check("od: the friend gives the history", /allergies/i.test(by), by);
  const name = says(interview(rt.state, rt.vitals, "What is his name?", sc, { toBystander: true }));
  check("od: the friend gives the patient's name", name.includes(sc.name), name);
  const other = says(interview(rt.state, rt.vitals, "Nice weather today?", sc, { toBystander: true }));
  check("od: small talk invents no history", !/allerg|medication|pills/i.test(other), other);
}
{ // Awake: the patient answers for themselves, and the companion defers.
  const sc = loadScenario("benignFaint"), rt = createPatientRuntime(sc);
  rt.update(30);
  check("faint: patient is awake", rt.vitals._cons === "awake", rt.vitals._cons);
  const own = interview(rt.state, rt.vitals, "Do you take any medications?", sc);
  check("faint: the answer is the patient's", /^PATIENT: "/.test(own[0]?.say ?? "") && own[0].find, says(own));
  check("faint: asking is remembered", rt.state.sampleAsked === 1);
  const by = says(interview(rt.state, rt.vitals, "Any medications?", sc, { toBystander: true }));
  check("faint: the roommate defers to an awake patient", /right here/.test(by), by);
  const story = says(interview(rt.state, rt.vitals, "What happened?", sc));
  check("faint: the story is told", /floor|round|remember/i.test(story), story);
}
{ // Only the impression the scenario calls correct is correct.
  const rt = createPatientRuntime("od");
  rt.update(1);
  check("od: the right impression is correct", rt.conclude("ODPO").correct === true);
  check("od: a wrong one is not", rt.conclude("ANXY").correct === false && rt.conclude(null).correct === false);
}
{ // Ventilation counts for the scenario's own resolve.
  const rt = createPatientRuntime("respArrest");
  rt.arrive(); rt.update(1);
  check("respArrest: never ventilated dies", !!rt.conclude("RARF").died);
  rt.bvm(1, 1);
  check("respArrest: ventilated survives the debrief", !rt.conclude("RARF").died);
}
{ // A patient the scenario describes "as found" does not get worse before anybody finds them.
  const rt = createPatientRuntime("respArrest");
  rt.update(600);
  check("respArrest: her clock waits for the crew", rt.state.t === 0);
  rt.arrive(); rt.update(30);
  check("respArrest: and runs once they are there", rt.state.t > 29 && rt.vitals._cons !== "awake", `${rt.state.t} ${rt.vitals._cons}`);
}
{ // Scripted events wait for arrival.
  const rt = createPatientRuntime("od");
  rt.update(200);
  check("od: nothing scripted before arrival", !rt.takeEvents().length && !rt.state.vomited);
  rt.arrive(); rt.update(151);
  check("od: the vomit event fires after arrival", /vomits/.test(rt.takeEvents().join(" ")) && rt.state.vomited === 1);
}
{ // The call's log is an array. Calling it (`call?.log?.(text)`) threw inside the render loop and
  // froze the game the first time a note was written, on the way up the walk-up's stairs.
  const src = readFileSync(new URL("../sim3d/game/call3d.js", import.meta.url), "utf8");
  check("call3d never calls the call log as a function", !/\blog(\?\.)?\(/.test(src.replace(/(console|Math)\.log\(/g, "")));
}
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
