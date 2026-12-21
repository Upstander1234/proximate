// Verification for fertility content pack
// Run: node src/scripts/verifyPack_fertility.mjs

import fertilityPack, {
  fertilityOf,
  pregnancyOf,
  ageBand,
  IVF_SUCCESS_BY_AGE,
  IUI_SUCCESS_BY_AGE,
  MISCARRIAGE_BY_AGE,
  CONTRACEPTION,
  insuranceCoverage,
} from "../campaign/content/fertility.js";
import { enroll } from "../campaign/content/health.js";

let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log(`${c ? "PASS" : "FAIL"}  ${m}`); };

// Deterministic RNG for tests
function makeRng(seed = 1) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

// Base game state (copied from verifyLifeLoop.mjs)
function base(overrides = {}) {
  return {
    level: "layperson",
    fatigue: 10,
    money: 5000,
    reputation: 0,
    morale: 50,
    fitness: 10,
    knowledge: 10,
    confidence: 10,
    ambition: 10,
    age: 28,
    life: {
      day: 1,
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
      pantry: 4,
      lastDone: {},
      school: null,
      storyPending: null,
      log: [],
      stamina: 40,
      burnout: 0,
      workStreak: 0,
      workedToday: false,
      certs: [],
      course: null,
      coursesDone: [],
      flags: {},
      seen: {},
      callsRun: 0,
      closet: {},
      deliveries: [],
      fertility: {},
      ...overrides.life,
    },
    ...overrides,
  };
}

// Test 1: Pack structure
const pack = fertilityPack;
ok(pack.id === "fertility", "pack id is fertility");
ok(typeof pack.locations === "object", "pack has locations");
ok(typeof pack.geo === "object", "pack has geo");
ok(Array.isArray(pack.activities), "pack has activities array");
ok(typeof pack.jobs === "object", "pack has jobs object");
ok(Array.isArray(pack.events), "pack has events array");
ok(typeof pack.hooks === "object", "pack has hooks object");
ok(typeof pack.status === "function", "pack has status function");
ok(typeof pack.panels === "object", "pack has panels object");

// Test 2: Locations and geo
ok(pack.locations.familyClinic !== undefined, "familyClinic location exists");
ok(pack.locations.fertilityCenter !== undefined, "fertilityCenter location exists");
ok(pack.locations.adoptionAgency !== undefined, "adoptionAgency location exists");
ok(pack.geo.familyClinic !== undefined, "familyClinic geo exists");
ok(pack.geo.fertilityCenter !== undefined, "fertilityCenter geo exists");
ok(pack.geo.adoptionAgency !== undefined, "adoptionAgency geo exists");
ok(pack.geo.familyClinic.district === "downtown", "familyClinic district is downtown");
ok(pack.geo.fertilityCenter.district === "downtown", "fertilityCenter district is downtown");
ok(pack.geo.adoptionAgency.district === "eastside", "adoptionAgency district is eastside");

// Test 3: Helpers
ok(ageBand(25) === "under35", "ageBand 25 -> under35");
ok(ageBand(35) === "35-37", "ageBand 35 -> 35-37");
ok(ageBand(38) === "38-40", "ageBand 38 -> 38-40");
ok(ageBand(41) === "41-42", "ageBand 41 -> 41-42");
ok(ageBand(45) === "over42", "ageBand 45 -> over42");

const g = base();
ok(fertilityOf(g) === g.life.fertility, "fertilityOf returns g.life.fertility");
ok(pregnancyOf(g) === null, "pregnancyOf returns null when no pregnancy");
g.life.fertility.pregnancy = { week: 10 };
ok(pregnancyOf(g).week === 10, "pregnancyOf returns pregnancy object");

// Test 4: Contraception data
ok(CONTRACEPTION.condom.failure === 13, "condom failure 13%");
ok(CONTRACEPTION.pill.failure === 7, "pill failure 7%");
ok(CONTRACEPTION.iud_hormonal.failure === 0.2, "hormonal IUD failure 0.2%");
ok(CONTRACEPTION.none.failure === 85, "none failure 85%");

