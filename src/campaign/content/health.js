import { E } from "../events/dsl.js";

const DAYS_PER_YEAR = 112; // Four 28-day seasons in the campaign calendar.
const SEASON_DAYS = 28; // Campaign season length from life.js.
const FALL_START_DAY = 57; // Fall begins on day 57 in the campaign calendar.
const ZERO = 0; // Lower bound and empty-count value.
const ONE = 1; // One-day and single-unit increment.
const TWO = 2; // Two-day short recovery increment.
const WEEK_DAYS = 7; // Weekly benefit and premium interval.
const LAST_INDEX = -1; // Array access to the most recently appended entry.
const BASIC_WAIT = 1; // One hour is a short routine-care wait estimate.
const URGENT_WAIT = 2; // Two hours is the urgent-care wait estimate.
const SPECIALIST_WAIT = 14; // Two weeks is a common specialty-care wait.
const THERAPY_WAIT = 21; // Three weeks is a common therapy waitlist.
const ER_WAIT = 4; // Four hours is an emergency department wait estimate.
const MARKET_PREMIUM = 85; // no anchor
const MARKET_DEDUCTIBLE = 1800; // no anchor
const MARKET_COPAY = 35; // no anchor
const MARKET_OOP_MAX = 6500; // no anchor
const EMPLOYER_PREMIUM = 45; // no anchor
const EMPLOYER_DEDUCTIBLE = 900; // no anchor
const EMPLOYER_COPAY = 25; // no anchor
const EMPLOYER_OOP_MAX = 4200; // no anchor
const COINSURANCE = 0.2; // Common in-network patient share after the deductible: no anchor.
const EMPLOYER_BENEFIT = 120; // no anchor
const INJURY_CHANCE = 0.12; // no anchor
const FLARE_CHANCE = 0.18; // no anchor
const MOOD_CARE_GAIN = 5; // no anchor
const MOOD_FLARE_LOSS = 4; // no anchor
const BURNOUT_CARE_REDUCTION = 3; // no anchor
const BURNOUT_FLARE_INCREASE = 3; // no anchor
const MOOD_MIN = 0; // life.js mood lower bound.
const MOOD_MAX = 100; // life.js mood upper bound.
const INITIAL_MOOD = 60; // life.js initial mood.

const PLANS = {
  employer: {
    name: "Northwood employer plan", premium: EMPLOYER_PREMIUM, deductible: EMPLOYER_DEDUCTIBLE,
    copay: EMPLOYER_COPAY, network: "Northwood network", outOfPocketMax: EMPLOYER_OOP_MAX,
    coinsurance: COINSURANCE,
  },
  marketplace: {
    name: "Marketplace plan", premium: MARKET_PREMIUM, deductible: MARKET_DEDUCTIBLE,
    copay: MARKET_COPAY, network: "Northwood network", outOfPocketMax: MARKET_OOP_MAX,
    coinsurance: COINSURANCE,
  },
};

const PREVENTIVE = {
  physical: { interval: 112, cost: 160, place: "healthPrimary" }, // Annual physical: no anchor.
  dental: { interval: 56, cost: 120, place: "healthDental" }, // Twice-yearly dental visit: no anchor.
  vision: { interval: 112, cost: 90, place: "healthVision" }, // Annual vision exam: no anchor.
  vaccine: { interval: 112, cost: 65, place: "healthPharmacy" }, // Annual vaccine check: no anchor.
};

const CONDITION_INFO = {
  asthma: { medication: "rescue inhaler", label: "asthma" },
  diabetes: { medication: "daily glucose medicine", label: "diabetes" },
  backPain: { medication: "back-pain treatment plan", label: "back pain" },
  anxiety: { medication: "anxiety treatment plan", label: "anxiety" },
};

const INJURY_INFO = {
  minor: { days: 7, limit: "Avoid heavy lifting" }, // One week is a minor injury recovery estimate: no anchor.
  moderate: { days: 28, limit: "Limit strenuous activity" }, // Four weeks is a moderate injury estimate: no anchor.
  severe: { days: 84, limit: "Avoid strenuous work" }, // Twelve weeks is a severe injury estimate: no anchor.
};

