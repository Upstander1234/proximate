import { E } from "../events/dsl.js";

const STARTING_MOOD_FLOOR = 20; // Mood floor while a hobby is practiced: no anchor.
const SLEEP_TARGET = 7; // Recommended nightly sleep duration: common adult health guidance.
const SLEEP_DEBT_LIMIT = 8; // Hours owed before driving risk increases: no anchor.
const SLEEP_DEBT_CLEAR_PER_HOUR = 0.25; // Slow debt recovery rate: no anchor.
const NIGHT_START = 18; // Clock hour used to classify a night shift: no anchor.
const NIGHT_END = 6; // Clock hour used to classify a night shift: no anchor.
const NIGHT_ADAPTATION_MAX = 5; // Consecutive night shifts needed for full adaptation: no anchor.
const MOOD_DEBT_PENALTY = 2; // Daily mood penalty per sleep-debt band: no anchor.
const MICRO_SLEEP_RISK_PER_HOUR = 0.04; // Added drive risk per debt hour over the limit: no anchor.
const MAX_DRIVING_RISK = 0.8; // Maximum drowsy-drive probability: no anchor.
const PREFERENCE_MOOD_BONUS = 3; // Mood bonus for a preferred cuisine: no anchor.
const JUNK_HEALTH_THRESHOLD = 3; // Restaurant health score considered junk food: no anchor.
const COOK_SKILL_HEALTH_LOW = 2; // Skill threshold for a basic improved meal: no anchor.
const COOK_SKILL_HEALTH_HIGH = 5; // Skill threshold for the best home meal: no anchor.
const BASIC_MEAL_HEALTH = 5; // Health score for an early cooking skill meal: no anchor.
const MID_MEAL_HEALTH = 7; // Health score for an improved cooking skill meal: no anchor.
const HIGH_MEAL_HEALTH = 9; // Health score for the best cooking skill meal: no anchor.
const COOKING_COST = 5; // Extra grocery cost per home-cooked meal: no anchor.
const LEFTOVER_CHANCE = 0.5; // Chance a cooked meal yields leftovers: no anchor.
const HOME_MEAL_SATIETY = 65; // Satiety from a cooked meal: no anchor.
const HOME_MEAL_MOOD = 5; // Mood from preparing a meal: no anchor.
const LEFTOVER_SATIETY = 45; // Satiety from a saved serving: no anchor.
const LEFTOVER_MOOD = 3; // Mood from an easy saved meal: no anchor.
const HOBBY_GEAR_BONUS = 0.25; // Extra practice from owning a hobby kit: no anchor.
const HOBBY_FULL_GAIN = 1; // Early skill gained per practice: no anchor.
const HOBBY_TAPERED_GAIN = 0.5; // Later skill gained per practice: no anchor.
const HOBBY_MOOD_BONUS = 5; // Mood gained per hobby session: no anchor.
const DECOR_COST = 80; // Cost of a small home decoration: no anchor.
const CLOTHES_COST = 50; // Cost of everyday work clothes: no anchor.
const DECOR_MOOD_BONUS = 2; // Mood gained from improving the home: no anchor.
const ENERGY_DRINK_COST = 4; // Price of one energy drink: no anchor.
const ENERGY_DRINK_FATIGUE_RELIEF = 6; // Temporary fatigue relief per drink: no anchor.
const ENERGY_DRINK_HOURS = 8; // Hours until the caffeine crash: no anchor.
const BINGE_SATIETY = 30; // Satiety gained from binge eating: no anchor.
const BINGE_MOOD = 3; // Immediate mood lift from binge eating: no anchor.
const DOOMSCROLL_FATIGUE = 2; // Fatigue added by a doomscroll session: no anchor.
const DECOR_REST_FACTOR = 0.2; // Daily recovery per home-comfort point: no anchor.
const DIET_REST_FACTOR = 0.02; // Daily recovery per diet-quality point: no anchor.
const MAX_DAILY_REST = 4; // Maximum daily recovery from comfort and diet: no anchor.
const RESTAURANT_HOURS = 1; // Typical time for a meal: no anchor.
const HOME_HOURS = 1; // Typical time for a home activity: no anchor.
const QUICK_HOURS = 0.5; // Typical time for a brief leisure activity: no anchor.
const LONG_HOURS = 2; // Typical time for a longer leisure activity: no anchor.
const WEEKLY_START_QUALITY = 50; // Neutral starting diet score: no anchor.
const INJURY_VOLUME_MULTIPLIER = 1.5; // Rapid volume increase threshold: no anchor.
const INJURY_CHANCE = 0.18; // Injury chance after a sharp training jump: no anchor.
const INJURY_FATIGUE = 12; // Fatigue cost for a training injury: no anchor.
const POISON_CHANCE = 0.2; // Bad taco truck food-poisoning chance: no anchor.
const POISON_SHIFTS = 1; // Shifts lost to food poisoning: no anchor.
const POISON_FATIGUE = 18; // Fatigue caused by food poisoning: no anchor.
const MISSED_SHIFT_COST = 80; // Lost earnings after a poisoned shift: no anchor.
const ENERGY_DRINK_DEPENDENCE = 4; // Drinks needed before a crash can occur: no anchor.
const CAFFEINE_TOLERANCE_PER_DRINK = 1; // Tolerance gained per energy drink: no anchor.
const CAFFEINE_CRASH_MOOD = 8; // Mood lost at caffeine crash: no anchor.
const CAFFEINE_CRASH_FATIGUE = 8; // Fatigue added at caffeine crash: no anchor.
const JUNK_STREAK_FATIGUE = 2; // Daily fatigue cost for a junk-food streak: no anchor.
const SKIP_MEAL_SATIETY = 15; // Satiety threshold for a skipped shift meal: no anchor.
const SKIP_MEAL_MOOD = 2; // Mood cost for skipping a shift meal: no anchor.
const SHIFT_MEAL_HOURS = [12, 18]; // Approximate meal breaks on day and evening shifts: no anchor.
const DOOMSCROLL_MOOD = 3; // Mood lost per doomscroll session: no anchor.
const HOBBY_DIMINISH_START = 5; // Sessions before hobby practice tapers: no anchor.
const HOBBY_MAX_SKILL = 20; // Hobby skill cap: no anchor.
const HOBBY_GEAR_COST = 60; // Typical entry-level hobby gear price: no anchor.
const GROCERY_COST = 45; // Cost of a week's starter ingredients: anchored to life.js groceries.
const GROCERY_INGREDIENTS = 7; // Meals in the grocery bundle: no anchor.
const COOK_SKILL_MAX = 10; // Cooking skill cap: no anchor.
const LEFTOVER_DAYS = 2; // Leftovers remain usable for two days: no anchor.
const HOME_COMFORT_MAX = 10; // Decoration comfort cap: no anchor.
const HOME_COMFORT_PER_DECOR = 2; // Comfort from one decoration: no anchor.
const PHONE_COST = 300; // Phone upgrade price: no anchor.
const LAPTOP_COST = 700; // Student laptop price: no anchor.
const LAPTOP_KNOWLEDGE_BONUS = 0.5; // Added knowledge per supported study session: no anchor.
const WEEKLY_VOLUME_START = 0; // Starting exercise volume: no anchor.
const FATIGUE_MIN = 0; // Lowest supported fatigue: life.js uses the same bound.
const FATIGUE_MAX = 100; // Highest supported fatigue: life.js uses the same bound.
const MOOD_MIN = 0; // Lowest supported mood: life.js uses the same bound.
const MOOD_MAX = 100; // Highest supported mood: life.js uses the same bound.
const DEFAULT_DAY = 1; // First calendar day for saves without a clock: no anchor.
const DEFAULT_HOUR = 0; // Midnight for saves without a clock: no anchor.
const DEFAULT_MOOD = 60; // Starting mood for saves without a mood: life.js default.
const DEFAULT_SATIETY = 70; // Starting satiety for saves without satiety: life.js default.
const DEFAULT_STAT = 10; // Starting stat for saves without a stat: life.js default.
const MAX_STAT = 50; // Slow-stat cap: life.js hard cap.
const MAX_MEAL_SATIETY = 100; // Satiety cap: life.js uses the same bound.
const MOVIE_COST = 15; // Student movie ticket price: no anchor.
const MOVIE_MOOD = 10; // Mood from a movie: no anchor.
const CONCERT_COST = 45; // Concert admission price: no anchor.
const CONCERT_MOOD = 14; // Mood from attending a concert: no anchor.
const SPORTS_BAR_COST = 20; // Sports bar night cost: no anchor.
const SPORTS_BAR_MOOD = 8; // Mood from a sports bar night: no anchor.
const PHONE_SCROLL_PENALTY = 1; // Added mood cost from scrolling on an upgraded phone: no anchor.
const BAD_CALL_MOOD = 3; // Mood cost after a bad call: no anchor.
const NIGHT_CLOCK_HOURS = 24; // Hours in a day: life.js clock convention.
const DOOMSCROLL_HOURS = 2; // Time spent doomscrolling: no anchor.
const STREAMING_MOOD = 4; // Mood from watching a streaming episode: no anchor.
const STUDY_KNOWLEDGE = 1; // Base knowledge gained from a laptop study activity: no anchor.
const MOVIE_DAYS = [4, 5, 6]; // Friday through Sunday activity days: life.js weekday indexes.
const CONCERT_DAYS = [5, 6]; // Weekend activity days: life.js weekday indexes.
const MOVIE_START = 18; // Earliest movie appointment: no anchor.
const STREAMING_START = 20; // Streaming appointment hour: no anchor.
const NIGHTLIFE_START = 19; // Concert and sports bar appointment hour: no anchor.