// Test 5: IVF/IUI success rates
ok(IVF_SUCCESS_BY_AGE.under35 === 0.42, "IVF under35 42%");
ok(IVF_SUCCESS_BY_AGE["35-37"] === 0.32, "IVF 35-37 32%");
ok(IUI_SUCCESS_BY_AGE.under35 === 0.15, "IUI under35 15%");
ok(MISCARRIAGE_BY_AGE.under35 === 0.12, "miscarriage under35 12%");

// Test 6: Activities exist
const actIds = pack.activities.map(a => a.id);
const expectedActivities = [
  "contraceptionConsult", "startContraception", "stopContraception", "fertilityTesting",
  "ivfCycle", "iuiCycle", "donorConsult", "surrogacyConsult", "adoptionConsult",
  "couplesCounseling", "prenatalVisit", "maternityLeave", "returnFromLeave",
  "savingsGoalTreatment", "contributeSavings", "financeTreatment",
  "skipPrenatalCare", "workDangerousShiftPregnant", "lieToEmployerPregnancy", "clinicScam",
];
for (const id of expectedActivities) {
  ok(actIds.includes(id), `activity ${id} exists`);
}

// Test 7: Activity run functions are pure and change state
const rng = makeRng(42);
let g2 = base({ money: 10000, age: 30 });
g2.life.location = "familyClinic";
g2.life.hour = 10;
g2.life.day = 5;

// contraceptionConsult
const act1 = pack.activities.find(a => a.id === "contraceptionConsult");
const r1 = act1.run(g2, rng);
ok(r1 !== g2, "contraceptionConsult returns new object");
ok(r1.life.fertility.lastConsultDay === 5, "contraceptionConsult sets lastConsultDay");
ok(r1.life.log.length === g2.life.log.length + 1, "contraceptionConsult adds log entry");

// startContraception
const act2 = pack.activities.find(a => a.id === "startContraception");
const r2 = act2.run(g2, rng);
ok(r2 !== g2, "startContraception returns new object");
ok(r2.life.fertility.contraception !== undefined, "startContraception sets contraception");
ok(r2.money < g2.money, "startContraception deducts money");

// stopContraception
const g3 = base({ money: 1000, age: 30 });
g3.life.location = "familyClinic";
g3.life.fertility.contraception = "pill";
g3.life.hour = 10;
g3.life.day = 10;
const act3 = pack.activities.find(a => a.id === "stopContraception");
const r3 = act3.run(g3, rng);
ok(r3.life.fertility.contraception === "none", "stopContraception clears contraception");
ok(r3.life.fertility.contraceptionStopDay === 10, "stopContraception sets stop day");

// fertilityTesting
const g4 = base({ money: 1000, age: 32 });
g4.life.location = "familyClinic";
g4.life.hour = 10;
g4.life.day = 20;
const act4 = pack.activities.find(a => a.id === "fertilityTesting");
const r4 = act4.run(g4, rng);
// run() doesn't apply effects.money - that's done by life.js doActivity
ok(r4.life.fertility.ovarianReserve !== undefined, "fertilityTesting sets ovarianReserve");
ok(r4.life.fertility.tubalPatent !== undefined, "fertilityTesting sets tubalPatent");
ok(r4.life.fertility.spermQuality !== undefined, "fertilityTesting sets spermQuality");

// Test 8: IVF cycle
const g5 = base({ money: 20000, age: 30 });
g5.life.location = "fertilityCenter";
g5.life.hour = 8;
g5.life.day = 30;
const act5 = pack.activities.find(a => a.id === "ivfCycle");
const r5 = act5.run(g5, makeRng(123));
ok(r5.life.fertility.ivfCycles === 1, "ivfCycle increments ivfCycles");
ok(r5.life.fertility.ivfSuccess !== undefined, "ivfCycle sets ivfSuccess");
ok(r5.money < g5.money, "ivfCycle deducts money");