const DEFAULT_HEALTH = {
  record: { diagnoses: [], procedures: [], allergies: [], medications: [], injuries: [] },
  insurance: null,
  bills: [],
  care: { preventive: {}, completedVisits: [] },
  injuries: [],
  conditions: {},
  mental: { therapy: false, waitlistDays: ZERO, treatmentPlan: "", visits: ZERO },
  hospitalization: null,
  directive: null,
  proxy: null,
  openEnrollmentYear: ZERO,
};

const clone = (value) => structuredClone(value);
const dayOf = (g) => g?.life?.day ?? ONE;
const yearOf = (day) => Math.floor((day - ONE) / DAYS_PER_YEAR) + ONE;
const seasonDay = (day) => ((day - ONE) % DAYS_PER_YEAR) + ONE;
const isFall = (day) => seasonDay(day) >= FALL_START_DAY && seasonDay(day) < FALL_START_DAY + SEASON_DAYS;
const healthOf = (g) => {
  const saved = g?.life?.health || {};
  return {
    ...clone(DEFAULT_HEALTH),
    ...saved,
    record: { ...clone(DEFAULT_HEALTH.record), ...(saved.record || {}) },
    care: { ...clone(DEFAULT_HEALTH.care), ...(saved.care || {}),
      preventive: { ...(saved.care?.preventive || {}) } },
    mental: { ...clone(DEFAULT_HEALTH.mental), ...(saved.mental || {}) },
    bills: [...(saved.bills || [])],
    injuries: [...(saved.injuries || [])],
    conditions: { ...(saved.conditions || {}) },
    insurance: saved.insurance ? { ...saved.insurance } : null,
  };
};

function update(g, change) {
  const life = g?.life || {};
  const health = healthOf(g);
  return { ...g, life: { ...life, health: change(health) } };
}

function log(g, text) {
  const life = g?.life || {};
  return { ...g, life: { ...life, log: [...(life.log || []), {
    day: dayOf(g), hour: life.hour ?? ZERO, text,
  }] } };
}

function hasEmployerPlan(g) {
  return (g?.life?.jobs || []).some((jobId) => jobId !== "volunteerRescue");
}

function planFor(g, choice) {
  if (choice === "employer" && hasEmployerPlan(g)) return PLANS.employer;
  if (choice === "marketplace") return PLANS.marketplace;
  return null;
}

export function openEnrollment(g) {
  return isFall(dayOf(g)) || !healthOf(g).insurance;
}

export function enroll(g, choice) {
  if (!openEnrollment(g)) return g;
  const plan = planFor(g, choice);
  if (!plan) return g;
  const year = yearOf(dayOf(g));
  const next = update(g, (health) => ({
    ...health,
    insurance: { ...plan, deductibleMet: ZERO, outOfPocket: ZERO },
    openEnrollmentYear: year,
  }));
  return log(next, `You enrolled in the ${plan.name}.`);
}

export function bill(g, service, charge) {
  if (!Number.isFinite(charge) || charge < ZERO) return g;
  let patientCost = charge;
  let insurance = healthOf(g).insurance;
  if (insurance) {
    const remainingDeductible = Math.max(ZERO, insurance.deductible - insurance.deductibleMet);
    const deductiblePayment = Math.min(charge, remainingDeductible);
    const afterDeductible = charge - deductiblePayment;
    const share = deductiblePayment + afterDeductible * insurance.coinsurance + insurance.copay;
    patientCost = Math.min(charge, share, Math.max(ZERO, insurance.outOfPocketMax - insurance.outOfPocket));
    insurance = {
      ...insurance,
      deductibleMet: insurance.deductibleMet + deductiblePayment,
      outOfPocket: insurance.outOfPocket + patientCost,
    };
  }
  const next = update(g, (health) => ({
    ...health,
    insurance,
    bills: [...health.bills, { day: dayOf(g), service, charge, patientCost, network: insurance?.network || "uninsured" }],
  }));
  return { ...next, money: (next.money ?? ZERO) - patientCost };
}

export function record(g) {
  return clone(healthOf(g).record);
}

export function addAllergy(g, allergy) {
  if (typeof allergy !== "string" || !allergy.trim()) return g;
  const value = allergy.trim();
  const next = update(g, (health) => ({
    ...health,
    record: { ...health.record, allergies: [...health.record.allergies, { name: value, day: dayOf(g) }] },
  }));
  return log(next, `You added ${value} to your allergy record.`);
}

