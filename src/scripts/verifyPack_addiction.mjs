import addictions from "../campaign/content/addiction.js";

let passed = 0;
let failed = 0;
function ok(condition, message) {
  if (condition) {
    passed += 1;
    console.log(`PASS  ${message}`);
  } else {
    failed += 1;
    console.error(`FAIL  ${message}`);
  }
}

const g = {
  life: { addiction: { behavioural: { addictionType: "gambling", hiddenDebt: 50 }, craving: true, soberStreak: 35 },}
};

ok(addictions.id === "addiction", "pack id check");
ok(typeof addictions.locations !== "undefined", "locations exist");
ok(typeof addictions.activities !== "undefined", "activities exist");
ok(addictions.activities.some((a) => a.id === "use_alcohol"), "use_alcohol exists");
ok(addictions.activities.some((a) => a.id === "gamble_casino"), "gamble_casino exists");

console.log(`${passed} passed, ${failed} failed`);
if (failed > 0) process.exitCode = 1;
