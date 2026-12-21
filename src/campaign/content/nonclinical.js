import { E } from "../events/dsl.js";

const WEEKDAYS = [0, 1, 2, 3, 4]; // life.js weekday indexes, Monday through Friday.
const WEEKENDS = [4, 5]; // life.js weekday indexes for Friday and Saturday night work.
const NO_FIXED_DAYS = []; // Gig shifts are selected through activities, not a recurring schedule.
const HOURS = {
  four: 4, // Common short shift length; no anchor.
  five: 5, // Common part-time shift length; no anchor.
  six: 6, // Common evening shift length; no anchor.
  seven: 7, // Common daytime shift length; no anchor.
  eight: 8, // Standard full shift length; no anchor.
  one: 1, // One-hour activity; no anchor.
  two: 2, // Two-hour activity; no anchor.
};
const START = {
  early: 6, // Early shift start; no anchor.
  day: 8, // Day shift start; no anchor.
  evening: 16, // Evening shift start; no anchor.
  night: 22, // Night shift start; no anchor.
};
const PAY = {
  evs: 17, // Estimated hourly wage; no anchor.
  nemt: 19, // Estimated hourly wage; no anchor.
  wheelchair: 18, // Estimated hourly wage; no anchor.
  transporter: 16, // Estimated hourly wage; no anchor.
  security: 18, // Estimated hourly wage; no anchor.
  event: 17, // Estimated hourly wage; no anchor.
  concession: 14, // Estimated hourly wage; no anchor.
  dispatcher: 20, // Estimated hourly wage; no anchor.
  callTaker: 19, // Estimated hourly wage; no anchor.
  billing: 18, // Estimated hourly wage; no anchor.
  records: 17, // Estimated hourly wage; no anchor.
  pharmacy: 19, // Estimated hourly wage; no anchor.
  phlebotomy: 18, // Estimated hourly wage; no anchor.
  tripNemt: 32, // Estimated pay per completed trip; no anchor.
  tripWheelchair: 25, // Estimated pay per completed trip; no anchor.
};
const RISK = {
  evsExposure: 0.08, // Per-shift fluid exposure chance; no anchor.
  evsStrain: 0.04, // Per-shift back strain chance; no anchor.
  nemt: 0.08, // Per-shift unpaid-wage or trip complication chance; no anchor.
  wheelchair: 0.1, // Per-shift stair or transfer strain chance; no anchor.
  transporter: 0.08, // Per-shift wrongful write-up chance; no anchor.
  security: 0.12, // Per-shift assault chance; no anchor.
  event: 0.09, // Per-shift unpaid event wage chance; no anchor.
  concession: 0.06, // Per-shift cash shortfall chance; no anchor.
  dispatch: 0.1, // Per-shift wrongful write-up chance; no anchor.
  callTaker: 0.1, // Per-shift distressing call consequence chance; no anchor.
  billing: 0.07, // Per-shift unpaid overtime chance; no anchor.
  records: 0.06, // Per-shift documentation write-up chance; no anchor.
  pharmacy: 0.05, // Per-shift precision error chance; no anchor.
  phlebotomy: 0.07, // Per-shift difficult draw or needle-stick chance; no anchor.
  gig: 0.08, // Per-gig bad passenger or delivery complaint chance; no anchor.
};
const EVS_LEARNING_CHANCE = 0.15; // Chance of useful overheard information during a shift; no anchor.
const EVS_LEARNING_GAIN = 0.1; // Small knowledge gain for overheard information; no anchor.
const DEESCALATION_GAIN = 1; // Completion of one de-escalation workshop; no anchor.
const VEHICLE_REPAIR_COST = 120; // Game estimate for basic gig vehicle service; no anchor.
const VEHICLE_REPAIRED_WEAR = 15; // Wear remaining after a basic service; no anchor.
const WEATHER_PAY = {
  spring: 1, // Base gig demand factor; no anchor.
  summer: 1.15, // More local trips in summer; no anchor.
  fall: 1.05, // Fall demand factor; no anchor.
  winter: 0.85, // Slower trips and poor conditions in winter; no anchor.
};
const WORK = {
  evs: { fatigue: 20, mood: -2 }, // Physical work and low-control shifts; no anchor.
  nemt: { fatigue: 16, mood: -1 }, // Driving and transfer work; no anchor.
  wheelchair: { fatigue: 22, mood: -2 }, // Stair-chair handling; no anchor.
  transporter: { fatigue: 25, mood: -2, fitness: 0.3 }, // Miles on hospital floors; no anchor.
  security: { fatigue: 16, mood: -2, confidence: 0.2 }, // Alert night work; no anchor.
  event: { fatigue: 14, mood: 1 }, // Long event standby; no anchor.
  concession: { fatigue: 16, mood: 1 }, // Fast service and late cleanup; no anchor.
  dispatch: { fatigue: 14, mood: -4, burnout: 4 }, // High stress and emotional calls; no anchor.
  callTaker: { fatigue: 15, mood: -4, burnout: 5 }, // High stress and emotional calls; no anchor.
  billing: { fatigue: 8, mood: -2, knowledge: 0.2 }, // Repetitive desk work; no anchor.
  records: { fatigue: 8, mood: -2, knowledge: 0.2 }, // Repetitive desk work; no anchor.
  pharmacy: { fatigue: 12, mood: -1, knowledge: 0.2 }, // Precision work; no anchor.
  phlebotomy: { fatigue: 14, mood: -1, knowledge: 0.2 }, // Precision work; no anchor.
};
const EMPTY_STATE = {
  badStreak: {},
  certs: [],
  dispatchUnlocked: false,
  documentation: 0, // A new employee has no documented work experience; no anchor.
  hoursCut: {},
  missedShifts: {},
  recoveryUntilDay: 0, // No recovery period on a new save; no anchor.
  vehicleWear: 0, // A new work vehicle starts without pack-tracked wear; no anchor.
};
const DISPATCH_CERT = "dispatchBasics";
const PHARMACY_CERT = "pharmacyTech";
const PHLEBOTOMY_CERT = "phlebotomy";
const DEESCALATION_CERT = "deescalation";
const DRIVER_JOBS = new Set(["nemtDriver", "wheelchairVanDriver"]);

