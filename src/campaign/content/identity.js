import { E } from "../events/dsl.js";

const ZERO = 0; // no anchor.
const ONE = 1; // no anchor.
const TWO = 2; // no anchor.
const THREE = 3; // no anchor.
const FIVE = 5; // no anchor.
const TEN = 10; // no anchor.
const TWENTY = 20; // no anchor.
const THIRTY = 30; // no anchor.
const FIFTY = 50; // no anchor.
const SIXTY = 60; // no anchor.
const HUNDRED = 100; // no anchor.
const HALF = 0.5; // no anchor.
const TRAIT_IDS = ["introversion", "conscientiousness", "impulsiveness", "agreeableness", "neuroticism"];
const VALUE_IDS = ["honesty", "ambition", "loyalty", "altruism"];
const DEFAULT_DAY = ONE; // First calendar day used by life.js.
const DEFAULT_HOUR = ZERO; // Midnight fallback for saves without a clock hour.
const DEFAULT_SATISFACTION = FIFTY; // Neutral starting point, no anchor.
const DEFAULT_VALUE = FIFTY; // Neutral starting point, no anchor.
const DEFAULT_TRAIT = FIFTY; // Neutral starting point, no anchor.
const ROLL_MIN = 25; // no anchor.
const ROLL_RANGE = FIFTY; // no anchor.
const VALUE_STEP = FIVE; // no anchor.
const GUILT_STEP = TEN; // no anchor.
const GUILT_RELIEF = FIVE; // no anchor.
const GUILT_MAX = HUNDRED; // no anchor.
const SATISFACTION_STEP = FIVE; // no anchor.
const SATISFACTION_MIN = ZERO; // no anchor.
const SATISFACTION_MAX = HUNDRED; // no anchor.
const HABIT_STEP = TEN; // no anchor.
const HABIT_DECAY = ONE; // no anchor.
const HABIT_MAX = HUNDRED; // no anchor.
const HABIT_MIN = ZERO; // no anchor.
const HABIT_FACTOR = 0.02; // no anchor.
const FEAR_STEP = TWENTY; // no anchor.
const FEAR_MAX = HUNDRED; // no anchor.
const FEAR_MIN = ZERO; // no anchor.
const FEAR_BLOCK_AT = SIXTY; // no anchor.
const CONFIDENCE_BASE = 0.35; // no anchor.
const CONFIDENCE_PER_POINT = 0.005; // no anchor.
const CONFIDENCE_MIN = 0.05; // no anchor.
const CONFIDENCE_MAX = 0.95; // no anchor.
const TRAIT_MODIFIER = 0.002; // no anchor.
const ACTIVITY_HOURS = ONE; // no anchor.
const STUDY_KNOWLEDGE = TWO; // no anchor.
const SOCIAL_MOOD = FIVE; // no anchor.
const MENTOR_MOOD = THREE; // no anchor.
const INTERVIEW_CONFIDENCE = TWO; // no anchor.
const SPEAK_CONFIDENCE = TWO; // no anchor.
const LEAD_CONFIDENCE = THREE; // no anchor.
const PRACTICE_CONFIDENCE = ONE; // no anchor.
const DECISION_MOOD = TWO; // no anchor.
const PROCESS_MOOD = ONE; // no anchor.
const ACTIVITY_FATIGUE = TWO; // no anchor.
const EVENT_CHANCE = 0.12; // no anchor.
const EVENT_COOLDOWN = FIVE; // no anchor.
const EVENT_TRAIT_GATE = SIXTY; // no anchor.
const EVENT_FEAR_GATE = THIRTY; // no anchor.
const VALID_CONTEXTS = ["interview", "speaking", "leadership"];
const IDENTITY_EVENT_FLAGS = [
  "identity_reflection_done",
  "identity_reflection_deferred",
  "identity_call_support",
  "identity_call_avoid",
];
const VALUE_LABELS = {
  honesty: "honesty",
  ambition: "ambition",
  loyalty: "loyalty",
  altruism: "altruism",
};
const TRAIT_EVENT_CONTENT = {
  introversion: {
    title: "An invitation after class",
    lines: ["A few classmates are talking after class and leave room for you to join.", "You can stay a little while or make plans to catch up another day."],
    reflect: "Join the conversation for a while.",
    defer: "Head home and make another plan later.",
  },
  conscientiousness: {
    title: "A deadline you can still meet",
    lines: ["You notice a deadline coming up and have enough time to prepare.", "A small start now could make the rest of the week easier."],
    reflect: "Set aside time and get started.",
    defer: "Leave it for another day.",
  },
  impulsiveness: {
    title: "A chance to act quickly",
    lines: ["A new opportunity comes up before you have time to think it through.", "You can ask a few questions before you decide."],
    reflect: "Take a moment and learn more.",
    defer: "Say yes before the opportunity passes.",
  },
  agreeableness: {
    title: "A request for help",
    lines: ["Someone asks for help, and you want to be there for them.", "You also have to be honest about what you can take on today."],
    reflect: "Offer help you can realistically give.",
    defer: "Agree to everything and work it out later.",
  },
  neuroticism: {
    title: "A high pressure practice",
    lines: ["A practice interview is coming up, and the uncertainty is getting to you.", "A little preparation may help you feel more settled."],
    reflect: "Practice with someone you trust.",
    defer: "Wait until you feel more prepared.",
  },
};

