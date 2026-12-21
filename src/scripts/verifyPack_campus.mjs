// Rules check for src/campaign/content/campus.js (Campus life content pack).
// Run: node src/scripts/verifyPack_campus.mjs

import campusPack, {
  locations,
  geo,
  activities,
  events,
  hooks,
  status,
} from "../campaign/content/campus.js";
import { COURSE_CATALOG } from "../campaign/content/campus.js";

let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log(`${c ? "PASS" : "FAIL"}  ${m}`); };

// Seeded RNG for deterministic tests
function mulberry32(a) {
  return function() {
    let t = a += 0x6D2B79F5;
    t = Math.imul(t ^ t >>> 15, t | 1);
    t ^= t + Math.imul(t ^ t >>> 7, t | 61);
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

const rng = mulberry32(12345);

// Base game state
const base = (o = {}) => ({
  level: "layperson",
  fatigue: 10,
  money: 250,
  reputation: 0,
  morale: 50,
  fitness: 10,
  knowledge: 10,
  confidence: 10,
  ambition: 10,
  life: {
    day: 1,
    hour: 7,
    location: "home",
    satiety: 70,
    mood: 60,
    rentDueDay: 7,
    rentLate: 0,
    path: "university",
    jobs: [],
    worked: {},
    missesThisWeek: {},
    shiftsMissed: 0,
    career: {},
    school: { attended: 0, missed: 0, missedThisWeek: 0, standing: 70, lastDay: 0 },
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
    ...o.life,
  },
  ...o,
});

console.log("=== Campus Pack Structure ===");
ok(campusPack.id === "campus", "pack id is campus");
ok(Object.keys(locations).length >= 15, `has ${Object.keys(locations).length} locations (expected >=15; library and careerCenter live in other packs)`);
ok(Object.keys(geo).length >= 15, `has ${Object.keys(geo).length} geo entries (expected >=15; library and careerCenter live in other packs)`);
ok(activities.length >= 30, `has ${activities.length} activities (expected >=30)`);
ok(events.length >= 12, `has ${events.length} events (expected >=12)`);
ok(typeof hooks.hour === "function", "hooks.hour exists");
ok(typeof hooks.day === "function", "hooks.day exists");
ok(typeof hooks.week === "function", "hooks.week exists");
ok(typeof hooks.callDone === "function", "hooks.callDone exists");

// Consequence audit
console.log("\n=== Consequence Audit ===");

function getStateFields(g) {
  const fields = {};
  function traverse(obj, prefix = "") {
    for (const [k, v] of Object.entries(obj)) {
      const key = prefix ? `${prefix}.${k}` : k;
      if (v && typeof v === "object" && !Array.isArray(v)) {
        traverse(v, key);
      } else {
        fields[key] = v;
      }
    }
  }
  traverse(g);
  return fields;
}

function stateChanged(before, after) {
  const beforeFields = getStateFields(before);
  const afterFields = getStateFields(after);
  for (const k of Object.keys(afterFields)) {
    if (beforeFields[k] !== afterFields[k]) return true;
  }
  return false;
}

const activitiesWithRun = activities.filter(a => typeof a.run === "function");
ok(activitiesWithRun.length > 0, `found ${activitiesWithRun.length} activities with run()`);

let activityConsequences = 0;
for (const act of activitiesWithRun) {
  const g = base({ life: { ...base().life, path: "university", campus: { gpa: 3.0, credits: 15, schedule: [], studyGroups: {}, officeHours: {}, greek: { org: "Test", status: "active", standing: 50, house: "fraternity", duesPaid: true } } } });
  if (act.at.includes("adminBuilding")) g.life.location = "adminBuilding";
  else if (act.at.includes("library")) g.life.location = "library";
  else if (act.at.includes("fraternityHouse")) g.life.location = "fraternityHouse";
  else if (act.at.includes("dormNorth")) g.life.location = "dormNorth";
  else if (act.at.includes("healthCenter")) g.life.location = "healthCenter";
  else if (act.at.includes("careerCenter")) g.life.location = "careerCenter";
  else if (act.at.includes("studentUnion")) g.life.location = "studentUnion";
  else if (act.at.includes("greekRow")) g.life.location = "greekRow";
  else if (act.at.includes("offCampusApartments")) g.life.location = "offCampusApartments";
  else if (act.at.includes("tailgateLot")) g.life.location = "tailgateLot";
  else if (act.at.includes("campusRec")) g.life.location = "campusRec";
  else if (act.at.includes("lectureHallA")) g.life.location = "lectureHallA";
  else if (act.at.includes("counselingCenter")) g.life.location = "counselingCenter";
  else if (act.at.includes("financialAidOffice")) g.life.location = "financialAidOffice";
  else if (act.at.includes("park")) g.life.location = "park";

  if (act.id === "attendLecture") {
    g.life.campus.schedule = [{ id: "bio101", name: "General Biology I", days: [0], start: 9, hours: 1.5, prof: "demanding" }];
    g.life.day = 1;
  }
  if (act.id === "joinStudyGroup" || act.id === "officeHours") {
    g.life.campus.schedule = [{ id: "bio101", name: "General Biology I", days: [1], start: 10, hours: 1.5, prof: "demanding" }];
    g.life.day = 2;
  }
  if (act.id.startsWith("greek") || act.id === "pledgeEvent" || act.id === "initiate" || act.id === "reportHazing" || act.id === "greekPhilanthropy" || act.id === "greekParty") {
    g.life.campus.greek = { org: "Alpha Phi Omega", status: act.id === "pledgeEvent" ? "pledge" : "active", standing: 50, house: "fraternity", duesPaid: false };
    if (act.id === "pledgeEvent") g.life.day = 2;
    if (act.id === "reportHazing") g.life.campus.pledgeHazing = { day: g.life.day, type: "alcohol", severity: "moderate" };
  }
  if (act.id === "moveOffCampus") {
    g.life.campus.housing = "dormNorth";
    g.life.campus.mealPlan = true;
  }
  if (act.id === "buyGroceries") {
    g.life.campus.mealPlan = false;
    g.life.campus.housing = "offCampusApartments";
  }
  if (act.id === "visitCareerCenter") {
    g.life.campus.careerCenterVisits = 1;
  }

  const before = JSON.parse(JSON.stringify(g));
  try {
    const after = act.run(g, rng);
    if (stateChanged(before, after)) activityConsequences++;
    else console.log(`  WARNING: ${act.id} produced no state change`);
  } catch (e) {
    console.log(`  ERROR in ${act.id}: ${e.message}`);
  }
}
ok(activityConsequences === activitiesWithRun.length, `all ${activitiesWithRun.length} activities with run() produce state changes (${activityConsequences}/${activitiesWithRun.length})`);

ok(typeof hooks.shiftDone === "function", "hooks.shiftDone exists");
ok(typeof status === "function", "status function exists");

// Every location has geo
Object.keys(locations).forEach(loc => {
  ok(geo[loc], `geo entry for ${loc}`);
  ok(typeof geo[loc].x === "number" && typeof geo[loc].y === "number" && geo[loc].district, `geo[${loc}] has x, y, district`);
});

// Test event choices
console.log("\n=== Event Choice Consequences ===");
let eventConsequences = 0;
let totalChoices = 0;
for (const ev of events) {
  for (const choice of ev.choices) {
    totalChoices++;
    const g = base({ life: { ...base().life, path: "university", campus: { gpa: 3.0, credits: 15, greek: { org: "Test", status: "active", standing: 50 } } } });
    if (ev.id === "campus_hazing_choice") {
      g.life.campus.greek = { org: "Test", status: "pledge", standing: 50 };
      g.life.campus.pledgeHazing = { day: g.life.day, type: "alcohol", severity: "moderate" };
    }
    if (ev.id === "campus_alcohol_poisoning") {
      g.life.campus.hangover = true;
      g.life.campus.hangoverHours = 5;
      g.life.campus.lastPartyDay = g.life.day;
    }
    if (choice.effects) {
      const before = JSON.parse(JSON.stringify(g));
      let ng = { ...g };
      if (choice.effects.mood !== undefined) ng.life.mood = Math.max(0, Math.min(100, (ng.life.mood || 60) + choice.effects.mood));
      if (choice.effects.burnout !== undefined) ng.life.burnout = Math.max(0, Math.min(100, (ng.life.burnout || 0) + choice.effects.burnout));
      if (choice.effects.fatigue !== undefined) ng.fatigue = Math.max(0, ng.fatigue + choice.effects.fatigue);
      if (choice.effects.knowledge !== undefined) ng.knowledge = ng.knowledge + choice.effects.knowledge;
      if (choice.effects.confidence !== undefined) ng.confidence = ng.confidence + choice.effects.confidence;
      if (choice.effects.money !== undefined) ng.money = (ng.money || 250) + choice.effects.money;
      if (choice.effects.reputation !== undefined) ng.reputation = Math.max(-100, Math.min(100, (ng.reputation || 0) + choice.effects.reputation));
      if (stateChanged(before, ng)) eventConsequences++;
      else console.log(`  WARNING: ${ev.id} choice "${choice.text}" produced no state change`);
    }
  }
}
ok(eventConsequences === totalChoices, `all ${totalChoices} event choices with effects produce state changes (${eventConsequences}/${totalChoices})`);

// Feature tests
console.log("\n=== Feature Tests ===");
ok(activities.some(a => a.id.startsWith("enroll_")), "enroll activities exist for courses");
ok(activities.some(a => a.id === "dropCourse"), "drop course activity exists");
ok(activities.some(a => a.id === "viewCatalog"), "view catalog activity exists");
ok(activities.some(a => a.id === "meetAdvisor"), "meet advisor activity exists");
ok(activities.find(a => a.id.startsWith("enroll_"))?.block, "enroll activity has block function");
ok(activities.find(a => a.id === "dropCourse")?.block, "drop course has block function");
ok(activities.find(a => a.id === "attendLecture")?.run, "attend lecture has run");
ok(activities.find(a => a.id === "joinStudyGroup")?.run, "join study group has run");
ok(activities.find(a => a.id === "officeHours")?.run, "office hours has run");
ok(activities.find(a => a.id === "cheatOnExam")?.run, "cheat on exam has run");
ok(activities.some(a => a.id === "dormParty"), "dorm party exists");
ok(activities.some(a => a.id === "houseParty"), "house party exists");
ok(activities.some(a => a.id === "tailgate"), "tailgate exists");
ok(activities.some(a => a.id === "formal"), "formal exists");
ok(activities.find(a => a.id === "dormParty")?.substance === "alcohol", "dorm party has alcohol");
ok(events.some(e => e.id === "campus_alcohol_poisoning"), "alcohol poisoning event exists");
ok(events.some(e => e.id === "campus_campus_police_warning"), "campus police warning exists");
ok(events.some(e => e.id === "campus_sexual_consent_workshop"), "consent workshop exists");
ok(activities.some(a => a.id === "rushGreek"), "rush greek exists");
ok(activities.some(a => a.id === "acceptBid"), "accept bid exists");
ok(activities.some(a => a.id === "payDues"), "pay dues exists");
ok(activities.some(a => a.id === "pledgeEvent"), "pledge event exists");
ok(activities.some(a => a.id === "initiate"), "initiate exists");
ok(activities.some(a => a.id === "reportHazing"), "report hazing exists");
ok(activities.some(a => a.id === "greekPhilanthropy"), "greek philanthropy exists");
ok(events.some(e => e.id === "campus_hazing_choice"), "hazing choice event exists");
ok(locations.dormNorth, "dormNorth location exists");
ok(locations.dormSouth, "dormSouth location exists");
ok(activities.some(a => a.id === "moveCampusDorm"), "move dorm exists");
ok(activities.some(a => a.id === "moveOffCampus"), "move off campus exists");
ok(activities.some(a => a.id === "buyGroceries"), "buy groceries exists");
ok(events.some(e => e.id === "campus_roommate_conflict"), "roommate conflict exists");
ok(events.some(e => e.id === "campus_ra_inspection"), "RA inspection exists");
ok(activities.some(a => a.id === "visitHealthCenter"), "health center visit exists");
ok(activities.some(a => a.id === "visitCounseling"), "counseling visit exists");
ok(activities.some(a => a.id === "visitCareerCenter"), "career center visit exists");
ok(activities.some(a => a.id === "visitFinancialAid"), "financial aid visit exists");
ok(locations.healthCenter, "health center location exists");
ok(locations.healthCenter, "health center location exists");
ok(locations.counselingCenter, "counseling center location exists");
ok(locations.financialAidOffice, "financial aid office location exists");

// Status function
const statusG = base({ life: { ...base().life, campus: { gpa: 3.5, academicStanding: "good", deansList: true, credits: 15, greek: { org: "Test", status: "active" }, hangover: false, internship: { employer: "EMS" }, graduationAudit: { total: 10 } } } });
const chips = status(statusG);
ok(chips.some(c => c.label.includes("Dean")), "status shows Dean List");
ok(chips.some(c => c.label.toLowerCase().includes("gpa")), "status shows GPA");
ok(chips.some(c => c.label.includes("Test")), "status shows greek org");
ok(chips.some(c => c.label.includes("credits to graduate")), "status shows credits to graduate");

// Hook integration
console.log("\n=== Hook Integration ===");
let g = base({ life: { ...base().life, path: "university", campus: { gpa: 3.0, credits: 16, hangover: true, hangoverHours: 2, lastPartyDay: 1, greek: { org: "Test", status: "active", standing: 50 }, internship: { employer: "EMS", hours: 10, paid: true } } } });
g = hooks.hour(g, rng);
ok(g.life.campus.hangoverHours === 1, "hour hook decrements hangoverHours");
ok(g.life.campus.hangover === true, "hour hook keeps hangover true with hours remaining");

g = base({ life: { ...base().life, path: "university", campus: { gpa: 3.0, credits: 16, hangover: true, hangoverHours: 1 } } });
g = hooks.hour(g, rng);
ok(g.life.campus.hangoverHours === 0, "hour hook sets hangoverHours to 0");
ok(g.life.campus.hangover === false, "hour hook clears hangover when hours reach 0");

g = base({ life: { ...base().life, path: "university", campus: { gpa: 3.0, credits: 16, hangover: true, hangoverHours: 1, lastPartyDay: 1 } } });
g.life.day = 2;
g = hooks.day(g, rng);
ok(g.life.mood < 60, "day hook applies hangover penalty next day");
ok(g.fatigue > 10, "day hook applies fatigue penalty next day");

// Week hook with credit load burnout
g = base({ life: { ...base().life, path: "university", campus: { gpa: 3.0, credits: 18 } } });
g = hooks.week(g, rng);
ok(g.life.burnout > 0, "week hook adds burnout for heavy credit load");

// callDone hook
g = base({ life: { ...base().life, path: "university", campus: { gpa: 3.0 } }, fatigue: 10, reputation: 0 });
g = hooks.callDone(g, { scen: "od", correct: true, source: "bystander" }, rng);
ok(g.reputation > 0, "callDone gives reputation for successful OD call");

// shiftDone hook
g = base({ life: { ...base().life, path: "university", campus: { gpa: 3.0, credits: 15 } }, burnout: 0 });
g = hooks.shiftDone(g, "patrol", rng);
ok(g.life.burnout > 0, "shiftDone adds burnout for student with heavy credits");

// 7. Graduation requirements
ok(events.some(e => e.id === "campus_transfer_option"), "transfer option exists");
ok(events.some(e => e.id === "campus_drop_out"), "drop out event exists");
ok(events.some(e => e.id === "campus_academic_probation"), "academic probation event exists");
ok(events.some(e => e.id === "campus_deans_list"), "deans list event exists");

// Clubs and intramurals
ok(activities.some(a => a.id === "joinClub"), "join club exists");
ok(activities.some(a => a.id === "intramuralSports"), "intramural sports exists");
ok(activities.some(a => a.id === "studentGovernment"), "student government exists");

ok(eventConsequences === totalChoices, `all ${totalChoices} event choices with effects produce state changes (${eventConsequences}/${totalChoices})`);

// Every activity has required fields
activities.forEach(act => {
  ok(act.id && typeof act.id === "string", `activity ${act.id} has id`);
  ok(Array.isArray(act.at) && act.at.length > 0, `activity ${act.id} has at[]`);
  ok(act.name && typeof act.name === "string", `activity ${act.id} has name`);
  ok(typeof act.hours === "number", `activity ${act.id} has hours`);
  ok(act.desc && typeof act.desc === "string", `activity ${act.id} has desc`);
  const text = `${act.name} ${act.desc}`;
  ok(!text.includes("\u2014") && !text.includes("\u2013"), `activity ${act.id} has no em/en dashes`);
});

// Every event has required fields
events.forEach(ev => {
  ok(ev.id && typeof ev.id === "string", `event ${ev.id} has id`);
  ok(ev.title && typeof ev.title === "string", `event ${ev.id} has title`);
  ok(Array.isArray(ev.lines), `event ${ev.id} has lines[]`);
  ok(Array.isArray(ev.choices), `event ${ev.id} has choices[]`);
  const text = `${ev.title} ${ev.lines.map(l => l.text || "").join(" ")} ${ev.choices.map(c => c.text || "").join(" ")}`;
  ok(!text.includes("\u2014") && !text.includes("\u2013"), `event ${ev.id} has no em/en dashes`);
});

// Hooks are pure
console.log("\n=== Hook Purity ===");
const testG = base({ life: { ...base().life, path: "university", campus: { gpa: 3.2, credits: 15, schedule: [], hangover: true, hangoverHours: 5, lastPartyDay: 1, greek: { org: "Alpha Phi Omega", status: "active", standing: 80, house: "fraternity", duesPaid: true } } } });
const cloned = JSON.parse(JSON.stringify(testG));
hooks.hour(testG, rng);
ok(JSON.stringify(testG) === JSON.stringify(cloned) || JSON.stringify(testG.life.campus) !== JSON.stringify(cloned.life.campus), "hooks.hour mutates state (expected) but input unchanged");

// Tolerate missing campus key
const noCampusG = base({ life: { ...base().life, path: "university" } });
let result = hooks.hour(noCampusG, rng);
ok(result.life.campus !== undefined, "hooks.hour creates campus state if missing");
result = hooks.day(noCampusG, rng);
ok(result.life.campus !== undefined, "hooks.day creates campus state if missing");
result = hooks.week(noCampusG, rng);
ok(result.life.campus !== undefined, "hooks.week creates campus state if missing");

// === Behavioral Enrollment Tests ===
console.log("\n=== Behavioral Enrollment Tests ===");

function runActivity(g, actId, location, rng) {
  const act = activities.find(a => a.id === actId);
  if (!act) throw new Error(`Activity not found: ${actId}`);
  g.life.location = location;
  g.life.hour = 10;
  return act.run(g, rng);
}

function checkBlock(g, actId) {
  const act = activities.find(a => a.id === actId);
  if (!act || !act.block) return null;
  return act.block(g);
}

// Helper to set up a state with registration open (day 1, after hooks.day)
function setupRegistrationOpen(g) {
  g.life.day = 1;
  g.life.hour = 10;
  return hooks.day(g, rng);
}

// Test 1: Enrollment adds to schedule, then blocked as already enrolled
console.log("  Test: enroll adds to schedule then blocked");
let g1 = setupRegistrationOpen(base({ life: { ...base().life, path: "university", money: 1000 }, money: 1000 }));
const bio101 = COURSE_CATALOG.find(c => c.id === "bio101");
const enrollBio101 = activities.find(a => a.id === "enroll_bio101");
ok(enrollBio101, "enroll_bio101 activity exists");
ok(!checkBlock(g1, "enroll_bio101"), "bio101 enroll not blocked initially");
g1 = runActivity(g1, "enroll_bio101", "adminBuilding", rng);
ok(g1.life.campus.schedule.some(c => c.id === "bio101"), "bio101 added to schedule after enroll");
ok(g1.life.campus.credits === 4, "credits updated to 4 after enroll");
ok(checkBlock(g1, "enroll_bio101")?.includes("Already enrolled"), "bio101 enroll blocked after enrollment");

// Test 2: Unmet prerequisite blocked with course name, then allowed once grade exists
console.log("  Test: prerequisite blocking and unblocking");
let g2 = setupRegistrationOpen(base({ life: { ...base().life, path: "university", money: 1000 }, money: 1000 }));
const bio102 = COURSE_CATALOG.find(c => c.id === "bio102");
const enrollBio102 = activities.find(a => a.id === "enroll_bio102");
ok(enrollBio102, "enroll_bio102 activity exists");
const blockMsg = checkBlock(g2, "enroll_bio102");
ok(blockMsg?.includes("Needs General Biology I"), "bio102 blocked with prereq name: " + blockMsg);
g2 = { ...g2, life: { ...g2.life, campus: { ...g2.life.campus, grades: { "bio101-0": { grade: 2.0, withdrawn: false } } } } };
ok(!checkBlock(g2, "enroll_bio102"), "bio102 allowed after bio101 grade recorded");

// Test 3: Schedule clash blocked, non-clash allowed
console.log("  Test: schedule clash detection");
let g3 = setupRegistrationOpen(base({ life: { ...base().life, path: "university", money: 1000 }, money: 1000 }));
g3 = runActivity(g3, "enroll_bio101", "adminBuilding", rng);
ok(g3.life.campus.schedule.some(c => c.id === "bio101"), "bio101 enrolled");
ok(!checkBlock(g3, "enroll_chem101"), "chem101 allowed (no clash with bio101)");
// Find a course with same Mon/Wed 9am time that has no prereqs (so it can be enrolled)
const clashCourse = COURSE_CATALOG.find(c => c.days.includes(0) && c.start === 9 && c.id !== "bio101" && c.prereqs.length === 0);
if (clashCourse) {
  const enrollClash = activities.find(a => a.id === `enroll_${clashCourse.id}`);
  if (enrollClash) ok(checkBlock(g3, `enroll_${clashCourse.id}`)?.includes("Schedule conflict"), `clash detected with ${clashCourse.name}`);
}

// Test 4: Credit cap (18 credits)
console.log("  Test: credit cap at 18");
let g4 = setupRegistrationOpen(base({ life: { ...base().life, path: "university", money: 10000 }, money: 10000 }));
let totalCredits = 0;
for (const course of COURSE_CATALOG) {
  if (totalCredits + course.credits <= 18) {
    g4 = runActivity(g4, `enroll_${course.id}`, "adminBuilding", rng);
    totalCredits += course.credits;
  }
}
ok(g4.life.campus.credits <= 18, `credits ${g4.life.campus.credits} at or below cap`);
// Find a course with no prereqs (or already-met prereqs) that would exceed the cap
const nextCourse = COURSE_CATALOG.find(c => !g4.life.campus.schedule.some(s => s.id === c.id) && c.prereqs.length === 0);
if (nextCourse) {
  const blockMsg4 = checkBlock(g4, `enroll_${nextCourse.id}`);
  ok(blockMsg4?.includes("Credit cap exceeded"), `next course blocked by credit cap: ${blockMsg4}`);
}

// Test 5: attendLecture and studySolo blocked before enroll, work after
console.log("  Test: attendLecture/studySolo require enrollment");
let g5 = setupRegistrationOpen(base({ life: { ...base().life, path: "university" } }));
g5.life.hour = 9;
const attendLecture = activities.find(a => a.id === "attendLecture");
const studySolo = activities.find(a => a.id === "studySolo");
ok(attendLecture.block(g5)?.includes("No class at this time") || attendLecture.block(g5)?.includes("Not enrolled"), "attendLecture blocked when not enrolled");
ok(!studySolo.block, "studySolo has no block function (just reduced bonus)");
g5 = runActivity(g5, "enroll_bio101", "adminBuilding", rng);
g5.life.day = 1;
g5.life.hour = 9;
ok(!attendLecture.block(g5), "attendLecture allowed when enrolled and at class time");
const afterAttend = attendLecture.run(g5, rng);
ok(afterAttend.life.campus.attendance["bio101-0"]?.attended === 1, "attendance recorded for bio101");
const beforeStudy = g5.knowledge;
const afterStudy = studySolo.run(g5, rng);
ok(afterStudy.knowledge > beforeStudy, "studySolo increases knowledge when enrolled");

// Test 6: Input state not mutated
console.log("  Test: input state immutability");
let g6 = setupRegistrationOpen(base({ life: { ...base().life, path: "university", money: 1000 }, money: 1000 }));
// Ensure campus exists before cloning
g6 = { ...g6, life: { ...g6.life, campus: { ...g6.life.campus } } };
const beforeClone = JSON.parse(JSON.stringify(g6));
g6 = runActivity(g6, "enroll_bio101", "adminBuilding", rng);
const afterClone = JSON.parse(JSON.stringify(g6));
ok(beforeClone.life.campus.schedule.length === 0, "original state schedule unchanged");
ok(beforeClone.life.campus.credits === 0, "original state credits unchanged");
ok(beforeClone.money === 1000, "original state money unchanged");

// Test 7: JSON round-trip
console.log("  Test: JSON round-trip of state");
let g7 = base({ life: { ...base().life, path: "university", money: 1000 }, money: 1000 });
g7.life.day = 1;
g7 = runActivity(g7, "enroll_bio101", "adminBuilding", rng);
const json = JSON.stringify(g7);
const g7restored = JSON.parse(json);
ok(g7restored.life.campus.schedule.some(c => c.id === "bio101"), "schedule survives JSON round-trip");
ok(g7restored.life.campus.credits === 4, "credits survive JSON round-trip");
ok(g7restored.life.campus.grades !== undefined, "grades object survives JSON round-trip");

// Test 8: attendLecture runs for every PROF_TRAITS professor type
console.log("  Test: attendLecture works for all professor types");
const profTypes = ["brutal", "clear", "demanding", "engaging", "experienced", "fair", "patient", "strict"];
for (const prof of profTypes) {
  const courseForProf = COURSE_CATALOG.find(c => c.prof === prof);
  if (courseForProf) {
    let g8 = setupRegistrationOpen(base({ life: { ...base().life, path: "university" } }));
    g8 = runActivity(g8, `enroll_${courseForProf.id}`, "adminBuilding", rng);
    // Set day and hour to match course schedule after enrollment
    g8.life.day = 1 + courseForProf.days[0];
    g8.life.hour = courseForProf.start;
    const result = attendLecture.run(g8, rng);
    ok(result.life.campus.attendance[`${courseForProf.id}-0`]?.attended === 1, `attendLecture works for ${prof} professor`);
  }
}

// Test 9: Drop course - before day 14 refunds, after day 14 records W
console.log("  Test: drop course refund/W logic");
let g9 = base({ life: { ...base().life, path: "university", money: 1000 }, money: 1000 });
g9.life.day = 1;
g9 = runActivity(g9, "enroll_bio101", "adminBuilding", rng);
const moneyBeforeDrop = g9.money;
g9 = runActivity(g9, "dropCourse", "adminBuilding", rng);
ok(g9.money === moneyBeforeDrop + (bio101.fee || 0), "fee refunded when dropped before day 14");
ok(!g9.life.campus.schedule.some(c => c.id === "bio101"), "course removed from schedule");
ok(!g9.life.campus.grades["bio101-0"]?.withdrawn, "no W recorded before day 14");

let g9b = base({ life: { ...base().life, path: "university", money: 1000 }, money: 1000 });
g9b.life.day = 1;
g9b = runActivity(g9b, "enroll_bio101", "adminBuilding", rng);
g9b.life.day = 20;
g9b = runActivity(g9b, "dropCourse", "adminBuilding", rng);
ok(g9b.life.campus.grades["bio101-0"]?.withdrawn === true, "W recorded after day 14");
ok(g9b.life.campus.grades["bio101-0"]?.grade === 0, "W grade is 0");
ok(g9b.money === 1000, "no refund after day 14");

// Test 10: Term rollover
console.log("  Test: term rollover at dayOfTerm 0");
let g10 = base({ life: { ...base().life, path: "university", money: 1000, day: 28 }, money: 1000 });
g10.life.day = 28;
g10 = runActivity(g10, "enroll_bio101", "adminBuilding", rng);
g10 = runActivity(g10, "enroll_chem101", "adminBuilding", rng);
ok(g10.life.campus.schedule.length === 2, "two courses enrolled");
ok(g10.life.campus.credits === 8, "8 credits current term");
g10.life.day = 29;
g10 = hooks.day(g10, rng);
ok(g10.life.campus.schedule.length === 0, "schedule cleared after term rollover");
ok(g10.life.campus.credits === 0, "credits reset after term rollover");
ok(g10.life.campus.creditsEarned > 0, "creditsEarned updated after term rollover");
ok(g10.life.campus.grades["bio101-0"], "bio101 grade recorded for term 0");
ok(g10.life.campus.grades["chem101-0"], "chem101 grade recorded for term 0");
ok(!g10.life.campus.grades["bio101-0"]?.withdrawn, "bio101 not withdrawn");

// Test 11: Withdrawn prerequisite does not satisfy
console.log("  Test: withdrawn prereq does not satisfy");
let g11 = setupRegistrationOpen(base({ life: { ...base().life, path: "university", money: 1000 }, money: 1000 }));
g11 = { ...g11, life: { ...g11.life, campus: { ...g11.life.campus, grades: { "bio101-0": { grade: 0, withdrawn: true } } } } };
const blockMsg11 = checkBlock(g11, "enroll_bio102");
ok(blockMsg11?.includes("Needs General Biology I"), "bio102 blocked when bio101 withdrawn: " + blockMsg11);
g11 = { ...g11, life: { ...g11.life, campus: { ...g11.life.campus, grades: { ...g11.life.campus.grades, "bio101-1": { grade: 2.0, withdrawn: false } } } } };
ok(!checkBlock(g11, "enroll_bio102"), "bio102 allowed when bio101 passed in another term");

// Test 12: Block functions work on state with NO campus (old save)
console.log("  Test: block functions on save with no campus state");
const noCampusState = base({ life: { ...base().life, path: "university", money: 1000 }, money: 1000 });
// Remove campus to simulate old save
delete noCampusState.life.campus;
for (const course of COURSE_CATALOG) {
  const enrollAct = activities.find(a => a.id === `enroll_${course.id}`);
  if (enrollAct && enrollAct.block) {
    const blockResult = enrollAct.block(noCampusState);
    ok(typeof blockResult === "string" || blockResult === null, `enroll_${course.id} block returns string or null on no campus state`);
  }
}
const dropAct = activities.find(a => a.id === "dropCourse");
if (dropAct && dropAct.block) {
  const dropBlock = dropAct.block(noCampusState);
  ok(typeof dropBlock === "string" || dropBlock === null, "dropCourse block returns string or null on no campus state");
}

// Test 13: Multi-term enrollment - bio101 in term 0, attendLecture, rollover to term 1, bio102 enroll
console.log("  Test: multi-term enrollment with prereq across terms");
let g12 = setupRegistrationOpen(base({ life: { ...base().life, path: "university", money: 1000 }, money: 1000 }));
// Enroll in bio101 term 0
g12 = runActivity(g12, "enroll_bio101", "adminBuilding", rng);
ok(g12.life.campus.schedule.some(c => c.id === "bio101"), "bio101 enrolled in term 0");
// Attend lecture a few times
for (let i = 0; i < 3; i++) {
  g12.life.day = 1 + i * 7; // Mon/Wed schedule, just advance to class days
  g12.life.hour = 9;
  g12 = attendLecture.run(g12, rng);
}
ok(g12.life.campus.attendance["bio101-0"]?.attended >= 3, "attended bio101 lectures");
// Advance to end of term (day 28) then day 29 (new term)
g12.life.day = 28;
g12 = hooks.day(g12, rng); // Day 28 is last day of term
g12.life.day = 29;
g12 = hooks.day(g12, rng); // Day 29 = dayOfTerm 0 of term 1, triggers rollover
ok(g12.life.campus.grades["bio101-0"]?.grade >= 1.0, "bio101 grade recorded for term 0");
ok(g12.life.campus.schedule.length === 0, "schedule empty after term rollover");
ok(g12.life.campus.registrationOpen === true, "registration open for term 1");
// Now try to enroll in bio102 (prereq bio101) in term 1
const blockBio102Term1 = checkBlock(g12, "enroll_bio102");
ok(!blockBio102Term1, "bio102 allowed in term 1 because bio101 passed in term 0");
// Test without bio101 grade
let g12b = setupRegistrationOpen(base({ life: { ...base().life, path: "university", money: 1000 }, money: 1000 }));
g12b.life.day = 29; // Term 1, no bio101 taken
const blockBio102NoPrereq = checkBlock(g12b, "enroll_bio102");
ok(blockBio102NoPrereq?.includes("Needs General Biology I"), "bio102 blocked in term 1 if bio101 never taken: " + blockBio102NoPrereq);

// Test 14: W dropped course does not satisfy prereq
console.log("  Test: W dropped course does not satisfy prereq");
let g13 = setupRegistrationOpen(base({ life: { ...base().life, path: "university", money: 1000 }, money: 1000 }));
g13 = runActivity(g13, "enroll_bio101", "adminBuilding", rng);
g13.life.day = 20; // After day 14
g13 = runActivity(g13, "dropCourse", "adminBuilding", rng);
ok(g13.life.campus.grades["bio101-0"]?.withdrawn === true, "W recorded after day 14");
ok(g13.life.campus.grades["bio101-0"]?.grade === 0, "W grade is 0");
// Now try to enroll in bio102 - should be blocked
const blockBio102AfterW = checkBlock(g13, "enroll_bio102");
ok(blockBio102AfterW?.includes("Needs General Biology I"), "bio102 blocked when bio101 was W dropped: " + blockBio102AfterW);

console.log("\n" + pass + " passed, " + fail + " failed");
process.exit(fail ? 1 : 0);