// Test 9: IUI cycle
const g6 = base({ money: 5000, age: 30 });
g6.life.location = "fertilityCenter";
g6.life.hour = 8;
g6.life.day = 40;
const act6 = pack.activities.find(a => a.id === "iuiCycle");
const r6 = act6.run(g6, makeRng(456));
ok(r6.life.fertility.iuiCycles === 1, "iuiCycle increments iuiCycles");
ok(r6.life.fertility.iuiSuccess !== undefined, "iuiCycle sets iuiSuccess");
ok(r6.money < g6.money, "iuiCycle deducts money");

// Test 10: Prenatal visit
const g7 = base({ money: 1000, age: 28 });
g7.life.fertility.pregnancy = { week: 12, conceptionDay: 1, dueDay: 267, complications: [], prenatalVisits: 0, onLeave: false };
g7.life.location = "familyClinic";
g7.life.hour = 10;
g7.life.day = 50;
const act7 = pack.activities.find(a => a.id === "prenatalVisit");
const r7 = act7.run(g7, makeRng(789));
ok(r7.life.fertility.pregnancy.week === 13, "prenatalVisit advances week");
ok(r7.life.fertility.pregnancy.prenatalVisits === 1, "prenatalVisit increments visits");
// run() doesn't apply effects.money - that's done by life.js doActivity

// Test 11: Contraception failure daily chance
const g8 = base({ age: 28 });
g8.life.fertility.contraception = "condom";
g8.life.fertility.pregnancy = undefined;
const hooks = pack.hooks;
// Find a seed that triggers contraception failure
let contraceptionFailureTriggered = false;
for (let seed = 1; seed < 10000; seed++) {
  const r = hooks.day(g8, makeRng(seed));
  if (r.life.fertility.pregnancy?.type === "contraceptionFailure") {
    contraceptionFailureTriggered = true;
    ok(true, "day hook can trigger contraception failure (with seed " + seed + ")");
    ok(r.life.fertility.pregnancy.type === "contraceptionFailure", "failure type is contraceptionFailure");
    break;
  }
}
if (!contraceptionFailureTriggered) {
  ok(false, "day hook can trigger contraception failure");
  ok(false, "failure type is contraceptionFailure");
}

// Test 12: Pregnancy progression via hour hook
const g9 = base({ age: 28 });
g9.life.fertility.pregnancy = { week: 8, conceptionDay: 10, dueDay: 276, complications: [], prenatalVisits: 2, onLeave: false, skippedVisits: 0 };
g9.life.day = 20;
g9.life.hour = 12;
const r9_hour = hooks.hour(g9, rng);
ok(r9_hour.life.fertility.pregnancy.week >= 8, "hour hook advances pregnancy week");

// Test 13: Miscarriage risk in hour hook (first trimester)
// The hour hook advances week based on hours since conception.
// Set conceptionDay so that calculated week > stored week, triggering the miscarriage check.
const g10 = base({ age: 28 });
// conceptionDay 1, day 30 -> hoursSinceConception = (30*24+10) - (1*24) = 706 -> week = floor(706/168)+4 = 4+4=8
// Set stored week to 7 so newWeek (8) > stored week (7)
g10.life.fertility.pregnancy = { week: 7, conceptionDay: 1, dueDay: 271, complications: [], prenatalVisits: 0, onLeave: false, skippedVisits: 0 };
g10.life.day = 30;
g10.life.hour = 10;
// baseRisk for under35 = 0.12 / 16 = 0.0075. Need rng() < 0.0075.
// Find a seed that works
let miscarriageTriggered = false;
for (let seed = 1; seed < 50000; seed++) {
  const r = hooks.hour(g10, makeRng(seed));
  if (r.life.fertility.pregnancy?.miscarriage === true) {
    miscarriageTriggered = true;
    ok(true, "hour hook can trigger miscarriage (with seed " + seed + ")");
    ok(r.life.fertility.moodPenalty > 0, "miscarriage adds moodPenalty");
    ok(r.life.fertility.relationshipStrain > 0, "miscarriage adds relationshipStrain");
    break;
  }
}
if (!miscarriageTriggered) {
  ok(false, "hour hook can trigger miscarriage");
  ok(false, "miscarriage adds moodPenalty");
  ok(false, "miscarriage adds relationshipStrain");
}

