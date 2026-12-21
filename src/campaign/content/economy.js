import React from "react";
import { E } from "../events/dsl.js";

const DAYS_PER_YEAR = 112; // The campaign's four 28-day seasons.
const DAYS_PER_SEASON = 28; // The campaign's four equal seasons.
const DAYS_PER_WEEK = 7; // Weekday cycle used by the campaign calendar.
const INITIAL_DAY = 1; // First day in a new save.
const INITIAL_HOUR = 0; // Midnight fallback for older saves.
const MIN_INFLATION = -0.02; // no anchor
const MAX_INFLATION = 0.18; // no anchor
const DEFAULT_INFLATION = 0.03; // no anchor
const DEFAULT_UNEMPLOYMENT = 0.06; // no anchor
const DEFAULT_WAGE = 1; // Index baseline.
const DEFAULT_HOUSING = 1; // Index baseline.
const DAILY_DRIFT = 0.00008; // no anchor
const NOISE = 0.0015; // no anchor
const RECESSION_PROBABILITY = 0.003; // no anchor
const RECOVERY_PROBABILITY = 0.012; // no anchor
const RECOVERY_TO_STEADY_CHANCE = 0.02; // no anchor
const MIN_PHASE_DAYS = 42; // no anchor
const RECESSION_HOURS = 0.75; // no anchor
const NORMAL_HOURS = 1; // no anchor
const RECESSION_UNEMPLOYMENT = 0.0008; // no anchor
const NORMAL_UNEMPLOYMENT = 0.00015; // no anchor
const LAYOFF_CHANCE = 0.025; // no anchor
const BASE_ILLNESS_RISK = 0.002; // no anchor
const ILLNESS_DAYS = 2; // no anchor
const ILLNESS_FATIGUE = 8; // no anchor
const CROWD_INJURY_CHANCE = 0.08; // no anchor
const CROWD_STANDBY = 1; // no anchor
const EVENT_COST = 8; // no anchor
const EVENT_MOOD = 3; // no anchor
const DARK_THEFT_MULTIPLIER = 1.5; // no anchor
const DARK_SAFETY_MULTIPLIER = 1.35; // no anchor
const NORMAL_SAFETY_MULTIPLIER = 1; // no anchor
const MAX_NEWS = 6; // no anchor
const OPPORTUNITY_LIFETIME = 3; // no anchor
const SHIFT_REFERENCE_HOURS = 8; // no anchor
const APPLICATION_REPUTATION = 1; // no anchor
const INVITATION_MOOD = 2; // no anchor
const SALE_COST = 5; // no anchor
const SALE_PANTRY = 2; // no anchor
const DEFAULT_MOOD = 60; // no anchor
const RNG_UPPER_BOUND = 0.999999; // no anchor
const TRANSIT_STORM_DELAY = 0.5; // no anchor
const TRANSIT_RAIN_DELAY = 0.15; // no anchor
const BIKE_STORM_FACTOR = 0.45; // no anchor
const BIKE_SNOW_FACTOR = 0.55; // no anchor
const BIKE_RAIN_FACTOR = 0.8; // no anchor
const ATTENDANCE_STORM_FACTOR = 0.55; // no anchor
const ATTENDANCE_HEAT_FACTOR = 0.8; // no anchor
const ATTENDANCE_NORMAL_FACTOR = 1; // no anchor
const SMOKE_ILLNESS_MULTIPLIER = 2.5; // no anchor
const COLD_ILLNESS_MULTIPLIER = 1.8; // no anchor
const STORM_CALL_MULTIPLIER = 1.6; // no anchor
const HEAT_CALL_MULTIPLIER = 1.5; // no anchor
const SNOW_CALL_MULTIPLIER = 1.4; // no anchor
const WEATHER_LOG_CHANCE = 0.2; // no anchor

