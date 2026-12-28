// Substance and justice rules for the open-week life simulation.

export const JAIL_HOURS = 12; // Holding-cell time before caller moves the clock: task brief.

const HOURS_PER_DAY = 24; // Hours in a day; used to form the requested absolute clock.
const INITIAL_DAY = 1; // First calendar day in life.js.
const INITIAL_HOUR = 0; // Midnight fallback for saves without a clock hour.
const INITIAL_MOOD = 60; // Initial mood in life.js.
const RESTED_FATIGUE = 0; // Fatigue for a rested player: task brief.
const BAC_PER_DRINK = 0.022; // g/dL per standard drink for a 70 kg adult: task brief's Widmark estimate.
const BAC_PER_HOUR = 0.015; // g/dL eliminated per hour: task brief's textbook average.
const BAC_HANGOVER = 0.1; // Peak BAC that causes a hangover: task brief.
const HANGOVER_HOURS = 12; // Hangover duration after BAC reaches zero: task brief.
const DRINK_WARNING_BAC = 0.02; // Alcohol urine/breath detection cutoff: task brief.
const DUI_BAC = 0.08; // DUI arrest BAC cutoff: task brief.
const ALCOHOL_TEST_BAC = 0.04; // Positive breath-test cutoff: task brief.
const IMPAIRMENT_BAC = 0.05; // BAC multiplier/intoxication cutoff: task brief.
const ALCOHOL_MOOD_PER_DRINK = 4; // Mood increase per standard drink: task brief.
const CANNABIS_MOOD_PER_USE = 8; // Mood increase per cannabis use: task brief.
const COCAINE_MOOD_PER_USE = 12; // Mood increase per cocaine use: task brief.
const STIMULANT_FATIGUE_PER_USE = -20; // Fatigue change per stimulant use: task brief.
const COCAINE_FATIGUE_PER_USE = -10; // Fatigue change per cocaine use: task brief.
const CANNABIS_HOURS = 6; // Cannabis focus effect duration: task brief.
const STIMULANT_HOURS = 8; // Stimulant focus boost duration: task brief.
const STIMULANT_CRASH_HOURS = 10; // Crash duration after stimulant boost: task brief.
const STIMULANT_CRASH_MOOD = -10; // One-time mood change when crash starts: task brief.
const CANNABIS_FOCUS_MULT = 0.7; // Cannabis focus multiplier: task brief.
const STIMULANT_FOCUS_MULT = 1.4; // Stimulant focus multiplier: task brief.
const CRASH_FOCUS_MULT = 0.7; // Crash focus multiplier: task brief.
const HANGOVER_FOCUS_MULT = 0.8; // Hangover focus multiplier: task brief.
const BAC_FOCUS_MULT = 0.6; // Focus multiplier at the BAC threshold: task brief.
const INTOXICATION_HOURS = 6; // Recent-use intoxication window: task brief.
const USE_RETENTION_DAYS = 60; // Substance-use log retention: task brief.
const CANNABIS_WINDOW_SINGLE_DAYS = 3; // Single-use THC-COOH window midpoint: task brief.
const CANNABIS_WINDOW_MODERATE_DAYS = 7; // Moderate-use THC-COOH window: task brief.
const CANNABIS_WINDOW_DAILY_DAYS = 15; // Daily-use THC-COOH window: task brief.
const CANNABIS_MODERATE_MAX = 8; // Last-use count defining moderate use: task brief.
const CANNABIS_DAILY_MAX = 20; // Last-use count defining daily use: task brief.
const DEPENDENCE_DAYS = 14; // Dependence-use lookback: task brief.
const ALCOHOL_DEPENDENCE_DRINKS = 10; // Game threshold for alcohol dependence: no anchor.
const ALCOHOL_DEPENDENCE_DAYS = 5; // Separate 24-hour periods with a drink for alcohol dependence: no anchor.
const CANNABIS_DEPENDENCE_USES = 10; // Game threshold for cannabis dependence: no anchor.
const STIMULANT_DEPENDENCE_USES = 5; // Game threshold for stimulant dependence: no anchor.
const COCAINE_DEPENDENCE_USES = 4; // Game threshold for cocaine dependence: no anchor.
const CRAVING_HOURS = 24; // Time since last use that starts craving: task brief.
const PRE_EMPLOYMENT_BAN_DAYS = 56; // Pre-employment positive ban: task brief.
const EMPLOYMENT_BAN_DAYS = 112; // Other positive test ban: task brief.
const BOARD_REVIEW_DAYS = 56; // EMS board review hold: task brief.
const RANDOM_TEST_CHANCE = 0.04; // Weekly chance; DOT-style annual program rate is the task brief's anchor.
const POSSESSION_ARREST_CHANCE = 0.03; // Possession arrest chance: no anchor.
const POSSESSION_FINE = 500; // Possession arrest fine: no anchor.
const COURT_DAYS = 10; // Default court delay: task brief.
const COURT_HOUR = 9; // Default court hour: task brief.
const DUI_FINE = 1800; // DUI fine: task brief.
const LICENSE_SUSPENSION_DAYS = 120; // DUI license suspension: task brief.
const DAY_STOP_CHANCE = 0.06; // Daytime traffic-stop chance: no anchor.
const NIGHT_STOP_CHANCE = 0.15; // Nighttime traffic-stop chance: no anchor.
const MALL_SHOPLIFT_CHANCE = 0.15; // Mall shoplifting catch chance: no anchor.
const THRIFT_SHOPLIFT_CHANCE = 0.08; // Thrift shoplifting catch chance: no anchor.
const SHOPLIFT_FINE = 250; // Civil demand for petty theft: task brief.
const SHOPLIFT_BAN_DAYS = 112; // Store ban duration: task brief.
const FARE_EVASION_CHANCE = 0.05; // Fare-evasion catch chance: no anchor.
const FARE_EVASION_FINE = 75; // Fare-evasion fine: task brief.
const WARRANT_DEFAULT_FINE = 150; // Failure-to-appear fine when there is no prior fine: no anchor.
const DUI_RECORD_DAYS = 224; // Strict background-check misdemeanor lookback: task brief.
const TEST_LOOKBACK_DAYS = 112; // Repeat-positive lookback: task brief.
const TEST_REPUTATION_PENALTY = 15; // Reputation loss after a non-pre-employment positive: task brief.
const MOOD_MIN = 0; // Lower mood bound: task brief.
const MOOD_MAX = 100; // Upper mood bound: task brief.
const FATIGUE_MIN = 0; // Lower fatigue bound: task brief.
const FATIGUE_MAX = 100; // Upper fatigue bound: task brief.

