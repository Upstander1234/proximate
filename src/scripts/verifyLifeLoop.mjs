// Rules check for src/campaign/life.js (the Zero-To-Hero open week and its EMS jobs).
// Run: node src/scripts/verifyLifeLoop.mjs
import {
  newLife, doActivity, travel, wait as waitRaw, statGain, startableShift, nextShift, blockedReason, ACTIVITIES, dayName, clock, ageOn,
  RENT, JOBS, PATHS, applyBlock, applyJob, quitJob, workShift, finishCallShift, readiness, shiftQueue,
  classNow, attendClass, nextClass, dateText, seasonOf, yearOf, COURSES, courseBlock, enrollCourse, courseSessionNow,
  attendCourse, advance, tireMult,
} from "../campaign/life.js";
import { modesFor } from "../campaign/transport.js";
import { dueInterrupt, waitingHere, resolveEvent, eventById } from "../campaign/storyEvents.js";
import { SCEN } from "../data/scenarios.js";
// Content packs (inheritance, family emergencies, workplace injuries and so on) roll rng in their
// hooks, and the shift hooks default to Math.random (finishCallShift and workShift take no rng
// argument). Pin the stream for this whole check so every base-rule result below is deterministic;
// the packs keep their own coverage in their own suites.
Math.random = () => 0.999;
const wait = (g, hours) => waitRaw(g, hours, () => 0.999);

let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log(`${c ? "PASS" : "FAIL"}  ${m}`); };
const base = (o = {}) => ({ level: "layperson", fatigue: 10, money: 250, reputation: 0, morale: 50,
  fitness: 10, knowledge: 10, confidence: 10, ambition: 10,
  // a university student who already holds the First Aid card and has joined PATROL (new saves start with neither)
  life: { ...newLife(), jobs: ["patrol"], certs: ["firstaid"] }, ...o });
const act = (id) => ACTIVITIES.find((a) => a.id === id);

// Clock, travel, activities, needs
let g = base();
ok(dayName(57) === "Monday" && dateText(57) === "Monday, Fall 1, Year 1" && ageOn(g.life.day, g.life.birthDay) === 18
  && clock(7.5) === "07:30", "opening day is Monday, Fall 1, and the player is 18");
g = travel(g, "library");
const libraryWalk = modesFor(base(), "library").find((mode) => mode.mode === "walk");
ok(g.life.location === "library" && Math.abs(g.life.hour - (7 + libraryWalk.hours)) < 1e-9,
  "walking travel uses the transport map time");
ok(blockedReason(act("study"), g) === "Closed", "library closed before 08:00");
g = doActivity(wait(g, 1), "study");
ok(g.knowledge === 12 && Math.abs(g.life.hour - (8 + libraryWalk.hours + 3)) < 1e-9,
  `study: +2 knowledge over 3 h (${g.knowledge}, ${clock(g.life.hour)})`);
ok(g.fatigue > 10 && g.life.satiety < 70, "awake time tires you and makes you hungry");
ok(statGain(10, 2) === 2 && statGain(37.5, 2) === 1 && statGain(50, 2) === 0, "stat gains taper past 25 and stop at 50");
let h = base(); h.life.satiety = 10; h = wait(travel(h, "library"), 1);
ok(blockedReason(act("study"), h) === "Too hungry", "too hungry to study");
h = travel(base({ fatigue: 90 }), "gym");
ok(blockedReason(act("lift"), h) === "Too tired", "too tired to lift");
let z = base({ fatigue: 80 }); z.life.hour = 22; z = doActivity(z, "sleep");
ok(z.life.day === 58 && z.life.hour === 7 && z.fatigue < 30, `sleep to 07:00 clears fatigue (fatigue ${z.fatigue})`);

// Rent
let w = wait(base({ money: 400 }), 24 * 7);
ok(w.money === 400 - RENT - PATHS.university.tuition && w.life.rentDueDay === 70, `Sunday rent and tuition deducted (money ${w.money})`);
let p = wait(base({ money: 20 }), 24 * 7);
ok(p.life.rentLate === 1 && p.money === 20, "unpaid rent goes late instead of negative");