const stateOf = (g) => ({
  ...EMPTY_STATE,
  ...(g?.life?.nonclinical || {}),
  badStreak: { ...(g?.life?.nonclinical?.badStreak || {}) },
  certs: [...(g?.life?.nonclinical?.certs || [])],
  hoursCut: { ...(g?.life?.nonclinical?.hoursCut || {}) },
  missedShifts: { ...(g?.life?.nonclinical?.missedShifts || {}) },
});

function withState(g, state) {
  const life = g?.life || {};
  return { ...g, life: { ...life, nonclinical: state } };
}

function log(g, text) {
  const life = g?.life || {};
  return { ...g, life: { ...life, log: [...(life.log || []), {
    day: life.day ?? 1, hour: life.hour ?? 0, text, // life.js calendar defaults.
  }] } };
}

function effect(g, effects = {}) {
  const life = { ...(g.life || {}) };
  const next = { ...g, life };
  for (const key of ["fatigue", "fitness", "knowledge", "confidence", "money"]) {
    if (effects[key]) next[key] = (next[key] || 0) + effects[key]; // Zero is the absent-stat default.
  }
  if (effects.reputation) next.reputation = Math.max(-100, Math.min(100, (next.reputation || 0) + effects.reputation)); // life.js reputation bounds.
  for (const key of ["mood", "burnout"]) {
    if (effects[key]) life[key] = Math.max(0, Math.min(100, (life[key] || 0) + effects[key])); // life.js mood and burnout bounds.
  }
  return next;
}

function activeJob(g, id) {
  return (g?.life?.jobs || []).includes(id);
}

function licenseBlock(g) {
  const day = g?.life?.day ?? 1; // life.js first calendar day.
  const suspendedUntil = g?.life?.transport?.license?.suspendedUntil ?? 0; // transport.js default license state.
  return suspendedUntil >= day ? "Your driver's license is suspended." : null;
}

export function jobBlock(g, id) {
  const job = JOBS[id];
  if (!job) return "No such job.";
  if (job.dispatchPath && !stateOf(g).dispatchUnlocked) return "Complete the dispatch fundamentals course first.";
  if (job.cert && !stateOf(g).certs.includes(job.cert)) return "Complete the required short course first.";
  if (job.minDeescalation && (stateOf(g).deescalation || 0) < job.minDeescalation) { // Untrained baseline; no anchor.
    return "Complete de-escalation training first.";
  }
  if (job.minKnowledge && (g?.knowledge ?? 10) < job.minKnowledge) return `Needs knowledge ${job.minKnowledge}.`; // life.js initial knowledge.
  if (job.block) return job.block(g);
  if (DRIVER_JOBS.has(id)) {
    const blocked = licenseBlock(g);
    if (blocked) return blocked;
  }
  if ((stateOf(g).recoveryUntilDay || 0) >= (g?.life?.day ?? 1) && id === "hospitalEvs") { // Day one and no recovery are life.js defaults.
    return "Recover before returning to the EVS shift.";
  }
  return null;
}

function courseActivity(id, title, text, cert) {
  return {
    id,
    at: ["college"],
    name: title,
    hours: HOURS.two,
    effects: { money: -75, knowledge: 0.5, fatigue: 2 }, // Short-course fee and effects; no anchor.
    desc: text,
    block: (g) => stateOf(g).certs.includes(cert) ? "You already completed this course." : null,
    run: (g) => {
      const state = stateOf(g);
      const next = withState(g, { ...state, certs: [...state.certs, cert],
        dispatchUnlocked: cert === DISPATCH_CERT || state.dispatchUnlocked });
      const life = { ...next.life, certs: [...(next.life.certs || []).filter((entry) => entry !== cert), cert] };
      return log({ ...next, life }, `${title} completed.`);
    },
  };
}