import { scale } from "./content/difficulty.js";

export const SUBSTANCES = {
  alcohol: { legal: true, detectionDays: 0 }, // Legal status and no urine window: task brief.
  cannabis: { legal: true, detectionDays: 30 }, // Legal status and longest stated window: task brief.
  stimulant: { legal: false, detectionDays: 3, crashMood: STIMULANT_CRASH_MOOD }, // Illegal status and detection window: task brief.
  cocaine: { legal: false, detectionDays: 3 }, // Illegal status and typical detection window: task brief.
};

const emptyConduct = () => ({
  uses: [],
  record: [],
  fines: [],
  court: null,
  warrant: false,
  tests: [],
  bans: {},
  employerBans: {},
  boardHoldUntil: 0,
});

function conductOf(g) {
  return g?.life?.conduct || emptyConduct();
}

function clockOf(g) {
  return (g?.life?.day ?? INITIAL_DAY) * HOURS_PER_DAY + (g?.life?.hour ?? INITIAL_HOUR);
}

function dayOf(g) {
  return g?.life?.day ?? INITIAL_DAY;
}

function updateConduct(g, update) {
  const life = g.life || { day: INITIAL_DAY, hour: INITIAL_HOUR, log: [] };
  const conduct = { ...emptyConduct(), ...(life.conduct || {}) };
  return { ...g, life: { ...life, conduct: update(conduct) } };
}

