// Clinical adjacent jobs and certifications pack for Zero-To-Hero.
// Adds ED technician, CNA, medical scribe, seasonal clinical roles, fire pathway,
// flight/critical care tracking, advanced certifications, career path planning,
// and adverse clinical events.
import { E, job, cert, lvl, calls } from "../events/dsl.js";

const CLINICAL_CERT_NAME = {
  acls: "ACLS certification",
  pals: "PALS certification",
  phtls: "PHTLS certification",
  cprInstructor: "CPR Instructor certification",
  hazmatAwareness: "Hazmat Awareness certification",
  ics100: "ICS 100 certification",
  ics200: "ICS 200 certification",
  cna: "CNA certification",
};

const CERT_EXPIRY_DAYS = 730; // 2 years

const CAREER_PATHS = {
  nursing: {
    name: "Registered Nurse",
    short: "RN",
    steps: [
      { id: "prereqs", name: "Complete prerequisites (anatomy, physiology, micro)", type: "course", cost: 1200, hours: 120 },
      { id: "nursingSchool", name: "Nursing program (ADN or BSN)", type: "course", cost: 8000, hours: 720 },
      { id: "nclex", name: "Pass NCLEX-RN", type: "exam", cost: 200 },
      { id: "license", name: "Obtain state license", type: "admin", cost: 150 },
    ],
  },
  medicine: {
    name: "Physician (MD/DO)",
    short: "MD/DO",
    steps: [
      { id: "bachelors", name: "Bachelor's degree with pre-med", type: "course", cost: 20000, hours: 1200 },
      { id: "mcat", name: "Take MCAT", type: "exam", cost: 330 },
      { id: "medSchool", name: "Medical school (4 years)", type: "course", cost: 120000, hours: 4000 },
      { id: "usmle", name: "Pass USMLE/COMLEX", type: "exam", cost: 650 },
      { id: "residency", name: "Complete residency (3-7 years)", type: "work", hours: 10000 },
      { id: "board", name: "Board certification", type: "exam", cost: 1500 },
    ],
  },
  fireService: {
    name: "Firefighter / Fire Medic",
    short: "Fire",
    steps: [
      { id: "emt", name: "Hold EMT certification", type: "cert", cert: "emt" },
      { id: "cpat", name: "Pass CPAT physical test", type: "exam", cost: 150 },
      { id: "academy", name: "Fire academy (14-26 weeks)", type: "course", cost: 3000, hours: 600 },
      { id: "probation", name: "Complete probationary year", type: "work", hours: 2000 },
      { id: "ff1", name: "Firefighter I certification", type: "cert", cert: "ff1" },
    ],
  },
  pa: {
    name: "Physician Assistant",
    short: "PA",
    steps: [
      { id: "bachelors", name: "Bachelor's degree", type: "course", cost: 15000, hours: 1200 },
      { id: "pce", name: "Patient care experience (1000+ hrs)", type: "work", hours: 1000 },
      { id: "gre", name: "Take GRE (if required)", type: "exam", cost: 220 },
      { id: "paSchool", name: "PA program (2-3 years)", type: "course", cost: 50000, hours: 2000 },
      { id: "pance", name: "Pass PANCE", type: "exam", cost: 550 },
      { id: "license", name: "Obtain state license", type: "admin", cost: 200 },
    ],
  },
  respiratoryTherapy: {
    name: "Respiratory Therapist",
    short: "RT",
    steps: [
      { id: "associates", name: "Associate degree in respiratory care", type: "course", cost: 8000, hours: 800 },
      { id: "crt", name: "Pass CRT exam", type: "exam", cost: 200 },
      { id: "rrt", name: "Pass RRT exam", type: "exam", cost: 250 },
      { id: "license", name: "State license", type: "admin", cost: 150 },
    ],
  },
  flightParamedic: {
    name: "Flight Paramedic",
    short: "FP-C",
    steps: [
      { id: "paramedic", name: "Paramedic certification", type: "cert", cert: "paramedic" },
      { id: "experience", name: "3 years high-acuity 911 experience", type: "work", hours: 5000 },
      { id: "certs", name: "ACLS, PALS, PHTLS, NRP", type: "cert", certs: ["acls", "pals", "phtls"] },
      { id: "fpC", name: "FP-C exam", type: "exam", cost: 400 },
    ],
  },
};

function seasonOf(day) {
  const SEASONS = ["Spring", "Summer", "Fall", "Winter"];
  const SEASON_DAYS = 28;
  const YEAR_DAYS = SEASON_DAYS * 4;
  return SEASONS[Math.floor(((day - 1) % YEAR_DAYS) / SEASON_DAYS)];
}

function hasCert(g, id) {
  return (g.life.certs || []).includes(id) || (g.life.clinical?.certs || []).includes(id);
}

function certExpiry(g, id) {
  const exp = g.life.clinical?.certExpiry?.[id];
  return exp ? exp : 0;
}

function isCertCurrent(g, id) {
  const exp = certExpiry(g, id);
  return exp > 0 && g.life.day <= exp;
}

function say(life, text) {
  life.log = [...(life.log || []), { day: life.day, hour: life.hour, text }];
}

function applyEffectsClinical(g, effects, label) {
  const life = { ...g.life };
  life.satiety = Math.max(0, Math.min(100, life.satiety + (effects.satiety || 0)));
  life.mood = Math.max(0, Math.min(100, life.mood + (effects.mood || 0)));
  const focus = (life.satiety < 20 ? 0.5 : 1) * (life.mood < 25 ? 0.7 : 1) * (1 - (life.burnout || 0) / 250);
  if (effects.stamina) life.stamina = Math.min(100, (life.stamina ?? 40) + effects.stamina * (1 - (life.stamina ?? 40) / 120));
  if (effects.burnout) life.burnout = Math.max(0, Math.min(100, (life.burnout || 0) + effects.burnout));
  const tired = effects.fatigue > 0 ? effects.fatigue : effects.fatigue;
  const out = { ...g, life, fatigue: Math.max(0, Math.min(100, (g.fatigue ?? 0) + tired)), money: (g.money || 0) + (effects.money || 0) };
  const gains = [];
  for (const s of ["fitness", "knowledge", "confidence", "ambition"]) {
    if (!effects[s]) continue;
    const add = Math.max(0, Math.min(50 - (out[s] ?? 10), effects[s] * focus));
    out[s] = Math.round(((out[s] ?? 10) + add) * 10) / 10;
    if (add > 0) gains.push(`${s} +${add.toFixed(1)}`);
  }
  say(life, `${label}${effects.money ? ` ${effects.money > 0 ? "+" : "-"}$${Math.abs(effects.money)}` : ""}${gains.length ? ` (${gains.join(", ")})` : ""}`);
  return out;
}