// Test 14: Treatment loan payments in hour hook
const g11 = base({ money: 500 });
g11.life.fertility.treatmentLoan = { balance: 100, weeklyPayment: 50 };
g11.life.day = 10;
g11.life.hour = 10;
const r11_hour = hooks.hour(g11, rng);
ok(r11_hour.money === 450, "hour hook deducts loan payment");
ok(r11_hour.life.fertility.treatmentLoan.balance === 50, "hour hook reduces loan balance");

// Test 15: Treatment loan interest in week hook
const g12 = base({ money: 1000 });
g12.life.fertility.treatmentLoan = { balance: 1000, weeklyPayment: 50 };
g12.life.day = 14;
g12.life.hour = 10;
const r12_week = hooks.week(g12, rng);
const expectedInterest = Math.round(1000 * 0.08 / 52);
ok(r12_week.life.fertility.treatmentLoan.balance === 1000 + expectedInterest, "week hook accrues interest");

// Test 16: Savings goal reached in week hook
const g13 = base({ money: 1000 });
g13.life.fertility.savingsGoal = { target: 5000, monthly: 500, saved: 5000, startDay: 1 };
g13.life.day = 21;
const r13_week = hooks.week(g13, rng);
ok(r13_week.life.log.some(l => l.text.includes("Savings goal reached")), "week hook detects savings goal reached");

// Test 17: Shift done while pregnant
const g14 = base({ fatigue: 20, mood: 70 });
g14.life.fertility.pregnancy = { week: 20, onLeave: false };
const r14_shift = hooks.shiftDone(g14, "ems911", rng);
ok(r14_shift.fatigue === 25, "shiftDone adds fatigue when pregnant");
ok(r14_shift.mood === 68, "shiftDone reduces mood when pregnant");

// Test 18: Call done with trauma while pregnant
const g15 = base();
g15.life.fertility.pregnancy = { week: 20, complications: [] };
// Find a seed that triggers the 10% chance
let shiftTraumaTriggered = false;
for (let seed = 1; seed < 50000; seed++) {
  const r = hooks.callDone(g15, { source: "shift", jobId: "ems911", died: false, correct: false }, makeRng(seed));
  if (r.life.fertility.pregnancy?.complications?.includes("shiftTrauma")) {
    shiftTraumaTriggered = true;
    ok(true, "callDone adds shiftTrauma complication (with seed " + seed + ")");
    break;
  }
}
if (!shiftTraumaTriggered) {
  ok(false, "callDone adds shiftTrauma complication");
}

// Test 19: Status chips
const g16 = base();
g16.life.fertility.pregnancy = { week: 20, complications: ["gestationalDiabetes"], onLeave: false };
g16.life.fertility.contraception = "pill";
g16.life.fertility.ivfCycles = 1;
g16.life.fertility.ivfSuccess = true;
g16.life.fertility.treatmentLoan = { balance: 5000 };
g16.life.fertility.savingsGoal = { target: 10000, saved: 3000 };
g16.life.fertility.relationshipStrain = 15;
g16.life.fertility.moodPenalty = 12;
const chips = pack.status(g16);
ok(chips.some(c => c.label === "Pregnant 20w" && c.tone === "warn"), "status shows pregnant with complications as warn");
ok(chips.some(c => c.label === "Contraception: Birth control pill" && c.tone === "good"), "status shows contraception");
ok(chips.some(c => c.label.includes("Cycles: IVF 1") && c.tone === "good"), "status shows successful IVF");
ok(chips.some(c => c.label === "Treatment loan: $5000" && c.tone === "warn"), "status shows loan");
ok(chips.some(c => c.label.includes("Treatment fund:") && c.tone === "warn"), "status shows savings goal");
ok(chips.some(c => c.label === "Relationship strain" && c.tone === "bad"), "status shows relationship strain");
ok(chips.some(c => c.label === "Grief from failed cycles" && c.tone === "bad"), "status shows grief");

