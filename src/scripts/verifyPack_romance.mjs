import { isDeepStrictEqual } from "node:util";
import romance, {
  DATE_VENUES,
  activities,
  crewSynergy,
  events,
  hooks,
  romanceRepHit,
  status,
} from "../campaign/content/romance.js";

let passed = 0;
let failed = 0;
const check = (condition, name) => {
  if (condition) passed += 1;
  else failed += 1;
  console.log(`${condition ? "PASS" : "FAIL"}  ${name}`);
};

const base = (overrides = {}) => ({
  level: "layperson",
  fatigue: 10,
  money: 1200,
  reputation: 20,
  life: {
    day: 14,
    hour: 18,
    location: "home",
    mood: 60,
    jobs: [],
    flags: {},
    log: [],
  },
  ...overrides,
});
const seeded = (...values) => {
  let index = 0;
  return () => values[Math.min(index++, values.length - 1)];
};
const activity = (id) => activities.find((item) => item.id === id);
const makeRelationship = (changes = {}) => ({
  name: "Nora",
  role: "paramedic",
  traits: ["quiet"],
  shift: "day",
  stage: 1,
  closeness: 30,
  compatibility: 80,
  scheduleFriction: 0,
  partnerCheated: false,
  discovered: false,
  ...changes,
});
const withRelationship = (g, relationship = makeRelationship()) => ({
  ...g,
  life: {
    ...g.life,
    romance: {
      activeId: "nora",
      relationships: { nora: relationship },
    },
  },
});
const deepEqual = (a, b) => isDeepStrictEqual(a, b);

// State machine, compatibility, dates, and consequences.
let met = activity("romance_meet_diner").run(base(), seeded(0));
check(met.life.romance.activeId === "sam" && met.life.romance.relationships.sam.closeness > 0,
  "dating: meeting a mutual friend creates a relationship");
check(activity("romance_meet_app").block(met) !== null &&
  activity("romance_meet_app").run(met, seeded(0)) === met,
"dating: a second meeting is blocked while partnered");
const appMeet = activity("romance_meet_app").run(base(), seeded(0));
const dayWorkMeet = activity("romance_meet_work").run(base(), seeded(0));
const nightShift = activity("romance_meet_work").run(base({ life: { ...base().life, shift: "night" } }), seeded(0));
check(appMeet.life.romance.relationships.jules.role === "dating app" &&
  dayWorkMeet.life.romance.relationships.nora.role === "paramedic",
"dating: the app and workplace activities create context-appropriate connections");
check(nightShift.life.romance.relationships.nora.compatibility < dayWorkMeet.life.romance.relationships.nora.compatibility,
  "compatibility: opposing shifts reduce the score");
const firstDateFromMeet = activity("romance_date_park").run(met, seeded(0));
check(firstDateFromMeet.life.romance.relationships.sam.stage === 1,
"dating: an initial connection can go on a first date");
let firstDate = activity("romance_date_park").run(withRelationship(base()), seeded(0));
check(firstDate.life.romance.relationships.nora.stage === 1 &&
  firstDate.life.romance.relationships.nora.closeness > 30,
"dating: first date advances the relationship and closeness");
const lowQualityDate = activity("romance_date_park").run(
  withRelationship(base({ life: { ...base().life, mood: 20 }, fatigue: 80 })),
  seeded(0),
);
check(lowQualityDate.life.romance.relationships.nora.closeness <
  firstDate.life.romance.relationships.nora.closeness,
"dates: low mood and fatigue lower date quality");
const styledDate = activity("romance_date_park").run(withRelationship(base({
  avatar: { wardrobe: { top: { id: "date:top" } } },
})), seeded(0.9));
check(styledDate.life.romance.relationships.nora.closeness >
  firstDate.life.romance.relationships.nora.closeness,
"dates: clothing style and the quality roll improve closeness");
const externalVenueDate = activity("romance_date_park").run(withRelationship(base({
  DATE_VENUES: [{ id: "park", name: "Community garden", mood: 9, price: 0 }],
})), seeded(0));
check(externalVenueDate.life.log.at(-1).text.includes("Community garden"),
"date venues: an exported venue list can supply a replacement venue");
let advancing = withRelationship(base(), makeRelationship({ closeness: 100 }));
for (let index = 0; index < 5; index += 1) advancing = activity("romance_commit").run(advancing);
check(advancing.life.romance.relationships.nora.stage === 6 &&
  advancing.life.romance.rentRelief > 0 && advancing.money < 1200,
"relationship stages: steady, exclusive, moving in, engagement, and marriage have costs and housing effects");
const rentRelief = hooks.week(advancing, seeded(0.99));
check(rentRelief.money > advancing.money,
"moving in: weekly hook applies the partner's rent contribution");
const brokeMove = activity("romance_commit").run(withRelationship(
  base({ money: 0 }), makeRelationship({ stage: 3, closeness: 100 }),
));
check(brokeMove.life.romance.relationships.nora.stage === 3 && brokeMove.money === 0,
"relationship stages: moving in is blocked without deposit money");
const breakup = activity("romance_breakup").run(withRelationship(base()));
check(breakup.life.romance.activeId === null && breakup.money < 1200 &&
  breakup.life.romance.friendsSide > 0 && breakup.life.mood < 60,
"breakups: housing costs, mood, and friends taking sides");
const divorce = activity("romance_divorce").run(withRelationship(
  base(), makeRelationship({ stage: 6, movedIn: true }),
));
check(divorce.life.romance.activeId === null && divorce.money < 1200 && divorce.life.mood < 60,
"divorce: legal and housing costs land");

