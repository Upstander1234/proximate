import pack, { generators } from "../campaign/content/surprises.js";

const ZERO = 0; // Empty counts and the baseline values in the hand-built game state.
const ONE = 1; // One calendar day and one week step.
const START_DAY = 1; // The simulation's first calendar day.
const START_HOUR = 12; // Midday for follow-up activity checks.
const RANDOM_SEED = 1; // Seed for the deterministic Park-Miller generator.
const LOSING_LAWSUIT_SEED = 4; // Seed whose first draw passes the event roll and second draw loses.
const RANDOM_MODULUS = 2147483647; // Park-Miller modulus.
const RANDOM_MULTIPLIER = 16807; // Park-Miller multiplier.
const EVENT_ROLL_ACCEPTED = 0.0025; // No anchor: matches the content pack's uncommon-event probability.
const INHERITANCE_AMOUNT = 2400; // No anchor: expected modest estate payment.
const OFFER_PAY = 180; // No anchor: expected part-time weekly pay.
const CARE_COST = 45; // No anchor: expected weekly care expense.
const SCHOLARSHIP_AMOUNT = 900; // No anchor: expected local grant.
const WINDFALL_AMOUNT = 550; // No anchor: expected financial windfall.
const LAWSUIT_WIN_AMOUNT = 1200; // No anchor: expected award.
const LAWSUIT_LOSS_AMOUNT = 700; // No anchor: expected court costs.
const POSSESSION_COST = 160; // No anchor: expected replacement cost.
const STARTING_MONEY = 250; // Starting money copied from verifyLifeLoop.mjs.
const STARTING_STANDING = ZERO; // Starting reputation for isolated outcome assertions.

let passed = ZERO;
let failed = ZERO;
const textLog = [];

function ok(condition, message) {
  if (condition) {
    passed += ONE;
    console.log(`PASS  ${message}`);
  } else {
    failed += ONE;
    console.log(`FAIL  ${message}`);
  }
}

function same(left, right) {
  return JSON.stringify(left) === JSON.stringify(right);
}

function seeded(seed) {
  let state = seed;
  return () => {
    state = (state * RANDOM_MULTIPLIER) % RANDOM_MODULUS;
    return (state - ONE) / (RANDOM_MODULUS - ONE);
  };
}

function base() {
  return {
    level: "layperson",
    fatigue: 10, // Copied from verifyLifeLoop.mjs.
    money: STARTING_MONEY,
    reputation: STARTING_STANDING,
    morale: 50, // Copied from verifyLifeLoop.mjs.
    fitness: 10, // Copied from verifyLifeLoop.mjs.
    knowledge: 10, // Copied from verifyLifeLoop.mjs.
    confidence: 10, // Copied from verifyLifeLoop.mjs.
    ambition: 10, // Copied from verifyLifeLoop.mjs.
    life: {
      day: START_DAY,
      hour: START_HOUR,
      location: "home",
      jobs: ["patrol"],
      certs: ["firstaid"],
      flags: {},
      log: [],
    },
    relationships: {},
  };
}

function start(id, seed = RANDOM_SEED) {
  const game = base();
  if (id === "layoff") game.life.jobs.push("fleetPorter");
  if (id === "lawsuit") {
    game.life.surprises = {
      generated: ["accusation"],
      pending: null,
      history: [{ id: "accusation", outcome: "defended" }],
      evidence: true,
      jobOffer: null,
      obligations: [],
    };
  }
  return generators[id](game, seeded(seed));
}

function activity(id) {
  return pack.activities.find((entry) => entry.id === id);
}

function resolve(id, game) {
  const entry = activity(id);
  if (!entry || entry.block(game)) throw new Error(`Activity ${id} is not available`);
  const before = structuredClone(game);
  const result = entry.run(game, seeded(RANDOM_SEED));
  if (!same(game, before)) throw new Error(`Activity ${id} mutated its input`);
  textLog.push(...(result.life?.log || []).map((line) => line.text));
  return result;
}

function generated(id, game = base()) {
  const result = generators[id](game, seeded(RANDOM_SEED));
  textLog.push(...(result.life?.log || []).map((line) => line.text));
  return result;
}

function report(name, run) {
  try {
    run();
    ok(true, name);
  } catch (error) {
    ok(false, `${name}: ${error.message}`);
  }
}

report("inheritance accepts funds or declines them", () => {
  const event = start("inheritance");
  const accepted = resolve("surprises_inheritance_accept", event);
  const declined = resolve("surprises_inheritance_decline", event);
  if (accepted.money !== STARTING_MONEY + INHERITANCE_AMOUNT || declined.money !== STARTING_MONEY
    || declined.relationships.family.friendship <= ZERO) {
    throw new Error("accept and decline outcomes were not distinct");
  }
});

