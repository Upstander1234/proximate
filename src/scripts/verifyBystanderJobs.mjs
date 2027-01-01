// verifyBystanderJobs.mjs: W301 giving a bystander a job. Pure Node.
import { JOBS, JOB_IDS, createBystanderJobs, jobMenu } from "../sim3d/call/bystanderJobs.js";

let pass = 0, fail = 0;
const ok = (name, cond, info = "") => { cond ? pass++ : fail++; console.log(`${cond ? "PASS" : "FAIL"} ${name}${info ? "  " + info : ""}`); };

// ---- all four jobs exist -------------------------------------------------------------------
{
  ok("four jobs are offered", JOB_IDS.length === 4 && JOB_IDS.every((id) => JOBS[id]?.label));
  ok("the jobs are light, meet fire, fluid bag and medicines",
    /light/.test(JOBS.light.label) && /fire crew/.test(JOBS.meetFire.label) && /fluid bag/.test(JOBS.fluidBag.label) && /medicines/.test(JOBS.gatherMeds.label));
}

// ---- the person walks, does the job, and the line says what they are doing -------------------
for (const id of JOB_IDS) {
  let t = 100;
  const jobs = createBystanderJobs({ now: () => t, walkSeconds: 2.5, jobSeconds: 8 });
  const asked = jobs.ask(id);
  ok(`${id}: accepted with movement before its line`, asked.ok && asked.phase === "walking" && /walk/i.test(asked.movement) && asked.lineAfterAction === true);
  ok(`${id}: line says where they are going`, /going to/i.test(asked.line), asked.line);
  const early = jobs.update(101);
  ok(`${id}: still walking after a second`, early.phase === "walking" && jobs.status === "walking");
  t = 103;
  const working = jobs.update(t);
  ok(`${id}: arrives and does the job`, working.phase === "working" && jobs.status === "working");
  ok(`${id}: working line says what they are doing`, /light|door|bag|medicines/i.test(working.line), working.line);
  ok(`${id}: visible action names the place`, /beside|door|side|cabinet/.test(working.place), working.place);
  ok(`${id}: active job is exposed for the scene`, jobs.active?.id === id && jobs.doing()?.phase === "working");
  const ended = jobs.clear();
  ok(`${id}: clearing the call ends the job`, ended.ok && ended.reason === "callCleared" && jobs.active === null && jobs.status === "idle");
  ok(`${id}: no job remains after clearing`, jobs.update(120) === null);
}

// ---- taking the item back ends a job ---------------------------------------------------------
{
  let t = 0;
  const jobs = createBystanderJobs({ now: () => t });
  ok("holding the light starts", jobs.ask("light").ok);
  t = 5; jobs.update();
  const wrong = jobs.takeBack("fluidBag");
  ok("taking back the wrong item does nothing", wrong.ok === false && jobs.active?.id === "light");
  const back = jobs.takeBack("light");
  ok("taking the light back ends the job", back.ok && back.reason === "takenBack" && /back/i.test(back.line) && jobs.active === null);
  t = 6;
  ok("holding the fluid bag starts separately", jobs.ask("fluidBag").ok);
  const bag = jobs.takeBack();
  ok("the bag can be taken back", bag.ok && bag.reason === "takenBack" && jobs.active === null);
  ok("nothing to take back when idle", jobs.takeBack().ok === false);
}

// ---- a job they cannot do gets a short refusal -----------------------------------------------
{
  let t = 0;
  let hands = false, door = true, item = true, meds = true;
  const jobs = createBystanderJobs({
    spareHands: () => hands, atDoor: () => door,
    itemAvailable: () => item, medsAvailable: () => meds, now: () => t,
  });
  const noHands = jobs.ask("light");
  ok("no spare hands is refused shortly", noHands.ok === false && noHands.why === "no spare hands" && /hands are full/.test(noHands.line));
  ok("a refusal leaves no active job", jobs.active === null && jobs.refusal?.jobId === "light");
  door = false;
  const wrongPlace = jobs.ask("meetFire");
  ok("wrong place is refused for meeting the fire crew", wrongPlace.ok === false && wrongPlace.why === "wrong place" && /door/.test(wrongPlace.line));
  ok("meeting the fire crew does not need free hands", (() => { hands = true; door = true; return jobs.ask("meetFire").ok; })());
  ok("busy bystander refuses a second job", jobs.ask("fluidBag").ok === false && /already doing/.test(jobs.ask("fluidBag").line));
  jobs.clear(); hands = true;
  item = false;
  ok("missing light is refused", jobs.ask("light").ok === false && /don't have/.test(jobs.ask("light").line));
  meds = false;
  ok("unknown medicines are refused", jobs.ask("gatherMeds").ok === false && /don't know where/.test(jobs.ask("gatherMeds").line));
  ok("unknown job is refused", jobs.ask("dance").ok === false);
  ok("a cleared call refuses a job", jobs.ask("meetFire", { callCleared: true }).ok === false && /call's over/.test(jobs.ask("meetFire", { callCleared: true }).line));
}

// ---- menu helper mirrors availability without starting anything ------------------------------
{
  const jobs = createBystanderJobs();
  const full = jobMenu(jobs, { hasSpareHands: false, atDoor: false, medsAvailable: false, items: { light: true } });
  ok("the menu disables jobs that cannot be done", full.find((j) => j.id === "light")?.disabled && full.find((j) => j.id === "meetFire")?.disabled && full.find((j) => j.id === "gatherMeds")?.disabled);
  ok("but keeps a job that can be done enabled", !jobMenu(jobs, { hasSpareHands: true, atDoor: false, medsAvailable: false }).find((j) => j.id === "fluidBag")?.disabled);
  ok("the menu has every job", full.length === JOB_IDS.length);
  jobs.ask("meetFire");
  ok("a busy bystander has every job disabled in the menu", jobMenu(jobs, {}).every((j) => j.disabled));
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
