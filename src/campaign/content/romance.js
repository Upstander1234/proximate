import { wornStats } from "../clothing.js";
import { E } from "../events/dsl.js";

const ZERO = 0; // Neutral relationship value: no anchor.
const ONE = 1; // One relationship stage: no anchor.
const INITIAL_MOOD = 60; // Starting mood in life.js.
const MOOD_MAX = 100; // Life mood scale maximum.
const RELATIONSHIP_MAX = 100; // Compatibility and closeness scale maximum: no anchor.
const RELATIONSHIP_MIN = -100; // Relationship scale minimum: no anchor.
const FRIENDS_COMPATIBILITY_PENALTY_MAX = 20; // Maximum compatibility loss from friends taking sides: no anchor.
const REPUTATION_MIN = -100; // Campaign reputation scale minimum.
const FRICTION_MAX = 100; // Maximum crew friction: no anchor.
const WEEK_DAYS = 7; // Campaign week length from life.js.
const APOLOGY_MOOD_LOSS = 8; // Mood cost for admitting an affair: no anchor.
const MEET_DINER_HOURS = 1; // Time to meet someone over a meal: no anchor.
const MEET_DINER_COST = 12; // Cost of the Corner Diner meal from life.js eatOut activity.
const MEET_APP_HOURS = 0.5; // Time to set up a dating profile: no anchor.
const MEET_APP_MOOD = -1; // Mood change while waiting for app replies: no anchor.
const MEET_PARK_HOURS = 1; // Time for a park walk and conversation: no anchor.
const MEET_PARK_MOOD = 2; // Mood benefit from a park walk: no anchor.
const MEET_WORK_HOURS = 0.5; // Time to talk after a shift: no anchor.
const MEET_WORK_MOOD = 1; // Mood benefit from meeting a coworker: no anchor.
const COMMIT_HOURS = 1; // Time for a relationship conversation: no anchor.
const BREAKUP_HOURS = 1; // Time for a breakup conversation: no anchor.
const DIVORCE_HOURS = 2; // Time for legal and housing arrangements: no anchor.
const AFFAIR_HOURS = 2; // Time reserved for a private meeting: no anchor.
const CREW_COFFEE_HOURS = 0.5; // Time to get coffee with the crew: no anchor.
const CREW_COFFEE_COST = 4; // Coffee price from life.js coffee activity.
const CREW_COFFEE_MOOD = 2; // Mood benefit from a crew conversation: no anchor.
const CREW_RESET_MOOD = 2; // Mood benefit from addressing crew conflict: no anchor.
const CREW_KEEP_MOOD = -2; // Mood change from keeping crew conflict unresolved: no anchor.
const DATE_MOOD = 3; // Base mood benefit from a date: no anchor.
const DATE_CLOSENESS = 8; // Base closeness from a date: no anchor.
const DATE_HOURS = 2; // Time reserved for a date: no anchor.
const DATE_STYLE_MOOD = 0.5; // Mood benefit per outfit style point, following clothing.js social activities.
const DATE_STYLE_QUALITY = 0.05; // Quality-roll bonus per outfit style point: no anchor.
const DATE_QUALITY_ROLL = 0.5; // Midpoint quality bonus threshold: no anchor.
const STAGE_STEADY = 2; // Going-steady stage after a first date: content progression.
const STAGE_MOVING_IN = 4; // Cohabitation stage: content progression.
const STAGE_MARRIED = 6; // Marriage stage: content progression.
const FIRST_DATE_CLOSENESS = 20; // Closeness needed to move from dating to steady: no anchor.
const STEADY_CLOSENESS = 35; // Closeness needed for exclusivity: no anchor.
const EXCLUSIVE_CLOSENESS = 50; // Closeness needed to move in: no anchor.
const MOVING_CLOSENESS = 65; // Closeness needed for engagement: no anchor.
const ENGAGEMENT_CLOSENESS = 80; // Closeness needed for marriage: no anchor.
const SHARED_TRAIT_BONUS = 8; // Compatibility points per shared trait: no anchor.
const SCHEDULE_FRICTION = 12; // Compatibility penalty for opposing shifts: no anchor.
const COMPATIBILITY_BASE = 45; // Starting compatibility before traits and schedule: no anchor.
const COMPATIBILITY_MIN = 0; // Minimum compatibility score: no anchor.
const COMPATIBILITY_MAX = 100; // Maximum compatibility score: no anchor.
const MEET_CLOSENESS = 8; // Initial closeness on meeting someone: no anchor.
const HIGH_COMPATIBILITY = 70; // Compatibility level that improves dates: no anchor.
const LOW_COMPATIBILITY = 35; // Compatibility level that reduces date gains: no anchor.
const LOW_MOOD = 35; // Mood below which date quality is reduced: campaign mood scale.
const TIRED_FATIGUE = 65; // Fatigue level that creates schedule strain: no anchor.
const DATE_LOW_MOOD_PENALTY = 3; // Closeness reduction for low mood: no anchor.
const DATE_TIRED_PENALTY = 3; // Closeness reduction for high fatigue: no anchor.
const DATE_HIGH_QUALITY_BONUS = 5; // Closeness bonus for high style and quality roll: no anchor.
const VENUE_MOOD = 2; // Extra mood from the restaurant and movie options: no anchor.
const PARK_MOOD = 3; // Extra mood from an outdoor date: no anchor.
const GAME_MOOD = 4; // Extra mood from a home game night: no anchor.
const COMMITMENT_MOOD = 3; // Mood benefit when a relationship advances: no anchor.
const MOVE_IN_RELIEF = 35; // Weekly shared-rent relief after moving in: no anchor.
const WEDDING_COST = 500; // Small-town courthouse wedding expense: no anchor.
const MOVE_IN_COST = 250; // Deposit and moving costs: no anchor.
const BREAKUP_COST = 80; // Shared plans and replacement housing cost: no anchor.
const DIVORCE_COST = 900; // Legal and housing transition cost: no anchor.
const BREAKUP_MOOD = 16; // Mood loss from ending a relationship: no anchor.
const BREAKUP_FRIENDS = 2; // Friends taking sides after a breakup: no anchor.
const DIVORCE_MOOD = 28; // Mood loss from a divorce: no anchor.
const CHEAT_SECRECY = 2; // Secrecy points created by an affair: no anchor.
const CHEAT_DISCOVERY_CHANCE = 0.12; // Pregnancy-scare event chance after an affair: no anchor.
const CHEAT_MOOD = 4; // Mood change after a secret affair: no anchor.
const SECRET_REP_HIT = 2; // Conduct reputation penalty while a rumor remains active: no anchor.
const HR_REP_HIT = 5; // Conduct reputation penalty after an HR warning: no anchor.
const RUMOR_CHANCE = 0.45; // Weekly rumor chance before workplace policy modifiers: no anchor.
const RUMOR_STRICT_BONUS = 0.2; // Extra rumor chance under strict policies: no anchor.
const RUMOR_INCREMENT = 1; // Rumor counter change when gossip spreads: no anchor.
const HR_RUMOR_THRESHOLD = 2; // Rumor count that prompts strict-policy HR: no anchor.
const HR_WARNING_INCREMENT = 1; // Written warning count per complaint: no anchor.
const HR_TRANSFER_THRESHOLD = 2; // Warnings that trigger a forced transfer: no anchor.
const HR_RECOMMENDATION_THRESHOLD = 1; // First warning removes a recommendation: no anchor.
const HR_REPUTATION_LOSS = 4; // Reputation loss for a workplace warning: no anchor.
const CREW_CALL_GAIN = 2; // Closeness gained after a correct call: no anchor.
const CREW_CALL_LOSS = -3; // Closeness lost after an incorrect call: no anchor.
const CREW_SHIFT_GAIN = 1; // Closeness gained for completing a shift: no anchor.
const CREW_FRICTION_BASE = 20; // Friction baseline for crew synergy: no anchor.
const CREW_CLOSENESS_SCALE = 0.01; // Crew synergy change per closeness point: no anchor.
const CREW_FRICTION_SCALE = 0.005; // Crew synergy loss per friction point: no anchor.
const CREW_SYNERGY_MIN = 0.7; // Minimum call synergy multiplier: no anchor.
const CREW_SYNERGY_MAX = 1.3; // Maximum call synergy multiplier: no anchor.
const PARTNER_CHEAT_CHANCE = 0.02; // Daily relationship infidelity chance: no anchor.
const PARTNER_CHEAT_CLOSENESS = 45; // Closeness below which a partner may cheat: no anchor.
const SCARY_EVENT_THRESHOLD = 1; // Rumor level that can prompt a discovery: no anchor.
const SPOUSE_RUMOR_THRESHOLD = 2; // Rumor level that can prompt a spouse response: no anchor.