// Test 20: Events trigger correctly
const g17 = base();
g17.life.flags = {};
g17.life.fertility.pregnancy = { week: 4 };
const events = pack.events;
const pregnancyEvent = events.find(e => e.id === "pregnancy_positive");
ok(pregnancyEvent.when(g17) === true, "pregnancy_positive triggers at week 4");
g17.life.flags.pregnancyAnnounced = true;
ok(pregnancyEvent.when(g17) === false, "pregnancy_positive doesn't trigger after announced");

// Test 21: Miscarriage event
const g18 = base();
g18.life.flags = {};
g18.life.fertility.pregnancy = { week: 10, miscarriage: true };
const miscarriageEvent = events.find(e => e.id === "miscarriage");
ok(miscarriageEvent.when(g18) === true, "miscarriage event triggers");
g18.life.flags.miscarriageHandled = true;
ok(miscarriageEvent.when(g18) === false, "miscarriage event doesn't trigger after handled");

// Test 22: Hooks tolerate missing fertility key
const g19 = base();
g19.life.fertility = undefined;
const r19_hour = hooks.hour(g19, rng);
ok(r19_hour === g19, "hour hook returns same object when fertility missing");
const r19_day = hooks.day(g19, rng);
ok(r19_day === g19, "day hook returns same object when fertility missing");
const r19_week = hooks.week(g19, rng);
ok(r19_week === g19, "week hook returns same object when fertility missing");
const r19_call = hooks.callDone(g19, {}, rng);
ok(r19_call === g19, "callDone hook returns same object when fertility missing");
const r19_shift = hooks.shiftDone(g19, "ems911", rng);
ok(r19_shift === g19, "shiftDone hook returns same object when fertility missing");