const DEFAULT_STATE = {
  sleepDebt: 0, // Initial owed hours: no anchor.
  sleepHoursToday: 0, // Initial daily sleep tally: no anchor.
  previousFatigue: null,
  nightAdaptation: 0, // No prior night shifts: no anchor.
  nightShiftToday: false,
  preferencesSet: false,
  cuisines: [],
  diet: "none",
  bingeAfterCall: false,
  cookingSkill: 0, // No cooking practice yet: no anchor.
  ingredients: 0, // Empty starting pantry: no anchor.
  leftovers: 0, // No leftovers on a new save: no anchor.
  leftoversUntil: 0, // No leftover expiry day: no anchor.
  weeklyHealth: WEEKLY_START_QUALITY,
  mealsThisWeek: [],
  exerciseThisWeek: WEEKLY_VOLUME_START,
  exerciseLastWeek: WEEKLY_VOLUME_START,
  hobbies: {},
  hobbySessions: {},
  gear: [],
  homeComfort: 0, // No decorations yet: no anchor.
  caffeineTolerance: 0, // No prior energy drinks: no anchor.
  energyDrinks: 0, // No prior energy drinks: no anchor.
  caffeineCrashAt: 0, // No crash scheduled: no anchor.
  junkFoodStreak: 0, // No junk-food meals yet: no anchor.
  junkFoodToday: false,
  skippedShiftMeals: 0, // No skipped meals yet: no anchor.
  doomscrollSessions: 0, // No doomscroll sessions yet: no anchor.
  sickShifts: 0, // No poisoned shifts owed: no anchor.
  fitnessInjury: false,
  laptop: false,
  phone: false,
};

