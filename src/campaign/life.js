// Zero-To-Hero's open week: a clock, a small town, needs that drain by the hour, slow stats that grow
// with diminishing returns, weekly rent, and EMS jobs whose shifts are fixed appointments. Pure data and
// functions (no React), so the rules can be tested from Node (src/scripts/verifyLifeLoop.mjs).
//
// Structure borrowed from life-sim games (a clock-and-calendar town with timed activities, fast needs vs
// slow attributes, bills that force a work rhythm, jobs with a readiness check and a weekly review,
// appointments that cost you if missed). Every name, number and place here is Proximate's own.
//
// State lives in g.life (carried across shifts):
//   { day, hour, location, satiety, mood, rentDueDay, rentLate, jobs:[id], worked:{id:day},
//     missesThisWeek:{id:n}, career:{id:points}, storyPending, log:[{day,hour,text}] }
// Energy is NOT stored here: it is 100 - g.fatigue, so the campaign's existing fatigue (which the call
// engine already reads) stays the one truth. Provider level is g.level (scope.js LEVELS).

import { clampFatigue } from "./core.js";
import { COLD_TIRE, CONF_PER_STYLE, DIRT_WORKOUT, DIRT_PER_HOUR, FATIGUE_PER_COMFORT, FILTHY, LAUNDRY, MOOD_PER_WARMTH_MISS, REP_PER_PRO,
  SOCIAL_MOOD_PER_STYLE, launder, receiveDeliveries, soil, starterCloset, warmthMiss, wornStats } from "./clothing.js";
import { PACKS } from "./content/index.js";
import { applyWageSweep } from "./content/finance.js";
import { activityShown, gateReason, placeGate } from "./gates.js";
import { GEO, arrive, depart, modesFor, parkingPlan, payTickets, suspendLicense, tripOutcome, weeklyTransport, availableVehicle } from "./transport.js";
import { JAIL_HOURS, backgroundBlock, banned, boardHold, courtMissed, courtVisible, cravingMoodPerHour, crashing, drugTest,
  employerBlock, fareEvasion, focusMult, hungover, intoxicated, payFines, randomTestDue, shoplift, testConsequence,
  trafficStop, useSubstance as applySubstanceUse, buyIllegal, attendCourt } from "./conduct.js";
import { scale } from "./content/difficulty.js";
import { logActivityNotes } from "./activityNotes.js";

export const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
// Calendar: 28-day seasons, four to a year. Day 1 is Monday, Spring, Year 1.
export const SEASONS = ["Spring", "Summer", "Fall", "Winter"];
export const SEASON_DAYS = 28;
export const YEAR_DAYS = SEASON_DAYS * 4;
export const seasonIndex = (day) => Math.floor(((day - 1) % YEAR_DAYS) / SEASON_DAYS);
export const seasonOf = (day) => SEASONS[seasonIndex(day)];
export const yearOf = (day) => Math.floor((day - 1) / YEAR_DAYS) + 1;
export const dayOfSeason = (day) => ((day - 1) % SEASON_DAYS) + 1;
export const dateText = (day) => `${DAYS[(day - 1) % 7]}, ${seasonOf(day)} ${dayOfSeason(day)}, Year ${yearOf(day)}`;
export const ageOn = (day, birthDay) => Math.max(0, Math.floor((day - birthDay) / YEAR_DAYS));
export const OPENING_DAY = 57;
const OPENING_BIRTH_DAY = OPENING_DAY - 18 * YEAR_DAYS;
/** First day of the next season (term starts). */
export const nextSeasonStart = (day) => (Math.floor((day - 1) / SEASON_DAYS) + 1) * SEASON_DAYS + 1;
export const RENT = 150; // per week, due Sunday night
export const LATE_FEE = 25;
export const LOW_MOOD = 30; // warn once on the way down, well before the single digits
/** Unpaid rent and late fees. Saves from before rentOwed only counted late weeks. */
export const arrearsOf = (life) => life.rentOwed ?? (life.rentLate || 0) * RENT;
export const cents = (x) => Math.round(x * 100) / 100;
/** A money amount as the player reads it: "$8.40". */
export const usd = (x) => `$${cents(x || 0).toFixed(2)}`;
/** What a money effect really moves: difficulty scales costs, never pay. */
export const scaledMoney = (g, amount) => (amount < 0 ? amount * scale(g, "cost") : amount);
export const BEDTIME = 20, NIGHT_END = 5;
export const bedtime = (hour) => { const h = ((hour % 24) + 24) % 24; return h >= BEDTIME || h < NIGHT_END; };
/** The calendar starts on internal day 57 (the first day of fall); players count from day 1. */
export const displayDay = (day) => day - OPENING_DAY + 1;
export const GRACE_HOURS = 1; // how late you can start a shift
export const STAT_SOFT_CAP = 25;
export const STAT_HARD_CAP = 50;
const LEVEL_N = { layperson: 0, emr: 1, emt: 2, aemt: 3, paramedic: 4, unlimited: 5 };
export const LEVEL_NAME = ["Layperson", "EMR", "EMT", "AEMT", "Paramedic"];

// Needs drain per hour awake; sleep restores energy instead.
const SATIETY_PER_HOUR = 4;
// Measured 2026-12-14 (class, a shift, three meals, 8 h sleep, starter clothes in fall): the old 0.8/h base plus
// 0.6/h per warmth point drained about 27 mood a day against 15 restored, so mood hit single digits by day three.
const MOOD_PER_HOUR = 0.3;
const FATIGUE_PER_HOUR_AWAKE = 2;

// ── Life paths, picked before the save starts ─────────────────────────────
// School takes fixed hours out of the week (classes are appointments like shifts) and costs tuition, but it
// opens doors later: PATROL is a campus program, and academic standing is what school-linked programs read.
export const PATHS = {
  university: { name: "Go to Northwood University", short: "University student", tuition: 120, startMoney: 0,
    startJob: null, classes: { name: "University classes", location: "lecture", days: [0, 1, 2, 3, 4], start: 9, hours: 3 },
    pros: ["Campus PATROL takes students once they hold a First Aid card", "Classes build knowledge every weekday", "Academic standing opens school-linked programs later"],
    cons: ["Classes every weekday 09:00 to 12:00", "$120 a week in tuition (unpaid tuition goes on a student loan)"] },
  community: { name: "Go to community college", short: "Community college student", tuition: 45, startMoney: 300,
    startJob: null, classes: { name: "Evening classes", location: "college", days: [1, 3], start: 18, hours: 3 },
    pros: ["Days stay free for work", "Cheap tuition", "Volunteer with the town's rescue squad"],
    cons: ["Classes Tuesday and Thursday 18:00 to 21:00", "$45 a week in tuition", "No campus PATROL"] },
  workforce: { name: "Skip college and start working", short: "Working", tuition: 0, startMoney: 500, startJob: null, classes: null,
    pros: ["Every hour of the week is yours", "No tuition", "More savings to start"],
    cons: ["No campus PATROL", "No academic standing for school-linked programs", "You have to find your first job"] },
};

export function newLife(path = "university") {
  const P = PATHS[path] || PATHS.university;
  return { day: OPENING_DAY, openDay: OPENING_DAY, birthDay: OPENING_BIRTH_DAY, hour: 7, location: "home", satiety: 70, mood: 60,
    rentDueDay: 63, rentLate: 0, debt: 0, path,
    jobs: P.startJob ? [P.startJob] : [], worked: {}, missesThisWeek: {}, career: {}, pantry: 4, lastDone: {},
    school: P.classes ? { attended: 0, missed: 0, missedThisWeek: 0, standing: 70, lastDay: 0 } : null,
    storyPending: null, log: [],
    // stamina: how much work you can take (slow). burnout: how worn down you are (slow, 0 to 100).
    stamina: 40, burnout: 0, workStreak: 0, workedToday: false,
    certs: [], course: null, coursesDone: [], flags: {}, seen: {}, callsRun: 0,
    // off-duty clothes you own ({itemId:{dirt}}) and online orders on the way (clothing.js)
    closet: starterCloset(), deliveries: [] };
}

export const weekday = (day) => (day - 1) % 7; // day 1 is a Monday
export const dayName = (day) => DAYS[weekday(day)];
function normHour(hour) {
  return ((Math.floor(hour) % 24) + 24) % 24;
}
export function clock(hour) {
  const h = normHour(hour);
  const m = Math.round((hour - Math.floor(hour)) * 60);
  const carry = m === 60 ? 1 : 0;
  const hh = (h + carry) % 24;
  const mm = m === 60 ? 0 : m;
  return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
}
export function timeOfDay(hour) {
  const h = normHour(hour);
  return h < 6 ? "night" : h < 12 ? "morning" : h < 18 ? "afternoon" : "evening";
}
export const energyOf = (g) => 100 - (g.fatigue ?? 0);
export const levelN = (g) => LEVEL_N[g.level] ?? 0;

// Diminishing returns: full gain up to the soft cap, tapering to nothing at the hard cap.
export function statGain(current, amount) {
  const v = current ?? 10;
  if (v >= STAT_HARD_CAP) return 0;
  const taper = v <= STAT_SOFT_CAP ? 1 : 1 - (v - STAT_SOFT_CAP) / (STAT_HARD_CAP - STAT_SOFT_CAP);
  return Math.max(0, Math.min(STAT_HARD_CAP - v, amount * taper));
}

// ── The town ───────────────────────────────────────────────────────────────
// hours: [open, close) in 24h.
export const LOCATIONS = {
  home: { name: "Apartment", hours: [0, 24], blurb: "A one-bedroom near campus. Rent is due every Sunday." },
  station: { name: "PATROL Station", hours: [0, 24], blurb: "Campus first-response. Your supervisor and the crew are around." },
  library: { name: "University Library", hours: [8, 22], blurb: "Quiet floors, an EMS reference shelf, and a computer lab." },
  gym: { name: "Rec Center", hours: [6, 23], blurb: "Weights, a track, and the classroom where CPR courses run." },
  diner: { name: "Corner Diner", hours: [6, 22], blurb: "Cheap food, open early." },
  park: { name: "Riverside Park", hours: [0, 24], blurb: "A running loop along the river." },
  arena: { name: "Northwood Arena", hours: [0, 24], blurb: "Concerts and games. EventMed runs the first-aid post." },
  dispatch: { name: "County Dispatch Center", hours: [0, 24], blurb: "A dim room of screens where every 911 call starts." },
  hospital: { name: "Northwood General", hours: [0, 24], blurb: "The county's main emergency department." },
  crosswind: { name: "Crosswind Transport Base", hours: [0, 24], blurb: "A lot full of transfer ambulances and a dispatch window." },
  ems4: { name: "County EMS Station 4", hours: [0, 24], blurb: "Two ambulances, a day room, and a busy district." },
  lecture: { name: "University lecture halls", hours: [7, 22], blurb: "Biology, chemistry, and an 8 a.m. you will regret." },
  college: { name: "Northwood Community College", hours: [8, 22], blurb: "Evening sections full of people who work all day." },
  rescue: { name: "Northwood Volunteer Rescue", hours: [0, 24], blurb: "A two-bay building run on donations." },
  thrift: { name: "Second Chance Thrift", hours: [9, 20], blurb: "Racks of secondhand clothes. Cheap." },
  mall: { name: "Northwood Commons", hours: [10, 21], blurb: "The mall. New clothes at new-clothes prices." },
  courthouse: { name: "Northwood County Courthouse", hours: [8, 17], blurb: "The county courthouse, where you can appear for a court date or pay fines." },
  coffee: { name: "Northside Coffee Co.", hours: [6, 20], blurb: "A neighborhood counter for espresso and something warm from the case." },
  grocery: { name: "Valley Market", hours: [7, 23], blurb: "A well-stocked market for the week's meals." },
  bar: { name: "The Copper Lantern", hours: [16, 24], blurb: "A lively neighborhood bar with cold drinks and a friendly crowd." },
  dealership: { name: "Northwood Motors", hours: [9, 20], blurb: "A car dealership with rows of new and used cars." },
  bikeshop: { name: "Riverside Cycles", hours: [10, 19], blurb: "A local bike shop stocked for the riverside trails." },
};