export function limits(g) {
  const health = healthOf(g);
  const injuryLimits = health.injuries.filter((injury) =>
    injury.remainingDays > ZERO || injury.permanent).map((injury) => injury.limit);
  const conditionLimits = Object.entries(health.conditions)
    .filter(([, condition]) => condition.managedUntil < dayOf(g))
    .map(([name]) => `Manage ${CONDITION_INFO[name].label} before strenuous work`);
  const hospitalLimits = health.hospitalization?.remainingDays > ZERO ? ["Limit strenuous activity during recovery"] : [];
  return [...new Set([...injuryLimits, ...conditionLimits, ...hospitalLimits])];
}

export function careAccess(service) {
  const access = {
    physical: { place: "healthPrimary", wait: BASIC_WAIT, cost: PREVENTIVE.physical.cost },
    primary: { place: "healthPrimary", wait: BASIC_WAIT, cost: 160 }, // Routine care charge: no anchor.
    urgent: { place: "healthUrgent", wait: URGENT_WAIT, cost: 240 }, // Urgent care charge: no anchor.
    emergency: { place: "healthED", wait: ER_WAIT, cost: 1800 }, // Emergency visit charge: no anchor.
    specialist: { place: "healthSpecialist", wait: SPECIALIST_WAIT, cost: 300 }, // Specialist visit charge: no anchor.
    pharmacy: { place: "healthPharmacy", wait: BASIC_WAIT, cost: 25 }, // Pharmacy visit charge: no anchor.
    therapy: { place: "healthTherapy", wait: THERAPY_WAIT, cost: 140 }, // Therapy visit charge: no anchor.
    dental: { place: "healthDental", wait: SPECIALIST_WAIT, cost: PREVENTIVE.dental.cost },
    vision: { place: "healthVision", wait: SPECIALIST_WAIT, cost: PREVENTIVE.vision.cost },
    vaccine: { place: PREVENTIVE.vaccine.place, wait: BASIC_WAIT, cost: PREVENTIVE.vaccine.cost },
  };
  return access[service] ? { ...access[service] } : null;
}

export function visit(g, service, rng = Math.random) {
  void rng;
  const access = careAccess(service);
  if (!access) return g;
  const billed = bill(g, service, access.cost);
  let next = billed;
  if (Object.hasOwn(PREVENTIVE, service)) {
    next = update(next, (health) => ({
      ...health,
      care: { ...health.care, preventive: { ...health.care.preventive, [service]: dayOf(g) } },
    }));
  } else {
    next = update(next, (health) => ({
      ...health,
      care: { ...health.care, completedVisits: [...health.care.completedVisits, { day: dayOf(g), service }] },
    }));
  }
  return log(next, `You received ${service} care after an estimated ${access.wait}-hour wait.`);
}

export function injure(g, kind, severity = "moderate", rng = Math.random) {
  const info = INJURY_INFO[severity] || INJURY_INFO.moderate;
  const permanent = rng() < INJURY_CHANCE && severity === "severe";
  const injury = {
    kind, severity: INJURY_INFO[severity] ? severity : "moderate",
    day: dayOf(g), remainingDays: info.days, limit: info.limit, permanent, rehabSessions: ZERO,
  };
  const next = update(g, (health) => ({
    ...health,
    injuries: [...health.injuries, injury],
    record: { ...health.record, injuries: [...health.record.injuries, { ...injury }] },
  }));
  return log(next, `You were injured: ${kind}. Recovery may take ${info.days} days.`);
}

export function attendPT(g, rng = Math.random) {
  void rng;
  const index = healthOf(g).injuries.findIndex((injury) => injury.remainingDays > ZERO);
  if (index < ZERO) return g;
  let next = bill(g, "physical therapy", 95); // Physical therapy session charge: no anchor.
  next = update(next, (health) => {
    const injuries = health.injuries.map((injury, i) => i === index
      ? { ...injury, remainingDays: Math.max(ZERO, injury.remainingDays - TWO), rehabSessions: injury.rehabSessions + ONE }
      : injury);
    return {
      ...health,
      injuries,
      record: { ...health.record, procedures: [...health.record.procedures,
        { name: "physical therapy", day: dayOf(g) }] },
    };
  });
  return log(next, "You completed a physical therapy session and improved your recovery.");
}

