import assert from "node:assert/strict";
import pack, {
  completeGoal,
  confidenceChance,
  confidenceCheck,
  defineGoal,
  eventConsequence,
  habit,
  initialize,
  trait,
  day,
  identityOf,
} from "../campaign/content/identity.js";

const ZERO = 0; // no anchor.
const ONE = 1; // no anchor.
const TWO = 2; // no anchor.
const THREE = 3; // no anchor.
const FIVE = 5; // no anchor.
const TEN = 10; // no anchor.
const TWENTY = 20; // no anchor.
const FIFTY = 50; // no anchor.
const SIXTY = 60; // no anchor.
const EIGHTY = 80; // no anchor.
const NINETY = 90; // no anchor.
const HUNDRED = 100; // no anchor.
const DAY_TWO = 2; // Second in-game day for habit decay.
const SEED_SCALE = 1000; // no anchor.
const SEED_STEP = 37; // no anchor.
const SEED_OFFSET = 17; // no anchor.
const CONFIDENCE_SEED = 13; // no anchor.

let passed = ZERO;
let failed = ZERO;

function check(name, run) {
  try {
    run();
    passed += ONE;
    console.log(`PASS  ${name}`);
  } catch (error) {
    failed += ONE;
    console.log(`FAIL  ${name}: ${error.message}`);
  }
}

function seeded(seed) {
  let state = seed;
  return () => {
    state = (state * SEED_STEP + SEED_OFFSET) % SEED_SCALE;
    return state / SEED_SCALE;
  };
}

function base(overrides = {}) {
  return {
    level: "layperson",
    fatigue: TEN,
    money: 250, // no anchor.
    reputation: ZERO,
    confidence: TEN,
    knowledge: TEN,
    life: { day: ONE, hour: TEN, location: "home", mood: FIFTY, log: [] },
    ...overrides,
  };
}

function withTraits(values = {}) {
  return {
    ...base(),
    life: {
      ...base().life,
      identity: {
        traits: {
          introversion: FIFTY,
          conscientiousness: FIFTY,
          impulsiveness: FIFTY,
          agreeableness: FIFTY,
          neuroticism: FIFTY,
          ...values,
        },
      },
    },
  };
}

function activity(id) {
  const found = pack.activities.find((entry) => entry.id === id);
  assert.ok(found, `missing activity ${id}`);
  return found;
}

function runActivity(g, id, seed = ONE) {
  return activity(id).run(g, seeded(seed));
}

check("chosen and rolled personality traits", () => {
  const selected = initialize(base(), seeded(ONE), { conscientiousness: EIGHTY });
  const rolledA = initialize(base(), seeded(TWO));
  const rolledB = initialize(base(), seeded(TWO));
  assert.equal(trait(selected, "conscientiousness"), EIGHTY);
  assert.ok(trait(rolledA, "introversion") >= 25 && trait(rolledA, "introversion") < 75); // no anchor.
  assert.deepEqual(rolledA.life.identity.traits, rolledB.life.identity.traits);
  assert.equal(trait(base(), "neuroticism"), FIFTY);
});

