// Alternative EMS careers content pack for Zero-To-Hero's open week.
// Eight alternative EMS careers: offshore rig medic, sports EMS, ski patrol,
// wildland medic, industrial and construction medic, cruise ship medic,
// corrections medic, school nurse aide, tactical SWAT medic, flight and
// critical care transport, and non-clinical EMS (management, public
// information, union representation). Each career is a set of jobs,
// locations, schedules, certifications, hazards, lifestyle effects and
// story events with two-sided consequences. Each career has a rotation or
// season state that other packs can read (awayDays(g), onRotation(g)), a
// switching cost, and a bad side (injury, trauma, isolation, layoffs,
// contract not renewed). State lives at g.life.altcareers.
import { E } from "../events/dsl.js";
import { medevacMinutes as offshoreMedevacMinutes } from "../offshore.js";

// life.js imports this pack through content/index.js, so it cannot import life.js back
// (a cycle that breaks any module that loads this pack first). Packs apply their own effects.
const clamp100 = (v) => Math.max(0, Math.min(100, v));
function applyEffects(g, e = {}, label) {
  const life = { ...g.life };
  if (e.mood) life.mood = clamp100((life.mood ?? 60) + e.mood);
  if (e.burnout) life.burnout = clamp100((life.burnout || 0) + e.burnout);
  const out = { ...g, life, fatigue: clamp100((g.fatigue ?? 0) + (e.fatigue || 0)) };
  if (e.fitness) out.fitness = Math.round(((g.fitness ?? 10) + e.fitness) * 10) / 10;
  life.log = [...(life.log || []), { day: life.day, hour: life.hour, text: `${label}.` }];
  return out;
}

// Offshore medevac minutes read from the offshore map module, defaulting to
// 90 minutes when the module is unavailable or reports no flight.
const RIG_MEDEVAC_MINUTES = offshoreMedevacMinutes({ weather: "clear" }) || 90;

const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const SEASONS = ["Spring", "Summer", "Fall", "Winter"];
const seasonIndex = (day) => Math.floor(((day - 1) % 112) / 28);
const seasonOf = (day) => SEASONS[seasonIndex(day)];
const dateText = (day) => `${DAYS[(day - 1) % 7]}, ${seasonOf(day)} ${((day - 1) % 28) + 1}, Year ${Math.floor((day - 1) / 112) + 1}`;

const LEVEL_NAME = ["Layperson", "EMR", "EMT", "AEMT", "Paramedic"];
const levelN = (level) => ({ layperson: 0, emr: 1, emt: 2, aemt: 3, paramedic: 4 })[level] ?? 0;

const ROTATION_LEN = 14; // days on, then days off; no anchor
const MAX_STRIKES = 3;   // incidents before contract review; no anchor
const TRAUMA_HIGH = 50;  // status chip threshold; no anchor
const ISOLATION_HIGH = 60; // status chip threshold; no anchor

const EMPTY_STATE = {
  career: null,
  careerStartDay: 0,
  rotation: "off",
  awayDays: 0,
  offDays: 0,
  rotationResumeDay: 0,
  strikes: {},
  trauma: 0,
  isolation: 0,
  lastShiftDay: 0,
};

const stateOf = (g) => ({
  ...EMPTY_STATE,
  ...(g?.life?.altcareers || {}),
  strikes: { ...EMPTY_STATE.strikes, ...(g?.life?.altcareers?.strikes || {}) },
});

const withState = (g, state) => {
  const life = g?.life || {};
  return { ...g, life: { ...life, altcareers: state } };
};

const log = (g, text) => {
  const life = g?.life || {};
  return { ...g, life: { ...life, log: [...(life.log || []), { day: life.day ?? 1, hour: life.hour ?? 0, text }] } };
};

const hasJob = (g, id) => (g?.life?.jobs || []).includes(id);