function logLine(g, text) {
  const life = g.life || { day: INITIAL_DAY, hour: INITIAL_HOUR, log: [] };
  return { ...g, life: { ...life, log: [...(life.log || []), { day: life.day ?? INITIAL_DAY, hour: life.hour ?? INITIAL_HOUR, text }] } };
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function usesOf(g) {
  return conductOf(g).uses || [];
}

function sortedUses(g, sub) {
  return usesOf(g).filter((use) => !sub || use.sub === sub).slice().sort((a, b) => a.t - b.t);
}

export function usesInDays(g, sub, days) {
  const now = clockOf(g);
  return usesOf(g).filter((use) => use.sub === sub && use.t <= now && now - use.t <= days * HOURS_PER_DAY);
}

export function bac(g) {
  let level = 0;
  let previousT = null;
  for (const use of sortedUses(g, "alcohol")) {
    if (use.t > clockOf(g)) break;
    if (previousT !== null) level = Math.max(0, level - ((use.t - previousT) * BAC_PER_HOUR));
    level += BAC_PER_DRINK * use.amount;
    previousT = use.t;
  }
  if (previousT !== null) level = Math.max(0, level - ((clockOf(g) - previousT) * BAC_PER_HOUR));
  return level;
}

export function hungover(g) {
  const now = clockOf(g);
  const alcoholUses = sortedUses(g, "alcohol").filter((use) => use.t <= now);
  let level = 0;
  let peak = 0;
  let previousT = null;
  for (const use of alcoholUses) {
    if (previousT !== null) {
      const beforeDecay = level;
      level = Math.max(0, level - ((use.t - previousT) * BAC_PER_HOUR));
      if (level === 0 && beforeDecay > 0) {
        const endedAt = previousT + (beforeDecay / BAC_PER_HOUR);
        if (peak >= BAC_HANGOVER && now >= endedAt && now < endedAt + HANGOVER_HOURS) return true;
        peak = 0;
      }
    }
    level += BAC_PER_DRINK * use.amount;
    peak = Math.max(peak, level);
    previousT = use.t;
  }
  if (previousT !== null && peak >= BAC_HANGOVER) {
    const endedAt = previousT + (level / BAC_PER_HOUR);
    return now >= endedAt && now < endedAt + HANGOVER_HOURS;
  }
  return false;
}

export function crashing(g) {
  const now = clockOf(g);
  return usesOf(g).some((use) => use.sub === "stimulant" &&
    now >= use.t + STIMULANT_HOURS && now < use.t + STIMULANT_HOURS + STIMULANT_CRASH_HOURS);
}

export function focusMult(g) {
  const now = clockOf(g);
  let multiplier = 1;
  if (usesOf(g).some((use) => use.sub === "cannabis" && now >= use.t && now < use.t + CANNABIS_HOURS)) multiplier *= CANNABIS_FOCUS_MULT;
  if (usesOf(g).some((use) => use.sub === "stimulant" && now >= use.t && now < use.t + STIMULANT_HOURS)) multiplier *= STIMULANT_FOCUS_MULT;
  if (crashing(g)) multiplier *= CRASH_FOCUS_MULT;
  if (hungover(g)) multiplier *= HANGOVER_FOCUS_MULT;
  if (bac(g) >= IMPAIRMENT_BAC) multiplier *= BAC_FOCUS_MULT;
  return multiplier;
}

export function intoxicated(g) {
  const now = clockOf(g);
  return bac(g) >= IMPAIRMENT_BAC || usesOf(g).some((use) =>
    ["cannabis", "stimulant", "cocaine"].includes(use.sub) &&
    now >= use.t && now < use.t + INTOXICATION_HOURS);
}

export function detectable(g, sub) {
  if (sub === "alcohol") return bac(g) > DRINK_WARNING_BAC;
  if (!SUBSTANCES[sub]) return false;
  if (sub !== "cannabis") return usesInDays(g, sub, SUBSTANCES[sub].detectionDays).length > 0;
  const recent = usesInDays(g, sub, SUBSTANCES.cannabis.detectionDays).length;
  const window = recent === 1 ? CANNABIS_WINDOW_SINGLE_DAYS :
    recent <= CANNABIS_MODERATE_MAX ? CANNABIS_WINDOW_MODERATE_DAYS :
      recent <= CANNABIS_DAILY_MAX ? CANNABIS_WINDOW_DAILY_DAYS : SUBSTANCES.cannabis.detectionDays;
  return usesInDays(g, sub, window).length > 0;
}

export function dependence(g, sub) {
  const recent = usesInDays(g, sub, DEPENDENCE_DAYS);
  const addictionMult = scale(g, "addictionRate"); // difficulty: addiction rate multiplier (higher = faster dependence)
  if (sub === "alcohol") {
    const drinks = recent.reduce((total, use) => total + use.amount, 0);
    // A period opens at a drink and covers the next 24 hours, so one night that runs past midnight counts once.
    let periods = 0;
    let periodStart = -Infinity;
    for (const t of recent.map((use) => use.t).sort((a, b) => a - b)) {
      if (t - periodStart >= HOURS_PER_DAY) { periods += 1; periodStart = t; }
    }
    // Scale thresholds: higher addictionRate = lower effective threshold = faster dependence
    const drinkThreshold = ALCOHOL_DEPENDENCE_DRINKS / addictionMult;
    const dayThreshold = ALCOHOL_DEPENDENCE_DAYS / addictionMult;
    return drinks >= drinkThreshold && periods >= dayThreshold;
  }
  const baseThreshold = {
    cannabis: CANNABIS_DEPENDENCE_USES,
    stimulant: STIMULANT_DEPENDENCE_USES,
    cocaine: COCAINE_DEPENDENCE_USES,
  }[sub];
  if (baseThreshold === undefined) return false;
  const threshold = baseThreshold / addictionMult;
  return recent.length >= threshold;
}

export function cravingMoodPerHour(g) {
  const now = clockOf(g);
  return Object.keys(SUBSTANCES).filter((sub) => dependence(g, sub) &&
    !usesOf(g).some((use) => use.sub === sub && use.t <= now && now - use.t <= CRAVING_HOURS)).length;
}

function applySubstanceUse(g, sub, amount) {
  if (!SUBSTANCES[sub] || !Number.isFinite(amount) || amount <= 0) return g;
  const now = clockOf(g);
  let next = updateConduct(g, (conduct) => ({
    ...conduct,
    uses: [...(conduct.uses || []).filter((use) => now - use.t <= USE_RETENTION_DAYS * 24), { sub, t: now, amount }],
  }));
  const moodChange = sub === "alcohol" ? ALCOHOL_MOOD_PER_DRINK * amount :
    sub === "cannabis" ? CANNABIS_MOOD_PER_USE * amount :
      sub === "cocaine" ? COCAINE_MOOD_PER_USE * amount : 0;
  const fatigueChange = sub === "stimulant" ? STIMULANT_FATIGUE_PER_USE * amount :
    sub === "cocaine" ? COCAINE_FATIGUE_PER_USE * amount : 0;
  const currentMood = next.life.mood ?? INITIAL_MOOD;
  next = {
    ...next,
    fatigue: clamp((next.fatigue ?? RESTED_FATIGUE) + fatigueChange, FATIGUE_MIN, FATIGUE_MAX),
    life: { ...next.life, mood: clamp(currentMood + moodChange, MOOD_MIN, MOOD_MAX) },
  };
  return logLine(next, `You used ${sub}${amount === 1 ? "" : ` (${amount})`}.`);
}

export function useSubstance(g, sub, { amount = 1 } = {}) {
  return applySubstanceUse(g, sub, amount);
}

export function drugTest(g, { employer, kind }) {
  const positive = ["cannabis", "stimulant", "cocaine"].filter((sub) => detectable(g, sub));
  if (["post", "suspicion"].includes(kind) && bac(g) > ALCOHOL_TEST_BAC) positive.push("alcohol");
  const entry = { day: dayOf(g), employer, kind, positive: [...positive] };
  const next = updateConduct(g, (conduct) => ({ ...conduct, tests: [...(conduct.tests || []), entry] }));
  return { g: next, positive };
}

export function testConsequence(g, { employer, kind, positive }) {
  if (!positive?.length) return g;
  const day = dayOf(g);
  const conduct = conductOf(g);
  const tests = conduct.tests || [];
  let currentIndex = -1;
  for (let index = tests.length - 1; index >= 0; index -= 1) {
    const test = tests[index];
    if (test.day === day && test.employer === employer && test.kind === kind) {
      currentIndex = index;
      break;
    }
  }
  const previousPositive = tests.some((test, index) => index !== currentIndex &&
    test.positive?.length > 0 && day - test.day <= TEST_LOOKBACK_DAYS && day >= test.day);
  let next = updateConduct(g, (state) => {
    const recorded = state.tests || [];
    const hasCurrent = recorded.some((test) => test.day === day && test.employer === employer &&
      test.kind === kind && JSON.stringify(test.positive) === JSON.stringify(positive));
    const withTest = hasCurrent ? recorded : [...recorded, { day, employer, kind, positive: [...positive] }];
    return {
      ...state,
      tests: withTest,
      employerBans: {
        ...(state.employerBans || {}),
        [employer]: day + (kind === "pre" ? PRE_EMPLOYMENT_BAN_DAYS : EMPLOYMENT_BAN_DAYS),
      },
      boardHoldUntil: previousPositive ? day + BOARD_REVIEW_DAYS : (state.boardHoldUntil || 0),
    };
  });
  if (kind === "pre") {
    next = logLine(next, "You failed the pre-employment drug screen.");
    if (previousPositive) next = logLine(next, "The state EMS board opened a review of your certification.");
    return next;
  }
  next = { ...next, reputation: clamp((next.reputation ?? 0) - TEST_REPUTATION_PENALTY, -100, 100) };
  next = logLine(next, "You were let go after a positive drug test.");
  if (previousPositive) next = logLine(next, "The state EMS board opened a review of your certification.");
  return next;
}

export function employerBlock(g, employer) {
  const until = conductOf(g).employerBans?.[employer] || 0;
  return dayOf(g) < until ? "This employer has barred you from applying." : null;
}

export function boardHold(g) {
  return dayOf(g) < (conductOf(g).boardHoldUntil || 0);
}

// Called once per week from the Sunday rollover in life.js, so the chance is already weekly (no per-day state needed).
export function randomTestDue(g, rng = Math.random) {
  const detectionMult = scale(g, "detectionChance"); // difficulty: detection chance multiplier
  return rng() < RANDOM_TEST_CHANCE * detectionMult;
}

export function arrest(g, offense, { level = "misdemeanor", fine = 0, courtInDays = COURT_DAYS } = {}) {
  const day = dayOf(g);
  let next = updateConduct(g, (conduct) => ({
    ...conduct,
    record: [...(conduct.record || []), { day, offense, level }],
    court: { day: day + courtInDays, hour: COURT_HOUR, offense, fine },
    warrant: false,
  }));
  return logLine(next, `You were arrested for ${offense}. Your court date is in ${courtInDays} days.`);
}

export function buyIllegal(g, sub, { price }, rng = Math.random) {
  const detectionMult = scale(g, "detectionChance"); // difficulty: detection chance multiplier
  if (rng() < POSSESSION_ARREST_CHANCE * detectionMult) {
    return { g: arrest(g, `possession of ${sub}`, { fine: POSSESSION_FINE }), arrested: true };
  }
  if ((g.money ?? 0) < price) return { g, arrested: false };
  const paid = { ...g, money: (g.money ?? 0) - price };
  return { g: applySubstanceUse(paid, sub, 1), arrested: false };
}

export function trafficStop(g, { night = false } = {}, rng = Math.random) {
  const detectionMult = scale(g, "detectionChance"); // difficulty: detection chance multiplier
  const stopChance = night ? NIGHT_STOP_CHANCE : DAY_STOP_CHANCE;
  const chance = Math.min(1, stopChance * detectionMult); // clamp to 1
  if (rng() >= chance) return { g, stopped: false, dui: false, arrested: false };
  const bloodAlcohol = bac(g);
  if (bloodAlcohol >= DUI_BAC) {
    const next = arrest(g, "driving under the influence", { fine: DUI_FINE });
    return { g: logLine(next, "You were stopped and arrested for driving under the influence."),
      stopped: true, dui: true, arrested: true, suspendLicenseDays: LICENSE_SUSPENSION_DAYS };
  }
  if (conductOf(g).warrant) {
    const oldFine = (conductOf(g).fines || []).slice().reverse().find((fine) => !fine.paid)?.amount ||
      conductOf(g).court?.fine || WARRANT_DEFAULT_FINE;
    return { g: arrest(g, "failure to appear", { fine: oldFine * 2 }), stopped: true, dui: false, arrested: true };
  }
  return { g: logLine(g, "You were stopped by police and received a warning."),
    stopped: true, dui: false, arrested: false };
}

export function shoplift(g, { where }, rng = Math.random) {
  const detectionMult = scale(g, "detectionChance"); // difficulty: detection chance multiplier
  const baseChance = where === "mall" ? MALL_SHOPLIFT_CHANCE : where === "thrift" ? THRIFT_SHOPLIFT_CHANCE : 0;
  const chance = Math.min(1, baseChance * detectionMult); // clamp to 1
  if (rng() >= chance) return { g, caught: false };
  const day = dayOf(g);
  let next = updateConduct(g, (conduct) => ({
    ...conduct,
    bans: { ...(conduct.bans || {}), [where]: day + SHOPLIFT_BAN_DAYS },
    fines: [...(conduct.fines || []), { day, amount: SHOPLIFT_FINE, reason: "petty theft", paid: false }],
    record: [...(conduct.record || []), { day, offense: "petty theft", level: "infraction" }],
  }));
  next = logLine(next, `You were caught shoplifting at ${where}.`);
  return { g: next, caught: true };
}

export function fareEvasion(g, rng = Math.random) {
  const detectionMult = scale(g, "detectionChance"); // difficulty: detection chance multiplier
  const chance = Math.min(1, FARE_EVASION_CHANCE * detectionMult); // clamp to 1
  if (rng() >= chance) return { g, caught: false };
  const day = dayOf(g);
  let next = updateConduct(g, (conduct) => ({
    ...conduct,
    fines: [...(conduct.fines || []), { day, amount: FARE_EVASION_FINE, reason: "fare evasion", paid: false }],
    record: [...(conduct.record || []), { day, offense: "fare evasion", level: "infraction" }],
  }));
  next = logLine(next, `You were caught evading the fare and fined $${FARE_EVASION_FINE}.`);
  return { g: next, caught: true };
}

export function attendCourt(g) {
  const court = conductOf(g).court;
  if (!court || dayOf(g) !== court.day || (g.life?.hour ?? 0) < 8 || (g.life?.hour ?? 0) > 12) return g;
  let next = updateConduct(g, (conduct) => ({
    ...conduct,
    court: null,
    fines: [...(conduct.fines || []), { day: dayOf(g), amount: court.fine, reason: court.offense, paid: false }],
  }));
  return logLine(next, `You attended court and were fined $${court.fine}.`);
}

export function courtMissed(g) {
  const court = conductOf(g).court;
  if (!court || !(dayOf(g) > court.day || (dayOf(g) === court.day && (g.life?.hour ?? 0) > 12))) return g;
  let next = updateConduct(g, (conduct) => ({
    ...conduct,
    court: null,
    warrant: true,
    fines: [...(conduct.fines || []), { day: dayOf(g), amount: court.fine * 2, reason: court.offense, paid: false }],
  }));
  return logLine(next, "You missed court. A warrant was issued and your fine doubled.");
}

export function unpaidFines(g) {
  return (conductOf(g).fines || []).filter((fine) => !fine.paid).reduce((total, fine) => total + fine.amount, 0);
}

export function payFines(g) {
  const total = unpaidFines(g);
  if (total === 0 || (g.money ?? 0) < total) return g;
  const next = updateConduct(g, (conduct) => ({
    ...conduct,
    fines: (conduct.fines || []).map((fine) => fine.paid ? fine : { ...fine, paid: true }),
  }));
  return { ...next, money: (next.money ?? 0) - total };
}

export function banned(g, locId) {
  return dayOf(g) < (conductOf(g).bans?.[locId] || 0);
}

export function backgroundBlock(g, { strict = false } = {}) {
  const conduct = conductOf(g);
  if (conduct.warrant) return "Background check: active warrant";
  if (!strict) return null;
  const record = (conduct.record || []).find((entry) => entry.level === "misdemeanor" &&
    dayOf(g) - entry.day <= DUI_RECORD_DAYS && dayOf(g) >= entry.day);
  return record ? `Background check: ${record.offense}` : null;
}

export function courtVisible(g) {
  return Boolean(conductOf(g).court);
}
