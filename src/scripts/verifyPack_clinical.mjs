// Rules check for src/campaign/content/clinical.js
// Run: node src/scripts/verifyPack_clinical.mjs
import clinicalPack from "../campaign/content/clinical.js";
import { E } from "../campaign/events/dsl.js";

let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log(`${c ? "PASS" : "FAIL"}  ${m}`); };
const deepEqual = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// Seeded RNG for deterministic tests
function makeRng(seed = 12345) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

// Base game state matching verifyLifeLoop.mjs style
function base(overrides = {}) {
  return {
    level: "emt",
    fatigue: 10,
    money: 500,
    reputation: 10,
    morale: 50,
    fitness: 14,
    knowledge: 14,
    confidence: 12,
    ambition: 10,
    stamina: 40,
    burnout: 0,
    life: {
      day: 10,
      hour: 10,
      location: "home",
      satiety: 70,
      mood: 60,
      rentDueDay: 7,
      rentLate: 0,
      path: "workforce",
      jobs: [],
      worked: {},
      missesThisWeek: {},
      shiftsMissed: 0,
      career: {},
      stamina: 40,
      burnout: 0,
      workStreak: 0,
      workedToday: false,
      certs: ["firstaid", "emt"],
      course: null,
      coursesDone: [],
      flags: {},
      seen: {},
      callsRun: 30,
      pantry: 4,
      lastDone: {},
      closet: {},
      deliveries: [],
      clinical: {},
      log: [],
    },
    ...overrides,
  };
}

// Apply an E()-style event choice's effects/flags to a state, mirroring
// storyEvents.resolveEvent but reduced to the fields this pack's choices touch.
function applyChoice(g, choice) {
  const life = { ...g.life };
  life.mood = Math.max(0, Math.min(100, life.mood + (choice.effects?.mood || 0)));
  life.fatigue = Math.max(0, Math.min(100, life.fatigue + (choice.effects?.fatigue || 0)));
  life.burnout = Math.max(0, Math.min(100, life.burnout + (choice.effects?.burnout || 0)));
  const out = {
    ...g,
    life,
    money: (g.money || 0) + (choice.effects?.money || 0),
    confidence: Math.round(((g.confidence ?? 10) + (choice.effects?.confidence || 0)) * 10) / 10,
    ambition: Math.round(((g.ambition ?? 10) + (choice.effects?.ambition || 0)) * 10) / 10,
    flags: { ...(g.life.flags || {}), ...(choice.flags || {}) },
  };
  if (choice.reputation) out.reputation = Math.max(-100, Math.min(100, (out.reputation || 0) + choice.reputation));
  return out;
}

// Helper to check no em/en dashes in player-facing strings
function checkNoDashes(obj, path = "") {
  if (typeof obj === "string") {
    return !obj.includes("\u2014") && !obj.includes("\u2013");
  }
  if (Array.isArray(obj)) {
    return obj.every((v, i) => checkNoDashes(v, `${path}[${i}]`));
  }
  if (obj && typeof obj === "object") {
    return Object.entries(obj).every(([k, v]) => checkNoDashes(v, `${path}.${k}`));
  }
  return true;
}

// Helper to verify a hook returns new object and leaves input deep-equal to clone
function verifyHookPure(hook, g, rng, hookName) {
  const clone = JSON.parse(JSON.stringify(g));
  const result = hook(g, rng);
  const inputUnchanged = deepEqual(g, clone);
  const returnsNew = result !== g;
  ok(inputUnchanged && returnsNew, `${hookName} is pure (input unchanged, returns new object)`);
  return result;
}

console.log("=== Pack structure ===");
ok(clinicalPack.id === "clinical", "pack id is clinical");
ok(typeof clinicalPack.locations === "object", "has locations");
ok(typeof clinicalPack.geo === "object", "has geo");
ok(typeof clinicalPack.jobs === "object", "has jobs");
ok(Array.isArray(clinicalPack.activities), "has activities array");
ok(Array.isArray(clinicalPack.events), "has events array");
ok(typeof clinicalPack.hooks === "object", "has hooks");
ok(typeof clinicalPack.status === "function", "has status function");
ok(typeof clinicalPack.panels === "object", "has panels");