// ── Careers ─────────────────────────────────────────────────────────────
// shiftPay is per hour; shiftHours is the shift length; shiftDays are the
// weekday indexes (0 = Monday). rotationLen is days on and days off for
// rotation careers, zero for season or Monday-Friday careers.
const CAREERS = {
  offshore: {
    id: "offshore", name: "Offshore oil rig medic",
    location: "oilRig", employer: "Bluewater Offshore Medical",
    signOn: 400, switchFee: 200, shiftPay: 50, shiftHours: 12, shiftStart: 7,
    shiftDays: [0, 1, 2, 3, 4, 5, 6], rotationLen: ROTATION_LEN,
    minLevel: 4, cert: "huet", minFitness: 14, drugTest: true,
    shiftRisk: 0.10, traumaPerShift: 1, isolationPerShift: 3,
    work: { fatigue: 20, mood: -2, burnout: 2 },
    incidentText: "A drill-line injury fills sickbay for the rest of the shift.",
    incidentEffects: { fatigue: 8, mood: -6 },
    desc: `Two weeks on the platform, two weeks off. Isolated care with long medevac times (${Math.round(RIG_MEDEVAC_MINUTES)} minutes to the mainland hospital) and high pay.`,
  },
  sports: {
    id: "sports", name: "Sports event medic",
    location: "stadium", employer: "Northwood Event Medical",
    signOn: 0, switchFee: 100, shiftPay: 26, shiftHours: 6, shiftStart: 18,
    shiftDays: [4, 5], rotationLen: 0,
    minLevel: 2, cert: null, minFitness: 10, drugTest: true,
    shiftRisk: 0.08, traumaPerShift: 0, isolationPerShift: 0,
    work: { fatigue: 14, mood: -1 },
    incidentText: "A spectator collapses in the heat and the aid room fills.",
    incidentEffects: { fatigue: 4, mood: -5 },
    desc: "Stadiums, arenas, marathons, motorsports and rodeo standby across the season.",
  },
  ski: {
    id: "ski", name: "Pine Ridge patrol medic",
    location: "skiArea", employer: "Pine Ridge Ski Patrol",
    signOn: 0, switchFee: 100, shiftPay: 22, shiftHours: 8, shiftStart: 8,
    shiftDays: [5, 6], rotationLen: 0, seasons: [3],
    minLevel: 2, cert: "wfr", minFitness: 12, drugTest: true,
    shiftRisk: 0.10, traumaPerShift: 0, isolationPerShift: 0,
    work: { fatigue: 18, mood: -1, fitness: 0.3 },
    incidentText: "A toboggan run in fading light leaves you exhausted.",
    incidentEffects: { fatigue: 7, mood: -5 },
    desc: "Winter weekends on the mountain. Wilderness First Responder required.",
  },
  wildland: {
    id: "wildland", name: "Wildland fire medic",
    location: "fireCache", employer: "County Wildland Fire",
    signOn: 0, switchFee: 100, shiftPay: 26, shiftHours: 12, shiftStart: 6,
    shiftDays: [0, 1, 2, 3, 4], rotationLen: 0, seasons: [1, 2],
    minLevel: 2, cert: null, certAny: ["wfr", "wemt"], minFitness: 14, drugTest: true,
    shiftRisk: 0.12, traumaPerShift: 0, isolationPerShift: 0,
    work: { fatigue: 24, mood: -2, fitness: 0.5 },
    incidentText: "A spot fire jumps the line and the shift runs long.",
    incidentEffects: { fatigue: 9, mood: -5 },
    desc: "Summer and fall fire season. Wilderness First Responder or WEMT required.",
  },
  site: {
    id: "site", name: "Industrial site medic",
    location: "constructionSite", employer: "Northwood Industrial Safety",
    signOn: 0, switchFee: 100, shiftPay: 28, shiftHours: 10, shiftStart: 7,
    shiftDays: [0, 1, 2, 3, 4], rotationLen: 0,
    minLevel: 2, cert: null, minFitness: 12, drugTest: true,
    shiftRisk: 0.09, traumaPerShift: 0, isolationPerShift: 0,
    work: { fatigue: 20, mood: -2 },
    incidentText: "A fall from a scaffold takes up the shift.",
    incidentEffects: { fatigue: 6, mood: -5 },
    desc: "Construction and industrial sites with an on-site medic trailer.",
  },
  cruise: {
    id: "cruise", name: "Cruise ship medic",
    location: "cruiseTerminal", employer: "Bluewater Cruise Lines",
    signOn: 400, switchFee: 200, shiftPay: 42, shiftHours: 12, shiftStart: 7,
    shiftDays: [0, 1, 2, 3, 4, 5, 6], rotationLen: ROTATION_LEN,
    minLevel: 4, cert: "huet", minFitness: 12, drugTest: true,
    shiftRisk: 0.07, traumaPerShift: 1, isolationPerShift: 2,
    work: { fatigue: 18, mood: -3, burnout: 2 },
    incidentText: "The only medical officer aboard is busy all day at sea.",
    incidentEffects: { fatigue: 5, mood: -6 },
    desc: "Two weeks at sea, two weeks off. The ship is your hospital.",
  },
  corrections: {
    id: "corrections", name: "Corrections medic",
    location: "jail", employer: "County Jail Health",
    signOn: 0, switchFee: 100, shiftPay: 24, shiftHours: 12, shiftStart: 7,
    shiftDays: [0, 2, 4, 6], rotationLen: 0,
    minLevel: 2, cert: null, minFitness: 10, drugTest: true,
    shiftRisk: 0.11, traumaPerShift: 1, isolationPerShift: 0,
    work: { fatigue: 20, mood: -4, burnout: 3 },
    incidentText: "A cell extraction goes badly and paperwork fills the evening.",
    incidentEffects: { fatigue: 7, mood: -7 },
    desc: "Jail infirmary shifts around the clock.",
  },
  school: {
    id: "school", name: "School nurse aide",
    location: "schoolClinic", employer: "Northwood Elementary",
    signOn: 0, switchFee: 100, shiftPay: 17, shiftHours: 6, shiftStart: 8,
    shiftDays: [0, 1, 2, 3, 4], rotationLen: 0,
    minLevel: 1, cert: null, minFitness: 0, drugTest: true,
    shiftRisk: 0.04, traumaPerShift: 0, isolationPerShift: 0,
    work: { fatigue: 10, mood: 1 },
    incidentText: "A vomiting bug moves through the lower grades.",
    incidentEffects: { fatigue: 4, mood: -3 },
    desc: "School days only, with summers and holidays off.",
  },
  swat: {
    id: "swat", name: "SWAT medic",
    location: "tacticalBase", employer: "County SWAT Team",
    signOn: 0, switchFee: 100, shiftPay: 30, shiftHours: 10, shiftStart: 8,
    shiftDays: [1, 3, 5], rotationLen: 0,
    minLevel: 3, cert: "tacmed", minFitness: 16, drugTest: true,
    shiftRisk: 0.15, traumaPerShift: 2, isolationPerShift: 0,
    work: { fatigue: 22, mood: -2, burnout: 4 },
    incidentText: "The callout runs late and the staging area is cold.",
    incidentEffects: { fatigue: 9, mood: -6 },
    desc: "High-risk law enforcement support. Physical test and firearms safety required.",
  },
  flight: {
    id: "flight", name: "Flight medic",
    location: "flightBase", employer: "County Air Medical",
    signOn: 0, switchFee: 100, shiftPay: 38, shiftHours: 12, shiftStart: 7,
    shiftDays: [0, 1, 2, 3, 4, 5, 6], rotationLen: ROTATION_LEN, currencyDays: 30,
    minLevel: 4, cert: "flightMedic", minFitness: 14, drugTest: true,
    shiftRisk: 0.09, traumaPerShift: 1, isolationPerShift: 0,
    work: { fatigue: 20, mood: -2, burnout: 3 },
    incidentText: "A diversion in bad weather makes a long night.",
    incidentEffects: { fatigue: 8, mood: -5 },
    desc: "Helicopter and fixed-wing critical care transport. Currency and weather minimums apply.",
  },
  cct: {
    id: "cct", name: "Critical care transport medic",
    location: "crosswind", employer: "Crosswind Critical Care Transport",
    signOn: 0, switchFee: 100, shiftPay: 34, shiftHours: 12, shiftStart: 7,
    shiftDays: [0, 1, 2, 3, 4], rotationLen: 0,
    minLevel: 4, cert: null, minFitness: 12, drugTest: true,
    shiftRisk: 0.06, traumaPerShift: 0, isolationPerShift: 0,
    work: { fatigue: 20, mood: -2 },
    incidentText: "A ventilator transfer needs every pump checked twice.",
    incidentEffects: { fatigue: 6, mood: -4 },
    desc: "Ground critical care transfers between hospitals.",
  },
  admin: {
    id: "admin", name: "EMS operations manager",
    location: "emsHq", employer: "County EMS Headquarters",
    signOn: 0, switchFee: 100, shiftPay: 24, shiftHours: 8, shiftStart: 8,
    shiftDays: [0, 1, 2, 3, 4], rotationLen: 0,
    minLevel: 2, cert: null, minFitness: 0, minReputation: 15, drugTest: true,
    shiftRisk: 0.03, traumaPerShift: 0, isolationPerShift: 0,
    work: { fatigue: 10, mood: -2, knowledge: 0.3 },
    incidentText: "The budget deadline eats the afternoon.",
    incidentEffects: { fatigue: 4, mood: -3 },
    desc: "The management and chief track. Needs an EMT background and a reputation.",
  },
  pio: {
    id: "pio", name: "Public information officer",
    location: "emsHq", employer: "County EMS Headquarters",
    signOn: 0, switchFee: 100, shiftPay: 20, shiftHours: 6, shiftStart: 9,
    shiftDays: [0, 1, 2, 3, 4], rotationLen: 0,
    minLevel: 1, cert: null, minFitness: 0, minKnowledge: 14, drugTest: true,
    shiftRisk: 0.02, traumaPerShift: 0, isolationPerShift: 0,
    work: { fatigue: 8, mood: -1, knowledge: 0.2 },
    incidentText: "A reporter dispute takes the day.",
    incidentEffects: { fatigue: 4, mood: -2 },
    desc: "EMS public information. Needs writing and EMS knowledge.",
  },
  union: {
    id: "union", name: "Union representative",
    location: "emsHq", employer: "County EMS Union",
    signOn: 0, switchFee: 100, shiftPay: 22, shiftHours: 3, shiftStart: 17,
    shiftDays: [1, 3], rotationLen: 0,
    minLevel: 2, cert: null, minFitness: 0, drugTest: true,
    shiftRisk: 0.02, traumaPerShift: 0, isolationPerShift: 0,
    work: { fatigue: 6, mood: 0, burnout: 2 },
    incidentText: "A grievance meeting runs past shift end.",
    incidentEffects: { fatigue: 3, mood: -2 },
    desc: "Part-time union representation for the county EMS locals.",
  },
};

