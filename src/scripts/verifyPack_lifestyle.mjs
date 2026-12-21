import { isDeepStrictEqual } from "node:util";
import pack, {
  buyItem, cook, drowsyDriving, dine, doomscroll, eatLeftovers, energyDrink, exercise,
  menuFor, practiceHobby, setFoodPreferences, status, studyWithLaptop,
} from "../campaign/content/lifestyle.js";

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
  money: 1000,
  fitness: 10,
  knowledge: 10,
  life: { day: 1, hour: 12, location: "home", satiety: 60, mood: 50, log: [], ...overrides.life },
  ...overrides,
});
const seeded = (seed) => () => {
  seed = (seed * 1664525 + 1013904223) % 4294967296;
  return seed / 4294967296;
};
const state = (g) => g.life?.lifestyle || {};
const clone = (value) => structuredClone(value);
const fullLifePlaces = new Set([
  "home", "station", "library", "gym", "diner", "park", "arena", "dispatch", "hospital",
  "crosswind", "ems4", "lecture", "college", "rescue", "thrift", "mall", "coffee",
  "grocery", "bar", "dealership", "bikeshop",
]);
const hooks = Object.entries(pack.hooks);

for (const [name, hook] of hooks) {
  const g = base({ life: { day: 2, hour: 8, log: [] } });
  const before = clone(g);
  const out = name === "callDone" ? hook(g, { correct: true }, seeded(31)) : hook(g, seeded(31));
  check(out !== g && isDeepStrictEqual(g, before), `${name} hook returns a new object without mutating input`);
}

check(pack.id === "lifestyle", "pack id is lifestyle");
check(pack.activities.every((activity) => activity.at.every((place) =>
  pack.locations[place] || fullLifePlaces.has(place))), "all activity places exist");
check(Object.keys(pack.locations).every((place) => pack.geo[place]), "every new location has geo data");

const noState = base({ life: { day: 1, hour: 12, log: [] } });
check(hooks.every(([name, hook]) => {
  const out = name === "callDone" ? hook(noState, { correct: true }, seeded(32)) : hook(noState, seeded(32));
  return out !== noState && out.life.lifestyle;
}), "every hook tolerates old saves without lifestyle state");

const shortSleep = pack.hooks.day(base({ life: {
  day: 2, hour: 0, mood: 50, log: [], lifestyle: { sleepHoursToday: 4, sleepDebt: 7 },
} }));
const fullSleep = pack.hooks.day(base({ life: {
  day: 2, hour: 0, mood: 50, log: [], lifestyle: { sleepHoursToday: 7, sleepDebt: 3 },
} }));
const slowClear = pack.hooks.day(base({ life: {
  day: 2, hour: 0, mood: 50, log: [], lifestyle: { sleepHoursToday: 8, sleepDebt: 3 },
} }));
check(state(shortSleep).sleepDebt === 10 && shortSleep.life.mood < 50 &&
  state(fullSleep).sleepDebt === 3 && fullSleep.life.mood === 50 &&
  state(slowClear).sleepDebt === 2.75 &&
  drowsyDriving(base({ life: { day: 1, hour: 12, log: [], lifestyle: { sleepDebt: 8 } } })) === 0,
"short sleep adds debt, full sleep preserves it, and extra sleep clears it slowly");
const restedRisk = base({ life: { day: 2, hour: 8, log: [], lifestyle: { sleepDebt: 18 } } });
check(drowsyDriving(restedRisk) > 0 && drowsyDriving(base()) === 0, "sleep debt above its limit adds driving risk");
const nightShift = pack.hooks.shiftDone(base({ life: {
  day: 2, hour: 22, log: [], lifestyle: {},
} }));
const adapted = pack.hooks.day(nightShift);
const dayOff = pack.hooks.day(base({ life: {
  day: 3, hour: 0, log: [], lifestyle: { nightAdaptation: 2, nightShiftToday: false },
} }));
check(state(adapted).nightAdaptation === 1 && state(dayOff).nightAdaptation === 0,
"night shifts build adaptation and a day off resets it");
check(drowsyDriving(base({ life: {
  day: 2, hour: 8, log: [], lifestyle: { sleepDebt: 18, nightAdaptation: 4 },
} })) < drowsyDriving(restedRisk), "night adaptation reduces the sleep-debt penalty");

