// Verification script for home content pack
// Run: node src/scripts/verifyPack_home.mjs

import { E } from "../campaign/events/dsl.js";
import {
  locations,
  geo,
  activities,
  jobs,
  events,
  hooks,
  status,
  panels,
  startHousingChoice,
} from "../campaign/content/home.js";

let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log(`${c ? "PASS" : "FAIL"}  ${m}`); };
const deepEqual = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const clone = (o) => JSON.parse(JSON.stringify(o));

// Seeded RNG for deterministic tests
function makeRng(seed = 12345) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

// Base game state (copy style from verifyLifeLoop.mjs)
function base(overrides = {}) {
  return {
    level: "layperson",
    fatigue: 10,
    money: 500,
    reputation: 0,
    morale: 50,
    fitness: 10,
    knowledge: 10,
    confidence: 10,
    ambition: 10,
    life: {
      day: 10,
      hour: 10,
      location: "home",
      satiety: 70,
      mood: 60,
      rentDueDay: 7,
      rentLate: 0,
      jobs: [],
      worked: {},
      missesThisWeek: {},
      shiftsMissed: 0,
      career: {},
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
      log: [],
      pantry: 4,
      lastDone: {},
      school: null,
      path: "university",
      // home state will be added by tests
    },
    ...overrides,
  };
}

console.log("=== Home Pack Verification ===\n");

// 1. Pack structure
console.log("--- Pack Structure ---");
ok(locations && typeof locations === "object", "locations exported");
ok(geo && typeof geo === "object", "geo exported");
ok(Array.isArray(activities), "activities exported as array");
ok(jobs && typeof jobs === "object", "jobs exported");
ok(Array.isArray(events), "events exported as array");
ok(hooks && typeof hooks === "object", "hooks exported");
ok(typeof status === "function", "status exported as function");
ok(panels && typeof panels === "object", "panels exported");
ok(typeof startHousingChoice === "function", "startHousingChoice exported");

// 2. Locations have required fields
console.log("\n--- Locations ---");
for (const [id, loc] of Object.entries(locations)) {
  ok(typeof loc.name === "string" && loc.name.length > 0, `location ${id} has name`);
  ok(Array.isArray(loc.hours) && loc.hours.length === 2, `location ${id} has hours`);
  ok(typeof loc.travel === "number" && loc.travel >= 0, `location ${id} has travel`);
  ok(typeof loc.blurb === "string", `location ${id} has blurb`);
}

// 3. Every location has geo entry
console.log("\n--- Geo Entries ---");
for (const id of Object.keys(locations)) {
  ok(geo[id] && typeof geo[id].x === "number" && typeof geo[id].y === "number" && typeof geo[id].district === "string", `location ${id} has geo entry`);
  ok(["campus", "downtown", "riverside", "eastside", "industrial"].includes(geo[id].district), `location ${id} has valid district`);
}

// 4. Activities have required fields and valid at locations
console.log("\n--- Activities ---");
const allLocationIds = new Set([...Object.keys(locations), "home", "dorm", "rentedRoom", "studio", "oneBedroom", "station", "library", "gym", "diner", "park", "arena", "dispatch", "hospital", "crosswind", "ems4", "lecture", "college", "rescue", "thrift", "mall", "coffee", "grocery", "bar", "dealership", "bikeshop"]);
for (const act of activities) {
  ok(typeof act.id === "string", `activity ${act.id} has id`);
  ok(Array.isArray(act.at) && act.at.length > 0, `activity ${act.id} has at`);
  ok(typeof act.name === "string", `activity ${act.id} has name`);
  ok(typeof act.hours === "number" && act.hours >= 0, `activity ${act.id} has hours`);
  ok(typeof act.desc === "string", `activity ${act.id} has desc`);
  // Check at locations exist
  for (const locId of act.at) {
    ok(allLocationIds.has(locId), `activity ${act.id} references valid location ${locId}`);
  }
  // No em/en dashes in player-facing strings
  ok(!act.name.includes("–") && !act.name.includes("—"), `activity ${act.id} name has no dashes`);
  ok(!act.desc.includes("–") && !act.desc.includes("—"), `activity ${act.id} desc has no dashes`);
  if (act.block) ok(typeof act.block === "function", `activity ${act.id} block is function`);
  if (act.run) ok(typeof act.run === "function", `activity ${act.id} run is function`);
}