console.log("\n=== Locations and geo ===");
const locKeys = Object.keys(clinicalPack.locations);
const geoKeys = Object.keys(clinicalPack.geo);
ok(locKeys.length === geoKeys.length, `location count (${locKeys.length}) matches geo count (${geoKeys.length})`);
for (const k of locKeys) {
  ok(!!clinicalPack.geo[k], `geo entry exists for ${k}`);
  const geo = clinicalPack.geo[k];
  ok(typeof geo.x === "number" && typeof geo.y === "number" && typeof geo.district === "string", `${k} geo has x, y, district`);
  ok(["campus", "downtown", "riverside", "eastside", "industrial"].includes(geo.district), `${k} district is valid`);
}

console.log("\n=== Jobs ===");
const jobKeys = Object.keys(clinicalPack.jobs);
const expectedJobs = ["cna", "medicalScribe", "skiPatrol", "parkRangerEmr", "campMedic", "fireExplorer", "volunteerFire"];
for (const j of expectedJobs) {
  ok(!!clinicalPack.jobs[j], `job ${j} exists`);
  const job = clinicalPack.jobs[j];
  ok(typeof job.name === "string", `${j} has name`);
  ok(typeof job.employer === "string", `${j} has employer`);
  ok(typeof job.location === "string", `${j} has location`);
  ok(job.location === "hospital" || job.location === "cnaClassroom" || job.location === "skiPatrolHut" || job.location === "rangerStation" || job.location === "campMedicCabin" || job.location === "fireExplorerRoom" || job.location === "volunteerFireBay", `${j} location is in pack or life.js`);
  if (j === "edTech") {
    ok(job.cert === "emt", "edTech requires EMT");
    ok(job.ems === true, "edTech is EMS");
  }
  if (j === "cna") {
    ok(job.cert === "cna", "cna requires CNA cert");
    ok(job.ems === false, "cna is non-EMS");
  }
  if (j === "medicalScribe") {
    ok(job.ems === false, "medicalScribe is non-EMS");
  }
  if (j === "skiPatrol") {
    ok(job.cert === "emr", "skiPatrol requires EMR");
    ok(job.ems === false, "skiPatrol is non-EMS");
  }
  if (j === "parkRangerEmr") {
    ok(job.cert === "emr", "parkRangerEmr requires EMR");
  }
  if (j === "campMedic") {
    ok(job.cert === "emr", "campMedic requires EMR");
  }
  if (j === "fireExplorer") {
    ok(job.volunteer === true, "fireExplorer is volunteer");
  }
  if (j === "volunteerFire") {
    ok(job.volunteer === true, "volunteerFire is volunteer");
  }
}

console.log("\n=== Activities ===");
const activityIds = clinicalPack.activities.map((a) => a.id);
const expectedActivities = ["cnaCourse", "cnaExam", "pathPlanner", "careerStep", "aclsCourse", "palsCourse", "phtlsCourse", "cprInstructorCourse", "hazmatAwarenessCourse", "ics100Course", "ics200Course", "certRenewal"];
for (const a of expectedActivities) {
  ok(activityIds.includes(a), `activity ${a} exists`);
  const act = clinicalPack.activities.find((x) => x.id === a);
  ok(Array.isArray(act.at) && act.at.length > 0, `${a} has at locations`);
  for (const loc of act.at) {
    const inPack = !!clinicalPack.locations[loc];
    // Could also be in life.js LOCATIONS but we can't import it here
    ok(inPack || ["hospital", "careerCenter", "library", "home", "gym", "ems4", "dispatch", "fireExplorerRoom"].includes(loc), `${a} location ${loc} exists in pack or known life.js`);
  }
  if (act.block) {
    ok(typeof act.block === "function", `${a} block is function`);
  }
  if (act.run) {
    ok(typeof act.run === "function", `${a} run is function`);
  }
}