function tripActivity(id, jobId, title, description) {
  return {
    id,
    at: ["crosswind"],
    name: title,
    hours: HOURS.one,
    desc: description,
    block: (g) => !activeJob(g, jobId) ? "You need this driving job first." :
      jobBlock(g, jobId) || (stateOf(g).vehicleWear >= 100 ? "The work vehicle needs repairs." : null), // Wear scale ends at 100; no anchor.
    run: (g, rng = Math.random) => runTrip(g, jobId, rng),
  };
}

function eventFor(id, name, when, lines, choices) {
  return E({
    id: `nc_${id}`,
    t: name,
    at: "any",
    c: 1, // Always available when its job condition is met; no anchor.
    once: true,
    w: when,
    l: lines,
    ch: choices,
  });
}

const job = (name, employer, location, days, start, hours, pay, work, desc, risk, incidentText, incidentEffects, extra = {}) => ({
  name, employer, location, days, start, hours, pay, work, desc, level: 0, ems: false, difficulty: 4, // Entry-level threshold; no anchor.
  risk, incidentText, incidentEffects, ...extra,
});

export const JOBS = {
  hospitalEvs: job("Hospital EVS attendant", "Northwood General", "hospital", WEEKDAYS, START.night, HOURS.eight, PAY.evs,
    WORK.evs, "Clean isolation rooms and public spaces on the overnight environmental services crew.",
    RISK.evsStrain, "A loaded linen cart catches your back. The supervisor sends you home to recover.", { fatigue: 18, mood: -3 }, // Incident cost; no anchor.
    { exposureChance: RISK.evsExposure, exposureText: "A torn bag leaks before you can finish putting on a fresh pair of gloves.",
      exposureEffects: { mood: -5, burnout: 1 }, strain: true }), // Exposure effect; no anchor.
  nemtDriver: job("NEMT driver", "Northwood Medical Transport", "crosswind", WEEKDAYS, START.day, HOURS.eight, 0, // Per-trip pay replaces hourly pay; no anchor.
    WORK.nemt, "Drive scheduled, non-emergency appointments. Trips pay individually and vehicle upkeep comes out of the take.",
    RISK.nemt, "A facility disputes the trip sheet and holds the fare.", { money: -20, mood: -3 }, // Incident cost; no anchor.
    { payPerTrip: PAY.tripNemt, vehicleWearPerShift: 8, block: licenseBlock }), // Wear per shift; no anchor.
  wheelchairVanDriver: job("Wheelchair van driver", "Northwood Medical Transport", "crosswind", WEEKENDS, START.day, HOURS.seven, 0, // Per-trip pay replaces hourly pay; no anchor.
    WORK.wheelchair, "Secure mobility devices, help with transfers, and plan routes that work for the passenger.",
    RISK.wheelchair, "A walk-up apartment has no elevator. The safe transfer takes extra staff and your back pays for the stairs.",
    { fatigue: 20, mood: -3 }, { payPerTrip: PAY.tripWheelchair, vehicleWearPerShift: 9, block: licenseBlock }), // Incident effect and vehicle wear; no anchor.
  patientTransporter: job("Hospital patient transporter", "Northwood General", "hospital", WEEKDAYS, START.day, HOURS.eight, PAY.transporter,
    WORK.transporter, "Move patients between units, imaging, and procedures while staying on top of a long queue.",
    RISK.transporter, "A rushed handoff ends in a write-up, even though the delayed request was not yours.", { mood: -7, reputation: -1 }), // Incident cost; no anchor.
  hospitalSecurity: job("Hospital security officer", "Northwood General", "hospital", WEEKENDS, START.night, HOURS.eight, PAY.security,
    WORK.security, "Cover the emergency entrance and de-escalate tense situations overnight.",
    RISK.security, "A patient swings during a confused, frightened episode and you leave with a bruised wrist.", { fatigue: 14, mood: -7 }, // Incident cost; no anchor.
    { cert: DEESCALATION_CERT, minKnowledge: 11, minDeescalation: 1 }), // Entry knowledge and workshop thresholds; no anchor.
  venueSecurity: job("Arena security guard", "Northwood Arena", "arena", WEEKENDS, START.evening, HOURS.six, PAY.security,
    WORK.security, "Work entrances and the concourse during sold-out events. Crowd control is part of the job.",
    RISK.security, "A fight spills into the concourse before backup reaches you.", { fatigue: 15, mood: -6 }, // Incident cost; no anchor.
    { cert: DEESCALATION_CERT, minKnowledge: 11, minDeescalation: 1 }), // Entry knowledge and workshop thresholds; no anchor.
  eventStandby: job("Event standby staff", "EventMed", "arena", WEEKENDS, START.evening, HOURS.six, PAY.event,
    WORK.event, "Stock the first-aid post, guide guests, and stay close to the standby EMS crew.",
    RISK.event, "The event contractor says the timesheet missed your final two hours.", { money: -34, mood: -3 }), // Unpaid hours and mood cost; no anchor.
  concessionWorker: job("Arena concession worker", "Northwood Arena", "arena", WEEKENDS, START.evening, HOURS.six, PAY.concession,
    WORK.concession, "Run a concession counter through the rush, then clean sticky floors after the last whistle.",
    RISK.concession, "A till shortage is charged against your shift before the count is reviewed.", { money: -25, mood: -4 }), // Cash and mood cost; no anchor.
  dispatcherTrainee: job("Dispatcher trainee", "Northwood County Dispatch", "dispatch", WEEKDAYS, START.day, HOURS.eight, PAY.dispatcher,
    WORK.dispatch, "Shadow radio traffic and learn how call-takers turn a confused report into a useful response.",
    RISK.dispatch, "A supervisor writes you up for a call you flagged correctly but could not control.", { mood: -7, reputation: -1 }, // Write-up cost; no anchor.
    { cert: DISPATCH_CERT, dispatchPath: true }),
  ambulanceBilling: job("Ambulance billing clerk", "Northwood Medical Transport", "hospital", WEEKDAYS, START.day, HOURS.eight, PAY.billing,
    WORK.billing, "Reconcile trip sheets, coverage denials, and patient balances for the ambulance service.",
    RISK.billing, "The department expects you to finish a denial batch off the clock.", { mood: -5, fatigue: 3 }, // Off-clock work cost; no anchor.
    { documentationGain: 0.2 }), // Small documentation skill increment; no anchor.
  medicalRecords: job("Medical records clerk", "Northwood General", "hospital", WEEKDAYS, START.early, HOURS.seven, PAY.records,
    WORK.records, "Index records, check release forms, and send incomplete charts back for correction.",
    RISK.records, "A filing error is pinned on you before anyone checks the audit trail.", { mood: -5, reputation: -1 }, // Write-up cost; no anchor.
    { documentationGain: 0.15 }), // Small documentation skill increment; no anchor.
  pharmacyTech: job("Pharmacy technician", "Northwood General", "hospital", WEEKDAYS, START.day, HOURS.eight, PAY.pharmacy,
    WORK.pharmacy, "Prepare labels and stock under a pharmacist's supervision. Every count needs a second look.",
    RISK.pharmacy, "A near miss during a rushed count means a formal review and a shaken confidence.", { mood: -6, confidence: -0.3 }, // Precision error cost; no anchor.
    { cert: PHARMACY_CERT }),
  phlebotomist: job("Phlebotomist", "Northwood General", "hospital", WEEKDAYS, START.early, HOURS.eight, PAY.phlebotomy,
    WORK.phlebotomy, "Collect labeled samples, keep the draw area ready, and explain the process to anxious patients.",
    RISK.phlebotomy, "A difficult draw ends in a needle-stick protocol and a long wait for occupational health.", { mood: -7, fatigue: 5 }, // Difficult draw cost; no anchor.
    { cert: PHLEBOTOMY_CERT }),
  rideshareDriver: job("Rideshare driver", "Independent gig work", "home", NO_FIXED_DAYS, 0, HOURS.two, 0, // Self-scheduled gigs have no hourly pay; no anchor.
    { fatigue: 4, mood: -1 }, "Choose when to drive, watch weather and demand, and keep the car roadworthy.", // Gig work cost; no anchor.
    RISK.gig, "A passenger leaves a false complaint and the platform withholds the fare.", { money: -18, mood: -6 }, // Complaint cost; no anchor.
    { selfScheduled: true }),
  deliveryDriver: job("Delivery driver", "Independent gig work", "home", NO_FIXED_DAYS, 0, HOURS.two, 0, // Self-scheduled gigs have no hourly pay; no anchor.
    { fatigue: 5, mood: -1 }, "Choose delivery blocks around other work. Fuel and repairs are yours to manage.", // Gig work cost; no anchor.
    RISK.gig, "A customer reports the order missing after the photo proves it reached the door.", { money: -15, mood: -5 }, // Complaint cost; no anchor.
    { selfScheduled: true }),
};