// 5. Events are valid E() objects
console.log("\n--- Events ---");
for (const ev of events) {
  ok(ev.id && typeof ev.id === "string", `event has id`);
  ok(ev.title && typeof ev.title === "string", `event ${ev.id} has title`);
  ok(Array.isArray(ev.lines), `event ${ev.id} has lines`);
  ok(Array.isArray(ev.choices), `event ${ev.id} has choices`);
  if (ev.w) ok(typeof ev.w === "function", `event ${ev.id} when is function`);
  // No em/en dashes in player-facing strings
  ok(!ev.title.includes("–") && !ev.title.includes("—"), `event ${ev.id} title has no dashes`);
  for (const line of ev.lines) {
    const text = line.text || line;
    ok(!text.includes("–") && !text.includes("—"), `event ${ev.id} line has no dashes`);
  }
  for (const choice of ev.choices) {
    ok(!choice.text.includes("–") && !choice.text.includes("—"), `event ${ev.id} choice has no dashes`);
    if (choice.reply) {
      for (const r of choice.reply) {
        ok(!r.text.includes("–") && !r.text.includes("—"), `event ${ev.id} reply has no dashes`);
      }
    }
  }
}

// 6. Hooks are functions and return new objects (immutability)
console.log("\n--- Hooks ---");
const hookNames = ["hour", "day", "week", "callDone", "shiftDone"];
for (const name of hookNames) {
  ok(typeof hooks[name] === "function", `hook ${name} is function`);
}

// Test hook immutability
const rng = makeRng(42);
let g = base({ life: { ...base().life, home: { pet: { type: "dog", name: "Buddy", age: 1, health: 80, happiness: 70, lastCareDay: 9, neglectDays: 0, hasSitter: false }, petFoodCost: 8, petAdoptDay: 5, housing: "studio", rent: 150, leaseDaysLeft: 300, choreLevel: 50, laundryLevel: 50, movedDay: 5, moodBoost: 5, burnoutRecovery: 3, vacationDaysUsed: 0 } } });
const gBeforeHour = clone(g);
const gAfterHour = hooks.hour(g, rng);
ok(!deepEqual(gAfterHour, gBeforeHour), "hour hook returns new object");
ok(deepEqual(gAfterHour, gBeforeHour) === false, "hour hook does not mutate input");
// Verify input unchanged
ok(gAfterHour !== gBeforeHour, "hour hook returns different reference");
ok(gAfterHour.life !== gBeforeHour.life, "hour hook returns new life object");
ok(gAfterHour.life.home !== gBeforeHour.life.home, "hour hook returns new home object");

const gBeforeDay = clone(g);
const gAfterDay = hooks.day(g, rng);
ok(!deepEqual(gAfterDay, gBeforeDay), "day hook returns new object");
ok(gAfterDay !== gBeforeDay, "day hook returns different reference");
ok(gAfterDay.life !== gBeforeDay.life, "day hook returns new life object");
ok(gAfterDay.life.home !== gBeforeDay.life.home, "day hook returns new home object");

const gBeforeWeek = clone(g);
const gAfterWeek = hooks.week(g, rng);
ok(!deepEqual(gAfterWeek, gBeforeWeek), "week hook returns new object");
ok(gAfterWeek !== gBeforeWeek, "week hook returns different reference");

const gBeforeCall = clone(g);
const gAfterCall = hooks.callDone(g, { scen: "test", source: "shift", jobId: "patrol", correct: true, died: false }, rng);
ok(!deepEqual(gAfterCall, gBeforeCall), "callDone hook returns new object");

const gBeforeShift = clone(g);
const gAfterShift = hooks.shiftDone(g, "patrol", rng);
ok(!deepEqual(gAfterShift, gBeforeShift), "shiftDone hook returns new object");