// Crew trust has its own track and is exported for call and conduct readers.
const freshCrew = base();
const closeCrew = hooks.callDone(freshCrew, { correct: true });
const roughCrew = hooks.callDone(freshCrew, { correct: false });
check(crewSynergy(closeCrew) > crewSynergy(freshCrew) &&
  crewSynergy(roughCrew) < crewSynergy(freshCrew),
"crew compatibility: correct calls improve synergy and errors create friction");
check(activity("romance_crew_coffee").run(freshCrew).life.romance.crew.closeness > 0 &&
  activity("romance_crew_coffee").run(freshCrew).life.romance.crew.friction === 0,
"crew activity: coffee builds closeness and eases friction");

// Secrets and infidelity have non-graphic stories and later gameplay consequences.
const affairBefore = withRelationship(base());
const affair = activity("romance_affair_coworker").run(affairBefore, seeded(0, 0.99));
check(affair.life.romance.secrecy > 0 &&
  affair.life.log.some((line) => line.text.includes("stays private")) &&
  !affair.life.romance.scare,
"infidelity: coworker affair creates secrecy without explicit content");
const scare = activity("romance_affair_coworker").run(affairBefore, seeded(0, 0));
check(scare.life.romance.scare === true &&
  events.find((event) => event.id === "romance_pregnancy_scare").when(scare),
"pregnancy scare: the flag reaches the life events layer and opens its event");
const affairSeed = withRelationship(base({
  life: { ...base().life, jobs: ["edTech"] },
}));
const strictAffair = {
  ...affairSeed,
  life: { ...affairSeed.life, romance: {
    ...affairSeed.life.romance,
    affair: { married: false, coworker: true },
    secrecy: 2,
    rumors: 1,
  } },
};
const strictWeek = hooks.week(strictAffair, seeded(0));
check(strictWeek.life.romance.rumors === 2 && strictWeek.life.romance.hrPending &&
  romanceRepHit(strictWeek) > romanceRepHit(affairSeed),
"workplace fallout: strict hospital policy spreads rumors, triggers HR, and lowers conduct standing");
const looseSeed = withRelationship(base({
  life: { ...base().life, jobs: ["ift"] },
}));
const looseAffair = {
  ...looseSeed,
  life: { ...looseSeed.life, romance: {
    ...looseSeed.life.romance,
    affair: { married: false, coworker: true },
    secrecy: 2,
    rumors: 1,
  } },
};
const looseWeek = hooks.week(looseAffair, seeded(0));
check(looseWeek.life.romance.rumors === 2 && !looseWeek.life.romance.hrPending,
"workplace fallout: private EMS policy does not trigger the strict HR response");
const hrReply = hooks.hour({
  ...strictWeek,
  life: { ...strictWeek.life, flags: { romanceResponse: "hr_deny" } },
});
check(hrReply.life.romance.transferred && hrReply.life.romance.recommendationLost &&
  hrReply.reputation < strictWeek.reputation &&
  activity("romance_affair_coworker").block(hrReply) !== null &&
  status(hrReply).some((chip) => chip.label === "Recommendation withdrawn"),
"workplace fallout: denial causes a warning, forced transfer, and recommendation loss");
const marriedAffair = {
  ...withRelationship(base()).life.romance,
  affair: { married: true, coworker: true },
  secrecy: 2,
  rumors: 1,
};
const spouseWeek = hooks.week({
  ...base(),
  life: { ...base().life, romance: marriedAffair },
}, seeded(0));
check(spouseWeek.life.romance.spouseFiled &&
  events.find((event) => event.id === "romance_spouse_files").when(spouseWeek),
"third party: rumors lead a married firefighter's spouse to file for divorce");