// Test CNA course block logic
console.log("\n=== CNA Course Logic ===");
let g = base();
g.life.clinical = {};
const cnaCourse = clinicalPack.activities.find((a) => a.id === "cnaCourse");
ok(cnaCourse.block(g) === null, "cnaCourse available for non-CNA");
g.life.certs = ["cna"];
ok(cnaCourse.block(g) === "You are already a CNA", "cnaCourse blocked for CNA");
g = base();
g.life.course = { id: "emt" };
ok(cnaCourse.block(g) === "You are already enrolled in a course", "cnaCourse blocked when enrolled");

// Test CNA exam block logic
g = base();
g.life.clinical = { cnaExamReady: false };
const cnaExam = clinicalPack.activities.find((a) => a.id === "cnaExam");
ok(cnaExam.block(g) === "Complete the training program first", "cnaExam blocked when not ready");
g.life.certs = ["cna"];
ok(cnaExam.block(g) === "You are already a CNA", "cnaExam blocked for CNA");
g.life.clinical.cnaExamReady = true;
g.life.certs = ["emt"];
ok(cnaExam.block(g) === null, "cnaExam available when ready");

// Test cert courses block logic
console.log("\n=== Cert Course Logic ===");
g = base();
g.life.certs = ["firstaid"]; // Only firstaid, no EMT
const aclsCourse = clinicalPack.activities.find((a) => a.id === "aclsCourse");
ok(aclsCourse.block(g) === "Needs EMT or Paramedic certification", "ACLS blocked without EMT/paramedic");
g.life.certs = ["emt"];
ok(aclsCourse.block(g) === null, "ACLS available with EMT");
g.life.clinical = { certs: ["acls"], certExpiry: { acls: g.life.day + 100 } };
ok(aclsCourse.block(g) === "Your ACLS is current", "ACLS blocked when current");
g.life.clinical.certExpiry.acls = g.life.day - 10;
ok(aclsCourse.block(g) === null, "ACLS available when expired");

// Test CPR instructor course
g = base();
g.life.certs = ["firstaid"];
g.life.career = { cprAide: 5 };
const cprInst = clinicalPack.activities.find((a) => a.id === "cprInstructorCourse");
ok(cprInst.block(g) === "Needs more teaching experience (CPR aide shifts)", "CPR instructor needs 10 aide shifts");
g.life.career.cprAide = 10;
ok(cprInst.block(g) === null, "CPR instructor available with 10 aide shifts");

// Test ICS 200 needs ICS 100
g = base();
g.life.clinical = { certExpiry: {} };
const ics200 = clinicalPack.activities.find((a) => a.id === "ics200Course");
ok(ics200.block(g) === "Needs current ICS 100", "ICS 200 blocked without ICS 100");
g.life.clinical.certExpiry.ics100 = g.life.day + 100;
ok(ics200.block(g) === null, "ICS 200 available with current ICS 100");

console.log("\n=== Activity run functions ===");
// Test CNA course run
g = base();
g.life.clinical = {};
const rng = makeRng(1);
let result = cnaCourse.run(g, rng);
ok(result.life.clinical?.cnaCourseHours === 4, "cnaCourse adds 4 hours");
ok(result.life.clinical?.cnaCourseActive === true, "cnaCourse sets active");
// Complete 120 hours
g = base();
g.life.clinical = { cnaCourseActive: true, cnaCourseHours: 116 };
result = cnaCourse.run(g, rng);
ok(result.life.clinical?.cnaExamReady === true, "cnaCourse sets exam ready at 120h");
ok(result.life.clinical?.cnaCourseActive === false, "cnaCourse deactivates at 120h");

// Test CNA exam run - pass
g = base();
g.life.clinical = { cnaExamReady: true, certExpiry: {} };
g.knowledge = 14;
g.confidence = 12;
result = cnaExam.run(g, makeRng(42));
ok(result.life.certs.includes("cna"), "CNA exam pass adds cert");
ok(result.life.clinical?.certExpiry?.cna === g.life.day + 730, "CNA cert expiry set to 2 years");

// Test CNA exam run - fail
g = base();
g.life.clinical = { cnaExamReady: true };
g.knowledge = 5;
g.confidence = 5;
result = cnaExam.run(g, makeRng(1));
ok(!result.life.certs.includes("cna"), "CNA exam fail does not add cert");
ok(result.life.clinical?.cnaExamReady === false, "CNA exam fail resets ready");