// 7. Hooks tolerate missing home state (old saves)
console.log("\n--- Old Save Tolerance ---");
const gNoHome = base(); // no g.life.home
ok(hooks.hour(gNoHome, rng) !== null, "hour tolerates missing home");
ok(hooks.day(gNoHome, rng) !== null, "day tolerates missing home");
ok(hooks.week(gNoHome, rng) !== null, "week tolerates missing home");
ok(hooks.callDone(gNoHome, {}, rng) !== null, "callDone tolerates missing home");
ok(hooks.shiftDone(gNoHome, "patrol", rng) !== null, "shiftDone tolerates missing home");

// 8. Status function returns chips array
console.log("\n--- Status ---");
const gWithHome = base({ life: { ...base().life, home: { pet: { type: "dog", name: "Buddy", health: 80, happiness: 70 }, housing: "studio", rent: 150, leaseDaysLeft: 300, choreLevel: 20, laundryLevel: 40, applianceBroken: true, hasInsurance: true, neighborFriendship: 15, travelBlocked: false, timeOffRequested: true, vacationDaysUsed: 3 } } });
const chips = status(gWithHome);
ok(Array.isArray(chips), "status returns array");
ok(chips.length > 0, "status returns chips for home state");
for (const chip of chips) {
  ok(typeof chip.label === "string" && chip.label.length > 0, `chip has label: ${chip.label}`);
  ok(["good", "warn", "bad"].includes(chip.tone), `chip has valid tone: ${chip.tone}`);
}

// 9. startHousingChoice function
console.log("\n--- startHousingChoice ---");
for (const choice of ["parents", "dorm", "rentedRoom", "roommates", "invalid"]) {
  const g2 = startHousingChoice(base(), choice);
  ok(g2.life.home !== undefined, `startHousingChoice(${choice}) sets home`);
  ok(g2.life.home.housing !== undefined, `startHousingChoice(${choice}) sets housing`);
  ok(g2.life.home.rent !== undefined, `startHousingChoice(${choice}) sets rent`);
  ok(g2.life.home.commute !== undefined, `startHousingChoice(${choice}) sets commute`);
  ok(g2.life.home.comfort !== undefined, `startHousingChoice(${choice}) sets comfort`);
  ok(g2.life.home.noise !== undefined, `startHousingChoice(${choice}) sets noise`);
  ok(g2.life.home.landlord !== undefined, `startHousingChoice(${choice}) sets landlord`);
  ok(g2.life.home.movedDay !== undefined, `startHousingChoice(${choice}) sets movedDay`);
  ok(g2.life.home.choreLevel === 50, `startHousingChoice(${choice}) initializes chores`);
  ok(g2.life.home.laundryLevel === 50, `startHousingChoice(${choice}) initializes laundry`);
  ok(g2.life.home.vacationDaysUsed === 0, `startHousingChoice(${choice}) initializes vacation`);
  ok(g2.life.home.pet === null, `startHousingChoice(${choice}) clears pet`);
  ok(g2.life.home.hasInsurance === false, `startHousingChoice(${choice}) clears insurance`);
}

// 10. Activities with block and run functions work correctly
console.log("\n--- Activity Block/Run Tests ---");
const rng2 = makeRng(999);
let gTest = base({ life: { ...base().life, home: { housing: "studio", rent: 150, rentLate: false, vacationDaysUsed: 0 } }, reputation: 10 });
const actTravel = activities.find(a => a.id === "travelBeach");
ok(actTravel, "travelBeach activity exists");
if (actTravel) {
  const blocked = actTravel.block(gTest);
  ok(blocked === null, "travelBeach not blocked when conditions met");
  const gAfter = actTravel.run(gTest, rng2);
  ok(gAfter.life.home.lastTrip !== undefined, "travelBeach run sets lastTrip");
  ok(gAfter.life.home.moodBoost > 0, "travelBeach run adds moodBoost");
  ok(gAfter.life.home.burnoutRecovery > 0, "travelBeach run adds burnoutRecovery");
}

// Test travel blocked when employer denies
const gBlocked = base({ life: { ...base().life, home: { housing: "studio", travelBlocked: true } } });
ok(actTravel.block(gBlocked) === "Your employer denied the time-off request", "travelBeach blocked when travelBlocked");

