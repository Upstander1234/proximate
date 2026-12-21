// Test that difficulty multipliers actually change the game as intended.
// Run: node src/scripts/verifyDifficultyEffects.mjs
import { newLife, doActivity, advance, workShift, finishCallShift, applyEffects, settleShiftIfOver, JOBS, ACTIVITIES, RENT } from "../campaign/life.js";
import { randomTestDue, shoplift, fareEvasion, trafficStop, buyIllegal, dependence, useSubstance } from "../campaign/conduct.js";
import { resolveEvent, dueInterrupt, waitingHere, EVENTS } from "../campaign/storyEvents.js";
import { scale, DIFFICULTIES, setDifficulty } from "../campaign/content/difficulty.js";

let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log(`${c ? "PASS" : "FAIL"}  ${m}`); };

function makeRng(seed) {
  let s = seed;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 0xffffffff; };
}

function baseGame(difficulty = "normal", overrides = {}) {
  const life = newLife("workforce");
  const { life: overrideLife, ...otherOverrides } = overrides;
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
    debt: 0,
    life: { ...life, difficulty: { id: difficulty, picked: true, pickedDay: 1 }, ...overrideLife },
    ...otherOverrides,
  };
}

function runWeek(g, rng = Math.random) {
  return advance(g, 24 * 7, { rng });
}

function runDay(g, rng = Math.random) {
  return advance(g, 24, { rng });
}

// ========== COST MULTIPLIER ==========
{
  let gN = baseGame("normal");
  gN = doActivity(gN, "laundry");
  const moneyNormal = gN.money;

  let gE = baseGame("easy");
  gE = doActivity(gE, "laundry");
  const moneyEasy = gE.money;

  let gH = baseGame("hard");
  gH = doActivity(gH, "laundry");
  const moneyHard = gH.money;

  ok(moneyEasy > moneyNormal, `easy cost multiplier: easy loses less money (${moneyEasy.toFixed(1)} > ${moneyNormal.toFixed(1)})`);
  ok(moneyHard < moneyNormal, `hard cost multiplier: hard loses more money (${moneyHard.toFixed(1)} < ${moneyNormal.toFixed(1)})`);

  let gN2 = baseGame("normal");
  gN2 = applyEffects(gN2, { money: 100 }, "test income");
  const incomeNormal = gN2.money;

  let gE2 = baseGame("easy");
  gE2 = applyEffects(gE2, { money: 100 }, "test income");
  const incomeEasy = gE2.money;

  ok(incomeEasy === incomeNormal, `cost multiplier does not affect income (both ${incomeNormal})`);
}

// ========== INCOME MULTIPLIER ==========
{
  let gN = baseGame("normal", { life: { ...newLife("workforce"), jobs: ["barista"], location: "coffee", hour: 6 } });
  gN = workShift(gN, "barista");
  const wageNormal = gN.money - 500;

  let gE = baseGame("easy", { life: { ...newLife("workforce"), jobs: ["barista"], location: "coffee", hour: 6 } });
  gE = workShift(gE, "barista");
  const wageEasy = gE.money - 500;

  let gH = baseGame("hard", { life: { ...newLife("workforce"), jobs: ["barista"], location: "coffee", hour: 6 } });
  gH = workShift(gH, "barista");
  const wageHard = gH.money - 500;

  ok(wageEasy > wageNormal, `easy income multiplier: easy earns more (${wageEasy.toFixed(1)} > ${wageNormal.toFixed(1)})`);
  ok(wageHard < wageNormal, `hard income multiplier: hard earns less (${wageHard.toFixed(1)} < ${wageNormal.toFixed(1)})`);
}

// ========== EVENT FREQUENCY ==========
{
  const chanceEvent = EVENTS.find(e => e.chance != null && e.chance > 0 && e.chance < 1);
  ok(chanceEvent != null, "found an event with chance for testing");

  const gN = baseGame("normal");
  const gE = baseGame("easy");
  const gH = baseGame("hard");

  ok(scale(gN, "eventFrequency") === 1.0, "normal eventFrequency = 1.0");
  ok(scale(gE, "eventFrequency") === 0.6, "easy eventFrequency = 0.6");
  ok(scale(gH, "eventFrequency") === 1.5, "hard eventFrequency = 1.5");

  const gB = baseGame("brutal");
  ok(scale(gB, "eventFrequency") === 2.0, "brutal eventFrequency = 2.0");
}