export const DATE_VENUES = [
  { id: "restaurant", place: "diner", name: "Neighborhood restaurant", price: 28, mood: VENUE_MOOD }, // Typical local dinner: no anchor.
  { id: "park", place: "park", name: "Park walk", price: ZERO, mood: PARK_MOOD },
  { id: "movie", place: "arena", name: "Movie night", price: 24, mood: VENUE_MOOD }, // Two tickets and snacks: no anchor.
  { id: "game", place: "home", name: "Game night", price: 12, mood: GAME_MOOD }, // Shared takeout: no anchor.
];

const PEOPLE = [
  { id: "nora", name: "Nora", traits: ["quiet", "outdoors"], shift: "day", role: "paramedic", channels: ["work"] },
  { id: "elliot", name: "Elliot", traits: ["music", "community"], shift: "night", role: "ER nurse", channels: ["work"] },
  { id: "sam", name: "Sam", traits: ["outdoors", "community"], shift: "day", role: "mutual friend", channels: ["venue"] },
  { id: "jules", name: "Jules", traits: ["music", "quiet"], shift: "night", role: "dating app", channels: ["app"] },
];
const AFFAIR_TARGETS = [false, true];
const STAGES = ["new connection", "dating", "going steady", "exclusive", "living together", "engaged", "married"]; // Seven gradual milestones: no anchor.
const STAGE_THRESHOLDS = [null, FIRST_DATE_CLOSENESS, STEADY_CLOSENESS, EXCLUSIVE_CLOSENESS,
  MOVING_CLOSENESS, ENGAGEMENT_CLOSENESS];
