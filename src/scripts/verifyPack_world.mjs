import worldPack, {
  dialogue,
  graphOf,
  history,
  opinionOf,
  placeOpen,
  remember,
  rumorSpread,
  whereIs,
} from "../campaign/content/world.js";

const ZERO = 0; // Initial clock, neutral assertions, and deterministic low roll.
const ONE = 1; // First day and one resident.
const TWO = 2; // Second day and two-sided behavior checks.
const SEVEN = 7; // One complete game week.
const YEAR = 112; // Four 28-day seasons form one year.
const NOON = 12; // Midday test clock.
const WORK_START = 8; // Standard NPC weekday work start.
const EXPECTED_NPCS = 30; // Starting population requested by the content brief.
const FAVOR_OPINION = 5; // Favor weight in the pack's game tuning.
const PLAYER_START_MONEY = 250; // Hand-built verification save cash: no anchor.
const MARA_START_AGE = 30; // Test age for annual progression: no anchor.
const GRACE_START_AGE = 79; // Test age for elder mortality: no anchor.
const MARA_AGED_AGE = 31; // Age after one game year: no anchor.
const RNG_MULTIPLIER = 48271; // Seeded test generator multiplier: no anchor.
const RNG_MODULUS = 2147483647; // Seeded test generator modulus: no anchor.
const RNG_RANGE = 2147483646; // Seeded test generator normalization: no anchor.
const REOPEN_RESERVE = 5000; // Test reserve above the pack's reopening threshold: no anchor.

let passed = ZERO;
let failed = ZERO;
const ok = (condition, label) => {
  if (condition) passed += ONE;
  else failed += ONE;
  console.log(`${condition ? "PASS" : "FAIL"}  ${label}`);
};

const base = (life = {}) => ({
  level: "layperson",
  money: PLAYER_START_MONEY,
  relationships: {},
  life: { day: ONE, hour: NOON, log: [], ...life },
});

function seeded(seed) {
  let state = seed;
  return () => {
    state = (state * RNG_MULTIPLIER) % RNG_MODULUS;
    return (state - ONE) / RNG_RANGE;
  };
}

function npc(world, id) {
  return world.npcs.find((entry) => entry.id === id);
}

const initialized = worldPack.hooks.day(base(), seeded(ZERO));
const initialWorld = initialized.life.world;

ok(initialWorld.npcs.length === EXPECTED_NPCS &&
  initialWorld.npcs.every((person) => person.name && person.age && person.job &&
    person.money && person.needs && person.ambitions.length && person.problem && person.schedule.length),
"Starting registry has life, finances, needs, ambitions, problems, and schedules");
ok(whereIs(initialized, "mara_chen", ONE, WORK_START) === "bakery" &&
  whereIs(initialized, "mara_chen", ONE, ZERO) === "home" &&
  whereIs(initialized, "unknown_npc", ONE, NOON) === "away",
"NPC schedules resolve by weekday and hour, with unknown people safely away");

const placeIds = Object.keys(worldPack.locations);
ok(placeIds.every((id) => worldPack.geo[id]?.district) &&
  worldPack.activities.every((activity) => activity.at.every((id) => placeIds.includes(id))),
"Every added place has geographic data and every activity place exists");
ok(worldPack.activities.every((activity) => activity.block(initialized) === null) &&
  worldPack.activities.every((activity) => placeOpen(initialized, activity.at[ZERO])),
"Open businesses are accessible to their activities");

const originalClock = { ...initialized, life: { ...initialized.life, day: TWO } };
const clockSnapshot = structuredClone(originalClock);
const clockAdvanced = worldPack.hooks.day(originalClock, seeded(ZERO));
ok(JSON.stringify(originalClock) === JSON.stringify(clockSnapshot) &&
  clockAdvanced.life.world.npcs.some((person, index) =>
    person.money.cash !== originalClock.life.world.npcs[index].money.cash ||
    person.mood !== originalClock.life.world.npcs[index].mood ||
    person.needs.hunger !== originalClock.life.world.npcs[index].needs.hunger),
"Daily autonomous simulation changes resident finances, needs, or moods without mutating input");
const noWorldInput = base({ day: SEVEN });
const noWorldSnapshot = structuredClone(noWorldInput);
const oldSaveDay = worldPack.hooks.day(noWorldInput, seeded(ZERO));
const oldSaveWeek = worldPack.hooks.week(noWorldInput, seeded(ZERO));
const weeklyInput = { ...initialized, life: { ...initialized.life, day: SEVEN,
  world: structuredClone(initialWorld) } };
