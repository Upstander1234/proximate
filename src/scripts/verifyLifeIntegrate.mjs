import {
  ACTIVITIES, GEO_ALL, JOBS, LOCATIONS, isOpen, PACK_EVENTS, PACK_PANELS, ageOn, advance, applyJob, blockedReason, canVisit, packStatus,
  doActivity, finishCallShift, finishLifeCall, mergeContentPacks, newLife, registerPack, settleShiftIfOver,
  startPagedShift, travel, travelBlock, visibleLocations, workShift,
} from "../campaign/life.js";
import { modesFor, VEHICLES } from "../campaign/transport.js";
import { arrest, useSubstance } from "../campaign/conduct.js";

let pass = 0, fail = 0;
const ok = (condition, message) => {
  condition ? pass++ : fail++;
  console.log(`${condition ? "PASS" : "FAIL"}  ${message}`);
};
const base = (overrides = {}) => {
  const { life, ...state } = overrides;
  return {
    level: "layperson", fatigue: 10, money: 20000, reputation: 0, fitness: 10, knowledge: 10, confidence: 10, ambition: 10,
    ...state, life: { ...newLife("workforce"), ...life },
  };
};
const seeded = (initial) => () => {
  initial = (initial * 1664525 + 1013904223) >>> 0;
  return initial / 4294967296;
};
const addTrace = (g, entry) => ({ ...g, life: { ...g.life, packTrace: [...(g.life.packTrace || []), entry] } });

const fakePack = {
  id: "integrationTest",
  locations: {
    packplace: { name: "Pack Place", hours: [0, 24], blurb: "A test location.",
      access: (g) => (g.life.denyPackPlace ? "Pack access denied." : null) },
  },
  geo: { packplace: { x: 7, y: 1, district: "industrial" } },
  activities: [{
    id: "packActivity", at: ["packplace"], name: "Test pack activity", hours: 0.5, effects: { knowledge: 1 },
    block: (g) => (g.life.blockPackActivity ? "Pack activity blocked." : null),
    run: (g, rng) => ({ ...g, life: { ...g.life, packRun: (g.life.packRun || 0) + rng() } }),
  }],
  jobs: {},
  events: [{ id: "integrationPackEvent", title: "Test event" }],
  hooks: {
    hour: (g) => addTrace(g, { hook: "hour", day: g.life.day, hour: g.life.hour }),
    day: (g) => addTrace(g, { hook: "day", day: g.life.day, hour: g.life.hour }),
    week: (g) => addTrace(g, { hook: "week", day: g.life.day, hour: g.life.hour, money: g.money }),
    callDone: (g, info) => addTrace(g, { hook: "callDone", info }),
    shiftDone: (g, jobId) => addTrace(g, { hook: "shiftDone", jobId }),
  },
  status: () => [{ label: "Pack test", tone: "good" }],
  panels: { integrationTestPanel: () => null },
};

registerPack(fakePack);
const packActivity = ACTIVITIES.find((activity) => activity.id === "packActivity");
ok(GEO_ALL.packplace.district === "industrial" && PACK_EVENTS.some((event) => event.id === "integrationPackEvent")
  && PACK_PANELS.integrationTestPanel && JOBS.patrol && packActivity && packStatus(base()).some((chip) => chip.label === "Pack test"),
"content pack tables, geo, events, panels and status register");
ok(canVisit({ ...base(), life: { ...newLife("workforce"), denyPackPlace: true } }, "packplace") === "Pack access denied.",
  "pack location access returns its reason");
const blockedPackActivity = { ...base({ location: "packplace", blockPackActivity: true }), life: { ...newLife("workforce"),
  location: "packplace", blockPackActivity: true } };
ok(blockedReason(packActivity, blockedPackActivity) === "Pack activity blocked.", "pack activity block returns its reason");
const ranPackActivity = doActivity({ ...blockedPackActivity, life: { ...blockedPackActivity.life, blockPackActivity: false } },
  "packActivity", () => 0.25);
ok(ranPackActivity.knowledge > blockedPackActivity.knowledge && ranPackActivity.life.packRun === 0.25,
  "pack activity applies effects before its seeded run callback");
let duplicateError = "";
try {
  mergeContentPacks([{ id: "duplicateLocation", locations: { home: { name: "Duplicate" } } }]);
} catch (error) {
  duplicateError = error.message;
}
ok(duplicateError.includes("Duplicate location id"), "duplicate content ids fail with a clear error");