const RESTAURANTS = {
  noodle: { name: "Juniper Noodle House", price: 14, mood: 7, satiety: 58, health: 8, cuisine: "East Asian",
    vegetarian: true }, // Menu price, mood, satiety, and health values: no anchor.
  taqueria: { name: "Rosa's Taqueria", price: 12, mood: 7, satiety: 65, health: 6, cuisine: "Mexican",
    vegetarian: true }, // Menu price, mood, satiety, and health values: no anchor.
  deli: { name: "Maple Street Deli", price: 11, mood: 5, satiety: 55, health: 7, cuisine: "American",
    vegetarian: true }, // Menu price, mood, satiety, and health values: no anchor.
  curry: { name: "Saffron Corner", price: 16, mood: 8, satiety: 68, health: 9, cuisine: "South Asian",
    vegetarian: true }, // Menu price, mood, satiety, and health values: no anchor.
  tacoTruck: { name: "Lucky Star Taco Truck", price: 7, mood: 6, satiety: 60, health: 2, cuisine: "Mexican",
    vegetarian: false }, // Menu price, mood, satiety, and health values: no anchor.
};

const GEO = {
  noodleHouse: { x: 2.9, y: -0.3, district: "downtown" }, // Map coordinates: no anchor.
  taqueria: { x: 3.2, y: -0.9, district: "downtown" }, // Map coordinates: no anchor.
  mapleDeli: { x: 1.8, y: 0.1, district: "downtown" }, // Map coordinates: no anchor.
  saffronCorner: { x: 3.1, y: 0.4, district: "downtown" }, // Map coordinates: no anchor.
  luckyTacoTruck: { x: 4.8, y: -1.2, district: "industrial" }, // Map coordinates: no anchor.
  cinema: { x: 3.7, y: -1.0, district: "downtown" }, // Map coordinates: no anchor.
};

const LOCATIONS = {
  noodleHouse: { name: "Juniper Noodle House", hours: [11, 22], blurb: "Hand-pulled noodles and a short vegetarian menu." }, // Opening and closing hours: no anchor.
  taqueria: { name: "Rosa's Taqueria", hours: [10, 23], blurb: "A neighborhood counter with dependable rice bowls." }, // Opening and closing hours: no anchor.
  mapleDeli: { name: "Maple Street Deli", hours: [7, 21], blurb: "Sandwiches, soup, and a quiet window seat." }, // Opening and closing hours: no anchor.
  saffronCorner: { name: "Saffron Corner", hours: [11, 22], blurb: "South Asian comfort food with several meat-free options." }, // Opening and closing hours: no anchor.
  luckyTacoTruck: { name: "Lucky Star Taco Truck", hours: [18, 24], blurb: "Cheap tacos from a truck near the freight yard." }, // Opening and closing hours: no anchor.
  cinema: { name: "Northwood Cinema", hours: [10, 24], blurb: "A neighborhood theater with student-priced matinees." }, // Opening and closing hours: no anchor.
};

const stateOf = (g) => ({ ...DEFAULT_STATE, ...(g?.life?.lifestyle || {}) });
const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
const clockDay = (g) => g?.life?.day ?? DEFAULT_DAY;
const clockHour = (g) => g?.life?.hour ?? DEFAULT_HOUR;
const log = (g, text) => ({
  ...g,
  life: { ...(g.life || {}), log: [...(g.life?.log || []),
    { day: clockDay(g), hour: clockHour(g), text }] },
});
const updateState = (g, changes) => ({
  ...g,
  life: { ...(g.life || {}), lifestyle: { ...stateOf(g), ...changes } },
});
const updateMood = (g, amount) => ({
  ...g,
  life: { ...(g.life || {}), mood: clamp((g.life?.mood ?? DEFAULT_MOOD) + amount, MOOD_MIN, MOOD_MAX) },
});