const WEATHER = {
  clear: { transit: 0, bike: 1, attendance: ATTENDANCE_NORMAL_FACTOR, illness: 1, calls: {} }, // no anchor
  rain: { transit: TRANSIT_RAIN_DELAY, bike: BIKE_RAIN_FACTOR, attendance: 0.9, illness: 1.1, calls: {} }, // no anchor
  snow: { transit: TRANSIT_STORM_DELAY, bike: BIKE_SNOW_FACTOR, attendance: 0.7, illness: COLD_ILLNESS_MULTIPLIER, // no anchor
    calls: { falls: SNOW_CALL_MULTIPLIER } },
  heat: { transit: 0, bike: 0.7, attendance: ATTENDANCE_HEAT_FACTOR, illness: 1.3, // no anchor
    calls: { heat: HEAT_CALL_MULTIPLIER } },
  cold: { transit: TRANSIT_RAIN_DELAY, bike: 0.75, attendance: 0.8, illness: COLD_ILLNESS_MULTIPLIER, calls: {} }, // no anchor
  storm: { transit: TRANSIT_STORM_DELAY, bike: BIKE_STORM_FACTOR, attendance: ATTENDANCE_STORM_FACTOR, illness: 1.4, // no anchor
    calls: { weather: STORM_CALL_MULTIPLIER } },
  smoke: { transit: 0, bike: 0.8, attendance: 0.75, illness: SMOKE_ILLNESS_MULTIPLIER, // no anchor
    calls: { respiratory: 1.5 } }, // no anchor
};

const WEATHER_BY_SEASON = [
  ["clear", "rain", "rain", "storm", "cold", "clear"], // Spring.
  ["clear", "clear", "heat", "heat", "storm", "rain"], // Summer.
  ["clear", "rain", "cold", "storm", "clear", "smoke"], // Fall.
  ["clear", "cold", "cold", "snow", "snow", "storm"], // Winter.
];

const PUBLIC_EVENTS = [
  { name: "Riverside Fall Festival", place: "park", season: 2, weekDay: 5 }, // no anchor
  { name: "Town election night", place: "college", season: 2, weekDay: 1 }, // no anchor
  { name: "Northwood home game", place: "arena", season: 0, weekDay: 5 }, // no anchor
  { name: "Arena concert", place: "arena", season: 1, weekDay: 4 }, // no anchor
  { name: "Main Street parade", place: "coffee", season: 3, weekDay: 6 }, // no anchor
];

const OPPORTUNITY_TEMPLATES = [
  { id: "grocery-sale", title: "Market produce sale", benefit: "groceries", at: ["grocery"] },
  { id: "clinic-application", title: "Clinic aide applications open", benefit: "reputation", at: ["home", "library", "coffee"] },
  { id: "crew-invitation", title: "A crew member invites you to dinner", benefit: "mood", at: ["home", "coffee"] },
];

const DISRUPTIONS = [
  { name: "power outage", places: ["library", "coffee"], modes: [] },
  { name: "water-main repair", places: ["grocery"], modes: [] },
  { name: "wildfire smoke advisory", places: ["park"], modes: ["bike"] },
  { name: "road closure", places: ["arena", "hospital"], modes: ["bus", "car"] },
  { name: "temporary business closure", places: ["diner"], modes: [] },
];

const DEFAULT_ECONOMY = {
  inflation: DEFAULT_INFLATION,
  unemployment: DEFAULT_UNEMPLOYMENT,
  wage: DEFAULT_WAGE,
  housing: DEFAULT_HOUSING,
  phase: "steady",
  phaseDays: 0, // no anchor
  hoursMultiplier: NORMAL_HOURS,
  layoffs: 0, // no anchor
  weather: "clear",
  weatherDay: 0, // no anchor
  eventDay: 0, // no anchor
  attendance: 0, // no anchor
  standbyDemand: 0, // no anchor
  disruption: null,
  opportunities: [],
  illnessUntil: 0, // no anchor
};