// Test pet adoption blocked when already have pet
const gHasPet = base({ life: { ...base().life, home: { housing: "studio", pet: { type: "dog" } } } });
const actAdoptDog = activities.find(a => a.id === "adoptDog");
ok(actAdoptDog.block(gHasPet) === "You already have a pet", "adoptDog blocked when pet exists");

// Test pet adoption blocked in dorm
const gDorm = base({ life: { ...base().life, home: { housing: "dorm" } } });
ok(actAdoptDog.block(gDorm) === "Dorms do not allow pets", "adoptDog blocked in dorm");

// Test pet care blocked when no pet
const actPetCare = activities.find(a => a.id === "petCare");
ok(actPetCare.block(base()) === "You do not have a pet", "petCare blocked when no pet");

// Test housing move activities
const actMoveDorm = activities.find(a => a.id === "moveDorm");
const gUni = base({ life: { ...base().life, path: "university" } });
ok(actMoveDorm.block(gUni) === null, "moveDorm allowed for university student");
const gWork = base({ life: { ...base().life, path: "workforce" } });
ok(actMoveDorm.block(gWork) === "Only university students can live in the dorm", "moveDorm blocked for workforce");

// Test skipRentForTrip
const actSkipRent = activities.find(a => a.id === "skipRentForTrip");
const gRentOk = base({ life: { ...base().life, home: { housing: "studio", rentLate: false } } });
ok(actSkipRent.block(gRentOk) === null, "skipRentForTrip allowed when rent not late");
const gRentLate = base({ life: { ...base().life, home: { housing: "studio", rentLate: true } } });
ok(actSkipRent.block(gRentLate) === "Rent is already late", "skipRentForTrip blocked when rent late");

// 11. Events fire when they should (two-sided assertions)
console.log("\n--- Event Two-Sided Assertions ---");
// pet_aging fires after 3 years
let gPetOld = base({ life: { ...base().life, home: { pet: { type: "dog", health: 80 }, petAdoptDay: 1 } } });
gPetOld.life.day = 1100; // > 3 years
gPetOld.life.hour = 10;
const evPetAging = events.find(e => e.id === "pet_aging");
ok(evPetAging.when(gPetOld) === true, "pet_aging fires after 3 years");
const gPetYoung = base({ life: { ...base().life, home: { pet: { type: "dog" }, petAdoptDay: 1 } } });
gPetYoung.life.day = 100;
ok(evPetAging.when(gPetYoung) === false, "pet_aging does not fire before 3 years");

// pet_loss fires after 8 years with low health
let gPetDying = base({ life: { ...base().life, home: { pet: { type: "dog", health: 30 }, petAdoptDay: 1 } } });
gPetDying.life.day = 3000;
const evPetLoss = events.find(e => e.id === "pet_loss");
ok(evPetLoss.when(gPetDying) === true, "pet_loss fires after 8 years with low health");
const gPetHealthy = base({ life: { ...base().life, home: { pet: { type: "dog", health: 90 }, petAdoptDay: 1 } } });
gPetHealthy.life.day = 3000;
ok(evPetLoss.when(gPetHealthy) === false, "pet_loss does not fire with good health");

// pet_welfare_visit fires after 3 neglect days
let gNeglect = base({ life: { ...base().life, home: { pet: { type: "dog", neglectDays: 3 } } } });
const evWelfare = events.find(e => e.id === "pet_welfare_visit");
ok(evWelfare.when(gNeglect) === true, "pet_welfare_visit fires after 3 neglect days");
const gNoNeglect = base({ life: { ...base().life, home: { pet: { type: "dog", neglectDays: 1 } } } });
ok(evWelfare.when(gNoNeglect) === false, "pet_welfare_visit does not fire before 3 neglect days");

// landlord_dispute_repair fires when appliance broken and strict landlord
let gStrictLandlord = base({ life: { ...base().life, home: { housing: "studio", applianceBroken: true, landlord: "strict" } } });
const evLandlordRepair = events.find(e => e.id === "landlord_dispute_repair");
ok(evLandlordRepair.when(gStrictLandlord) === true, "landlord_dispute_repair fires for strict landlord");
const gNiceLandlord = base({ life: { ...base().life, home: { housing: "studio", applianceBroken: true, landlord: "responsive" } } });
ok(evLandlordRepair.when(gNiceLandlord) === false, "landlord_dispute_repair does not fire for responsive landlord");