export function setFoodPreferences(g, { cuisines = [], diet = "none" } = {}) {
  const state = stateOf(g);
  if (state.preferencesSet) return { ...g, life: { ...(g.life || {}), lifestyle: state } };
  const acceptedCuisines = cuisines.filter((cuisine) =>
    ["American", "East Asian", "Mexican", "South Asian"].includes(cuisine));
  const acceptedDiet = ["none", "vegetarian"].includes(diet) ? diet : "none";
  return updateState(g, { preferencesSet: true, cuisines: [...new Set(acceptedCuisines)], diet: acceptedDiet });
}

export function menuFor(g, restaurantId) {
  const restaurant = RESTAURANTS[restaurantId];
  if (!restaurant) return [];
  if (stateOf(g).diet === "vegetarian" && !restaurant.vegetarian) return [];
  return [{ ...restaurant }];
}

export function dine(g, restaurantId, rng = Math.random) {
  const meal = menuFor(g, restaurantId)[0];
  if (!meal || (g.money ?? 0) < meal.price) return g;
  const state = stateOf(g);
  const preferenceBonus = state.cuisines.includes(meal.cuisine) ? PREFERENCE_MOOD_BONUS : 0;
  let next = { ...g, money: (g.money ?? 0) - meal.price };
  next = {
    ...next,
    life: { ...(next.life || {}), satiety: clamp((next.life?.satiety ?? DEFAULT_SATIETY) + meal.satiety, 0, MAX_MEAL_SATIETY) },
  };
  next = updateMood(next, meal.mood + preferenceBonus);
  next = updateState(next, {
    mealsThisWeek: [...state.mealsThisWeek, { health: meal.health, day: clockDay(g) }],
    junkFoodToday: state.junkFoodToday || meal.health <= JUNK_HEALTH_THRESHOLD,
    junkFoodStreak: meal.health <= JUNK_HEALTH_THRESHOLD ? state.junkFoodStreak + 1 : 0,
  });
  if (restaurantId === "tacoTruck" && rng() < POISON_CHANCE) {
    next = updateState(next, { ...stateOf(next), sickShifts: stateOf(next).sickShifts + POISON_SHIFTS });
    next = { ...next, fatigue: clamp((next.fatigue ?? 0) + POISON_FATIGUE, FATIGUE_MIN, FATIGUE_MAX) };
    next = log(next, "The taco truck meal leaves you sick and too worn down for a shift.");
  }
  return next;
}

export function cook(g, rng = Math.random) {
  const state = stateOf(g);
  if (state.ingredients < 1) return g;
  const skill = Math.min(COOK_SKILL_MAX, state.cookingSkill + 1);
  const mealHealth = skill >= COOK_SKILL_HEALTH_HIGH ? HIGH_MEAL_HEALTH :
    skill >= COOK_SKILL_HEALTH_LOW ? MID_MEAL_HEALTH : BASIC_MEAL_HEALTH;
  const hasLeftover = rng() < LEFTOVER_CHANCE;
  let next = { ...g, money: (g.money ?? 0) - COOKING_COST };
  next = {
    ...next,
    life: { ...(next.life || {}), satiety: clamp((next.life?.satiety ?? DEFAULT_SATIETY) + HOME_MEAL_SATIETY, 0, MAX_MEAL_SATIETY) },
  };
  next = updateMood(next, HOME_MEAL_MOOD);
  return updateState(next, {
    cookingSkill: skill,
    ingredients: state.ingredients - 1,
    leftovers: hasLeftover ? 1 : 0,
    leftoversUntil: hasLeftover ? clockDay(g) + LEFTOVER_DAYS : 0,
    mealsThisWeek: [...state.mealsThisWeek, { health: mealHealth, day: clockDay(g) }],
    junkFoodToday: false,
    junkFoodStreak: 0,
  });
}

export function eatLeftovers(g) {
  const state = stateOf(g);
  if (state.leftovers < 1 || clockDay(g) > state.leftoversUntil) return g;
  let next = {
    ...g,
    life: { ...(g.life || {}), satiety: clamp((g.life?.satiety ?? DEFAULT_SATIETY) + LEFTOVER_SATIETY, 0, MAX_MEAL_SATIETY) },
  };
  next = updateMood(next, LEFTOVER_MOOD);
  return updateState(next, { leftovers: state.leftovers - 1 });
}