const EMPLOYER_POLICY = {
  hospital: "strict",
  fire: "strict",
  private: "loose",
};

const EMPTY_STATE = {
  activeId: null,
  relationships: {},
  crew: { closeness: ZERO, friction: ZERO },
  affair: null,
  secrecy: ZERO,
  rumors: ZERO,
  hrWarnings: ZERO,
  hrPending: false,
  transferred: false,
  recommendationLost: false,
  spouseFiled: false,
  scare: false,
  friendsSide: ZERO,
  lastRumorWeek: null,
};

const romanceOf = (g) => ({ ...EMPTY_STATE, ...(g?.life?.romance || {}) });
const copyLife = (g) => ({ ...(g.life || {}) });
const activeRelationship = (g) => {
  const state = romanceOf(g);
  return state.activeId ? state.relationships[state.activeId] || null : null;
};
const hasConnection = (g) => {
  const relationship = activeRelationship(g);
  return Boolean(relationship && relationship.stage >= ZERO);
};
const isDating = (g) => {
  const relationship = activeRelationship(g);
  return Boolean(relationship && relationship.stage >= ONE);
};
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

function update(g, change) {
  const life = copyLife(g);
  const state = romanceOf(g);
  life.romance = change(state);
  return { ...g, life };
}

function withLog(g, text) {
  const life = copyLife(g);
  life.log = [...(life.log || []), { day: life.day ?? ONE, hour: life.hour ?? ZERO, text }];
  return { ...g, life };
}

function modifyLife(g, changes) {
  const life = copyLife(g);
  return { ...g, ...changes.g, life: { ...life, ...(changes.life || {}) } };
}

function playerTraits(g) {
  return g.life?.romanceTraits || g.life?.traits || ["community"];
}

function shiftFriction(g, person) {
  const shift = g.life?.shift || g.life?.schedule?.shift || "day";
  return shift !== person.shift ? SCHEDULE_FRICTION : ZERO;
}

function compatibility(g, person) {
  const shared = person.traits.filter((trait) => playerTraits(g).includes(trait)).length;
  const friendsPenalty = Math.min(romanceOf(g).friendsSide, FRIENDS_COMPATIBILITY_PENALTY_MAX);
  return clamp(COMPATIBILITY_BASE + shared * SHARED_TRAIT_BONUS - shiftFriction(g, person) - friendsPenalty,
    COMPATIBILITY_MIN, COMPATIBILITY_MAX);
}

function venueList(g) {
  const external = g.DATE_VENUES || g.dateVenues || g.life?.DATE_VENUES || g.life?.dateVenues;
  return Array.isArray(external) ? [...external, ...DATE_VENUES] : DATE_VENUES;
}

function currentPolicy(g) {
  const life = g.life || {};
  const employer = String(life.employer || life.employerName || "").toLowerCase();
  const jobs = life.jobs || [];
  if (jobs.includes("edTech") || employer.includes("hospital")) return EMPLOYER_POLICY.hospital;
  if (jobs.some((id) => /fire/i.test(id)) || employer.includes("fire")) return EMPLOYER_POLICY.fire;
  if (jobs.includes("ift") || jobs.includes("fleetPorter") || employer.includes("private") ||
      employer.includes("crosswind")) return EMPLOYER_POLICY.private;
  return "loose";
}

function meet(g, rng, channel) {
  const state = romanceOf(g);
  if (state.activeId) return g;
  const available = PEOPLE.filter((person) => person.channels.includes(channel) && !state.relationships[person.id]);
  if (!available.length) return g;
  const person = available[Math.min(available.length - ONE, Math.floor(rng() * available.length))];
  const relationship = {
    name: person.name,
    role: person.role,
    stage: ZERO,
    closeness: MEET_CLOSENESS,
    compatibility: compatibility(g, person),
    partnerCheated: false,
    discovered: false,
  };
  let next = update(g, (old) => ({
    ...old,
    activeId: person.id,
    relationships: { ...old.relationships, [person.id]: relationship },
  }));
  next = modifyLife(next, { life: { mood: Math.min(MOOD_MAX, (g.life?.mood ?? INITIAL_MOOD) + ONE) } });
  return withLog(next, `You met ${person.name} through ${person.role}.`);
}