export function diagnose(g, condition) {
  const info = CONDITION_INFO[condition];
  if (!info || healthOf(g).conditions[condition]) return g;
  const diagnosis = { condition, day: dayOf(g) };
  const next = update(g, (health) => ({
    ...health,
    conditions: { ...health.conditions, [condition]: { managedUntil: ZERO, flareCount: ZERO } },
    record: { ...health.record, diagnoses: [...health.record.diagnoses, diagnosis] },
  }));
  return log(next, `A clinician diagnosed ${info.label}. Daily management will help prevent flares.`);
}

export function manageCondition(g, condition) {
  const current = healthOf(g).conditions[condition];
  const info = CONDITION_INFO[condition];
  if (!current || !info) return g;
  let next = bill(g, "chronic care", 45); // Chronic care visit charge: no anchor.
  next = update(next, (health) => ({
    ...health,
    conditions: { ...health.conditions, [condition]: { ...current, managedUntil: dayOf(g) + WEEK_DAYS } },
    record: { ...health.record, medications: [...health.record.medications,
      { name: info.medication, startDay: dayOf(g), active: true }] },
  }));
  next = { ...next, life: { ...next.life, burnout: Math.max(ZERO, (next.life.burnout || ZERO) - ONE) } };
  return log(next, `You followed the care plan for ${info.label}.`);
}

export function startTherapy(g) {
  const mental = healthOf(g).mental;
  if (mental.therapy || mental.waitlistDays > ZERO) return g;
  const next = update(g, (health) => ({
    ...health, mental: { ...health.mental, waitlistDays: THERAPY_WAIT, treatmentPlan: "weekly therapy" },
  }));
  return log(next, "You joined a therapy waitlist. Cost and limited appointments remain barriers.");
}

export function therapyVisit(g, rng = Math.random) {
  void rng;
  const mental = healthOf(g).mental;
  if (!mental.therapy || !mental.treatmentPlan) return g;
  let next = bill(g, "therapy", 140); // Therapy visit charge: no anchor.
  next = update(next, (health) => ({
    ...health, mental: { ...health.mental, visits: health.mental.visits + ONE },
    record: { ...health.record, procedures: [...health.record.procedures,
      { name: "therapy visit", day: dayOf(g) }] },
  }));
  next = {
    ...next,
    life: { ...next.life, mood: Math.min(MOOD_MAX, (next.life.mood ?? INITIAL_MOOD) + MOOD_CARE_GAIN),
      burnout: Math.max(ZERO, (next.life.burnout || ZERO) - BURNOUT_CARE_REDUCTION) },
  };
  return log(next, "You attended therapy and reviewed your treatment plan.");
}

export function hospitalize(g, reason = "medical emergency", rng = Math.random) {
  void rng;
  let next = bill(g, "hospitalization", 6400); // Hospital admission charge: no anchor.
  const leaveDays = 14; // Two weeks of initial recovery leave: no anchor.
  next = update(next, (health) => ({
    ...health,
    hospitalization: {
      reason, day: dayOf(g), remainingDays: leaveDays,
      disabilityBenefits: Boolean((g.life?.jobs || []).length),
      seriousIllness: false, preferences: null, discharged: false,
    },
    record: {
      ...health.record,
      diagnoses: [...health.record.diagnoses, { condition: reason, day: dayOf(g) }],
      procedures: [...health.record.procedures, { name: "hospital admission", day: dayOf(g) }],
    },
  }));
  return log(next, "You were admitted to the hospital. Recovery will take time, and the bill is recorded.");
}

export function emergency(g, rng = Math.random) {
  return hospitalize(g, "medical emergency", rng);
}

export function seriousIllness(g) {
  const current = healthOf(g).hospitalization;
  if (!current || current.discharged) return g;
  const preferences = { directive: healthOf(g).directive, proxy: healthOf(g).proxy };
  const next = update(g, (health) => ({
    ...health,
    hospitalization: { ...current, seriousIllness: true, preferences },
  }));
  return log(next, preferences.directive || preferences.proxy
    ? "The care team reviewed your advance directive and healthcare proxy."
    : "The care team asked who should guide decisions if you cannot speak.");
}