const lifeOf = (g) => g?.life || {};
const stateOf = (g) => ({ ...DEFAULT_ECONOMY, ...(lifeOf(g).economy || {}) });
const dayOf = (g) => lifeOf(g).day ?? INITIAL_DAY;
const hourOf = (g) => lifeOf(g).hour ?? INITIAL_HOUR;
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const rand = (rng) => Math.min(RNG_UPPER_BOUND, Math.max(0, rng())); // no anchor
const replaceState = (g, state) => ({
  ...g,
  life: { ...lifeOf(g), economy: state },
});
const addLog = (g, text) => ({
  ...g,
  life: { ...lifeOf(g), log: [...(lifeOf(g).log || []), { day: dayOf(g), hour: hourOf(g), text }] },
});
const seasonOf = (day) => Math.floor(((day - INITIAL_DAY) % DAYS_PER_YEAR) / DAYS_PER_SEASON);
const weekday = (day) => (day - INITIAL_DAY) % DAYS_PER_WEEK;

export function priceIndex(g) {
  const state = stateOf(g);
  return Math.max(0.5, state.housing * 0.4 + (1 + state.inflation) * 0.6); // no anchor
}

export function wageIndex(g) {
  return stateOf(g).wage;
}

export function weatherOf(g) {
  const state = stateOf(g);
  const kind = state.weatherDay && state.weatherDay !== dayOf(g) ? "clear" : state.weather;
  return { kind, ...(WEATHER[kind] || WEATHER.clear) };
}

export function isDark(g) {
  const day = ((dayOf(g) - INITIAL_DAY) % DAYS_PER_YEAR) + 1; // no anchor
  const seasonal = Math.sin((2 * Math.PI * (day - 70)) / DAYS_PER_YEAR); // no anchor
  const sunrise = 7 - seasonal; // Approximate seasonal daylight, no anchor.
  const sunset = 17 + seasonal; // Approximate seasonal daylight, no anchor.
  return hourOf(g) < sunrise || hourOf(g) >= sunset;
}

export function parkingTheftRisk(g, baseRisk = 0.03) { // no anchor
  return baseRisk * (isDark(g) ? DARK_THEFT_MULTIPLIER : 1); // no anchor
}

export function safetyEventRisk(g, baseRisk = 0.02) { // no anchor
  return baseRisk * (isDark(g) ? DARK_SAFETY_MULTIPLIER : NORMAL_SAFETY_MULTIPLIER); // no anchor
}

export function travelImpact(g, mode) {
  const weather = weatherOf(g);
  const state = stateOf(g);
  const disruption = state.disruption;
  const blocked = Boolean(disruption?.modes?.includes(mode));
  return {
    blocked,
    hoursMultiplier: 1 + (mode === "bus" || mode === "car" ? weather.transit : 0), // no anchor
    bikeUseMultiplier: mode === "bike" ? weather.bike : 1, // no anchor
  };
}

export function attendanceFactor(g) {
  const state = stateOf(g);
  const sick = state.illnessUntil >= dayOf(g);
  return weatherOf(g).attendance * (sick ? 0.5 : 1); // no anchor
}

export function illnessRisk(g) {
  return BASE_ILLNESS_RISK * weatherOf(g).illness;
}

export function callMix(g, category) {
  return weatherOf(g).calls[category] || 1; // no anchor
}

export function standbyDemand(g) {
  return stateOf(g).standbyDemand;
}

export function currentEvent(g) {
  const state = stateOf(g);
  return state.eventDay === dayOf(g) ? PUBLIC_EVENTS.find((event) =>
    event.season === seasonOf(dayOf(g)) && event.weekDay === weekday(dayOf(g))) || null : null;
}