function date(g, venueId, rng) {
  const relationship = activeRelationship(g);
  const venue = venueList(g).find((item) => item.id === venueId);
  if (!relationship || relationship.stage < ZERO || !venue) return g;
  const style = wornStats(g).style;
  const mood = g.life?.mood ?? INITIAL_MOOD;
  const fatigue = g.fatigue ?? ZERO;
  const roll = rng();
  let gain = DATE_CLOSENESS + Math.floor(relationship.compatibility / HIGH_COMPATIBILITY);
  if (relationship.compatibility < LOW_COMPATIBILITY) gain -= ONE;
  if (mood < LOW_MOOD) gain -= DATE_LOW_MOOD_PENALTY;
  if (fatigue >= TIRED_FATIGUE) gain -= DATE_TIRED_PENALTY;
  const quality = roll + ((mood - INITIAL_MOOD) / MOOD_MAX) + (style * DATE_STYLE_QUALITY);
  if (quality >= DATE_QUALITY_ROLL) gain += DATE_HIGH_QUALITY_BONUS;
  const nextStage = relationship.stage === ZERO ? ONE : relationship.stage;
  let next = update(g, (old) => ({
    ...old,
    relationships: {
      ...old.relationships,
      [old.activeId]: {
        ...old.relationships[old.activeId],
        stage: nextStage,
        closeness: clamp(old.relationships[old.activeId].closeness + gain, ZERO, RELATIONSHIP_MAX),
      },
    },
  }));
  const nextMood = clamp(mood + DATE_MOOD + venue.mood + (style * DATE_STYLE_MOOD), ZERO, MOOD_MAX);
  next = modifyLife(next, { life: { mood: nextMood } });
  next = withLog(next, `You spent time together at ${venue.name}. The evening ends with a quiet goodbye.`);
  return next;
}

function advanceRelationship(g) {
  const relationship = activeRelationship(g);
  if (!relationship || relationship.stage < ONE || relationship.stage >= STAGE_MARRIED) return g;
  const nextStage = relationship.stage + ONE;
  const threshold = STAGE_THRESHOLDS[relationship.stage];
  if (threshold == null || relationship.closeness < threshold) return g;
  if (nextStage === STAGE_MOVING_IN && (g.money ?? ZERO) < MOVE_IN_COST) return g;
  if (nextStage === STAGE_MARRIED && (g.money ?? ZERO) < WEDDING_COST) return g;
  const relationshipPatch = {
    ...relationship,
    stage: nextStage,
  };
  let next = update(g, (state) => ({
    ...state,
    relationships: { ...state.relationships, [state.activeId]: relationshipPatch },
    ...(nextStage === STAGE_MOVING_IN ? { rentRelief: MOVE_IN_RELIEF } : {}),
  }));
  const cost = nextStage === STAGE_MOVING_IN ? MOVE_IN_COST : nextStage === STAGE_MARRIED ? WEDDING_COST : ZERO;
  next = modifyLife(next, { g: { money: (g.money ?? ZERO) - cost },
    life: { mood: clamp((g.life?.mood ?? INITIAL_MOOD) + COMMITMENT_MOOD, ZERO, MOOD_MAX) } });
  return withLog(next, `You and ${relationship.name} are now ${STAGES[nextStage]}.`);
}

function endRelationship(g, divorce = false) {
  const relationship = activeRelationship(g);
  if (!relationship || relationship.stage < ONE) return g;
  const cost = divorce ? DIVORCE_COST : BREAKUP_COST;
  const moodLoss = divorce ? DIVORCE_MOOD : BREAKUP_MOOD;
  const relationshipPatch = { ...relationship, stage: -ONE };
  let next = update(g, (old) => ({
    ...old,
    activeId: null,
    relationships: { ...old.relationships, [old.activeId]: relationshipPatch },
    rentRelief: ZERO,
    friendsSide: old.friendsSide + BREAKUP_FRIENDS,
  }));
  next = modifyLife(next, {
    g: { money: (g.money ?? ZERO) - cost },
    life: { mood: clamp((g.life?.mood ?? INITIAL_MOOD) - moodLoss, ZERO, MOOD_MAX) },
  });
  next = withLog(next, divorce
    ? `You and ${relationship.name} finalize the divorce. The move and legal costs land at once.`
    : `You and ${relationship.name} break up. Friends take sides, and the next rent is yours alone.`);
  return next;
}

