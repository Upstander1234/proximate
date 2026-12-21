// Gating of buttons and places (src/campaign/gates.js). Run: node src/scripts/verifyGates.mjs
import { ACTIVITIES, LOCATIONS, activityShown, blockedReason, canVisit, doActivity, newLife, visibleLocations } from "../campaign/life.js";
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log("PASS ", m); } else { fail++; console.log("FAIL ", m); } };
const act = (id) => ACTIVITIES.find((a) => a.id === id);
const at = (loc, patch = {}, life = {}) => ({ money: 5000, fatigue: 0, reputation: 0, knowledge: 10, level: "layperson", ...patch,
  life: { ...newLife("university"), hour: 20, day: 59, location: loc, satiety: 80, mood: 70, storyPending: null, ...life } });
const ageDays = (years) => 59 - years * 112;   // birthDay so that the player is `years` old on day 59

// Duplicates and no-op buttons are not shown; the base version is.
for (const id of ["familyCall", "doLaundry", "lifestyle_cook", "lifestyle_exercise_running", "checkStatus", "payRent"]) {
  ok(!activityShown(act(id), at("home")), `${id} is hidden (duplicate or no-op)`);
}
ok(activityShown(act("callFamily"), at("home")) && activityShown(act("laundry"), at("home")) && activityShown(act("run"), at("park")), "the base-game versions stay visible");

// Roommate-only buttons
for (const id of ["dishesFight", "hotMess", "stealRoommate", "cleanChore"]) {
  ok(blockedReason(act(id), at("home")) === "You live alone", `${id} is blocked when you live alone`);
  ok(blockedReason(act(id), at("home", {}, { friends: { roommates: [{ name: "Sam" }] } })) !== "You live alone", `${id} is not blocked by living alone once you have a roommate`);
}
ok(blockedReason(act("wildParty"), at("partyHall")) === "You live alone", "throwing a wild party needs a place with roommates");

// Age gates, two-sided
const g18 = at("casino", {}, { birthDay: ageDays(18) }), g21 = at("casino", {}, { birthDay: ageDays(21) });
ok(canVisit(g18, "casino") === "You must be 21" && canVisit(g21, "casino") === null, "the casino is 21+");
ok(blockedReason(act("gambleCasino"), g18) === "You must be 21" && blockedReason(act("gambleCasino"), g21) !== "You must be 21", "gambling is 21+");
ok(canVisit(at("home", {}, { birthDay: ageDays(18) }), "neonClub") === "You must be 21", "the neon club is 21+");

// Specialty places stay hidden until relevant
const fresh = at("home", {}, { birthDay: ageDays(18) });
const visible = visibleLocations(fresh);
for (const id of ["rehab", "immigrationClinic", "businessOffice", "pollingPlace", "notary", "dorm", "studio", "beachTown", "adoptionAgency", "fertilityCenter"]) {
  ok(!visible.includes(id), `${id} is not listed for a new 18 year old`);
}
ok(visible.includes("library") && visible.includes("diner"), "ordinary places are listed");
ok(canVisit(at("home", {}, { birthDay: ageDays(22) }), "fertilityCenter") === null, "the fertility center opens at 21+");
ok(visibleLocations(at("home", {}, { birthDay: ageDays(18), business: { registered: true } })).includes("businessOffice"), "the business office appears once a business is registered");

// Cooldown on repeatable bad decisions
const g = at("home", {}, { friends: { roommates: [{}] } });
ok(blockedReason(act("stealRoommate"), g) === null, "stealing from a roommate is possible");
const after = { ...g, life: { ...g.life, lastDone: { stealRoommate: g.life.day } } };
ok(/^Again in/.test(blockedReason(act("stealRoommate"), after) || ""), "and it cannot be repeated the same day");

// Money: elective paid buttons are blocked when you cannot pay; emergency care is not, and the shortfall becomes debt.
// (Regression found by sweepActivities.mjs: health buttons charged inside run() and left money at -$6397.)
{
  const broke = at("healthPrimary", { money: 3 }, { hour: 10 });
  ok(blockedReason(act("health_physical"), broke) === "Can't afford it", "a paid checkup is blocked when you cannot afford it");
  ok(blockedReason(act("health_physical"), at("healthPrimary", { money: 5000 }, { hour: 10 })) === null, "and open when you can");
  const er = at("healthED", { money: 3, debt: 0 });
  ok(blockedReason(act("health_emergency"), er) === null, "emergency care is never blocked by money");
  const after = doActivity(er, "health_emergency");
  ok(after.money === 0 && after.debt > 0, `an unpayable ER bill becomes debt, not negative money (money ${after.money}, debt ${after.debt})`);
}

// Every shown button has a place that exists
ok(ACTIVITIES.every((a) => a.at.every((p) => LOCATIONS[p])), "every activity is at a real place");
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