const LOCATION_ACCESS = {
  lecture: "university",
  college: "college",
  station: "staff",
  rescue: "staff",
  dispatch: "staff",
  crosswind: "staff",
  ems4: "ems",
};

// ── EMS jobs ───────────────────────────────────────────────────────────────
// level: minimum provider level (0 layperson .. 4 paramedic). days: weekday indexes (0 = Monday).
// calls: scenario pool the shift runs through the real call loop ("ch1" = Chapter 1's PATROL queue);
// work: effects of a shift with no calls. difficulty: readiness needed to be safe at the weekly review.
// volunteer: misses and low readiness only warn, they never end the post.
const INTOX = ["frequentFlyerIntoxicated", "frequentFlyerCannabis"];
export const JOBS = {
  patrol: { name: "PATROL volunteer", employer: "Northwood University PATROL", location: "station", level: 0, drugTest: true, paths: ["university"], cert: "firstaid",
    days: [0, 2, 5], start: 13, hours: 8, pay: 12, uniform: "patrol", calls: "ch1", difficulty: 0, volunteer: true,
    desc: "Campus first response on foot. A small student stipend." },
  volunteerRescue: { name: "Volunteer rescue member", employer: "Northwood Volunteer Rescue", location: "rescue", level: 0, drugTest: true, cert: "firstaid",
    days: [5, 6], start: 9, hours: 8, pay: 0, uniform: "patrol", difficulty: 0, volunteer: true, callsPerShift: 2,
    calls: ["benignFaint", "minorSprain", "chronicBackPain", "allergicReactionMildCall", "panicAttackHyperventilation", "fbao"],
    desc: "Weekend duty crews. Unpaid, but you ride on real calls." },
  fleetPorter: { name: "Ambulance fleet porter", employer: "Crosswind Medical Transport", location: "crosswind", level: 0, drugTest: true,
    days: [0, 2, 4], start: 8, hours: 8, pay: 15, uniform: "ift", difficulty: 6,
    work: { fatigue: 18, satiety: -8, mood: -2, fitness: 0.5, knowledge: 0.3 },
    desc: "Wash, fuel and restock the transfer rigs. You learn where everything lives." },
  cprAide: { name: "CPR instructor aide", employer: "Northwood Rec Center", location: "gym", level: 0, drugTest: true, minKnowledge: 13, cert: "firstaid",
    days: [1, 3], start: 18, hours: 3, pay: 16, uniform: "cprInstructor", difficulty: 10,
    work: { fatigue: 8, mood: 2, confidence: 1, knowledge: 0.5 },
    desc: "Run the manikins, check hand placement, keep the class on time." },
  eventMedic: { name: "Event medic", employer: "EventMed", location: "arena", level: 1, drugTest: true,
    days: [4, 5], start: 18, hours: 6, pay: 20, uniform: "eventMedic", difficulty: 14, callsPerShift: 2,
    calls: [...INTOX, "minorSprain", "heatStroke", "benignFaint", "allergicReactionMildCall", "allergicReactionModerateCall",
      "panicAttackHyperventilation", "seizure", "asthmaAttack", "cocaineToxicity", "hyponatremia"],
    desc: "Friday and Saturday nights at the first-aid post." },
  callTaker: { name: "911 call-taker trainee", employer: "County Dispatch", location: "dispatch", level: 1, drugTest: true,
    days: [6, 1], start: 7, hours: 8, pay: 19, uniform: "dispatcher", difficulty: 16,
    work: { fatigue: 16, mood: -3, knowledge: 1.5, confidence: 0.5 },
    desc: "Answer 911, read the protocol cards, coach CPR over the phone." },
  edTech: { name: "ED technician", employer: "Northwood General", location: "hospital", level: 2, drugTest: true,
    days: [0, 3], start: 7, hours: 12, pay: 21, uniform: "edTech", difficulty: 18,
    work: { fatigue: 28, satiety: -10, mood: -4, knowledge: 2.5, fitness: 0.5 },
    desc: "EKGs, splints, vitals and transport inside the ED. You see what happens after handoff." },
  ift: { name: "IFT EMT", employer: "Crosswind Medical Transport", location: "crosswind", level: 2, drugTest: true,
    days: [1, 4], start: 8, hours: 10, pay: 19, uniform: "ift", difficulty: 16, callsPerShift: 2,
    calls: ["hyperkalemiaMissedDialysis", "deliriumFluctuating", "hypothyroidSluggish", "copdExacerbationCall",
      "symptomaticBradycardia", "pleuralEffusionCall", "deepVeinThrombosis", "bowelObstruction", "chronicBackPain",
      "firstDegreeAVBlock", "covidPneumonia"],
    desc: "Dialysis runs, nursing homes, hospital to hospital." },
  ems911: { name: "911 EMT", employer: "Northwood County EMS", location: "ems4", level: 2, drugTest: true, minReputation: 10,
    days: [2, 6], start: 7, hours: 12, pay: 23, uniform: "ems911", difficulty: 22, callsPerShift: 3,
    calls: ["chest", "resp", "fbao", "anaph", "od", "fall", "bikeVsCar", "abdPain", "seizure", "asthmaAttack",
      "ischemicStrokeSudden", "severeHypoglycemiaFound", "copdExacerbationCall", "minorSprain", "stableAngina",
      "diabeticKetoacidosisCall", "allergicReactionModerateCall", "heatStroke", "upperGIBleed",
      "rectalForeignBody", "mciPileup", "activeShooter"],
    desc: "The county 911 contract. Competitive, steady, and busy." },
  medic911: { name: "Paramedic", employer: "Northwood County EMS", location: "ems4", level: 4, drugTest: true, minReputation: 20,
    days: [0, 4], start: 7, hours: 12, pay: 34, uniform: "medic", difficulty: 30, callsPerShift: 3,
    calls: ["ami", "chestPainM", "chestPainF", "svt", "atrialFibrillationRVR", "thirdDegreeAVBlock", "monomorphicVT",
      "cardiogenicShock", "septicShock", "pe", "od", "anaph", "stabChest", "abdGSW", "motorcycle", "statusEpilepticus", "mciPileup", "activeShooter",
      "hyperkalemiaMissedDialysis", "tricyclicOverdose", "severePreeclampsia", "intracerebralHemorrhageCollapse"],
    desc: "Lead the call. The monitor, the drugs, the decisions." },
  barista: { name: "Barista", employer: "Northside Coffee Co.", location: "coffee", level: 0, days: [0, 2, 4], start: 6, hours: 5, pay: 14, difficulty: 2,
    work: { fatigue: 12, satiety: -6, mood: -1, confidence: 0.5 }, uniform: null, ems: false, desc: "Make drinks and keep the counter moving through the morning rush." },
  stocker: { name: "Night stocker", employer: "Valley Market", location: "grocery", level: 0, days: [1, 3, 6], start: 18, hours: 5, pay: 15, difficulty: 2,
    work: { fatigue: 16, satiety: -8, mood: -2, fitness: 0.5 }, uniform: null, ems: false, desc: "Restock shelves and get the market ready for the next day." },
  lifeguard: { name: "Lifeguard", employer: "Northwood Rec Center", location: "gym", level: 0, drugTest: true, cert: "firstaid", minFitness: 14,
    days: [5, 6], start: 10, hours: 6, pay: 17, difficulty: 6,
    work: { fatigue: 14, mood: 1, fitness: 1, stamina: 1 }, uniform: null, ems: false, desc: "Watch the pool, keep swimmers safe, and stay ready to help." },
  tutor: { name: "Peer tutor", employer: "Northwood University Library", location: "library", level: 0, paths: ["university"], minKnowledge: 16,
    days: [1, 3], start: 15, hours: 2, pay: 18, difficulty: 8,
    work: { fatigue: 5, knowledge: 0.5, confidence: 1 }, uniform: null, ems: false, desc: "Help fellow students work through tough course material." },
  barback: { name: "Barback", employer: "The Copper Lantern", location: "bar", level: 0, minAge: 21, days: [4, 5], start: 18, hours: 6, pay: 13, difficulty: 2,
    work: { fatigue: 18, satiety: -6, mood: 1 }, uniform: null, ems: false, desc: "Keep the bar stocked and the busy evening shifts running smoothly." },
};

export function mergeContentPacks(packs, base = { locations: LOCATIONS, activities: ACTIVITIES, jobs: JOBS }) {
  const locations = { ...base.locations };
  const activities = [...base.activities];
  const jobs = { ...base.jobs };
  const events = [...(base.events || [])];
  const panels = { ...(base.panels || {}) };
  const packIds = new Set();
  const eventIds = new Set(events.map((event) => event.id));
  for (const pack of packs) {
    if (!pack?.id || packIds.has(pack.id)) throw new Error(`Duplicate or missing content pack id: ${pack?.id || "(missing)"}`);
    packIds.add(pack.id);
    for (const [id, location] of Object.entries(pack.locations || {})) {
      if (Object.hasOwn(locations, id)) throw new Error(`Duplicate location id in content packs: ${id}`);
      locations[id] = location;
    }
    for (const activity of pack.activities || []) {
      if (!activity?.id || activities.some((existing) => existing.id === activity.id)) {
        throw new Error(`Duplicate or missing activity id in content packs: ${activity?.id || "(missing)"}`);
      }
      activities.push({ ...activity, pack: pack.id });
    }
    for (const [id, job] of Object.entries(pack.jobs || {})) {
      if (Object.hasOwn(jobs, id)) throw new Error(`Duplicate job id in content packs: ${id}`);
      jobs[id] = job;
    }
    for (const event of pack.events || []) {
      if (!event?.id || eventIds.has(event.id)) throw new Error(`Duplicate or missing pack event id: ${event?.id || "(missing)"}`);
      eventIds.add(event.id);
      events.push(event);
    }
    for (const [id, panel] of Object.entries(pack.panels || {})) {
      if (Object.hasOwn(panels, id)) throw new Error(`Duplicate content panel id: ${id}`);
      panels[id] = panel;
    }
  }
  return { locations, activities, jobs, events, panels };
}