function beginAffair(g, rng, thirdParty = false) {
  const relationship = activeRelationship(g);
  if (!relationship || relationship.stage < ONE) return g;
  const targetMarried = thirdParty ? AFFAIR_TARGETS[ONE] :
    AFFAIR_TARGETS[Math.min(AFFAIR_TARGETS.length - ONE, Math.floor(rng() * AFFAIR_TARGETS.length))];
  let next = update(g, (state) => ({
    ...state,
    affair: { married: targetMarried, coworker: !thirdParty },
    secrecy: state.secrecy + CHEAT_SECRECY,
    spouseFiled: false,
  }));
  const nextMood = clamp((g.life?.mood ?? INITIAL_MOOD) + CHEAT_MOOD, ZERO, MOOD_MAX);
  next = modifyLife(next, { life: { mood: nextMood } });
  next = withLog(next, "You cross a line. The rest of the night stays private.");
  if (rng() < CHEAT_DISCOVERY_CHANCE) {
    next = update(next, (state) => ({ ...state, scare: true }));
    next = withLog(next, "A pregnancy scare leaves you waiting for answers.");
  }
  return next;
}

function resolveResponse(g) {
  const value = g.life?.flags?.romanceResponse;
  if (!value) return g;
  const life = copyLife(g);
  const flags = { ...(life.flags || {}) };
  delete flags.romanceResponse;
  life.flags = flags;
  let next = { ...g, life };
  if (value === "apologize" || value === "confess") {
    next = update(next, (state) => ({
      ...state,
      secrecy: ZERO,
      rumors: ZERO,
      affair: null,
    }));
    next = modifyLife(next, { life: { mood: clamp((next.life.mood ?? INITIAL_MOOD) - APOLOGY_MOOD_LOSS, ZERO, MOOD_MAX) } });
    next = withLog(next, "You tell the truth and accept the damage to the relationship.");
  } else if (value === "deny") {
    next = update(next, (state) => ({ ...state, secrecy: state.secrecy + ONE, rumors: state.rumors + ONE }));
    next = withLog(next, "You deny it. The silence between you lasts the rest of the night.");
  } else if (value === "forgive") {
    next = update(next, (state) => ({
      ...state,
      relationships: state.activeId ? { ...state.relationships,
        [state.activeId]: { ...state.relationships[state.activeId], partnerCheated: false, discovered: true,
          closeness: Math.max(ZERO, state.relationships[state.activeId].closeness - ONE) } } : state.relationships,
    }));
    next = withLog(next, "You choose to forgive, but trust will take time.");
  } else if (value === "confront") {
    next = update(next, (state) => ({
      ...state,
      relationships: state.activeId ? { ...state.relationships,
        [state.activeId]: { ...state.relationships[state.activeId], partnerCheated: false, discovered: true,
          closeness: Math.max(ZERO, state.relationships[state.activeId].closeness - BREAKUP_FRIENDS) } } : state.relationships,
    }));
    next = withLog(next, "You ask for the truth and get it. The relationship may not recover.");
  } else if (value === "retaliate") {
    next = endRelationship(next);
    next = withLog(next, "You retaliate, and the relationship ends in anger.");
  } else if (value === "scare_choice") {
    next = update(next, (state) => ({ ...state, scare: false }));
    next = withLog(next, "You make a plan to seek reliable support and wait for clear answers.");
  } else if (value === "hr_apologize") {
    next = update(next, (state) => {
        const warnings = state.hrWarnings + HR_WARNING_INCREMENT;
      return {
        ...state,
        hrPending: false,
        hrWarnings: warnings,
        recommendationLost: warnings >= HR_RECOMMENDATION_THRESHOLD,
        ...(warnings >= HR_TRANSFER_THRESHOLD ? { transferred: true } : {}),
      };
    });
    next = modifyLife(next, { g: { reputation: Math.max(REPUTATION_MIN, (next.reputation ?? ZERO) - HR_REPUTATION_LOSS) } });
    next = withLog(next, "HR issues a written warning. Your recommendation is withdrawn.");
  } else if (value === "hr_deny") {
    next = update(next, (state) => {
      const warnings = state.hrWarnings + HR_WARNING_INCREMENT;
      return {
        ...state,
        hrPending: false,
        rumors: state.rumors + ONE,
        hrWarnings: warnings,
        recommendationLost: warnings >= HR_RECOMMENDATION_THRESHOLD,
        transferred: true,
      };
    });
    next = modifyLife(next, { g: { reputation: Math.max(REPUTATION_MIN, (next.reputation ?? ZERO) - HR_REPUTATION_LOSS) } });
    next = withLog(next, "HR does not accept your denial. You receive a warning and a forced transfer.");
  } else if (value === "spouse_accept") {
    next = update(next, (state) => ({ ...state, spouseFiled: false, affair: null, secrecy: ZERO }));
    next = withLog(next, "The firefighter's spouse files for divorce. You end the affair.");
  }
  return next;
}