const pref = setFoodPreferences(base(), { cuisines: ["Mexican"], diet: "vegetarian" });
const moodAfterFavorite = dine(pref, "taqueria", seeded(33)).life.mood;
const moodWithoutFavorite = dine(setFoodPreferences(base(), { diet: "vegetarian" }), "taqueria", seeded(33)).life.mood;
const preferenceActivities = pack.activities.filter((activity) => activity.id.startsWith("lifestyle_preferences_"));
check(menuFor(pref, "tacoTruck").length === 0 && menuFor(pref, "taqueria").length === 1 &&
  moodAfterFavorite > moodWithoutFavorite && state(setFoodPreferences(pref, { diet: "none" })).diet === "vegetarian" &&
  preferenceActivities.length === 8 && preferenceActivities[0].run(base()).life.lifestyle.cuisines.length > 0 &&
  preferenceActivities[0].block(pref),
"food preferences boost a matching meal, filter meat, and are chosen only once");

const emptyCook = cook(base(), seeded(34));
const meal = cook(base({ life: {
  day: 1, hour: 12, mood: 50, satiety: 20, log: [], lifestyle: { ingredients: 2 },
} }), seeded(35));
const leftoverMeal = eatLeftovers(meal);
let skilledCook = base({ life: {
  day: 1, hour: 12, mood: 50, satiety: 20, log: [],
  lifestyle: { ingredients: 6, cookingSkill: 4 },
} });
skilledCook = cook(skilledCook, seeded(37));
check(!state(emptyCook).cookingSkill && state(meal).cookingSkill === 1 &&
  state(meal).ingredients === 1 && leftoverMeal.life.satiety > meal.life.satiety &&
  state(skilledCook).mealsThisWeek[0].health > state(meal).mealsThisWeek[0].health,
"cooking practice consumes ingredients, improves meals, and can leave another serving");
const stale = eatLeftovers(base({ life: {
  day: 5, hour: 12, satiety: 20, mood: 50, log: [],
  lifestyle: { leftovers: 1, leftoversUntil: 3 },
} }));
check(stale.life.satiety === 20, "expired leftovers cannot be eaten");

const truckWell = dine(base(), "tacoTruck", () => 0.99);
const truckSick = dine(base(), "tacoTruck", () => 0);
const weeklyFood = pack.hooks.week(base({ life: {
  day: 7, hour: 23, log: [], lifestyle: {
    mealsThisWeek: [{ health: 9 }, { health: 3 }], weeklyHealth: 50,
  },
} }));
const poisonedShift = pack.hooks.shiftDone({
  ...truckSick, money: 1000, life: { ...truckSick.life, hour: 22 },
});
check(state(truckWell).sickShifts === 0 && state(truckSick).sickShifts === 1 &&
  poisonedShift.money < 1000 && state(weeklyFood).weeklyHealth === 60,
"the taco truck can poison you, costing shift pay, and meals set weekly diet quality");

const trainingState = { exerciseLastWeek: 3, exerciseThisWeek: 3 };
const hurt = exercise(base({ life: { day: 1, hour: 12, mood: 50, satiety: 60, log: [],
  lifestyle: trainingState } }), "weights", () => 0);
const safe = exercise(base({ life: { day: 1, hour: 12, mood: 50, satiety: 60, log: [],
  lifestyle: trainingState } }), "weights", () => 0.99);
check(state(hurt).fitnessInjury && !state(safe).fitnessInjury &&
  hurt.fitness > 10 && state(pack.hooks.week(hurt)).exerciseLastWeek > 0,
"exercise improves fitness, tracks weekly volume, and risks injury after a sharp jump");

let hobby = base();
for (let count = 0; count < 6; count += 1) hobby = practiceHobby(hobby, "music");
const fewerSessions = base({ life: { day: 1, hour: 12, mood: 50, satiety: 60, log: [],
  lifestyle: { hobbies: { music: 4 }, hobbySessions: { music: 4 } } } });