function callPackHooks(g, name, rng, info) {
  let next = g;
  for (const pack of PACKS) {
    const hook = pack.hooks?.[name];
    if (!hook) continue;
    const out = hook(next, ...(info === undefined ? [rng] : [info, rng]));
    // A pack that returns something that is not the game state (an empty object, undefined) must not wipe the player's
    // life for every pack after it: skip its result and say so in the console.
    if (!out || typeof out !== "object" || !out.life) {
      console.error(`Content pack ${pack.id} ${name} hook returned something that is not game state; ignored.`);
      continue;
    }
    next = out;
  }
  return next;
}

function callDone(g, info, rng = Math.random) {
  return callPackHooks(g, "callDone", rng, info);
}

function shiftDone(g, jobId, rng = Math.random) {
  return callPackHooks(g, "shiftDone", rng, jobId);
}

export { activityShown };

export function canVisit(g, locId) {
  if (!LOCATIONS[locId]) return "No such place";
  const life = g.life;
  const path = life.path || "university";
  const courseId = typeof life.course === "string" ? life.course : life.course?.id;
  const held = (ids) => ids.some((j) => (life.jobs || []).includes(j));
  const access = LOCATION_ACCESS[locId];
  if (banned(g, locId)) return "You are banned from this place.";
  const hidden = placeGate(g, locId);
  if (hidden) return hidden;
  if (locId === "bar" && ageOn(life.day, life.birthDay ?? OPENING_BIRTH_DAY) < 21) return "You must be 21 to enter the bar.";
  if (locId === "courthouse" && !courtVisible(g)) return "No court date is scheduled.";
  if (access === "university" && !(path === "university" && life.school)) return "University students only";
  if (access === "college" && !((path === "community" && life.school) || COURSES[courseId]?.location === "college")) {
    return "College students only";
  }
  if (access === "staff") {
    const jobsHere = Object.keys(JOBS).filter((id) => JOBS[id].location === locId);
    if (!held(jobsHere)) return "Staff only";
  }
  if (access === "ems" && !held(Object.keys(JOBS).filter((id) => JOBS[id].location === locId)) &&
      !["emr", "emt", "aemt"].includes(courseId)) return "EMS employees and students only";
  if (["hospital", "dispatch"].includes(locId)) {
    const reason = backgroundBlock(g, { strict: true });
    if (reason) return reason;
  }
  const packAccess = LOCATIONS[locId].access?.(g);
  if (packAccess) return packAccess;
  return null;
}

export function visibleLocations(g) {
  const visible = Object.keys(LOCATIONS).filter((id) => canVisit(g, id) === null);
  const current = g.life.location;
  if (LOCATIONS[current] && !visible.includes(current) && !banned(g, current) &&
      (current !== "courthouse" || courtVisible(g)) && canVisit(g, current) === null) visible.push(current);
  return visible;
}

export function visibleJobs(g) {
  const path = g.life.path || "university";
  return Object.keys(JOBS).filter((id) => g.life.jobs.includes(id) || !JOBS[id].paths || JOBS[id].paths.includes(path));
}

export function readiness(g, jobId) {
  const job = JOBS[jobId];
  const score = (g.knowledge ?? 10) + (g.confidence ?? 10) / 2 + ((g.life?.career?.[jobId]) || 0) / 4;
  const gap = Math.max(0, Math.round(job.difficulty - score));
  return { score, gap, label: gap === 0 ? "Safe" : gap <= 10 ? "Risky" : "Out of your depth",
    fireChance: job.volunteer ? 0 : gap > 10 ? 1 : gap * 0.05 };
}

const overlaps = (a, b) => a.days.some((d) => b.days.includes(d)) &&
  a.start < b.start + b.hours && b.start < a.start + a.hours;

// Why you can't take this job, or null if you can.
export function applyBlock(g, jobId) {
  const job = JOBS[jobId], life = g.life;
  if (!job) return "No such job";
  if (life.jobs.includes(jobId)) return "You already work here";
  if (life.jobs.length >= 3) return "You can't hold more than three jobs";
  if (job.paths && !job.paths.includes(life.path || "university")) return `Only for ${job.paths.map((p) => PATHS[p].short.toLowerCase()).join(" or ")}s`;
  if (levelN(g) < job.level) return `Needs ${LEVEL_NAME[job.level]} certification`;
  if (job.cert && !(life.certs || []).includes(job.cert)) return `Needs a ${CERT_NAME[job.cert] || job.cert}`;
  if (job.certAny && !job.certAny.some((c) => (life.certs || []).includes(c))) return `Needs a ${job.certAny.map((c) => CERT_NAME[c] || c).join(" or ")}`;
  if (job.minAge && ageOn(life.day, life.birthDay ?? OPENING_BIRTH_DAY) < job.minAge) return `You must be ${job.minAge} or older`;
  if (jobId === "rideshareDriver" && !availableVehicle(g, "car")) return "Needs a car";
  if (jobId === "deliveryDriver" && !availableVehicle(g, "car") && !availableVehicle(g, "bike")) return "Needs a car or a bike";
  if (job.minKnowledge && (g.knowledge ?? 10) < job.minKnowledge) return `Needs knowledge ${job.minKnowledge}`;
  if (job.minFitness && (g.fitness ?? 10) < job.minFitness) return `Needs fitness ${job.minFitness}`;
  if (job.minReputation && (g.reputation ?? 0) < job.minReputation) return `Needs reputation ${job.minReputation}`;
  const clash = life.jobs.find((j) => overlaps(JOBS[j], job));
  if (clash) return `Clashes with ${JOBS[clash].name}`;
  const cls = PATHS[life.path]?.classes;
  if (cls && overlaps(cls, job)) return `Clashes with your ${cls.name.toLowerCase()}`;
  const employerReason = employerBlock(g, job.employer);
  if (employerReason) return employerReason;
  if (job.ems !== false && boardHold(g)) return "State EMS board review";
  const backgroundReason = backgroundBlock(g, { strict: Boolean(job.calls) });
  if (backgroundReason) return backgroundReason;
  return null;
}
const say = (life, text) => { life.log = [...(life.log || []), { day: life.day, hour: life.hour, text }]; };
export function applyJob(g, jobId) {
  if (applyBlock(g, jobId)) return g;
  if (JOBS[jobId].drugTest) {
    const result = drugTest(g, { employer: JOBS[jobId].employer, kind: "pre" });
    if (result.positive.length) return testConsequence(result.g, { employer: JOBS[jobId].employer, kind: "pre", positive: result.positive });
    g = result.g;
  }
  const life = { ...g.life, jobs: [...g.life.jobs, jobId] };
  const job = JOBS[jobId];
  say(life, `Hired: ${job.name} at ${job.employer}. ${job.selfScheduled ? "You set your own hours." : `Shifts ${job.days.map((d) => DAYS[d].slice(0, 3)).join("/")} at ${clock(job.start)}.`}`);
  return { ...g, life };
}
export function quitJob(g, jobId) {
  if (!g.life.jobs.includes(jobId)) return g;
  const life = { ...g.life, jobs: g.life.jobs.filter((j) => j !== jobId) };
  say(life, `You left ${JOBS[jobId].employer}.`);
  return { ...g, life, reputation: Math.max(-100, (g.reputation ?? 0) - 2) };
}

