// Test for difficulty content pack.
// Run: node src/scripts/verifyPack_difficulty.mjs

import {
  DIFFICULTIES, difficultyOf, scale, setDifficulty,
  recordDecision, scheduleConsequence, processScheduled, hooks, status,
} from "../campaign/content/difficulty.js";

let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log(`${c ? "PASS" : "FAIL"}  ${m}`); };

function makeRng(seed = 1) {
  let s = seed;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 0xffffffff; };
}

function base(o = {}) {
  return {
    level: "layperson", fatigue: 10, money: 250, reputation: 0, morale: 50,
    fitness: 10, knowledge: 10, confidence: 10, ambition: 10,
    debt: 0, life: { ...o.life, day: o.life?.day ?? 1, hour: o.life?.hour ?? 7 },
    ...o,
  };
}

const rng = makeRng(42);
// --- DIFFICULTIES table ---
ok(DIFFICULTIES.easy && DIFFICULTIES.normal && DIFFICULTIES.hard && DIFFICULTIES.brutal, "four difficulties exist");
ok(DIFFICULTIES.easy.multipliers.cost === 0.7, "easy cost multiplier 0.7");
ok(DIFFICULTIES.normal.multipliers.cost === 1.0, "normal cost multiplier 1.0");
ok(DIFFICULTIES.hard.multipliers.cost === 1.4, "hard cost multiplier 1.4");
ok(DIFFICULTIES.brutal.multipliers.cost === 1.8, "brutal cost multiplier 1.8");
ok(DIFFICULTIES.easy.multipliers.income === 1.3, "easy income multiplier 1.3");
ok(DIFFICULTIES.hard.multipliers.fatigueDrain === 1.3, "hard fatigue drain 1.3");
ok(DIFFICULTIES.brutal.multipliers.deadlineLenience === 0.5, "brutal deadline lenience 0.5");

// --- difficultyOf ---
let g = base();
ok(difficultyOf(g).id === "normal", "defaults to normal when no difficulty set");
g = base({ life: { difficulty: { id: "hard" } } });
ok(difficultyOf(g).id === "hard", "reads difficulty from state");
g = base({ life: { difficulty: { id: "unknown" } } });
ok(difficultyOf(g).id === "normal", "falls back to normal for unknown id");

// --- scale ---
g = base({ life: { difficulty: { id: "easy" } } });
ok(scale(g, "cost") === 0.7, "scale reads easy cost");
ok(scale(g, "income") === 1.3, "scale reads easy income");
ok(scale(g, "fatigueDrain") === 0.7, "scale reads easy fatigueDrain");
ok(scale(g, "unknown") === 1, "scale returns 1 for unknown kind");
g = base();
ok(scale(g, "cost") === 1.0, "scale defaults to normal when no difficulty");

// --- setDifficulty ---
g = base();
g = setDifficulty(g, "hard");
ok(g.life.difficulty.id === "hard" && g.life.difficulty.pickedDay === 1, "sets difficulty on day 1");
g = setDifficulty(g, "easy");
ok(g.life.difficulty.id === "hard", "ignores second call on same day");
g = base({ life: { day: 2 } });
g = setDifficulty(g, "easy");
ok(g.life.difficulty?.id !== "easy", "locked after day 1 advances");
g = base({ life: { day: 2, difficulty: { id: "normal" } } });
g = setDifficulty(g, "hard");
ok(g.life.difficulty.id === "normal", "preserves existing difficulty after day 1");

g = base({ life: { day: 57, openDay: 57 } });
g = setDifficulty(g, "hard");
ok(g.life.difficulty?.id === "hard", "a life that opens on day 57 can still pick on its opening day");
g = base({ life: { day: 58, openDay: 57 } });
g = setDifficulty(g, "hard");
ok(g.life.difficulty?.id !== "hard", "a life that opened on day 57 is locked on day 58");

// --- recordDecision ---
g = base({ life: { day: 3, hour: 14 } });
g = recordDecision(g, { id: "test_1", text: "Took a risk", effects: { money: -50, mood: -5 }, at: { day: 3, hour: 14 } });
ok(g.life.difficulty.ledger.entries.length === 1, "records one decision");
ok(g.life.difficulty.ledger.entries[0].decisionId === "test_1", "stores decisionId");
ok(g.life.difficulty.ledger.entries[0].effects.money === -50, "stores effects");
ok(g.life.difficulty.ledger.entries[0].at.day === 3, "stores day");
ok(g.life.difficulty.ledger.entries[0].at.hour === 14, "stores hour");