const weekStart = base({ money: 500, life: { day: 63, hour: 23, rentDueDay: 63 } });
const weekEnd = advance(weekStart, 2, { asleep: true, rng: seeded(7) });
const weekHooks = weekEnd.life.packTrace.filter((entry) => ["hour", "day", "week"].includes(entry.hook));
ok(weekHooks.map((entry) => entry.hook).join(",") === "hour,day,week,hour"
  && weekHooks.every((entry) => entry.day === 64 && entry.hour === 1)
  && weekHooks.find((entry) => entry.hook === "week").money <= 350,  // other packs may charge weekly costs before this one runs
"hour, day and Sunday hooks run in order at the final clock after rent");

const start = base();
const walkingHours = modesFor(start, "library").find((entry) => entry.mode === "walk").hours;
const walked = travel(start, "library", { mode: "walk" }, seeded(12));
ok(Math.abs(walked.life.hour - start.life.hour - walkingHours) < 1e-9 && walked.life.location === "library",
  "walking from home to the library takes modesFor walk hours");
const carState = { ...base(), life: { ...newLife("workforce"), transport: { car: "compact" } } };
const coffee = travel(carState, "coffee", { mode: "car" }, seeded(13));
const afterParking = travel(advance(coffee, 1.25, { rng: seeded(14) }), "home", { mode: "walk" }, seeded(15));
ok(coffee.life.transport.parkedAt?.loc === "coffee" && Math.abs(coffee.money - afterParking.money - 3) < 1e-6,
  "leaving a metered car space charges parking by the hour");

const duiBase = { ...base(), life: { ...newLife("workforce"), transport: { car: "compact" } } };
const drinking = useSubstance(duiBase, "alcohol", { amount: 0.09 / 0.022 });
const driveHours = modesFor(drinking, "coffee").find((entry) => entry.mode === "car").hours;
const duiTrip = travel(drinking, "coffee", { mode: "car" }, () => 0);
ok(duiTrip.life.location === "home" && duiTrip.life.transport.parkedAt === null
  && duiTrip.life.transport.license.suspendedUntil > duiTrip.life.day
  && Math.abs(duiTrip.life.day * 24 + duiTrip.life.hour - (drinking.life.day * 24 + drinking.life.hour + driveHours + 12)) < 1e-6
  && duiTrip.life.conduct.fines.some((fine) => fine.reason === "vehicle impound" && fine.amount === 250),
"a DUI suspends the license, impounds the car and sends the player home after 12 hours");

const bannedMall = { ...base(), life: { ...newLife("workforce"), conduct: { bans: { mall: 100 } } } };
const noCourt = base();
const atClosedCourthouse = { ...noCourt, life: { ...noCourt.life, location: "courthouse" } };
const courtState = arrest(noCourt, "test offense");
ok(!visibleLocations(bannedMall).includes("mall") && !visibleLocations(noCourt).includes("courthouse")
  && !visibleLocations(atClosedCourthouse).includes("courthouse")
  && visibleLocations(courtState).includes("courthouse"), "banned malls hide and courthouse access requires a court date");

const underage = base({ life: { location: "bar" } });
ok(ageOn(underage.life.day, underage.life.birthDay) === 18
  && travelBlock(underage, "bar") === "You must be 21 to enter the bar."
  && blockedReason(ACTIVITIES.find((activity) => activity.id === "drink"), underage) === "You must be 21 to buy alcohol.",
"an 18-year-old cannot enter a bar or buy alcohol");
const pillActivity = ACTIVITIES.find((activity) => activity.id === "studyPills");
const noPillMoney = { ...base({ money: 14 }), life: { ...newLife("workforce"), location: "library", hour: 8 } };
ok(blockedReason(pillActivity, noPillMoney) === "Can't afford it", "illegal activity prices block unaffordable purchases");
const mall = { ...base(), life: { ...newLife("workforce"), location: "mall", hour: 10 } };
const caughtShoplifting = doActivity(mall, "shopliftMall", () => 0);
const successfulShoplifting = doActivity(mall, "shopliftMall", () => 0.99);
ok(caughtShoplifting.life.conduct.bans.mall > mall.life.day
  && caughtShoplifting.life.conduct.fines.some((fine) => fine.amount === 250)
  && successfulShoplifting.money === mall.money + 20
  && successfulShoplifting.life.log.some((entry) => entry.text === "You sell it online."),
"shoplifting adds a ban and fine when caught, or half value when successful");
const cannabisUser = useSubstance({ ...base(), level: "emt", reputation: 15 },
  "cannabis", { amount: 1 });
const emsApplicant = applyJob(cannabisUser, "ems911");
const baristaApplicant = applyJob(cannabisUser, "barista");
ok(!emsApplicant.life.jobs.includes("ems911") && baristaApplicant.life.jobs.includes("barista"),
  "pre-employment drug testing refuses EMS but does not affect barista hiring");