function updateCrew(g, closenessDelta, frictionDelta = ZERO) {
  return update(g, (state) => ({
    ...state,
    crew: {
      closeness: clamp((state.crew?.closeness ?? ZERO) + closenessDelta, RELATIONSHIP_MIN, RELATIONSHIP_MAX),
      friction: clamp((state.crew?.friction ?? ZERO) + frictionDelta, ZERO, FRICTION_MAX),
    },
  }));
}

const activity = (definition) => definition;

export const activities = [
  activity({ id: "romance_meet_diner", at: ["diner"], name: "Meet someone over dinner", hours: MEET_DINER_HOURS,
    effects: { money: -MEET_DINER_COST }, social: true, desc: "Stay a little longer and talk to someone new.",
    block: (g) => romanceOf(g).activeId ? "You are already seeing someone." : null,
    run: (g, rng) => meet(g, rng, "venue") }),
  activity({ id: "romance_meet_app", at: ["home"], name: "Try a dating app", hours: MEET_APP_HOURS,
    effects: { mood: MEET_APP_MOOD }, desc: "Make a profile between shifts and see who is nearby.",
    block: (g) => romanceOf(g).activeId ? "You are already seeing someone." : null,
    run: (g, rng) => meet(g, rng, "app") }),
  activity({ id: "romance_meet_park", at: ["park"], name: "Talk after a park walk", hours: MEET_PARK_HOURS,
    effects: { mood: MEET_PARK_MOOD }, social: true, desc: "A familiar face on the river path becomes a conversation.",
    block: (g) => romanceOf(g).activeId ? "You are already seeing someone." : null,
    run: (g, rng) => meet(g, rng, "venue") }),
  activity({ id: "romance_meet_work", at: ["hospital", "crosswind", "ems4", "rescue"],
    name: "Talk after a shift", hours: MEET_WORK_HOURS, effects: { mood: MEET_WORK_MOOD }, social: true,
    desc: "Get to know someone you keep running into at work.",
    block: (g) => romanceOf(g).activeId ? "You are already seeing someone." : null,
    run: (g, rng) => meet(g, rng, "work") }),
  ...DATE_VENUES.map((venue) => activity({
    id: `romance_date_${venue.id}`,
    at: [venue.place],
    name: `Date at ${venue.name.toLowerCase()}`,
    hours: DATE_HOURS,
    effects: { money: -venue.price },
    social: true,
    desc: `Make time for ${venue.name.toLowerCase()} together. The evening ends offscreen.`,
    block: (g) => hasConnection(g) ? null : "You need someone to meet first.",
    run: (g, rng) => date(g, venue.id, rng),
  })),
  activity({ id: "romance_commit", at: ["home"], name: "Talk about the future", hours: COMMIT_HOURS,
    effects: {}, desc: "Talk through what the next step would mean for both of you.",
    block: (g) => isDating(g) ? null : "You need to go on a first date first.",
    run: (g) => advanceRelationship(g) }),
  activity({ id: "romance_breakup", at: ["home"], name: "End the relationship", hours: BREAKUP_HOURS,
    effects: {}, desc: "Have a difficult conversation and make separate plans.",
    block: (g) => isDating(g) ? null : "You need someone to date first.",
    run: (g) => endRelationship(g, false) }),
  activity({ id: "romance_divorce", at: ["home"], name: "File for divorce", hours: DIVORCE_HOURS,
    effects: {}, desc: "Make the legal and housing arrangements to end a marriage.",
    block: (g) => activeRelationship(g)?.stage === STAGE_MARRIED ? null : "You need to be married first.",
    run: (g) => endRelationship(g, true) }),
  activity({ id: "romance_affair_coworker", at: ["hospital", "crosswind", "ems4", "rescue"],
    name: "Meet a coworker after shift", hours: AFFAIR_HOURS, effects: {},
    desc: "Make a choice that could hurt your relationship and workplace standing. Intimacy fades to black.",
    block: (g) => romanceOf(g).transferred ? "You were transferred away from this unit." :
      isDating(g) ? null : "You need someone to date first.",
    run: (g, rng) => beginAffair(g, rng, false) }),
  activity({ id: "romance_affair_third_party", at: ["bar"], name: "Meet someone unavailable", hours: AFFAIR_HOURS,
    effects: {}, desc: "Become part of someone else's marriage. The private moment fades to black.",
    block: (g) => isDating(g) ? null : "You need someone to date first.",
    run: (g, rng) => beginAffair(g, rng, true) }),
  activity({ id: "romance_crew_coffee", at: ["station", "ems4", "crosswind"], name: "Get coffee with your crew partner",
    hours: CREW_COFFEE_HOURS, effects: { money: -CREW_COFFEE_COST, mood: CREW_COFFEE_MOOD }, social: true,
    desc: "Build trust with the person you rely on when a call gets difficult.",
    run: (g) => updateCrew(g, CREW_SHIFT_GAIN, -ONE) }),
];