function runTrip(g, jobId, rng) {
  if (!activeJob(g, jobId)) return log(g, "You need this driving job first.");
  const blocked = jobBlock(g, jobId);
  if (blocked) return log(g, blocked);
  const state = stateOf(g);
  if (state.vehicleWear >= 100) return log(g, "The work vehicle needs repairs before another trip."); // Vehicle wear scale; no anchor.
  const jobInfo = JOBS[jobId];
  const season = Math.floor((((g.life?.day ?? 1) - 1) % 112) / 28); // Four 28-day seasons follow life.js.
  const weather = [WEATHER_PAY.spring, WEATHER_PAY.summer, WEATHER_PAY.fall, WEATHER_PAY.winter][season];
  const baseFare = jobInfo.payPerTrip;
  const fare = Math.round(baseFare * (0.8 + rng() * 0.5) * weather); // Per-trip fare varies from 80% to 130%; no anchor.
  let next = { ...g, money: (g.money || 0) + fare }; // Add completed-trip earnings.
  next = effect(next, { fatigue: jobId === "wheelchairVanDriver" ? 9 : 6, mood: -1 }); // Trip fatigue; no anchor.
  let vehicleWear = Math.min(100, state.vehicleWear + 4); // Vehicle wear scale; no anchor.
  let text = `You completed a ${jobId === "nemtDriver" ? "medical transport" : "wheelchair van"} trip and earned $${fare}.`;
  if (rng() < RISK.gig) {
    next = effect(next, { money: -18, mood: -5 }); // Disputed trip loss; no anchor.
    text = "A passenger disputes the route and the platform holds the fare while it reviews the trip.";
  }
  return log(withState(next, { ...state, vehicleWear }), text);
}

