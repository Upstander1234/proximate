import pack, {
  attendanceFactor, callMix, crowdInjury, dailyHook, hoursForShift, illnessRisk, isDark, newsHeadlines,
  parkingTheftRisk, priceIndex, publicMisdeed, safetyEventRisk, shiftHook, standbyDemand,
  travelImpact, wageIndex, weatherOf, weeklyHook,
} from "../campaign/content/economy.js";

let passed = 0;
let failed = 0;
const check = (condition, name, detail = "") => {
  if (condition) passed += 1;
  else failed += 1;
  console.log(`${condition ? "PASS" : "FAIL"}  ${name}${detail ? `: ${detail}` : ""}`);
};
const base = (overrides = {}) => ({
  level: "layperson",
  fatigue: 10,
  money: 250,
  reputation: 0,
  ...overrides,
  life: {
    day: 1,
    hour: 8,
    location: "home",
    jobs: ["patrol"],
    log: [],
    ...overrides.life,
  },
});
const seeded = (seed) => {
  let value = seed;
  return () => {
    value = (value * 48271) % 2147483647;
    return value / 2147483647;
  };
};
const copy = (value) => structuredClone(value);
const originalLocations = new Set([
  "home", "station", "library", "gym", "diner", "park", "arena", "dispatch", "hospital", "crosswind",
  "ems4", "lecture", "college", "rescue", "thrift", "mall", "coffee", "grocery", "bar", "dealership", "bikeshop",
]);
const textValues = (value, found = []) => {
  if (typeof value === "string") found.push(value);
  else if (Array.isArray(value)) value.forEach((entry) => textValues(entry, found));
  else if (value && typeof value === "object") Object.values(value).forEach((entry) => textValues(entry, found));
  return found;
};

let g = base({ life: { day: 80, hour: 12, economy: {
  inflation: 0.05, unemployment: 0.07, wage: 1.1, housing: 1.2, phase: "steady",
  phaseDays: 50, hoursMultiplier: 1, layoffs: 0, weather: "clear", weatherDay: 0,
  eventDay: 0, attendance: 0, standbyDemand: 0, disruption: null, opportunities: [], illnessUntil: 0,
} } });
const initialPrice = priceIndex(g);
const initialWage = wageIndex(g);
const dayResult = dailyHook(g, seeded(41));
check(dayResult.life.economy.inflation !== g.life.economy.inflation &&
  (dayResult.life.economy.phaseDays > g.life.economy.phaseDays ||
    dayResult.life.economy.phase !== g.life.economy.phase), "economy advances as a slow state machine");
const recovery = dailyHook({ life: { day: 80, economy: { phase: "recession", phaseDays: 42 } } }, () => 0);
const steady = dailyHook({ life: { day: 80, economy: { phase: "recovery", phaseDays: 42 } } }, () => 0);
check(recovery.life.economy.phase === "recovery" && steady.life.economy.phase === "steady",
  "recession cycle can recover and return to steady conditions");
check(priceIndex({ life: { economy: { inflation: 0.1, housing: 1.2 } } }) > initialPrice &&
  wageIndex({ life: { economy: { wage: 1.3 } } }) > initialWage, "inflation and wages affect exported indices");
check(dayResult.life.economy.hoursMultiplier === 1 ||
  (dayResult.life.economy.phase === "recession" && dayResult.life.economy.hoursMultiplier < 1),
"recession state exposes shorter work hours");
g = { ...g, life: { ...g.life, economy: { ...g.life.economy, phase: "recession", hoursMultiplier: 0.75 } } };
const shortened = shiftHook(g, "patrol");
check(shortened.life.log.at(-1).text.includes("shortened"), "recession shift hook reports cut hours");
check(hoursForShift(g, 8) < 8, "recession reduces scheduled shift duration");
const layoffG = { ...g, life: { ...g.life, economy: { ...g.life.economy, phase: "recession" } } };
const laidOff = weeklyHook(layoffG, () => 0);
check(laidOff.life.jobs.length === 0, "recession can trigger an actual layoff");
check(pack.status(g).some((entry) => entry.label.includes("recession")), "economy state appears in HUD status");

const snow = { life: { day: 110, hour: 8, economy: { weather: "snow", disruption: null } } };
check(weatherOf(snow).kind === "snow" && travelImpact(snow, "bus").hoursMultiplier > 1 &&
  travelImpact(snow, "bike").bikeUseMultiplier < 1, "snow affects transit and bike use");
check(attendanceFactor(snow) < 1 && illnessRisk(snow) > 0.002 && callMix(snow, "falls") > 1,
  "weather affects attendance, illness and EMS call mix");
const clear = { life: { day: 110, hour: 8, economy: { weather: "clear", weatherDay: 110 } } };
check(travelImpact(clear, "bus").hoursMultiplier === 1 && attendanceFactor(clear) === 1 &&
  callMix(clear, "falls") === 1, "clear weather leaves ordinary travel and call mix unchanged");
const weatherResult = dailyHook({ life: { day: 110, hour: 8, log: [] } }, seeded(12));
check(weatherResult.life.economy.weatherDay === 110 &&
  WEATHER_NAME_CHECK(weatherResult.life.economy.weather), "daily weather is season-specific and recorded");