// ── Activities ─────────────────────────────────────────────────────────────
// effects: fatigue (+tires, -rests), satiety, mood, money, slow stats. needs: minimum energy/satiety.
export const ACTIVITIES = [
  { id: "dress", at: ["home"], name: "Get dressed", hours: 0.25, dress: true, desc: "Pick what to wear from the clothes you own." },
  { id: "laundry", at: ["home"], name: "Do laundry", hours: LAUNDRY.hours, laundry: true, effects: { money: -LAUNDRY.cost, mood: 1 },
    desc: `The building laundry room, $${LAUNDRY.cost} in quarters. Everything you own comes out clean.` },
  { id: "shopOnline", at: ["home"], name: "Shop for clothes online", hours: 0.5, shop: "online",
    desc: "New clothes at mall prices plus shipping. They arrive in a couple of days." },
  { id: "shopThrift", at: ["thrift"], name: "Browse the racks", hours: 1, shop: "thrift", desc: "Secondhand, so wash it before you wear it." },
  { id: "shopMall", at: ["mall"], name: "Shop for clothes", hours: 1, shop: "mall", desc: "Everything new, everything full price." },
  { id: "sleep", at: ["home"], name: "Sleep until morning", sleep: true, desc: "Wake at 7:00. A full night clears most fatigue." },
  { id: "nap", at: ["home"], name: "Nap", hours: 2, effects: { fatigue: -15, mood: 2 }, desc: "Takes the edge off." },
  { id: "cook", at: ["home"], name: "Cook and eat", hours: 1, usesPantry: true, effects: { money: -9, satiety: 60, mood: 3 }, desc: "Groceries, not takeout." },
  { id: "readText", at: ["home"], name: "Read your EMS textbook", hours: 2, needs: { energy: 20 },
    effects: { fatigue: 6, mood: -3, knowledge: 1 }, desc: "Slow going, but it sticks." },
  { id: "courses", at: ["gym", "college", "hospital", "home"], name: "Look at EMS courses", hours: 0.25, course: true,
    desc: "First aid, EMR, EMT and beyond: what you can sign up for and what it costs." },
  { id: "jobBoard", at: ["home", "library", "coffee"], name: "Check the job board", hours: 0.5, board: true,
    desc: "Who is hiring, and what they want." },
  { id: "coffee", at: ["coffee"], name: "Buy a coffee", hours: 0.25, effects: { money: -4, fatigue: -8, mood: 2 }, desc: "A hot drink and a little break from the day." },
  { id: "coffeeStudy", at: ["coffee"], name: "Study over a coffee", hours: 2, needs: { energy: 15 },
    effects: { money: -4, fatigue: 4, mood: 1, knowledge: 1 }, desc: "Review your notes at a corner table." },
  { id: "groceries", at: ["grocery"], name: "Buy a week of groceries", hours: 0.75, effects: { money: -45 }, pantry: 7,
    desc: "Pick up enough groceries to keep the kitchen stocked." },
  { id: "drink", at: ["bar"], name: "Grab a drink with friends", hours: 1, effects: { money: -8, mood: 6 }, social: true,
    substance: { id: "alcohol", amount: 1 }, minAge: 21,
    desc: "Catch up over a drink at the Copper Lantern." },
  { id: "drinks", at: ["bar"], name: "Have a few too many", hours: 2, effects: { money: -28, mood: 8 },
    substance: { id: "alcohol", amount: 4 }, minAge: 21, social: true, desc: "Spend the evening with friends and lose track of time." },
  { id: "smokeUp", at: ["park"], name: "Smoke with the regulars by the bridge", hours: 1, minAge: 18,
    effects: { money: -10, mood: 8 }, substance: { id: "cannabis", amount: 1 }, social: true,
    desc: "Share a smoke with a few regulars by the bridge." },
  { id: "studyPills", at: ["library"], name: "Buy a classmate's study pills", hours: 0.25,
    illegal: { sub: "stimulant", price: 15 }, desc: "A classmate offers pills before a long study session." },
  { id: "bump", at: ["bar"], name: "Accept a bump in the bathroom", hours: 0.25, minAge: 21,
    illegal: { sub: "cocaine", price: 40 }, desc: "Someone offers you a bump in the bathroom." },
  { id: "shopliftMall", at: ["mall"], name: "Pocket something", hours: 0.25, shoplift: { value: 40 },
    desc: "Try to pocket something small while no one is looking." },
  { id: "shopliftThrift", at: ["thrift"], name: "Pocket something", hours: 0.25, shoplift: { value: 15 },
    desc: "Try to pocket a small item while no one is looking." },
  { id: "browseCars", at: ["dealership"], name: "Browse cars", hours: 0.25, panel: "dealer:car",
    desc: "Look at the cars available at Northwood Motors." },
  { id: "browseBikes", at: ["bikeshop"], name: "Browse bikes", hours: 0.25, panel: "dealer:bike",
    desc: "Look at the bikes available at Riverside Cycles." },
  { id: "garage", at: ["home"], name: "Check your rides and parking", hours: 0.25, panel: "garage",
    desc: "Check your vehicles, parking and driving record." },
  { id: "court", at: ["courthouse"], name: "Appear for your court date", hours: 0.5,
    block: (g) => { const c = g.life?.conduct?.court; return c && c.day === g.life.day ? null : "Your hearing is not today."; },
    run: attendCourt, desc: "Appear in court for your scheduled date." },
  { id: "payFines", at: ["courthouse"], name: "Pay your fines", hours: 0.25,
    run: (g) => payTickets(payFines(g)), desc: "Pay outstanding court fines and parking tickets." },
  { id: "trivia", at: ["bar"], name: "Trivia night", days: [2], from: 19, hours: 2,
    effects: { money: -10, mood: 8, knowledge: 0.5 }, social: true, desc: "Team up for Wednesday night trivia." },
  { id: "callFamily", at: ["home"], name: "Call your family", hours: 0.5, effects: { mood: 6, burnout: -1 },
    desc: "Hear a familiar voice and let them know how things are going." },
  { id: "tv", at: ["home"], name: "Watch TV", hours: 1, effects: { fatigue: -2, mood: 4 }, desc: "Put your feet up and watch something." },
  { id: "study", at: ["library"], name: "Study", hours: 3, needs: { energy: 25, satiety: 15 },
    effects: { fatigue: 10, mood: -4, knowledge: 2 }, desc: "Protocols, pharmacology and anatomy." },
  { id: "studyGroup", at: ["library"], name: "Join a study group", hours: 2, days: [1, 3], from: 18, needs: { energy: 20 },
    effects: { fatigue: 6, mood: 4, knowledge: 1, confidence: 1 }, social: true, desc: "Tuesday and Thursday evenings. Explaining things out loud helps." },
  { id: "lift", at: ["gym"], name: "Lift", hours: 1.5, needs: { energy: 30, satiety: 25 },
    effects: { money: -5, fatigue: 14, satiety: -10, mood: 3, fitness: 2, stamina: 1.5 }, desc: "Day pass $5. Carrying a stair chair takes legs." },
  { id: "swim", at: ["gym"], name: "Swim laps", hours: 1, needs: { energy: 25 },
    effects: { money: -5, fatigue: 10, satiety: -8, mood: 4, fitness: 1, stamina: 1.5, burnout: -1 }, desc: "Swim a few steady laps in the rec center pool." },
  { id: "run", at: ["park"], name: "Run the river loop", hours: 1, needs: { energy: 30, satiety: 20 },
    effects: { fatigue: 12, satiety: -8, mood: 5, fitness: 1, stamina: 2, burnout: -1 }, desc: "Free, and it clears your head." },
  { id: "pickup", at: ["park"], name: "Pickup basketball", days: [5, 6], hours: 1.5, needs: { energy: 30, satiety: 20 },
    effects: { fatigue: 14, satiety: -8, mood: 6, fitness: 1.5 }, social: true, desc: "Join a pickup game at the park courts." },
  { id: "walk", at: ["park"], name: "Walk and unwind", hours: 1, effects: { fatigue: -3, mood: 8, burnout: -3 }, desc: "No phone, no radio." },
  { id: "eatOut", at: ["diner"], name: "Eat", hours: 1, effects: { money: -12, satiety: 70, mood: 5 }, desc: "The breakfast special, served all day." },
  { id: "crewHang", at: ["station", "ems4"], name: "Hang out with the crew", hours: 1, effects: { mood: 6, burnout: -1 }, morale: 2, social: true,
    desc: "Coffee and stories in the day room." },
  { id: "checkRig", at: ["station", "ems4"], name: "Restock and check equipment", hours: 1, needs: { energy: 15 },
    effects: { fatigue: 4, knowledge: 0.5 }, reputation: 1, desc: "Nobody asked. Your supervisor notices." },
  { id: "rideAlong", at: ["ems4"], name: "Ask about a ride-along", hours: 4, needs: { energy: 30 }, days: [5, 6],
    effects: { fatigue: 14, mood: 4, knowledge: 1.5, confidence: 1 }, reputation: 2,
    desc: "Weekends only. Watch a crew work and ask questions between calls." },
  { id: "edObserve", at: ["hospital"], name: "Observe in the ED", hours: 3, needs: { energy: 25 },
    effects: { fatigue: 10, mood: -2, knowledge: 2 }, desc: "Stand in the corner of a resuscitation bay and learn." },
  { id: "donateBlood", at: ["hospital"], name: "Donate blood", hours: 1, needs: { energy: 30, satiety: 30 },
    effects: { fatigue: 10, satiety: -10, mood: 5 }, reputation: 1, cooldownDays: 56,
    desc: "Give blood at the county hospital and help someone in need." },
];

const mergedPacks = mergeContentPacks(PACKS);
Object.assign(LOCATIONS, mergedPacks.locations);
ACTIVITIES.push(...mergedPacks.activities.slice(ACTIVITIES.length));
Object.assign(JOBS, mergedPacks.jobs);
export const PACK_EVENTS = mergedPacks.events;
export const PACK_PANELS = mergedPacks.panels;
// One table for the map and for travel time: pack coordinates are merged into the object transport.js reads.
export const GEO_ALL = Object.assign(GEO, ...PACKS.map((pack) => pack.geo || {}));
export const packStatus = (g) => PACKS.flatMap((pack) => pack.status?.(g) || []);
export function registerPack(pack) {
  if (PACKS.some((existing) => existing.id === pack?.id)) throw new Error(`Duplicate content pack id: ${pack?.id}`);
  const merged = mergeContentPacks([pack], { locations: LOCATIONS, activities: ACTIVITIES, jobs: JOBS,
    events: PACK_EVENTS, panels: PACK_PANELS });
  Object.assign(LOCATIONS, merged.locations);
  ACTIVITIES.push(...merged.activities.slice(ACTIVITIES.length));
  Object.assign(JOBS, merged.jobs);
  PACK_EVENTS.push(...merged.events.slice(PACK_EVENTS.length));
  Object.assign(PACK_PANELS, merged.panels);
  Object.assign(GEO_ALL, pack.geo || {});
  PACKS.push(pack);
  return pack;
}

export function isOpen(locId, day, hour) {
  const L = LOCATIONS[locId];
  const h = ((hour % 24) + 24) % 24;
  return h >= L.hours[0] && h < L.hours[1];
}

// Why an activity can't start right now, or null if it can.
const EMERGENCY_CARE = new Set(["health_emergency", "health_urgent"]);
export function blockedReason(act, g) {
  const life = g.life;
  if (shiftBlock(act, life)) return "You're on shift";
  if (!act.at.includes(life.location)) return "Not here";
  if (act.substance?.id === "alcohol" && ageOn(life.day, life.birthDay ?? OPENING_BIRTH_DAY) < 21) {
    return "You must be 21 to buy alcohol.";
  }
  if (act.minAge && ageOn(life.day, life.birthDay ?? OPENING_BIRTH_DAY) < act.minAge) {
    return `You must be ${act.minAge} to do this.`;
  }
  if (!isOpen(life.location, life.day, life.hour)) return "Closed";
  if (act.days && !act.days.includes(weekday(life.day))) return `${act.days.map((d) => DAYS[d].slice(0, 3)).join("/")} only`;
  if (act.from != null && (life.hour < act.from || life.hour > act.from + 1)) return `Starts at ${clock(act.from)}`;
  const loc = LOCATIONS[life.location];
  const is24h = loc.hours[0] === 0 && loc.hours[1] === 24;
  if (!is24h && !act.sleep && life.hour + (act.hours || 0) > loc.hours[1]) return "Not enough time before closing";
  // "Sleep until morning" is for the night. In the daytime it would skip most of a day; naps cover that.
  if (act.sleep && !bedtime(life.hour)) return "Not bedtime yet. Take a nap.";
  const last = life.lastDone?.[act.id];
  if (act.cooldownDays && last != null && life.day < last + act.cooldownDays) return `Again on ${dateText(last + act.cooldownDays)}`;
  if (act.needs?.energy && energyOf(g) < act.needs.energy) return "Too tired";
  if (act.needs?.satiety && life.satiety < act.needs.satiety) return "Too hungry";
  const listed = act.usesPantry ? ((life.pantry || 0) > 0 ? 0 : -9) : Math.min(0, act.effects?.money || 0);
  const cost = cents((act.illegal?.price || 0) - scaledMoney(g, listed)); // what doActivity will really charge
  if ((g.money || 0) < cost) return "Can't afford it";
  const gated = gateReason(act, g);
  if (gated) return gated;
  // A pack button that charges money inside run() cannot be priced from `effects`: dry-run it (run is pure) and block
  // it when it would overdraw. Emergency care is exempt: doActivity turns the shortfall into debt.
  if (act.run && !EMERGENCY_CARE.has(act.id) && (g.money || 0) >= 0) {
    try {
      const probe = act.run(g, () => 0.5);
      if (probe && (probe.money ?? 0) < 0) return "Can't afford it";
    } catch { /* a throwing run is reported by sweepActivities, not hidden here */ }
  }
  if (act.block) return act.block(g) || null;
  return null;
}

// ── Shifts ─────────────────────────────────────────────────────────────────
const shiftBlock = (act, life) => !!life.onShift && (act.sleep || act.id === "nap" || act.hours > 1);
// Seasonal jobs run only in their seasons. Rotation jobs work rotationLen days, then rest rotationLen days: the
// altcareers pack tracks the block for its own career; otherwise it follows the calendar from day 1.
const offRotation = (job, day, life) => {
  if (!job.rotationLen) return false;
  const alt = life?.altcareers;
  if (alt?.career && JOBS[`ac_${alt.career}`] === job) return alt.rotation === "off" && day < (alt.rotationResumeDay ?? Infinity);
  return Math.floor((day - 1) / job.rotationLen) % 2 === 1;
};
export const scheduledToday = (job, day, life) => job.days.includes(weekday(day)) &&
  (!Array.isArray(job.seasons) || job.seasons.includes(seasonIndex(day))) && !offRotation(job, day, life);