// Test ACLS course run - pass
g = base();
g.life.certs = ["emt"];
g.life.clinical = { certs: [], certExpiry: {} };
g.knowledge = 14;
g.confidence = 12;
result = aclsCourse.run(g, makeRng(2));
ok(result.life.clinical?.certs?.includes("acls"), "ACLS pass adds cert");
ok(result.life.clinical?.certExpiry?.acls === g.life.day + 730, "ACLS expiry set");

// Test PALS course run - pass
g = base();
g.life.certs = ["emt"];
g.life.clinical = { certs: [], certExpiry: {} };
g.knowledge = 14;
g.confidence = 12;
result = clinicalPack.activities.find((a) => a.id === "palsCourse").run(g, makeRng(2));
ok(result.life.clinical?.certs?.includes("pals"), "PALS pass adds cert");
ok(result.life.clinical?.certExpiry?.pals === g.life.day + 730, "PALS expiry set");

// Test PHTLS course run - pass
g = base();
g.life.certs = ["emt"];
g.life.clinical = { certs: [], certExpiry: {} };
g.knowledge = 14;
g.confidence = 12;
result = clinicalPack.activities.find((a) => a.id === "phtlsCourse").run(g, makeRng(2));
ok(result.life.clinical?.certs?.includes("phtls"), "PHTLS pass adds cert");
ok(result.life.clinical?.certExpiry?.phtls === g.life.day + 730, "PHTLS expiry set");

// Test CPR instructor course run - pass
g = base();
g.life.certs = ["firstaid"];
g.life.career = { cprAide: 10 };
g.life.clinical = { certs: [], certExpiry: {} };
g.knowledge = 14;
g.confidence = 12;
result = clinicalPack.activities.find((a) => a.id === "cprInstructorCourse").run(g, makeRng(2));
ok(result.life.clinical?.certs?.includes("cprInstructor"), "CPR instructor pass adds cert");
ok(result.life.clinical?.certExpiry?.cprInstructor === g.life.day + 730, "CPR instructor expiry set");

// Test ICS 200 course run - pass
g = base();
g.life.clinical = { certExpiry: { ics100: g.life.day + 100 } };
g.knowledge = 14;
g.confidence = 12;
result = clinicalPack.activities.find((a) => a.id === "ics200Course").run(g, makeRng(2));
ok(result.life.clinical?.certs?.includes("ics200"), "ICS 200 pass adds cert");
ok(result.life.clinical?.certExpiry?.ics200 === g.life.day + 730, "ICS 200 expiry set");

console.log("\n=== Career Path Activities ===");
// Test pathPlanner
g = base();
g.life.clinical = {};
result = clinicalPack.activities.find((a) => a.id === "pathPlanner").run(g, rng);
ok(result.life.clinical?.careerPathViewed === true, "pathPlanner sets viewed");

// Test careerStep
g = base();
g.life.clinical = { activeCareerPath: "nursing", careerProgress: { nursing: {} } };
g.money = 2000;
g.knowledge = 14;
g.confidence = 12;
result = clinicalPack.activities.find((a) => a.id === "careerStep").run(g, makeRng(3));
ok(result.life.clinical?.careerProgress?.nursing?.prereqs?.done === true, "careerStep completes first step");
ok(result.money === 2000 - 1200, "careerStep deducts cost");

console.log("\n=== Events ===");
const eventIds = clinicalPack.events.map((e) => e.id);
const expectedEvents = [
  "clinical_needlestick",
  "clinical_needlestick_followup",
  "clinical_needlestick_resolution",
  "clinical_patient_assault",
  "clinical_assault_comp_resolution",
  "clinical_failed_exam",
  "clinical_unpaid_placement",
  "clinical_flight_ridealong",
  "clinical_flight_hours",
  "clinical_career_path_nursing",
];
for (const e of expectedEvents) {
  ok(eventIds.includes(e), `event ${e} exists`);
  const ev = clinicalPack.events.find((x) => x.id === e);
  ok(ev.when && typeof ev.when === "function", `${e} has when function`);
  ok(Array.isArray(ev.choices) && ev.choices.length > 0, `${e} has choices`);
}