const weeklySnapshot = structuredClone(weeklyInput);
const pureWeek = worldPack.hooks.week(weeklyInput, seeded(ZERO));
ok(oldSaveDay.life.world.npcs.length === EXPECTED_NPCS &&
  oldSaveWeek.life.world.businesses.length > ZERO &&
  JSON.stringify(noWorldInput) === JSON.stringify(noWorldSnapshot) &&
  JSON.stringify(weeklyInput) === JSON.stringify(weeklySnapshot) &&
  pureWeek.life.world.population > ZERO,
"Day and week hooks initialize old saves safely and preserve their inputs");

const ageState = structuredClone(initialWorld);
ageState.npcs = ageState.npcs.map((person) => {
  if (person.id === "mara_chen") {
    return { ...person, age: MARA_START_AGE, lifeStage: { graduated: false, married: false, children: ZERO, retired: false } };
  }
  if (person.id === "grace_wilson") return { ...person, age: GRACE_START_AGE };
  return person;
});
const aged = worldPack.hooks.day(base({ day: YEAR, world: ageState }), seeded(ZERO));
const mature = npc(aged.life.world, "mara_chen");
const memorial = history(aged).map((event) => event.text).join(" ");
ok(mature.age === MARA_AGED_AGE && mature.lifeStage.graduated && mature.lifeStage.married &&
  mature.lifeStage.children > ZERO && mature.job !== "bakery owner",
"Annual life events include aging, graduation, marriage, children, and career changes");
ok(!npc(aged.life.world, "grace_wilson").alive && /funeral/.test(memorial) && /memorial/.test(memorial) &&
  aged.life.log.some((line) => /funeral/.test(line.text)),
"Elder death creates a funeral event, player log line, and memorial history entry");

const weekly = worldPack.hooks.week(base({ day: SEVEN }), seeded(ZERO));
ok(weekly.life.world.npcs.length === EXPECTED_NPCS + ONE &&
  weekly.life.world.npcs.some((person) => person.id === "rowan_lee") &&
  weekly.life.world.npcs.some((person) => !person.resident),
"Weekly population simulation records a new arrival and a resident moving away");
const firstBusiness = weekly.life.world.businesses[ZERO];
ok(firstBusiness.owner === "mara_chen" && firstBusiness.reserve < initialWorld.businesses[ZERO].reserve &&
  Number.isFinite(firstBusiness.health) &&
  typeof placeOpen(weekly, firstBusiness.placeId) === "boolean",
"Businesses track owners and weekly financial health");

const closingState = structuredClone(weekly.life.world);
closingState.businesses[ZERO] = { ...closingState.businesses[ZERO], open: true, health: ZERO, reserve: ZERO };
const closed = worldPack.hooks.week(base({ day: SEVEN, world: closingState }), seeded(ZERO));
const closedBusiness = closed.life.world.businesses[ZERO];
ok(!placeOpen(closed, closedBusiness.placeId) &&
  worldPack.activities.find((activity) => activity.at[ZERO] === closedBusiness.placeId).block(closed) !== null &&
  history(closed).some((event) => /closed/.test(event.text)),
"A failing business closes, blocks its place, and enters town history");
const reopeningState = structuredClone(closed.life.world);
reopeningState.businesses[ZERO] = { ...reopeningState.businesses[ZERO], open: false, health: ZERO,
  reserve: REOPEN_RESERVE };
const reopened = worldPack.hooks.week(base({ day: SEVEN, world: reopeningState }), seeded(ZERO));
ok(placeOpen(reopened, closedBusiness.placeId) &&
  history(reopened).some((event) => /reopened/.test(event.text)),
"A closed business can reopen when its reserve and owner finances recover");