// The next shift across all your jobs.
export function nextShift(life) {
  let best = null;
  for (const id of life.jobs) {
    const job = JOBS[id];
    for (let d = life.day; d < life.day + 8; d++) {
      if (!scheduledToday(job, d, life) || life.worked[id] === d) continue;
      if (d === life.day && life.hour > job.start + GRACE_HOURS) continue;
      if (!best || d * 24 + job.start < best.day * 24 + best.start) best = { jobId: id, day: d, start: job.start };
      break;
    }
  }
  return best;
}
// The job whose shift you can start right here, right now (or null).
export function startableShift(life) {
  return life.jobs.find((id) => {
    const job = JOBS[id];
    return life.location === job.location && scheduledToday(job, life.day, life) && life.worked[id] !== life.day &&
      life.hour >= job.start - 1 && life.hour <= job.start + GRACE_HOURS;
  }) || null;
}

// ── Classes ────────────────────────────────────────────────────────────────
export const classesOf = (life) => (life.school ? PATHS[life.path]?.classes : null);
export function classNow(life) {
  const c = classesOf(life);
  return !!c && life.location === c.location && scheduledToday(c, life.day) && life.school.lastDay !== life.day &&
    life.hour >= c.start - 1 && life.hour <= c.start + 0.5;
}
export function nextClass(life) {
  const c = classesOf(life);
  if (!c) return null;
  for (let d = life.day; d < life.day + 8; d++) {
    if (!scheduledToday(c, d) || life.school.lastDay === d) continue;
    if (d === life.day && life.hour > c.start + 0.5) continue;
    return { day: d, start: c.start };
  }
  return null;
}
export function attendClass(g) {
  if (!classNow(g.life)) return g;
  const c = classesOf(g.life);
  let n = { ...g, life: { ...g.life, school: { ...g.life.school, lastDay: g.life.day } } };
  const classDay = n.life.day, classHour = n.life.hour, classHours = c.start + c.hours - n.life.hour;
  n = advance(n, classHours);
  n = logActivityNotes(n, { activity: "class", day: classDay, hour: classHour, hours: classHours });
  n = { ...n, life: { ...n.life, workedToday: true, school: { ...n.life.school, attended: n.life.school.attended + 1,
    standing: Math.min(100, n.life.school.standing + 1) } } };
  return applyEffects(n, { fatigue: 6, mood: -1, knowledge: 1.5 }, `${c.name}.`);
}

// Sunday-night review: each job weighs your readiness and missed shifts (LoSeSb-style firing risk).
function weeklyReview(g, life, rng) {
  let reputation = g.reputation ?? 0;
  for (const id of [...life.jobs]) {
    const job = JOBS[id], r = readiness({ ...g, life }, id);
    const misses = life.missesThisWeek[id] || 0;
    if (job.volunteer) {
      if (misses >= 2) say(life, `${job.employer} warned you: two missed shifts in one week.`);
      continue;
    }
    if (misses >= 2 || (r.fireChance > 0 && rng() < r.fireChance)) {
      life.jobs = life.jobs.filter((j) => j !== id);
      reputation = Math.max(-100, reputation - 5);
      say(life, misses >= 2 ? `${job.employer} let you go after two no-shows this week.`
        : `${job.employer} let you go. Your supervisor said you weren't ready for the work yet.`);
    }
  }
  life.missesThisWeek = {};
  if (life.school) {
    const m = life.school.missedThisWeek;
    if (m >= 3) say(life, `Academic warning: you missed ${m} classes this week.`);
    if (life.school.standing < 40) say(life, "You're on academic probation. School-linked programs won't take you until it improves.");
    life.school = { ...life.school, missedThisWeek: 0 };
  }
  return reputation;
}

// Advance the clock, draining needs and settling anything that falls due. Returns a new g.
export function advance(g, hours, { asleep = false, noDrain = false, rng = Math.random } = {}) {
  let fatigue = g.fatigue ?? 0, money = g.money ?? 0, reputation = g.reputation ?? 0, debt = g.debt ?? 0;
  const startAbsoluteHour = g.life.day * 24 + g.life.hour;
  const life = { ...g.life, log: [...(g.life.log || [])], worked: { ...(g.life.worked || {}) },
    missesThisWeek: { ...(g.life.missesThisWeek || {}) }, jobs: [...(g.life.jobs || [])],
    school: g.life.school ? { ...g.life.school } : null,
    onShift: g.life.onShift ? { ...g.life.onShift, pages: (g.life.onShift.pages || []).map((page) => ({ ...page })) } : null,
    pendingCall: g.life.pendingCall ? { ...g.life.pendingCall } : null };
  // Initialize closet if missing (old saves)
  if (!life.closet) life.closet = starterCloset();
  const fatigueDrainMult = scale(g, "fatigueDrain"); // difficulty: fatigue drain multiplier
  let left = hours;
  while (left > 1e-9) {
    const step = Math.min(1, left);
    left -= step;
    const before = life.hour;
    life.hour += step;
    // Prevent floating-point accumulation
    life.hour = Math.round(life.hour * 1e10) / 1e10;
    life.satiety = Math.max(0, life.satiety - SATIETY_PER_HOUR * step * (asleep ? 0.4 : 1));
    if (!asleep) {
      // clothes (clothing.js): comfort and cold change how tiring the hour is; the wrong warmth for the season and a
      // filthy outfit cost mood; whatever you wear picks up dirt
      const cs = wornStats({ ...g, life }), miss = warmthMiss(cs.warmth, seasonOf(life.day));
      const clothesTire = (1 - FATIGUE_PER_COMFORT * cs.comfort) * (1 + COLD_TIRE * Math.max(0, -miss));
      // kept fractional while time passes and rounded once at the end: clampFatigue rounds, and rounding every hour
      // turned ~2.04 back into 2, so stamina, burnout and clothes had no effect on waking hours (found 2026-11-30)
      if (!noDrain) fatigue = Math.max(0, fatigue + FATIGUE_PER_HOUR_AWAKE * fatigueDrainMult * step * tireMult(life) * clothesTire);
      const current = { ...g, fatigue, money, reputation, debt, life };
      life.mood = Math.max(0, life.mood - (MOOD_PER_HOUR + (life.satiety < 20 ? 2 : 0) + (life.burnout || 0) / 100
        + MOOD_PER_WARMTH_MISS * Math.abs(miss) + (cs.dirtiest >= FILTHY ? 1 : 0)
        + cravingMoodPerHour(current) + (crashing(current) ? 1 : 0) + (hungover(current) ? 0.5 : 0)) * step);
      if (life.closet) life.closet = soil(life.closet, g.avatar?.wardrobe, DIRT_PER_HOUR * step);
    }
    // A shift passes without you once its grace hour is over.
    for (const id of life.jobs) {
      const job = JOBS[id], cut = job.start + GRACE_HOURS;
      if (scheduledToday(job, life.day, life) && life.worked[id] !== life.day && before <= cut && life.hour > cut) {
        // Missed shift: increment misses but do NOT set worked flag
        life.missesThisWeek[id] = (life.missesThisWeek[id] || 0) + 1;
        reputation = Math.max(-100, reputation - 8);
        life.mood = Math.max(0, life.mood - 10);
        say(life, `You missed your ${job.name} shift. ${job.employer} marked you as a no-show.`);
      }
    }
    const cls = life.school && PATHS[life.path]?.classes;
    if (cls && scheduledToday(cls, life.day) && life.school.lastDay !== life.day && before <= cls.start + 0.5 && life.hour > cls.start + 0.5) {
      life.school = { ...life.school, lastDay: life.day, missed: life.school.missed + 1, missedThisWeek: life.school.missedThisWeek + 1,
        standing: Math.max(0, life.school.standing - 6) };
      say(life, `You skipped ${cls.name.toLowerCase()}.`);
    }
    // a course session passes without you
    const cs = life.course && COURSES[life.course.id];
    if (cs && life.day >= life.course.startDay && life.day <= life.course.endDay && scheduledToday(cs, life.day) &&
        life.course.lastDay !== life.day && before <= cs.start + 0.5 && life.hour > cs.start + 0.5) {
      life.course = { ...life.course, lastDay: life.day, missed: life.course.missed + 1 };
      say(life, `You missed your ${cs.name} session.`);
    }
    if (life.hour >= 24) {
      life.hour -= 24;
      endOfDay(life);
      life.day++;
      if (life.deliveries?.length) Object.assign(life, receiveDeliveries(life));
      if (life.course && life.day > life.course.endDay) settleCourse(life, g, rng);
      if (dayOfSeason(life.day) === 1) say(life, `${seasonOf(life.day)} begins. Year ${yearOf(life.day)}.`);
      // Deadline lenience: grace days before rent counts as late. At normal (1.0) grace = 0 to preserve current behavior.
      const graceDays = Math.max(0, Math.round(scale(g, "deadlineLenience") - 1));
      if (life.day > life.rentDueDay + graceDays) {
        const owed = arrearsOf(life) + RENT;
        const fund = Math.min(life.rentFund || 0, owed);
        if (money >= owed - fund) {
          money -= owed - fund;
          if (fund) life.rentFund = cents(life.rentFund - fund);
          say(life, `Rent paid: $${owed}.${life.rentLate ? " The late fee hurt." : ""}`);
          life.rentLate = 0;
          life.rentOwed = 0;
        } else {
          life.rentOwed = owed - fund + LATE_FEE;
          life.rentFund = 0;
          life.rentLate++;
          life.mood = Math.max(0, life.mood - 15);
          say(life, life.rentLate >= 2 ? "Rent is two weeks late. The landlord left an eviction warning on your door."
            : "You couldn't cover rent. The landlord adds a $25 late fee next week.");
        }
        life.rentDueDay += 7;
        const tuition = PATHS[life.path]?.tuition || 0;
        if (tuition) {
          if (money >= tuition) { money -= tuition; say(life, `Tuition paid: $${tuition}.`); }
          else { debt += tuition; say(life, `Tuition went on your student loan: $${tuition}.`); }
        }
        // Weekly interest on debt, scaled by the difficulty interestRate.
        const interestRateMult = scale(g, "interestRate");
        const baseWeeklyInterestRate = 0.004; // about 20% APR, a typical payment-plan or credit rate (rough anchor)
        if (debt > 0) {
          const interest = Math.round(debt * baseWeeklyInterestRate * interestRateMult);
          if (interest > 0) {
            debt += interest;
            say(life, `Interest added to debt: $${interest}.`);
          }
        }
        reputation = weeklyReview({ ...g, fatigue, money, reputation }, life, rng);
        const snapshot = { ...g, fatigue, money, reputation, debt, life };
        const testedJobs = [...life.jobs];
        for (const id of testedJobs) {
          const job = JOBS[id];
          if (!job?.drugTest || !randomTestDue(snapshot, rng)) continue;
          const result = drugTest({ ...snapshot, life }, { employer: job.employer, kind: "random" });
          Object.assign(life, result.g.life);
          if (result.positive.length) {
            const consequence = testConsequence({ ...snapshot, life }, { employer: job.employer, kind: "random",
              positive: result.positive });
            Object.assign(life, consequence.life);
            reputation = consequence.reputation;
            life.jobs = life.jobs.filter((jobId) => jobId !== id);
          }
        }
        const transportResult = weeklyTransport({ ...g, fatigue, money, reputation, debt, life });
        money = transportResult.money;
        Object.assign(life, transportResult.life);
      }
      const snapshot = { ...g, fatigue, money, reputation, debt, life };
      const courtResult = courtMissed(snapshot);
      Object.assign(life, courtResult.life);
      if (courtResult.reputation != null) reputation = courtResult.reputation;
    }
    if (life.onShift && !life.pendingCall) {
      const now = life.day * 24 + life.hour;
      const page = life.onShift.pages.find((p) => !p.fired && p.t <= now + 1e-6);
      if (page) {
        life.onShift.pages = life.onShift.pages.map((p) => p === page ? { ...p, fired: true } : p);
        life.pendingCall = { scen: page.scen, source: "shift", jobId: life.onShift.jobId,
          t: page.t, loc: life.location };
      }
    }
  }
  if (life.satiety === 0 && !asleep) say(life, "You're running on empty. Eat something.");
  let level = g.level;
  if (life.flags?.newLevel) { level = life.flags.newLevel; life.flags = { ...life.flags, newLevel: null }; }
  money = cents(money); debt = cents(debt);
  if ((g.life.mood ?? 60) >= LOW_MOOD && life.mood < LOW_MOOD) say(life, "You are feeling low. Sleep, a real meal, or time with people would help.");
  let result = settleShiftIfOver({ ...g, fatigue: noDrain ? g.fatigue : clampFatigue(fatigue), money, reputation, debt, level, life });
  const endAbsoluteHour = result.life.day * 24 + result.life.hour;
  // Hooks run in chronological order after settlement; each sees the end-of-advance clock.
  for (let boundary = Math.floor(startAbsoluteHour) + 1; boundary <= Math.floor(endAbsoluteHour); boundary += 1) {
    result = callPackHooks(result, "hour", rng);
    if (boundary % 24 === 0) {
      result = callPackHooks(result, "day", rng);
      const previousDay = Math.floor((boundary - 1) / 24);
      if (weekday(previousDay) === 6) result = callPackHooks(result, "week", rng);
    }
  }
  return result;
}