function runGig(g, jobId, rng) {
  if (!activeJob(g, jobId)) return log(g, "You need to be hired for this gig first.");
  if ((stateOf(g).vehicleWear || 0) >= 100) return log(g, "The work vehicle needs repairs before another block."); // Wear scale ends at 100; no anchor.
  const state = stateOf(g);
  const season = Math.floor((((g.life?.day ?? 1) - 1) % 112) / 28); // Four 28-day seasons follow life.js.
  const factor = [WEATHER_PAY.spring, WEATHER_PAY.summer, WEATHER_PAY.fall, WEATHER_PAY.winter][season];
  const demand = 48 + rng() * 32; // Estimated gig demand range; no anchor.
  const wear = 6; // Fuel and routine vehicle wear cost; no anchor.
  let next = { ...g, money: (g.money || 0) + Math.round(demand * factor) - wear }; // Seasonal demand less operating cost.
  next = effect(next, { ...JOBS[jobId].work, fatigue: JOBS[jobId].work.fatigue });
  let text = `The ${jobId === "rideshareDriver" ? "rideshare" : "delivery"} block paid after fuel and wear.`;
  if (rng() < RISK.gig) {
    const incident = JOBS[jobId].incidentText;
    next = effect(next, JOBS[jobId].incidentEffects);
    text = incident;
  }
  return log(withState(next, { ...state, vehicleWear: Math.min(100, state.vehicleWear + wear) }), text); // Vehicle wear scale; no anchor.
}

export function runJob(g, jobId, rng = Math.random) {
  if (!activeJob(g, jobId)) return log(g, "You need to be hired for this job first.");
  const blocked = jobBlock(g, jobId);
  if (blocked) return log(g, blocked);
  if (DRIVER_JOBS.has(jobId)) return runTrip(g, jobId, rng);
  if (JOBS[jobId]?.selfScheduled) return runGig(g, jobId, rng);
  const jobInfo = JOBS[jobId];
  if (!jobInfo) return log(g, "No such job.");
  let next = effect(g, jobInfo.work);
  next = { ...next, money: (next.money || 0) + jobInfo.pay * jobInfo.hours }; // Shift pay is hourly rate times hours.
  next = shiftIncident(next, jobId, rng);
  return log(next, `You completed a ${jobInfo.name} shift.`);
}