export function newsHeadlines(g) {
  const state = stateOf(g);
  const headlines = [];
  if (state.phase === "recession") headlines.push("Local employers cut hours as recession deepens.");
  if (state.unemployment > 0.1) headlines.push("Job seekers face a tighter local market."); // no anchor
  if (state.inflation > 0.08) headlines.push("Households feel the pressure of rising prices."); // no anchor
  headlines.push(`${weatherOf(g).kind[0].toUpperCase()}${weatherOf(g).kind.slice(1)} weather shapes today's commute.`); // no anchor
  if (state.disruption) headlines.push(`Repairs and delays reported: ${state.disruption.name}.`);
  const event = currentEvent(g);
  if (event) headlines.push(`${event.name} draws visitors to ${event.place}.`);
  const publicMisdeed = (lifeOf(g).publicMisdeeds || []).find((entry) => entry.public) ||
    (lifeOf(g).conduct?.record || []).find((entry) => entry.public);
  if (publicMisdeed) headlines.push(`Public report raises questions about a local responder's ${publicMisdeed.offense}.`);
  if (state.attendance > 0) headlines.push("Local event attendance has raised demand for EMS standby coverage."); // no anchor
  return headlines.slice(0, MAX_NEWS); // no anchor
}

export function applyForOpportunity(g, opportunityId) {
  const state = stateOf(g);
  const opportunity = state.opportunities.find((entry) => entry.id === opportunityId);
  if (!opportunity || opportunity.expires < dayOf(g)) return g;
  let next = replaceState(g, {
    ...state,
    opportunities: state.opportunities.filter((entry) => entry.id !== opportunityId),
  });
  if (opportunity.benefit === "groceries") {
    next = { ...next, money: (next.money || 0) - SALE_COST }; // no anchor
    next = { ...next, life: { ...next.life, pantry: (next.life.pantry || 0) + SALE_PANTRY } }; // no anchor
  } else if (opportunity.benefit === "reputation") {
    next = { ...next, reputation: (next.reputation || 0) + APPLICATION_REPUTATION }; // no anchor
  } else if (opportunity.benefit === "mood") {
    next = { ...next, life: { ...next.life, mood: (next.life.mood ?? DEFAULT_MOOD) + INVITATION_MOOD } };
  }
  return addLog(next, `You followed up on ${opportunity.title.toLowerCase()}.`);
}

export function attendPublicEvent(g, rng = Math.random) {
  const event = currentEvent(g);
  if (!event || (g.money || 0) < EVENT_COST) return g; // no anchor
  let state = stateOf(g);
  state = { ...state, attendance: state.attendance + 1, standbyDemand: state.standbyDemand + CROWD_STANDBY }; // no anchor
  let next = replaceState({ ...g, money: (g.money || 0) - EVENT_COST }, state); // no anchor
  next = {
    ...next,
    life: { ...next.life, mood: (next.life.mood ?? DEFAULT_MOOD) + EVENT_MOOD },
  };
  next = addLog(next, `You attended ${event.name}. EventMed requested extra standby coverage.`);
  if (rand(rng) < CROWD_INJURY_CHANCE * (2 - attendanceFactor(g))) next = crowdInjury(next); // no anchor
  return next;
}

export function crowdInjury(g) {
  const state = stateOf(g);
  let next = replaceState(g, { ...state, standbyDemand: state.standbyDemand + CROWD_STANDBY });
  return addLog(next, "A crowd member was injured. EventMed increased its EMS standby request.");
}

export function publicMisdeed(g, offense) {
  const life = lifeOf(g);
  return {
    ...g,
    life: { ...life, publicMisdeeds: [...(life.publicMisdeeds || []), { offense, public: true, day: dayOf(g) }] },
  };
}

function chooseWeather(day, rng) {
  const options = WEATHER_BY_SEASON[seasonOf(day)];
  return options[Math.floor(rand(rng) * options.length)];
}

function chooseDisruption(rng) {
  return rand(rng) < 0.18 ? DISRUPTIONS[Math.floor(rand(rng) * DISRUPTIONS.length)] : null; // no anchor
}

function makeOpportunity(day, rng) {
  if (rand(rng) > 0.14) return null; // no anchor
  const template = OPPORTUNITY_TEMPLATES[Math.floor(rand(rng) * OPPORTUNITY_TEMPLATES.length)];
  return { ...template, expires: day + OPPORTUNITY_LIFETIME };
}