// Jealousy and drama also happen to the player.
const partnerMayCheat = withRelationship(base(), makeRelationship({ stage: 2, closeness: 30 }));
const partnerCheats = hooks.day(partnerMayCheat, seeded(0));
const partnerFaithful = hooks.day(partnerMayCheat, seeded(0.99));
check(partnerCheats.life.romance.relationships.nora.partnerCheated &&
  events.find((event) => event.id === "romance_partner_cheated").when(partnerCheats),
"partner infidelity: a low-closeness partner can cheat and become discoverable");
check(!partnerFaithful.life.romance.relationships.nora.partnerCheated,
"partner infidelity: the partner remains faithful when the seeded chance misses");
const forgiven = hooks.hour({
  ...partnerCheats,
  life: { ...partnerCheats.life, flags: { romanceResponse: "forgive" } },
});
check(!forgiven.life.romance.relationships.nora.partnerCheated &&
  forgiven.life.romance.relationships.nora.discovered,
"partner infidelity: forgiveness resolves the discovery");
const retaliation = hooks.hour({
  ...partnerCheats,
  life: { ...partnerCheats.life, flags: { romanceResponse: "retaliate" } },
});
check(retaliation.life.romance.activeId === null,
"partner infidelity: retaliation ends the relationship");

// Venue list, style, status chips, and safe old-save behavior.
check(DATE_VENUES.length === 4 &&
  DATE_VENUES.every((venue) => ["restaurant", "park", "movie", "game"].includes(venue.id)),
"date venues: restaurant, park walk, movie, and game night ship with the pack");
const upset = withRelationship(base({ life: { ...base().life, mood: 20 } }));
check(status(affair).some((chip) => chip.label === "Secret to keep") &&
  status(strictWeek).some((chip) => chip.label === "Rumors going around") &&
  status(upset).some((chip) => chip.label === "Partner upset") &&
  status(withRelationship(base())).every((chip) => chip.label !== "Partner upset"),
"status chips: secrets, rumors, and partner upset appear only when their state is active");
check(romance.id === "romance" && romance.locations && Object.keys(romance.locations).length === 0,
"pack contract: romance id and no undeclared locations");

const lifeLocations = new Set([
  "home", "station", "library", "gym", "diner", "park", "arena", "dispatch", "hospital",
  "crosswind", "ems4", "lecture", "college", "rescue", "thrift", "mall", "coffee", "grocery",
  "bar", "dealership", "bikeshop",
]);
for (const item of activities) {
  check(item.at.every((place) => romance.locations[place] || lifeLocations.has(place)),
    `activity ${item.id} uses known locations`);
}
check(Object.keys(romance.locations).every((place) => romance.geo[place]),
  "every new location has a geo entry");
const allStrings = (value) => {
  if (typeof value === "string") return [value];
  if (Array.isArray(value)) return value.flatMap(allStrings);
  if (value && typeof value === "object") return Object.values(value).flatMap(allStrings);
  return [];
};
check(!allStrings({ activities, events, venues: DATE_VENUES, locations: romance.locations })
  .some((value) => /[\u2013\u2014]/u.test(value)),
"player-facing pack text contains no em dash or en dash");

const hookCalls = [
  ["hour", (g) => hooks.hour(g)],
  ["day", (g) => hooks.day(g, seeded(0.99))],
  ["week", (g) => hooks.week(g, seeded(0.99))],
  ["callDone", (g) => hooks.callDone(g, { correct: true })],
  ["shiftDone", (g) => hooks.shiftDone(g, "ift")],
];
for (const [name, invoke] of hookCalls) {
  const input = base();
  const before = structuredClone(input);
  const output = invoke(input);
  check(output !== input && deepEqual(input, before), `hook ${name} returns a new object without mutating input`);
  const oldSave = { life: { day: 3, hour: 4 } };
  const oldBefore = structuredClone(oldSave);
  const oldOutput = invoke(oldSave);
  check(oldOutput !== oldSave && deepEqual(oldSave, oldBefore),
    `hook ${name} tolerates saves without romance state`);
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