report("layoff removes paid work and offers a review path", () => {
  const event = start("layoff");
  const reviewed = resolve("surprises_layoff_appeal", event);
  const movedOn = resolve("surprises_layoff_move_on", event);
  if (reviewed.life.jobs.includes("fleetPorter") || movedOn.life.jobs.includes("fleetPorter")
    || !reviewed.life.jobs.includes("patrol") || !movedOn.life.jobs.includes("patrol")
    || reviewed.reputation >= STARTING_STANDING || movedOn.reputation !== STARTING_STANDING) {
    throw new Error("layoff consequences did not match the choice");
  }
});

report("wrong accusation has evidence, defense, and ignore paths", () => {
  const event = start("accusation");
  const evidence = resolve("surprises_accusation_evidence", event);
  const defended = resolve("surprises_accusation_defend", evidence);
  const ignored = resolve("surprises_accusation_ignore", event);
  if (!evidence.life.surprises.evidence || defended.reputation <= STARTING_STANDING
    || ignored.reputation >= STARTING_STANDING) {
    throw new Error("evidence or defense consequences were missing");
  }
});

report("lawsuit can be won or lost and changes money and standing", () => {
  const win = start("lawsuit", RANDOM_SEED);
  const loss = start("lawsuit", LOSING_LAWSUIT_SEED);
  const winner = resolve("surprises_lawsuit_attend", win);
  const loser = resolve("surprises_lawsuit_attend", loss);
  if (winner.life.surprises.history.at(-ONE).outcome !== "won"
    || loser.life.surprises.history.at(-ONE).outcome !== "lost"
    || winner.money !== STARTING_MONEY + LAWSUIT_WIN_AMOUNT
    || loser.money !== STARTING_MONEY - LAWSUIT_LOSS_AMOUNT
    || winner.reputation <= loser.reputation) {
    throw new Error("lawsuit outcomes were not both reachable");
  }
});

report("job offer can be accepted for weekly pay or declined", () => {
  const event = start("jobOffer");
  const accepted = resolve("surprises_job_offer_accept", event);
  const declined = resolve("surprises_job_offer_decline", event);
  const paid = pack.hooks.week(accepted);
  if (paid.money !== STARTING_MONEY + OFFER_PAY || !paid.life.surprises.jobOffer
    || declined.life.surprises.jobOffer || declined.reputation <= STARTING_STANDING) {
    throw new Error("job offer follow-up or weekly pay failed");
  }
});

report("moving friend can stay close or drift apart", () => {
  const event = start("friendMoving");
  const close = resolve("surprises_friend_keep_in_touch", event);
  const distant = resolve("surprises_friend_drift", event);
  if (close.relationships.friend.friendship <= ZERO || distant.relationships.friend.friendship >= ZERO) {
    throw new Error("friendship did not change in both directions");
  }
});

report("family illness supports a visit or keeping existing commitments", () => {
  const event = start("familyIllness");
  const visited = resolve("surprises_family_visit", event);
  const unavailable = resolve("surprises_family_keep_schedule", event);
  if (visited.relationships.family.friendship <= ZERO || unavailable.relationships.family.friendship >= ZERO) {
    throw new Error("family relationship did not reflect the choice");
  }
});

report("care responsibility creates a recurring read obligation or can be declined", () => {
  const event = start("careResponsibility");
  const accepted = resolve("surprises_care_accept", event);
  const declined = resolve("surprises_care_decline", event);
  const afterWeek = pack.hooks.week(accepted);
  if (afterWeek.money !== STARTING_MONEY - CARE_COST
    || !pack.status(accepted).some((chip) => chip.label === "Family care obligation")
    || declined.life.surprises.obligations.length) {
    throw new Error("care obligation was not stored, read, and applied");
  }
});

report("lost possession can be replaced at a cost or worked around", () => {
  const event = start("lostPossession");
  const replaced = resolve("surprises_possession_replace", event);
  const adapted = resolve("surprises_possession_adapt", event);
  if (replaced.money !== STARTING_MONEY - POSSESSION_COST || adapted.relationships.crew.friendship <= ZERO) {
    throw new Error("possession outcomes were not distinct");
  }
});

report("scholarship can be accepted or declined", () => {
  const event = start("scholarship");
  const accepted = resolve("surprises_scholarship_accept", event);
  const declined = resolve("surprises_scholarship_decline", event);
  if (accepted.money !== STARTING_MONEY + SCHOLARSHIP_AMOUNT || declined.money !== STARTING_MONEY
    || declined.reputation <= STARTING_STANDING) {
    throw new Error("scholarship outcomes were not distinct");
  }
});

report("prestigious selection improves standing with either response", () => {
  const event = start("prestigiousSelection");
  const accepted = resolve("surprises_selection_accept", event);
  const declined = resolve("surprises_selection_decline", event);
  if (accepted.reputation <= declined.reputation || declined.reputation <= STARTING_STANDING) {
    throw new Error("selection response did not affect standing");
  }
});

report("local fame can be engaged or kept private", () => {
  const event = start("localFame");
  const engaged = resolve("surprises_fame_speak", event);
  const privateChoice = resolve("surprises_fame_privacy", event);
  if (engaged.reputation <= STARTING_STANDING || engaged.relationships.neighbors.friendship <= ZERO
    || privateChoice.relationships.reporter.friendship <= ZERO) {
    throw new Error("local recognition outcomes were not distinct");
  }
});