function updateEconomy(state, rng) {
  const phaseDays = state.phaseDays + 1; // no anchor
  let phase = state.phase;
  if (phaseDays >= MIN_PHASE_DAYS) {
    if (phase === "recession" && rand(rng) < RECOVERY_PROBABILITY) phase = "recovery";
    else if (phase === "recovery" && rand(rng) < RECOVERY_TO_STEADY_CHANCE) phase = "steady";
    else if (phase === "steady" && rand(rng) < RECESSION_PROBABILITY) phase = "recession";
  }
  const recession = phase === "recession";
  const unemployment = clamp(state.unemployment +
    (recession ? RECESSION_UNEMPLOYMENT : -NORMAL_UNEMPLOYMENT) +
    (rand(rng) - 0.5) * NOISE, 0.02, 0.2); // no anchor
  const inflation = clamp(state.inflation + DAILY_DRIFT + (rand(rng) - 0.5) * NOISE, // no anchor
    MIN_INFLATION, MAX_INFLATION); // no anchor
  const wage = Math.max(0.75, state.wage + (inflation * 0.01) - (recession ? 0.0005 : 0.0001)); // no anchor
  const housing = Math.max(0.75, state.housing + (inflation * 0.003)); // no anchor
  return {
    ...state, phase, phaseDays: phase === state.phase ? phaseDays : 0, // no anchor
    inflation, unemployment, wage, housing,
    hoursMultiplier: recession ? RECESSION_HOURS : NORMAL_HOURS,
    layoffs: recession ? Math.max(1, Math.round(unemployment * 10)) : 0, // no anchor
  };
}

function dailyWeatherEffects(g, state, rng) {
  let next = replaceState(g, state);
  if (rand(rng) < illnessRisk(next)) {
    const updated = { ...stateOf(next), illnessUntil: dayOf(g) + ILLNESS_DAYS };
    next = replaceState(next, updated);
    next = { ...next, fatigue: Math.min(100, (next.fatigue || 0) + ILLNESS_FATIGUE) }; // no anchor
    next = addLog(next, "You came down with a mild illness and need extra rest.");
  } else if (state.illnessUntil >= dayOf(g)) {
    next = addLog(next, "Your mild illness is lingering. Take it easy where you can.");
  }
  if (rand(rng) < WEATHER_LOG_CHANCE) next = addLog(next, `Today's forecast calls for ${state.weather}.`);
  return next;
}

function updateOpportunities(state, day, rng) {
  const active = state.opportunities.filter((entry) => entry.expires >= day);
  const generated = makeOpportunity(day, rng);
  return generated && !active.some((entry) => entry.id === generated.id)
    ? [...active, generated] : active;
}

export function dailyHook(g, rng = Math.random) {
  const day = dayOf(g);
  const previous = stateOf(g);
  let state = updateEconomy(previous, rng);
  state = {
    ...state,
    weather: chooseWeather(day, rng),
    weatherDay: day,
    eventDay: day,
    disruption: chooseDisruption(rng),
    opportunities: updateOpportunities(state, day, rng),
  };
  let next = dailyWeatherEffects(g, state, rng);
  if (state.disruption) next = addLog(next, `A ${state.disruption.name} is affecting town today.`);
  if (state.phase === "recession" && previous.phase !== "recession") {
    next = addLog(next, "The local economy entered a recession. Employers are cutting hours and posting fewer shifts.");
  }
  return next;
}

export function weeklyHook(g, rng = Math.random) {
  const state = stateOf(g);
  if (state.phase !== "recession" || rand(rng) >= LAYOFF_CHANCE * Math.max(1, state.layoffs)) return g; // no anchor
  const jobs = lifeOf(g).jobs || [];
  if (!jobs.length) return g;
  const laidOff = jobs[Math.floor(rand(rng) * jobs.length)];
  const next = {
    ...g,
    life: { ...lifeOf(g), jobs: jobs.filter((jobId) => jobId !== laidOff) },
  };
  return addLog(next, `Your employer eliminated the ${laidOff} position during the downturn.`);
}

export function shiftHook(g, jobId) {
  const state = stateOf(g);
  if (state.hoursMultiplier >= NORMAL_HOURS) return g;
  const hoursSaved = Math.max(1, Math.round(SHIFT_REFERENCE_HOURS * (1 - state.hoursMultiplier))); // no anchor
  return addLog(g, `Your ${jobId} shift was shortened by ${hoursSaved} hours during the downturn.`);
}