// Jobs: every job is EMS work, every call pool names real scenarios
ok(Object.values(JOBS).every((j) => j.calls === "ch1" || !j.calls || j.calls.every((s) => SCEN[s])), "every job call pool uses real scenarios");
ok(Object.values(JOBS).every((j) => j.calls || j.work), "every job either runs calls or does shift work");
ok(applyBlock(base(), "ems911") === "Needs EMT certification", "911 EMT needs EMT certification");
ok(applyBlock(base(), "cprAide") === "Needs knowledge 13", "CPR aide needs knowledge 13");
ok(applyBlock(base({ level: "emt" }), "ems911") === "Needs reputation 10", "911 EMT needs reputation 10");
ok(applyBlock(base({ level: "emt" }), "edTech") === "Clashes with PATROL volunteer", "jobs can't overlap in the schedule");
const cc = (o = {}) => base({ ...o, life: { ...newLife("community"), certs: ["firstaid"] } });
let emt = applyJob(cc({ level: "emt", reputation: 15 }), "ift");
ok(emt.life.jobs.includes("ift"), "hired as an IFT EMT");
emt = quitJob(emt, "ift");
ok(!emt.life.jobs.includes("ift") && emt.reputation === 13, "quitting costs a little reputation");

// Shifts
let s = travel(wait(base(), 5), "station");
ok(startableShift(s.life) === "patrol", "Monday 13:00 at the station: PATROL shift can start");
let m = wait(base(), 8);
ok(m.life.missesThisWeek.patrol === 1 && m.reputation === -8, "missing a shift costs reputation");
ok(nextShift(m.life).day === 59, "next shift after a missed Monday is Wednesday");

let c = base({ knowledge: 14 }); c = applyJob(c, "cprAide");
c.life.day = 58; c.life.hour = 17.5; c = travel(c, "gym");
ok(startableShift(c.life) === "cprAide", "Tuesday 18:00 at the rec center: CPR aide shift can start");
// CPR aide shift: 3h at $16/h = $48. Start at 18:00 exactly for full pay.
c.life.hour = 18;
const before = c.money; c = workShift(c, "cprAide");
ok(c.money === before + 48 && c.life.hour === 21 && c.life.career.cprAide === 2, `CPR aide shift: 3 h, +$48, career points (money ${c.money}, before ${before}, hour ${c.life.hour}, ${c.life.log.slice(-3).map((l) => l.text).join(" | ")})`);

let f = base(); f = travel(f, "station"); f = finishCallShift(f, "patrol");
ok(f.life.hour === 21 && f.money === 250 + 96 && f.life.worked.patrol === 57,
  `after a PATROL call shift: 21:00, $96 stipend, not missed (money ${f.money})`);
ok(shiftQueue("ems911").length === 3 && shiftQueue("eventMedic").length === 2, "call shifts draw the right number of calls");

// Weekly review (LoSeSb-style readiness)
ok(readiness(base({ knowledge: 30, confidence: 20 }), "ems911").label === "Safe", "well-read EMT is safe on the 911 job");
ok(readiness(base(), "medic911").label === "Out of your depth", "a new provider is out of their depth as a paramedic");
let r = applyJob(cc({ level: "emt", reputation: 15 }), "ift");
r = wait(r, 24 * 7);
ok(!r.life.jobs.includes("ift") && r.life.log.some((l) => /let you go after two no-shows/.test(l.text)), "two no-shows in a week: let go at the Sunday review");
let pv = wait(base(), 24 * 7);
ok(pv.life.jobs.includes("patrol") && pv.life.log.some((l) => /warned you/.test(l.text)), "PATROL is a volunteer post: warned, not dropped");

// Life paths and school
ok(["university", "community", "workforce"].every((p) => newLife(p).jobs.length === 0),
  "every path starts with no job: the First Aid card comes first");
ok(applyBlock(cc(), "patrol") === "Only for university students", "PATROL is only for university students");
ok(applyBlock(base({ level: "emt", reputation: 15 }), "ift") === "Clashes with your university classes", "university classes block weekday jobs");
ok(applyBlock(cc({ knowledge: 14 }), "cprAide") === "Clashes with your evening classes", "evening classes block the Tue/Thu CPR job");
ok(applyBlock(base({ knowledge: 14, life: newLife("workforce") }), "fleetPorter") === null, "a worker can take the weekday fleet porter job");
let u = travel(wait(base(), 1.5), "lecture");
ok(classNow(u.life), "08:30 Monday at the lecture halls: class can start");
u = attendClass(u);
ok(u.life.hour === 12 && u.knowledge === 11.5 && u.life.school.attended === 1, `class: until 12:00, +1.5 knowledge (${clock(u.life.hour)}, ${u.knowledge})`);
let sk = wait(base(), 3);
ok(sk.life.school.missed === 1 && sk.life.school.standing === 64 && sk.life.log.some((l) => /skipped/.test(l.text)), "skipping class costs standing");
ok(nextClass(sk.life).day === 58, "next class after a skipped Monday is Tuesday");
let broke = wait(base({ money: 0 }), 24 * 7);
ok(broke.debt === PATHS.university.tuition, `unpaid tuition goes on the student loan (debt ${broke.debt})`);
ok(broke.life.log.some((l) => /Academic warning/.test(l.text)), "missing a week of classes brings an academic warning");
let wf = wait(base({ money: 400, life: newLife("workforce") }), 24 * 7);
ok(wf.money === 400 - RENT && !wf.life.school, "no tuition or classes when working instead");