export function chooseDirective(g, directive, proxy) {
  const valid = ["fullTreatment", "comfortFocused", "discussWithProxy"].includes(directive);
  if (!valid || typeof proxy !== "string" || !proxy.trim()) return g;
  const next = update(g, (health) => ({
    ...health, directive, proxy: proxy.trim(),
    record: { ...health.record, procedures: [...health.record.procedures,
      { name: "advance directive recorded", day: dayOf(g) }] },
  }));
  return log(next, `You recorded an advance directive and named ${proxy.trim()} as your healthcare proxy.`);
}

function dayHook(g, rng = Math.random) {
  const health = healthOf(g);
  const day = dayOf(g);
  let next = update(g, (state) => {
    const injuries = state.injuries.map((injury) => injury.remainingDays > ZERO
      ? { ...injury, remainingDays: injury.remainingDays - ONE } : injury);
    const hospitalization = state.hospitalization && !state.hospitalization.discharged
      ? { ...state.hospitalization, remainingDays: Math.max(ZERO, state.hospitalization.remainingDays - ONE),
        discharged: state.hospitalization.remainingDays <= ONE }
      : state.hospitalization;
    const mental = state.mental.waitlistDays > ZERO
      ? { ...state.mental, waitlistDays: Math.max(ZERO, state.mental.waitlistDays - ONE),
        therapy: state.mental.waitlistDays <= ONE }
      : state.mental;
    return { ...state, injuries, hospitalization, mental };
  });
  for (const [condition, state] of Object.entries(health.conditions)) {
    if (state.managedUntil >= day || rng() >= FLARE_CHANCE) continue;
    next = update(next, (current) => ({
      ...current,
      conditions: { ...current.conditions,
        [condition]: { ...current.conditions[condition], flareCount: current.conditions[condition].flareCount + ONE } },
    }));
    next = {
      ...next,
      life: { ...next.life, missedShifts: (next.life.missedShifts || ZERO) + ONE,
        mood: Math.max(MOOD_MIN, (next.life.mood ?? INITIAL_MOOD) - MOOD_FLARE_LOSS),
        burnout: Math.min(MOOD_MAX, (next.life.burnout || ZERO) + BURNOUT_FLARE_INCREASE) },
    };
    next = log(next, `An unmanaged ${CONDITION_INFO[condition].label} flare cost you a work shift.`);
  }
  const year = yearOf(day);
  if (isFall(day) && seasonDay(day) === FALL_START_DAY && health.openEnrollmentYear < year) {
    next = enroll(next, hasEmployerPlan(next) ? "employer" : "marketplace");
  }
  return next;
}

function weekHook(g) {
  const health = healthOf(g);
  let next = g;
  if (health.insurance) {
    next = { ...next, money: (next.money ?? ZERO) - health.insurance.premium };
    next = log(next, `Health insurance premium paid: $${health.insurance.premium}.`);
  }
  const admission = healthOf(next).hospitalization;
  if (admission?.disabilityBenefits && admission.remainingDays > ZERO) {
    next = { ...next, money: (next.money ?? ZERO) + EMPLOYER_BENEFIT };
    next = log(next, `Disability leave benefits paid: $${EMPLOYER_BENEFIT}.`);
  }
  return next;
}