export function applyEffects(n, e, label) {
  const life = { ...n.life };
  life.satiety = Math.max(0, Math.min(100, life.satiety + (e.satiety || 0)));
  life.mood = Math.max(0, Math.min(100, life.mood + (e.mood || 0)));
  // hungry, miserable or burnt-out work sticks less
  const focus = (life.satiety < 20 ? 0.5 : 1) * (life.mood < 25 ? 0.7 : 1) * (1 - (life.burnout || 0) / 250) * focusMult(n);
  if (e.stamina) life.stamina = Math.min(100, (life.stamina ?? 40) + e.stamina * (1 - (life.stamina ?? 40) / 120));
  if (e.burnout) life.burnout = Math.max(0, Math.min(100, (life.burnout || 0) + e.burnout));
  if ((e.fatigue || 0) > 0 && life.mood < 25) life.burnout = Math.min(100, (life.burnout || 0) + 1);   // grinding while miserable
  const cs = wornStats(n);   // clothes: comfort eases activity fatigue, style helps confidence stick
  const fatigueMult = scale(n, "fatigueDrain"); // difficulty: fatigue drain multiplier
  const tired = (e.fatigue || 0) > 0 ? e.fatigue * fatigueMult * tireMult(life) * (1 - FATIGUE_PER_COMFORT * cs.comfort) : (e.fatigue || 0);
  const scaledMoneyEffect = scaledMoney(n, e.money || 0);
  const newMoney = (n.money || 0) + scaledMoneyEffect;
  const money = cents(Math.max(0, newMoney));
  const short = cents(Math.max(0, -newMoney));
  const debt = cents((n.debt || 0) + short);
  const out = { ...n, life, fatigue: clampFatigue((n.fatigue ?? 0) + tired), money, debt };
  const gains = [];
  for (const s of ["fitness", "knowledge", "confidence", "ambition"]) {
    if (!e[s]) continue;
    const add = statGain(out[s], e[s] * focus * (s === "confidence" ? Math.max(0, 1 + CONF_PER_STYLE * cs.style) : 1));
    out[s] = Math.round(((out[s] ?? 10) + add) * 10) / 10;
    if (add > 0) gains.push(`${s} +${add.toFixed(1)}`);
  }
  say(life, `${label}${scaledMoneyEffect ? ` ${scaledMoneyEffect > 0 ? "+" : "-"}${usd(Math.abs(scaledMoneyEffect))}.` : ""}${gains.length ? ` (${gains.join(", ")})` : ""}`);
  if (short) say(life, `You could not cover ${usd(short)}. It went on a payment plan.`);
  return out;
}

// Moving day left for later: the boxes are still packed until this is done (the 3D apartment).
export const boxesPacked = (g) => (g.life.seen?.arrival ? !!g.life.flags?.boxesPacked : g.life.day === 1);
export function unpackBoxes(g) {
  if (!g.life.flags?.boxesPacked || g.life.onShift) return g;
  const n = advance(g, 3);
  return applyEffects({ ...n, life: { ...n.life, flags: { ...n.life.flags, boxesPacked: false } } }, { mood: 4, fatigue: 6 }, "Unpacked the boxes.");
}

// Run one activity: time passes first, then its effects land.
export function doActivity(g, actId, rng = Math.random) {
  const act = ACTIVITIES.find((a) => a.id === actId);
  if (!act || blockedReason(act, g)) return g;
  if (act.sleep) {
    const toMorning = (24 - g.life.hour + 7) % 24 || 24;
    const n = advance(g, toMorning, { asleep: true });
    const rested = Math.min(toMorning, 9) / 8;
    const out = { ...n, fatigue: clampFatigue((n.fatigue ?? 0) - 70 * rested), life: { ...n.life, mood: Math.min(100, n.life.mood + 6) } };
    say(out.life, toMorning < 6 ? "A short night. You're still tired." : "You slept through to morning.");
    return recordActivity(out, act, actId);
  }
  if (act.board || act.course || act.dress || act.shop || act.panel) return recordActivity(advance(g, act.hours), act, actId);
  // a short account of a long activity, stamped with its start, before its summary line (a nap is sleep: none)
  const n = actId === "nap" ? advance(g, act.hours)
    : logActivityNotes(advance(g, act.hours), { activity: actId, day: g.life.day, hour: g.life.hour, hours: act.hours });
  const usesPantry = act.usesPantry && (n.life.pantry || 0) > 0;
  const effects = act.usesPantry ? { ...act.effects, money: usesPantry ? 0 : -9 } : act.effects || {};
  const label = act.usesPantry ? usesPantry ? "Cook and eat using a pantry meal." : "Cook and eat after a corner-store run." : `${act.name}.`;
  let out = applyEffects(n, effects, label);
  const cs = wornStats(out);
  if (act.laundry) out.life = { ...out.life, closet: launder(out.life.closet) };
  if (act.effects?.fitness || act.effects?.stamina) out.life = { ...out.life, closet: soil(out.life.closet, out.avatar?.wardrobe, DIRT_WORKOUT) };
  if (act.social && cs.style) out.life = { ...out.life, mood: Math.max(0, Math.min(100, out.life.mood + SOCIAL_MOOD_PER_STYLE * cs.style)) };
  if (act.reputation) out.reputation = Math.min(100, (out.reputation || 0) + act.reputation * Math.max(0, 1 + REP_PER_PRO * cs.pro));
  if (act.morale) out.morale = Math.min(100, (out.morale ?? 50) + act.morale);
  if (act.substance) out = applySubstanceUse(out, act.substance.id, { amount: act.substance.amount });
  if (act.illegal) {
    const result = buyIllegal(out, act.illegal.sub, { price: act.illegal.price }, rng);
    out = result.g;
  }
  if (act.shoplift) {
    const result = shoplift(out, { where: g.life.location, value: act.shoplift.value }, rng);
    out = result.caught
      ? result.g
      : { ...result.g, money: (result.g.money || 0) + act.shoplift.value / 2,
        life: { ...result.g.life, log: [...result.g.life.log, { day: result.g.life.day, hour: result.g.life.hour, text: "You sell it online." }] } };
  }
  if (act.run) out = act.run(out, rng);
  // A bill you cannot pay goes on a payment plan (debt); it does not make money negative.
  if ((out.money || 0) < 0) {
    const owed = -out.money;
    out = { ...out, money: 0, debt: (out.debt || 0) + owed };
    out.life = { ...out.life, log: [...(out.life.log || []), { day: out.life.day, hour: out.life.hour, text: `You could not cover ${usd(owed)}. It went on a payment plan.` }] };
  }
  return recordActivity(out, act, actId, usesPantry);
}

function recordActivity(g, act, actId, usesPantry = false) {
  const pantry = (g.life.pantry || 0) - (usesPantry ? 1 : 0) + (act.pantry || 0);
  return { ...g, life: { ...g.life, pantry, lastDone: { ...(g.life.lastDone || {}), [actId]: g.life.day } } };
}

export function travelBlock(g, locId, opts = {}) {
  const { mode = "walk", risky = false } = opts;
  const access = canVisit(g, locId);
  if (access) return access;
  if (g.life.location === locId) return "You are already here.";
  if (g.life.onShift) return "You're on shift";
  if (g.life.pendingCall) return "Finish the pending call first.";
  const entry = modesFor(g, GEO_ALL[locId] ? locId : "home").find((candidate) => candidate.mode === mode);
  if (!entry?.available) return entry?.why || "Travel mode unavailable.";
  if (mode === "car" && entry.why && !risky) return entry.why;
  return null;
}