export function exercise(g, type, rng = Math.random) {
  const sessions = {
    running: { hours: 1, volume: 3, fitness: 1, fatigue: 12, mood: 5 }, // No anchor.
    cycling: { hours: 1, volume: 3, fitness: 1, fatigue: 10, mood: 5 }, // No anchor.
    swimming: { hours: 1, volume: 3, fitness: 1, fatigue: 10, mood: 4 }, // No anchor.
    yoga: { hours: 1, volume: 1, fitness: 0.3, fatigue: -4, mood: 6 }, // No anchor.
    weights: { hours: 1.5, volume: 4, fitness: 1.2, fatigue: 14, mood: 4 }, // No anchor.
  };
  const session = sessions[type];
  if (!session) return g;
  const state = stateOf(g);
  const jump = state.exerciseLastWeek > 0 &&
    state.exerciseThisWeek + session.volume > state.exerciseLastWeek * INJURY_VOLUME_MULTIPLIER;
  const injured = jump && rng() < INJURY_CHANCE;
  let next = {
    ...g,
    fatigue: clamp((g.fatigue ?? 0) + session.fatigue + (injured ? INJURY_FATIGUE : 0), FATIGUE_MIN, FATIGUE_MAX),
    fitness: Math.min(MAX_STAT, (g.fitness ?? DEFAULT_STAT) + session.fitness),
    life: { ...(g.life || {}), satiety: clamp((g.life?.satiety ?? DEFAULT_SATIETY) - session.volume, 0, MAX_MEAL_SATIETY) },
  };
  next = updateMood(next, session.mood - (injured ? 5 : 0));
  return updateState(next, {
    exerciseThisWeek: state.exerciseThisWeek + session.volume,
    fitnessInjury: state.fitnessInjury || injured,
  });
}

export function practiceHobby(g, hobby) {
  if (!["gaming", "photography", "music", "reading", "art"].includes(hobby)) return g;
  const state = stateOf(g);
  const skill = state.hobbies[hobby] || 0;
  const sessions = state.hobbySessions[hobby] || 0;
  const practiceGain = sessions < HOBBY_DIMINISH_START ? HOBBY_FULL_GAIN : HOBBY_TAPERED_GAIN;
  const gearBonus = state.gear.includes("hobby gear") ? HOBBY_GEAR_BONUS : 0;
  const gain = practiceGain + gearBonus;
  const hobbies = { ...state.hobbies, [hobby]: Math.min(HOBBY_MAX_SKILL, skill + gain) };
  const hobbySessions = { ...state.hobbySessions, [hobby]: sessions + 1 };
  const mood = g.life?.mood ?? DEFAULT_MOOD;
  let next = updateMood(g, Math.max(0, STARTING_MOOD_FLOOR - mood) + HOBBY_MOOD_BONUS);
  next = updateState(next, { hobbies, hobbySessions });
  return next;
}

export function buyItem(g, item) {
  const items = {
    hobbyGear: { cost: HOBBY_GEAR_COST, gear: "hobby kit" },
    phone: { cost: PHONE_COST, gear: "phone" },
    laptop: { cost: LAPTOP_COST, gear: "laptop" },
    decor: { cost: DECOR_COST, gear: "decoration" },
    clothes: { cost: CLOTHES_COST, gear: "work clothes" },
    electronics: { cost: PHONE_COST, gear: "electronics" },
  };
  const purchase = items[item];
  if (!purchase || (g.money ?? 0) < purchase.cost) return g;
  let next = { ...g, money: (g.money ?? 0) - purchase.cost };
  const state = stateOf(g);
  const gear = [...state.gear, purchase.gear];
  const changes = { gear };
  if (item === "phone") changes.phone = true;
  if (item === "laptop") changes.laptop = true;
  if (item === "decor") changes.homeComfort = Math.min(HOME_COMFORT_MAX, state.homeComfort + HOME_COMFORT_PER_DECOR);
  if (item === "hobbyGear") changes.gear = [...gear, "hobby gear"];
  next = updateState(next, changes);
  return item === "decor" ? updateMood(next, DECOR_MOOD_BONUS) : next;
}

export function studyWithLaptop(g) {
  if (!stateOf(g).laptop) return g;
  return { ...g, knowledge: Math.min(MAX_STAT, (g.knowledge ?? DEFAULT_STAT) + LAPTOP_KNOWLEDGE_BONUS) };
}

export function energyDrink(g) {
  const state = stateOf(g);
  if ((g.money ?? 0) < ENERGY_DRINK_COST) return g;
  const tolerance = state.caffeineTolerance + CAFFEINE_TOLERANCE_PER_DRINK;
  let next = { ...g, money: (g.money ?? 0) - ENERGY_DRINK_COST,
    fatigue: Math.max(FATIGUE_MIN, (g.fatigue ?? 0) - ENERGY_DRINK_FATIGUE_RELIEF) };
  next = updateState(next, {
    caffeineTolerance: tolerance,
    energyDrinks: state.energyDrinks + 1,
    caffeineCrashAt: tolerance >= ENERGY_DRINK_DEPENDENCE
      ? clockDay(g) * NIGHT_CLOCK_HOURS + clockHour(g) + ENERGY_DRINK_HOURS : 0,
  });
  return log(next, "The energy drink gets you through the hour. Your tolerance keeps climbing.");
}

export function bingeEat(g) {
  let next = {
    ...g,
    life: { ...(g.life || {}), satiety: clamp((g.life?.satiety ?? DEFAULT_SATIETY) + BINGE_SATIETY, 0, MAX_MEAL_SATIETY) },
  };
  next = updateMood(next, BINGE_MOOD);
  return updateState(next, {
    bingeAfterCall: false,
    junkFoodToday: true,
    junkFoodStreak: stateOf(g).junkFoodStreak + 1,
  });
}

