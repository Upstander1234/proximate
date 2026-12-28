import { E } from "../events/dsl.js";

const SEASON_DAYS = 28;
const YEAR_DAYS = SEASON_DAYS * 4;
const DAYS_PER_YEAR = YEAR_DAYS;
const AGE_OF_MAJORITY = 18;
const PREGNANCY_DURATION = 280;
const CHILDCARE_WEEKLY_BASE = 200;
const CHILDCARE_AGE_MULTIPLIER = 0.9;
const SCHOOL_START_AGE = 6;
const SCHOOL_COST_WEEKLY = 50;
const SLEEP_LOSS_PER_CHILD = 3;
const ELDERLY_CARE_COST_WEEKLY = 300;
const ELDERLY_CARE_TIME = 5;
const PROBATE_COST = 2000;
const PROBATE_DURATION = 56;
const WILL_DISPUTE_CHANCE = 0.3;
const REUNION_COST = 500;
const REUNION_MOOD_GAIN = 10;
const FAMILY_HISTORY_ENTRIES = 20;

function initialLegacy() {
  return {
    partner: null,
    children: [],
    parents: [],
    siblings: [],
    extendedFamily: [],
    familyHistory: [],
    estate: {
      will: null,
      assets: { money: 0, property: [], possessions: [], reputation: 0 },
      probate: { active: false, dayStarted: 0, cost: 0, disputes: [] },
      guardian: null,
    },
    guardianship: null,
    adoption: { eligible: false, processDay: 0, cost: 10000, child: null },
    succession: { heir: null, fastForwarded: false, summary: null },
    rngSeed: 0,
  };
}

function legacyOf(g) {
  const saved = g?.life?.legacy || {};
  return { ...initialLegacy(), ...saved };
}

function update(g, change, text = null) {
  const life = g?.life || {};
  const legacy = legacyOf(g);
  const nextLegacy = typeof change === "function" ? change(legacy) : { ...legacy, ...change };
  let next = { ...g, life: { ...life, legacy: nextLegacy } };
  if (text) {
    const entry = { day: g.life.day, hour: g.life.hour, text };
    next = { ...next, life: { ...next.life, log: [...(next.life.log || []), entry] } };
  }
  return next;
}