report("windfall can be saved or shared", () => {
  const event = start("windfall");
  const saved = resolve("surprises_windfall_save", event);
  const shared = resolve("surprises_windfall_share", event);
  if (saved.money !== STARTING_MONEY + WINDFALL_AMOUNT
    || shared.money <= STARTING_MONEY || shared.money >= saved.money
    || shared.relationships.family.friendship <= ZERO) {
    throw new Error("windfall choices did not affect money and relationships");
  }
});

report("simultaneous family and EMS obligations force a tradeoff", () => {
  const event = start("competingObligations");
  const familyChoice = activity("surprises_obligation_family");
  const shiftChoice = activity("surprises_obligation_shift");
  const unrelated = activity("surprises_inheritance_accept");
  if (familyChoice.block(event) || shiftChoice.block(event) || !unrelated.block(event)) {
    throw new Error("the pending conflict did not limit choices to its forced choice");
  }
  const family = resolve(familyChoice.id, event);
  const shift = resolve(shiftChoice.id, event);
  if (family.reputation >= shift.reputation
    || family.relationships.family.friendship <= shift.relationships.family.friendship) {
    throw new Error("the two obligations had no meaningful tradeoff");
  }
});

report("all event generators enforce eligibility and use seeded randomness", () => {
  const ids = Object.keys(generators);
  if (ids.length !== Object.keys({
    inheritance: true, layoff: true, accusation: true, lawsuit: true, jobOffer: true,
    friendMoving: true, familyIllness: true, careResponsibility: true, lostPossession: true,
    scholarship: true, prestigiousSelection: true, localFame: true, windfall: true,
    competingObligations: true,
  }).length) throw new Error("an event generator is missing");
  const noJob = base();
  noJob.life.jobs = [];
  if (generators.layoff(noJob, seeded(RANDOM_SEED)) !== noJob) {
    throw new Error("layoff generated without a job");
  }
  const noDefense = base();
  if (generators.lawsuit(noDefense, seeded(RANDOM_SEED)) !== noDefense) {
    throw new Error("lawsuit generated without a defended accusation");
  }
  const event = generated("inheritance");
  if (event.life.surprises.pending?.id !== "inheritance"
    || generators.inheritance(event, seeded(RANDOM_SEED)) !== event) {
    throw new Error("pending events were duplicated or not generated");
  }
  const failedRoll = generators.inheritance(base(), () => EVENT_ROLL_ACCEPTED);
  if (failedRoll.life.surprises) throw new Error("event probability threshold was not enforced");
});

report("hooks and activity blocks are pure and tolerate missing pack state", () => {
  const game = base();
  const hooks = [
    () => pack.hooks.hour(game, seeded(RANDOM_SEED)),
    () => pack.hooks.day(game, () => ONE),
    () => pack.hooks.week(game, seeded(RANDOM_SEED)),
    () => pack.hooks.callDone(game, {}, seeded(RANDOM_SEED)),
    () => pack.hooks.shiftDone(game, "patrol", seeded(RANDOM_SEED)),
  ];
  for (const hook of hooks) {
    const before = structuredClone(game);
    hook();
    if (!same(game, before)) throw new Error("a hook mutated its input");
  }
  for (const entry of pack.activities) {
    const before = structuredClone(game);
    entry.block(game);
    if (!same(game, before)) throw new Error(`${entry.id} block mutated its input`);
  }
  const generatedOnOldSave = pack.hooks.day(game, seeded(RANDOM_SEED));
  if (!generatedOnOldSave.life.surprises?.pending) throw new Error("missing surprises state was not initialized");
  const untouchedOldSave = base();
  pack.hooks.day(untouchedOldSave, () => ONE);
  if (untouchedOldSave.life.surprises) throw new Error("old save was mutated");
});

report("activities use existing places and new places provide map coordinates", () => {
  const knownPlaces = new Set([
    "home", "station", "library", "gym", "diner", "park", "arena", "dispatch", "hospital",
    "crosswind", "ems4", "lecture", "college", "rescue", "thrift", "mall", "coffee",
    "grocery", "bar", "dealership", "bikeshop",
  ]);
  if (pack.activities.some((entry) => entry.at.some((place) => !knownPlaces.has(place)))) {
    throw new Error("an activity references an unknown place");
  }
  if (Object.keys(pack.locations).some((place) => !pack.geo[place])) {
    throw new Error("a new place has no geo entry");
  }
});

report("player-facing strings contain no em or en dashes", () => {
  const generatedText = Object.keys(generators).flatMap((id) =>
    start(id).life.log.map((line) => line.text));
  const strings = [
    ...pack.activities.flatMap((entry) => [entry.name, entry.desc]),
    ...pack.status(base()).map((chip) => chip.label),
    ...textLog,
    ...generatedText,
  ];
  if (strings.some((text) => /[\u2013\u2014]/u.test(text))) {
    throw new Error("found an em dash or en dash in player text");
  }
});

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? ONE : ZERO);