export function status(g) {
  const health = healthOf(g);
  const chips = [];
  const overdue = Object.entries(PREVENTIVE).filter(([kind, info]) =>
    health.care.preventive[kind] == null || dayOf(g) - health.care.preventive[kind] > info.interval);
  if (overdue.length) chips.push({ label: `${overdue.map(([kind]) => kind).join(", ")} overdue`, tone: "warn" });
  if (health.insurance) chips.push({ label: `${health.insurance.name}`, tone: "good" });
  else chips.push({ label: "Uninsured", tone: "bad" });
  if (limits(g).length) chips.push({ label: "Recovery limits", tone: "warn" });
  const rehabSessions = health.injuries.reduce((total, injury) => total + injury.rehabSessions, ZERO);
  if (rehabSessions) chips.push({ label: `PT sessions: ${rehabSessions}`, tone: "good" });
  const flareCount = Object.values(health.conditions).reduce((total, condition) => total + condition.flareCount, ZERO);
  if (flareCount) chips.push({ label: `Health flares: ${flareCount}`, tone: "warn" });
  const activeMeds = health.record.medications.filter((medication) => medication.active).length;
  if (activeMeds) chips.push({ label: `Daily medications: ${activeMeds}`, tone: "good" });
  if (health.care.completedVisits.length) {
    const latestVisit = health.care.completedVisits.at(LAST_INDEX);
    chips.push({ label: `Last visit: ${latestVisit.service}`, tone: "good" });
  }
  if (health.bills.length) {
    const billed = health.bills.reduce((total, entry) => total + entry.patientCost, ZERO);
    const charges = health.bills.reduce((total, entry) => total + entry.charge, ZERO);
    const latestBill = health.bills.at(LAST_INDEX);
    chips.push({ label: `Medical bills: $${billed} of $${charges} through day ${latestBill.day} for ${latestBill.service} (${latestBill.network})`, tone: "warn" });
  }
  if (health.mental.visits) chips.push({ label: `Therapy visits: ${health.mental.visits}`, tone: "good" });
  if (health.mental.waitlistDays > ZERO) chips.push({ label: `Therapy waitlist: ${health.mental.waitlistDays} days`, tone: "warn" });
  if (health.hospitalization?.seriousIllness && health.hospitalization.preferences?.proxy) {
    chips.push({ label: `${health.hospitalization.preferences.directive}: ${health.hospitalization.preferences.proxy}`, tone: "warn" });
  }
  if (health.hospitalization?.remainingDays > ZERO) {
    chips.push({ label: `In recovery: ${health.hospitalization.reason}`, tone: "warn" });
  }
  return chips;
}

const preventiveActivities = Object.entries(PREVENTIVE).map(([kind, info]) => ({
  id: `health_${kind}`, at: [info.place], name: `Get a ${kind} checkup`, hours: 1, // One hour is a preventive visit estimate: no anchor.
  effects: {}, desc: `Get preventive ${kind} care and update its due date.`,
  run: (g, rng) => visit(g, kind, rng),
}));
const careActivities = ["urgent", "specialist", "pharmacy"].map((kind) => {
  const access = careAccess(kind);
  return {
    id: `health_${kind}`, at: [access.place], name: `Visit ${kind} care`, hours: 1, // One hour is a clinic visit activity estimate: no anchor.
    effects: {}, desc: `Receive care. Typical wait is ${access.wait} hours before the visit.`,
    run: (g, rng) => visit(g, kind, rng),
  };
});

export const locations = {
  healthPrimary: { name: "Northwood Primary Care", hours: [8, 18], blurb: "Routine exams, follow-up, and chronic care." }, // Clinic hours are estimated: no anchor.
  healthUrgent: { name: "Northwood Urgent Care", hours: [8, 22], blurb: "Same-day care for problems that cannot wait." }, // Clinic hours are estimated: no anchor.
  healthED: { name: "Northwood General Emergency Room", hours: [0, 24], blurb: "Emergency care is available around the clock." }, // Open all day, every day.
  healthSpecialist: { name: "Northwood Specialty Clinic", hours: [8, 17], blurb: "Specialist appointments often have a waitlist." }, // Clinic hours are estimated: no anchor.
  healthPharmacy: { name: "Northwood Community Pharmacy", hours: [8, 21], blurb: "Prescriptions, refills, and vaccine appointments." }, // Pharmacy hours are estimated: no anchor.
  healthTherapy: { name: "Northwood Therapy Practice", hours: [9, 19], blurb: "Confidential outpatient mental healthcare." }, // Counseling hours are estimated: no anchor.
  healthDental: { name: "Northwood Dental Clinic", hours: [8, 17], blurb: "Preventive and routine dental appointments." }, // Clinic hours are estimated: no anchor.
  healthVision: { name: "Northwood Vision Clinic", hours: [8, 17], blurb: "Routine eye exams and vision care." }, // Clinic hours are estimated: no anchor.
};

export const geo = {
  healthPrimary: { x: 0.8, y: 1.5, district: "campus" }, // no anchor
  healthUrgent: { x: 1.7, y: 0.8, district: "downtown" }, // no anchor
  healthED: { x: -0.5, y: 2.6, district: "riverside" }, // Matches the existing hospital map location.
  healthSpecialist: { x: 2.4, y: 1.4, district: "eastside" }, // no anchor
  healthPharmacy: { x: 1.2, y: -0.7, district: "downtown" }, // no anchor
  healthTherapy: { x: 2.8, y: 1.8, district: "eastside" }, // no anchor
  healthDental: { x: 0.1, y: 1.8, district: "campus" }, // no anchor
  healthVision: { x: 3.2, y: 1.2, district: "eastside" }, // no anchor
};