// Test needlestick event when condition
g = base();
g.life.jobs = ["edTech"];
ok(clinicalPack.events.find((e) => e.id === "clinical_needlestick").when(g) === true, "needlestick fires for edTech");
g.life.jobs = ["cna"];
ok(clinicalPack.events.find((e) => e.id === "clinical_needlestick").when(g) === true, "needlestick fires for cna");
g.life.jobs = ["medicalScribe"];
ok(clinicalPack.events.find((e) => e.id === "clinical_needlestick").when(g) === true, "needlestick fires for scribe");
g.life.jobs = ["ift"];
ok(clinicalPack.events.find((e) => e.id === "clinical_needlestick").when(g) === false, "needlestick does not fire for ift");

// Test flight ride-along when
g = base();
g.level = "aemt";
g.life.callsRun = 30;
ok(clinicalPack.events.find((e) => e.id === "clinical_flight_ridealong").when(g) === true, "flight ridealong fires for AEMT with 30 calls");
g.life.flags = { flightGoal: true };
ok(clinicalPack.events.find((e) => e.id === "clinical_flight_ridealong").when(g) === false, "flight ridealong does not fire if already has goal");

// Test career path selection when
g = base();
g.life.clinical = {};
ok(clinicalPack.events.find((e) => e.id === "clinical_career_path_nursing").when(g) === true, "career path fires when no active path");
g.life.clinical.activeCareerPath = "nursing";
ok(clinicalPack.events.find((e) => e.id === "clinical_career_path_nursing").when(g) === false, "career path does not fire when path set");

// === Event choice consequences ===
// Each of these was reported as cosmetic because the audit's standard player either
// could not meet the activity preconditions or the choice wrote nothing the audit
// measures. These tests prove each choice changes state once its preconditions are met.

console.log("\n=== Event choice consequences ===");

// Flight ride-along: decline now carries a measurable mood cost.
const flightRidealong = clinicalPack.events.find((e) => e.id === "clinical_flight_ridealong");
ok(flightRidealong.choices[1].effects.mood === -1, "flight ridealong decline has a mood effect");
let ec = base();
let after = applyChoice(ec, flightRidealong.choices[1]);
ok(after.life.mood === 59, "flight ridealong decline lowers mood 60 -> 59");
ok(!after.flags.flightGoal, "flight ridealong decline does not set the flight goal");

// Flight hours: decline now carries a measurable mood cost.
const flightHours = clinicalPack.events.find((e) => e.id === "clinical_flight_hours");
ok(flightHours.choices[1].effects.mood === -1, "flight hours decline has a mood effect");
ec = base();
ec.life.flags = { flightGoal: true };
after = applyChoice(ec, flightHours.choices[1]);
ok(after.life.mood === 59, "flight hours decline lowers mood 60 -> 59");

// Career path choices set a path (stored in flags at choice time, promoted into
// clinical state by the day hook) and grant a small confidence gain.
const careerPath = clinicalPack.events.find((e) => e.id === "clinical_career_path_nursing");
for (const ch of careerPath.choices) {
  ok(ch.effects.confidence === 1, `${ch.text} grants confidence`);
  ec = base();
  after = applyChoice(ec, ch);
  ok(after.confidence === 13, `${ch.text} raises confidence 12 -> 13`);
  ok(after.flags.activeCareerPath !== undefined, `${ch.text} records the chosen path`);
  ok(after.flags.careerProgress?.[after.flags.activeCareerPath] !== undefined, `${ch.text} records progress for the path`);
}
// Day hook promotes the chosen path into clinical state where status/careerStep read it.
ec = base();
ec.life.flags = { activeCareerPath: "nursing" };
after = clinicalPack.hooks.day(ec);
ok(after.life.clinical.activeCareerPath === "nursing", "day hook promotes chosen path into clinical state");
ok(after.life.clinical.careerProgress.nursing !== undefined, "day hook records nursing progress");
ok(after.life.log.some((l) => l.text.includes("Career path set: Registered Nurse.")), "day hook logs the path choice");

