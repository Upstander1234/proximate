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
//     missesThisWeek:{id:n}, shiftsMissed, career:{id:points}, storyPending, log:[{day,hour,text}] }
// Energy is NOT stored here: it is 100 - g.fatigue, so the campaign's existing fatigue (which the call
// engine already reads) stays the one truth. Provider level is g.level (scope.js LEVELS).

import { clampFatigue } from "./core.js";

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
/** First day of the next season (term starts). */
export const nextSeasonStart = (day) => (Math.floor((day - 1) / SEASON_DAYS) + 1) * SEASON_DAYS + 1;
export const RENT = 150; // per week, due Sunday night
export const GRACE_HOURS = 1; // how late you can start a shift
export const STAT_SOFT_CAP = 25;
export const STAT_HARD_CAP = 50;
const LEVEL_N = { layperson: 0, emr: 1, emt: 2, aemt: 3, paramedic: 4, unlimited: 5 };
export const LEVEL_NAME = ["Layperson", "EMR", "EMT", "AEMT", "Paramedic"];

// Needs drain per hour awake; sleep restores energy instead.
const SATIETY_PER_HOUR = 4;
const MOOD_PER_HOUR = 0.8;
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
  return { day: 1, hour: 7, location: "home", satiety: 70, mood: 60, rentDueDay: 7, rentLate: 0, path,
    jobs: P.startJob ? [P.startJob] : [], worked: {}, missesThisWeek: {}, shiftsMissed: 0, career: {},
    school: P.classes ? { attended: 0, missed: 0, missedThisWeek: 0, standing: 70, lastDay: 0 } : null,
    storyPending: null, log: [],
    // stamina: how much work you can take (slow). burnout: how worn down you are (slow, 0 to 100).
    stamina: 40, burnout: 0, workStreak: 0, workedToday: false,
    certs: [], course: null, coursesDone: [], flags: {}, seen: {}, callsRun: 0 };
}