const clinicalPack = {
  id: "clinical",
  CLINICAL_CERT_NAME,
  CERT_EXPIRY_DAYS,
  CAREER_PATHS,
  locations: {
    edTechRoom: {
      name: "ED Tech Workroom",
      hours: [6, 22],
      blurb: "A small room off the ED with splint carts, EKG machines, and a restraint cabinet.",
      access: (g) => job(g, "edTech") ? null : "ED techs only",
    },
    cnaClassroom: {
      name: "CNA Training Room",
      hours: [8, 20],
      blurb: "Long-term care facility classroom. Mannequins in beds, hoyer lifts in the corner.",
      access: (g) => (g.life.clinical?.cnaCourseActive || g.life.course?.id === "cna") ? null : "CNA students only",
    },
    scribeDesk: {
      name: "Scribe Workstation",
      hours: [6, 22],
      blurb: "A quiet corner of the ED with dual monitors and a mechanical keyboard. Charts wait for no one.",
      access: (g) => job(g, "medicalScribe") ? null : "Scribes only",
    },
    skiPatrolHut: {
      name: "Northwood Mountain Resort",
      hours: [8, 17],
      blurb: "Mountain base lodge first-aid room. Toboggan, splints, and a radio to the summit.",
      access: (g) => (seasonOf(g.life.day) === "Winter" && job(g, "skiPatrol")) ? null : "Winter only; ski patrol only",
    },
    rangerStation: {
      name: "Northwood State Park",
      hours: [7, 19],
      blurb: "A log building at the trailhead. Radio, trauma kit, and a map of every lost hiker in three counties.",
      access: (g) => job(g, "parkRangerEmr") ? null : "Park ranger EMRs only",
    },
    campMedicCabin: {
      name: "Camp Pinecrest",
      hours: [7, 21],
      blurb: "Screened porch with a cot, a fan, and a binder of camper allergy lists.",
      access: (g) => (seasonOf(g.life.day) === "Summer" && job(g, "campMedic")) ? null : "Summer only; camp medics only",
    },
    fireExplorerRoom: {
      name: "Fire Explorer Classroom",
      hours: [18, 21],
      blurb: "Bunker gear on racks, a whiteboard of knot diagrams, and a pull-up bar in the doorway.",
      access: (g) => g.life.clinical?.fireExplorerActive ? null : "Explorers only",
    },
    volunteerFireBay: {
      name: "Volunteer Fire Bay",
      hours: [0, 24],
      blurb: "Two engines, a tanker, and a wall of helmets. The radio crackles with county dispatch.",
      access: (g) => job(g, "volunteerFire") ? null : "Volunteer firefighters only",
    },
    careerCenter: {
      name: "Career Advising Center",
      hours: [9, 17],
      blurb: "Brochures for nursing, PA, med school, fire academy. A whiteboard for mapping your steps.",
      access: () => null,
    },
  },
  geo: {
    edTechRoom: { x: -0.5, y: 2.6, district: "riverside" },
    cnaClassroom: { x: 3.8, y: 2.5, district: "eastside" },
    scribeDesk: { x: -0.5, y: 2.6, district: "riverside" },
    skiPatrolHut: { x: -3.0, y: 4.0, district: "riverside" },
    rangerStation: { x: -2.5, y: 3.5, district: "riverside" },
    campMedicCabin: { x: -1.8, y: 2.4, district: "riverside" },
    fireExplorerRoom: { x: 4.2, y: 2.8, district: "eastside" },
    volunteerFireBay: { x: 4.2, y: 2.8, district: "eastside" },
    careerCenter: { x: 2.2, y: -1.2, district: "downtown" },
  },
  jobs: {
    // edTech (ED Technician) is defined in life.js JOBS; this pack reads it through job(g, "edTech").
    cna: {
      name: "Certified Nursing Assistant",
      employer: "Northwood Long-Term Care",
      location: "cnaClassroom",
      level: 0,
      cert: "cna",
      days: [0, 2, 4],
      start: 6,
      hours: 10,
      pay: 16,
      uniform: "cna",
      difficulty: 8,
      ems: false,
      work: { fatigue: 28, satiety: -15, mood: -6, fitness: 1.5, stamina: 1, knowledge: 0.5, burnout: 3 },
      desc: "Heavy lifting, long shifts, low pay. But it is a real foot in the door for nursing school.",
    },
    medicalScribe: {
      name: "Medical Scribe",
      employer: "Northwood General ED",
      location: "hospital",
      level: 0,
      minKnowledge: 12,
      days: [1, 3, 5],
      start: 8,
      hours: 8,
      pay: 18,
      uniform: null,
      difficulty: 12,
      ems: false,
      work: { fatigue: 18, satiety: -8, mood: -2, knowledge: 2, confidence: 0.5, burnout: 1 },
      desc: "Fast typing, medical terminology, and watching doctors think. Moderate burnout from the pace.",
    },
    skiPatrol: {
      name: "Mountain Resort EMR patrol",
      employer: "Northwood Mountain Resort",
      location: "skiPatrolHut",
      level: 1,
      cert: "emr",
      minFitness: 16,
      days: [5, 6],
      start: 8,
      hours: 9,
      pay: 20,
      uniform: "skiPatrol",
      difficulty: 16,
      ems: false,
      work: { fatigue: 22, satiety: -10, mood: 2, fitness: 1, stamina: 1.5, knowledge: 0.5 },
      desc: "Winter only. Toboggan runs, avalanche drills, and tourists who think blacks are greens.",
    },
    parkRangerEmr: {
      name: "Park Ranger EMR",
      employer: "Northwood State Park",
      location: "rangerStation",
      level: 1,
      cert: "emr",
      minFitness: 14,
      days: [5, 6],
      start: 7,
      hours: 10,
      pay: 18,
      uniform: "ranger",
      difficulty: 14,
      ems: false,
      work: { fatigue: 20, satiety: -10, mood: 1, fitness: 1, stamina: 1, knowledge: 0.5 },
      desc: "Spring through Fall. Lost hikers, bee stings, and the occasional bear. Radio is your lifeline.",
    },
    campMedic: {
      name: "Summer Camp Medic",
      employer: "Camp Pinecrest",
      location: "campMedicCabin",
      level: 1,
      cert: "emr",
      days: [0, 1, 2, 3, 4],
      start: 7,
      hours: 10,
      pay: 17,
      uniform: "campMedic",
      difficulty: 10,
      ems: false,
      work: { fatigue: 18, satiety: -8, mood: 0, knowledge: 0.5, confidence: 0.5 },
      desc: "Summer only. Poison ivy, homesickness, and the kid who ate three helpings of mystery meat.",
    },
    fireExplorer: {
      name: "Fire Explorer",
      employer: "Northwood Fire Dept Explorer Post",
      location: "fireExplorerRoom",
      level: 0,
      cert: "firstaid",
      days: [2],
      start: 18,
      hours: 3,
      pay: 0,
      uniform: "explorer",
      difficulty: 5,
      volunteer: true,
      ems: false,
      work: { fatigue: 6, mood: 2, fitness: 0.5, confidence: 0.5, knowledge: 0.5, ambition: 1 },
      desc: "Training nights, cardio, knots, and hose drills. Unpaid, but it is the pipeline to fire academy.",
    },
    volunteerFire: {
      name: "Volunteer Firefighter",
      employer: "Northwood Volunteer Fire",
      location: "volunteerFireBay",
      level: 0,
      cert: "firstaid",
      minFitness: 12,
      days: [3, 6],
      start: 18,
      hours: 4,
      pay: 0,
      uniform: "volunteerFire",
      difficulty: 10,
      volunteer: true,
      ems: false,
      work: { fatigue: 12, mood: 3, fitness: 1, confidence: 0.5, stamina: 0.5, knowledge: 0.3, ambition: 0.5 },
      desc: "Train, respond, maintain gear. No pay, but you ride the engine and earn the helmet.",
    },
  },
  activities: [
    {
      id: "cnaCourse",
      at: ["cnaClassroom"],
      name: "CNA Training Program",
      hours: 4,
      days: [0, 2, 4],
      from: 8,
      needs: { energy: 25, satiety: 20 },
      effects: { fatigue: 14, satiety: -10, mood: -2, knowledge: 1.5, confidence: 0.5, stamina: 0.5 },
      cost: 800,
      cooldownDays: 1,
      desc: "120-hour state-approved program. Classroom, lab, and clinicals. Leads to CNA certification exam.",
      block: (g) => {
        if (hasCert(g, "cna")) return "You are already a CNA";
        if (g.life.course) return "You are already enrolled in a course";
        return null;
      },
      run: (g) => {
        const life = { ...g.life };
        life.clinical = { ...life.clinical, cnaCourseActive: true, cnaCourseHours: (life.clinical?.cnaCourseHours || 0) + 4 };
        const hours = life.clinical.cnaCourseHours;
        if (hours >= 120) {
          life.clinical.cnaCourseActive = false;
          life.clinical.cnaCourseHours = 0;
          life.clinical.cnaExamReady = true;
          say(life, "CNA training complete. You are eligible for the state certification exam.");
        } else {
          say(life, `CNA class done. ${120 - hours} hours to go.`);
        }
        return { ...g, life };
      },
    },
    {
      id: "cnaExam",
      at: ["cnaClassroom"],
      name: "Take CNA Certification Exam",
      hours: 3,
      needs: { energy: 30 },
      effects: { fatigue: 12, mood: -3, confidence: 1 },
      cost: 125,
      cooldownDays: 30,
      block: (g) => {
        if (hasCert(g, "cna")) return "You are already a CNA";
        if (!g.life.clinical?.cnaExamReady) return "Complete the training program first";
        return null;
      },
      run: (g, rng) => {
        const score = Math.round(60 + (g.knowledge ?? 10) * 1.5 + (g.confidence ?? 10) * 1 + (rng() * 20 - 10));
        const life = { ...g.life };
        if (score >= 70) {
          life.certs = [...(life.certs || []), "cna"];
          life.clinical = { ...life.clinical, cnaExamReady: false, certExpiry: { ...life.clinical?.certExpiry, cna: g.life.day + CERT_EXPIRY_DAYS } };
          say(life, `CNA exam: ${score}. You passed. Certified Nursing Assistant.`);
        } else {
          life.clinical = { ...life.clinical, cnaExamReady: false };
          say(life, `CNA exam: ${score}, needed 70. You can retest in 30 days.`);
        }
        return { ...g, life };
      },
      desc: "Written and skills test. Pass and you are a CNA. Valid for two years.",
    },
    {
      id: "pathPlanner",
      at: ["careerCenter", "library", "home"],
      name: "Plan a Career Path",
      hours: 1,
      needs: { energy: 15 },
      effects: { fatigue: 3, mood: 2, confidence: 0.5, ambition: 1 },
      desc: "Map out the steps to nursing, medicine, fire, PA, RT, or flight paramedic. Pick a path and start checking boxes.",
      run: (g) => {
        const life = { ...g.life };
        life.clinical = { ...life.clinical, careerPathViewed: true };
        say(life, "You spent an hour reviewing career paths. The whiteboard is full of checkboxes now.");
        return { ...g, life };
      },
    },
    {
      id: "careerStep",
      at: ["careerCenter"],
      name: "Complete a Career Step",
      hours: 2,
      needs: { energy: 20, satiety: 15 },
      effects: { fatigue: 8, mood: 1, confidence: 1, ambition: 1 },
      desc: "Work on the next checklist item for your chosen path. Coursework, hours, exams, or paperwork.",
      block: (g) => {
        const path = g.life.clinical?.activeCareerPath;
        if (!path) return "Pick a career path first at the career center";
        const cp = CAREER_PATHS[path];
        if (!cp) return "Unknown path";
        const progress = g.life.clinical?.careerProgress?.[path] || {};
        const nextStep = cp.steps.find((s) => !progress[s.id]);
        if (!nextStep) return "All steps complete for this path";
        return null;
      },
      run: (g, rng) => {
        const path = g.life.clinical?.activeCareerPath;
        const cp = CAREER_PATHS[path];
        const progress = { ...(g.life.clinical?.careerProgress?.[path] || {}) };
        const nextStep = cp.steps.find((s) => !progress[s.id]);
        if (!nextStep) return g;
        const life = { ...g.life };
        const money = g.money || 0;
        if (money < nextStep.cost) {
          say(life, `You need $${nextStep.cost} for this step.`);
          return g;
        }
        const passed = rng() < 0.7 + (g.confidence ?? 10) * 0.015 + (g.knowledge ?? 10) * 0.01;
        if (passed) {
          progress[nextStep.id] = { done: true, day: life.day };
          life.clinical = { ...life.clinical, careerProgress: { ...life.clinical?.careerProgress, [path]: progress } };
          say(life, `Step complete: ${nextStep.name}.`);
        } else {
          say(life, `You did not pass ${nextStep.name}. You can try again.`);
        }
        return { ...g, money: money - nextStep.cost, life: applyEffectsClinical({ ...g, life }, { money: -nextStep.cost }, `Career step: ${nextStep.name}`).life };
      },
    },
    {
      id: "aclsCourse",
      at: ["hospital", "careerCenter"],
      name: "ACLS Course",
      hours: 8,
      needs: { energy: 30, satiety: 20 },
      effects: { fatigue: 16, mood: -2, knowledge: 2, confidence: 1 },
      cost: 250,
      cooldownDays: 730,
      block: (g) => {
        if (!cert(g, "emt") && !cert(g, "paramedic")) return "Needs EMT or Paramedic certification";
        if (isCertCurrent(g, "acls")) return "Your ACLS is current";
        return null;
      },
      run: (g, rng) => {
        const score = Math.round(65 + (g.knowledge ?? 10) * 1.5 + (g.confidence ?? 10) * 1 + (rng() * 20 - 10));
        const life = { ...g.life };
        if (score >= 75) {
          life.clinical = { ...life.clinical, certs: [...new Set([...(life.clinical?.certs || []), "acls"])], certExpiry: { ...life.clinical?.certExpiry, acls: life.day + CERT_EXPIRY_DAYS } };
          say(life, `ACLS exam: ${score}. You passed. ACLS certified for two years.`);
        } else {
          say(life, `ACLS exam: ${score}, needed 75. You can retake the course.`);
        }
        return { ...g, life };
      },
      desc: "Advanced Cardiac Life Support. Two-day course, megacode testing. Required for ALS jobs and flight.",
    },
    {
      id: "palsCourse",
      at: ["hospital", "careerCenter"],
      name: "PALS Course",
      hours: 8,
      needs: { energy: 30, satiety: 20 },
      effects: { fatigue: 16, mood: -2, knowledge: 2, confidence: 1 },
      cost: 250,
      cooldownDays: 730,
      block: (g) => {
        if (!cert(g, "emt") && !cert(g, "paramedic")) return "Needs EMT or Paramedic certification";
        if (isCertCurrent(g, "pals")) return "Your PALS is current";
        return null;
      },
      run: (g, rng) => {
        const score = Math.round(65 + (g.knowledge ?? 10) * 1.5 + (g.confidence ?? 10) * 1 + (rng() * 20 - 10));
        const life = { ...g.life };
        if (score >= 75) {
          life.clinical = { ...life.clinical, certs: [...new Set([...(life.clinical?.certs || []), "pals"])], certExpiry: { ...life.clinical?.certExpiry, pals: life.day + CERT_EXPIRY_DAYS } };
          say(life, `PALS exam: ${score}. You passed. PALS certified for two years.`);
        } else {
          say(life, `PALS exam: ${score}, needed 75. You can retake the course.`);
        }
        return { ...g, life };
      },
      desc: "Pediatric Advanced Life Support. Two-day course. Required for peds ED, PICU, and flight.",
    },
    {
      id: "phtlsCourse",
      at: ["hospital", "careerCenter", "ems4"],
      name: "PHTLS Course",
      hours: 8,
      needs: { energy: 30, satiety: 20 },
      effects: { fatigue: 16, mood: -2, knowledge: 2, confidence: 1 },
      cost: 225,
      cooldownDays: 730,
      block: (g) => {
        if (!cert(g, "emt") && !cert(g, "paramedic")) return "Needs EMT or Paramedic certification";
        if (isCertCurrent(g, "phtls")) return "Your PHTLS is current";
        return null;
      },
      run: (g, rng) => {
        const score = Math.round(65 + (g.knowledge ?? 10) * 1.5 + (g.confidence ?? 10) * 1 + (rng() * 20 - 10));
        const life = { ...g.life };
        if (score >= 75) {
          life.clinical = { ...life.clinical, certs: [...new Set([...(life.clinical?.certs || []), "phtls"])], certExpiry: { ...life.clinical?.certExpiry, phtls: life.day + CERT_EXPIRY_DAYS } };
          say(life, `PHTLS exam: ${score}. You passed. PHTLS certified for two years.`);
        } else {
          say(life, `PHTLS exam: ${score}, needed 75. You can retake the course.`);
        }
        return { ...g, life };
      },
      desc: "Prehospital Trauma Life Support. Two-day course. Required for trauma centers and flight.",
    },
    {
      id: "cprInstructorCourse",
      at: ["gym", "careerCenter"],
      name: "CPR Instructor Course",
      hours: 8,
      needs: { energy: 25, satiety: 15 },
      effects: { fatigue: 12, mood: 1, confidence: 1.5, knowledge: 1 },
      cost: 300,
      cooldownDays: 730,
      block: (g) => {
        if (!cert(g, "firstaid") && !cert(g, "cprInstructor")) return "Needs current CPR card";
        if (isCertCurrent(g, "cprInstructor")) return "Your instructor card is current";
        if ((g.life.career?.cprAide || 0) < 10) return "Needs more teaching experience (CPR aide shifts)";
        return null;
      },
      run: (g, rng) => {
        const score = Math.round(70 + (g.confidence ?? 10) * 1.2 + (g.knowledge ?? 10) * 0.8 + (rng() * 15 - 7));
        const life = { ...g.life };
        if (score >= 80) {
          life.clinical = { ...life.clinical, certs: [...new Set([...(life.clinical?.certs || []), "cprInstructor"])], certExpiry: { ...life.clinical?.certExpiry, cprInstructor: life.day + CERT_EXPIRY_DAYS } };
          say(life, `Instructor exam: ${score}. You passed. CPR Instructor certified for two years.`);
        } else {
          say(life, `Instructor exam: ${score}, needed 80. You can retake.`);
        }
        return { ...g, life };
      },
      desc: "Become an AHA BLS/Heartsaver instructor. Teach CPR, get paid, build confidence.",
    },
    {
      id: "hazmatAwarenessCourse",
      at: ["ems4", "careerCenter", "fireExplorerRoom"],
      name: "Hazmat Awareness Course",
      hours: 4,
      needs: { energy: 20 },
      effects: { fatigue: 8, knowledge: 1.5, confidence: 0.5 },
      cost: 100,
      cooldownDays: 730,
      block: (g) => {
        if (isCertCurrent(g, "hazmatAwareness")) return "Your Hazmat Awareness is current";
        return null;
      },
      run: (g, rng) => {
        const score = Math.round(60 + (g.knowledge ?? 10) * 1.5 + (rng() * 20 - 10));
        const life = { ...g.life };
        if (score >= 70) {
          life.clinical = { ...life.clinical, certs: [...new Set([...(life.clinical?.certs || []), "hazmatAwareness"])], certExpiry: { ...life.clinical?.certExpiry, hazmatAwareness: life.day + CERT_EXPIRY_DAYS } };
          say(life, `Hazmat Awareness: ${score}. You passed. Certified for two years.`);
        } else {
          say(life, `Hazmat Awareness: ${score}, needed 70. Retake available.`);
        }
        return { ...g, life };
      },
      desc: "Recognize, isolate, notify. The baseline for any responder who might touch a hazmat scene.",
    },
    {
      id: "ics100Course",
      at: ["careerCenter", "dispatch", "fireExplorerRoom"],
      name: "ICS 100 Course",
      hours: 3,
      needs: { energy: 15 },
      effects: { fatigue: 6, knowledge: 1, confidence: 0.5 },
      cost: 50,
      block: (g) => {
        if (isCertCurrent(g, "ics100")) return "Your ICS 100 is current";
        return null;
      },
      run: (g, rng) => {
        const score = Math.round(65 + (g.knowledge ?? 10) * 1.2 + (rng() * 15 - 7));
        const life = { ...g.life };
        if (score >= 70) {
          life.clinical = { ...life.clinical, certs: [...new Set([...(life.clinical?.certs || []), "ics100"])], certExpiry: { ...life.clinical?.certExpiry, ics100: life.day + CERT_EXPIRY_DAYS } };
          say(life, `ICS 100: ${score}. You passed. Incident Command System basics certified.`);
        } else {
          say(life, `ICS 100: ${score}, needed 70. Free FEMA retake.`);
        }
        return { ...g, life };
      },
      desc: "FEMA ICS 100. Introduction to Incident Command System. Free online, but the card costs.",
    },
    {
      id: "ics200Course",
      at: ["careerCenter", "dispatch", "fireExplorerRoom"],
      name: "ICS 200 Course",
      hours: 4,
      needs: { energy: 20 },
      effects: { fatigue: 8, knowledge: 1.5, confidence: 0.5 },
      cost: 75,
      block: (g) => {
        if (!isCertCurrent(g, "ics100")) return "Needs current ICS 100";
        if (isCertCurrent(g, "ics200")) return "Your ICS 200 is current";
        return null;
      },
      run: (g, rng) => {
        const score = Math.round(65 + (g.knowledge ?? 10) * 1.2 + (rng() * 15 - 7));
        const life = { ...g.life };
        if (score >= 70) {
          life.clinical = { ...life.clinical, certs: [...new Set([...(life.clinical?.certs || []), "ics200"])], certExpiry: { ...life.clinical?.certExpiry, ics200: life.day + CERT_EXPIRY_DAYS } };
          say(life, `ICS 200: ${score}. You passed. ICS for single resources and initial action.`);
        } else {
          say(life, `ICS 200: ${score}, needed 70. Retake available.`);
        }
        return { ...g, life };
      },
      desc: "FEMA ICS 200. Basic ICS for initial response. Prereq for ICS 300/400.",
    },
    {
      id: "certRenewal",
      at: ["careerCenter", "hospital", "ems4"],
      name: "Renew Expired Certification",
      hours: 4,
      needs: { energy: 20 },
      effects: { fatigue: 8, mood: -1, confidence: 0.5, knowledge: 0.5 },
      cost: 150,
      desc: "Refresher course and exam for any expired clinical cert. Pick which one to renew.",
      run: (g, rng) => {
        const life = { ...g.life };
        const expired = (life.clinical?.certs || []).filter((c) => {
          const exp = life.clinical?.certExpiry?.[c];
          return exp && life.day > exp;
        });
        if (!expired.length) {
          say(life, "No expired certifications to renew.");
          return g;
        }
        const certToRenew = expired[0];
        const score = Math.round(60 + (g.knowledge ?? 10) * 1.2 + (rng() * 20 - 10));
        if (score >= 70) {
          life.clinical = { ...life.clinical, certExpiry: { ...life.clinical?.certExpiry, [certToRenew]: life.day + CERT_EXPIRY_DAYS } };
          say(life, `${CLINICAL_CERT_NAME[certToRenew] || certToRenew} renewed for two years.`);
        } else {
          say(life, `Renewal exam for ${CLINICAL_CERT_NAME[certToRenew] || certToRenew}: ${score}, needed 70. Try again.`);
        }
        return { ...g, life };
      },
    },
  ],
  events: [
    // Needlestick with follow-up testing chain
    E({
      id: "clinical_needlestick",
      t: "Needlestick injury",
      at: ["hospital", "edTechRoom", "cnaClassroom", "scribeDesk"],
      c: 0.02,
      w: (g) => (job(g, "edTech") || job(g, "cna") || job(g, "medicalScribe")) && lvl(g) >= 0,
      l: [
        "You are cleaning up after a traumatic code. A contaminated needle sticks your glove and breaks skin.",
        "The patient's chart flags: unknown hepatitis status, high-risk history.",
      ],
      ch: [
        { x: "Report immediately, go to employee health", r: ["You fill the incident report. They draw your baseline labs. The wait starts now."], e: { mood: -10, burnout: 5, fatigue: 5 }, f: { needlestickPending: true, needlestickDay: (g) => g.life.day, needlestickSource: "unknown" } },
        { x: "Ignore it, finish the shift", r: ["You tape your finger and keep working. By the time you get home, the anxiety is worse."], e: { mood: -15, burnout: 10, fatigue: 5 }, f: { needlestickIgnored: true } },
      ],
    }),
    E({
      id: "clinical_needlestick_followup",
      t: "Needlestick follow-up",
      at: ["hospital", "home"],
      c: 0.5,
      w: (g) => g.life.flags?.needlestickPending && g.life.day >= (g.life.flags?.needlestickDay || 0) + 30,
      l: [
        "Thirty days post-exposure. Employee health calls you in for the first follow-up draw.",
      ],
      ch: [
        { x: "Go for the draw", r: ["Negative so far. They schedule the three-month and six-month draws."], e: { mood: 5, burnout: -2 }, f: { needlestickPending: true, needlestickDay: (g) => g.life.day, needlestickStage: 1 } },
        { x: "Skip it, you feel fine", r: ["You miss the window. The file stays open. If you seroconvert later, workers comp will be a fight."], e: { mood: -5, burnout: 5 }, f: { needlestickNoncompliant: true } },
      ],
    }),
    E({
      id: "clinical_needlestick_resolution",
      t: "Needlestick resolved",
      at: ["hospital", "home"],
      c: 0.5,
      w: (g) => g.life.flags?.needlestickPending && g.life.flags?.needlestickStage === 1 && g.life.day >= (g.life.flags?.needlestickDay || 0) + 180,
      l: [
        "Six months out. The final draw comes back negative. The file closes.",
      ],
      ch: [
        { x: "Relief", r: ["You breathe out. Six months of waiting, and you are clean."], e: { mood: 15, burnout: -10 }, f: { needlestickPending: false, needlestickResolved: true } },
      ],
    }),
    // Patient assault with workers comp claim
    E({
      id: "clinical_patient_assault",
      t: "Patient assault",
      at: ["hospital", "edTechRoom", "cnaClassroom"],
      c: 0.015,
      w: (g) => (job(g, "edTech") || job(g, "cna")) && lvl(g) >= 0,
      l: [
        "A confused, combative patient swings. You take a forearm to the jaw and go down hard.",
        "Security restrains them. Your lip is split, your neck hurts, and the charge nurse is already handing you a workers comp packet.",
      ],
      ch: [
        { x: "File the claim, see the doctor", r: ["The ER doc orders a CT. Negative for fracture. You are off work for three days on comp."], e: { mood: -8, burnout: 5, fatigue: 10, money: 0 }, f: { assaultClaim: true, assaultDaysOff: 3, assaultDay: (g) => g.life.day }, rep: -1 },
        { x: "Shake it off, stay on the floor", r: ["You ice your jaw and finish the shift. Two weeks later the headaches start. The claim gets harder to prove."], e: { mood: -12, burnout: 8, fatigue: 5 }, f: { assaultDelayed: true } },
      ],
    }),
    E({
      id: "clinical_assault_comp_resolution",
      t: "Workers comp resolution",
      at: ["home", "hospital"],
      c: 0.3,
      w: (g) => g.life.flags?.assaultClaim && g.life.day >= (g.life.flags?.assaultDay || 0) + 14,
      l: [
        "The comp case settles. Medical bills paid, lost wages covered for the days you missed.",
      ],
      ch: [
        { x: "Close the file", r: ["It is over. You are whole again, mostly."], e: { mood: 6, burnout: -3 }, f: { assaultClaim: false, assaultResolved: true } },
      ],
    }),
    // Failed exam that costs money and mood
    E({
      id: "clinical_failed_exam",
      t: "Failed certification exam",
      at: ["hospital", "careerCenter", "college", "gym"],
      c: 0.03,
      w: (g) => g.life.clinical?.certs && g.life.clinical.certs.length > 0,
      l: [
        "You sat for the recertification exam. The questions felt off. The score comes back: fail.",
        "The cert lapses. The job that requires it sends a courtesy email: you have 30 days to retest or you are off the schedule.",
      ],
      ch: [
        { x: "Retake immediately", r: ["You pay the fee again. This time you pass. The cert is back, but the money hurts."], e: { money: -150, mood: -5, confidence: -1 }, f: { certRetake: true } },
        { x: "Let it lapse, deal with it later", r: ["The cert expires. You are pulled from the ALS schedule until you fix it."], e: { mood: -10, burnout: 5, confidence: -2 }, f: { certLapsed: true } },
      ],
    }),
    // Unpaid clinical placement
    E({
      id: "clinical_unpaid_placement",
      t: "Unpaid clinical rotation",
      at: ["hospital", "careerCenter", "college"],
      c: 0.02,
      w: (g) => g.life.path === "university" || g.life.path === "community",
      l: [
        "Your program assigns you a 120-hour clinical rotation. No stipend, no tuition credit, just experience.",
        "You will miss three weeks of paid shifts. Rent is due regardless.",
      ],
      ch: [
        { x: "Take the rotation, borrow if you have to", r: ["You grind through 12-hour days for free. The preceptor teaches you more than any lecture."], e: { fatigue: 25, mood: -8, knowledge: 3, confidence: 1, burnout: 8, money: -300 }, f: { unpaidClinicalDone: true } },
        { x: "Push back, request a paid slot", r: ["The coordinator says there are none. You delay graduation by a semester."], e: { mood: -5, ambition: -1 }, f: { clinicalDelayed: true } },
        { x: "Drop the program", r: ["You walk away from the debt and the dream. The loan payments stay."], e: { mood: -20, burnout: -20, ambition: -5 }, f: { programDropped: true } },
      ],
    }),
    // Flight ride-time counter events
    E({
      id: "clinical_flight_ridealong",
      t: "Flight ride-along",
      at: ["hospital", "ems4"],
      c: 0.02,
      w: (g) => lvl(g) >= 3 && calls(g) >= 30 && !g.life.flags?.flightGoal,
      l: [
        "A flight crew lands at the hospital. The nurse spots your patch and says, Ever think about flying?",
        "They invite you for a ride-along. One shift. See if the vibration suits you.",
      ],
      ch: [
        { x: "Take the ride", r: ["Three hours at 2000 feet. Two critical traumas, a STEMI, and a neonatal transport. You are hooked."], e: { ambition: 3, confidence: 1, fatigue: 8 }, f: { flightGoal: true, flightRideTime: 3 } },
        { x: "Pass, ground is fine", r: ["You watch them lift off. The rotor wash flattens the grass. You go back inside."], e: { mood: -1 } }, // passing up the flight is a small letdown; no anchor (roleplay beat)
      ],
    }),
    E({
      id: "clinical_flight_hours",
      t: "Flight hours building",
      at: ["ems4", "hospital"],
      c: 0.03,
      w: (g) => g.life.flags?.flightGoal && (g.life.clinical?.flightRideTime || 0) < 100,
      l: [
        "You pick up overtime on the helicopter base. Every hour in the air counts toward the FP-C application.",
      ],
      ch: [
        { x: "Fly a 12-hour shift", r: ["Two flights. One hoist. The vibration gets in your bones."], e: { fatigue: 18, burnout: 3, ambition: 1, confidence: 0.5 }, f: { flightRideTime: (g) => (g.life.clinical?.flightRideTime || 0) + 12 } },
        { x: "Stay on the truck", r: ["The helo launches without you. Another night, maybe."], e: { mood: -1 } }, // staying on the truck is a small letdown; no anchor (roleplay beat)
      ],
    }),
    // Career path selection
    E({
      id: "clinical_career_path_nursing",
      t: "Nursing path chosen",
      at: ["careerCenter", "library", "home"],
      w: (g) => !g.life.clinical?.activeCareerPath,
      l: [
        "You trace the nursing path on the whiteboard: prerequisites, school, NCLEX, license. Each box is a real step.",
      ],
      ch: [
        { x: "Commit to nursing", r: ["The path is set. Now you just have to walk it."], e: { ambition: 2, confidence: 1 }, f: { activeCareerPath: "nursing", careerProgress: { nursing: {} } } }, // committing to a path is a small decisive win; no anchors (roleplay beats)
        { x: "Look at medicine instead", r: ["MD/DO. Longer, harder, different life."], e: { confidence: 1 }, f: { activeCareerPath: "medicine", careerProgress: { medicine: {} } } },
        { x: "Fire service calls me", r: ["Boots, helmet, engine. The brotherhood."], e: { confidence: 1 }, f: { activeCareerPath: "fireService", careerProgress: { fireService: {} } } },
        { x: "PA school looks efficient", r: ["Two to three years. High yield. Good life."], e: { confidence: 1 }, f: { activeCareerPath: "pa", careerProgress: { pa: {} } } },
        { x: "Respiratory therapy is fast", r: ["Associate degree, two board exams, done."], e: { confidence: 1 }, f: { activeCareerPath: "respiratoryTherapy", careerProgress: { respiratoryTherapy: {} } } },
        { x: "Flight paramedic is the peak", r: ["FP-C. The hardest card to earn in EMS."], e: { confidence: 1 }, f: { activeCareerPath: "flightParamedic", careerProgress: { flightParamedic: {} } } },
      ],
    }),
  ],
  hooks: {
    hour(g) {
      if (!g.life.clinical) return g;
      const life = { ...g.life, clinical: { ...g.life.clinical } };
      // Cert expiry warnings
      const certs = life.clinical.certs || [];
      const expiries = life.clinical.certExpiry || {};
      for (const c of certs) {
        const exp = expiries[c];
        if (exp && g.life.day === exp - 30 && !life.flags?.[`certWarn_${c}`]) {
          life.flags = { ...life.flags, [`certWarn_${c}`]: true };
          say(life, `${CLINICAL_CERT_NAME[c] || c} expires in 30 days. Schedule a renewal.`);
        }
        if (exp && g.life.day > exp && !life.flags?.[`certLapsed_${c}`]) {
          life.flags = { ...life.flags, [`certLapsed_${c}`]: true };
          life.clinical = { ...life.clinical, certs: certs.filter((x) => x !== c) };
          say(life, `${CLINICAL_CERT_NAME[c] || c} has lapsed. Jobs requiring it will block you until renewed.`);
        }
      }
      return { ...g, life };
    },
    day(g) {
      if (!g.life.clinical) return g;
      const life = { ...g.life, clinical: { ...g.life.clinical } };
      // Seasonal job availability is handled by job.block in life.js applyBlock, but we can add flags
      const currentSeason = seasonOf(life.day);
      life.clinical.currentSeason = currentSeason;
      // A career path chosen in a scene is recorded in clinical state at day's end,
      // so status, careerStep and weekly progress checks can read it. The choice writes
      // the path to life.flags; this hook is the single consumer that promotes it.
      if (life.flags?.activeCareerPath && !life.clinical.activeCareerPath) {
        const path = life.flags.activeCareerPath;
        const cp = CAREER_PATHS[path];
        if (cp) {
          const progress = { ...(life.clinical.careerProgress || {}) };
          progress[path] = { ...(progress[path] || {}) };
          life.clinical = {
            ...life.clinical,
            activeCareerPath: path,
            careerProgress: progress,
          };
          say(life, `Career path set: ${cp.name}.`);
        }
      }
      // Flight ride time decay (if not flying, hours don't decay but ambition might)
      if (life.flags?.flightGoal && (life.clinical?.flightRideTime || 0) < 50) {
        life.clinical.flightRideTime = life.clinical.flightRideTime || 0;
      }
      return { ...g, life };
    },
    week(g) {
      if (!g.life.clinical) return g;
      const life = { ...g.life, clinical: { ...g.life.clinical } };
      // Career progress weekly check
      if (life.clinical?.activeCareerPath) {
        const path = life.clinical.activeCareerPath;
        const progress = life.clinical.careerProgress?.[path] || {};
        const cp = CAREER_PATHS[path];
        if (cp) {
          const done = Object.keys(progress).filter((k) => progress[k]?.done).length;
          const total = cp.steps.length;
          if (done === total && !life.flags?.[`careerDone_${path}`]) {
            life.flags = { ...life.flags, [`careerDone_${path}`]: true };
            say(life, `Career path complete: ${cp.name}. Every box checked.`);
          }
        }
      }
      return { ...g, life };
    },
    callDone(g, info) {
      if (!g.life.clinical) return g;
      const life = { ...g.life, clinical: { ...g.life.clinical } };
      // Flight ride time from critical care calls
      if (life.flags?.flightGoal && info.source === "shift" && info.jobId === "medic911") {
        life.clinical.flightRideTime = (life.clinical.flightRideTime || 0) + 1;
        if (life.clinical.flightRideTime >= 100 && !life.flags?.flightHoursMet) {
          life.flags = { ...life.flags, flightHoursMet: true };
          say(life, "100 flight-equivalent hours logged. You meet the ride-time requirement for FP-C.");
        }
      }
      // ED tech violence exposure tracking
      if (info.jobId === "edTech" && info.scen && info.scen.includes("psych")) {
        life.clinical.edTechPsychExposures = (life.clinical.edTechPsychExposures || 0) + 1;
      }
      return { ...g, life };
    },
    shiftDone(g, jobId) {
      if (!g.life.clinical) return g;
      const life = { ...g.life, clinical: { ...g.life.clinical } };
      // CNA heavy lifting stamina
      if (jobId === "cna") {
        life.stamina = Math.min(100, (life.stamina ?? 40) + 0.5);
      }
      // Scribe knowledge accumulation
      if (jobId === "medicalScribe") {
        life.clinical.scribeChartsDone = (life.clinical.scribeChartsDone || 0) + 1;
        if (life.clinical.scribeChartsDone % 50 === 0) {
          say(life, `${life.clinical.scribeChartsDone} charts scribed. The terminology flows faster now.`);
        }
      }
      // Fire explorer cardio
      if (jobId === "fireExplorer") {
        life.fitness = Math.min(50, (life.fitness ?? 10) + 0.3);
      }
      // Volunteer fire stamina
      if (jobId === "volunteerFire") {
        life.stamina = Math.min(100, (life.stamina ?? 40) + 0.5);
      }
      return { ...g, life };
    },
  },
  status(g) {
    if (!g.life.clinical) return [];
    const chips = [];
    const clinical = g.life.clinical;
    // Active career path
    if (clinical.activeCareerPath) {
      const cp = CAREER_PATHS[clinical.activeCareerPath];
      const progress = clinical.careerProgress?.[clinical.activeCareerPath] || {};
      const done = Object.keys(progress).filter((k) => progress[k]?.done).length;
      const total = cp?.steps?.length || 0;
      if (total > 0) {
        chips.push({ label: `${cp.name}: ${done}/${total} steps`, tone: "good" });
      }
    }
    // Flight ride time
    if (g.life.flags?.flightGoal) {
      const hours = clinical.flightRideTime || 0;
      chips.push({ label: `Flight hours: ${hours}/100`, tone: hours >= 100 ? "good" : hours >= 50 ? "warn" : "bad" });
    }
    // Expiring certs
    const certs = clinical.certs || [];
    const expiries = clinical.certExpiry || {};
    for (const c of certs) {
      const exp = expiries[c];
      if (exp) {
        const daysLeft = exp - g.life.day;
        if (daysLeft <= 30 && daysLeft > 0) {
          chips.push({ label: `${CLINICAL_CERT_NAME[c] || c} expires in ${daysLeft} days`, tone: "warn" });
        } else if (daysLeft <= 0) {
          chips.push({ label: `${CLINICAL_CERT_NAME[c] || c} lapsed`, tone: "bad" });
        }
      }
    }
    // Needlestick pending
    if (clinical.needlestickPending) {
      chips.push({ label: "Needlestick follow-up pending", tone: "warn" });
    }
    // Assault claim
    if (clinical.assaultClaim) {
      chips.push({ label: "Workers comp claim open", tone: "warn" });
    }
    return chips;
  },
  panels: {},
};

export default clinicalPack;
export { CLINICAL_CERT_NAME, CERT_EXPIRY_DAYS, CAREER_PATHS };