export function doomscroll(g) {
  const state = stateOf(g);
  const phonePenalty = state.phone ? PHONE_SCROLL_PENALTY : 0;
  let next = updateMood(g, -(DOOMSCROLL_MOOD + phonePenalty));
  next = { ...next, fatigue: clamp((next.fatigue ?? 0) + DOOMSCROLL_FATIGUE, FATIGUE_MIN, FATIGUE_MAX) };
  return updateState(next, { doomscrollSessions: state.doomscrollSessions + 1 });
}

export function drowsyDriving(g) {
  const debt = Math.max(0, stateOf(g).sleepDebt - SLEEP_DEBT_LIMIT);
  const adaptation = stateOf(g).nightAdaptation / NIGHT_ADAPTATION_MAX;
  return clamp(debt * MICRO_SLEEP_RISK_PER_HOUR * (1 - adaptation), 0, MAX_DRIVING_RISK);
}

const activity = (id, at, name, hours, run, extra = {}) => ({ id, at: [at], name, hours, run, ...extra });

const activities = [
  ...[
    ["mexican", "Mexican", "none"],
    ["east_asian", "East Asian", "none"],
    ["south_asian", "South Asian", "none"],
    ["american", "American", "none"],
    ["vegetarian_mexican", "Mexican", "vegetarian"],
    ["vegetarian_east_asian", "East Asian", "vegetarian"],
    ["vegetarian_south_asian", "South Asian", "vegetarian"],
    ["vegetarian_american", "American", "vegetarian"],
  ].map(([id, cuisine, diet]) => activity(`lifestyle_preferences_${id}`, "home",
    `Set ${diet === "vegetarian" ? "vegetarian" : "regular"} ${cuisine} food preferences`, QUICK_HOURS,
    (g) => setFoodPreferences(g, { cuisines: [cuisine], diet }),
    { block: (g) => stateOf(g).preferencesSet ? "Food preferences are already set" : null })),
  activity("lifestyle_groceries", "grocery", "Stock the kitchen", QUICK_HOURS, (g) => {
    if ((g.money ?? 0) < GROCERY_COST) return g;
    return updateState({ ...g, money: g.money - GROCERY_COST },
      { ingredients: stateOf(g).ingredients + GROCERY_INGREDIENTS });
  }),
  activity("lifestyle_cook", "home", "Cook a meal", HOME_HOURS, (g, rng) => cook(g, rng)),
  activity("lifestyle_leftovers", "home", "Eat leftovers", QUICK_HOURS, (g) => eatLeftovers(g)),
  ...Object.entries(RESTAURANTS).map(([id, meal]) => {
    const loc = { noodle: "noodleHouse", taqueria: "taqueria", deli: "mapleDeli",
      curry: "saffronCorner", tacoTruck: "luckyTacoTruck" }[id];
    return activity(`lifestyle_dine_${id}`, loc, `Eat at ${meal.name}`, RESTAURANT_HOURS,
      (g, rng) => dine(g, id, rng));
  }),
  ...[
    ["running", "park", "Run the river loop", 1], // Activity duration in hours: no anchor.
    ["cycling", "park", "Cycle the riverside path", 1], // Activity duration in hours: no anchor.
    ["swimming", "gym", "Swim laps", 1], // Activity duration in hours: no anchor.
    ["yoga", "home", "Follow a yoga session", 1], // Activity duration in hours: no anchor.
    ["weights", "gym", "Lift weights", 1.5], // Activity duration in hours: no anchor.
  ].map(([type, at, name, hours]) => activity(`lifestyle_exercise_${type}`, at, name, hours,
    (g, rng) => exercise(g, type, rng))),
  ...["gaming", "photography", "music", "reading", "art"].map((hobby) =>
    activity(`lifestyle_hobby_${hobby}`, "home", `Practice ${hobby}`, HOME_HOURS, (g) => practiceHobby(g, hobby))),
  activity("lifestyle_hobby_gear", "mall", "Buy a hobby kit", QUICK_HOURS, (g) => buyItem(g, "hobbyGear")),
  activity("lifestyle_movie", "cinema", "See a movie", LONG_HOURS, (g) => {
    if ((g.money ?? 0) < MOVIE_COST) return g;
    return updateMood({ ...g, money: g.money - MOVIE_COST }, MOVIE_MOOD);
  }, { days: MOVIE_DAYS, from: MOVIE_START }), // Appointment weekday and start hour: no anchor.
  activity("lifestyle_streaming", "home", "Watch a streaming episode", QUICK_HOURS, (g) => updateMood(g, STREAMING_MOOD),
    { days: MOVIE_DAYS, from: STREAMING_START }), // Appointment weekday and start hour: no anchor.
  activity("lifestyle_concert", "arena", "Attend a concert", LONG_HOURS, (g) => {
    if ((g.money ?? 0) < CONCERT_COST) return g;
    return updateMood({ ...g, money: g.money - CONCERT_COST }, CONCERT_MOOD);
  }, { days: CONCERT_DAYS, from: NIGHTLIFE_START }), // Appointment weekday and start hour: no anchor.
  activity("lifestyle_sports_bar", "bar", "Watch the game at the sports bar", LONG_HOURS, (g) => {
    if ((g.money ?? 0) < SPORTS_BAR_COST) return g;
    return updateMood({ ...g, money: g.money - SPORTS_BAR_COST }, SPORTS_BAR_MOOD);
  }, { days: CONCERT_DAYS, from: NIGHTLIFE_START }), // Appointment weekday and start hour: no anchor.
  activity("lifestyle_phone", "mall", "Upgrade your phone", QUICK_HOURS, (g) => buyItem(g, "phone")),
  activity("lifestyle_laptop", "mall", "Buy a study laptop", QUICK_HOURS, (g) => buyItem(g, "laptop")),
  activity("lifestyle_decor", "mall", "Buy a home decoration", QUICK_HOURS, (g) => buyItem(g, "decor")),
  activity("lifestyle_clothes", "mall", "Buy work clothes", QUICK_HOURS, (g) => buyItem(g, "clothes")),
  activity("lifestyle_electronics", "mall", "Browse electronics", QUICK_HOURS, (g) => buyItem(g, "electronics")),
  activity("lifestyle_energy_drink", "grocery", "Buy an energy drink", QUICK_HOURS, (g) => energyDrink(g)),
  activity("lifestyle_binge", "home", "Eat after a rough call", QUICK_HOURS, (g) => bingeEat(g),
    { block: (g) => stateOf(g).bingeAfterCall ? null : "Nothing has pushed you to binge eat" }),
  activity("lifestyle_doomscroll", "home", "Scroll through your phone", DOOMSCROLL_HOURS, (g) => doomscroll(g)),
  activity("lifestyle_study_laptop", "library", "Study with your laptop", LONG_HOURS,
    (g) => studyWithLaptop(g), {
      effects: { knowledge: STUDY_KNOWLEDGE },
      block: (g) => stateOf(g).laptop ? null : "You need a laptop for this study session",
    }),
];