check("personality changes activity outcomes and event odds", () => {
  const studious = runActivity(withTraits({ conscientiousness: HUNDRED }), "identityStudy");
  const careless = runActivity(withTraits({ conscientiousness: ZERO }), "identityStudy");
  assert.ok(studious.knowledge > careless.knowledge);

  const outgoing = runActivity(withTraits({ introversion: ZERO }), "identitySocialize");
  const reserved = runActivity(withTraits({ introversion: HUNDRED }), "identitySocialize");
  assert.ok(outgoing.life.mood > reserved.life.mood);

  const impulsiveLead = runActivity(withTraits({ impulsiveness: HUNDRED }), "identityLead");
  const deliberateLead = runActivity(withTraits({ impulsiveness: ZERO }), "identityLead");
  assert.ok(deliberateLead.confidence > impulsiveLead.confidence);

  const agreeable = runActivity(withTraits({ agreeableness: HUNDRED }), "identityMentor");
  const disagreeable = runActivity(withTraits({ agreeableness: ZERO }), "identityMentor");
  assert.ok(agreeable.confidence > disagreeable.confidence);

  const calm = runActivity(withTraits({ neuroticism: ZERO }), "identityInterview");
  const anxious = runActivity(withTraits({ neuroticism: HUNDRED }), "identityInterview");
  assert.ok(calm.confidence > anxious.confidence);

  for (const id of ["introversion", "conscientiousness", "impulsiveness", "agreeableness", "neuroticism"]) {
    const event = pack.events.find((entry) => entry.id === `identity_reflection_${id}`);
    assert.ok(event);
    const high = withTraits({ [id]: HUNDRED });
    const low = withTraits({ [id]: ZERO });
    assert.notEqual(event.when(high), event.when(low), `${id} must affect event eligibility`);
  }
});

check("value decisions create satisfaction or guilt and regrets", () => {
  const aligned = runActivity(base(), "identityHonest");
  const violation = runActivity(base(), "identityTakeCredit");
  assert.ok(aligned.life.identity.values.honesty > violation.life.identity.values.honesty);
  assert.ok(aligned.life.identity.satisfaction > violation.life.identity.satisfaction);
  assert.ok(violation.life.identity.guilt > aligned.life.identity.guilt);
  assert.equal(aligned.life.identity.regrets.length, ZERO);
  assert.match(violation.life.identity.regrets[ZERO].text, /credit/);

  const ambitious = runActivity(base(), "identityPursueGoal");
  const neglectful = runActivity(base(), "identityNeglectGoal");
  assert.ok(ambitious.life.identity.values.ambition > neglectful.life.identity.values.ambition);
  const loyal = runActivity(base(), "identityKeepPromise");
  const disloyal = runActivity(base(), "identityBreakPromise");
  assert.ok(loyal.life.identity.values.loyalty > disloyal.life.identity.values.loyalty);
  const generous = runActivity(base(), "identityGiveTime");
  const withholding = runActivity(base(), "identityWithholdHelp");
  assert.ok(generous.life.identity.values.altruism > withholding.life.identity.values.altruism);
});

check("repetition forms strong habits that shape later outcomes", () => {
  let repeated = runActivity(base(), "identityStudy");
  repeated = runActivity(repeated, "identityStudy");
  const unpracticed = runActivity(base(), "identityStudy");
  assert.ok(habit(repeated, "study") > habit(unpracticed, "study"));
  assert.ok(repeated.knowledge > unpracticed.knowledge);

  const decayed = pack.hooks.day({
    ...repeated,
    life: { ...repeated.life, day: DAY_TWO },
  });
  assert.ok(habit(decayed, "study") < habit(repeated, "study"));
  assert.ok(habit(decayed, "study") > ZERO);
});

check("bad calls and events create fears that affect later choices", () => {
  const safe = pack.hooks.callDone(base(), { correct: true, died: false });
  let shaken = pack.hooks.callDone(base(), { correct: false, died: false });
  assert.equal(shaken.life.identity.fears.call_scene.level, TWENTY);
  assert.equal(activity("identityRideAlong").block(safe), null);
  assert.equal(activity("identityRideAlong").block(shaken), null);
  shaken = pack.hooks.callDone(shaken, { correct: false, died: false });
  shaken = pack.hooks.callDone(shaken, { correct: false, died: false });
  assert.ok(activity("identityRideAlong").block(shaken));

  const eventFear = eventConsequence(base(), "identity_call_memory");
  assert.ok(eventFear.life.identity.fears.call_scene.level > ZERO);
  const recovered = runActivity(shaken, "identityProcessIncident");
  assert.ok(recovered.life.identity.fears.call_scene.level < shaken.life.identity.fears.call_scene.level);

  const memoryEvent = pack.events.find((event) => event.id === "identity_call_memory");
  assert.ok(memoryEvent.when(shaken));
  const supportChoice = memoryEvent.choices[ZERO].flags;
  const avoidChoice = memoryEvent.choices[ONE].flags;
  const withSupport = pack.hooks.day({
    ...shaken,
    life: { ...shaken.life, flags: supportChoice },
  });
  const withAvoidance = pack.hooks.day({
    ...shaken,
    life: { ...shaken.life, flags: avoidChoice },
  });
  assert.ok(withSupport.life.identity.fears.call_scene.level < withAvoidance.life.identity.fears.call_scene.level);
});

