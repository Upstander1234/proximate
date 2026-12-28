// verifyAchievements3d.mjs: achievements earned by 3D calls and shifts (sim3d/shift/achievements3d.js).
import { ACHIEVEMENTS } from "../achievements.js";
import { PERFECT_SHIFT_CALLS, achievementRows, creditCall, creditShift, earned, loadProfile, recordCall, recordShift } from "../sim3d/shift/achievements3d.js";
import { sharedResult } from "../sim3d/overlay/sharedCall.js";

let pass = 0, fail = 0;
const check = (name, ok, info = "") => { if (ok) pass++; else { fail++; console.log("FAIL", name, info); } };

const memory = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; };
const none = () => [];
const good = { scen: "od", died: false, correct: true, highAcuity: true };
const lost = { scen: "od", died: true, correct: false, highAcuity: true };

const store = memory();
const first = recordCall(good, store, none);
check("a first call survived earns its three", ["First Save", "First Rescue", "Heroic Action"].every((n) => first.includes(n)), first.join());
check("the same call again is not news", recordCall(good, store, none).length === 0);
for (let i = 0; i < 2; i++) recordCall(good, store, none);
check("five alive in a row", recordCall(good, store, none).includes("No Losses"));
recordCall(lost, store, none);
const p = loadProfile(store);
check("a death ends the streak and keeps the best", p.lifetimeStats.currentSurvivalStreak === 0 && p.lifetimeStats.bestSurvivalStreak === 5);
check("calls are counted", p.lifetimeStats.callsRun === 6 && p.lifetimeStats.callsSurvived === 5);

check("a short shift is not a perfect one", recordShift([good], store, none).length === 0);
check("a shift with a death is not", !creditShift({}, [good, lost, good]).achievements.includes("perfect_shift"));
check("a full clean shift is", recordShift(Array(PERFECT_SHIFT_CALLS).fill(good), store, none).includes("Perfect Shift"));

const story = creditCall({ achievements: ["gassy_food"], lifetimeStats: { callsRun: 2 } }, good);
check("a story keeps what it had", story.achievements.includes("gassy_food") && story.achievements.includes("first_save") && story.lifetimeStats.callsRun === 3);
const have = earned(memory(), () => [{ achievements: ["gassy_food"] }, null]);
check("the screen counts stories' achievements", achievementRows(have).find((a) => a.id === "gassy_food").on);
check("one already earned in a story is not announced", !recordCall(good, memory(), () => [{ achievements: ["first_save"] }]).includes("First Save"));
check("broken storage starts over", loadProfile({ getItem: () => "{nope" }).achievements.length === 0);
check("the ones that cannot be earned are not listed", achievementRows(new Set()).every((a) => !ACHIEVEMENTS.find((x) => x.id === a.id).locked));
check("no em dashes or design notes in what the player reads", ACHIEVEMENTS.every((a) => !/\u2014|design doc|\u00a7|Sandbox/.test(a.name + a.desc)));
const shared = sharedResult({ scen: "od", outcome: { died: 0, correct: 1 } });
check("a call finished in the controls counts", !shared.died && shared.correct && creditCall({}, shared).achievements.includes("first_rescue"));

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