export const weekday = (day) => (day - 1) % 7; // day 1 is a Monday
export const dayName = (day) => DAYS[weekday(day)];
export function clock(hour) {
  const h = Math.floor(hour) % 24, m = Math.round((hour - Math.floor(hour)) * 60);
  return `${String(h).padStart(2, "0")}:${String(m === 60 ? 0 : m).padStart(2, "0")}`;
}
export function timeOfDay(hour) {
  return hour < 6 ? "night" : hour < 12 ? "morning" : hour < 18 ? "afternoon" : "evening";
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
// hours: [open, close) in 24h; travel: hours to get there from anywhere else.
export const LOCATIONS = {
  home: { name: "Apartment", travel: 0.5, hours: [0, 24], blurb: "A one-bedroom near campus. Rent is due every Sunday." },
  station: { name: "PATROL Station", travel: 0.5, hours: [0, 24], blurb: "Campus first-response. Your supervisor and the crew are around." },
  library: { name: "University Library", travel: 0.5, hours: [8, 22], blurb: "Quiet floors, an EMS reference shelf, and a computer lab." },
  gym: { name: "Rec Center", travel: 0.5, hours: [6, 23], blurb: "Weights, a track, and the classroom where CPR courses run." },
  diner: { name: "Corner Diner", travel: 0.5, hours: [6, 22], blurb: "Cheap food, open early." },
  park: { name: "Riverside Park", travel: 0.75, hours: [0, 24], blurb: "A running loop along the river." },
  arena: { name: "Northwood Arena", travel: 0.75, hours: [0, 24], blurb: "Concerts and games. EventMed runs the first-aid post." },
  dispatch: { name: "County Dispatch Center", travel: 0.75, hours: [0, 24], blurb: "A dim room of screens where every 911 call starts." },
  hospital: { name: "Northwood General", travel: 0.75, hours: [0, 24], blurb: "The county's main emergency department." },
  crosswind: { name: "Crosswind Transport Base", travel: 1, hours: [0, 24], blurb: "A lot full of transfer ambulances and a dispatch window." },
  ems4: { name: "County EMS Station 4", travel: 0.75, hours: [0, 24], blurb: "Two ambulances, a day room, and a busy district." },
  lecture: { name: "University lecture halls", travel: 0.5, hours: [7, 22], blurb: "Biology, chemistry, and an 8 a.m. you will regret." },
  college: { name: "Northwood Community College", travel: 0.75, hours: [8, 22], blurb: "Evening sections full of people who work all day." },
  rescue: { name: "Northwood Volunteer Rescue", travel: 0.75, hours: [0, 24], blurb: "A two-bay building run on donations." },
};

// ── EMS jobs ───────────────────────────────────────────────────────────────
// level: minimum provider level (0 layperson .. 4 paramedic). days: weekday indexes (0 = Monday).
// calls: scenario pool the shift runs through the real call loop ("ch1" = Chapter 1's PATROL queue);
// work: effects of a shift with no calls. difficulty: readiness needed to be safe at the weekly review.
// volunteer: misses and low readiness only warn, they never end the post.
const INTOX = ["frequentFlyerIntoxicated", "frequentFlyerCannabis"];
export const JOBS = {
  patrol: { name: "PATROL volunteer", employer: "Northwood University PATROL", location: "station", level: 0, paths: ["university"], cert: "firstaid",
    days: [0, 2, 5], start: 8, hours: 8, pay: 12, uniform: "patrol", calls: "ch1", difficulty: 0, volunteer: true,
    desc: "Campus first response on foot. A small student stipend." },
  volunteerRescue: { name: "Volunteer rescue member", employer: "Northwood Volunteer Rescue", location: "rescue", level: 0, cert: "firstaid",
    days: [5, 6], start: 9, hours: 8, pay: 0, uniform: "patrol", difficulty: 0, volunteer: true, callsPerShift: 2,
    calls: ["benignFaint", "minorSprain", "chronicBackPain", "allergicReactionMildCall", "panicAttackHyperventilation", "fbao"],
    desc: "Weekend duty crews. Unpaid, but you ride on real calls." },
  fleetPorter: { name: "Ambulance fleet porter", employer: "Crosswind Medical Transport", location: "crosswind", level: 0,
    days: [0, 2, 4], start: 8, hours: 8, pay: 15, uniform: "ift", difficulty: 6,
    work: { fatigue: 18, satiety: -8, mood: -2, fitness: 0.5, knowledge: 0.3 },
    desc: "Wash, fuel and restock the transfer rigs. You learn where everything lives." },
  cprAide: { name: "CPR instructor aide", employer: "Northwood Rec Center", location: "gym", level: 0, minKnowledge: 13, cert: "firstaid",
    days: [1, 3], start: 18, hours: 3, pay: 16, uniform: "cprInstructor", difficulty: 10,
    work: { fatigue: 8, mood: 2, confidence: 1, knowledge: 0.5 },
    desc: "Run the manikins, check hand placement, keep the class on time." },
  eventMedic: { name: "Event medic", employer: "EventMed", location: "arena", level: 1,
    days: [4, 5], start: 18, hours: 6, pay: 20, uniform: "eventMedic", difficulty: 14, callsPerShift: 2,
    calls: [...INTOX, "minorSprain", "heatStroke", "benignFaint", "allergicReactionMildCall", "allergicReactionModerateCall",
      "panicAttackHyperventilation", "seizure", "asthmaAttack", "cocaineToxicity", "hyponatremia"],
    desc: "Friday and Saturday nights at the first-aid post." },
  callTaker: { name: "911 call-taker trainee", employer: "County Dispatch", location: "dispatch", level: 1,
    days: [6, 1], start: 7, hours: 8, pay: 19, uniform: "dispatcher", difficulty: 16,
    work: { fatigue: 16, mood: -3, knowledge: 1.5, confidence: 0.5 },
    desc: "Answer 911, read the protocol cards, coach CPR over the phone." },
  edTech: { name: "ED technician", employer: "Northwood General", location: "hospital", level: 2,
    days: [0, 3], start: 7, hours: 12, pay: 21, uniform: "edTech", difficulty: 18,
    work: { fatigue: 28, satiety: -10, mood: -4, knowledge: 2.5, fitness: 0.5 },
    desc: "EKGs, splints, vitals and transport inside the ED. You see what happens after handoff." },
  ift: { name: "IFT EMT", employer: "Crosswind Medical Transport", location: "crosswind", level: 2,
    days: [1, 4], start: 8, hours: 10, pay: 19, uniform: "ift", difficulty: 16, callsPerShift: 2,
    calls: ["hyperkalemiaMissedDialysis", "deliriumFluctuating", "hypothyroidSluggish", "copdExacerbationCall",
      "symptomaticBradycardia", "pleuralEffusionCall", "deepVeinThrombosis", "bowelObstruction", "chronicBackPain",
      "firstDegreeAVBlock", "covidPneumonia"],
    desc: "Dialysis runs, nursing homes, hospital to hospital." },
  ems911: { name: "911 EMT", employer: "Northwood County EMS", location: "ems4", level: 2, minReputation: 10,
    days: [2, 6], start: 7, hours: 12, pay: 23, uniform: "ems911", difficulty: 22, callsPerShift: 3,
    calls: ["chest", "resp", "fbao", "anaph", "od", "fall", "bikeVsCar", "abdPain", "seizure", "asthmaAttack",
      "ischemicStrokeSudden", "severeHypoglycemiaFound", "copdExacerbationCall", "minorSprain", "stableAngina",
      "diabeticKetoacidosisCall", "allergicReactionModerateCall", "heatStroke", "upperGIBleed"],
    desc: "The county 911 contract. Competitive, steady, and busy." },
  medic911: { name: "Paramedic", employer: "Northwood County EMS", location: "ems4", level: 4, minReputation: 20,
    days: [0, 4], start: 7, hours: 12, pay: 34, uniform: "medic", difficulty: 30, callsPerShift: 3,
    calls: ["ami", "chestPainM", "chestPainF", "svt", "atrialFibrillationRVR", "thirdDegreeAVBlock", "monomorphicVT",
      "cardiogenicShock", "septicShock", "pe", "od", "anaph", "stabChest", "abdGSW", "motorcycle", "statusEpilepticus",
      "hyperkalemiaMissedDialysis", "tricyclicOverdose", "severePreeclampsia", "intracerebralHemorrhageCollapse"],
    desc: "Lead the call. The monitor, the drugs, the decisions." },
};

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
  if (life.jobs.includes(jobId)) return "You already work here";
  if (job.paths && !job.paths.includes(life.path || "university")) return `Only for ${job.paths.map((p) => PATHS[p].short.toLowerCase()).join(" or ")}s`;
  if (levelN(g) < job.level) return `Needs ${LEVEL_NAME[job.level]} certification`;
  if (job.cert && !(life.certs || []).includes(job.cert)) return `Needs a ${CERT_NAME[job.cert] || job.cert}`;
  if (job.minKnowledge && (g.knowledge ?? 10) < job.minKnowledge) return `Needs knowledge ${job.minKnowledge}`;
  if (job.minReputation && (g.reputation ?? 0) < job.minReputation) return `Needs reputation ${job.minReputation}`;
  const clash = life.jobs.find((j) => overlaps(JOBS[j], job));
  if (clash) return `Clashes with ${JOBS[clash].name}`;
  const cls = PATHS[life.path]?.classes;
  if (cls && overlaps(cls, job)) return `Clashes with your ${cls.name.toLowerCase()}`;
  if (life.jobs.length >= 3) return "You can't hold more than three jobs";
  return null;
}
const say = (life, text) => { life.log = [...(life.log || []), { day: life.day, hour: life.hour, text }]; };
export function applyJob(g, jobId) {
  if (applyBlock(g, jobId)) return g;
  const life = { ...g.life, jobs: [...g.life.jobs, jobId] };
  say(life, `Hired: ${JOBS[jobId].name} at ${JOBS[jobId].employer}. Shifts ${JOBS[jobId].days.map((d) => DAYS[d].slice(0, 3)).join("/")} at ${clock(JOBS[jobId].start)}.`);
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
  { id: "sleep", at: ["home"], name: "Sleep until morning", sleep: true, desc: "Wake at 7:00. A full night clears most fatigue." },
  { id: "nap", at: ["home"], name: "Nap", hours: 2, effects: { fatigue: -15, mood: 2 }, desc: "Takes the edge off." },
  { id: "cook", at: ["home"], name: "Cook and eat", hours: 1, effects: { money: -6, satiety: 60, mood: 3 }, desc: "Groceries, not takeout." },
  { id: "readText", at: ["home"], name: "Read your EMS textbook", hours: 2, needs: { energy: 20 },
    effects: { fatigue: 6, mood: -3, knowledge: 1 }, desc: "Slow going, but it sticks." },
  { id: "courses", at: ["gym", "college", "hospital", "home"], name: "Look at EMS courses", hours: 0.25, course: true,
    desc: "First aid, EMR, EMT and beyond: what you can sign up for and what it costs." },
  { id: "jobBoard", at: ["home", "library"], name: "Check the EMS job board", hours: 0.5, board: true,
    desc: "Who is hiring, and what they want." },
  { id: "study", at: ["library"], name: "Study", hours: 3, needs: { energy: 25, satiety: 15 },
    effects: { fatigue: 10, mood: -4, knowledge: 2 }, desc: "Protocols, pharmacology and anatomy." },
  { id: "studyGroup", at: ["library"], name: "Join a study group", hours: 2, days: [1, 3], from: 18, needs: { energy: 20 },
    effects: { fatigue: 6, mood: 4, knowledge: 1, confidence: 1 }, desc: "Tuesday and Thursday evenings. Explaining things out loud helps." },
  { id: "lift", at: ["gym"], name: "Lift", hours: 1.5, needs: { energy: 30, satiety: 25 },
    effects: { money: -5, fatigue: 14, satiety: -10, mood: 3, fitness: 2, stamina: 1.5 }, desc: "Day pass $5. Carrying a stair chair takes legs." },
  { id: "run", at: ["park"], name: "Run the river loop", hours: 1, needs: { energy: 30, satiety: 20 },
    effects: { fatigue: 12, satiety: -8, mood: 5, fitness: 1, stamina: 2, burnout: -1 }, desc: "Free, and it clears your head." },
  { id: "walk", at: ["park"], name: "Walk and unwind", hours: 1, effects: { fatigue: -3, mood: 8, burnout: -3 }, desc: "No phone, no radio." },
  { id: "eatOut", at: ["diner"], name: "Eat", hours: 1, effects: { money: -12, satiety: 70, mood: 5 }, desc: "The breakfast special is $12 all day." },
  { id: "crewHang", at: ["station", "ems4"], name: "Hang out with the crew", hours: 1, effects: { mood: 6, burnout: -1 }, morale: 2,
    desc: "Coffee and stories in the day room." },
  { id: "checkRig", at: ["station", "ems4"], name: "Restock and check equipment", hours: 1, needs: { energy: 15 },
    effects: { fatigue: 4, knowledge: 0.5 }, reputation: 1, desc: "Nobody asked. Your supervisor notices." },
  { id: "rideAlong", at: ["ems4"], name: "Ask about a ride-along", hours: 4, needs: { energy: 30 }, days: [5, 6],
    effects: { fatigue: 14, mood: 4, knowledge: 1.5, confidence: 1 }, reputation: 2,
    desc: "Weekends only. Watch a crew work and ask questions between calls." },
  { id: "edObserve", at: ["hospital"], name: "Observe in the ED", hours: 3, needs: { energy: 25 },
    effects: { fatigue: 10, mood: -2, knowledge: 2 }, desc: "Stand in the corner of a resuscitation bay and learn." },
];