const discoveryLine = "A friend asks a careful question about who they saw leaving after shift.";
const affairWhen = (g) => romanceOf(g).secrecy > ZERO && romanceOf(g).rumors >= SCARY_EVENT_THRESHOLD;
const partnerCheatedWhen = (g) => Boolean(activeRelationship(g)?.partnerCheated && !activeRelationship(g)?.discovered);

export const events = [
  E({ id: "romance_friend_tells", t: "A friend tells you", at: ["home", "station", "ems4", "crosswind"],
    c: RUMOR_CHANCE, w: affairWhen,
    l: [discoveryLine], ch: [
      { x: "Tell the truth and apologize", f: { romanceResponse: "confess" } },
      { x: "Deny it", f: { romanceResponse: "deny" } },
    ] }),
  E({ id: "romance_text_seen", t: "A message on the screen", at: ["home", "station", "hospital"],
    c: RUMOR_CHANCE, w: (g) => romanceOf(g).secrecy > ONE && !romanceOf(g).rumors,
    l: ["Your partner sees a message you meant to hide. They ask whether there is something to tell them."],
    ch: [
      { x: "Tell the truth", f: { romanceResponse: "confess" } },
      { x: "Say it means nothing", f: { romanceResponse: "deny" } },
    ] }),
  E({ id: "romance_schedule_slip", t: "The schedule does not add up", at: ["station", "ems4", "crosswind", "hospital"],
    c: RUMOR_CHANCE, w: (g) => romanceOf(g).secrecy > ZERO && romanceOf(g).rumors >= SCARY_EVENT_THRESHOLD,
    l: ["A shift change puts you in the wrong place at the wrong time. Someone you trust notices."],
    ch: [
      { x: "Own what happened", f: { romanceResponse: "confess" } },
      { x: "Stick to the cover story", f: { romanceResponse: "deny" } },
    ] }),
  E({ id: "romance_partner_cheated", t: "A difficult discovery", at: ["home", "station", "hospital"],
    c: RUMOR_CHANCE, w: partnerCheatedWhen,
    l: ["A mutual friend tells you your partner has been seeing someone else. The details are private."],
    ch: [
      { x: "Try to forgive", f: { romanceResponse: "forgive" } },
      { x: "Confront them", f: { romanceResponse: "confront" } },
      { x: "Retaliate and end it", f: { romanceResponse: "retaliate" } },
    ] }),
  E({ id: "romance_hr_complaint", t: "Called into HR", at: ["hospital", "ems4", "crosswind", "rescue"],
    c: RUMOR_CHANCE, w: (g) => romanceOf(g).hrPending,
    l: ["HR says a coworker's spouse complained about the relationship. Your employer's policy is now part of the conversation."],
    ch: [
      { x: "Apologize and accept the process", f: { romanceResponse: "hr_apologize" } },
      { x: "Deny it and refuse to cooperate", f: { romanceResponse: "hr_deny" } },
    ] }),
  E({ id: "romance_spouse_files", t: "A marriage ends", at: ["home", "bar"],
    c: RUMOR_CHANCE, w: (g) => romanceOf(g).spouseFiled,
    l: ["The firefighter's spouse files for divorce. The affair is over, but the fallout is not."],
    ch: [{ x: "End the affair", f: { romanceResponse: "spouse_accept" } }] }),
  E({ id: "romance_pregnancy_scare", t: "A pregnancy scare", at: ["home"],
    c: RUMOR_CHANCE, w: (g) => romanceOf(g).scare,
    l: ["A pregnancy scare has you looking for support and waiting for answers. No details are shown."],
    ch: [{ x: "Make a plan and seek reliable support", f: { romanceResponse: "scare_choice" } }] }),
  E({ id: "romance_crew_friction", t: "A rough shift together", at: ["station", "ems4", "crosswind"],
    c: RUMOR_CHANCE, w: (g) => (romanceOf(g).crew?.friction ?? ZERO) >= CREW_FRICTION_BASE,
    l: ["Small disagreements have started carrying into calls. You and your partner need to reset how you work together."],
    ch: [
      { x: "Talk it through before the next call", e: { mood: CREW_RESET_MOOD }, f: { romanceCrewReset: true } },
      { x: "Keep it strictly professional", e: { mood: CREW_KEEP_MOOD } },
    ] }),
];

