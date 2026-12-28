// What the crew are told, and when. Two rules, both of them about the player only learning what
// they were there to see:
//
//   1. Nothing the patient or the caller does is handed over before the crew are at the side of
//      the patient. The physiology runs from dispatch and the transitions are still tracked, so a
//      patient who goes under on the drive is found under; what is dropped is the telling of it.
//   2. The caller reacts to a CHANGE, not to the first thing they look at. Someone whose relative
//      was already awake when they called 911 has no "oh my god, she's awake" moment to have.
//
// Both were real: bowelObstruction handed over the daughter's "Oh my god. She's awake" at 0.0 s,
// and the overdose caller's three pleas landed at 20 s, 65 s and 110 s, every one of them while
// the ambulance was still driving. No Babylon or DOM here, so this runs in plain node.
import { createPatientRuntime } from "../sim3d/call/patientRuntime.js";
import { createFamily } from "../sim3d/call/family.js";
import { PLAYABLE } from "../sim3d/call/scenario3d.js";
import { physio } from "../physiology.js";
import { SCEN } from "../data/scenarios.js";

let passed = 0, failed = 0;
const check = (name, ok, detail = "") => { if (ok) passed++; else { failed++; console.log("FAIL", name, detail); } };
const run = (rt, seconds, sink = null) => {
  for (let i = 0; i < seconds * 10; i++) {
    rt.update(0.1);
    const cs = rt.takeChanges();
    if (sink) for (const c of cs) sink.push({ t: +(rt.state.t).toFixed(1), ...c });
  }
};

// 1. Every staged call is silent on the way there.
for (const key of PLAYABLE) {
  const rt = createPatientRuntime(key);
  const said = [];
  run(rt, 180, said);
  check(`${key}: nothing is handed over before the crew arrive`, said.length === 0,
    said.map((c) => `${c.t}s ${c.kind} ${c.say ?? ""}`).join(" | "));
}

// 2. The same call, once they are there: the caller is heard, and a patient who really wakes is
//    reported. The overdose patient wakes on naloxone, which is the whole point of the call.
{
  const rt = createPatientRuntime("od");
  run(rt, 60);
  rt.arrive();
  const said = [];
  rt.give("naloxone_in", 4);
  run(rt, 420, said);
  check("on scene, the caller is heard", said.some((c) => c.kind === "bystanderSays"), `${said.length} changes`);
  check("naloxone wakes him and that is reported", said.some((c) => c.kind === "woke"),
    said.map((c) => c.kind).join(","));
  const woke = said.find((c) => c.kind === "woke");
  const awakeLine = said.find((c) => c.kind === "bystanderSays" && /awake/.test(c.say));
  check("the caller's awake line comes with the waking, not before it",
    !!woke && !!awakeLine && awakeLine.t >= woke.t, `${woke?.t} vs ${awakeLine?.t}`);
}

// 3. A patient who is awake throughout gets no awake line at all: there was no moment.
{
  const rt = createPatientRuntime("bowelObstruction");
  rt.arrive();
  const said = [];
  run(rt, 300, said);
  check("an already awake patient earns no awake line",
    !said.some((c) => c.kind === "bystanderSays" && /awake/.test(c.say)),
    said.filter((c) => c.kind === "bystanderSays").map((c) => `${c.t}s ${c.say}`).join(" | "));
}

// 4. The caller's own rules, driven directly, so the seeding is tested and not just its effect.
{
  const asleep = { breathing: "some", rate: "normal", cyanosis: null, awake: false, vomits: 0, withdrawalEmesis: 0 };
  const woken = { ...asleep, awake: true };
  const f = createFamily({ label: "daughter", pr: { subj: "she", obj: "her", poss: "her" } });
  check("the first look sets the baseline and says nothing", f.update({ ...woken }, 0).say === null);
  const a = createFamily({ label: "daughter", pr: { subj: "she", obj: "her", poss: "her" } });
  a.update(asleep, 0);
  const said = a.update(woken, 10).say;
  check("waking after a look that found her under is worth saying", /awake/.test(said ?? ""), String(said));
  // And the same for being sick: a patient who had already vomited is not sick again on arrival.
  const b = createFamily({ label: "daughter", pr: { subj: "she", obj: "her", poss: "her" } });
  check("a patient who had already been sick is not reported as being sick now",
    b.update({ ...asleep, vomits: 2 }, 0).say === null);
  const c = createFamily({ label: "daughter", pr: { subj: "she", obj: "her", poss: "her" } });
  c.update({ ...asleep, vomits: 2 }, 0);
  check("being sick again is worth saying", /sick/.test(c.update({ ...asleep, vomits: 3 }, 10).say ?? ""));
}

// 5. A patient found under never "stops answering": he was never heard to. A new patient reads as
//    awake until the engine's first step, on the plain call and under the shared controls alike.
{
  const rt = createPatientRuntime("od");
  rt.arrive();
  const said = [];
  for (let i = 0; i < 600; i++) { rt.update(1 / 60); said.push(...rt.takeChanges()); }
  check("arriving before the first step tells of no going under",
    !said.some((c) => c.kind === "wentUnder"), said.map((c) => c.kind).join(","));

  const st = { scen: "od", t: 0, doses: [], given: {}, done: {}, activePatientId: null, onSceneAt: null, fired: {}, ...SCEN.od.seed() };
  physio(st);
  const hosted = createPatientRuntime("od", { host: { state: () => st, set: (k, v) => { st[k] = v; }, arrive: () => {} } });
  hosted.update(0.1);
  st.t = 60; st.onSceneAt = 60; physio(st); // the shared controls put the crew on scene
  hosted.update(0.1);
  const told = hosted.takeChanges();
  check("arriving under the shared controls tells of no going under",
    !told.some((c) => c.kind === "wentUnder"), told.map((c) => c.kind).join(","));
}

console.log(`verifyArrivalQuiet: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
