// Rules check for access, work, activities, pantry meals, and activity cooldowns.
// Run: node src/scripts/verifyLifeAccess.mjs
import {
  newLife, canVisit, visibleLocations, visibleJobs, travel, quitJob, doActivity, blockedReason,
  LOCATIONS, JOBS, ACTIVITIES, applyBlock,
} from "../campaign/life.js";

let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log(`${c ? "PASS" : "FAIL"}  ${m}`); };
const base = (path = "university", g = {}) => ({
  level: "layperson", fatigue: 10, money: 250, reputation: 0, fitness: 10, knowledge: 10, confidence: 10,
  ...g, life: { ...newLife(path), jobs: [], ...(g.life || {}) },
});
const act = (id) => ACTIVITIES.find((a) => a.id === id);

let workforce = base("workforce");
ok(!visibleLocations(workforce).includes("lecture") && travel(workforce, "lecture") === workforce,
  "workforce players cannot see or travel to lecture halls");
let university = base();
ok(visibleLocations(university).includes("lecture") && travel(university, "lecture").life.location === "lecture",
  "university students can see and travel to lecture halls");
ok(visibleLocations(base("community")).includes("college") && !visibleLocations(workforce).includes("college"),
  "community students see college while workforce players do not");
workforce = base("workforce", { life: { course: { id: "emt" } } });
ok(visibleLocations(workforce).includes("college") && visibleLocations(workforce).includes("ems4"),
  "workforce students in the EMT course can visit college and EMS 4");
ok(canVisit(base(), "unknown") === "No such place", "unknown locations return No such place");

const staffPlaces = ["station", "rescue", "dispatch", "crosswind", "ems4"];
const noJobs = base();
ok(staffPlaces.every((id) => !visibleLocations(noJobs).includes(id)), "staff workplaces and EMS 4 are hidden without access");
const patrol = base("university", { life: { jobs: ["patrol"] } });
ok(visibleLocations(patrol).includes("station") &&
  ["rescue", "dispatch", "crosswind", "ems4"].every((id) => !visibleLocations(patrol).includes(id)),
"PATROL grants station access only");
const ift = base("workforce", { life: { jobs: ["ift"] } });
ok(visibleLocations(ift).includes("crosswind") &&
  ["station", "rescue", "dispatch", "ems4"].every((id) => !visibleLocations(ift).includes(id)),
"IFT grants Crosswind access only");
let atStation = travel(patrol, "station");
atStation = quitJob(atStation, "patrol");
// After quitting PATROL, station access is lost. Current location is no longer force-visible.
ok(atStation.life.location === "station" && !visibleLocations(atStation).includes("station"),
  "a player stays at the station after quitting PATROL but loses visibility");
const home = travel(atStation, "home");
ok(home.life.location === "home" && travel(home, "station") === home,
  "a former PATROL volunteer can leave but cannot return to the station");
// A workforce player at the station cannot see it in visibleLocations without access.
ok(!visibleLocations(base("workforce", { life: { location: "station" } })).includes("station"),
  "the current location is not visible after access is lost");

ok(!visibleJobs(base("workforce")).includes("patrol") && !visibleJobs(base("workforce")).includes("tutor") &&
  !visibleJobs(base("community")).includes("patrol") && !visibleJobs(base("community")).includes("tutor"),
"PATROL and tutor jobs are hidden from workforce and community paths");
ok(visibleJobs(university).includes("patrol") && visibleJobs(university).includes("tutor"),
  "university students can see PATROL and tutor jobs");

const newPlaces = ["coffee", "grocery", "dealership", "bikeshop"];
ok(newPlaces.every((id) => Object.hasOwn(LOCATIONS, id) && canVisit(base("workforce"), id) === null)
  && canVisit(base("workforce"), "bar") === "You must be 21 to enter the bar.",
"new public places are accessible and underage players cannot enter the bar");
const newActivities = ["coffee", "coffeeStudy", "groceries", "drink", "trivia", "callFamily", "tv", "pickup", "swim", "donateBlood"];
ok(newActivities.every((id) => {
  const activity = act(id);
  return activity && activity.at.length && activity.at.every((loc) => Object.hasOwn(LOCATIONS, loc));
}), "every new activity exists and uses an existing location");