const JOBS = {};
for (const [careerId, career] of Object.entries(CAREERS)) {
  JOBS[`ac_${careerId}`] = {
    name: career.name, employer: career.employer, location: career.location,
    level: career.minLevel, cert: career.cert, certAny: career.certAny, days: career.shiftDays,
    start: career.shiftStart, hours: career.shiftHours, pay: career.shiftPay,
    difficulty: 18, work: career.work, desc: career.desc, drugTest: career.drugTest,
    ems: false, minFitness: career.minFitness, minReputation: career.minReputation,
    shiftRisk: career.shiftRisk, traumaPerShift: career.traumaPerShift,
    isolationPerShift: career.isolationPerShift,
    rotationLen: career.rotationLen, seasons: career.seasons,
    currencyDays: career.currencyDays,
    incidentText: career.incidentText, incidentEffects: career.incidentEffects,
    signOn: career.signOn, switchFee: career.switchFee,
  };
}

const careerOf = (jobId) => jobId.slice(3);
const isPackJob = (jobId) => jobId in JOBS;

// ── Locations ───────────────────────────────────────────────────────────
export const locations = {
  oilRig: { name: "Offshore Platform Alpha", hours: [0, 24], blurb: "A drilling platform miles offshore. The helicopter is the only way on or off." },
  stadium: { name: "Northwood Stadium", hours: [0, 24], blurb: "The arena and the fields around it, where crowds gather for games and races." },
  skiArea: { name: "Pine Ridge Ski Area", hours: [0, 24], blurb: "The mountain and its ski patrol hut, busy in winter and quiet the rest of the year." },
  fireCache: { name: "County Wildland Cache", hours: [0, 24], blurb: "The staging yard where wildland crews stage before fire season." },
  constructionSite: { name: "Northwood Industrial Park", hours: [0, 24], blurb: "Construction and warehouse sites with an on-site medic trailer." },
  cruiseTerminal: { name: "Northwood Cruise Terminal", hours: [0, 24], blurb: "The pier where the cruise ship docks and the ship's medical office waits." },
  jail: { name: "County Jail", hours: [0, 24], blurb: "The jail infirmary, staffed around the clock." },
  schoolClinic: { name: "Northwood Elementary", hours: [0, 24], blurb: "The school health office, where the nurse aide sees students and staff." },
  tacticalBase: { name: "County SWAT Base", hours: [0, 24], blurb: "The tactical team's staging building, where the medic trains with the squad." },
  flightBase: { name: "County Air Medical Base", hours: [0, 24], blurb: "The helicopter base on the edge of the county airfield." },
  emsHq: { name: "County EMS Headquarters", hours: [0, 24], blurb: "EMS administration, training classrooms, and the duty office." },
};