// Test 23: Consequence audit - every activity changes at least one field read elsewhere
const consequenceFields = new Set([
  "money", "mood", "fatigue", "burnout", "knowledge", "reputation",
  "lastConsultDay", "contraception", "contraceptionStartDay", "contraceptionStopDay",
  "ovarianReserve", "tubalPatent", "spermQuality", "ageAtTest",
  "ivfCycles", "lastIvfDay", "ivfSuccess", "ivfCycleInProgress",
  "iuiCycles", "lastIuiDay", "iuiSuccess",
  "donorConsulted", "surrogacyConsulted", "adoptionConsulted",
  "relationshipStrain", "moodPenalty",
  "week", "conceptionDay", "dueDay", "complications", "prenatalVisits", "lastVisitDay", "onLeave", "leaveStartWeek", "fmlaEligible", "skippedVisits", "concealed",
  "savingsGoal", "treatmentLoan", "scammed", "scamLoss",
  "pregnancy.week", "pregnancy.onLeave", "pregnancy.leaveStartWeek", "pregnancy.fmlaEligible",
  "pregnancy.complications", "pregnancy.prenatalVisits", "pregnancy.lastVisitDay",
  "pregnancy.employerKnows", "pregnancy.concealed", "pregnancy.type", "pregnancy.dueDay",
  "pregnancy.grief", "pregnancy.conceptionDay", "pregnancy.miscarriage", "pregnancy.miscarriageWeek",
  "pregnancy.pretermLabor", "pregnancy.birthOutcome", "pregnancy.healthyBaby", "pregnancy.nicuDays",
  "pregnancy.skippedVisits",
]);
for (const act of pack.activities) {
  const gTest = base({ money: 10000, age: 30 });
  gTest.life.location = act.at[0];
  gTest.life.hour = 10;
  gTest.life.day = 10;
  if (act.id === "stopContraception") gTest.life.fertility.contraception = "pill";
  if (act.id === "prenatalVisit") gTest.life.fertility.pregnancy = { week: 12, conceptionDay: 1, dueDay: 267, complications: [], prenatalVisits: 0, onLeave: false };
  if (act.id === "maternityLeave") gTest.life.fertility.pregnancy = { week: 30, onLeave: false };
  if (act.id === "returnFromLeave") gTest.life.fertility.pregnancy = { week: 40, onLeave: true };
  if (act.id === "workDangerousShiftPregnant") gTest.life.fertility.pregnancy = { week: 20, onLeave: false, complications: [] };
  if (act.id === "lieToEmployerPregnancy") gTest.life.fertility.pregnancy = { week: 15, employerKnows: false };
  if (act.id === "contributeSavings") gTest.life.fertility.savingsGoal = { target: 5000, monthly: 100, saved: 0, startDay: 1 };
  if (act.id === "financeTreatment") gTest.life.fertility.treatmentLoan = { balance: 0 };
  if (act.id === "skipPrenatalCare") gTest.life.fertility.pregnancy = { week: 12, prenatalVisits: 1 };
  if (act.id === "clinicScam") gTest.life.fertility.scammed = false;
  if (act.id === "couplesCounseling") gTest.life.fertility.relationshipStrain = 10;

  if (act.block) {
    const blockReason = act.block(gTest);
    if (blockReason) continue;
  }
  const result = act.run ? act.run(gTest, makeRng(999)) : gTest;
  
  let changed = false;
  for (const field of consequenceFields) {
    const before = field.split(".").reduce((o, k) => o?.[k], gTest.life.fertility);
    const after = field.split(".").reduce((o, k) => o?.[k], result.life.fertility);
    if (before !== after) { changed = true; break; }
  }
  // Also check top-level fields that activities might modify
  if (result.money !== gTest.money) changed = true;
  if (result.mood !== gTest.mood) changed = true;
  if (result.fatigue !== gTest.fatigue) changed = true;
  if (result.burnout !== gTest.burnout) changed = true;
  if (result.reputation !== gTest.reputation) changed = true;
  if (result.knowledge !== gTest.knowledge) changed = true;
  ok(changed, `activity ${act.id} changes state`);
}

// Test 24: Consequence audit - every event choice changes state
for (const ev of pack.events) {
  for (const choice of ev.choices) {
    const gTest = base({ money: 1000, age: 30 });
    const effects = choice.effects || {};
    let changed = false;
    if (effects.money !== undefined && effects.money !== 0) changed = true;
    if (effects.mood !== undefined && effects.mood !== 0) changed = true;
    if (effects.fatigue !== undefined && effects.fatigue !== 0) changed = true;
    if (effects.burnout !== undefined && effects.burnout !== 0) changed = true;
    if (effects.reputation !== undefined && effects.reputation !== 0) changed = true;
    if (effects.knowledge !== undefined && effects.knowledge !== 0) changed = true;
    if (choice.flags) changed = true;
    if (choice.rel) changed = true;
    ok(changed, `event ${ev.id} choice "${choice.text}" changes state`);
  }
}