let cooked = doActivity(base("workforce", { money: 20, life: { pantry: 2 } }), "cook");
ok(cooked.money === 20 && cooked.life.pantry === 1 && cooked.life.log.at(-1).text.includes("pantry meal"),
  "cooking uses one pantry meal without spending money");
cooked = doActivity(base("workforce", { money: 20, life: { pantry: 0 } }), "cook");
ok(cooked.money === 11 && cooked.life.pantry === 0 && cooked.life.log.at(-1).text.includes("corner-store run"),
  "cooking with an empty pantry costs $9");
const brokeCook = base("workforce", { money: 5, life: { pantry: 0 } });
ok(blockedReason(act("cook"), brokeCook) === "Can't afford it", "an empty pantry and insufficient cash block cooking");
const groceries = doActivity(base("workforce", { money: 100, life: { location: "grocery", pantry: 0 } }), "groceries");
ok(groceries.life.pantry === 7, "groceries add seven pantry meals");

let blood = base("workforce", { life: { location: "hospital" } });
ok(blockedReason(act("donateBlood"), blood) === null, "blood donation is initially available");
blood = doActivity(blood, "donateBlood");
ok(blockedReason(act("donateBlood"), blood)?.startsWith("Again on"), "blood donation cooldown blocks a second donation");
blood.life.day += 56;
ok(blockedReason(act("donateBlood"), blood) === null, "blood donation is available again after 56 days");

const lifeguard = base("workforce", { life: { certs: ["firstaid"] } });
ok(applyBlock(lifeguard, "lifeguard") === "Needs fitness 14", "lifeguard job requires fitness 14");
ok(applyBlock({ ...lifeguard, fitness: 15 }, "lifeguard") === null, "fitness 15 and First Aid qualify for lifeguard work");

const oldLife = { ...newLife() };
delete oldLife.path;
delete oldLife.pantry;
delete oldLife.lastDone;
let oldSaveSafe = true;
try {
  const oldSave = { level: "layperson", fatigue: 10, money: 20, fitness: 10, knowledge: 10, life: oldLife };
  const oldSaveLocations = visibleLocations(oldSave);
  blockedReason(act("cook"), oldSave);
  const oldCook = doActivity(oldSave, "cook");
  oldSaveSafe = oldSaveLocations.includes("lecture") && oldCook.money === 11;
} catch {
  oldSaveSafe = false;
}
ok(oldSaveSafe, "old saves without path, pantry, or lastDone retain university access and remain usable");

// Targetless actions: the court appearance needs a hearing today; ghosting family needs an overdue call.
{
  const court = act("court"), gf = act("ghostFamily");
  const g0 = base("university", { life: { location: "courthouse", hour: 9 } });
  ok(blockedReason(court, g0) === "Your hearing is not today.", "court appearance is blocked with no hearing");
  const g1 = base("university", { life: { location: "courthouse", hour: 9, day: 80, conduct: { court: { day: 80, fine: 50, offense: "x" } } } });
  ok(blockedReason(court, g1) === null, "court appearance is open on the hearing day");
  const g2 = base("university", { life: { location: "home", hour: 12, day: 80, conduct: { court: { day: 81, fine: 50, offense: "x" } } } });
  g2.life.location = "courthouse";
  ok(blockedReason(court, g2) === "Your hearing is not today.", "court appearance is blocked the day before the hearing");
  const h0 = base("university", { life: { location: "home", hour: 12, day: 80 } });
  ok(blockedReason(gf, h0) === "No family call is waiting.", "ghosting family is blocked when no call is overdue");
  const h1 = base("university", { life: { location: "home", hour: 12, day: 80, friends: { lastFamilyCall: 60 } } });
  ok(blockedReason(gf, h1) === null, "ghosting family is open once a family call is overdue");
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