check(state(hobby).hobbies.music === 5.5 && state(practiceHobby(fewerSessions, "music")).hobbies.music === 5 &&
  status(hobby).some((chip) => chip.label.startsWith("music")),
"hobbies gain diminishing skill and appear as a status chip");
const noGear = buyItem(base({ money: 20 }), "hobbyGear");
const gear = buyItem(base(), "hobbyGear");
check(noGear.money === 20 && gear.money < 1000 && state(gear).gear.includes("hobby gear"),
"hobby gear costs money and cannot be bought without enough cash");

const movie = pack.activities.find((activity) => activity.id === "lifestyle_movie");
const streaming = pack.activities.find((activity) => activity.id === "lifestyle_streaming");
const concert = pack.activities.find((activity) => activity.id === "lifestyle_concert");
const sportsBar = pack.activities.find((activity) => activity.id === "lifestyle_sports_bar");
const barBroke = sportsBar.run(base({ money: 5 }));
check(movie.days?.length && movie.from !== undefined && concert.days?.length &&
  streaming.days?.length && streaming.run(base()).life.mood > 50 &&
  sportsBar.run(base()).money < 1000 && barBroke.money === 5,
"movies and concerts are scheduled, while streaming and sports-bar nights affect gameplay");

const laptop = buyItem(base(), "laptop");
const laptopStudy = pack.activities.find((activity) => activity.id === "lifestyle_study_laptop");
const decor = buyItem(base(), "decor");
const decorSleep = pack.hooks.day({
  ...decor, fatigue: 50, life: { ...decor.life, lifestyle: { ...state(decor), weeklyHealth: 50 } },
});
const plainSleep = pack.hooks.day(base({ fatigue: 50, life: {
  day: 2, hour: 0, mood: 50, log: [], lifestyle: { sleepHoursToday: 7, weeklyHealth: 50 },
} }));
check(state(laptop).laptop && studyWithLaptop(laptop).knowledge > laptop.knowledge &&
  state(decor).homeComfort > 0 && decorSleep.fatigue < plainSleep.fatigue &&
  laptopStudy.block(base()) && !laptopStudy.block(laptop),
"electronics improve studying and home decorations improve sleep recovery");
const poorShopping = buyItem(base({ money: 10 }), "phone");
check(!state(poorShopping).phone && poorShopping.money === 10, "shopping is blocked when funds are insufficient");

const drinks = [energyDrink(base()), energyDrink(energyDrink(base())), energyDrink(energyDrink(energyDrink(base())))];
const dependent = energyDrink(drinks[2]);
const crash = pack.hooks.hour({
  ...dependent, life: { ...dependent.life, day: 1, hour: 20, mood: 50 },
});
const callBinge = pack.hooks.callDone(base(), { correct: false }, seeded(36));
const skippedMeal = pack.hooks.hour(base({ life: {
  day: 1, hour: 12, mood: 50, satiety: 10, onShift: {}, log: [],
} }));
const scroll = doomscroll(base());
const phoneScroll = doomscroll(buyItem(base(), "phone"));
const bingeActivity = pack.activities.find((activity) => activity.id === "lifestyle_binge");
const binge = bingeActivity.run(callBinge);
check(state(drinks[2]).caffeineCrashAt === 0 && state(dependent).caffeineCrashAt > 0 &&
  crash.life.mood < dependent.life.mood, "energy drink tolerance builds and eventually causes a measurable crash");
check(state(callBinge).bingeAfterCall && state(binge).junkFoodStreak > 0 && bingeActivity.block(base()) &&
  state(skippedMeal).skippedShiftMeals === 1 && skippedMeal.life.mood < 50 &&
  scroll.fatigue > 10 && scroll.life.mood < 50 && phoneScroll.life.mood < scroll.life.mood,
"binge eating, skipped shift meals, junk streaks, and doomscrolling have measurable costs");

const strings = [];
const collectStrings = (value) => {
  if (typeof value === "string") strings.push(value);
  else if (Array.isArray(value)) value.forEach(collectStrings);
  else if (value && typeof value === "object") Object.values(value).forEach(collectStrings);
};
collectStrings({ locations: pack.locations, activities: pack.activities, events: pack.events, chips: status(base()) });
check(strings.every((text) => !/[—–]/.test(text)), "player-facing strings contain no em or en dashes");

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