function addHistory(g, event, details) {
  const legacy = legacyOf(g);
  const entry = { day: g.life.day, event, details };
  const history = [...legacy.familyHistory, entry].slice(-FAMILY_HISTORY_ENTRIES);
  return update(g, { familyHistory: history });
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function seededRandom(seed) {
  let x = Math.sin(seed) * 10000;
  return x - Math.floor(x);
}

function ageOn(day, birthDay) {
  return Math.max(0, Math.floor((day - birthDay) / YEAR_DAYS));
}

function newLife() {
  return {
    legacy: initialLegacy(),
    log: [],
  };
}

function generateChildTraits(rngSeed, parentTraits = {}) {
  const seed = rngSeed + 1;
  const personalities = [
    "curious", "energetic", "sensitive", "independent", "social", "thoughtful",
    "determined", "creative", "calm", "adventurous",
  ];
  const interests = [
    "animals", "building", "drawing", "music", "nature", "reading",
    "sports", "vehicles", "cooking", "helping",
  ];
  const personality = personalities[Math.floor(seededRandom(seed) * personalities.length)];
  const interestCount = 2 + Math.floor(seededRandom(seed + 1) * 3);
  const shuffled = [...interests].sort(() => seededRandom(seed + 2) - 0.5);
  const childInterests = shuffled.slice(0, interestCount);
  const inherited = {};
  if (parentTraits.personality && seededRandom(seed + 3) < 0.4) {
    inherited.personality = parentTraits.personality;
  }
  if (parentTraits.interests && seededRandom(seed + 4) < 0.3) {
    inherited.interests = parentTraits.interests.slice(0, 1);
  }
  return { personality, interests: childInterests, inherited };
}

function childAge(g, child) {
  return ageOn(g.life.day, child.birthday);
}

function childStage(g, child) {
  const age = childAge(g, child);
  if (age < 1) return "infant";
  if (age < 3) return "toddler";
  if (age < 6) return "preschool";
  if (age < 13) return "school-age";
  if (age < 18) return "teen";
  return "adult";
}

function childcareCost(g, child) {
  const age = childAge(g, child);
  const base = CHILDCARE_WEEKLY_BASE * Math.pow(CHILDCARE_AGE_MULTIPLIER, Math.max(0, age - 1));
  return Math.round(base);
}



function childSleepLoss(g, child) {
  const age = childAge(g, child);
  if (age < 1) return SLEEP_LOSS_PER_CHILD * 4;
  if (age < 3) return SLEEP_LOSS_PER_CHILD * 2;
  return SLEEP_LOSS_PER_CHILD;
}

function childSchoolCost(g, child) {
  const age = childAge(g, child);
  if (age >= SCHOOL_START_AGE && age < 18) return SCHOOL_COST_WEEKLY;
  return 0;
}

// Pregnancy and birth
export function tryConceive(g, rng = Math.random) {
  const legacy = legacyOf(g);
  if (!legacy.partner) return { ...g, life: { ...g.life, legacy } };
  const playerAge = ageOn(g.life.day, g.life.birthDay);
  if (playerAge > 45) return { ...g, life: { ...g.life, legacy } };
  if (rng() < 0.15) {
    const dueDay = g.life.day + PREGNANCY_DURATION;
    return update(g, (lg) => ({ ...lg, partner: { ...lg.partner, pregnant: true, dueDay } }),
      "You are expecting a child. The due date is " + dueDay + ".");
  }
  return { ...g, life: { ...g.life, legacy } };
}

export function resolvePregnancy(g) {
  const legacy = legacyOf(g);
  if (!legacy.partner?.pregnant) return g;
  if (g.life.day < legacy.partner.dueDay) return g;
  const rngSeed = legacy.rngSeed + legacy.children.length + 1;
  const gender = seededRandom(rngSeed) < 0.5 ? "girl" : "boy";
  const namePool = gender === "girl"
    ? ["Emma", "Olivia", "Ava", "Sophia", "Isabella", "Mia", "Charlotte", "Amelia"]
    : ["Liam", "Noah", "Oliver", "James", "Elijah", "William", "Benjamin", "Lucas"];
  const name = namePool[Math.floor(seededRandom(rngSeed + 1) * namePool.length)];
  const traits = generateChildTraits(rngSeed);
  const child = {
    id: "child_" + (legacy.children.length + 1) + "_d" + g.life.day,
    name,
    birthday: g.life.day,
    gender,
    personality: traits.personality,
    interests: traits.interests,
    inherited: traits.inherited,
    health: 100,
    school: null,
    custody: "player",
    traits: { resilience: 50, empathy: 50, curiosity: 50 },
  };
  const next = update(g, (lg) => ({
    ...lg,
    partner: { ...lg.partner, pregnant: false, dueDay: null },
    children: [...lg.children, child],
    rngSeed: rngSeed,
  }), "Your child " + name + " was born. A new life begins.");
  return addHistory(next, "birth", name + " joined the family.");
}

export function adoptChild(g, rng = Math.random) {
  const legacy = legacyOf(g);
  if (legacy.adoption.child || legacy.adoption.processDay > g.life.day) return g;
  if ((g.money || 0) < legacy.adoption.cost) return g;
  if (rng() < 0.3) {
    const processDay = g.life.day + 84;
    return update(g, (lg) => ({ ...lg, adoption: { ...lg.adoption, processDay, eligible: true } }),
      "You began the adoption process. It will take time and patience.");
  }
  return g;
}

export function completeAdoption(g) {
  const legacy = legacyOf(g);
  if (!legacy.adoption.eligible || g.life.day < legacy.adoption.processDay) return g;
  if ((g.money || 0) < legacy.adoption.cost) return g;
  const rngSeed = legacy.rngSeed + legacy.children.length + 1;
  const gender = seededRandom(rngSeed) < 0.5 ? "girl" : "boy";
  const birthDay = g.life.day - (1 + Math.floor(seededRandom(rngSeed + 1) * 10)) * DAYS_PER_YEAR;
  const namePool = gender === "girl"
    ? ["Emma", "Olivia", "Ava", "Sophia", "Isabella"]
    : ["Liam", "Noah", "Oliver", "James", "Elijah"];
  const name = namePool[Math.floor(seededRandom(rngSeed + 2) * namePool.length)];
  const traits = generateChildTraits(rngSeed);
  const child = {
    id: "child_" + (legacy.children.length + 1) + "_d" + g.life.day,
    name,
    birthday: birthDay,
    gender,
    personality: traits.personality,
    interests: traits.interests,
    inherited: traits.inherited,
    health: 90,
    school: (1 + Math.floor(seededRandom(rngSeed + 1) * 10)) >= SCHOOL_START_AGE ? "public" : null,
    custody: "player",
    adopted: true,
    traits: { resilience: 45, empathy: 55, curiosity: 50 },
  };
  const next = update({ ...g, money: (g.money || 0) - legacy.adoption.cost, fatigue: (g.fatigue || 0) + 10 }, (lg) => ({
    ...lg,
    children: [...lg.children, child],
    adoption: { ...lg.adoption, child, eligible: false, processDay: 0 },
    rngSeed: rngSeed,
  }), "You adopted " + name + ". The paperwork is done. The real work starts now.");
  return addHistory(next, "adoption", name + " joined the family through adoption.");
}

// Parenting activities
export function spendTimeWithChild(g, childId, rng = Math.random) {
  const legacy = legacyOf(g);
  const child = legacy.children.find((c) => c.id === childId);
  if (!child) return g;
  let traitChanges = {};
  const activity = rng();
  if (activity < 0.33) {
    traitChanges.curiosity = Math.min(100, (child.traits?.curiosity || 50) + 2);
    traitChanges.empathy = Math.min(100, (child.traits?.empathy || 50) + 1);
  } else if (activity < 0.66) {
    traitChanges.resilience = Math.min(100, (child.traits?.resilience || 50) + 2);
    traitChanges.curiosity = Math.min(100, (child.traits?.curiosity || 50) + 1);
  } else {
    traitChanges.empathy = Math.min(100, (child.traits?.empathy || 50) + 3);
  }
  const next = update(g, (lg) => ({
    ...lg,
    children: lg.children.map((c) =>
      c.id === childId ? { ...c, traits: { ...c.traits, ...traitChanges } } : c
    ),
  }), "You spent time with " + child.name + ". They are growing.");
  return addHistory(next, "parenting", "Time with " + child.name + " (" + childStage(g, child) + ").");
}

export function childGetsSick(g, childId, rng = Math.random) {
  const legacy = legacyOf(g);
  const child = legacy.children.find((c) => c.id === childId);
  if (!child || child.health < 50) return g;
  const severity = rng() < 0.1 ? "serious" : rng() < 0.4 ? "moderate" : "mild";
  const healthLoss = severity === "serious" ? 30 : severity === "moderate" ? 15 : 5;
  const next = update(g, (lg) => ({
    ...lg,
    children: lg.children.map((c) =>
      c.id === childId ? { ...c, health: Math.max(0, c.health - healthLoss) } : c
    ),
  }), child.name + " is sick (" + severity + "). You cancel plans to care for them.");
  return addHistory(next, "illness", child.name + " had a " + severity + " illness.");
}

// Elderly parent care
export function addElderlyParent(g, parent) {
  if (legacyOf(g).parents.some((p) => p.id === parent.id)) return g;
  return update(g, (lg) => ({ ...lg, parents: [...lg.parents, { ...parent, health: 80, needsCare: false, assets: parent.assets || 0 }] }),
    "Your parent " + parent.name + " moved closer. You will need to help as they age.");
}

export function parentNeedsCare(g, parentId) {
  const parent = legacyOf(g).parents.find((p) => p.id === parentId);
  if (!parent || parent.needsCare) return g;
  return update(g, (lg) => ({
    ...lg,
    parents: lg.parents.map((p) => p.id === parentId ? { ...p, needsCare: true, health: Math.min(p.health, 50) } : p),
  }), "Your parent " + parent.name + " can no longer live alone. They need daily care.");
}

export function provideElderlyCare(g, parentId, rng = Math.random) {
  const parent = legacyOf(g).parents.find((p) => p.id === parentId);
  if (!parent || !parent.needsCare) return g;
  const improvement = 2 + rng() * 3;
  const next = update({ ...g, fatigue: (g.fatigue || 0) + ELDERLY_CARE_TIME }, (lg) => ({
    ...lg,
    parents: lg.parents.map((p) => p.id === parentId ? { ...p, health: Math.min(100, p.health + improvement) } : p),
  }), "You helped your parent " + parent.name + " with daily tasks. It takes time but matters.");
  return addHistory(next, "caregiving", "Cared for " + parent.name + ".");
}

// Inheritance and estate
export function writeWill(g, beneficiaries, executorId) {
  if (!beneficiaries.length) return g;
  const totalShare = beneficiaries.reduce((sum, b) => sum + (b.share || 0), 0);
  if (Math.abs(totalShare - 1) > 0.01) return g;
  return update(g, (lg) => ({
    ...lg,
    estate: {
      ...lg.estate,
      will: { executor: executorId, beneficiaries, conditions: [], created: g.life.day },
    },
  }), "You wrote a will. Your wishes are recorded.");
}

export function startProbate(g) {
  const legacy = legacyOf(g);
  if (legacy.estate.probate.active) return g;
  return update(g, (lg) => ({
    ...lg,
    estate: {
      ...lg.estate,
      probate: { active: true, dayStarted: g.life.day, cost: PROBATE_COST, disputes: [] },
    },
  }), "Probate began for the estate. Legal fees will apply.");
}

export function resolveProbate(g, rng = Math.random) {
  const legacy = legacyOf(g);
  if (!legacy.estate.probate.active) return g;
  if (g.life.day < legacy.estate.probate.dayStarted + PROBATE_DURATION) return g;
  const will = legacy.estate.will;
  let disputes = [];
  if (will && rng() < WILL_DISPUTE_CHANCE) {
    disputes = will.beneficiaries.map((b) => ({ beneficiary: b.id, claim: "contested" }));
  }
  const next = update(g, (lg) => ({
    ...lg,
    estate: {
      ...lg.estate,
      probate: { ...lg.estate.probate, active: false, disputes },
    },
  }), "Probate concluded. The estate is settled.");
  if (disputes.length) {
    return addHistory(next, "dispute", "Family members contested the will. Relationships strained.");
  }
  return addHistory(next, "inheritance", "The estate was distributed according to the will.");
}

export function inheritAssets(g, heirId) {
  const legacy = legacyOf(g);
  const assets = legacy.estate.assets;
  const will = legacy.estate.will;
  let inheritance = { money: 0, property: [], possessions: [], reputation: 0 };
  if (will) {
    const beneficiary = will.beneficiaries.find((b) => b.id === heirId);
    if (beneficiary) {
      inheritance.money = Math.round(assets.money * beneficiary.share);
      inheritance.property = assets.property.filter((p) => p.heir === heirId);
      inheritance.possessions = assets.possessions.filter((p) => p.heir === heirId);
      inheritance.reputation = Math.round(assets.reputation * beneficiary.share);
    }
  } else {
    const children = legacy.children.filter((c) => c.custody === "player");
    if (children.length) {
      const share = 1 / children.length;
      inheritance.money = Math.round(assets.money * share);
      inheritance.reputation = Math.round(assets.reputation * share);
    }
  }
  return inheritance;
}

// Extended family
export function addRelative(g, relative) {
  const legacy = legacyOf(g);
  if (legacy.extendedFamily.some((r) => r.id === relative.id)) return g;
  return update(g, (lg) => ({ ...lg, extendedFamily: [...lg.extendedFamily, relative] }),
    relative.name + " joined the family circle.");
}

export function familyReunion(g, rng = Math.random) {
  if ((g.money || 0) < REUNION_COST) return g;
  const moodGain = REUNION_MOOD_GAIN + Math.floor(rng() * 5);
  const next = update({ ...g, money: (g.money || 0) - REUNION_COST, mood: Math.min(100, (g.mood || 60) + moodGain) },
    (lg) => ({ ...lg }), "Family reunion. Stories shared, food eaten, memories made.");
  return addHistory(next, "reunion", "Family gathering on day " + g.life.day + ".");
}

// Succession
export function heirs(g) {
  const legacy = legacyOf(g);
  return legacy.children.map((child) => {
    const birthDay = child.birthday;
    const eligibleDay = birthDay + AGE_OF_MAJORITY * DAYS_PER_YEAR;
    return { id: child.id, name: child.name, birthday: birthDay, eligibleDay, ageNow: childAge(g, child) };
  });
}

export function canSucceed(g) {
  const legacy = legacyOf(g);
  return legacy.children.length > 0;
}

export function succession(g, heirId) {
  const legacy = legacyOf(g);
  const heir = legacy.children.find((c) => c.id === heirId);
  if (!heir) return { success: false, reason: "No such heir", g };
  const heirAge = childAge(g, heir);
  if (heirAge < AGE_OF_MAJORITY) {
    return fastForwardDays(g, heirId);
  }
  const inheritance = inheritAssets(g, heirId);
  const newG = {
    ...g,
    money: (g.money || 0) + inheritance.money,
    reputation: (g.reputation || 0) + inheritance.reputation,
    fatigue: 10,
    mood: 60,
    knowledge: 10 + Math.floor(heir.traits?.curiosity / 10) * 2,
    confidence: 10 + Math.floor(heir.traits?.resilience / 10) * 2,
    fitness: 10 + Math.floor(heir.traits?.resilience / 10),
    ambition: 10 + Math.floor(heir.traits?.curiosity / 10),
    life: {
      ...newLife("workforce"),
      day: g.life.day,
      birthDay: heir.birthday,
      hour: 7,
      location: "home",
      jobs: [],
      log: [
        ...g.life.log,
        { day: g.life.day, hour: g.life.hour, text: "You continued the family legacy as " + heir.name + "." },
        ...legacy.familyHistory.map((h) => ({ day: h.day, hour: 12, text: h.event + ": " + h.details })),
      ],
      legacy: {
        ...legacy,
        succession: { heir: heirId, fastForwarded: false, summary: null },
        children: legacy.children.filter((c) => c.id !== heirId).map((c) => ({ ...c, custody: "other" })),
      },
    },
    relationships: g.relationships || {},
  };
  return { success: true, g: newG };
}

export function fastForwardDays(g, heirId) {
  const legacy = legacyOf(g);
  const heir = legacy.children.find((c) => c.id === heirId);
  if (!heir) return { success: false, reason: "No such heir", g };
  const heirAge = childAge(g, heir);
  if (heirAge >= AGE_OF_MAJORITY) return { success: false, reason: "Already an adult", g };
  const targetDay = heir.birthday + AGE_OF_MAJORITY * DAYS_PER_YEAR;
  const daysToAdvance = targetDay - g.life.day;
  if (daysToAdvance <= 0) return { success: false, reason: "Already eligible", g };
  let rngState = 0.5;
  function deterministicRng() {
    rngState = (rngState * 16807) % 2147483647;
    return rngState / 2147483647;
  }
  let money = g.money || 0;
  let fatigue = g.fatigue || 0;
  let reputation = g.reputation || 0;
  let mood = g.mood || 60;
  let history = [...legacy.familyHistory];
  let children = legacy.children.map((c) => ({ ...c }));
  let parents = legacy.parents.map((p) => ({ ...p }));
  let estate = { ...legacy.estate, assets: { ...legacy.estate.assets } };
  if (estate.probate.active) {
    const probateEnd = estate.probate.dayStarted + PROBATE_DURATION;
    if (targetDay >= probateEnd) {
      estate.probate.active = false;
      history.push({ day: probateEnd, event: "probate", details: "Probate concluded during fast-forward." });
    }
  }
  const weeks = Math.ceil(daysToAdvance / 7);
  for (let w = 0; w < weeks; w++) {
    const weekDay = g.life.day + w * 7;
    money -= 150;
    for (const child of children) {
      if (child.custody === "player") {
        const age = Math.floor((weekDay - child.birthday) / DAYS_PER_YEAR);
        if (age < 18) {
          money -= childcareCost({ life: { day: weekDay } }, child);
          fatigue += childSleepLoss({ life: { day: weekDay } }, child) * 7;
        }
        if (age >= SCHOOL_START_AGE && age < 18) {
          money -= childSchoolCost({ life: { day: weekDay } }, child);
        }
      }
    }
    for (const parent of parents) {
      if (parent.needsCare) {
        money -= ELDERLY_CARE_COST_WEEKLY;
        fatigue += ELDERLY_CARE_TIME;
        parent.health = Math.max(0, parent.health - 1);
      }
    }
    if (estate.probate.active) {
      money -= Math.round(PROBATE_COST / (PROBATE_DURATION / 7));
    }
    for (const child of children) {
      if (child.custody === "player" && child.health > 50 && deterministicRng() < 0.05) {
        child.health = Math.max(0, child.health - 10);
        history.push({ day: weekDay, event: "illness", details: child.name + " was sick during fast-forward." });
      }
    }
  }
  for (const child of children) {
    child.health = Math.min(100, child.health + 5);
  }
  for (const parent of parents) {
    parent.health = Math.max(0, parent.health - weeks * 2);
    if (parent.health < 50 && !parent.needsCare) {
      parent.needsCare = true;
      history.push({ day: targetDay, event: "caregiving", details: parent.name + " now needs care." });
    }
  }
  let inheritance = { money: 0, property: [], possessions: [], reputation: 0 };
  if (legacy.estate.will) {
    const beneficiary = legacy.estate.will.beneficiaries.find((b) => b.id === heirId);
    if (beneficiary) {
      inheritance.money = Math.round(legacy.estate.assets.money * beneficiary.share);
      inheritance.reputation = Math.round(legacy.estate.assets.reputation * beneficiary.share);
    }
  } else {
    const playerChildren = legacy.children.filter((c) => c.custody === "player");
    if (playerChildren.length) {
      const share = 1 / playerChildren.length;
      inheritance.money = Math.round(legacy.estate.assets.money * share);
      inheritance.reputation = Math.round(legacy.estate.assets.reputation * share);
    }
  }
  const newG = {
    ...g,
    money: money + inheritance.money,
    reputation: reputation + inheritance.reputation,
    fatigue: clamp(fatigue, 0, 100),
    mood: clamp(mood, 0, 100),
    knowledge: 10 + Math.floor(heir.traits?.curiosity / 10) * 2,
    confidence: 10 + Math.floor(heir.traits?.resilience / 10) * 2,
    fitness: 10 + Math.floor(heir.traits?.resilience / 10),
    ambition: 10 + Math.floor(heir.traits?.curiosity / 10),
    life: {
      ...newLife("workforce"),
      day: targetDay,
      birthDay: heir.birthday,
      hour: 7,
      location: "home",
      jobs: [],
      log: [
        ...g.life.log,
        { day: targetDay, hour: 7, text: "Years passed. You are now " + heir.name + ", age 18. The family legacy continues." },
        ...history.map((h) => ({ day: h.day, hour: 12, text: h.event + ": " + h.details })),
      ],
      legacy: {
        ...legacy,
        succession: { heir: heirId, fastForwarded: true, summary: "Fast-forwarded " + daysToAdvance + " days to heir's 18th birthday." },
        children: legacy.children.filter((c) => c.id !== heirId).map((c) => ({ ...c, custody: "other" })),
        familyHistory: history,
      },
    },
    relationships: g.relationships || {},
  };
  return { success: true, g: newG };
}

function familySummary(g) {
  const legacy = legacyOf(g);
  let text = "The family line ends here. History: ";
  if (legacy.familyHistory.length) {
    text += legacy.familyHistory.map((h) => h.event + " (" + h.day + ")").join("; ");
  } else {
    text += "No recorded history.";
  }
  return text;
}

export function endOfLine(g) {
  const summary = familySummary(g);
  return update(g, (lg) => ({ ...lg, succession: { heir: null, fastForwarded: false, summary } }), summary);
}

// Hooks
function dayHook(g, rng = Math.random) {
  let next = g;
  let legacy = legacyOf(next);
  if (legacy.partner?.pregnant) {
    next = resolvePregnancy(next);
    legacy = legacyOf(next);
  }
  if (legacy.adoption.eligible && next.life.day >= legacy.adoption.processDay) {
    next = completeAdoption(next);
  }
  next = update(next, (lg) => ({
    ...lg,
    children: lg.children.map((c) => c.custody === "player" && c.health < 100
      ? { ...c, health: Math.min(100, c.health + 1) } : c),
  }));
  next = update(next, (lg) => ({
    ...lg,
    parents: lg.parents.map((p) => p.needsCare
      ? { ...p, health: Math.max(0, p.health - 0.5) } : p),
  }));
  legacy = legacyOf(next);
  if (legacy.estate.probate.active) {
    const probateEnd = legacy.estate.probate.dayStarted + PROBATE_DURATION;
    if (next.life.day >= probateEnd) {
      next = resolveProbate(next, rng);
    }
  }
  return next;
}

function weekHook(g, rng = Math.random) {
  let next = g;
  const legacy = legacyOf(next);
  let money = next.money || 0;
  let fatigue = next.fatigue || 0;
  for (const child of legacy.children) {
    if (child.custody === "player") {
      const age = childAge(next, child);
      if (age < 18) {
        money -= childcareCost(next, child);
        fatigue += childSleepLoss(next, child) * 7;
      }
      if (age >= SCHOOL_START_AGE && age < 18) {
        money -= childSchoolCost(next, child);
      }
      if (rng() < 0.08 && child.health > 50) {
        next = childGetsSick(next, child.id, rng);
      }
    }
  }
  for (const parent of legacy.parents) {
    if (parent.needsCare) {
      money -= ELDERLY_CARE_COST_WEEKLY;
      fatigue += ELDERLY_CARE_TIME;
      parent.health = Math.max(0, parent.health - 1);
    }
  }
  if (legacy.estate.probate.active) {
    money -= Math.round(PROBATE_COST / (PROBATE_DURATION / 7));
  }
  next = { ...next, money, fatigue: clamp(fatigue, 0, 100) };
  if (legacy.parents.some((p) => p.health <= 0 && p.assets > 0) && rng() < 0.1) {
    const parent = legacy.parents.find((p) => p.health <= 0 && p.assets > 0);
    const inheritanceAmount = Math.round(parent.assets * (0.5 + rng() * 0.5));
    next = update({ ...next, money: (next.money || 0) + inheritanceAmount },
      (lg) => ({ ...lg, parents: lg.parents.map((p) => p.id === parent.id ? { ...p, assets: 0 } : p) }),
      "Your parent " + parent.name + " passed away. You inherited $" + inheritanceAmount + ".");
    next = addHistory(next, "inheritance", "Inherited from " + parent.name + ".");
  }
  return next;
}

function callDoneHook(g, info) {
  const legacy = legacyOf(g);
  if (info?.scen?.startsWith("pediatric") && legacy.children.length) {
    return addHistory(g, "call", "Your child was on a call: " + info.scen);
  }
  return g;
}

function shiftDoneHook(g) {
  return g;
}

function hourHook(g) {
  return g;
}

function status(g) {
  const legacy = legacyOf(g);
  const chips = [];
  if (legacy.partner) {
    chips.push({ label: "Partner: " + legacy.partner.name, tone: "good" });
    if (legacy.partner.pregnant) chips.push({ label: "Expecting (due day " + legacy.partner.dueDay + ")", tone: "good" });
  }
  const playerChildren = legacy.children.filter((c) => c.custody === "player");
  if (playerChildren.length) {
    const stages = playerChildren.map((c) => childStage(g, c)).join(", ");
    chips.push({ label: playerChildren.length + " child" + (playerChildren.length > 1 ? "ren" : "") + " (" + stages + ")", tone: "good" });
    const totalChildcare = playerChildren.reduce((sum, c) => sum + childcareCost(g, c), 0);
    const totalSchool = playerChildren.reduce((sum, c) => sum + childSchoolCost(g, c), 0);
    if (totalChildcare + totalSchool > 0) {
      chips.push({ label: "Child costs: $" + (totalChildcare + totalSchool) + "/week", tone: "warn" });
    }
  }
  const caringParents = legacy.parents.filter((p) => p.needsCare);
  if (caringParents.length) {
    chips.push({ label: "Caring for " + caringParents.length + " parent" + (caringParents.length > 1 ? "s" : ""), tone: "warn" });
  }
  if (legacy.estate.probate.active) {
    chips.push({ label: "Probate in progress", tone: "warn" });
  }
  if (legacy.estate.will) {
    chips.push({ label: "Will written", tone: "good" });
  }
  if (legacy.familyHistory.length) {
    chips.push({ label: legacy.familyHistory.length + " family memories", tone: "good" });
  }
  return chips;
}

// Locations
const LOCATIONS = {
  familyCourt: { name: "Northwood Family Court", hours: [8, 17], blurb: "Custody, adoption, and guardianship hearings." },
  elderCare: { name: "Sunrise Senior Living", hours: [8, 20], blurb: "Assisted living and memory care." },
  communityCenter: { name: "Northwood Community Center", hours: [9, 21], blurb: "Parenting classes, family events, and support groups." },
  familyPark: { name: "Heritage Park", hours: [6, 22], blurb: "A quiet place for family gatherings and reunions." },
};

const GEO = {
  familyCourt: { x: 2.5, y: -0.1, district: "downtown" },
  elderCare: { x: 3.8, y: 1.5, district: "eastside" },
  communityCenter: { x: 1.2, y: 0.5, district: "campus" },
  familyPark: { x: -1.0, y: 2.0, district: "riverside" },
};

// Activities
const ACTIVITIES = [
  {
    id: "legacy_conceive",
    at: ["home"],
    name: "Try for a child",
    hours: 0.5,
    needs: { energy: 20 },
    effects: { mood: 2, fatigue: 2 },
    block: (g) => {
      const legacy = legacyOf(g);
      if (!legacy.partner) return "You need a partner first";
      if (legacy.partner.pregnant) return "Already expecting";
      return null;
    },
    run: (g, rng) => tryConceive(g, rng),
    desc: "Hope for a new addition to the family.",
  },
  {
    id: "legacy_parent_time",
    at: ["home", "familyPark", "communityCenter"],
    name: "Spend time with your child",
    hours: 2,
    needs: { energy: 15, satiety: 10 },
    effects: { fatigue: 4, mood: 5 },
    block: (g) => {
      const legacy = legacyOf(g);
      const playerChildren = legacy.children.filter((c) => c.custody === "player");
      if (!playerChildren.length) return "You have no children in your custody";
      return null;
    },
    run: (g, rng = Math.random) => {
      const legacy = legacyOf(g);
      const playerChildren = legacy.children.filter((c) => c.custody === "player");
      const child = playerChildren[Math.floor(rng() * playerChildren.length)];
      return spendTimeWithChild(g, child.id, rng);
    },
    desc: "Read, play, or talk with your child. It shapes who they become.",
  },
  {
    id: "legacy_elderly_care",
    at: ["home", "elderCare"],
    name: "Care for elderly parent",
    hours: ELDERLY_CARE_TIME,
    needs: { energy: 25, satiety: 15 },
    effects: { fatigue: ELDERLY_CARE_TIME, mood: -2 },
    block: (g) => {
      const legacy = legacyOf(g);
      if (!legacy.parents.some((p) => p.needsCare)) return "No parent currently needs care";
      return null;
    },
    run: (g, rng = Math.random) => {
      const legacy = legacyOf(g);
      const parent = legacy.parents.find((p) => p.needsCare);
      return provideElderlyCare(g, parent.id, rng);
    },
    desc: "Help with daily tasks, medications, and appointments. Time-consuming but necessary.",
  },
  {
    id: "legacy_write_will",
    at: ["home", "familyCourt"],
    name: "Write or update your will",
    hours: 1,
    needs: { energy: 20 },
    effects: { mood: 1 },
    block: (g) => {
      const legacy = legacyOf(g);
      if (!legacy.children.length && !legacy.extendedFamily.length) return "No heirs to provide for";
      return null;
    },
    run: (g) => {
      const legacy = legacyOf(g);
      const playerChildren = legacy.children.filter((c) => c.custody === "player");
      if (!playerChildren.length) return g;
      const share = 1 / playerChildren.length;
      const beneficiaries = playerChildren.map((c) => ({ id: c.id, share }));
      const executor = legacy.partner?.id || playerChildren[0].id;
      return writeWill(g, beneficiaries, executor);
    },
    desc: "Decide who inherits what. Prevent disputes later.",
  },
  {
    id: "legacy_family_reunion",
    at: ["familyPark", "home"],
    name: "Host a family reunion",
    hours: 4,
    needs: { energy: 30, satiety: 20 },
    effects: { money: -REUNION_COST, mood: REUNION_MOOD_GAIN, fatigue: 10 },
    block: (g) => {
      if ((g.money || 0) < REUNION_COST) return "Need $" + REUNION_COST + " for food and supplies";
      const legacy = legacyOf(g);
      if (!legacy.extendedFamily.length && legacy.children.length < 2) return "Not enough family for a reunion";
      return null;
    },
    run: (g, rng) => familyReunion(g, rng),
    desc: "Bring everyone together. Stories, food, and the occasional argument.",
  },
  {
    id: "legacy_adoption_start",
    at: ["familyCourt", "communityCenter"],
    name: "Start adoption process",
    hours: 2,
    needs: { energy: 20 },
    effects: { fatigue: 4, mood: 2 },
    block: (g) => {
      const legacy = legacyOf(g);
      if (legacy.adoption.child) return "Adoption already completed";
      if (legacy.adoption.processDay > g.life.day) return "Process already started";
      if ((g.money || 0) < 10000) return "Need $10000 for adoption fees";
      return null;
    },
    run: (g, rng) => adoptChild(g, rng),
    desc: "Begin the long journey to grow your family through adoption.",
  },
];

// Events
const EVENTS = [
  E({
    id: "legacy_tantrum",
    t: "A public tantrum",
    at: ["home", "familyPark", "communityCenter"],
    c: 0.1,
    w: (g) => legacyOf(g).children.some((c) => c.custody === "player" && childAge(g, c) >= 2 && childAge(g, c) < 6),
    l: ["Your toddler throws a spectacular tantrum in public. Everyone watches."],
    ch: [
      { x: "Stay calm and redirect", e: { mood: -2, fatigue: 2 }, r: ["You breathe through it. They calm down."] },
      { x: "Give in to the demand", e: { mood: 1, fatigue: 1 }, r: ["Quiet for now. But the lesson lingers."] },
    ],
  }),
  E({
    id: "legacy_school_call",
    t: "Call from school",
    at: ["home"],
    c: 0.08,
    w: (g) => legacyOf(g).children.some((c) => c.custody === "player" && childAge(g, c) >= 6 && childAge(g, c) < 18),
    l: ["The school called. Your child was in a fight. Nothing serious, but it needs addressing."],
    ch: [
      { x: "Talk it through", e: { mood: -1, fatigue: 2 }, r: ["They open up. It was about a friend."] },
      { x: "Ground them", e: { mood: -3, fatigue: 1 }, r: ["They resent it. You hold the line."] },
    ],
  }),
  E({
    id: "legacy_parent_fall",
    t: "A parent falls",
    at: ["home", "elderCare"],
    c: 0.05,
    w: (g) => legacyOf(g).parents.some((p) => p.health < 60 && !p.needsCare),
    l: ["Your parent fell. A hip fracture. They will need daily care from now on."],
    ch: [
      { x: "Bring them home", e: { mood: -5, fatigue: 10 }, r: ["You rearrange your life. They are family."] },
      { x: "Arrange facility care", e: { mood: -3, fatigue: 2 }, r: ["Professional care. You visit every week."] },
    ],
  }),
  E({
    id: "legacy_inheritance_dispute",
    t: "Will contested",
    at: ["familyCourt"],
    c: 0.03,
    w: (g) => legacyOf(g).estate.probate.disputes.length > 0,
    l: ["A sibling contests the will. Lawyers circle. The estate shrinks with every letter."],
    ch: [
      { x: "Mediate", e: { money: -PROBATE_COST, mood: -2 }, r: ["Compromise reached. Relationships bruised."] },
      { x: "Fight it out", e: { money: -PROBATE_COST * 3, mood: -8 }, r: ["Court decides. Someone stops speaking to you."] },
    ],
  }),
  E({
    id: "legacy_teen_rebellion",
    t: "Teenage rebellion",
    at: ["home"],
    c: 0.07,
    w: (g) => legacyOf(g).children.some((c) => c.custody === "player" && childAge(g, c) >= 13 && childAge(g, c) < 18),
    l: ["Your teen comes home late, smelling of smoke. They dare you to say something."],
    ch: [
      { x: "Listen first", e: { mood: -2, fatigue: 3 }, r: ["They talk. You hear the pressure they face."] },
      { x: "Strict consequences", e: { mood: -5, fatigue: 2 }, r: ["Rules enforced. Distance grows."] },
    ],
  }),
  E({
    id: "legacy_first_steps",
    t: "First steps",
    at: ["home"],
    once: true,
    w: (g) => legacyOf(g).children.some((c) => c.custody === "player" && childAge(g, c) === 1),
    l: ["Your baby takes their first wobbly steps. You catch them. You cheer. They beam."],
    ch: [{ x: "Record it", e: { mood: 8 }, r: ["A memory saved. They will not remember. You will."] }],
  }),
  E({
    id: "legacy_graduation",
    t: "High school graduation",
    at: ["home", "familyPark"],
    once: true,
    w: (g) => legacyOf(g).children.some((c) => c.custody === "player" && childAge(g, c) === 18),
    l: ["Your child walks across the stage. The years compressed into a single moment. They are an adult now."],
    ch: [
      { x: "Tell them you are proud", e: { mood: 10 }, r: ["They smile. The legacy continues."] },
      { x: "Worry about what comes next", e: { mood: 2, burnout: 2 }, r: ["You hug them. The fear stays with you."] }],
  }),
];

export const hooks = {
  hour: hourHook,
  day: (g, rng = Math.random) => dayHook(g, rng),
  week: (g, rng = Math.random) => weekHook(g, rng),
  callDone: callDoneHook,
  shiftDone: shiftDoneHook,
};

export const legacyStatus = status;

export default {
  id: "legacy",
  locations: LOCATIONS,
  geo: GEO,
  activities: ACTIVITIES,
  jobs: {},
  events: EVENTS,
  hooks,
  status: legacyStatus,
};

// Export functions for succession testing (only hooks and functions not already exported as named functions)
export { dayHook, weekHook, callDoneHook, shiftDoneHook, hourHook };

// Re-export helper functions for testing (not already exported as named functions)
export { legacyOf, initialLegacy, update, addHistory, childAge, childStage, childcareCost, childSchoolCost, childSleepLoss };