function WEATHER_NAME_CHECK(name) {
  return ["clear", "rain", "snow", "heat", "cold", "storm", "smoke"].includes(name);
}
const disruption = { life: { day: 4, hour: 8, economy: { disruption: { name: "repairs", places: ["grocery"], modes: ["bus"] } } } };
check(travelImpact(disruption, "bus").blocked && pack.activities
  .find((activity) => activity.id === "economy-grocery-sale").block({
    ...disruption,
    life: { ...disruption.life, economy: { ...disruption.life.economy, opportunities: [
      { id: "grocery-sale", expires: 5, at: ["grocery"] },
    ] } },
  }).toLowerCase().includes("closed"),
"disruptions block named travel modes and places");
check(!travelImpact({ life: { economy: { disruption: null } } }, "bus").blocked,
  "ordinary transit stays available without a disruption");

const dark = { life: { day: 4, hour: 23, economy: {} } };
const daylight = { life: { day: 4, hour: 12, economy: {} } };
check(isDark(dark) && !isDark(daylight), "daylight changes with the clock");
check(parkingTheftRisk(dark) > parkingTheftRisk(daylight) &&
  safetyEventRisk(dark) > safetyEventRisk(daylight), "darkness raises safety and parking theft risk");

const eventDay = { life: { day: 1 + (2 * 28) + 5, hour: 18, economy: {
  weather: "clear", eventDay: 1 + (2 * 28) + 5, attendance: 0, standbyDemand: 0, opportunities: [],
}, location: "park" }, money: 100 };
check(pack.activities.find((activity) => activity.id === "economy-attend-event").block(eventDay) === null,
  "dated public event unlocks its attendance activity");
check(pack.activities.find((activity) => activity.id === "economy-attend-event").block({
  ...eventDay, life: { ...eventDay.life, day: 2 },
}) !== null, "public event activity stays closed on other dates");
const attended = pack.activities.find((activity) => activity.id === "economy-attend-event").run(eventDay, () => 0.99);
check(attended.life.economy.attendance === 1 && standbyDemand(attended) >= 1,
  "public attendance increases activity and EMS standby state");
const injured = crowdInjury(eventDay);
check(standbyDemand(injured) > standbyDemand(eventDay) &&
  injured.life.log.at(-1).text.includes("injured"), "crowd injury hook raises standby demand");
check(pack.events.some((event) => event.id === "economy-public-event"), "scheduled public event has a story hook");

const newsState = { life: { day: 20, hour: 9, publicMisdeeds: [{ offense: "fare evasion", public: true }], economy: {
  phase: "recession", unemployment: 0.12, inflation: 0.1, weather: "rain", weatherDay: 20,
  eventDay: 0, disruption: { name: "road closure" }, opportunities: [],
} } };
check(newsHeadlines(newsState).length >= 4 &&
  newsHeadlines(newsState).some((headline) => headline.includes("fare evasion")), "news reflects world state and public misdeeds");
check(!newsHeadlines(base()).some((headline) => headline.includes("fare evasion")),
  "private misdeeds stay out of public news");
check(newsHeadlines(publicMisdeed(base(), "fare evasion")).some((headline) => headline.includes("fare evasion")),
  "public misdeeds become reportable news");
check(typeof pack.panels.news === "function", "news panel renders generated headlines");

const expiry = { ...base(), life: { ...base().life, day: 9, economy: { opportunities: [
  { id: "clinic-application", title: "Clinic aide applications open", benefit: "reputation", expires: 10,
    at: ["home", "library", "coffee"] },
], weather: "clear" } } };
const application = pack.activities.find((activity) => activity.id === "economy-clinic-application");
check(application.block(expiry) === null && application.run(expiry).reputation > expiry.reputation,
  "open application changes player state before expiry");
check(application.block({ ...expiry, life: { ...expiry.life, day: 11 } }) !== null,
  "expired opportunity becomes unavailable");
const invitation = pack.activities.find((activity) => activity.id === "economy-crew-invitation");
const inviteState = { ...base(), life: { ...base().life, day: 9, mood: 40, economy: { opportunities: [
  { id: "crew-invitation", title: "A crew member invites you to dinner", benefit: "mood", expires: 10,
    at: ["home", "coffee"] },
] } } };
check(invitation.run(inviteState).life.mood > inviteState.life.mood,
  "invitation opportunity changes mood while active");
check(pack.activities.some((activity) => activity.id === "economy-grocery-sale") &&
  pack.activities.some((activity) => activity.id === "economy-crew-invitation"),
"sales and invitations are time-sensitive activity opportunities");

check(pack.activities.every((activity) => activity.at.every((place) => originalLocations.has(place) ||
  Object.hasOwn(pack.locations, place))), "every activity place exists");
check(Object.keys(pack.locations).every((place) => Object.hasOwn(pack.geo, place)),
  "every new place has map coordinates");
check(Object.values(pack.hooks).every((hook) => {
  const original = base({ life: { day: 82, hour: 23, jobs: ["patrol"], economy: { phase: "recession" } } });
  const before = copy(original);
  hook(original, seeded(5));
  return JSON.stringify(original) === JSON.stringify(before);
}), "all hooks are pure with initialized economy state");
check(Object.values(pack.hooks).every((hook) => {
  const original = base();
  const before = copy(original);
  hook(original, seeded(5));
  return JSON.stringify(original) === JSON.stringify(before);
}), "all hooks tolerate a missing economy key without mutation");
check(!textValues(pack).some((text) => /[\u2013\u2014]/u.test(text)) &&
  !textValues({ log: dayResult.life.log }).some((text) => /[\u2013\u2014]/u.test(text)),
"player-facing text contains no em or en dashes");
check(initialPrice > 0 && illnessRisk({ life: { economy: { weather: "clear" } } }) > 0,
  "economy and weather readers have safe defaults");

console.log(`${passed} passed, ${failed} failed`);
if (failed) process.exitCode = 1;