let remembered = remember(initialized, "mara_chen", { type: "favor" });
const opinionAfterFavor = opinionOf(remembered, "mara_chen");
const promise = remember(remembered, "mara_chen", {
  type: "promise",
  day: ONE,
  deadline: ONE,
});
const pendingPromise = remember(initialized, "mara_chen", {
  type: "promise",
  day: ONE,
  deadline: YEAR,
});
const overdue = worldPack.hooks.day(base({ day: TWO, world: promise.life.world }), seeded(ZERO));
const unbroken = worldPack.hooks.day(base({ day: TWO, world: pendingPromise.life.world }), seeded(ZERO));
ok(opinionAfterFavor === FAVOR_OPINION &&
  opinionOf(overdue, "mara_chen") < opinionOf(promise, "mara_chen") &&
  npc(overdue.life.world, "mara_chen").memories.some((entry) => entry.broken),
"Favors improve opinion and missed promise deadlines reduce it");
ok(npc(unbroken.life.world, "mara_chen").memories.every((entry) => !entry.broken) &&
  opinionOf(unbroken, "mara_chen") >= opinionOf(initialized, "mara_chen"),
"A promise before its deadline remains intact and does not penalize opinion");

const ties = graphOf(initialized);
const gossip = rumorSpread(initialized, "mara_chen", "the bakery will host a food drive", seeded(ZERO));
const gossipOpinion = opinionOf(gossip, "tess_harper");
ok(ties.some((edge) => edge.from === "mara_chen" || edge.to === "mara_chen") &&
  graphOf(gossip).length === ties.length && gossipOpinion > opinionOf(initialized, "tess_harper"),
"Relationship ties propagate decaying gossip into a resident's opinion");
ok(graphOf(initialized) !== initialWorld.graph && graphOf(initialized).every((edge) => edge.type && edge.strength > ZERO) &&
  opinionOf(initialized, "not_registered") === ZERO,
"The exported relationship graph is a safe copy and unknown opinions are neutral");

const illState = structuredClone(initialWorld);
illState.npcs = illState.npcs.map((person) => person.id === "mara_chen"
  ? { ...person, needs: { ...person.needs, illness: true } }
  : person);
const illGame = base({ world: illState });
const dialogueLine = dialogue(illGame, "mara_chen", seeded(ZERO));
const healthyState = structuredClone(initialWorld);
healthyState.npcs = healthyState.npcs.map((person) => person.id === "grace_wilson"
  ? { ...person, needs: { ...person.needs, illness: false } }
  : person);
ok(dialogueLine.includes("under the weather") &&
  dialogue(illGame, "mara_chen", seeded(ZERO)) === dialogueLine,
"Circumstance-based dialogue is deterministic with a seeded random source");
ok(dialogue(illGame, "unlisted_npc", seeded(ZERO)).includes("do not recognize") &&
  dialogue(base({ world: healthyState }), "grace_wilson", seeded(ZERO)).includes("retirement"),
"Dialogue has a safe unknown-person response and uses personal ambitions");

const visited = worldPack.activities.find((activity) => activity.id === "visit_bakery")
  .run(initialized, seeded(ZERO));
ok(visited.life.world.playerVisits.bakery === ONE &&
  visited.life.world.npcs.some((person) => person.memories.some((memory) => memory.type === "conversation")) &&
  visited.life.log.length > initialized.life.log.length,
"Business visits update player familiarity, NPC memory, and the player log");
ok(history(aged).length > ZERO && history(initialized).length === ZERO &&
  history(aged).every((event) => Number.isInteger(event.day) && event.text),
"Town history returns persistent event copies with day and text");

const playerText = [
  ...Object.values(worldPack.locations).flatMap((place) => [place.name, place.blurb]),
  ...worldPack.activities.flatMap((activity) => [activity.name, activity.desc]),
  ...worldPack.status(initialized).map((chip) => chip.label),
  ...aged.life.log.map((line) => line.text),
  ...history(aged).map((event) => event.text),
  dialogueLine,
];
ok(playerText.every((text) => !/[\u2013\u2014]/u.test(text)), // no anchor: these are Unicode dash code points.
"Player-facing copy contains no en or em dashes");

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? ONE : ZERO);