function shiftIncident(g, jobId, rng) {
  const jobInfo = JOBS[jobId];
  if (!jobInfo) return withState(g, stateOf(g));
  const state = stateOf(g);
  let incident = null;
  if (jobId === "hospitalEvs") {
    if (rng() < jobInfo.exposureChance) {
      incident = { text: jobInfo.exposureText, effects: jobInfo.exposureEffects };
    } else if (rng() < jobInfo.risk) {
      incident = { text: jobInfo.incidentText, effects: jobInfo.incidentEffects };
    }
  } else if (rng() < jobInfo.risk) {
    incident = { text: jobInfo.incidentText, effects: jobInfo.incidentEffects };
  }
  const overheard = jobId === "hospitalEvs" && rng() < EVS_LEARNING_CHANCE;
  const badStreak = { ...state.badStreak, [jobId]: incident ? (state.badStreak[jobId] || 0) + 1 : 0 }; // Consecutive incident shifts.
  let documentation = state.documentation;
  if (jobInfo.documentationGain) {
    documentation = Math.round((documentation + jobInfo.documentationGain) * 100) / 100; // Two-decimal skill increments; no anchor.
  }
  let vehicleWear = state.vehicleWear;
  if (jobInfo.vehicleWearPerShift) {
    vehicleWear = Math.min(100, vehicleWear + jobInfo.vehicleWearPerShift); // Vehicle wear scale; no anchor.
  }
  let missedShifts = state.missedShifts;
  let recoveryUntilDay = state.recoveryUntilDay;
  if (jobInfo.strain) {
    if (incident?.text === jobInfo.incidentText) {
      missedShifts = { ...missedShifts, [jobId]: (missedShifts[jobId] || 0) + 1 }; // One missed shift per strain; no anchor.
      recoveryUntilDay = (g.life?.day ?? 1) + 1; // One calendar day to recover; no anchor.
    }
  }
  let next = withState(g, { ...state, badStreak, documentation, vehicleWear, missedShifts, recoveryUntilDay });
  if (!incident) {
    const cutHours = state.hoursCut[jobId] || 0; // Zero means no reduced hours.
    if (cutHours > 0 && jobInfo.pay > 0) { // Only hourly jobs lose hourly wages.
      next = { ...next, money: (next.money || 0) - jobInfo.pay * cutHours }; // Deduct cut-hour pay.
      next = log(next, `${jobInfo.name} paid less because ${cutHours} scheduled hour was cut.`);
    }
    if (overheard) {
      next = effect(next, { knowledge: EVS_LEARNING_GAIN });
      next = log(next, "You overhear a nurse explain why a room needs a second clean. The detail sticks.");
    }
    return next;
  }
  next = effect(next, incident.effects);
  if (state.hoursCut[jobId] > 0 && jobInfo.pay > 0) { // Only hourly jobs lose hourly wages.
    next = { ...next, money: (next.money || 0) - jobInfo.pay * state.hoursCut[jobId] }; // Deduct cut-hour pay.
  }
  next = log(next, incident.text);
  if (overheard) {
    next = effect(next, { knowledge: EVS_LEARNING_GAIN });
    next = log(next, "You overhear a nurse explain why a room needs a second clean. The detail sticks.");
  }
  return next;
}

// Numeric event choice effects below are unanchored gameplay estimates.
const JOB_EVENTS = [
  ["hospitalEvs", "A spill on the overnight floor", ["The red bag tears as you lift it. You stop, change gloves, and report the exposure before finishing the room."],
    [{ x: "Report it and follow the protocol", e: { mood: -3, burnout: 1 } }, { x: "Keep quiet and finish the room", e: { mood: -5, burnout: 2 } }]], // No anchor.
  ["nemtDriver", "The trip sheet is disputed", ["A clinic says the pickup time on your sheet is wrong. Payroll will not release the fare until someone reviews it."],
    [{ x: "Keep a copy and contest it", e: { mood: -2 } }, { x: "Let the small fare go", e: { money: -20, mood: -2 } }]], // No anchor.
  ["wheelchairVanDriver", "The elevator is out", ["The appointment is upstairs and the building's elevator is down. You call dispatch instead of trying an unsafe carry."],
    [{ x: "Wait for a safe plan", e: { fatigue: 4, mood: -1 } }, { x: "Ask for another crew", e: { mood: -2 } }]], // No anchor.
  ["patientTransporter", "A chart with the wrong room", ["A nurse catches a mismatch before you move the patient. The delay is blamed on transport in the morning huddle."],
    [{ x: "Show the time-stamped request", e: { confidence: 0.2 } }, { x: "Take the write-up", e: { mood: -4 } }]], // No anchor.
  ["hospitalSecurity", "The waiting room gets loud", ["A frightened patient shoves past the desk. You create space and call for clinical staff, but take a hit to the arm."],
    [{ x: "File the incident report", e: { fatigue: 5, mood: -3 } }, { x: "Walk it off", e: { fatigue: 8, mood: -5 } }]], // No anchor.
  ["venueSecurity", "A fight at the exit", ["Two guests start swinging while the crowd pushes toward the doors. The call for backup feels much too far away."],
    [{ x: "Hold the line and call for help", e: { fatigue: 6, mood: -3 } }, { x: "Step back and clear the crowd", e: { mood: -2 } }]], // No anchor.
  ["eventStandby", "The missing hours", ["Your event timesheet is short by two hours. The contractor says the event ran late and the budget did not."],
    [{ x: "Send your shift notes to payroll", e: { mood: -2 } }, { x: "Accept the short check", e: { money: -34, mood: -2 } }]], // No anchor.
  ["concessionWorker", "The till is short", ["The closing count is down twenty-five dollars. Your manager says it will come out of the team's tips unless someone challenges the count."],
    [{ x: "Ask for a recount", e: { mood: -2 } }, { x: "Cover the shortage", e: { money: -25, mood: -3 } }]], // No anchor.
  ["dispatcherTrainee", "A note in your training file", ["The call record shows you warned the radio operator about the address. The supervisor still files a performance note."],
    [{ x: "Ask for the recording to be reviewed", e: { mood: -2 } }, { x: "Sign that you received the note", e: { mood: -4 } }]], // No anchor.
  ["callTaker", "After the call disconnects", ["The caller's voice stays with you. The floor is short staffed, so the scheduled debrief is moved to next week."],
    [{ x: "Use the peer support line", e: { burnout: -1, mood: 1 } }, { x: "Go straight home", e: { burnout: 2, mood: -4 } }]], // No anchor.
  ["ambulanceBilling", "The batch after closing", ["A denial batch is still open when your shift ends. The lead asks you to finish it before clocking out."],
    [{ x: "Record the extra time", e: { mood: -2 } }, { x: "Finish off the clock", e: { fatigue: 3, mood: -4 } }]], // No anchor.
  ["medicalRecords", "A chart returned to your desk", ["A release form was filed under the wrong date. The audit trail points to a handoff, but your name is on the correction."],
    [{ x: "Attach the audit trail", e: { knowledge: 0.1 } }, { x: "Accept the correction", e: { mood: -3 } }]], // No anchor.
  ["pharmacyTech", "A count that needs a second look", ["You catch a mismatch before anything leaves the counter. The pharmacist takes over, and you are asked to explain every step."],
    [{ x: "Walk through the count carefully", e: { knowledge: 0.2, mood: -1 } }, { x: "Ask for another check", e: { confidence: -0.1 } }]], // No anchor.
  ["phlebotomist", "A difficult draw", ["The patient is anxious and the first attempt does not work. You stop and ask an experienced colleague to take over."],
    [{ x: "Document the attempt and reset", e: { knowledge: 0.1, mood: -2 } }, { x: "Try again without help", e: { fatigue: 4, mood: -4 } }]], // No anchor.
  ["rideshareDriver", "A complaint after drop-off", ["The passenger files a complaint after the ride. The app pauses the fare while it reviews your route."],
    [{ x: "Submit the route record", e: { mood: -2 } }, { x: "Take another request", e: { fatigue: 3, mood: -3 } }]], // No anchor.
  ["deliveryDriver", "The order marked missing", ["The delivery photo shows the order at the right door, but the customer reports it missing and the platform withholds payment."],
    [{ x: "Appeal with the delivery photo", e: { mood: -2 } }, { x: "Move on to the next order", e: { fatigue: 3, mood: -3 } }]], // No anchor.
];