export const geo = {
  oilRig: { x: 38, y: -34, district: "offshore" },
  stadium: { x: -2, y: 3, district: "riverside" },
  skiArea: { x: -6, y: 8, district: "riverside" },
  fireCache: { x: 6, y: -6, district: "industrial" },
  constructionSite: { x: 5, y: -1, district: "industrial" },
  cruiseTerminal: { x: -3, y: 4, district: "riverside" },
  jail: { x: 2, y: 0, district: "downtown" },
  schoolClinic: { x: 1, y: 1, district: "campus" },
  tacticalBase: { x: 6, y: 1, district: "industrial" },
  flightBase: { x: 4, y: 3, district: "eastside" },
  emsHq: { x: 3, y: 1, district: "eastside" },
};

// ── Activities ──────────────────────────────────────────────────────────
function certCourse(id, at, title, cost, hours, cert, needs, desc) {
  return {
    id, at, name: title, hours,
    effects: { money: -cost, fatigue: 3, mood: -1 },
    desc,
    block: (g) => {
      const certs = (g?.life?.certs) || [];
      if (certs.includes(cert)) return "You already hold this card.";
      for (const need of needs || []) {
        if (!certs.includes(need)) return `Complete the ${need} course first.`;
      }
      return null;
    },
    run: (g) => {
      const certs = [...((g?.life?.certs) || []), cert].filter((v, i, a) => a.indexOf(v) === i);
      const life = { ...g.life, certs };
      return log({ ...g, life }, `${title} completed.`);
    },
  };
}

export const activities = [
  certCourse("ac_huetCourse", ["emsHq"], "Offshore survival (HUET)", 350, 8, "huet", [],
    "Helicopter underwater escape and offshore survival. Required for rig medic work."),
  certCourse("ac_wfrCourse", ["skiArea"], "Wilderness First Responder", 300, 8, "wfr", [],
    "Wilderness patient care for ski patrol and wildland work."),
  certCourse("ac_wemtCourse", ["skiArea"], "Wilderness EMT upgrade", 400, 8, "wemt", ["wfr"],
    "Builds on WFR for extended patient care in the backcountry."),
  certCourse("ac_tacmedCourse", ["tacticalBase"], "Tactical EMS", 220, 8, "tacmed", [],
    "Tactical casualty care for high-risk law enforcement support."),
  certCourse("ac_flightCourse", ["flightBase"], "Flight medic selection", 150, 8, "flightMedic", [],
    "Selection and currency training for the air medical base."),
];

// ── Job gates and direct shift runs ─────────────────────────────────────
export function jobBlock(g, id) {
  const job = JOBS[id];
  if (!job) return "No such job.";
  const life = g.life || {};
  const day = life.day ?? 1;
  const certs = life.certs || [];
  if (levelN(g.level) < job.level) return `Needs ${LEVEL_NAME[job.level]} certification.`;
  if (job.cert && !certs.includes(job.cert)) return `Needs a ${job.cert} card.`;
  if (job.minFitness && (g.fitness ?? 10) < job.minFitness) return `Needs fitness ${job.minFitness}.`;
  if (job.minKnowledge && (g.knowledge ?? 10) < job.minKnowledge) return `Needs knowledge ${job.minKnowledge}.`;
  if (job.minReputation && (g.reputation ?? 0) < job.minReputation) return `Needs reputation ${job.minReputation}.`;
  if (job.seasons && !job.seasons.includes(seasonIndex(day))) {
    const names = job.seasons.map((season) => SEASONS[season]).join(" and ");
    return `Off season: ${job.name} works in ${names}.`;
  }
  if (job.rotationLen) {
    const state = stateOf(g);
    const career = careerOf(id);
    if (state.career === career && state.rotation !== "on") {
      return `Off rotation. Back on ${dateText(state.rotationResumeDay || day + 1)}.`;
    }
  }
  if (job.currencyDays) {
    const state = stateOf(g);
    if (state.lastShiftDay && day - state.lastShiftDay > job.currencyDays) {
      return "Your flight currency has lapsed. Fly a shift to renew it.";
    }
  }
  return null;
}

export function runJob(g, jobId, rng = Math.random) {
  if (!isPackJob(jobId)) return log(g, "No such job.");
  const job = JOBS[jobId];
  const blocked = jobBlock(g, jobId);
  if (blocked) return log(g, blocked);
  let next = applyEffects(g, job.work, job.name);
  next = { ...next, money: (next.money || 0) + job.pay * job.hours };
  next = shiftDone(next, jobId, rng);
  return next;
}