// ── Calendar, courses, stamina and burnout, story events (docs/life_sim_design.md) ──
ok(dateText(57) === "Monday, Fall 1, Year 1" && seasonOf(85) === "Winter" && yearOf(113) === 2, "28-day seasons, 4 to a year");
let n0 = base({ money: 500, life: newLife("workforce") });
ok(n0.life.jobs.length === 0 && applyBlock(n0, "volunteerRescue") === "Needs a First Aid and CPR card", "new save: no job, volunteering needs a First Aid card");
ok(courseBlock(n0, "emt") === "Needs First Aid and CPR card", "EMT course needs the First Aid card");
let fa = enrollCourse(n0, "firstaid");
ok(fa.money === 440 && fa.life.course.startDay === 62, "First Aid: $60, this Saturday");
fa = travel(advance(fa, 5 * 24 + 1), "gym");
ok(courseSessionNow(fa.life), "Saturday 08:30 at the Rec Center: the session can start");
fa = advance(attendCourse(fa), 24);
ok(fa.life.certs.includes("firstaid") && !applyBlock(fa, "volunteerRescue"), "card earned; volunteering opens");
let emtG = enrollCourse({ ...fa, money: 300 }, "emt");
ok(emtG.life.course.startDay === 85 && emtG.debt === 800, `EMT starts next season; fees past savings go on a loan (debt ${emtG.debt})`);
const C = COURSES.emt;
while (emtG.life.day <= emtG.life.course?.endDay || emtG.life.course) {
  if (!emtG.life.course) break;
  const d = emtG.life.day;
  if (d >= emtG.life.course.startDay && C.days.includes((d - 1) % 7)) emtG = attendCourse(travel(advance(emtG, ((C.start - 0.5 - emtG.life.hour) + 24) % 24), "college"));
  emtG = { ...advance(emtG, 24 - emtG.life.hour + 7), knowledge: 28 }; emtG.life.satiety = 80;
}
ok(emtG.level === "emt" && emtG.life.certs.includes("emt"), `full attendance and good knowledge pass the EMT exam (${emtG.life.coursesDone.at(-1)?.score})`);
let skip = enrollCourse({ ...fa, money: 2000 }, "emr");
skip = advance(skip, 60 * 24);
ok(skip.level === "layperson" && /dropped/.test(skip.life.log.map((l) => l.text).join(" ")), "skipping every session gets you dropped");
ok(tireMult({ stamina: 100 }) < tireMult({ stamina: 40 }) && tireMult({ stamina: 40, burnout: 80 }) > tireMult({ stamina: 40 }), "stamina tires you less; burnout erodes it");
let bo = base(); bo.life.burnout = 30; bo = advance(bo, 24);
ok(bo.life.burnout === 24, "a day off brings burnout down");
let ev = base({ life: { ...newLife("workforce"), day: 1 } });
ok(dueInterrupt(ev)?.id === "arrival", "the authored moving-day event still triggers on its configured date");
ev = resolveEvent(ev, "arrival", 0); ev = advance(travel(ev, "park"), 10);
ok(dueInterrupt(ev)?.id === "diner_collapse", "the first evening: the diner collapse");
ev = resolveEvent(ev, "diner_collapse", 0);
ok(ev.life.location === "diner" && ev.relationships?.dana?.friendship === 8 && ev.life.flags.calledAtDiner, "the choice lands: at the diner, Dana met, flag set");
ev = travel(ev, "home");
ok(!waitingHere(ev).some((e) => e.id === "flyer"), "no flyer the same day");
ev = { ...ev, life: { ...ev.life, day: ev.life.day + 1, hour: 9 } };
ok(waitingHere(ev).some((e) => e.id === "flyer"), "the flyer waits at home");
let hot = base(); hot.life.burnout = 90; hot.life.seen = { arrival: 1, diner_collapse: 1 };
ok(dueInterrupt(hot)?.id === "burnout_crisis", "burnout 90 forces the crisis");

// Season-boundary event windows: day 28 is the last day of a 28-day season
const when = (id, day) => eventById(id).when(base({ life: { ...newLife("workforce"), day, jobs: ["patrol"] } }));
ok(when("pat_finals_stress", 28) && when("pat_graduation", 28) && when("lib_weekend_crowd", 28),
  "finals and commencement windows include the last day of the season");
ok(!when("pat_finals_stress", 22) && when("pat_finals_stress", 23),
  "the finals window's first in-season day is unchanged");
ok(!when("pat_move_in", 84) && when("pat_move_in", 57),
  "move-in is skipped on the last day of Fall, offered on its first days");

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
