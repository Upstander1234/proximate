// verifyFireCrewJobs.mjs: W316. The fire crew picks a job from the scene state, does it on their
// own timing, with a radio line and a visible body. Pure rules plus source wiring and scope guard.
import { chooseFireJob, fireCrewCan, createFireCrewJob, FIRE_JOBS } from "../sim3d/call/fireCrewJobs.js";
import { readFileSync } from "node:fs";

let pass = 0, fail = 0;
const check = (name, ok, detail = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? "  " + detail : ""}`); };
const callSrc = readFileSync(new URL("../sim3d/game/call3d.js", import.meta.url), "utf8");
const viewSrc = readFileSync(new URL("../sim3d/people/policeView.js", import.meta.url), "utf8");

check("protocol picks compressions when the player is alone with an arrest",
  chooseFireJob({ cardiacArrest: true, playerCompressing: true, partnerCompressing: false, playerAlone: true,
    cspineNeeded: true, doorBlocked: true }) === "compressions");
check("a partner already on the chest keeps the player from being alone", chooseFireJob({ cardiacArrest: true, partnerCompressing: true, playerAlone: false }) !== "compressions");
check("then the head when c-spine needs holding", chooseFireJob({ cspineNeeded: true, headHeld: false, doorBlocked: true }) === "head");
check("no head job when somebody already holds it", chooseFireJob({ cspineNeeded: true, headHeld: true, doorBlocked: true }) === "door");
check("then a blocked door", chooseFireJob({ doorBlocked: true, patientNeedsLift: true }) === "door");
check("then lifting with the crew", chooseFireJob({ patientNeedsLift: true, gearWaiting: true }) === "lift");
check("then carrying the gear", chooseFireJob({ gearWaiting: true }) === "gear");
check("nothing to do chooses nobody", chooseFireJob({}) === null);
check("all five jobs are in the protocol list", ["compressions", "head", "door", "lift", "gear"].every((j) => FIRE_JOBS[j] && FIRE_JOBS[j].radio));

for (const job of ["drug", "give epinephrine", "start an IV", "airway", "shock", "splint", "needle chest"]) {
  check(`refuses out-of-scope job: ${job}`, !fireCrewCan(job));
}
for (const job of ["compressions", "head", "door", "lift", "gear"]) check(`allows trained job: ${job}`, fireCrewCan(job));

{
  const notes = [], events = [], started = [], done = [];
  let t = 50;
  const fc = createFireCrewJob({ now: () => t, note: (x) => notes.push(x), record: (k, x) => events.push({ k, ...x }),
    onStart: (j) => started.push(j), onDone: (j) => done.push(j), rng: () => 0.5 });
  const job = fc.start(null, { cardiacArrest: true, playerCompressing: true, partnerCompressing: false, playerAlone: true });
  check("the crew starts the job protocol chose", job === "compressions" && fc.phase === "working");
  check("the radio line goes out once", notes.filter((n) => /Engine crew:/.test(n)).length === 1 && /compressions/.test(notes[0]));
  check("the body is shown doing the job", fc.state.body === "compressions" && started[0] === "compressions");
  check("it runs on the crew's own timing", fc.update(t + 1) === null && t + 1 < fc.state.doneAt);
  t = fc.state.doneAt + 0.01;
  check("the job finishes and reports", fc.update(t) === "compressions" && fc.phase === "done" && done[0] === "compressions"
    && events.some((e) => e.k === "fireJob" && e.phase === "done"));
  const refused = createFireCrewJob({ record: (k, x) => events.push({ k, ...x }) });
  check("an out-of-scope job is refused and recorded", refused.start("shock", {}) === null && events.some((e) => e.k === "fireJob" && e.refused));
}
{
  check("call3d picks a fire job from scene state and starts it when the engine arrives",
    /createFireCrewJob/.test(callSrc) && /chooseFireJob\(\{ cardiacArrest/.test(callSrc) && /stepFireCrew/.test(callSrc)
    && /createFireCrewJob[\s\S]*?onStart: \(job\)/.test(callSrc));
  check("call3d uses the existing paths for compressions, head, door and cot lifting",
    /patientRt\?\.give\("cpr"\)/.test(callSrc) && /give\("cspine"\)/.test(callSrc) && /setDoor\("apt2a", true/.test(callSrc)
    && /helper: onCot\(\) \|\| fireCrew\?\.job === "lift"/.test(callSrc));
  check("the crew is drawn doing the job and the radio line is in the call feed",
    /backupViews\.engine\?\.work\?\./.test(callSrc) && /work\(job, at/.test(viewSrc) && /spec\.radio/.test(callSrc) === false
    && /note\(spec\.radio\)/.test(readFileSync(new URL("../sim3d/call/fireCrewJobs.js", import.meta.url), "utf8")));
  check("the W073 fact guard is untouched and still referenced", /truthfulLine/.test(readFileSync(new URL("../dialogue/dialogueFactGuard.js", import.meta.url), "utf8")));
  check("no em dashes in the fire crew lines", !Object.values(FIRE_JOBS).some((j) => j.radio.includes("\u2014") || j.label.includes("\u2014")));
}
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