// ── Hooks ───────────────────────────────────────────────────────────────
export function shiftDone(g, jobId, rng = Math.random) {
  const job = JOBS[jobId];
  if (!job) return g;
  const career = careerOf(jobId);
  const day = (g.life && g.life.day) ?? 1;
  const state = stateOf(g);
  let next = g;
  let text = `You completed a ${CAREERS[career].name} shift.`;
  let money = next.money || 0;

  if (state.career !== career) {
    if (state.career != null) {
      money -= CAREERS[state.career].switchFee;
      text = `You left ${CAREERS[state.career].name} and signed on with ${CAREERS[career].name}. A change of career costs $${CAREERS[state.career].switchFee} in notice and re-equipping.`;
    } else {
      money -= CAREERS[career].signOn;
      text = `Signed on with ${CAREERS[career].name}. The sign-on fee covers gear, travel and processing: $${CAREERS[career].signOn}.`;
    }
    next = { ...next, money };
    const alt = { ...state, career, careerStartDay: day,
      rotation: CAREERS[career].rotationLen ? "on" : "off", awayDays: 0, offDays: 0 };
    next = { ...next, life: { ...next.life, altcareers: alt } };
  }

  const alt = stateOf(next);
  const strikes = { ...(alt.strikes || {}) };
  if (rng() < job.shiftRisk) {
    strikes[jobId] = (strikes[jobId] || 0) + 1;
    next = applyEffects(next, job.incidentEffects, CAREERS[career].name);
    text = job.incidentText;
    const nextAlt = {
      ...alt,
      strikes,
      trauma: Math.min(100, (alt.trauma || 0) + (job.traumaPerShift || 0)),
      isolation: Math.min(100, (alt.isolation || 0) + (job.isolationPerShift || 0)),
      lastShiftDay: day,
    };
    next = { ...next, life: { ...next.life, altcareers: nextAlt } };
    if (strikes[jobId] >= MAX_STRIKES) {
      next = {
        ...next,
        life: {
          ...next.life,
          jobs: (next.life.jobs || []).filter((id) => id !== jobId),
          altcareers: { ...nextAlt, career: null, rotation: "off", awayDays: 0, offDays: 0 },
          reputation: Math.max(-100, Math.min(100, (next.reputation || 0) - 5)),
        },
      };
      text += " Your contract was not renewed.";
    }
    return log(next, text);
  }

  const nextAlt = { ...alt, strikes, lastShiftDay: day };
  next = { ...next, money, life: { ...next.life, altcareers: nextAlt } };
  return log(next, text);
}

export function day(g, rng = Math.random) {
  void rng;
  const state = stateOf(g);
  if (!state.career || !CAREERS[state.career]?.rotationLen) return g;
  const career = CAREERS[state.career];
  const alt = { ...state };
  if (state.rotation === "on") {
    alt.awayDays = (state.awayDays || 0) + 1;
    if (alt.awayDays >= career.rotationLen) {
      alt.rotation = "off";
      alt.awayDays = 0;
      alt.rotationResumeDay = g.life.day + career.rotationLen;
    }
  } else {
    alt.offDays = (state.offDays || 0) + 1;
    if (alt.offDays >= career.rotationLen) {
      alt.rotation = "on";
      alt.offDays = 0;
      alt.awayDays = 0;
    }
  }
  return withState(g, alt);
}

export function week(g, rng = Math.random) {
  void rng;
  return g;
}

export function hour(g) {
  return g;
}

export function callDone(g, info = {}) {
  void info;
  return g;
}

export function onRotation(g) {
  const state = stateOf(g);
  return state.rotation === "on";
}

export function awayDays(g) {
  const state = stateOf(g);
  return state.rotation === "on" ? (state.awayDays || 0) : 0;
}

export function status(g) {
  const state = stateOf(g);
  const chips = [];
  if (state.career) {
    const career = CAREERS[state.career];
    if (state.rotation === "on") {
      chips.push({ label: `${career.name}: on rotation, ${state.awayDays} days away`, tone: "warn" });
      if (state.isolation >= ISOLATION_HIGH) chips.push({ label: "Isolation is wearing on you", tone: "bad" });
    }
    const strikes = state.strikes || {};
    for (const [id, count] of Object.entries(strikes)) {
      if (count > 0) {
        chips.push({ label: `${JOBS[id]?.name || id}: ${count} incident`, tone: count >= 2 ? "bad" : "warn" });
      }
    }
    if (state.trauma >= TRAUMA_HIGH) chips.push({ label: "Trauma is building up", tone: "bad" });
  }
  return chips;
}




// ── Events ──────────────────────────────────────────────────────────────
const eventFor = (id, title, at, chance, when, lines, choices) =>
  E({ id, t: title, at, c: chance, once: true, w: when, l: lines, ch: choices });