function freshHookResult(g, changes = {}, top = {}) {
  const life = { ...(g.life || {}) };
  return { ...g, ...top, life: { ...life, lifestyle: { ...stateOf(g), ...changes } } };
}

const hooks = {
  hour(g) {
    const state = stateOf(g);
    const fatigue = g.fatigue ?? 0;
    const wasAsleep = state.previousFatigue === null || fatigue <= state.previousFatigue;
    let next = state.sleepHoursToday + (wasAsleep ? 1 : 0);
    const shiftMealMissed = Boolean(g.life?.onShift) && SHIFT_MEAL_HOURS.includes(clockHour(g)) &&
      (g.life?.satiety ?? DEFAULT_SATIETY) < SKIP_MEAL_SATIETY;
    const changes = {
      sleepHoursToday: next,
      previousFatigue: fatigue,
      skippedShiftMeals: state.skippedShiftMeals + (shiftMealMissed ? 1 : 0),
    };
    let out = freshHookResult(g, changes);
      const now = clockDay(g) * NIGHT_CLOCK_HOURS + clockHour(g);
    if (state.caffeineCrashAt && now >= state.caffeineCrashAt) {
      out = updateMood(out, -CAFFEINE_CRASH_MOOD);
      out = { ...out, fatigue: clamp((out.fatigue ?? 0) + CAFFEINE_CRASH_FATIGUE, FATIGUE_MIN, FATIGUE_MAX) };
      out = updateState(out, { caffeineCrashAt: 0, caffeineTolerance: Math.max(0, stateOf(out).caffeineTolerance - 1) });
      out = log(out, "The caffeine crash hits. You feel more tired than before.");
    }
    if (shiftMealMissed) out = updateMood(out, -SKIP_MEAL_MOOD);
    return out;
  },
  day(g) {
    const state = stateOf(g);
    const sleep = state.sleepHoursToday;
    const debt = sleep < SLEEP_TARGET
      ? state.sleepDebt + (SLEEP_TARGET - sleep)
      : Math.max(0, state.sleepDebt - ((sleep - SLEEP_TARGET) * SLEEP_DEBT_CLEAR_PER_HOUR));
    const adaptation = state.nightShiftToday
      ? Math.min(NIGHT_ADAPTATION_MAX, state.nightAdaptation + 1) : 0;
    const moodPenalty = debt > SLEEP_DEBT_LIMIT
      ? -MOOD_DEBT_PENALTY * (1 - adaptation / NIGHT_ADAPTATION_MAX) : 0;
    const rest = Math.min(MAX_DAILY_REST,
      state.homeComfort * DECOR_REST_FACTOR + state.weeklyHealth * DIET_REST_FACTOR);
    const next = freshHookResult(g, {
      sleepDebt: debt,
      sleepHoursToday: 0,
      previousFatigue: null,
      nightAdaptation: adaptation,
      nightShiftToday: false,
      junkFoodToday: false,
    }, { fatigue: clamp((g.fatigue ?? 0) - rest +
      (state.junkFoodStreak >= 3 ? JUNK_STREAK_FATIGUE : 0), FATIGUE_MIN, FATIGUE_MAX) });
    const withMood = updateMood(next, moodPenalty);
    return moodPenalty ? log(withMood, "Short sleep is catching up with you.") : withMood;
  },
  week(g) {
    const state = stateOf(g);
    const average = state.mealsThisWeek.length
      ? state.mealsThisWeek.reduce((sum, meal) => sum + meal.health, 0) / state.mealsThisWeek.length
      : state.weeklyHealth;
    return freshHookResult(g, {
      weeklyHealth: Math.round(average * 10),
      mealsThisWeek: [],
      exerciseLastWeek: state.exerciseThisWeek,
      exerciseThisWeek: WEEKLY_VOLUME_START,
      junkFoodStreak: state.junkFoodToday ? state.junkFoodStreak : 0,
    });
  },
  callDone(g, info = {}) {
    const badCall = info.died || info.correct === false;
    if (!badCall) return freshHookResult(g);
    let next = updateState(g, { bingeAfterCall: true, junkFoodToday: true });
    next = updateMood(next, -BAD_CALL_MOOD);
    return log(next, "After the call, you reach for food instead of taking a minute to decompress.");
  },
  shiftDone(g) {
    const state = stateOf(g);
    const hour = clockHour(g);
    const nightShift = hour >= NIGHT_START || hour < NIGHT_END;
    let next = freshHookResult(g, {
      nightShiftToday: state.nightShiftToday || nightShift,
      sickShifts: Math.max(0, state.sickShifts - (state.sickShifts > 0 ? 1 : 0)),
    });
    if (state.sickShifts > 0) {
      next = { ...next, money: (next.money ?? 0) - MISSED_SHIFT_COST };
      next = log(next, "Food poisoning costs you a shift's pay.");
    }
    return next;
  },
};