function emptyIdentity() {
  return {
    traits: {},
    values: Object.fromEntries(VALUE_IDS.map((id) => [id, DEFAULT_VALUE])),
    habits: {},
    fears: {},
    satisfaction: DEFAULT_SATISFACTION,
    guilt: ZERO,
    regrets: [],
    goals: [],
  };
}

function identityOf(g) {
  const defaults = emptyIdentity();
  const saved = g?.life?.identity || {};
  return {
    ...defaults,
    ...saved,
    traits: { ...defaults.traits, ...(saved.traits || {}) },
    values: { ...defaults.values, ...(saved.values || {}) },
    habits: { ...defaults.habits, ...(saved.habits || {}) },
    fears: { ...defaults.fears, ...(saved.fears || {}) },
    regrets: Array.isArray(saved.regrets) ? saved.regrets : defaults.regrets,
    goals: Array.isArray(saved.goals) ? saved.goals : defaults.goals,
  };
}

function updateIdentity(g, update) {
  const life = g?.life || { day: DEFAULT_DAY, hour: DEFAULT_HOUR, log: [] };
  const identity = identityOf(g);
  return { ...g, life: { ...life, identity: update(identity) } };
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function dayOf(g) {
  return g?.life?.day ?? DEFAULT_DAY;
}

function logLine(g, text) {
  const life = g?.life || { day: DEFAULT_DAY, hour: DEFAULT_HOUR, log: [] };
  return {
    ...g,
    life: {
      ...life,
      log: [...(life.log || []), { day: life.day ?? DEFAULT_DAY, hour: life.hour ?? DEFAULT_HOUR, text }],
    },
  };
}

export function trait(g, id) {
  const value = identityOf(g).traits?.[id];
  return TRAIT_IDS.includes(id) && Number.isFinite(value) ? clamp(value, ZERO, HUNDRED) : DEFAULT_TRAIT;
}

export function habit(g, id) {
  const value = identityOf(g).habits?.[id]?.strength;
  return Number.isFinite(value) ? clamp(value, HABIT_MIN, HABIT_MAX) : HABIT_MIN;
}

export function initialize(g, rng = Math.random, choices = {}) {
  const currentTraits = identityOf(g).traits;
  const traits = {};
  for (const id of TRAIT_IDS) {
    const selected = choices[id];
    const current = currentTraits[id];
    traits[id] = Number.isFinite(selected)
      ? clamp(selected, ZERO, HUNDRED)
      : Number.isFinite(current)
        ? clamp(current, ZERO, HUNDRED)
        : ROLL_MIN + Math.floor(rng() * ROLL_RANGE);
  }
  return updateIdentity(g, (identity) => ({
    ...identity,
    traits,
    values: { ...Object.fromEntries(VALUE_IDS.map((id) => [id, DEFAULT_VALUE])), ...identity.values },
  }));
}

function setSatisfaction(identity, amount) {
  return clamp((identity.satisfaction ?? DEFAULT_SATISFACTION) + amount, SATISFACTION_MIN, SATISFACTION_MAX);
}

function decide(g, value, aligned, text) {
  return updateIdentity(g, (identity) => {
    const values = { ...identity.values };
    values[value] = clamp((values[value] ?? DEFAULT_VALUE) + (aligned ? VALUE_STEP : -VALUE_STEP), ZERO, HUNDRED);
    const guilt = clamp((identity.guilt || ZERO) + (aligned ? -GUILT_RELIEF : GUILT_STEP), ZERO, GUILT_MAX);
    const regret = aligned ? identity.regrets : [
      ...identity.regrets,
      { text },
    ];
    return {
      ...identity,
      values,
      guilt,
      regrets: regret,
      satisfaction: setSatisfaction(identity, aligned ? SATISFACTION_STEP : -SATISFACTION_STEP),
    };
  });
}

function strengthenHabit(g, id) {
  return updateIdentity(g, (identity) => {
    const current = identity.habits[id] || { count: ZERO, strength: HABIT_MIN, lastDay: dayOf(g) };
    return {
      ...identity,
      habits: {
        ...identity.habits,
        [id]: {
          count: current.count + ONE,
          strength: clamp(current.strength + HABIT_STEP, HABIT_MIN, HABIT_MAX),
          lastDay: dayOf(g),
        },
      },
    };
  });
}

function processFear(g, id) {
  return updateIdentity(g, (identity) => ({
    ...identity,
    fears: {
      ...identity.fears,
      [id]: {
        level: clamp((identity.fears[id]?.level || FEAR_MIN) + FEAR_STEP, FEAR_MIN, FEAR_MAX),
      },
    },
    satisfaction: setSatisfaction(identity, -SATISFACTION_STEP),
  }));
}

function processIncident(g, id) {
  return updateIdentity(g, (identity) => ({
    ...identity,
    fears: {
      ...identity.fears,
      [id]: {
        level: Math.max(FEAR_MIN, (identity.fears[id]?.level || FEAR_MIN) - FEAR_STEP / TWO),
      },
    },
    satisfaction: setSatisfaction(identity, PROCESS_MOOD),
  }));
}

function activityRun(g, id, rng) {
  void rng;
  let next = g;
  const conscientiousness = trait(g, "conscientiousness");
  const introversion = trait(g, "introversion");
  const agreeableness = trait(g, "agreeableness");
  const impulsiveness = trait(g, "impulsiveness");
  const neuroticism = trait(g, "neuroticism");
  const add = (field, amount) => {
    next = { ...next, [field]: (next[field] ?? ZERO) + amount };
  };

  if (id === "identityStudy") {
    add("knowledge", STUDY_KNOWLEDGE * (HALF + conscientiousness / HUNDRED) +
      habit(g, "study") * HABIT_FACTOR);
    next = strengthenHabit(next, "study");
  } else if (id === "identitySocialize") {
    next = {
      ...next,
      life: {
        ...next.life,
        mood: (next.life?.mood ?? DEFAULT_SATISFACTION) +
          SOCIAL_MOOD * (HALF + agreeableness / HUNDRED - introversion / (TWO * HUNDRED)) +
          habit(g, "social") * HABIT_FACTOR,
      },
    };
    next = strengthenHabit(next, "social");
  } else if (id === "identityMentor") {
    add("confidence", MENTOR_MOOD * agreeableness / HUNDRED + PRACTICE_CONFIDENCE +
      habit(g, "service") * HABIT_FACTOR);
    next = strengthenHabit(next, "service");
  } else if (id === "identityInterview") {
    add("confidence", INTERVIEW_CONFIDENCE + (HUNDRED - neuroticism) / HUNDRED +
      habit(g, "preparation") * HABIT_FACTOR);
    next = strengthenHabit(next, "preparation");
  } else if (id === "identityPublicSpeaking") {
    add("confidence", SPEAK_CONFIDENCE + (HUNDRED - neuroticism) / HUNDRED - introversion / HUNDRED +
      habit(g, "preparation") * HABIT_FACTOR);
    next = strengthenHabit(next, "preparation");
  } else if (id === "identityLead") {
    add("confidence", LEAD_CONFIDENCE + agreeableness / HUNDRED - impulsiveness / HUNDRED +
      habit(g, "leadership") * HABIT_FACTOR);
    next = strengthenHabit(next, "leadership");
  } else if (id === "identityAvoidPractice") {
    add("mood", DECISION_MOOD);
    next = strengthenHabit(next, "avoidance");
  } else if (id === "identityProcessIncident") {
    next = processIncident(next, "call_scene");
    next = {
      ...next,
      life: { ...next.life, mood: (next.life?.mood ?? DEFAULT_SATISFACTION) + PROCESS_MOOD },
    };
  } else if (id === "identityHonest") {
    next = decide(next, "honesty", true, "You avoided an honest conversation.");
  } else if (id === "identityTakeCredit") {
    next = decide(next, "honesty", false, "You took credit for someone else's work.");
  } else if (id === "identityPursueGoal") {
    next = decide(next, "ambition", true, "You let an important goal drift.");
  } else if (id === "identityNeglectGoal") {
    next = decide(next, "ambition", false, "You passed on a chance to work toward a goal.");
  } else if (id === "identityKeepPromise") {
    next = decide(next, "loyalty", true, "You did not show up when someone counted on you.");
  } else if (id === "identityBreakPromise") {
    next = decide(next, "loyalty", false, "You broke a promise to someone close.");
  } else if (id === "identityGiveTime") {
    next = decide(next, "altruism", true, "You chose not to help when you could.");
  } else if (id === "identityWithholdHelp") {
    next = decide(next, "altruism", false, "You kept your time when someone needed help.");
  }

  const habitId = {
    identityStudy: "study",
    identitySocialize: "social",
    identityMentor: "service",
    identityInterview: "preparation",
    identityPublicSpeaking: "preparation",
    identityLead: "leadership",
    identityAvoidPractice: "avoidance",
  }[id];
  if (habitId) {
    const habitStrength = habit(g, habitId);
    if (habitId === "avoidance" && habitStrength >= FEAR_BLOCK_AT) {
      add("confidence", -PRACTICE_CONFIDENCE);
    }
  }
  return next;
}

function activity(id, at, name, desc, effects, social = false) {
  return {
    id,
    at,
    name,
    hours: ACTIVITY_HOURS,
    effects,
    social,
    desc,
    block: (g) => block(g, { id }),
    run: (g, rng) => activityRun(g, id, rng),
  };
}

export function confidenceChance(g, context) {
  if (!VALID_CONTEXTS.includes(context)) return CONFIDENCE_MIN;
  const traitAdjustment = context === "interview"
    ? (trait(g, "conscientiousness") - trait(g, "neuroticism")) * TRAIT_MODIFIER
    : context === "speaking"
      ? (trait(g, "agreeableness") - trait(g, "neuroticism")) * TRAIT_MODIFIER
      : (trait(g, "agreeableness") - trait(g, "impulsiveness")) * TRAIT_MODIFIER;
  const chance = CONFIDENCE_BASE + (g?.confidence ?? ZERO) * CONFIDENCE_PER_POINT +
    habit(g, context === "leadership" ? "leadership" : "preparation") * HABIT_FACTOR + traitAdjustment;
  return clamp(chance, CONFIDENCE_MIN, CONFIDENCE_MAX);
}

export function confidenceCheck(g, context, rng = Math.random) {
  return rng() < confidenceChance(g, context);
}

export function defineGoal(g, text) {
  const goalText = String(text || "").trim();
  if (!goalText) return g;
  return updateIdentity(g, (identity) => ({
    ...identity,
    goals: [...identity.goals, { id: identity.goals.length + ONE, text: goalText, completed: false }],
  }));
}

export function completeGoal(g, id) {
  let completed = false;
  const next = updateIdentity(g, (identity) => {
    const goals = identity.goals.map((goal) => {
      if (goal.id !== id || goal.completed) return goal;
      completed = true;
      return { ...goal, completed: true };
    });
    return {
      ...identity,
      goals,
      satisfaction: completed ? setSatisfaction(identity, SATISFACTION_STEP) : identity.satisfaction,
    };
  });
  return completed ? logLine(next, "You reached a personal goal.") : next;
}

export function eventConsequence(g, eventId) {
  if (eventId !== "identity_call_memory") return g;
  return processFear(g, "call_scene");
}

function block(g, act) {
  if (act?.id !== "identityRideAlong") return null;
  return (identityOf(g).fears.call_scene?.level || FEAR_MIN) >= FEAR_BLOCK_AT
    ? "A difficult call still feels too close. Take time before riding along again."
    : null;
}

function callDone(g, info = {}) {
  if (info.died || info.correct === false) {
    return processFear(g, "call_scene");
  }
  return g;
}

function day(g) {
  const flags = g.life?.flags || {};
  let next = g;
  if (flags.identity_reflection_done || flags.identity_reflection_deferred) {
    next = updateIdentity(next, (identity) => ({
      ...identity,
      guilt: flags.identity_reflection_deferred
        ? clamp((identity.guilt || ZERO) + GUILT_STEP, ZERO, GUILT_MAX)
        : Math.max(ZERO, (identity.guilt || ZERO) - GUILT_RELIEF),
      satisfaction: setSatisfaction(identity, flags.identity_reflection_done
        ? PROCESS_MOOD
        : -PROCESS_MOOD),
    }));
  }
  if (flags.identity_call_support) next = processIncident(next, "call_scene");
  if (flags.identity_call_avoid) next = processFear(next, "call_scene");
  next = updateIdentity(next, (identity) => {
    const habits = { ...identity.habits };
    for (const [id, value] of Object.entries(habits)) {
      if (dayOf(g) > value.lastDay) {
        habits[id] = { ...value, strength: Math.max(HABIT_MIN, value.strength - HABIT_DECAY) };
      }
    }
    return {
      ...identity,
      habits,
      guilt: Math.max(ZERO, (identity.guilt || ZERO) - GUILT_RELIEF),
    };
  });
  if (IDENTITY_EVENT_FLAGS.some((key) => flags[key])) {
    const remainingFlags = { ...flags };
    IDENTITY_EVENT_FLAGS.forEach((key) => delete remainingFlags[key]);
    next = { ...next, life: { ...next.life, flags: remainingFlags } };
  }
  return next;
}

const activities = [
  activity("identityStudy", ["library"], "Study with a plan", "Set a clear study target and work through it.", { fatigue: ACTIVITY_FATIGUE, mood: -ONE }, false),
  activity("identitySocialize", ["coffee"], "Catch up with someone", "Make time for a conversation and listen.", { mood: SOCIAL_MOOD }, true),
  activity("identityMentor", ["station"], "Help a new volunteer", "Walk a newer volunteer through a routine task.", { mood: MENTOR_MOOD }, true),
  activity("identityInterview", ["home", "coffee"], "Practice an interview", "Work through clear examples before your next interview.", { confidence: INTERVIEW_CONFIDENCE }),
  activity("identityPublicSpeaking", ["lecture"], "Practice speaking to a group", "Explain a familiar topic aloud and keep your points organized.", { confidence: SPEAK_CONFIDENCE }),
  activity("identityLead", ["station"], "Lead a short briefing", "Set an agenda and invite the crew to raise concerns.", { confidence: LEAD_CONFIDENCE }),
  activity("identityAvoidPractice", ["home"], "Put off a difficult task", "Choose a quiet night instead of facing a task you have been avoiding.", { mood: DECISION_MOOD }),
  activity("identityProcessIncident", ["home"], "Think through a difficult event", "Name what stayed with you and decide what support might help.", { mood: PROCESS_MOOD }),
  activity("identityHonest", ["home"], "Have an honest conversation", "Tell someone what happened and take responsibility.", { mood: DECISION_MOOD }),
  activity("identityTakeCredit", ["station"], "Take credit for the team's work", "Let others think the result was yours alone.", { mood: -DECISION_MOOD }),
  activity("identityPursueGoal", ["library"], "Work toward a personal goal", "Take one practical step toward something you want to achieve.", { mood: DECISION_MOOD }),
  activity("identityNeglectGoal", ["home"], "Set aside a personal goal", "Choose not to spend time on a goal you have been considering.", { mood: -DECISION_MOOD }),
  activity("identityKeepPromise", ["station"], "Show up for someone", "Keep a commitment and make time to listen.", { mood: DECISION_MOOD }, true),
  activity("identityBreakPromise", ["home"], "Cancel a commitment", "Cancel a promise without making a plan to follow up.", { mood: -DECISION_MOOD }),
  activity("identityGiveTime", ["station"], "Give time to help someone", "Offer practical help with a task someone cannot manage alone.", { mood: DECISION_MOOD }, true),
  activity("identityWithholdHelp", ["home"], "Keep your time to yourself", "Decide not to take on a request for help.", { mood: -DECISION_MOOD }),
  activity("identityRideAlong", ["ems4"], "Ask about a ride along", "Speak with the crew about joining a future ride along.", { confidence: PRACTICE_CONFIDENCE }),
];

function reflectionBlock(id) {
  return (g) => {
    const value = trait(g, id);
    if (id === "impulsiveness") {
      return value > HUNDRED - EVENT_TRAIT_GATE
        ? "You do not feel that impulsive right now."
        : null;
    }
    return value < EVENT_TRAIT_GATE
      ? "You do not feel that way strongly enough to reflect on it."
      : null;
  };
}

const identityEvents = TRAIT_IDS.map((id) => {
  const content = TRAIT_EVENT_CONTENT[id];
  return E({
    id: `identity_reflection_${id}`,
    t: content.title,
    at: "any",
    c: EVENT_CHANCE,
    cd: EVENT_COOLDOWN,
    w: (g) => id === "impulsiveness"
      ? trait(g, id) <= HUNDRED - EVENT_TRAIT_GATE
      : trait(g, id) >= EVENT_TRAIT_GATE,
    block: reflectionBlock(id),
    l: content.lines,
    ch: [
      {
        x: content.reflect,
        r: ["You take a practical step and move on with the day."],
        f: { identity_reflection_done: true },
      },
      {
        x: content.defer,
        r: ["You leave the decision for later."],
        f: { identity_reflection_deferred: true },
      },
    ],
  });
});

function callMemoryBlock(g) {
  const fearLevel = identityOf(g).fears.call_scene?.level || FEAR_MIN;
  return fearLevel < EVENT_FEAR_GATE
    ? "No difficult call is weighing on you right now."
    : null;
}

const callMemoryEvent = E({
  id: "identity_call_memory",
  t: "A difficult call comes back to mind",
  at: "any",
  c: EVENT_CHANCE,
  cd: EVENT_COOLDOWN,
  w: (g) => (identityOf(g).fears.call_scene?.level || FEAR_MIN) >= EVENT_FEAR_GATE,
  block: callMemoryBlock,
  l: [
    "A moment from a difficult call comes back while you are trying to focus.",
    "You could talk it through with someone you trust, or put it aside for now.",
  ],
  ch: [
    {
      x: "Talk it through with someone you trust.",
      r: ["Saying it out loud makes the memory feel a little less immediate."],
      f: { identity_call_support: true },
    },
    {
      x: "Set the memory aside for now.",
      r: ["You focus on what is in front of you and leave the memory for later."],
      f: { identity_call_avoid: true },
    },
  ],
});

function status(g) {
  const identity = identityOf(g);
  // Chips report news: a value or satisfaction still at its starting point is not shown.
  const chips = identity.satisfaction === FIFTY ? [] : [{ label: `Life satisfaction ${Math.round(identity.satisfaction)}`, tone: identity.satisfaction >= FIFTY ? "good" : "warn" }];
  for (const id of VALUE_IDS) {
    const value = identity.values[id] ?? DEFAULT_VALUE;
    const label = VALUE_LABELS[id][ZERO].toUpperCase() + VALUE_LABELS[id].slice(ONE);
    if (value !== DEFAULT_VALUE) chips.push({ label: `${label} ${Math.round(value)}`, tone: value >= DEFAULT_VALUE ? "good" : "warn" });
  }
  const regretCount = identity.regrets.length;
  const activeGoals = identity.goals.filter((goal) => !goal.completed).length;
  if (regretCount) {
    const lastRegret = identity.regrets[identity.regrets.length - ONE];
    chips.push({ label: `Regret: ${lastRegret.text}`, tone: "warn" });
  }
  const nextGoal = identity.goals.find((goal) => !goal.completed);
  if (nextGoal) chips.push({ label: `Goal: ${nextGoal.text}`, tone: "good" });
  if (activeGoals) chips.push({ label: `${activeGoals} personal goal${activeGoals === ONE ? "" : "s"}`, tone: "good" });
  if (identity.guilt > ZERO) chips.push({ label: "A choice is weighing on you", tone: "warn" });
  return chips;
}

export {
  TRAIT_IDS,
  VALUE_IDS,
  VALUE_LABELS,
  activityRun,
  block,
  callDone,
  day,
  identityOf,
};

export default {
  id: "identity",
  locations: {},
  geo: {},
  activities,
  jobs: {},
  events: [...identityEvents, callMemoryEvent],
  hooks: {
    hour: (g, rng) => TRAIT_IDS.every((id) => Number.isFinite(g?.life?.identity?.traits?.[id]))
      ? g
      : initialize(g, rng),
    day: (g) => day(g),
    week: (g) => g,
    callDone: (g, info) => callDone(g, info),
    shiftDone: (g) => g,
  },
  status,
};