export function hoursForShift(g, scheduledHours) {
  return scheduledHours * stateOf(g).hoursMultiplier;
}

const placeBlock = (placeId) => (g) => {
  const disruption = stateOf(g).disruption;
  return disruption?.places?.includes(placeId) ? `Closed today due to ${disruption.name}.` : null;
};

function opportunityBlock(id) {
  return (g) => {
    const state = stateOf(g);
    const opportunity = state.opportunities.find((entry) => entry.id === id && entry.expires >= dayOf(g));
    if (!opportunity) return "This opportunity has expired.";
    for (const place of opportunity.at) {
      const reason = placeBlock(place)(g);
      if (reason) return reason;
    }
    return null;
  };
}

function eventBlock(g) {
  const event = currentEvent(g);
  if (!event) return "There is no public event today.";
  if (lifeOf(g).location !== event.place) return `Today's event is at ${event.place}.`;
  if ((g.money || 0) < EVENT_COST) return "You cannot afford the event entry fee."; // no anchor
  return stateOf(g).disruption?.places?.includes(event.place) ? "The event site is closed today." : null;
}

const opportunityActivities = OPPORTUNITY_TEMPLATES.map((opportunity) => ({
  id: `economy-${opportunity.id}`,
  at: opportunity.at,
  name: opportunity.title,
  hours: 0.25, // no anchor
  desc: "Respond before this opportunity expires.",
  block: opportunityBlock(opportunity.id),
  run: (g) => applyForOpportunity(g, opportunity.id),
}));

const activities = [
  {
    id: "economy-attend-event", at: ["arena", "park", "college"], name: "Attend today's public event",
    hours: 2, effects: {}, desc: "Join the crowd and support local event staff.", // no anchor
    block: eventBlock, run: attendPublicEvent,
  },
  ...opportunityActivities,
];

function NewsPanel({ g, onClose }) {
  const headlines = newsHeadlines(g);
  return React.createElement("section", { "aria-label": "Local news", style: { padding: 18, background: "#111820", color: "#f3f1e9" } }, // no anchor
    React.createElement("button", { onClick: onClose, type: "button" }, "Close"),
    React.createElement("h2", null, "Northwood local news"),
    ...headlines.map((headline, index) => React.createElement("p", { key: `${index}-${headline}` }, headline)));
}

const events = [
  E({
    id: "economy-public-event",
    t: "A busy public event",
    at: "any",
    c: 1, // no anchor
    w: (g) => Boolean(currentEvent(g)),
    l: ["The town center is busy with a scheduled public event. EventMed is requesting extra standby coverage."],
    ch: [{ x: "Offer to help with event standby.", r: ["You let the event staff know you are available."], e: { mood: 1 } }], // no anchor
  }),
  E({
    id: "economy-dark-walk",
    t: "A quiet walk home",
    at: "any",
    c: 0.04, // no anchor
    w: (g) => isDark(g),
    l: ["The street is quiet, and the walk home feels less comfortable after dark."],
    ch: [{ x: "Keep to the lit streets.", r: ["You stay on the main road where there are more people around."] }],
  }),
];

const pack = {
  id: "economy",
  locations: {},
  geo: {},
  activities,
  jobs: {},
  events,
  hooks: {
    day: dailyHook,
    week: weeklyHook,
    shiftDone: shiftHook,
  },
  status(g) {
    const state = stateOf(g);
    return [
      { label: `Weather: ${state.weather}`, tone: state.weather === "storm" || state.weather === "snow" ? "warn" : "good" },
      { label: `Economy: ${state.phase}`, tone: state.phase === "recession" ? "bad" : "good" },
      ...(state.opportunities.length ? [{ label: `${state.opportunities.length} open opportunity`, tone: "warn" }] : []),
    ];
  },
  panels: { news: NewsPanel },
};

export default pack;