export function status(g) {
  const state = stateOf(g);
  const chips = [];
  if (state.sleepDebt > SLEEP_DEBT_LIMIT) chips.push({ label: `Sleep debt ${state.sleepDebt.toFixed(1)}h`, tone: "bad" });
  if (state.nightAdaptation > 0) chips.push({ label: "Night shift adjusted", tone: "good" });
  const hobby = Object.entries(state.hobbies).find(([, skill]) => skill > 0);
  if (hobby) chips.push({ label: `${hobby[0]} ${hobby[1].toFixed(1)}`, tone: "good" });
  if (state.fitnessInjury) chips.push({ label: "Training injury", tone: "warn" });
  if (state.sickShifts > 0) chips.push({ label: "Food poisoning", tone: "bad" });
  if (state.phone) chips.push({ label: "Phone upgraded", tone: "good" });
  if (state.homeComfort > 0) chips.push({ label: "Home comfort", tone: "good" });
  if (state.skippedShiftMeals > 0) chips.push({ label: "Skipped shift meals", tone: "warn" });
  if (state.doomscrollSessions > 0) chips.push({ label: "Doomscrolling", tone: "warn" });
  if (state.energyDrinks > 0) chips.push({ label: `Energy drinks ${state.energyDrinks}`, tone: "warn" });
  if (state.gear.includes("work clothes")) chips.push({ label: "New work clothes", tone: "good" });
  return chips;
}

const events = [
  E({ id: "lifestyle_shift_sleep", t: "The noon sunlight", at: "home", c: 0.25, // Event chance: no anchor.
    w: (g) => stateOf(g).sleepDebt > SLEEP_DEBT_LIMIT,
    l: ["You wake after a night shift and the apartment is bright. Your body has not caught up with the clock."],
    ch: [{ x: "Close the curtains and protect your sleep", e: { mood: 2 } }, // Effect values: no anchor.
      { x: "Get up and run errands", e: { fatigue: 4 } }] }), // Effect values: no anchor.
  E({ id: "lifestyle_station_vending", t: "The vending machine dinner", at: ["station", "ems4", "crosswind"], c: 0.2, // Event chance: no anchor.
    l: ["A late call runs into dinner. The vending machine has crackers, candy, and one sandwich that looks older than the rig."],
    ch: [{ x: "Eat the sandwich anyway", e: { satiety: 25, mood: -1 } }, // Effect values: no anchor.
      { x: "Wait until the call clears and find a meal", e: { mood: 1 } }] }), // Effect values: no anchor.
  E({ id: "lifestyle_hobby_photo", t: "A quiet photograph", at: ["park", "home"], c: 0.18, // Event chance: no anchor.
    w: (g) => (stateOf(g).hobbies.photography || 0) > 0,
    l: ["The river light catches the old footbridge just right. For once, you notice a detail without wondering if it is a scene."],
    ch: [{ x: "Take the picture and keep it for yourself", e: { mood: 5 } }, // Effect values: no anchor.
      { x: "Share it with a friend", e: { mood: 3 } }] }), // Effect values: no anchor.
];

export { LOCATIONS, GEO, RESTAURANTS, hooks, activities };
export default { id: "lifestyle", locations: LOCATIONS, geo: GEO, activities, jobs: {}, events, hooks, status };