// ========== DETECTION CHANCE ==========
{
  const gN = baseGame("normal");
// ========== ADDICTION RATE ==========
{
  function makeDependenceState(difficulty, useCount) {
    const g = baseGame(difficulty);
    let state = g;
    for (let i = 0; i < useCount; i++) {
      state = { ...state, life: { ...state.life, day: 1 + i, hour: 10 } };
      state = useSubstance(state, "cocaine", { amount: 1 });
    }
    return state;
  }

  const gN4 = makeDependenceState("normal", 4);
  const gE4 = makeDependenceState("easy", 4);
  const gH4 = makeDependenceState("hard", 4);

  ok(dependence(gN4, "cocaine") === true, "normal: 4 cocaine uses -> dependent");
  ok(dependence(gE4, "cocaine") === false, "easy: 4 cocaine uses -> not dependent (threshold 8)");
  ok(dependence(gH4, "cocaine") === true, "hard: 4 cocaine uses -> dependent (threshold ~2.67)");

  function makeAlcoholState(difficulty, drinksPerDay, days) {
    const g = baseGame(difficulty);
    let state = g;
    for (let d = 0; d < days; d++) {
      state = { ...state, life: { ...state.life, day: 1 + d, hour: 20 } };
      for (let i = 0; i < drinksPerDay; i++) {
        state = useSubstance(state, "alcohol", { amount: 1 });
      }
    }
    return state;
  }

  const alcN = makeAlcoholState("normal", 2, 5);
  const alcE = makeAlcoholState("easy", 2, 5);
  const alcH = makeAlcoholState("hard", 2, 5);

  ok(dependence(alcN, "alcohol") === true, "normal alcohol: 10 drinks/5 days -> dependent");
  ok(dependence(alcE, "alcohol") === false, "easy alcohol: 10 drinks/5 days -> not dependent (threshold 20/10)");
  ok(dependence(alcH, "alcohol") === true, "hard alcohol: 10 drinks/5 days -> dependent (threshold ~6.67/~3.33)");
}

// ========== INTEREST RATE ==========
// Eight days, not seven: easy's deadline lenience gives one grace day, which moves the whole weekly rollover (rent, tuition, interest) a day later.
{
  let gN = baseGame("normal", { debt: 1000, money: 0 });
  let gE = baseGame("easy", { debt: 1000, money: 0 });
  let gH = baseGame("hard", { debt: 1000, money: 0 });

  gN = advance(gN, 24 * 8, { rng: () => 0.5 });
  gE = advance(gE, 24 * 8, { rng: () => 0.5 });
  gH = advance(gH, 24 * 8, { rng: () => 0.5 });

  const interestNormal = gN.debt - 1000;
  const interestEasy = gE.debt - 1000;
  const interestHard = gH.debt - 1000;

  // 1000 debt at 0.4% per week: normal 4, easy (0.5x) 2, hard (1.5x) 6
  ok(interestNormal === 4, `normal interest: $${interestNormal} (expected 4)`);
  ok(interestEasy === 2, `easy interest: $${interestEasy} (expected 2)`);
  ok(interestHard === 6, `hard interest: $${interestHard} (expected 6)`);
}

// ========== DEADLINE LENIENCE ==========
{
  let gN = baseGame("normal", { money: 200, life: { ...newLife("workforce"), day: 63, hour: 23, rentDueDay: 63 } });
  gN = advance(gN, 2, { rng: () => 0.5 });
  ok(gN.life.rentLate === 0 && gN.money === 50, `normal: rent processed on day 64 (money ${gN.money})`);

  let gE = baseGame("easy", { money: 200, life: { ...newLife("workforce"), day: 63, hour: 23, rentDueDay: 63 } });
  gE = advance(gE, 2, { rng: () => 0.5 });
  ok(gE.life.rentLate === 0 && gE.money === 200, `easy: rent not processed on day 64 (grace day, money ${gE.money})`);

  gE = advance(gE, 24, { rng: () => 0.5 });
  ok(gE.life.rentLate === 0 && gE.money === 50, `easy: rent processed on day 65 (money ${gE.money})`);

  let gH = baseGame("hard", { money: 200, life: { ...newLife("workforce"), day: 63, hour: 23, rentDueDay: 63 } });
  gH = advance(gH, 2, { rng: () => 0.5 });
  ok(gH.life.rentLate === 0 && gH.money === 50, `hard: rent processed on day 64 (money ${gH.money})`);
}

// ========== FATIGUE DRAIN ==========
{
  let gN = baseGame("normal", { fatigue: 10 });
  let gE = baseGame("easy", { fatigue: 10 });
  let gH = baseGame("hard", { fatigue: 10 });

  gN = runDay(gN, () => 0.5);
  gE = runDay(gE, () => 0.5);
  gH = runDay(gH, () => 0.5);

  const fatigueGainNormal = gN.fatigue - 10;
  const fatigueGainEasy = gE.fatigue - 10;
  const fatigueGainHard = gH.fatigue - 10;

  ok(fatigueGainEasy < fatigueGainNormal, `easy fatigue drain: less gain (${fatigueGainEasy.toFixed(1)} < ${fatigueGainNormal.toFixed(1)})`);
  ok(fatigueGainHard > fatigueGainNormal, `hard fatigue drain: more gain (${fatigueGainHard.toFixed(1)} > ${fatigueGainNormal.toFixed(1)})`);

  let gN2 = baseGame("normal", { fatigue: 10, life: { ...newLife("workforce"), location: "gym", hour: 10, satiety: 80 } });
  let gE2 = baseGame("easy", { fatigue: 10, life: { ...newLife("workforce"), location: "gym", hour: 10, satiety: 80 } });
  let gH2 = baseGame("hard", { fatigue: 10, life: { ...newLife("workforce"), location: "gym", hour: 10, satiety: 80 } });

  gN2 = doActivity(gN2, "lift");
  gE2 = doActivity(gE2, "lift");
  gH2 = doActivity(gH2, "lift");

  const actFatigueNormal = gN2.fatigue - 10;
  const actFatigueEasy = gE2.fatigue - 10;
  const actFatigueHard = gH2.fatigue - 10;

  ok(actFatigueEasy < actFatigueNormal, `easy activity fatigue: less (${actFatigueEasy.toFixed(1)} < ${actFatigueNormal.toFixed(1)})`);
  ok(actFatigueHard > actFatigueNormal, `hard activity fatigue: more (${actFatigueHard.toFixed(1)} > ${actFatigueNormal.toFixed(1)})`);

  // Fatigue recovery (negative fatigue) should NOT be scaled, but the advance before nap scales positive fatigue
  let gN3 = baseGame("normal", { fatigue: 50 });
  let gE3 = baseGame("easy", { fatigue: 50 });
  gN3 = doActivity(gN3, "nap");
  gE3 = doActivity(gE3, "nap");
  // Normal: 2h advance adds ~4 fatigue, nap -15 = 39. Easy: 2h advance adds ~2.8 fatigue, nap -15 = ~37.8
  ok(gE3.fatigue < gN3.fatigue, `easy fatigue recovery: less final fatigue (${gE3.fatigue.toFixed(1)} < ${gN3.fatigue.toFixed(1)})`);
}

// ========== SCALE FUNCTION BASICS ==========
{
  ok(scale({}, "cost") === 1.0, "scale defaults to normal when no difficulty set");
  ok(scale({ life: { difficulty: { id: "easy" } } }, "cost") === 0.7, "scale reads easy cost");
  ok(scale({ life: { difficulty: { id: "hard" } } }, "income") === 0.8, "scale reads hard income");
  ok(scale({ life: { difficulty: { id: "brutal" } } }, "fatigueDrain") === 1.6, "scale reads brutal fatigueDrain");
  ok(scale({ life: { difficulty: { id: "unknown" } } }, "cost") === 1.0, "scale falls back to normal for unknown id");
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
  const gE = baseGame("easy");
  const gH = baseGame("hard");

  ok(randomTestDue(gN, () => 0.03) === true, "normal detection: 0.03 < 0.04 triggers test");
  ok(randomTestDue(gE, () => 0.03) === false, "easy detection: 0.03 >= 0.02 does not trigger");
  ok(randomTestDue(gH, () => 0.03) === true, "hard detection: 0.03 < 0.06 triggers test");

  const shopNormal = shoplift(gN, { where: "mall" }, () => 0.10);
  const shopEasy = shoplift(gE, { where: "mall" }, () => 0.10);
  const shopHard = shoplift(gH, { where: "mall" }, () => 0.10);
  ok(shopNormal.caught === true, "normal shoplift: caught at 0.10");
  ok(shopEasy.caught === false, "easy shoplift: not caught at 0.10");
  ok(shopHard.caught === true, "hard shoplift: caught at 0.10");

  const fareNormal = fareEvasion(gN, () => 0.03);
  const fareEasy = fareEvasion(gE, () => 0.03);
  const fareHard = fareEvasion(gH, () => 0.03);
  ok(fareNormal.caught === true, "normal fare evasion: caught at 0.03");
  ok(fareEasy.caught === false, "easy fare evasion: not caught at 0.03");
  ok(fareHard.caught === true, "hard fare evasion: caught at 0.03");

  const stopNormal = trafficStop(gN, { night: false }, () => 0.04);
  const stopEasy = trafficStop(gE, { night: false }, () => 0.04);
  const stopHard = trafficStop(gH, { night: false }, () => 0.04);
  ok(stopNormal.stopped === true, "normal traffic stop: stopped at 0.04");
  ok(stopEasy.stopped === false, "easy traffic stop: not stopped at 0.04");
  ok(stopHard.stopped === true, "hard traffic stop: stopped at 0.04");

  const buyNormal = buyIllegal(gN, "cocaine", { price: 50 }, () => 0.02);
  const buyEasy = buyIllegal(gE, "cocaine", { price: 50 }, () => 0.02);
  const buyHard = buyIllegal(gH, "cocaine", { price: 50 }, () => 0.02);
  ok(buyNormal.arrested === true, "normal illegal buy: arrested at 0.02");
  ok(buyEasy.arrested === false, "easy illegal buy: not arrested at 0.02");
  ok(buyHard.arrested === true, "hard illegal buy: arrested at 0.02");
}