check("life satisfaction, regrets, and personal goals are independent of wealth", () => {
  const modest = runActivity(base({ money: ZERO }), "identityTakeCredit");
  const wealthy = runActivity(base({ money: HUNDRED }), "identityTakeCredit");
  assert.equal(modest.life.identity.satisfaction, wealthy.life.identity.satisfaction);
  assert.equal(modest.life.identity.regrets[ZERO].text, wealthy.life.identity.regrets[ZERO].text);

  let g = defineGoal(base(), "Finish EMT coursework");
  assert.equal(g.life.identity.goals.length, ONE);
  const satisfactionBefore = g.life.identity.satisfaction;
  g = completeGoal(g, g.life.identity.goals[ZERO].id);
  assert.ok(g.life.identity.goals[ZERO].completed);
  assert.ok(g.life.identity.satisfaction > satisfactionBefore);
  assert.ok(pack.status(g).some((chip) => chip.label.includes("Life satisfaction")));

  const regret = runActivity(base(), "identityBreakPromise");
  assert.ok(pack.status(regret).some((chip) => chip.label.includes("Regret:")));
});

check("confidence changes interview, speaking, and leadership outcomes", () => {
  const low = base({ confidence: ZERO });
  const high = base({ confidence: HUNDRED });
  for (const context of ["interview", "speaking", "leadership"]) {
    assert.ok(confidenceChance(high, context) > confidenceChance(low, context));
    assert.equal(confidenceCheck(low, context, seeded(CONFIDENCE_SEED)), false);
    assert.equal(confidenceCheck(high, context, seeded(CONFIDENCE_SEED)), true);
  }
  assert.ok(runActivity(high, "identityInterview").confidence > high.confidence);
  assert.ok(runActivity(high, "identityPublicSpeaking").confidence > high.confidence);
  assert.ok(runActivity(high, "identityLead").confidence > high.confidence);
});

check("every activity uses an existing place and every new place has geo", () => {
  const places = new Set([
    "home", "station", "library", "gym", "diner", "park", "arena", "dispatch", "hospital",
    "crosswind", "ems4", "lecture", "college", "rescue", "thrift", "mall", "coffee", "grocery",
    "bar", "dealership", "bikeshop", "courthouse",
  ]);
  for (const entry of pack.activities) {
    for (const place of entry.at) assert.ok(places.has(place), `${entry.id} uses unknown place ${place}`);
  }
  assert.ok(Object.keys(pack.locations).every((place) => Object.hasOwn(pack.geo, place)));
});

check("hooks preserve input and tolerate saves without identity state", () => {
  const hookCases = [
    ["hour", (g) => pack.hooks.hour(g, seeded(ONE))],
    ["day", (g) => pack.hooks.day(g, seeded(ONE))],
    ["week", (g) => pack.hooks.week(g, seeded(ONE))],
    ["callDone", (g) => pack.hooks.callDone(g, { correct: false, died: false }, seeded(ONE))],
    ["shiftDone", (g) => pack.hooks.shiftDone(g, "patrol", seeded(ONE))],
  ];
  for (const [name, invoke] of hookCases) {
    const g = base();
    const before = structuredClone(g);
    assert.doesNotThrow(() => invoke(g), `${name} should handle missing identity state`);
    assert.deepEqual(g, before, `${name} must not mutate its input`);
  }
});