const impaired = {
  ...base(),
  level: "emt",
  life: { ...newLife("workforce"), day: 59, hour: 6.5, location: "ems4", jobs: ["ems911"],
    conduct: { uses: [{ sub: "cannabis", t: 59 * 24 + 6.5, amount: 1 }] } },
};
const refusedShift = startPagedShift(impaired, "ems911", seeded(20));
ok(!refusedShift.life.jobs.includes("ems911") && !refusedShift.life.onShift
  && refusedShift.life.conduct.tests.some((test) => test.kind === "suspicion"),
"an intoxicated player fails a deterministic suspicion test and loses the paged shift job");

const highStudy = useSubstance({ ...base(), life: { ...newLife("workforce"), location: "library", hour: 8 } },
  "cannabis", { amount: 1 });
const studied = doActivity(highStudy, "study");
ok(Math.abs(studied.knowledge - 11.4) < 1e-9, "cannabis focus multiplier lowers study gain");

const bystander = {
  ...base(),
  life: { ...newLife("workforce"), location: "diner",
    pendingCall: { scen: "fbao", source: "bystander", t: 57 * 24 + 7, loc: "diner" } },
};
const completedCall = finishLifeCall(bystander, { correct: true, died: false, callHours: 0.25 });
const completedShift = finishCallShift({ ...base(), life: { ...newLife("workforce"), jobs: ["ems911"] } }, "ems911");
const settledShift = settleShiftIfOver({ ...base(), life: { ...newLife("workforce"), day: 59, hour: 19,
  onShift: { jobId: "ems911", end: 59 * 24 + 18, pages: [] } } });
ok(completedCall.life.packTrace.filter((entry) => entry.hook === "callDone").length === 1
  && completedShift.life.packTrace.filter((entry) => entry.hook === "callDone").length === 1
  && completedShift.life.packTrace.filter((entry) => entry.hook === "shiftDone").length === 1
  && settledShift.life.packTrace.filter((entry) => entry.hook === "shiftDone").length === 1,
"callDone fires per completed call run and shiftDone fires once for both shift completion paths");

const oldLife = { ...newLife("workforce"), jobs: ["fleetPorter"], hour: 6.5 };
delete oldLife.birthDay;
delete oldLife.conduct;
delete oldLife.transport;
delete oldLife.onShift;
delete oldLife.pendingCall;
let oldSaveWorked = true;
try {
  let oldSave = { ...base(), life: oldLife };
  oldSave = travel(oldSave, "crosswind");
  oldSave = workShift(oldSave, "fleetPorter");
  oldSave = travel(oldSave, "home");
  oldSave = doActivity(oldSave, "sleep");
  oldSave = advance(oldSave, 7 * 24, { asleep: true, rng: seeded(30) });
  oldSaveWorked = oldSave.life.day > 57 && oldSave.life.rentDueDay >= 63;
} catch {
  oldSaveWorked = false;
}
ok(oldSaveWorked, "an old save without transport or conduct state can travel, work and sleep through a week");

// A pack hook that returns {} (a stub) must not wipe the game state for the packs after it.
// (Regression: the civic pack's stub hooks returned {} and the next pack crashed on g.life.)
{
  const savedErr = console.error; let logged = 0; console.error = () => { logged++; };
  registerPack({ id: "stubReturnsEmpty", hooks: { hour: () => ({}), day: () => undefined, week: () => ({}) } });
  let survived = null;
  try { survived = advance(base({ money: 500 }), 30, { rng: seeded(3) }); } catch { survived = null; }
  console.error = savedErr;
  ok(survived && survived.life && survived.life.day >= 57 && logged > 0, "a pack hook returning {} is ignored and does not wipe the game state");
}

// Every merged place is a real place: name, opening hours, map position, and the Town screen can ask if it is open.
// (Regression: a pack listed three other towns under `locations`; they had no hours and crashed the Town screen.)
{
  const bad = Object.entries(LOCATIONS).filter(([id, L]) => !L.name || !Array.isArray(L.hours) || L.hours.length !== 2 || !GEO_ALL[id]).map(([id]) => id);
  ok(bad.length === 0, `every merged location has a name, hours and a map position (${bad.join(", ") || "all"})`);
  let threw = null;
  for (const id of Object.keys(LOCATIONS)) { try { isOpen(id, 60, 12); } catch { threw = id; } }
  ok(threw === null, `isOpen works for every merged location (${threw || "all"})`);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