const events = JOB_EVENTS.map(([id, title, lines, choices]) =>
  eventFor(id, title, (g) => activeJob(g, id), lines, choices));
events.push(
  eventFor("patientTransporter_nurse", "A nurse remembers your name",
    (g) => activeJob(g, "patientTransporter"),
    ["A nurse catches you between trips and asks how the new unit is treating you. She remembers the patient you helped settle yesterday."],
    [{ x: "Trade names and take a proper break", rel: { kit: 2 }, e: { mood: 2 } }]), // No anchor.
  eventFor("eventStandby_crew", "The EMS crew on standby",
    (g) => activeJob(g, "eventStandby"),
    ["The standby crew lets you watch their handoff from the edge of the first-aid post. You learn how they keep a simple complaint from turning into a crowd."],
    [{ x: "Ask how they organize the post", e: { knowledge: 0.1, mood: 1 } }]), // No anchor.
  eventFor("nemtDriver_patient", "The appointment is running late",
    (g) => activeJob(g, "nemtDriver") || activeJob(g, "wheelchairVanDriver"),
    ["Your passenger is frustrated by the clinic delay and worried the return trip will be missed. Dispatch offers an honest updated pickup time."],
    [{ x: "Explain the delay and call dispatch", e: { mood: -1, confidence: 0.1 } }, // No anchor.
      { x: "Promise a time you cannot control", e: { mood: -3, reputation: -1 } }]), // No anchor.
);

export const hooks = {
  hour(g) {
    return withState(g, stateOf(g));
  },
  day(g) {
    return withState(g, stateOf(g));
  },
  week(g, rng = Math.random) {
    const state = stateOf(g);
    const hoursCut = { ...state.hoursCut };
    for (const id of g?.life?.jobs || []) {
      hoursCut[id] = JOBS[id]?.selfScheduled ? 0 : rng() < 0.08 ? 1 : 0; // Weekly chance of losing one paid hour; no anchor.
    }
    return withState(g, { ...state, hoursCut });
  },
  callDone(g, info = {}) {
    const state = stateOf(g);
    const gain = info.correct ? 0.1 : 0; // Small documentation skill increment for correct calls; no anchor.
    const documentation = Math.round((state.documentation + gain) * 100) / 100; // Two-decimal skill increments; no anchor.
    return withState(g, { ...state, documentation });
  },
  shiftDone(g, jobId, rng = Math.random) {
    return shiftIncident(g, jobId, rng);
  },
};