console.log("\n=== Hooks ===");
const hookNames = Object.keys(clinicalPack.hooks);
const expectedHooks = ["hour", "day", "week", "callDone", "shiftDone"];
for (const h of expectedHooks) {
  ok(hookNames.includes(h), `hook ${h} exists`);
  ok(typeof clinicalPack.hooks[h] === "function", `${h} is function`);
}

// Test hooks are pure and handle missing clinical state
g = base();
// No clinical state at all
for (const h of expectedHooks) {
  const result = verifyHookPure(clinicalPack.hooks[h], g, makeRng(1), h);
  ok(result !== null && typeof result === "object", `${h} returns object with no clinical state`);
}

// Test hour hook cert expiry warning
g = base();
g.life.clinical = { certs: ["acls"], certExpiry: { acls: g.life.day + 30 }, flags: {} };
result = verifyHookPure(clinicalPack.hooks.hour, g, makeRng(1), "hour");
ok(result.life.flags?.certWarn_acls === true, "hour hook sets cert warning at 30 days");
ok(result.life.log.some((l) => l.text.includes("ACLS certification expires in 30 days")), "hour hook logs cert warning");

// Test hour hook cert lapse
g = base();
g.life.clinical = { certs: ["acls"], certExpiry: { acls: g.life.day - 1 }, flags: {} };
result = verifyHookPure(clinicalPack.hooks.hour, g, makeRng(1), "hour");
ok(!result.life.clinical.certs.includes("acls"), "hour hook removes lapsed cert");
ok(result.life.flags?.certLapsed_acls === true, "hour hook sets lapsed flag");
ok(result.life.log.some((l) => l.text.includes("ACLS certification has lapsed")), "hour hook logs cert lapse");

// Test shiftDone hook for CNA
g = base();
g.life.clinical = {};
result = clinicalPack.hooks.shiftDone(g, "cna", makeRng(1));
ok(result.life.stamina === 40.5, "shiftDone cna increases stamina");

// Test shiftDone hook for medicalScribe
g = base();
g.life.clinical = { scribeChartsDone: 49 };
result = clinicalPack.hooks.shiftDone(g, "medicalScribe", makeRng(1));
ok(result.life.clinical.scribeChartsDone === 50, "shiftDone scribe increments charts");
ok(result.life.log.some((l) => l.text.includes("50 charts scribed")), "shiftDone scribe logs at 50");

// Test shiftDone hook for fireExplorer
g = base();
result = clinicalPack.hooks.shiftDone(g, "fireExplorer", makeRng(1));
ok(result.life.fitness === 10.3, "shiftDone fireExplorer increases fitness");

// Test shiftDone hook for volunteerFire
g = base();
result = clinicalPack.hooks.shiftDone(g, "volunteerFire", makeRng(1));
ok(result.life.stamina === 40.5, "shiftDone volunteerFire increases stamina");

// Test callDone hook for flight hours
g = base();
g.level = "paramedic";
g.life.flags = { flightGoal: true };
g.life.clinical = { flightRideTime: 99 };
const info = { source: "shift", jobId: "medic911", scen: "ami" };
result = clinicalPack.hooks.callDone(g, info, makeRng(1));
ok(result.life.clinical.flightRideTime === 100, "callDone increments flight ride time");
ok(result.life.flags?.flightHoursMet === true, "callDone sets flight hours met flag");
ok(result.life.log.some((l) => l.text.includes("100 flight-equivalent hours")), "callDone logs flight hours met");

// Test callDone hook for ED tech psych exposures
g = base();
g.life.jobs = ["edTech"];
g.life.clinical = {};
const info2 = { source: "shift", jobId: "edTech", scen: "psychiatricPatient" };
result = clinicalPack.hooks.callDone(g, info2, makeRng(1));
ok(result.life.clinical.edTechPsychExposures === 1, "callDone tracks psych exposures");