export const activities = [
  ...preventiveActivities,
  ...careActivities,
  ...Object.entries(CONDITION_INFO).map(([condition, info]) => ({
    id: `health_diagnose_${condition}`, at: ["healthSpecialist"], name: `Start ${info.label} care`, hours: 1, // One hour for a specialist appointment: no anchor.
    effects: {}, desc: `Discuss symptoms and a long-term ${info.label} care plan.`,
    block: (g) => healthOf(g).conditions[condition] ? "This diagnosis is already on your record" : null,
    run: (g) => diagnose(g, condition),
  })),
  { id: "health_emergency", at: ["healthED"], name: "Receive emergency care", hours: 1, // One hour to record an emergency visit: no anchor.
    effects: {}, desc: "Get emergency care, record the hospital bill, and begin recovery.", run: emergency },
  { id: "health_serious_illness_consult", at: ["healthED"], name: "Discuss serious illness care", hours: 1, // One hour for a care-planning discussion: no anchor.
    effects: {}, desc: "Ask the care team to review your advance directive and healthcare proxy.",
    block: (g) => g.life?.health?.hospitalization?.remainingDays > ZERO ? null : "A current hospital admission is needed first",
    run: seriousIllness },
  { id: "health_enroll", at: ["healthPrimary"], name: "Review health insurance", hours: 0.5, // Half an hour for enrollment: no anchor.
    effects: {}, desc: "Compare employer and marketplace coverage during Fall open enrollment.",
    block: (g) => openEnrollment(g) ? null : "Open enrollment returns in Fall",
    run: (g) => enroll(g, hasEmployerPlan(g) ? "employer" : "marketplace") },
  { id: "health_therapy_start", at: ["healthTherapy"], name: "Request therapy", hours: 0.5, // Half an hour for intake: no anchor.
    effects: {}, desc: "Join the therapy waitlist and review cost and access barriers.",
    block: (g) => healthOf(g).mental.therapy || healthOf(g).mental.waitlistDays > ZERO ? "Therapy access is already in progress" : null,
    run: startTherapy },
  { id: "health_therapy_visit", at: ["healthTherapy"], name: "Attend therapy", hours: 1, // One hour for a therapy visit: no anchor.
    effects: {}, desc: "Work through your treatment plan with a therapist.",
    block: (g) => healthOf(g).mental.therapy ? null : "Join the therapy waitlist first", run: therapyVisit },
  { id: "health_physical_therapy", at: ["healthSpecialist"], name: "Attend physical therapy", hours: 1, // One hour for a PT visit: no anchor.
    effects: {}, desc: "Rehab an injury and check your temporary limits.",
    block: (g) => healthOf(g).injuries.some((injury) => injury.remainingDays > ZERO) ? null : "No injury needs physical therapy",
    run: attendPT },
  { id: "health_manage_condition", at: ["healthPrimary"], name: "Follow chronic care plan", hours: 0.5, // Half an hour for a daily care check: no anchor.
    effects: {}, desc: "Manage diagnosed conditions and reduce the chance of a work-limiting flare.",
    block: (g) => Object.keys(healthOf(g).conditions).length ? null : "No chronic condition is on your record",
    run: (g) => Object.keys(healthOf(g).conditions).reduce((state, condition) => manageCondition(state, condition), g) },
];

export const hooks = { day: dayHook, week: weekHook };

export const events = [
  E({
    id: "health_serious_illness", t: "Your care preferences", at: "healthED", once: true,
    w: (g) => Boolean(g.life?.health?.hospitalization?.seriousIllness),
    l: ["The care team reviews the advance directive and healthcare proxy you chose."],
    ch: [{ x: "Ask the team to explain the next steps.", r: ["The team explains the plan and who will be contacted."] }],
  }),
];

export default {
  id: "health",
  locations,
  geo,
  activities,
  events,
  hooks,
  status,
  record,
  limits,
  injure,
  chooseDirective,
  seriousIllness,
};
