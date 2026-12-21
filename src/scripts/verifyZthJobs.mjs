// Job and course eligibility regressions from the 2026-12-14 Zero-To-Hero click-test.
import { newLife, JOBS, COURSES, applyBlock, applyJob, enrollCourse, nextShift, startableShift, scheduledToday, workShift, CERT_NAME } from "../campaign/life.js";

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log("FAIL", m); } };
const g = (o = {}, life = {}) => ({ level: "none", reputation: 0, money: 500, fitness: 20, knowledge: 20, fatigue: 0, confidence: 10, ambition: 10,
  ...o, life: { ...newLife("university"), certs: ["firstaid"], ...life } });
const car = { bike: null, car: "beater", license: { suspendedUntil: 0 }, tickets: [] };

// PATROL fits around university classes, through applyBlock (never inject jobs).
ok(applyBlock(g(), "patrol") === null, `student with a card can join PATROL: ${applyBlock(g(), "patrol")}`);
ok(applyBlock(g({}, { certs: [] }), "patrol") !== null, "no card, no PATROL");

// Barback needs 21.
ok(applyBlock(g(), "barback") === "You must be 21 or older", "18-year-old cannot tend bar");
ok(applyBlock(g({}, { day: newLife().day + 112 * 3 }), "barback") === null, "a 21-year-old can");

// Gig driving needs a vehicle and has no fixed hours.
ok(applyBlock(g(), "rideshareDriver") === "Needs a car", "rideshare needs a car");
ok(applyBlock(g(), "deliveryDriver") === "Needs a car or a bike", "delivery needs wheels");
ok(applyBlock(g({}, { transport: car }), "rideshareDriver") === null, "owner of a car can drive");
const hired = applyJob(g({}, { transport: car }), "rideshareDriver").life.log.at(-1).text;
ok(/your own hours/.test(hired) && !/00:00/.test(hired), `gig hire log: ${hired}`);

// A one-day class on its own weekday before 09:00 is today; after it, next week.
const sat = 62; // day 57 is a Monday, so 62 is a Saturday
const s1 = enrollCourse(g({}, { certs: [], day: sat, hour: 7 }), "firstaid");
ok(s1.life.course?.startDay === sat, `signup at 07:00 Saturday books today (${s1.life.course?.startDay})`);
const s2 = enrollCourse(g({}, { certs: [], day: sat, hour: 10 }), "firstaid");
ok(s2.life.course?.startDay === sat + 7, "signup at 10:00 books next week");

// An early start ends at the shift's end and pays only the shift.
const early = g({}, { jobs: ["stocker"], day: 58, hour: 17, location: "grocery" });
ok(startableShift(early.life) === "stocker", "early arrival can start");
const done = workShift(early, "stocker");
ok(done.life.hour === 23, `early start ends 23:00 (got ${done.life.hour})`);
ok(Math.abs(done.money - (500 + 75)) < 0.01, `early start pays 5 h (${done.money})`);
const late = workShift(g({}, { jobs: ["stocker"], day: 58, hour: 19, location: "grocery" }), "stocker");
ok(late.life.hour === 23 && Math.abs(late.money - (500 + 60)) < 0.01, `late start loses pay (${late.money})`);

// Readable certificate names.
for (const id of ["cna", "deescalation", "dispatchBasics", "pharmacyTech", "phlebotomy"]) ok(CERT_NAME[id], `name for ${id}`);
for (const [id, j] of Object.entries(JOBS)) for (const c of [j.cert, ...(j.certAny || [])]) if (c) ok(CERT_NAME[c] || !/[a-z][A-Z]/.test(c), `${id}: raw cert id ${c}`);

// Seasons and rotations.
ok(!scheduledToday(JOBS.ac_ski, sat), "ski patrol is off in fall");
ok(scheduledToday(JOBS.ac_ski, sat + 28), "ski patrol runs in winter");
ok(nextShift(g({}, { jobs: ["ac_ski"] }).life) === null, "no next shift off season");
ok(scheduledToday(JOBS.ac_offshore, 1) && !scheduledToday(JOBS.ac_offshore, 15) && scheduledToday(JOBS.ac_offshore, 29), "14 on, 14 off");
ok(scheduledToday(COURSES.paramedic, 57), "a multi-season course is still scheduled");

// Wilderness jobs.
const emt = (certs) => g({ level: "emt" }, { path: "workforce", certs });
ok(/Wilderness/.test(applyBlock(emt(["emt"]), "ac_wildland") || ""), "wildland needs WFR or WEMT");
ok(applyBlock(emt(["emt", "wemt"]), "ac_wildland") === null, "WEMT qualifies");
ok(applyBlock(emt(["emt"]), "ac_admin") !== null, "no new EMT runs operations");

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