export function travel(g, locId, { mode = "walk", risky = false, skipFare = false } = {}, rng = Math.random) {
  if (travelBlock(g, locId, { mode, risky, skipFare })) return g;
  const destination = GEO_ALL[locId] ? locId : "home";
  let n = depart(g, rng);
  const plan = mode === "car" ? parkingPlan(n, destination, { risky }) : null;
  const trip = tripOutcome(n, destination, mode, { risky }, rng);
  if (trip.log.length) n = { ...n, life: { ...n.life,
    log: [...(n.life.log || []), ...trip.log.map((text) => ({ day: n.life.day, hour: n.life.hour, text }))] } };
  n = advance(n, trip.hours);
  n = { ...n, money: cents((n.money || 0) - (mode === "bus" && skipFare ? 0 : trip.cost)) };
  if (Object.keys(trip.effects).length) n = applyEffects(n, trip.effects, `${mode[0].toUpperCase()}${mode.slice(1)} trip.`);
  if (mode === "bus" && skipFare && trip.cost > 0) n = fareEvasion(n, rng).g;
  n = arrive(n, locId, mode, plan);
  n = { ...n, life: { ...n.life, location: locId } };
  if (mode === "car") {
    const night = n.life.hour >= 20 || n.life.hour < 6;
    const stop = trafficStop(n, { night }, rng);
    n = stop.g;
    if (stop.dui) n = suspendLicense(n, stop.suspendLicenseDays, "Driving under the influence.");
    if (stop.arrested) {
      n = advance(n, JAIL_HOURS);
      n = { ...n, life: { ...n.life, location: "home",
        transport: { ...(n.life.transport || {}), parkedAt: null },
        conduct: { ...(n.life.conduct || {}), fines: [...(n.life.conduct?.fines || []),
          { day: n.life.day, amount: 250, reason: "vehicle impound", paid: false }] } },
      };
      n = { ...n, life: { ...n.life, log: [...n.life.log, { day: n.life.day, hour: n.life.hour,
        text: "Your car was impounded. The release fine is $250." }] } };
    }
  }
  return n;
}
export const wait = (g, hours, rng) => advance(g, hours, rng ? { rng } : {});

// Pay and credit for a shift you showed up for; the clock moves to the shift's end.
function creditShift(g, jobId, { advanceClock }) {
  const job = JOBS[jobId];
  const end = job.start + job.hours;
  // Paid for the hours actually worked: a late start loses pay, an early arrival is not paid for time before the shift.
  const hrs = Math.min(job.hours, Math.max(0, end - g.life.hour));
  const shiftDay = g.life.day;
  // Capture income multiplier before advance (which may lose difficulty via pack hooks)
  const incomeMult = scale(g, "income"); // difficulty: income multiplier for wages
  let n = { ...g, life: { ...g.life, worked: { ...g.life.worked, [jobId]: shiftDay }, workedToday: true } };
  // Arriving early means waiting for the start: the clock always ends at the shift's end.
  if (advanceClock) {
    n = advance(n, Math.max(0, end - g.life.hour));
    // a worked-out shift leaves a short account (call shifts already have their calls)
    n = logActivityNotes(n, { activity: `shift:${jobId}`, day: shiftDay, hour: g.life.hour, hours: hrs });
  }
  else n = { ...n, life: { ...n.life, hour: end % 24, day: n.life.day + Math.floor(end / 24) } };
  const wage = job.pay * hrs * incomeMult;
  const career = { ...(n.life.career || {}), [jobId]: Math.min(60, ((n.life.career || {})[jobId] || 0) + 2) };
  n = { ...n, life: { ...n.life, career, callsRun: (n.life.callsRun || 0) + (job.calls ? (job.callsPerShift || 3) : 0) } };
  n = applyEffects(n, { ...(job.work || {}), money: wage, burnout: job.calls ? 5 : 3 }, `${job.name} shift done. Paid $${Math.round(wage)}.`);
  n = applyWageSweep(n, wage);
  return shiftDone(n, jobId);
}
// A shift with no calls: work it out right here.
export function workShift(g, jobId) {
  if (startableShift(g.life) !== jobId || JOBS[jobId].calls) return g;
  if (intoxicated(g)) return refuseImpairedShift(g, jobId);
  return creditShift(g, jobId, { advanceClock: true });
}

export function refuseImpairedShift(g, jobId) {
  const job = JOBS[jobId];
  const result = drugTest(g, { employer: job.employer, kind: "suspicion" });
  let next = result.positive.length
    ? testConsequence(result.g, { employer: job.employer, kind: "suspicion", positive: result.positive })
    : result.g;
  next = { ...next, life: { ...next.life, jobs: next.life.jobs.filter((id) => id !== jobId) } };
  say(next.life, result.positive.length
    ? `You were removed from ${job.name} after a fitness-for-duty test.`
    : `You were removed from ${job.name} because you were not fit for duty.`);
  return next;
}
// A shift whose calls already ran through the call loop: credit it and set the clock to its end.
// The call loop already tired you out, so the hours don't drain energy again.
export function finishCallShift(g, jobId) {
  const life = g.life || newLife();
  let n = creditShift({ ...g, life }, jobId, { advanceClock: false });
  n = { ...n, life: { ...n.life, location: JOBS[jobId].location, satiety: Math.max(0, n.life.satiety - 25) } };
  return callDone(n, { scen: null, source: "shift", jobId, correct: null, died: false });
}

// The call queue for a shift that runs calls (not "ch1", which Chapter 1 seeds itself).
export function shiftQueue(jobId, rng = Math.random) {
  const job = JOBS[jobId];
  if (!Array.isArray(job.calls)) return [];
  return [...job.calls].sort(() => rng() - 0.5).slice(0, job.callsPerShift || 2);
}

// no anchor, game estimate
export const TURNOVER = {
  ift: 0.75,
  ems911: 0.75,
  medic911: 0.75,
  volunteerRescue: 0.5,
  eventMedic: 0.25,
  bystander: 0.25,
};

export const pagedJob = (jobId) => Array.isArray(JOBS[jobId]?.calls);
export const onShiftNow = (life) => !!life.onShift;
export const nextPage = (life) => life.onShift?.pages.find((page) => !page.fired) || null;

export function startPagedShift(g, jobId, rng = Math.random) {
  if (startableShift(g.life) !== jobId || !pagedJob(jobId)) return g;
  if (intoxicated(g)) return refuseImpairedShift(g, jobId);
  const job = JOBS[jobId], start = g.life.day * 24 + job.start, end = start + job.hours;
  const scenarios = shiftQueue(jobId, rng), slotLen = (job.hours - 1) / (job.callsPerShift || 2);
  const pages = scenarios.map((scen, i) => ({
    scen,
    t: start + i * slotLen + 0.25 + rng() * (slotLen * 0.6),
    fired: false,
    done: false,
  }));
  const life = { ...g.life, worked: { ...g.life.worked, [jobId]: g.life.day }, workedToday: true,
    onShift: { jobId, end, pages } };
  say(life, `Shift started: ${job.name}.`);
  return { ...g, life };
}

export function waitForCall(g) {
  const shift = g.life.onShift;
  if (!shift || g.life.pendingCall) return g;
  const now = g.life.day * 24 + g.life.hour, page = nextPage(g.life);
  if (page && page.t <= now) {
    const pages = shift.pages.map((p) => p === page ? { ...p, fired: true } : p);
    return { ...g, life: { ...g.life, onShift: { ...shift, pages },
      pendingCall: { scen: page.scen, source: "shift", jobId: shift.jobId, t: page.t, loc: g.life.location } } };
  }
  return advance(g, Math.max(0, (page?.t ?? shift.end) - now));
}

// Time and a half past the shift's end. [A] A design estimate for the opening weeks.
export const OVERTIME_RATE = 1.5;

export function settleShiftIfOver(g) {
  const shift = g.life?.onShift;
  if (!shift) return g;
  const nowHour = g.life.day * 24 + g.life.hour;
  // A call still open at the end of the shift keeps the clock running and puts the crew on overtime.
  if (g.life.pendingCall && nowHour >= shift.end && !shift.overtimeNoted) {
    const life = { ...g.life, onShift: { ...shift, overtimeNoted: true },
      log: [...(g.life.log || []), { day: g.life.day, hour: g.life.hour,
        text: "You are on overtime. The shift ends when this call is cleared." }] };
    return { ...g, life };
  }
  if (g.life.pendingCall || nowHour < shift.end) return g;
  const job = JOBS[shift.jobId];
  const incomeMult = scale(g, "income"); // difficulty: income multiplier for wages
  const overtimeHours = Math.max(0, shift.overtime || 0);
  const regularRate = job.pay * incomeMult;
  const overtimeRate = job.pay * OVERTIME_RATE * incomeMult;
  const regularPay = regularRate * job.hours;
  const overtimePay = overtimeRate * overtimeHours;
  const wage = cents(regularPay + overtimePay);
  const payStub = { day: g.life.day, jobId: shift.jobId, name: job.name, regularHours: job.hours,
    regularRate: cents(regularRate), regularPay: cents(regularPay), overtimeHours: cents(overtimeHours),
    overtimeRate: cents(overtimeRate), overtimePay: cents(overtimePay), total: wage };
  const career = { ...(g.life.career || {}), [shift.jobId]: Math.min(60, ((g.life.career || {})[shift.jobId] || 0) + 2) };
  let n = { ...g, life: { ...g.life, onShift: null, career, workedToday: true } };
  // a quiet shift (no page was run) leaves a short account; a shift with calls already has them
  if (!(shift.pages || []).some((p) => p.done)) {
    const start = shift.end - job.hours;
    n = logActivityNotes(n, { activity: `shift:${shift.jobId}`, day: Math.floor(start / 24), hour: start - Math.floor(start / 24) * 24,
      hours: job.hours, quiet: true });
  }
  let paid = n;
  if (overtimeHours > 0) {
    const log = [...(paid.life.log || []), { day: paid.life.day, hour: paid.life.hour,
      text: `Overtime: ${cents(overtimeHours)} hours at $${overtimeRate.toFixed(2)} an hour.` }];
    paid = { ...paid, life: { ...paid.life, log } };
  }
  const payLog = [...(paid.life.log || []), { day: paid.life.day, hour: paid.life.hour,
    text: `Pay stub: $${cents(regularPay).toFixed(2)} regular${overtimeHours > 0 ? ` plus $${cents(overtimePay).toFixed(2)} overtime` : ""}, $${wage.toFixed(2)} total.` }];
  paid = { ...paid, life: { ...paid.life, log: payLog, payStub } };
  paid = applyEffects(paid, { money: wage, burnout: 5 }, `Shift over. Paid $${wage.toFixed(2)}.`);
  return shiftDone({ ...applyWageSweep(paid, wage), fatigue: n.fatigue }, shift.jobId);
}