// break_in fires when no insurance
let gNoIns = base({ life: { ...base().life, home: { housing: "studio", hasInsurance: false } } });
const evBreakIn = events.find(e => e.id === "break_in");
ok(evBreakIn.when(gNoIns) === true, "break_in fires when no insurance");
const gHasIns = base({ life: { ...base().life, home: { housing: "studio", hasInsurance: true } } });
ok(evBreakIn.when(gHasIns) === false, "break_in does not fire when has insurance");

// pests fires when chore level low
let gMessy = base({ life: { ...base().life, home: { housing: "studio", choreLevel: 20 } } });
const evPests = events.find(e => e.id === "pests");
ok(evPests.when(gMessy) === true, "pests fires when chore level low");
const gClean = base({ life: { ...base().life, home: { housing: "studio", choreLevel: 80 } } });
ok(evPests.when(gClean) === false, "pests does not fire when chore level high");

// eviction_warning fires when rent late 2+ weeks
let gLateRent = base({ life: { ...base().life, home: { housing: "studio", rentLate: true, rentLateWeeks: 2 } } });
const evEviction = events.find(e => e.id === "eviction_warning");
ok(evEviction.when(gLateRent) === true, "eviction_warning fires when rent late 2 weeks");
const gRentOk2 = base({ life: { ...base().life, home: { housing: "studio", rentLate: false } } });
ok(evEviction.when(gRentOk2) === false, "eviction_warning does not fire when rent not late");

// damage_rental fires after 180 days
let gLongTenancy = base({ life: { ...base().life, home: { housing: "studio", depositPaid: 500, depositAtRisk: false, movedDay: 1 } } });
gLongTenancy.life.day = 200;
const evDamage = events.find(e => e.id === "damage_rental");
ok(evDamage.when(gLongTenancy) === true, "damage_rental fires after 180 days");
const gNewTenancy = base({ life: { ...base().life, home: { housing: "studio", depositPaid: 500, depositAtRisk: false, movedDay: 1 } } });
gNewTenancy.life.day = 50;
ok(evDamage.when(gNewTenancy) === false, "damage_rental does not fire before 180 days");

// 12. Activity at locations exist in pack or life.js LOCATIONS
console.log("\n--- Activity Location Validation ---");
const lifeLocations = ["home", "station", "library", "gym", "diner", "park", "arena", "dispatch", "hospital", "crosswind", "ems4", "lecture", "college", "rescue", "thrift", "mall", "coffee", "grocery", "bar", "dealership", "bikeshop"];
const packLocations = Object.keys(locations);
const validActivityLocations = new Set([...lifeLocations, ...packLocations]);
for (const act of activities) {
  for (const locId of act.at) {
    ok(validActivityLocations.has(locId), `activity ${act.id} at location ${locId} is valid`);
  }
}

// 13. Every new location has geo entry
console.log("\n--- New Location Geo Validation ---");
for (const locId of packLocations) {
  ok(geo[locId] !== undefined, `location ${locId} has geo entry`);
}

// 14. No em/en dashes in any player-facing strings (comprehensive check)
console.log("\n--- Em/En Dash Check ---");
function checkNoDashes(obj, path = "") {
  if (typeof obj === "string") {
    const hasDash = obj.includes("–") || obj.includes("—");
    ok(!hasDash, `no em/en dash in ${path}`);
    return !hasDash;
  }
  if (Array.isArray(obj)) {
    return obj.every((v, i) => checkNoDashes(v, `${path}[${i}]`));
  }
  if (obj && typeof obj === "object") {
    return Object.entries(obj).every(([k, v]) => checkNoDashes(v, `${path}.${k}`));
  }
  return true;
}
checkNoDashes(locations, "locations");
checkNoDashes(activities, "activities");
checkNoDashes(events, "events");
checkNoDashes(status(base({ life: { ...base().life, home: { pet: { name: "Buddy", health: 80, happiness: 70 }, housing: "studio" } } })), "status output");

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