export const activities = [
  courseActivity("dispatchCourse", "Dispatch fundamentals course",
    "Practice structured call-taking and radio handoffs in a short evening course.", DISPATCH_CERT),
  courseActivity("pharmacyCourse", "Pharmacy technician course",
    "Complete a short pharmacy safety and inventory course.", PHARMACY_CERT),
  courseActivity("phlebotomyCourse", "Phlebotomy course",
    "Complete a short blood collection and specimen labeling course.", PHLEBOTOMY_CERT),
  {
    id: "deescalationWorkshop",
    at: ["college"],
    name: "De-escalation workshop",
    hours: HOURS.two,
    effects: { money: -55, knowledge: 0.2, fatigue: 2 }, // Workshop fee and effects; no anchor.
    desc: "Practice giving space, using a calm voice, and asking for clinical support before a conflict grows.",
    block: (g) => (stateOf(g).deescalation || 0) > 0 ? "You already completed this workshop." : null, // One workshop completion; no anchor.
    run: (g) => {
      const state = stateOf(g);
      const next = withState(g, { ...state, deescalation: DEESCALATION_GAIN,
        certs: [...state.certs, DEESCALATION_CERT] });
      const life = { ...next.life, certs: [...(next.life.certs || []).filter((entry) => entry !== DEESCALATION_CERT),
        DEESCALATION_CERT] };
      return log({ ...next, life }, "You completed de-escalation training.");
    },
  },
  tripActivity("nemtTrip", "nemtDriver", "Run a medical transport trip",
    "Drive one scheduled trip. Pay varies by trip, season, and vehicle condition."),
  tripActivity("wheelchairTrip", "wheelchairVanDriver", "Run a wheelchair van trip",
    "Plan an accessible route, secure the chair, and complete one paid trip."),
  {
    id: "rideshareBlock",
    at: ["home"],
    name: "Drive a rideshare block",
    hours: HOURS.two,
    desc: "Work when you choose. Demand changes with the season, and fuel and wear reduce the take.",
    block: (g) => !activeJob(g, "rideshareDriver") ? "You need the rideshare job first." :
      stateOf(g).vehicleWear >= 100 ? "The work vehicle needs repairs." : null, // Wear scale ends at 100; no anchor.
    run: (g, rng = Math.random) => runGig(g, "rideshareDriver", rng),
  },
  {
    id: "deliveryBlock",
    at: ["home"],
    name: "Drive a delivery block",
    hours: HOURS.two,
    desc: "Pick a delivery block when it fits. Bad weather can slow orders and repairs cost money.",
    block: (g) => !activeJob(g, "deliveryDriver") ? "You need the delivery job first." :
      stateOf(g).vehicleWear >= 100 ? "The work vehicle needs repairs." : null, // Wear scale ends at 100; no anchor.
    run: (g, rng = Math.random) => runGig(g, "deliveryDriver", rng),
  },
  {
    id: "vehicleService",
    at: ["crosswind"],
    name: "Service the work vehicle",
    hours: HOURS.one,
    effects: { money: -VEHICLE_REPAIR_COST, fatigue: 1 }, // Service fee and time; no anchor.
    desc: "Pay for basic service and reset the vehicle wear before taking more trips.",
    block: (g) => !DRIVER_JOBS.has((g.life?.jobs || []).find((id) => DRIVER_JOBS.has(id))) ?
      "You need a medical transport driving job first." : stateOf(g).vehicleWear === 0 ? "The vehicle does not need service." : null, // Zero means no accumulated wear.
    run: (g) => {
      const state = stateOf(g);
      return log(withState(g, { ...state, vehicleWear: VEHICLE_REPAIRED_WEAR }), "The work vehicle is serviced and ready.");
    },
  },
];

export function status(g) {
  const state = stateOf(g);
  const chips = [];
  for (const [id, hours] of Object.entries(state.hoursCut)) {
    if (hours > 0) chips.push({ label: `${JOBS[id]?.name || id}: hours cut`, tone: "warn" }); // At least one lost hour.
  }
  for (const [id, streak] of Object.entries(state.badStreak)) {
    if (streak >= 2) chips.push({ label: `${JOBS[id]?.name || id}: bad streak`, tone: "bad" }); // Two consecutive bad shifts define a streak; no anchor.
  }
  for (const [id, count] of Object.entries(state.missedShifts)) {
    if (count > 0) chips.push({ label: `${JOBS[id]?.name || id}: ${count} missed shift`, tone: "warn" }); // At least one missed shift.
  }
  if (state.documentation > 0) { // Any earned documentation skill.
    chips.push({ label: `Documentation ${state.documentation.toFixed(1)}`, tone: "good" }); // One decimal for HUD display.
  }
  if (state.dispatchUnlocked) chips.push({ label: "Dispatch path open", tone: "good" });
  if (state.vehicleWear >= 75) chips.push({ label: "Vehicle needs service", tone: "warn" }); // Service reminder threshold; no anchor.
  return chips;
}

export default {
  id: "nonclinical",
  locations: {},
  geo: {},
  activities,
  jobs: JOBS,
  events,
  hooks,
  status,
  jobBlock,
  runJob,
};