export function isOpen(locId, day, hour) {
  const L = LOCATIONS[locId];
  const h = ((hour % 24) + 24) % 24;
  return h >= L.hours[0] && h < L.hours[1];
}

// Why an activity can't start right now, or null if it can.
export function blockedReason(act, g) {
  const life = g.life;
  if (!act.at.includes(life.location)) return "Not here";
  if (!isOpen(life.location, life.day, life.hour)) return "Closed";
  if (act.days && !act.days.includes(weekday(life.day))) return `${act.days.map((d) => DAYS[d].slice(0, 3)).join("/")} only`;
  if (act.from != null && (life.hour < act.from || life.hour > act.from + 1)) return `Starts at ${clock(act.from)}`;
  const close = LOCATIONS[life.location].hours[1];
  if (!act.sleep && life.hour + (act.hours || 0) > close) return "Not enough time before closing";
  if (act.needs?.energy && energyOf(g) < act.needs.energy) return "Too tired";
  if (act.needs?.satiety && life.satiety < act.needs.satiety) return "Too hungry";
  if ((act.effects?.money || 0) < 0 && (g.money || 0) < -act.effects.money) return "Can't afford it";
  return null;
}

// ── Shifts ─────────────────────────────────────────────────────────────────
const scheduledToday = (job, day) => job.days.includes(weekday(day));
// The next shift across all your jobs.
export function nextShift(life) {
  let best = null;
  for (const id of life.jobs) {
    const job = JOBS[id];
    for (let d = life.day; d < life.day + 8; d++) {
      if (!scheduledToday(job, d) || life.worked[id] === d) continue;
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
    return life.location === job.location && scheduledToday(job, life.day) && life.worked[id] !== life.day &&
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
  n = advance(n, c.start + c.hours - n.life.hour);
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
export function advance(g, hours, { asleep = false, rng = Math.random } = {}) {
  let fatigue = g.fatigue ?? 0, money = g.money ?? 0, reputation = g.reputation ?? 0, debt = g.debt ?? 0;
  const life = { ...g.life, log: [...(g.life.log || [])], worked: { ...g.life.worked }, missesThisWeek: { ...g.life.missesThisWeek }, jobs: [...g.life.jobs],
    school: g.life.school ? { ...g.life.school } : null };
  let left = hours;
  while (left > 1e-9) {
    const step = Math.min(1, left);
    left -= step;
    const before = life.hour;
    life.hour += step;
    life.satiety = Math.max(0, life.satiety - SATIETY_PER_HOUR * step * (asleep ? 0.4 : 1));
    if (!asleep) {
      fatigue = clampFatigue(fatigue + FATIGUE_PER_HOUR_AWAKE * step * tireMult(life));
      life.mood = Math.max(0, life.mood - (MOOD_PER_HOUR + (life.satiety < 20 ? 2 : 0) + (life.burnout || 0) / 100) * step);
    }
    // A shift passes without you once its grace hour is over.
    for (const id of life.jobs) {
      const job = JOBS[id], cut = job.start + GRACE_HOURS;
      if (scheduledToday(job, life.day) && life.worked[id] !== life.day && before <= cut && life.hour > cut) {
        life.worked[id] = life.day;
        life.missesThisWeek[id] = (life.missesThisWeek[id] || 0) + 1;
        life.shiftsMissed = (life.shiftsMissed || 0) + 1;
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
      if (life.course && life.day > life.course.endDay) settleCourse(life, g, rng);
      if (dayOfSeason(life.day) === 1) say(life, `${seasonOf(life.day)} begins. Year ${yearOf(life.day)}.`);
      if (life.day > life.rentDueDay) {
        const owed = RENT + life.rentLate * 25;
        if (money >= owed) {
          money -= owed;
          say(life, `Rent paid: $${owed}.${life.rentLate ? " The late fee hurt." : ""}`);
          life.rentLate = 0;
        } else {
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
        reputation = weeklyReview({ ...g, fatigue, money, reputation }, life, rng);
      }
    }
  }
  if (life.satiety === 0 && !asleep) say(life, "You're running on empty. Eat something.");
  let level = g.level;
  if (life.flags?.newLevel) { level = life.flags.newLevel; life.flags = { ...life.flags, newLevel: null }; }
  return { ...g, fatigue, money, reputation, debt, level, life };
}

export function applyEffects(n, e, label) {
  const life = { ...n.life };
  life.satiety = Math.max(0, Math.min(100, life.satiety + (e.satiety || 0)));
  life.mood = Math.max(0, Math.min(100, life.mood + (e.mood || 0)));
  // hungry, miserable or burnt-out work sticks less
  const focus = (life.satiety < 20 ? 0.5 : 1) * (life.mood < 25 ? 0.7 : 1) * (1 - (life.burnout || 0) / 250);
  if (e.stamina) life.stamina = Math.min(100, (life.stamina ?? 40) + e.stamina * (1 - (life.stamina ?? 40) / 120));
  if (e.burnout) life.burnout = Math.max(0, Math.min(100, (life.burnout || 0) + e.burnout));
  if ((e.fatigue || 0) > 0 && life.mood < 25) life.burnout = Math.min(100, (life.burnout || 0) + 1);   // grinding while miserable
  const tired = (e.fatigue || 0) > 0 ? e.fatigue * tireMult(life) : (e.fatigue || 0);
  const out = { ...n, life, fatigue: clampFatigue((n.fatigue ?? 0) + tired), money: (n.money || 0) + (e.money || 0) };
  const gains = [];
  for (const s of ["fitness", "knowledge", "confidence", "ambition"]) {
    if (!e[s]) continue;
    const add = statGain(out[s], e[s] * focus);
    out[s] = Math.round(((out[s] ?? 10) + add) * 10) / 10;
    if (add > 0) gains.push(`${s} +${add.toFixed(1)}`);
  }
  say(life, `${label}${e.money ? ` ${e.money > 0 ? "+" : "-"}$${Math.abs(e.money)}.` : ""}${gains.length ? ` (${gains.join(", ")})` : ""}`);
  return out;
}

// Run one activity: time passes first, then its effects land.
export function doActivity(g, actId) {
  const act = ACTIVITIES.find((a) => a.id === actId);
  if (!act || blockedReason(act, g)) return g;
  if (act.sleep) {
    const toMorning = (24 - g.life.hour + 7) % 24 || 24;
    const n = advance(g, toMorning, { asleep: true });
    const rested = Math.min(toMorning, 9) / 8;
    const out = { ...n, fatigue: clampFatigue((n.fatigue ?? 0) - 70 * rested), life: { ...n.life, mood: Math.min(100, n.life.mood + 6) } };
    say(out.life, toMorning < 6 ? "A short night. You're still tired." : "You slept through to morning.");
    return out;
  }
  const n = advance(g, act.hours);
  if (act.board) return n;
  if (act.course) return n;
  const out = applyEffects(n, act.effects || {}, `${act.name}.`);
  if (act.reputation) out.reputation = Math.min(100, (out.reputation || 0) + act.reputation);
  if (act.morale) out.morale = Math.min(100, (out.morale ?? 50) + act.morale);
  return out;
}

export const travel = (g, locId) => {
  if (!LOCATIONS[locId] || g.life.location === locId) return g;
  const n = advance(g, LOCATIONS[locId].travel);
  return { ...n, life: { ...n.life, location: locId } };
};
export const wait = (g, hours) => advance(g, hours);

// Pay and credit for a shift you showed up for; the clock moves to the shift's end.
function creditShift(g, jobId, { advanceClock }) {
  const job = JOBS[jobId];
  const end = job.start + job.hours;
  const hrs = Math.max(0, end - g.life.hour);
  let n = { ...g, life: { ...g.life, worked: { ...g.life.worked, [jobId]: g.life.day } } };
  if (advanceClock) n = advance(n, hrs);
  else n = { ...n, life: { ...n.life, hour: end % 24, day: n.life.day + Math.floor(end / 24) } };
  const wage = job.pay * job.hours;
  const career = { ...(n.life.career || {}), [jobId]: Math.min(60, ((n.life.career || {})[jobId] || 0) + 2) };
  n = { ...n, life: { ...n.life, career, workedToday: true, callsRun: (n.life.callsRun || 0) + (job.calls ? (job.callsPerShift || 3) : 0) } };
  return applyEffects(n, { ...(job.work || {}), money: wage, burnout: job.calls ? 5 : 3 }, `${job.name} shift done. Paid $${wage}.`);
}
// A shift with no calls: work it out right here.
export function workShift(g, jobId) {
  if (startableShift(g.life) !== jobId || JOBS[jobId].calls) return g;
  return creditShift(g, jobId, { advanceClock: true });
}
// A shift whose calls already ran through the call loop: credit it and set the clock to its end.
// The call loop already tired you out, so the hours don't drain energy again.
export function finishCallShift(g, jobId) {
  const life = g.life || newLife();
  const n = creditShift({ ...g, life }, jobId, { advanceClock: false });
  return { ...n, life: { ...n.life, location: JOBS[jobId].location, satiety: Math.max(0, n.life.satiety - 25) } };
}

// The call queue for a shift that runs calls (not "ch1", which Chapter 1 seeds itself).
export function shiftQueue(jobId, rng = Math.random) {
  const job = JOBS[jobId];
  if (!Array.isArray(job.calls)) return [];
  return [...job.calls].sort(() => rng() - 0.5).slice(0, job.callsPerShift || 2);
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
  aemt: "AEMT certification", paramedic: "Paramedic certification" };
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

function courseDates(id, day) {
  const c = COURSES[id];
  if (c.oneDay) { let d = day + 1; while (weekday(d) !== c.days[0]) d++; return { startDay: d, endDay: d }; }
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
  const c = COURSES[id], { startDay, endDay } = courseDates(id, g.life.day);
  const pay = Math.min(g.money || 0, c.cost), loan = c.cost - pay;
  const life = { ...g.life, course: { id, startDay, endDay, attended: 0, missed: 0, lastDay: 0 } };
  say(life, `Signed up: ${c.name}, starts ${dateText(startDay)}. Paid $${pay}${loan ? `, $${loan} on a student loan` : ""}.`);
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