console.log("\n=== Status chips ===");
g = base();
g.life.clinical = { activeCareerPath: "nursing", careerProgress: { nursing: { prereqs: { done: true }, nursingSchool: {} } } };
let chips = clinicalPack.status(g);
ok(chips.some((c) => c.label.includes("Registered Nurse: 1/4 steps")), "status shows career path progress");

// Flight hours chip
g.life.flags = { flightGoal: true };
g.life.clinical.flightRideTime = 75;
chips = clinicalPack.status(g);
ok(chips.some((c) => c.label === "Flight hours: 75/100" && c.tone === "warn"), "status shows flight hours warn at 75");
g.life.clinical.flightRideTime = 100;
chips = clinicalPack.status(g);
ok(chips.some((c) => c.label === "Flight hours: 100/100" && c.tone === "good"), "status shows flight hours good at 100");
g.life.clinical.flightRideTime = 25;
chips = clinicalPack.status(g);
ok(chips.some((c) => c.label === "Flight hours: 25/100" && c.tone === "bad"), "status shows flight hours bad at 25");

// Expiring certs chip
g = base();
g.life.clinical = { certs: ["acls"], certExpiry: { acls: g.life.day + 15 } };
chips = clinicalPack.status(g);
ok(chips.some((c) => c.label === "ACLS certification expires in 15 days" && c.tone === "warn"), "status shows cert expiring in 15 days");
g.life.clinical.certExpiry.acls = g.life.day - 5;
chips = clinicalPack.status(g);
ok(chips.some((c) => c.label === "ACLS certification lapsed" && c.tone === "bad"), "status shows lapsed cert");

// Needlestick pending chip
g = base();
g.life.clinical = { needlestickPending: true };
chips = clinicalPack.status(g);
ok(chips.some((c) => c.label === "Needlestick follow-up pending" && c.tone === "warn"), "status shows needlestick pending");

// Assault claim chip
g = base();
g.life.clinical = { assaultClaim: true };
chips = clinicalPack.status(g);
ok(chips.some((c) => c.label === "Workers comp claim open" && c.tone === "warn"), "status shows assault claim");

console.log("\n=== No em/en dashes in player-facing strings ===");
ok(checkNoDashes(clinicalPack), "No em/en dashes in pack");

console.log("\n=== Cert name exports ===");
ok(typeof clinicalPack.CLINICAL_CERT_NAME === "object", "CLINICAL_CERT_NAME exported");
ok(clinicalPack.CLINICAL_CERT_NAME.acls === "ACLS certification", "ACLS name");
ok(clinicalPack.CLINICAL_CERT_NAME.pals === "PALS certification", "PALS name");
ok(clinicalPack.CLINICAL_CERT_NAME.phtls === "PHTLS certification", "PHTLS name");
ok(clinicalPack.CLINICAL_CERT_NAME.cprInstructor === "CPR Instructor certification", "CPR Instructor name");
ok(clinicalPack.CLINICAL_CERT_NAME.hazmatAwareness === "Hazmat Awareness certification", "Hazmat Awareness name");
ok(clinicalPack.CLINICAL_CERT_NAME.ics100 === "ICS 100 certification", "ICS 100 name");
ok(clinicalPack.CLINICAL_CERT_NAME.ics200 === "ICS 200 certification", "ICS 200 name");
ok(clinicalPack.CLINICAL_CERT_NAME.cna === "CNA certification", "CNA name");

console.log("\n=== Career paths exported ===");
ok(typeof clinicalPack.CAREER_PATHS === "object", "CAREER_PATHS exported");
ok(clinicalPack.CAREER_PATHS.nursing.steps.length === 4, "nursing has 4 steps");
ok(clinicalPack.CAREER_PATHS.medicine.steps.length === 6, "medicine has 6 steps");
ok(clinicalPack.CAREER_PATHS.fireService.steps.length === 5, "fireService has 5 steps");
ok(clinicalPack.CAREER_PATHS.pa.steps.length === 6, "pa has 6 steps");
ok(clinicalPack.CAREER_PATHS.respiratoryTherapy.steps.length === 4, "respiratoryTherapy has 4 steps");
ok(clinicalPack.CAREER_PATHS.flightParamedic.steps.length === 4, "flightParamedic has 4 steps");

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