check("player facing pack text has no em or en dashes", () => {
  const strings = [];
  const collect = (value) => {
    if (typeof value === "string") strings.push(value);
    else if (Array.isArray(value)) value.forEach(collect);
    else if (value && typeof value === "object") Object.values(value).forEach(collect);
  };
  collect(pack.activities.map(({ name, desc }) => [name, desc]));
  collect(pack.locations);
  collect(pack.events.map((event) => [event.title, event.lines, event.choices]));
  collect(pack.status(base()));
  assert.ok(strings.every((text) => !/[\u2013\u2014]/u.test(text))); // no anchor.
});

check("reflection event choices change guilt and satisfaction via day hook", () => {
  const traits = ["introversion", "conscientiousness", "impulsiveness", "agreeableness", "neuroticism"];
  for (const id of traits) {
    const event = pack.events.find((entry) => entry.id === `identity_reflection_${id}`);
    assert.ok(event, `missing event ${id}`);
    const highTrait = id === "impulsiveness" ? ZERO : HUNDRED;
    const g = withTraits({ [id]: highTrait });
    g.life.identity.guilt = TEN;
    const beforeIdentity = identityOf(g);
    assert.ok(event.when(g), `${id} event should be available with high trait`);

    const choiceReflect = event.choices[0];
    const choiceDefer = event.choices[1];

    const gReflect = { ...g, life: { ...g.life, flags: choiceReflect.flags } };
    const afterReflect = pack.hooks.day(gReflect);
    assert.ok(afterReflect.life.identity.guilt < beforeIdentity.guilt, `${id} reflect should reduce guilt`);
    assert.ok(afterReflect.life.identity.satisfaction > beforeIdentity.satisfaction, `${id} reflect should increase satisfaction`);

    const gDefer = { ...g, life: { ...g.life, flags: choiceDefer.flags } };
    const afterDefer = pack.hooks.day(gDefer);
    assert.ok(afterDefer.life.identity.guilt > beforeIdentity.guilt, `${id} defer should increase guilt`);
    assert.ok(afterDefer.life.identity.satisfaction < beforeIdentity.satisfaction, `${id} defer should decrease satisfaction`);

    const lowTrait = id === "impulsiveness" ? HUNDRED : ZERO;
    const gLow = withTraits({ [id]: lowTrait });
    assert.ok(!event.when(gLow), `${id} event should not be available with low trait`);
  }
});

check("call_memory event choices change fear and satisfaction via day hook", () => {
  const event = pack.events.find((entry) => entry.id === "identity_call_memory");
  assert.ok(event);

  let shaken = pack.hooks.callDone(base(), { correct: false, died: false });
  shaken = pack.hooks.callDone(shaken, { correct: false, died: false });
  shaken = pack.hooks.callDone(shaken, { correct: false, died: false });
  assert.ok(event.when(shaken), "call_memory should be available with high fear");

  const choiceSupport = event.choices[0];
  const choiceAvoid = event.choices[1];

  const gSupport = { ...shaken, life: { ...shaken.life, flags: choiceSupport.flags } };
  const afterSupport = pack.hooks.day(gSupport);
  assert.ok(afterSupport.life.identity.fears.call_scene.level < shaken.life.identity.fears.call_scene.level, "support should reduce fear");
  assert.ok(afterSupport.life.identity.satisfaction > shaken.life.identity.satisfaction, "support should increase satisfaction");

  const gAvoid = { ...shaken, life: { ...shaken.life, flags: choiceAvoid.flags } };
  const afterAvoid = pack.hooks.day(gAvoid);
  assert.ok(afterAvoid.life.identity.fears.call_scene.level > shaken.life.identity.fears.call_scene.level, "avoid should increase fear");
  assert.ok(afterAvoid.life.identity.satisfaction < shaken.life.identity.satisfaction, "avoid should decrease satisfaction");

  const gCalm = base();
  assert.ok(!event.when(gCalm), "call_memory should not be available with no fear");
});

console.log(`${passed} passed, ${failed} failed`);
if (failed) process.exitCode = ONE;