export const events = [
  // Offshore oil rig medic
  eventFor("ac_offshore_emergency", "Crush injury on the rig", "oilRig", 0.05,
    (g) => hasJob(g, "ac_offshore"),
    ["A pressure alarm sounds on the drilling deck. A roughneck has a crush injury.",
      "The helicopter is the only way off the platform, and it is more than half an hour out."],
    [{ x: "Stabilize and package for medevac",
      r: [{ who: "", text: "You splint the leg, start an IV, and package him for the helideck. His vitals hold until the aircraft lands." }],
      e: { fatigue: 6, mood: -2 } },
    { x: "Wait for the platform's own crew",
      r: [{ who: "", text: "You wait. Shock sets in before the helicopter arrives, and the injury is worse for it." }],
      e: { mood: -6, fatigue: 3 } }]),
  eventFor("ac_offshore_isolation", "Fourteen days offshore", "oilRig", 0.05,
    (g) => hasJob(g, "ac_offshore"),
    ["Fourteen days on the platform and you have not seen land. The night shift feels longer every time."],
    [{ x: "Call home and keep the routine",
      r: [{ who: "", text: "The call is short but steadying. You finish the shift in better spirits." }],
      e: { mood: 5, burnout: -2 } },
    { x: "Push through without calling",
      r: [{ who: "", text: "You push through. The quiet gets heavier as the days pass." }],
      e: { mood: -7, burnout: 4 } }]),
  // Sports EMS
  eventFor("ac_sports_heat", "Heat illness in the stands", "stadium", 0.06,
    (g) => hasJob(g, "ac_sports"),
    ["The stands are packed for the rivalry game. A fan in the upper deck shows signs of heat illness."],
    [{ x: "Treat in the shade and keep them out of the sun",
      r: [{ who: "", text: "You cool them down in the first-aid post. They walk out under their own power." }],
      e: { mood: 3, fatigue: 4 } },
    { x: "Load them into the aid room for the rest of the game",
      r: [{ who: "", text: "The aid room is hotter than the stands. You wish you had moved them sooner." }],
      e: { mood: -4, fatigue: 2 } }]),
  eventFor("ac_sports_cardiac", "Collapse in the stands", "stadium", 0.04,
    (g) => hasJob(g, "ac_sports"),
    ["A spectator collapses without a pulse in the second quarter."],
    [{ x: "Start CPR and send for the AED",
      r: [{ who: "", text: "The AED delivers one shock and a pulse returns before the ambulance reaches the gate." }],
      e: { fatigue: 8, mood: -3 } },
    { x: "Wait for the stadium response team",
      r: [{ who: "", text: "Minutes pass while you wait. By the time they arrive the rhythm is harder to treat." }],
      e: { mood: -9, fatigue: 4 } }]),
  // Ski patrol medic
  eventFor("ac_ski_treeWell", "Lost in a tree well", "skiArea", 0.06,
    (g) => hasJob(g, "ac_ski"),
    ["A skier vanishes into a tree well beyond the boundary and does not answer hails."],
    [{ x: "Ski in with the toboggan",
      r: [{ who: "", text: "You reach them in minutes. The toboggan ride down is long but controlled." }],
      e: { fatigue: 9, mood: 4 } },
    { x: "Call for the mountain rescue helicopter",
      r: [{ who: "", text: "The helicopter cannot fly in the weather. You lose time waiting for a decision." }],
      e: { mood: -3, fatigue: 3 } }]),
  eventFor("ac_ski_seasonEnd", "Season end on the mountain", "skiArea", 0.10,
    (g) => hasJob(g, "ac_ski") && seasonIndex(g.life.day) === 3,
    ["The lifts close for the season. Ski patrol work ends until next winter."],
    [{ x: "Bank the season pay and rest",
      r: [{ who: "", text: "The end-of-season bonus lands in your account. You take the month off." }],
      e: { money: 300, mood: 4 } },
    { x: "Ask to stay on for spring skiing",
      r: [{ who: "", text: "There is enough spring snow for a few more weekends of work." }],
      e: { money: 150, mood: -2 } }]),
  // Wildland fire medic
  eventFor("ac_wildland_fireline", "Spot fire on the line", "fireCache", 0.07,
    (g) => hasJob(g, "ac_wildland"),
    ["A spot fire jumps the line on a steep slope and the crew is out of radio range."],
    [{ x: "Hike in with the pack and treat on site",
      r: [{ who: "", text: "You reach the injured firefighter before the flame front does." }],
      e: { fatigue: 10, mood: 2 } },
    { x: "Wait for the engine crew to clear the line",
      r: [{ who: "", text: "You wait in the black while the crew argues about whose job it is." }],
      e: { mood: -5, fatigue: 4 } }]),
  eventFor("ac_wildland_smoke", "Smoke in the valley", "fireCache", 0.06,
    (g) => hasJob(g, "ac_wildland"),
    ["Smoke has filled the valley for days. Your cough will not clear and your shifts feel longer."],
    [{ x: "See the clinic and use the respirator",
      r: [{ who: "", text: "The clinic visit costs money, but your shifts breathe easier after." }],
      e: { money: -40, mood: 1, fatigue: -2 } },
    { x: "Keep working through it",
      r: [{ who: "", text: "You keep working. The cough gets worse before it gets better." }],
      e: { mood: -6, fatigue: 4 } }]),
  // Industrial site medic
  eventFor("ac_site_fall", "Fall from a scaffold", "constructionSite", 0.06,
    (g) => hasJob(g, "ac_site"),
    ["A framer falls from a scaffold and lands hard. He cannot move his leg."],
    [{ x: "Immobilize and package for transport",
      r: [{ who: "", text: "You keep the spine still and the ambulance takes him from the site." }],
      e: { fatigue: 6, mood: 3 } },
    { x: "Help him up and get him moving",
      r: [{ who: "", text: "He walks with you, then goes pale. You should not have moved him." }],
      e: { mood: -7, fatigue: 3 } }]),
  // Cruise ship medic
  eventFor("ac_cruise_isolation", "Five days at sea", "cruiseTerminal", 0.05,
    (g) => hasJob(g, "ac_cruise"),
    ["Five days at sea and the next port is a week away. You are the only medical officer aboard."],
    [{ x: "Run sick call and keep the routine",
      r: [{ who: "", text: "Sick call runs on time. The crew trusts you, and the days pass." }],
      e: { mood: 2, fatigue: 4 } },
    { x: "Rest in your cabin and skip rounds",
      r: [{ who: "", text: "You rest. The crew notices that their medical officer is missing." }],
      e: { fatigue: -4, mood: -3 } }]),
  // Corrections medic
  eventFor("ac_corrections_cell", "Unresponsive in a cell", "jail", 0.07,
    (g) => hasJob(g, "ac_corrections"),
    ["An inmate is unresponsive in his cell. The officers want him moved now."],
    [{ x: "Assess in the cell and wait for officers",
      r: [{ who: "", text: "You check him where he lies. The officers secure the cell before he moves." }],
      e: { fatigue: 4, mood: -1 } },
    { x: "Move him before assessment",
      r: [{ who: "", text: "You move him first and assess after. A protocol violation goes in your file." }],
      e: { mood: -8, fatigue: 2 } }]),
  // School nurse aide
  eventFor("ac_school_fever", "Fever and a rash", "schoolClinic", 0.05,
    (g) => hasJob(g, "ac_school"),
    ["A teacher sends a student with a fever and a rash to the health office."],
    [{ x: "Isolate and call the parents",
      r: [{ who: "", text: "The parents pick up their child before the bug spreads to the classroom." }],
      e: { mood: 2, fatigue: 2 } },
    { x: "Send them back to class",
      r: [{ who: "", text: "They are back in the health office by lunch, and the teacher is not pleased." }],
      e: { mood: -6 } }]),
  // SWAT medic
  eventFor("ac_swat_callout", "High-risk warrant service", "tacticalBase", 0.08,
    (g) => hasJob(g, "ac_swat"),
    ["The SWAT team is deploying to a high-risk warrant service. You go with them."],
    [{ x: "Stage in the warm zone and wait",
      r: [{ who: "", text: "You stay where it is safe and treat the wounded when the team brings them out." }],
      e: { fatigue: 6, mood: -1 } },
    { x: "Go in with the entry team",
      r: [{ who: "", text: "You go in early. The callout ends fine, but the risk was yours alone." }],
      e: { fatigue: 10, mood: -6 } }]),
  // Flight medic
  eventFor("ac_flight_weather", "Weather minimums", "flightBase", 0.06,
    (g) => hasJob(g, "ac_flight"),
    ["The weather minimums are below flying conditions and the transfer cannot go by air."],
    [{ x: "Delay the flight until ceilings lift",
      r: [{ who: "", text: "The patient waits, and the flight goes in daylight instead." }],
      e: { mood: 3, fatigue: 2 } },
    { x: "Press on in marginal weather",
      r: [{ who: "", text: "The flight completes, and you promise yourself you will not do that again." }],
      e: { mood: -8, fatigue: 5 } }]),
  // Critical care transport medic
  eventFor("ac_cct_transfer", "Ventilator transfer", "crosswind", 0.06,
    (g) => hasJob(g, "ac_cct"),
    ["A critical care transfer waits at the ramp. The patient is on a ventilator and three drips."],
    [{ x: "Double-check every pump and the oxygen count",
      r: [{ who: "", text: "The transfer is uneventful, which is exactly what you want." }],
      e: { fatigue: 4, mood: 2 } },
    { x: "Leave a pump behind to save time",
      r: [{ who: "", text: "You save ten minutes and spend the whole transfer watching the last drip." }],
      e: { mood: -7, fatigue: 1 } }]),
  // Non-clinical EMS
  eventFor("ac_admin_budget", "The quarterly budget", "emsHq", 0.06,
    (g) => hasJob(g, "ac_admin"),
    ["The quarterly budget is due and the ambulance line is over target."],
    [{ x: "Build the case with real run data",
      r: [{ who: "", text: "The chiefs approve the numbers because they can trace every dollar." }],
      e: { knowledge: 0.5, mood: 1 } },
    { x: "Cut the training line quietly",
      r: [{ who: "", text: "The budget balances. Next quarter, two medics expire without refreshers." }],
      e: { mood: -2 } }]),
  eventFor("ac_pio_story", "The reporter wants drama", "emsHq", 0.05,
    (g) => hasJob(g, "ac_pio"),
    ["A local reporter wants the dramatic version of last week's call."],
    [{ x: "Give the facts and protect patient privacy",
      r: [{ who: "", text: "The story runs straight, and no one can say you betrayed a patient." }],
      e: { mood: 2, knowledge: 0.2 } },
    { x: "Give them the dramatic quote",
      r: [{ who: "", text: "The quote leads the newscast. A crew member calls to complain the next day." }],
      e: { mood: 4 } }]),
  eventFor("ac_union_grievance", "A scheduling grievance", "emsHq", 0.05,
    (g) => hasJob(g, "ac_union"),
    ["A crew member brings you a scheduling grievance before the holiday shift picks."],
    [{ x: "File the grievance and protect the crew",
      r: [{ who: "", text: "The grievance holds. The crew keeps their weekends, and they remember it." }],
      e: { mood: 3, fatigue: 4 } },
    { x: "Talk the supervisor down informally",
      r: [{ who: "", text: "The supervisor forgets the promise by Friday, and the crew does not forget you." }],
      e: { mood: -2, fatigue: 1 } }]),
  // Industrial site medic
  eventFor("ac_site_near_miss", "A near miss on the site", "constructionSite", 0.05,
    (g) => hasJob(g, "ac_site"),
    ["A dropped tool lands feet from a crew member. No one is hurt, but the scare is real."],
    [{ x: "Stop the job and review the lift plan",
      r: [{ who: "", text: "Work pauses while you walk the crew through the plan. Morale dips, but nobody takes an unnecessary risk." }],
      e: { mood: -2, fatigue: 2 } },
    { x: "Keep the crew moving to stay on schedule",
      r: [{ who: "", text: "The day finishes on time, but the foreman thanks you only quietly." }],
      e: { mood: 1, fatigue: 3 } }]),
  // Cruise ship medic
  eventFor("ac_cruise_norovirus", "Norovirus on board", "cruiseTerminal", 0.05,
    (g) => hasJob(g, "ac_cruise"),
    ["Two passengers report vomiting and diarrhea. On a ship, it can spread fast."],
    [{ x: "Isolate the cases and alert the crew",
      r: [{ who: "", text: "You isolate the sick passengers and the galley steps up sanitation. The outbreak stays small." }],
      e: { fatigue: 6, mood: -2 }, rep: 1 },
      { x: "Wait for the next port to decide",
        r: [{ who: "", text: "By the time the ship reaches port, a dozen passengers are ill." }],
        e: { mood: -6, fatigue: 2 }, rep: -1 }]),
  // Corrections medic
  eventFor("ac_corrections_contraband", "Contraband found during sick call", "jail", 0.05,
    (g) => hasJob(g, "ac_corrections"),
    ["An officer finds a makeshift blade during a cell search while you are on the unit."],
    [{ x: "Step back and let officers secure it",
      r: [{ who: "", text: "You move to a safe distance and let the officers handle it. The unit stays calm." }],
      e: { fatigue: 3, mood: -1 } },
      { x: "Keep assessing the patient in place",
        r: [{ who: "", text: "You stay with the patient until the blade is secured. The officers appreciate it, but tensions run high." }],
        e: { fatigue: 4, mood: -4 } }]),
  // School nurse aide
  eventFor("ac_school_playground", "Playground injury", "schoolClinic", 0.05,
    (g) => hasJob(g, "ac_school"),
    ["A student falls from the monkey bars and lands hard on an outstretched arm."],
    [{ x: "Splint and call the parents",
      r: [{ who: "", text: "You splint the arm, comfort the student, and the parents arrive to take them to a clinic." }],
      e: { fatigue: 4, mood: 2 } },
      { x: "Send them back to class",
        r: [{ who: "", text: "The student returns to class, but the teacher reports continued pain by lunchtime." }],
        e: { mood: -6 } }]),

  // SWAT medic
  eventFor("ac_swat_breach", "Breach drill casualty", "tacticalBase", 0.05,
    (g) => hasJob(g, "ac_swat"),
    ["During a breach drill, a team member twists an ankle entering the building."],
    [{ x: "Treat on the spot and continue",
      r: [{ who: "", text: "You wrap the ankle and the drill finishes. The team is ready for the real thing." }],
      e: { fatigue: 6, mood: 2 } },
      { x: "Stand the team member down",
        r: [{ who: "", text: "The drill continues a person short. The injury is minor, but the lesson lands." }],
        e: { fatigue: 3, mood: -2 } }]),
  // Flight medic
  eventFor("ac_flight_deteriorate", "Patient deteriorates in flight", "flightBase", 0.05,
    (g) => hasJob(g, "ac_flight"),
    ["A transfer patient's breathing worsens halfway to the receiving hospital."],
    [{ x: "Increase oxygen and call medical control",
      r: [{ who: "", text: "You step up oxygen and get guidance from medical control. The patient stabilizes." }],
      e: { fatigue: 5, mood: 2 }, rep: 1 },
      { x: "Push on without calling",
        r: [{ who: "", text: "You arrive at the hospital, but the patient needed help sooner than you gave it." }],
        e: { mood: -7, fatigue: 3 }, rep: -1 }]),
  // Critical care transport medic
  eventFor("ac_cct_drip", "A drip runs dry", "crosswind", 0.05,
    (g) => hasJob(g, "ac_cct"),
    ["A patient's infusion pump alarms empty during a long transfer."],
    [{ x: "Replace it and double-check the line",
      r: [{ who: "", text: "You swap the bag and verify the line. The infusion continues without issue." }],
      e: { fatigue: 4, mood: 2 } },
      { x: "Finish the transfer without replacing it",
        r: [{ who: "", text: "You reach the hospital, but the patient missed part of the infusion." }],
        e: { mood: -6, fatigue: 2 } }]),
  // EMS operations manager
  eventFor("ac_admin_contract", "A contract negotiation", "emsHq", 0.05,
    (g) => hasJob(g, "ac_admin"),
    ["The county's ambulance contract is up for renewal and the numbers are tight."],
    [{ x: "Build a data-driven proposal",
      r: [{ who: "", text: "Your run data convinces the county to fund the extra unit." }],
      e: { knowledge: 0.5, mood: 2 }, rep: 1 },
      { x: "Accept the first offer to save time",
        r: [{ who: "", text: "The deal is done quickly, but the unit stays understaffed." }],
        e: { mood: -2 }, rep: -1 }]),

  // Public information officer
  eventFor("ac_pio_social", "A social media rumor", "emsHq", 0.05,
    (g) => hasJob(g, "ac_pio"),
    ["A local social media post gets a recent call wrong and starts circulating."],
    [{ x: "Post the facts and correct the record",
      r: [{ who: "", text: "You publish a clear summary and the rumor dies down." }],
      e: { mood: 2, knowledge: 0.2 }, rep: 1 },
      { x: "Let it slide until the next press release",
        r: [{ who: "", text: "The rumor spreads, and you spend the week answering questions about it." }],
        e: { mood: -4 }, rep: -1 }]),
  // Union representative
  eventFor("ac_union_shift", "A shift-pick dispute", "emsHq", 0.05,
    (g) => hasJob(g, "ac_union"),
    ["Two crew members both want the same holiday shift pick."],
    [{ x: "Apply the rotation rule evenly",
      r: [{ who: "", text: "You follow the rotation and both crew members accept the outcome." }],
      e: { mood: 3, fatigue: 4 }, rep: 1 },
      { x: "Pick the senior person to avoid conflict",
        r: [{ who: "", text: "The dispute ends, but the junior member feels overlooked." }],
        e: { mood: -2, fatigue: 2 } }]),

];



export default {
  id: "altcareers",
  locations,
  geo,
  activities,
  jobs: JOBS,
  events,
  hooks: { hour, day, week, callDone, shiftDone },
  status,
  jobBlock,
  runJob,
  hasJob,
  onRotation,
  awayDays,
};