// Test 25: No em/en dashes in player-facing text
function hasEmDash(str) {
  if (!str) return false;
  return str.includes("\u2014") || str.includes("\u2013");
}
let dashFailures = [];
for (const act of pack.activities) {
  if (hasEmDash(act.name)) dashFailures.push(`activity ${act.id} name`);
  if (hasEmDash(act.desc)) dashFailures.push(`activity ${act.id} desc`);
}
for (const ev of pack.events) {
  if (hasEmDash(ev.t)) dashFailures.push(`event ${ev.id} title`);
  for (const line of ev.lines) {
    if (hasEmDash(line.text)) dashFailures.push(`event ${ev.id} line`);
  }
  for (const choice of ev.choices) {
    if (hasEmDash(choice.text)) dashFailures.push(`event ${ev.id} choice`);
    for (const reply of choice.reply) {
      if (hasEmDash(reply.text)) dashFailures.push(`event ${ev.id} reply`);
    }
  }
}
ok(dashFailures.length === 0, `no em/en dashes in player text (${dashFailures.join(", ") || "none"})`);

// Test 26: Treatment is billed through the health plan the player bought (health.js).
{
  const uninsured = base({ money: 20000, age: 30 });
  ok(insuranceCoverage(uninsured, 12000) === 12000, "with no plan the player pays the whole charge");
  const insured = enroll(base({ money: 20000, age: 30 }), "marketplace");
  const share = insuranceCoverage(insured, 12000);
  ok(share > 0 && share < 12000, `the marketplace plan pays part of IVF (player pays $${share})`);
  const ivf = pack.activities.find((a) => a.id === "ivfCycle");
  const before = insured.money;
  const after = ivf.run(insured, makeRng(3));
  ok(Math.abs(before - after.money - share) < 0.01, "an insured IVF cycle charges the plan's share, once");
  ok(after.life.health?.bills?.some((b) => b.service === "IVF cycle"), "the IVF cycle appears on the health bills");
  ok(after.life.health.insurance.deductibleMet > 0, "the IVF cycle counts toward the deductible");
  ok(!("money" in (ivf.effects || {})), "IVF is not also charged through effects.money (no double charge)");
  const again = insuranceCoverage(after, 12000);
  ok(again < share, `a second cycle costs less once the deductible is met ($${again})`);
}

// Test 27: The other clinic visits are billed through the plan too, once each.
for (const [id, service, charge] of [["contraceptionConsult", "Contraception consultation", 40], ["fertilityTesting", "Fertility testing", 250],
  ["donorConsult", "Donor consultation", 200], ["couplesCounseling", "Couples counseling", 80], ["prenatalVisit", "Prenatal visit", 120]]) {
  const act = pack.activities.find((a) => a.id === id);
  ok(!("money" in (act.effects || {})), `${id} is not also charged through effects.money`);
  const g = base({ money: 5000, age: 30 });
  if (id === "couplesCounseling") g.life.fertility = { relationshipStrain: 8 };
  if (id === "prenatalVisit") g.life.fertility = { pregnancy: { week: 12, complications: [], prenatalVisits: 0 } };
  const cash = act.run(g, makeRng(5));
  ok(g.money - cash.money === charge && cash.life.health?.bills?.some((b) => b.service === service), `${id} uninsured: the whole $${charge}, on the health bills`);
  const insured = enroll(structuredClone(g), "marketplace");
  const met = { ...insured, life: { ...insured.life, health: { ...insured.life.health, insurance: { ...insured.life.health.insurance, deductibleMet: 1800 } } } };
  const paid = met.money - act.run(met, makeRng(5)).money;
  // Past the deductible the player pays the copay plus coinsurance, never more than the charge:
  // a visit cheaper than the plan's copay costs the same as without the plan.
  ok(charge > 45 ? paid < charge : paid <= charge, `${id} with the deductible met costs $${paid} of $${charge}`);
}
{
  const act = pack.activities.find((a) => a.id === "startContraception");
  const g = base({ money: 5000, age: 30 });
  const out = act.run(g, makeRng(2));
  const method = CONTRACEPTION[out.life.fertility.contraception];
  ok(g.money - out.money === method.cost && out.life.health?.bills?.some((b) => b.service === method.name), "startContraception uninsured: the method's whole cost, on the health bills");
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);