// --- scheduleConsequence ---
g = base({ life: { day: 5, hour: 10 } });
g = scheduleConsequence(g, { decisionId: "test_1", text: "Late fee", effects: { money: -25 }, afterDays: 2, afterHours: 0 });
ok(g.life.difficulty.ledger.scheduled.length === 1, "schedules one consequence");
ok(g.life.difficulty.ledger.scheduled[0].due.day === 7, "due day calculated correctly");
ok(g.life.difficulty.ledger.scheduled[0].due.hour === 10, "due hour preserved");
ok(g.life.difficulty.ledger.scheduled[0].recurring === false, "non-recurring by default");
g = scheduleConsequence(g, { decisionId: "test_2", text: "Weekly check", effects: { reputation: -1 }, afterDays: 7, recurring: true });
ok(g.life.difficulty.ledger.scheduled.length === 2, "can schedule multiple");
ok(g.life.difficulty.ledger.scheduled[1].recurring === true, "recurring flag stored");
// --- processScheduled ---
g = base({ life: { day: 1, hour: 7, log: [] }, money: 100, reputation: 0, fatigue: 10, mood: 60 });
g = scheduleConsequence(g, { decisionId: "d1", text: "Fee hits", effects: { money: -10 }, afterDays: 0, afterHours: 0 });
g = processScheduled(g);
ok(g.money === 90, "applies money effect when due");
ok(g.life.log.some((l) => l.text === "Fee hits"), "logs consequence text");
g = base({ life: { day: 1, hour: 7, log: [] }, money: 100 });
g = scheduleConsequence(g, { decisionId: "d1", text: "Future fee", effects: { money: -10 }, afterDays: 1 });
g = processScheduled(g);
ok(g.money === 100, "does not apply before due");
g = base({ life: { day: 1, hour: 7, log: [] }, money: 100 });
g = scheduleConsequence(g, { decisionId: "d1", text: "Recurring", effects: { money: -5 }, afterDays: 0, afterHours: 0, recurring: true });
g = processScheduled(g);
ok(g.money === 95, "applies recurring effect");
ok(g.life.difficulty.ledger.scheduled[0].fired === false, "recurring stays unfired with next due");
ok(g.life.difficulty.ledger.scheduled[0].due.day === 8, "recurring advances by 7 days");
g = processScheduled(g);
ok(g.money === 95, "recurring does not double-fire same tick");

// --- hooks ---
g = base({ life: { day: 1, hour: 7, log: [] }, money: 100 });
g = scheduleConsequence(g, { decisionId: "d1", text: "Hourly", effects: { money: -1 }, afterDays: 0, afterHours: 0 });
g = hooks.hour(g);
ok(g.money === 99, "hour hook processes scheduled");
g = base({ life: { day: 1, hour: 7, log: [] }, money: 100 });
g = scheduleConsequence(g, { decisionId: "d1", text: "Daily", effects: { money: -1 }, afterDays: 0, afterHours: 0 });
g = hooks.day(g);
ok(g.money === 99, "day hook processes scheduled");
g = base({ life: { day: 1, hour: 7, log: [] }, money: 100 });
g = scheduleConsequence(g, { decisionId: "d1", text: "Weekly", effects: { money: -1 }, afterDays: 0, afterHours: 0 });
g = hooks.week(g);
ok(g.money === 99, "week hook processes scheduled");
g = base({ life: { day: 1, hour: 7, log: [] }, money: 100 });
g = scheduleConsequence(g, { decisionId: "d1", text: "Call", effects: { money: -1 }, afterDays: 0, afterHours: 0 });
g = hooks.callDone(g, {});
ok(g.money === 99, "callDone hook processes scheduled");
g = base({ life: { day: 1, hour: 7, log: [] }, money: 100 });
g = scheduleConsequence(g, { decisionId: "d1", text: "Shift", effects: { money: -1 }, afterDays: 0, afterHours: 0 });
g = hooks.shiftDone(g, "patrol");
ok(g.money === 99, "shiftDone hook processes scheduled");

// --- status ---
g = base({ life: { difficulty: { id: "easy" } } });
let s = status(g);
ok(s.length === 1 && s[0].label === "Difficulty: Easy" && s[0].tone === "good", "easy status");
g = base({ life: { difficulty: { id: "normal" } } });
s = status(g);
ok(s.length === 1 && s[0].label === "Difficulty: Normal" && s[0].tone === "warn", "normal status");
g = base({ life: { difficulty: { id: "brutal" } } });
s = status(g);
ok(s.length === 1 && s[0].label === "Difficulty: Brutal" && s[0].tone === "bad", "brutal status");
g = base();
s = status(g);
ok(s.length === 0, "no status when no difficulty set");

// --- consequence audit: ledger functions change state ---
g = base();
const beforeKeys = Object.keys(g);
g = recordDecision(g, { id: "audit", text: "Audit test", effects: { money: -1 }, at: { day: 1, hour: 7 } });
const afterKeys = Object.keys(g);
ok(g.life.difficulty.ledger.entries.length > 0, "recordDecision changes ledger state");
g = base();
g = scheduleConsequence(g, { decisionId: "audit", text: "Audit test", effects: { money: -1 }, afterDays: 0 });
ok(g.life.difficulty.ledger.scheduled.length > 0, "scheduleConsequence changes ledger state");

// --- consequence audit: processScheduled changes game state ---
g = base({ life: { day: 1, hour: 7, log: [] }, money: 100 });
g = scheduleConsequence(g, { decisionId: "audit", text: "Audit test", effects: { money: -5 }, afterDays: 0, afterHours: 0 });
const moneyBefore = g.money;
g = processScheduled(g);
ok(g.money !== moneyBefore, "processScheduled changes money state");

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);