function processWeek(g, rng) {
  const state = romanceOf(g);
  if (state.lastRumorWeek === Math.floor((g.life?.day ?? ONE) / WEEK_DAYS)) return g;
  let next = update(g, (old) => ({ ...old, lastRumorWeek: Math.floor((g.life?.day ?? ONE) / WEEK_DAYS) }));
  if (state.rentRelief > ZERO) {
    next = { ...next, money: (next.money ?? ZERO) + state.rentRelief };
    next = withLog(next, `Your partner's share of rent adds $${state.rentRelief} to the household budget.`);
  }
  if (state.secrecy > ZERO && rng() < RUMOR_CHANCE + (currentPolicy(g) === "strict" ? RUMOR_STRICT_BONUS : ZERO)) {
    next = update(next, (old) => ({ ...old, rumors: old.rumors + RUMOR_INCREMENT }));
    const updatedState = romanceOf(next);
    if (currentPolicy(g) === "strict" && updatedState.rumors >= HR_RUMOR_THRESHOLD && state.affair?.coworker) {
      next = update(next, (old) => ({ ...old, hrPending: true }));
    }
    if (state.affair?.married && updatedState.rumors >= SPOUSE_RUMOR_THRESHOLD) {
      next = update(next, (old) => ({ ...old, spouseFiled: true }));
    }
    next = withLog(next, "Rumors about the affair spread through the workplace.");
  }
  return next;
}

export const hooks = {
  hour(g) {
    let next = { ...g };
    if (g.life?.flags?.romanceResponse) next = resolveResponse(next);
    if (g.life?.flags?.romanceCrewReset) {
      const life = copyLife(next);
      const flags = { ...(life.flags || {}) };
      delete flags.romanceCrewReset;
      life.flags = flags;
      next = update({ ...next, life }, (state) => ({
        ...state,
        crew: { ...state.crew, friction: ZERO,
          closeness: clamp(state.crew.closeness + ONE, RELATIONSHIP_MIN, RELATIONSHIP_MAX) },
      }));
    }
    return next;
  },
  day(g, rng = Math.random) {
    let next = { ...g };
    const relationship = activeRelationship(g);
    if (relationship && relationship.stage >= STAGE_STEADY &&
        relationship.closeness < PARTNER_CHEAT_CLOSENESS && !relationship.partnerCheated &&
        rng() < PARTNER_CHEAT_CHANCE) {
      next = update(next, (state) => ({
        ...state,
        relationships: { ...state.relationships,
          [state.activeId]: { ...state.relationships[state.activeId], partnerCheated: true } },
      }));
    }
    return next;
  },
  week(g, rng = Math.random) {
    return processWeek({ ...g }, rng);
  },
  callDone(g, info = {}) {
    const delta = info.correct ? CREW_CALL_GAIN : CREW_CALL_LOSS;
    return update({ ...g }, (state) => ({
      ...state,
      crew: {
        closeness: clamp((state.crew?.closeness ?? ZERO) + delta, RELATIONSHIP_MIN, RELATIONSHIP_MAX),
        friction: clamp((state.crew?.friction ?? ZERO) + (info.correct ? -ONE : ONE), ZERO, FRICTION_MAX),
      },
    }));
  },
  shiftDone(g) {
    return update({ ...g }, (state) => ({
      ...state,
      crew: {
        closeness: clamp((state.crew?.closeness ?? ZERO) + CREW_SHIFT_GAIN, RELATIONSHIP_MIN, RELATIONSHIP_MAX),
        friction: Math.max(ZERO, (state.crew?.friction ?? ZERO) - ONE),
      },
    }));
  },
};

export function crewSynergy(g) {
  const crew = romanceOf(g).crew;
  return clamp(ONE + ((crew?.closeness ?? ZERO) * CREW_CLOSENESS_SCALE) -
    ((crew?.friction ?? ZERO) * CREW_FRICTION_SCALE), CREW_SYNERGY_MIN, CREW_SYNERGY_MAX);
}

export function romanceRepHit(g) {
  const state = romanceOf(g);
  return (state.rumors > ZERO ? SECRET_REP_HIT : ZERO) + (state.hrWarnings > ZERO ? HR_REP_HIT : ZERO);
}

export function status(g) {
  const state = romanceOf(g);
  const chips = [];
  if (state.secrecy > ZERO) chips.push({ label: "Secret to keep", tone: "warn" });
  if (state.rumors > ZERO) chips.push({ label: "Rumors going around", tone: "bad" });
  if (activeRelationship(g) && (g.life?.mood ?? INITIAL_MOOD) < LOW_MOOD) chips.push({ label: "Partner upset", tone: "warn" });
  if (state.recommendationLost) chips.push({ label: "Recommendation withdrawn", tone: "bad" });
  return chips;
}

export function employerPolicy(g) {
  return currentPolicy(g);
}

export default {
  id: "romance",
  locations: {},
  geo: {},
  activities,
  jobs: {},
  events,
  hooks,
  status,
};