export function finishLifeCall(g, { correct, died, callHours } = {}) {
  const pending = g.life?.pendingCall;
  if (!pending) return g;
  const hours = Math.max(0.25, Math.min(4, callHours ?? 0.25));
  const n0 = advance(g, hours + (TURNOVER[pending.source === "bystander" ? "bystander" : pending.jobId] || 0), { noDrain: true });
  let n = n0;
  if (pending.source === "shift") {
    const shift = n.life.onShift;
    const career = { ...(n.life.career || {}), [pending.jobId]: Math.min(60, ((n.life.career || {})[pending.jobId] || 0) + 1) };
    const pages = shift.pages.map((page) => page.scen === pending.scen && page.t === pending.t
      ? { ...page, done: true } : page);
    // Extra time is all the work past the shift's end, kept on the shift until it settles.
    const nowAfter = n.life.day * 24 + n.life.hour;
    const overtime = Math.max(shift.overtime || 0, Math.max(0, nowAfter - shift.end));
    n = { ...n, life: { ...n.life, onShift: { ...shift, pages, overtime }, career, callsRun: (n.life.callsRun || 0) + 1 } };
    if (died && JOBS[pending.jobId]?.drugTest) {
      const result = drugTest(n, { employer: JOBS[pending.jobId].employer, kind: "post" });
      if (result.positive.length) {
        n = testConsequence(result.g, { employer: JOBS[pending.jobId].employer, kind: "post", positive: result.positive });
        n = { ...n, life: { ...n.life, jobs: n.life.jobs.filter((id) => id !== pending.jobId) } };
      } else n = result.g;
    }
  } else {
    const mood = died ? -10 : correct ? 6 : 0;
    n = { ...applyEffects(n, { mood }, "You stayed until the ambulance left."), fatigue: n.fatigue };
  }
  n = { ...n, life: { ...n.life, pendingCall: null, location: pending.loc } };
  n = callDone(n, { scen: pending.scen, source: pending.source, jobId: pending.jobId || null, correct, died });
  return settleShiftIfOver(n);
}

export function declineCall(g) {
  const pending = g.life?.pendingCall;
  if (!pending || pending.source !== "bystander") return g;
  const n = { ...g, life: { ...g.life, pendingCall: null } };
  return { ...applyEffects(n, { mood: -3 }, "You let someone else handle it."), fatigue: g.fatigue };
}

// ── Stamina and burnout ───────────────────────────────────────────────────
// Stamina 40 is ordinary; 100 tires you about 40% less, 0 about 30% more. Burnout eats into it.
export function tireMult(life) {
  const st = Math.max(0, (life.stamina ?? 40) - (life.burnout || 0) * 0.3);
  return 1.3 - st * 0.007;
}
// Called at midnight: a day with no shift or class is a day off and lets burnout fall; six working days in a row
// make it climb. Heavy burnout wears stamina down.
function endOfDay(life) {
  if (life.workedToday) {
    life.workStreak = (life.workStreak || 0) + 1;
    if (life.workStreak >= 6) life.burnout = Math.min(100, (life.burnout || 0) + 3);
  } else {
    life.workStreak = 0;
    life.burnout = Math.max(0, (life.burnout || 0) - 6);
  }
  if ((life.burnout || 0) > 60) life.stamina = Math.max(0, (life.stamina ?? 40) - 1);
  life.workedToday = false;
}
export const burnoutLabel = (b) => (b >= 85 ? "Burnt out" : b >= 60 ? "Worn down" : b >= 30 ? "Stretched" : "Fresh");

// ── Courses (the climb) ───────────────────────────────────────────────────
// Courses are paid appointments. Terms start on the first day of each season; First Aid runs any Saturday.
// gives: a card (certs) and/or a provider level. The exam is knowledge, attendance and a little luck.
export const CERT_NAME = { firstaid: "First Aid and CPR card", emr: "EMR certification", emt: "EMT certification",
  aemt: "AEMT certification", paramedic: "Paramedic certification",
  cna: "CNA certificate", deescalation: "de-escalation certificate", dispatchBasics: "dispatch basics certificate",
  pharmacyTech: "pharmacy technician certificate", phlebotomy: "phlebotomy certificate",
  wfr: "Wilderness First Responder card", wemt: "Wilderness EMT card", flightMedic: "flight medic certification", tacmed: "tactical medic certification",
  huet: "helicopter underwater escape card" };
export const COURSES = {
  firstaid: { name: "First Aid and CPR", location: "gym", days: [5], start: 9, hours: 8, cost: 60, sessions: 1, oneDay: true,
    gives: { cert: "firstaid" }, passScore: 0, desc: "One Saturday: CPR, choking, bleeding control, the AED. Everyone passes who shows up." },
  emr: { name: "EMR course", location: "college", days: [0, 2], start: 18, hours: 3, cost: 450, needs: ["firstaid"],
    gives: { cert: "emr", level: "emr" }, passScore: 70, desc: "One season, Monday and Wednesday evenings. The first certification that lets you treat." },
  emt: { name: "EMT course", location: "college", days: [1, 3, 5], start: 18, hours: 4, cost: 1100, needs: ["firstaid"],
    gives: { cert: "emt", level: "emt" }, passScore: 70, desc: "One season, Tuesday, Thursday and Saturday evenings. The job ticket for most ambulance work." },
  aemt: { name: "AEMT course", location: "college", days: [0, 2], start: 18, hours: 4, cost: 1400, needs: ["emt"], minCalls: 20,
    gives: { cert: "aemt", level: "aemt" }, passScore: 72, desc: "One season. IVs, more medications. Needs 20 calls run as an EMT or better." },
  paramedic: { name: "Paramedic program", location: "hospital", days: [0, 2, 4], start: 8, hours: 8, cost: 6000, needs: ["emt"],
    minReputation: 15, minDaysWorked: 84, seasons: 2, gives: { cert: "paramedic", level: "paramedic" }, passScore: 75,
    desc: "Two seasons of days at Northwood General. Needs EMT, a season of work behind you, and a reputation." },
};
const LEVEL_OF = { emr: 1, emt: 2, aemt: 3, paramedic: 4 };

function courseDates(id, day, hour = 24) {
  const c = COURSES[id];
  // A one-day class signed up for before it starts on its own weekday is today's class.
  if (c.oneDay) { let d = hour <= c.start ? day : day + 1; while (weekday(d) !== c.days[0]) d++; return { startDay: d, endDay: d }; }
  const s = nextSeasonStart(day);
  return { startDay: s, endDay: s + SEASON_DAYS * (c.seasons || 1) - 1 };
}
export function courseBlock(g, id) {
  const c = COURSES[id], life = g.life;
  if (life.course) return `You are already signed up for ${COURSES[life.course.id].name}`;
  if ((life.certs || []).includes(c.gives.cert)) return "You already hold this";
  if (c.gives.level && levelN(g) >= LEVEL_OF[c.gives.level]) return "You are already past this level";
  for (const n of c.needs || []) if (!(life.certs || []).includes(n)) return `Needs ${CERT_NAME[n]}`;
  if (c.minCalls && (life.callsRun || 0) < c.minCalls) return `Needs ${c.minCalls} calls run (you have ${life.callsRun || 0})`;
  if (c.minReputation && (g.reputation ?? 0) < c.minReputation) return `Needs reputation ${c.minReputation}`;
  if (c.minDaysWorked && Object.keys(life.career || {}).length === 0) return "Needs time working in EMS first";
  const clash = life.jobs.find((j) => overlaps(JOBS[j], c));
  if (clash) return `Clashes with ${JOBS[clash].name}`;
  const cls = PATHS[life.path]?.classes;
  if (cls && overlaps(cls, c)) return `Clashes with your ${cls.name.toLowerCase()}`;
  if (c.oneDay && (g.money || 0) < c.cost) return `Costs $${c.cost}`;
  return null;
}
/** Sign up. Fees over your savings go on a student loan (First Aid has to be paid in cash). */
export function enrollCourse(g, id) {
  if (courseBlock(g, id)) return g;
  const c = COURSES[id], { startDay, endDay } = courseDates(id, g.life.day, g.life.hour);
  const pay = Math.min(g.money || 0, c.cost), loan = c.cost - pay;
  const life = { ...g.life, course: { id, startDay, endDay, attended: 0, missed: 0, lastDay: 0 } };
  say(life, `Signed up: ${c.name}, starts ${dateText(startDay)}. Paid ${usd(pay)}${loan ? `, ${usd(loan)} on a student loan` : ""}.`);
  return { ...g, money: (g.money || 0) - pay, debt: (g.debt || 0) + loan, life };
}
export function courseSessionNow(life) {
  const k = life.course, c = k && COURSES[k.id];
  return !!c && life.location === c.location && life.day >= k.startDay && life.day <= k.endDay && scheduledToday(c, life.day) &&
    k.lastDay !== life.day && life.hour >= c.start - 1 && life.hour <= c.start + 0.5;
}
// result: the class's lecture score (education/LecturePlayer, 0..1) when it had one. Paying attention in class is
// where the learning happens: a strong quiz roughly doubles what a weak one gives, and it counts toward the exam.
export function attendCourse(g, result = null) {
  if (!courseSessionNow(g.life)) return g;
  const c = COURSES[g.life.course.id];
  let n = { ...g, life: { ...g.life, course: { ...g.life.course, lastDay: g.life.day } } };
  n = advance(n, c.start + c.hours - n.life.hour);
  const sc = result?.score;
  const k = n.life.course;
  n = { ...n, life: { ...n.life, workedToday: true, course: { ...k, attended: k.attended + 1,
    ...(sc != null ? { scoreSum: (k.scoreSum || 0) + sc, scoreN: (k.scoreN || 0) + 1 } : {}) } } };
  const learn = (c.oneDay ? 3 : 1.5) * (sc != null ? 0.5 + sc : 1);
  return applyEffects(n, { fatigue: c.oneDay ? 10 : 7, mood: sc != null && sc >= 0.8 ? 2 : -1, knowledge: learn, confidence: sc != null && sc >= 0.8 ? 1 : 0.5, burnout: 1 },
    `${c.name} session${sc != null ? ` (class score ${Math.round(sc * 100)}%)` : ""}.`);
}
// The day after the last session: the exam.
function settleCourse(life, g, rng) {
  const k = life.course, c = COURSES[k.id];
  const total = k.attended + k.missed, att = total ? k.attended / total : 0;
  life.course = null;
  if (c.oneDay) {
    if (k.attended) { life.certs = [...(life.certs || []), c.gives.cert]; say(life, `You passed ${c.name}. Your card came in the mail: ${CERT_NAME[c.gives.cert]}.`); life.flags = { ...life.flags, justCertified: c.gives.cert }; }
    else say(life, `You never showed up to ${c.name}. The fee is gone.`);
    return;
  }
  const classAvg = k.scoreN ? k.scoreSum / k.scoreN : 0.6;   // how you did in class quizzes and labs
  const score = Math.round(30 + (g.knowledge ?? 10) * 1.4 + att * 30 + (classAvg - 0.6) * 25 + (rng() * 16 - 8) - (life.burnout || 0) / 10);
  life.coursesDone = [...(life.coursesDone || []), { id: k.id, score, att: Math.round(att * 100), day: life.day }];
  if (att < 0.75) { say(life, `${c.name}: you missed too many sessions (attended ${Math.round(att * 100)}%) and were dropped before the exam.`); return; }
  if (score >= c.passScore) {
    life.certs = [...(life.certs || []), c.gives.cert];
    life.flags = { ...life.flags, justCertified: c.gives.cert, newLevel: c.gives.level };
    say(life, `${c.name} exam: ${score}. You passed. ${CERT_NAME[c.gives.cert]}.`);
  } else say(life, `${c.name} exam: ${score}, needed ${c.passScore}. You can sign up again next season.`);
}
