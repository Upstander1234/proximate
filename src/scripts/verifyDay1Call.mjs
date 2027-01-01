// The day 1 diner cardiac arrest: it waits for the first evening instead of firing at
// 07:00, it has a 911 step before the compressions, and the life clock runs during it.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { newLife } from "../campaign/life.js";
import { eventById, dueInterrupt, storyDay, storyClockAdvance, STORY_CLOCK_MINUTES_PER_SECOND } from "../campaign/storyEvents.js";

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log("FAIL", m); } };

const g = (hour, life = {}) => ({
  money: 500, debt: 0, level: "layperson",
  life: { ...newLife("workforce"), hour, location: "park", seen: { arrival: newLife().day }, ...life },
});

// Opening-day fix: internal day 57 is player day 1, not day 57.
ok(storyDay(g(7)) === 1, "opening day reads as player day 1");
const morning = g(7);
ok(dueInterrupt(morning)?.id !== "diner_collapse", "the diner collapse is not due at 07:00 on day 1");
const lateAfternoon = g(16.9);
ok(dueInterrupt(lateAfternoon)?.id !== "diner_collapse", "the diner collapse is not due before 17:00");
const evening = g(17);
ok(dueInterrupt(evening)?.id === "diner_collapse", "the diner collapse is due on the first evening");
const nextMorning = g(7, { day: newLife().day + 1 });
ok(dueInterrupt(nextMorning)?.id === "diner_collapse", "if the first evening is missed, it is due the next day");

// The call has both steps: call 911, then compressions.
const ev = eventById("diner_collapse");
ok(ev?.choices?.[0]?.call911 === true, "the stop-and-help choice has a 911 step");
ok(ev?.choices?.[0]?.minigame === "cpr", "the stop-and-help choice plays chest compressions");
ok(/Call 911/i.test(JSON.stringify(ev.lines)), "Dana tells the player to call 911");
ok(ev?.choices?.[1] && !ev.choices[1].minigame && !ev.choices[1].call911, "the freeze choice has neither step");

// The clock runs during the story call (one game minute per ten real seconds).
ok(STORY_CLOCK_MINUTES_PER_SECOND === 0.1, "story call clock rate is one game minute per ten seconds");
const after = storyClockAdvance(evening, 120);
ok(after.life.hour > evening.life.hour, "the clock advances while the call plays");
const wantHours = (120 * STORY_CLOCK_MINUTES_PER_SECOND) / 60;
ok(Math.abs((after.life.hour - evening.life.hour) - wantHours) < 1e-6, "two minutes of call time moves the clock the expected amount");

const hub = readFileSync(fileURLToPath(new URL("../campaign/LifeHub.jsx", import.meta.url)), "utf8");
ok(/import Call911Step from/.test(hub), "the hub imports the 911 step");
ok(/<Call911Step\b/.test(hub), "the diner call renders the 911 step");
ok(/storyClockAdvance\(s, 1\)/.test(hub) && /setInterval\(/.test(hub), "the diner story scene runs the clock timer");
ok(/<CprMinigame\b/.test(hub), "the diner call still renders the compression minigame");

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
