// Difficulty content pack for Zero-To-Hero life simulation.
// State lives under g.life.difficulty. Pure functions; no React.

export const DIFFICULTIES = {
  easy: {
    id: "easy",
    name: "Easy",
    desc: "Lower costs, higher income, fewer events, lenient deadlines, slower fatigue.",
    multipliers: {
      cost: 0.7,
      income: 1.3,
      eventFrequency: 0.6,
      detectionChance: 0.5,
      addictionRate: 0.5,
      interestRate: 0.5,
      deadlineLenience: 1.5,
      fatigueDrain: 0.7,
    },
  },
  normal: {
    id: "normal",
    name: "Normal",
    desc: "Standard costs, income, event frequency, and consequences.",
    multipliers: {
      cost: 1.0,
      income: 1.0,
      eventFrequency: 1.0,
      detectionChance: 1.0,
      addictionRate: 1.0,
      interestRate: 1.0,
      deadlineLenience: 1.0,
      fatigueDrain: 1.0,
    },
  },
  hard: {
    id: "hard",
    name: "Hard",
    desc: "Higher costs, lower income, more events, strict enforcement, faster fatigue.",
    multipliers: {
      cost: 1.4,
      income: 0.8,
      eventFrequency: 1.5,
      detectionChance: 1.5,
      addictionRate: 1.5,
      interestRate: 1.5,
      deadlineLenience: 0.7,
      fatigueDrain: 1.3,
    },
  },
  brutal: {
    id: "brutal",
    name: "Brutal",
    desc: "Punishing costs, minimal income, relentless events, zero tolerance, exhaustion.",
    multipliers: {
      cost: 1.8,
      income: 0.6,
      eventFrequency: 2.0,
      detectionChance: 2.0,
      addictionRate: 2.0,
      interestRate: 2.0,
      deadlineLenience: 0.5,
      fatigueDrain: 1.6,
    },
  },
};

export function difficultyOf(g) {
  const d = g?.life?.difficulty;
  if (!d) return DIFFICULTIES.normal;
  return DIFFICULTIES[d.id] || DIFFICULTIES.normal;
}

export function scale(g, kind) {
  const diff = difficultyOf(g);
  const m = diff.multipliers[kind];
  return typeof m === "number" ? m : 1;
}

export function setDifficulty(g, id) {
  if (!DIFFICULTIES[id]) return g;
  const life = g.life || {};
  const diff = life.difficulty || {};
  if (diff.picked) return g;
  // Locked once the first day passes. openDay is the day the life began (newLife); saves without it began on day 1.
  if (life.day && life.day > (life.openDay ?? 1)) return g;
  return { ...g, life: { ...life, difficulty: { ...diff, id, picked: true, pickedDay: life.day ?? 1 } } };
}

function defaultLedger() {
  return { entries: [], scheduled: [] };
}

function ledgerOf(g) {
  const life = g?.life || {};
  return life.difficulty?.ledger || defaultLedger();
}

function withLedger(g, ledger) {
  const life = { ...(g.life || {}), difficulty: { ...(g.life?.difficulty || {}), ledger } };
  return { ...g, life };
}

export function recordDecision(g, { id, text, effects, at }) {
  const ledger = ledgerOf(g);
  const entry = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    decisionId: id,
    text,
    effects: { ...effects },
    at: { day: at?.day, hour: at?.hour },
  };
  return withLedger(g, { ...ledger, entries: [...ledger.entries, entry] });
}

export function scheduleConsequence(g, { decisionId, text, effects, afterDays, afterHours, recurring = false }) {
  const ledger = ledgerOf(g);
  const whenDay = (g.life?.day ?? 1) + (afterDays || 0);
  const whenHour = (g.life?.hour ?? 0) + (afterHours || 0);
  const scheduled = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    decisionId,
    text,
    effects: { ...effects },
    due: { day: whenDay, hour: whenHour },
    recurring,
    fired: false,
  };
  return withLedger(g, { ...ledger, scheduled: [...ledger.scheduled, scheduled] });
}
function applyEffects(g, effects) {
  if (!effects) return g;
  let next = g;
  if (effects.money != null) next = { ...next, money: (next.money || 0) + effects.money };
  if (effects.reputation != null) next = { ...next, reputation: Math.max(-100, Math.min(100, (next.reputation || 0) + effects.reputation)) };
  if (effects.mood != null) next = { ...next, life: { ...next.life, mood: Math.max(0, Math.min(100, (next.life?.mood ?? 60) + effects.mood)) } };
  if (effects.fatigue != null) next = { ...next, fatigue: Math.max(0, Math.min(100, (next.fatigue ?? 0) + effects.fatigue)) };
  if (effects.satiety != null) next = { ...next, life: { ...next.life, satiety: Math.max(0, Math.min(100, (next.life?.satiety ?? 70) + effects.satiety)) } };
  if (effects.stamina != null) next = { ...next, life: { ...next.life, stamina: Math.max(0, Math.min(100, (next.life?.stamina ?? 40) + effects.stamina)) } };
  if (effects.burnout != null) next = { ...next, life: { ...next.life, burnout: Math.max(0, Math.min(100, (next.life?.burnout ?? 0) + effects.burnout)) } };
  if (effects.knowledge != null) next = { ...next, knowledge: Math.round(((next.knowledge ?? 10) + effects.knowledge) * 10) / 10 };
  if (effects.confidence != null) next = { ...next, confidence: Math.round(((next.confidence ?? 10) + effects.confidence) * 10) / 10 };
  if (effects.fitness != null) next = { ...next, fitness: Math.round(((next.fitness ?? 10) + effects.fitness) * 10) / 10 };
  if (effects.debt != null) next = { ...next, debt: (next.debt || 0) + effects.debt };
  return next;
}

export function processScheduled(g) {
  const ledger = ledgerOf(g);
  const nowDay = g.life?.day ?? 1;
  const nowHour = g.life?.hour ?? 0;
  const now = nowDay * 24 + nowHour;
  let next = g;
  const remaining = [];
  let anyFired = false;
  for (const s of ledger.scheduled) {
    const due = s.due.day * 24 + s.due.hour;
    if (!s.fired && due <= now) {
      anyFired = true;
      next = applyEffects(next, s.effects);
      if (next.life?.log) {
        next = {
          ...next,
          life: {
            ...next.life,
            log: [...(next.life.log || []), { day: nowDay, hour: nowHour, text: s.text }],
          },
        };
      }
      if (s.recurring) {
        remaining.push({ ...s, due: { day: s.due.day + 7, hour: s.due.hour }, fired: false });
      } else {
        remaining.push({ ...s, fired: true });
      }
    } else {
      remaining.push(s);
    }
  }
  if (anyFired) {
    next = withLedger(next, { ...ledger, scheduled: remaining });
  }
  return next;
}

export const hooks = {
  hour(g) {
    return processScheduled(g);
  },
  day(g) {
    return processScheduled(g);
  },
  week(g) {
    return processScheduled(g);
  },
  callDone(g) {
    return processScheduled(g);
  },
  shiftDone(g) {
    return processScheduled(g);
  },
};

export function status(g) {
  const diff = difficultyOf(g);
  const d = g.life?.difficulty;
  if (!d) return [];
  const label = diff.name;
  const tone = diff.id === "easy" ? "good" : diff.id === "brutal" ? "bad" : "warn";
  return [{ label: `Difficulty: ${label}`, tone }];
}

export const panels = {};

export default {
  id: "difficulty",
  locations: {},
  geo: {},
  activities: [],
  jobs: {},
  events: [],
  hooks,
  status,
  panels,
};