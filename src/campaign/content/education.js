import { E } from "../events/dsl.js";

const DAYS_PER_YEAR = 112; // Four 28-day seasons in life.js.
const FALL_START_DAY = 57; // life.js calendar: Fall begins on day 57.
const STARTING_AGE = 18; // The player starts just out of high school.
const DEFAULT_BIRTHDAY = 1; // No birth date is supplied by the campaign.
const FULL_TIME_HOURS = 40; // Standard full-time week: no anchor.
const PROMOTION_EXPERIENCE = 20; // Ten successful shifts at life.js's two career points each: life.js.
const EMPLOYER_MATCH = 0.03; // Requested 401k-style employer match: task brief.
const RETIREMENT_RETURN = 0.05; // Annual estimate for a simple projection: no anchor.
const AGE_OF_MAJORITY = 18; // Adult-life choices begin at 18: task brief.
const ALCOHOL_AGE = 21; // US legal drinking age, also the conduct age gate: task brief.
const AGE_19 = 19; // Requested milestone: task brief.
const AGE_25 = 25; // Requested milestone: task brief.
const AGE_65 = 65; // Retirement projection age: task brief.
const FIRST_APARTMENT_AGE = 20; // Life milestone timing: no anchor.
const FIRST_CAR_AGE = 22; // Life milestone timing: no anchor.
const TERM_CREDITS = 12; // Typical full-time semester credit load: no anchor.
const UNIVERSITY_SEMESTER_TUITION = 2400; // Estimated tuition per semester: no anchor.
const COMMUNITY_SEMESTER_TUITION = 600; // Estimated tuition per semester: no anchor.
const VOCATIONAL_SEMESTER_TUITION = 900; // Estimated tuition per semester: no anchor.
const ASSOCIATES_CREDITS = 60; // Common associate degree total: task brief.
const BACHELORS_CREDITS = 120; // Common bachelor's degree total: task brief.
const VOCATIONAL_CREDITS = 30; // Short vocational certificate program: no anchor.
const CHANGE_MAJOR_CREDITS = 6; // Credits that do not transfer after switching majors: no anchor.
const MERIT_GPA = 3.5; // Scholarship eligibility threshold: no anchor.
const FOUNDATION_GPA = 3; // EMS foundation scholarship GPA threshold: task brief.
const NEED_AID_MAX_MONEY = 2500; // Need-based aid savings threshold: no anchor.
const MERIT_AWARD = 1000; // One-time merit award: no anchor.
const NEED_AWARD = 750; // One-time need-based award: no anchor.
const FOUNDATION_AWARD = 1500; // One-time EMS foundation award: no anchor.
const STUDY_ABROAD_CREDITS = 6; // Transfer credit from a short study term: no anchor.
const STUDY_ABROAD_COST = 1800; // Travel and program cost: no anchor.
const INTERNSHIP_PAY = 500; // Semester internship stipend: no anchor.
const CLASS_FATIGUE = 3; // Fatigue per class meeting: no anchor.
const CLASS_BURNOUT = 1; // Burnout per class meeting: no anchor.
const STUDY_FATIGUE = 8; // Fatigue from a focused study session: no anchor.
const CLUB_MOOD = 3; // Mood from attending a club meeting: no anchor.
const GPA_MAX = 4; // Standard 4.0 GPA scale: task brief.
const GPA_PASS = 2; // Minimum passing course GPA: no anchor.
const PROBATION_GPA = 2; // Academic probation threshold: no anchor.
const AID_LOSS_GPA = 1.5; // Financial aid suspension threshold: no anchor.
const CHEAT_DETECTION_CHANCE = 0.35; // Honor policy detection risk: no anchor.
const HONOR_FINE = 300; // Honor board penalty: no anchor.
const WEDDING_DEFAULT_BUDGET = 5000; // Wedding budget baseline: no anchor.
const CHILD_COST = 2500; // Delivery and initial supplies: no anchor.
const CHILDCARE_WEEKLY = 250; // Weekly childcare expense: no anchor.
const CHILD_LEAVE_DAYS = 28; // Family leave length in the compressed calendar: no anchor.
const EMERGENCY_COST = 1200; // Family emergency travel and care: no anchor.
const INHERITANCE_AMOUNT = 600; // Four weeks of rent: a windfall that does not end the money game.
const ILLNESS_COST = 3000; // Serious illness or injury out-of-pocket cost: no anchor.
const ILLNESS_SHIFT_DAYS = 14; // Time away from scheduled shifts: no anchor.
const MOVE_COST = 1800; // Relocation deposit and moving costs: no anchor.
const RELOCATION_MOOD = -4; // Stress from moving: no anchor.
const CAREER_CHANGE_MOOD = 4; // Relief from choosing a better fit: no anchor.
const GOAL_REWARD = 250; // Reward for a completed objective: no anchor.
const GOAL_REGRET_MOOD = -5; // Mood after abandoning an objective: no anchor.
const GOAL_TERM_DAYS = 28; // One season in the campaign calendar: life.js.
const GOAL_LONG_DAYS = 5 * DAYS_PER_YEAR; // Five campaign years: task brief.
const HONOR_BOARD_DAYS = 14; // Honor board review period: no anchor.
const STUDY_ABROAD_GPA = 2.5; // Study abroad eligibility: no anchor.
const FAMILY_EMERGENCY_CHANCE = 0.5; // An even chance for a difficult family call: no anchor.
const INHERITANCE_CHANCE = 0.2; // Chance of receiving an inheritance: no anchor.
const ILLNESS_CHANCE = 0.1; // Chance of a serious illness or injury event: no anchor.
const EMS_RELATED_MAJORS = ["health_sciences", "emergency_management", "nursing_prep"]; // EMS-aligned degrees: task brief.
const MAJORS = {
  health_sciences: { name: "Health sciences", degree: "bachelor", ems: true }, // EMS-aligned major: task brief.
  emergency_management: { name: "Emergency management", degree: "bachelor", ems: true }, // EMS-aligned major: task brief.
  nursing_prep: { name: "Nursing preparation", degree: "bachelor", ems: true }, // EMS-aligned major: task brief.
  business: { name: "Business", degree: "bachelor", ems: false }, // Unrelated major: task brief.
  art: { name: "Art", degree: "bachelor", ems: false }, // Unrelated major: task brief.
  criminal_justice: { name: "Criminal justice", degree: "bachelor", ems: false }, // Unrelated major: task brief.
  undeclared: { name: "Undeclared", degree: "bachelor", ems: false }, // Undeclared path: task brief.
};
const MAJOR_COURSES = {
  health_sciences: ["anatomy", "public_health", "clinical_practice"],
  emergency_management: ["incident_command", "disaster_planning", "public_health"],
  nursing_prep: ["anatomy", "chemistry", "clinical_practice"],
  business: ["accounting", "management", "communications"],
  art: ["drawing", "art_history", "studio"],
  criminal_justice: ["criminology", "ethics", "communications"],
  undeclared: ["communications", "college_success", "elective"],
}; // Course sequences are authored for this pack: no anchor.
const COURSE_NAMES = {
  anatomy: "Human anatomy", public_health: "Public health", clinical_practice: "Clinical practice",
  incident_command: "Incident command", disaster_planning: "Disaster planning", chemistry: "Chemistry",
  accounting: "Accounting", management: "Management", communications: "Communications",
  drawing: "Drawing studio", art_history: "Art history", studio: "Studio practice",
  criminology: "Criminology", ethics: "Ethics", college_success: "College success", elective: "Open elective",
}; // Course names: no anchor.
const COURSE_CREDITS = 4; // Standard course credit value: no anchor.
export const PATH_OPTIONS = {
  university: "University", community: "Community college", vocational: "Vocational program", workforce: "Straight to work",
}; // Existing life.js paths plus the requested vocational program.
const LOCATIONS = {
  studyHall: { name: "Northwood student center", hours: [7, 23], blurb: "A quiet table, a vending machine, and a long list of deadlines." }, // Hours: no anchor.
};
const GEO = {
  studyHall: { x: 0.3, y: 0.8, district: "campus" }, // New location coordinates: relative town-map placement, no anchor.
};
const FULL_TIME_JOBS = ["edTech", "ift", "ems911", "medic911", "callTaker"]; // Jobs with full-time schedules in life.js.
const PROMOTIONS = {
  fleetPorter: { next: "edTech", title: "ED technician" },
  edTech: { next: "ift", title: "IFT EMT" },
  ift: { next: "ems911", title: "911 EMT" },
  ems911: { next: "medic911", title: "Paramedic" },
}; // Career progression follows the job ladder in life.js.
const GOAL_METRICS = ["money", "knowledge", "calls", "credits", "fitness"]; // Tracked by this pack.

function dayOf(g) {
  return g?.life?.day ?? 1; // life.js starts on day 1.
}

function hourOf(g) {
  return g?.life?.hour ?? 0; // Midnight fallback for old saves.
}

function initialEducation() {
  return {
    path: null, major: "undeclared", credits: 0, gpa: GPA_MAX, terms: 0, courses: [],
    scholarships: [], clubs: [], internship: false, studyAbroad: false, capstone: false,
    graduated: false, probation: false, aidLost: false, tuitionHold: false, expelled: false,
    honorBoardUntil: 0, goals: { short: null, long: null }, retirement: null, milestones: [],
    seen: {}, birthday: DEFAULT_BIRTHDAY, family: null, marriage: null, child: null,
    career: null, city: "Northwood", illnessUntil: 0, shiftMisses: 0, workStarted: {},
  };
}

export function educationOf(g) {
  return { ...initialEducation(), ...(g?.life?.education || {}) };
}

function log(g, text) {
  const life = g?.life || {};
  return {
    ...g,
    life: { ...life, log: [...(life.log || []), { day: dayOf(g), hour: hourOf(g), text }] },
  };
}

function update(g, change, text = null) {
  const life = g?.life || {};
  const education = educationOf(g);
  const nextEducation = typeof change === "function" ? change(education) : { ...education, ...change };
  let next = { ...g, life: { ...life, education: nextEducation } };
  if (text) next = log(next, text);
  return next;
}

function mark(g, key, text) {
  const education = educationOf(g);
  if (education.seen[key]) return { ...g, life: { ...(g.life || {}), education: { ...education } } };
  return update(g, { seen: { ...education.seen, [key]: true }, milestones: [...education.milestones, { day: dayOf(g), key }] }, text);
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function birthdayDay(birthday) {
  return birthday === 1 ? DAYS_PER_YEAR + 1 : birthday;
}

export function ageOn(day, birthday = DEFAULT_BIRTHDAY) {
  const firstBirthday = birthdayDay(birthday);
  return STARTING_AGE + (day < firstBirthday ? 0 : Math.floor((day - firstBirthday) / DAYS_PER_YEAR) + 1);
}

export function age(g) {
  return ageOn(dayOf(g), educationOf(g).birthday);
}

export function majorOf(g) {
  return educationOf(g).major;
}

function validPath(path) {
  return Object.hasOwn(PATH_OPTIONS, path);
}

export function chooseMajor(g, path, major = "undeclared") {
  if (!validPath(path) || !Object.hasOwn(MAJORS, major)) return { ...g, life: { ...(g.life || {}), education: educationOf(g) } };
  const ed = educationOf(g);
  const next = update(g, {
    ...ed, path, major, credits: 0, courses: [], graduated: false,
    tuitionHold: false, aidLost: false,
  }, `You chose ${PATH_OPTIONS[path].toLowerCase()} and ${MAJORS[major].name}.`);
  return { ...next, life: { ...next.life, path: path === "vocational" ? "workforce" : path } };
}

export function changeMajor(g, major) {
  const ed = educationOf(g);
  if (!Object.hasOwn(MAJORS, major) || major === ed.major || ed.graduated) return { ...g, life: { ...(g.life || {}), education: ed } };
  const lost = Math.min(ed.credits, CHANGE_MAJOR_CREDITS);
  return update(g, { ...ed, major, credits: ed.credits - lost, courses: [] },
    `You changed to ${MAJORS[major].name}. ${lost} credits did not transfer.`);
}

function courseList(g) {
  const ed = educationOf(g);
  const ids = MAJOR_COURSES[ed.major] || MAJOR_COURSES.undeclared;
  return ids.map((id) => ({ id, name: COURSE_NAMES[id], credits: COURSE_CREDITS, attendance: 0, score: null }));
}

function semesterTuition(path) {
  if (path === "community") return COMMUNITY_SEMESTER_TUITION;
  if (path === "vocational") return VOCATIONAL_SEMESTER_TUITION;
  return UNIVERSITY_SEMESTER_TUITION;
}

export function enrollSemester(g) {
  const ed = educationOf(g);
  if (!ed.path || ed.path === "workforce" || ed.graduated || ed.expelled || ed.tuitionHold || ed.courses.length) {
    return { ...g, life: { ...(g.life || {}), education: ed } };
  }
  const tuition = semesterTuition(ed.path);
  if ((g.money || 0) < tuition) return update(g, { ...ed, tuitionHold: true }, "A tuition hold blocked registration.");
  return update({ ...g, money: (g.money || 0) - tuition }, {
    ...ed, courses: courseList(g), terms: ed.terms + 1,
  }, `You enrolled in ${MAJORS[ed.major].name} courses for the semester.`);
}

export function attendCourse(g, courseId) {
  const ed = educationOf(g);
  if (!ed.courses.some((course) => course.id === courseId && course.score === null)) {
    return { ...g, life: { ...(g.life || {}), education: ed } };
  }
  const courses = ed.courses.map((course) => course.id === courseId
    ? { ...course, attendance: course.attendance + 1 } : course);
  return update({ ...g, fatigue: (g.fatigue || 0) + CLASS_FATIGUE,
    life: { ...(g.life || {}), burnout: Math.min(100, (g.life?.burnout || 0) + CLASS_BURNOUT) } },
    { ...ed, courses }, `You attended ${COURSE_NAMES[courseId]} class.`);
}

function courseGpa(g, course) {
  const knowledgeScore = clamp(((g.knowledge || 10) - 10) / 10, 0, 1) * 2; // Academic knowledge-to-grade mapping: no anchor.
  const attendanceScore = Math.min(1, course.attendance / 12) * 2; // Twelve meetings represent full attendance: no anchor.
  return Math.round((knowledgeScore + attendanceScore) * 100) / 100;
}

export function completeSemester(g) {
  const ed = educationOf(g);
  if (!ed.courses.length || ed.expelled) return { ...g, life: { ...(g.life || {}), education: ed } };
  const graded = ed.courses.map((course) => ({ ...course, score: courseGpa(g, course) }));
  const totalCredits = graded.filter((course) => course.score >= GPA_PASS)
    .reduce((sum, course) => sum + course.credits, 0);
  const allCredits = graded.reduce((sum, course) => sum + course.credits, 0);
  const previousPoints = ed.gpa * ed.credits;
  const termPoints = graded.reduce((sum, course) => sum + course.score * course.credits, 0);
  const gpa = allCredits + ed.credits === 0 ? GPA_MAX :
    Math.round(((previousPoints + termPoints) / (ed.credits + allCredits)) * 100) / 100;
  const passed = graded.filter((course) => course.score >= GPA_PASS).length;
  const failed = graded.length - passed;
  const credits = ed.credits + totalCredits;
  let next = update(g, {
    ...ed, courses: [], credits, gpa, probation: gpa < PROBATION_GPA,
    aidLost: gpa < AID_LOSS_GPA || ed.aidLost,
  }, `${passed} courses passed. Term GPA: ${gpa.toFixed(2)}.`);
  if (failed) next = log(next, `You failed ${failed} course${failed === 1 ? "" : "s"}.`);
  const nextEd = educationOf(next);
  if (nextEd.probation) next = log(next, "Academic probation: your standing puts your aid and future enrollment at risk.");
  if (nextEd.aidLost && !ed.aidLost) next = log(next, "Financial aid was suspended after your GPA fell too low.");
  return next;
}

export function graduate(g) {
  const ed = educationOf(g);
  const required = ed.path === "community" ? ASSOCIATES_CREDITS :
    ed.path === "vocational" ? VOCATIONAL_CREDITS : BACHELORS_CREDITS;
  if (ed.credits < required || ed.gpa < GPA_PASS || ed.expelled || (ed.path === "university" && !ed.capstone)) {
    return { ...g, life: { ...(g.life || {}), education: ed } };
  }
  return mark(update(g, { ...ed, graduated: true }, `You graduated with ${MAJORS[ed.major].name} credits.`),
    "graduation", "Graduation day. The diploma feels heavier than the folder.");
}

export function applyScholarship(g, type) {
  const ed = educationOf(g);
  const requirements = {
    merit: ed.gpa >= MERIT_GPA,
    need: (g.money || 0) <= NEED_AID_MAX_MONEY,
    emsFoundation: ed.gpa >= FOUNDATION_GPA && EMS_RELATED_MAJORS.includes(ed.major),
  };
  if (!Object.hasOwn(requirements, type) || !requirements[type] || ed.scholarships.includes(type)) {
    return { ...g, life: { ...(g.life || {}), education: ed } };
  }
  const amount = type === "merit" ? MERIT_AWARD : type === "need" ? NEED_AWARD : FOUNDATION_AWARD;
  return update({ ...g, money: (g.money || 0) + amount },
    { ...ed, scholarships: [...ed.scholarships, type] }, `${type} scholarship awarded: $${amount}.`);
}

export function studyAbroad(g) {
  const ed = educationOf(g);
  if (ed.studyAbroad || ed.credits < STUDY_ABROAD_CREDITS * 2 || ed.gpa < STUDY_ABROAD_GPA || (g.money || 0) < STUDY_ABROAD_COST) {
    return { ...g, life: { ...(g.life || {}), education: ed } };
  }
  return update({ ...g, money: g.money - STUDY_ABROAD_COST, life: { ...(g.life || {}), mood: (g.life?.mood ?? 60) + 8 } },
    { ...ed, studyAbroad: true, credits: ed.credits + STUDY_ABROAD_CREDITS },
    "A short study abroad term added transfer credits and a wider view of public health.");
}

export function joinClub(g, club) {
  const ed = educationOf(g);
  if (!["ems", "premed"].includes(club) || ed.clubs.includes(club) || !["university", "community"].includes(ed.path)) {
    return { ...g, life: { ...(g.life || {}), education: ed } };
  }
  return update(g, { ...ed, clubs: [...ed.clubs, club] }, `You joined the ${club === "ems" ? "EMS" : "pre-med"} club.`);
}

export function attendClub(g, club) {
  const ed = educationOf(g);
  if (!ed.clubs.includes(club)) return { ...g, life: { ...(g.life || {}), education: ed } };
  const next = update({ ...g, life: { ...(g.life || {}), mood: (g.life?.mood ?? 60) + CLUB_MOOD } },
    { ...ed, clubs: [...ed.clubs] }, `You spent the evening with the ${club === "ems" ? "EMS" : "pre-med"} club.`);
  return next;
}

export function takeInternship(g) {
  const ed = educationOf(g);
  if (ed.internship || ed.credits < TERM_CREDITS || !EMS_RELATED_MAJORS.includes(ed.major)) {
    return { ...g, life: { ...(g.life || {}), education: ed } };
  }
  return update({ ...g, money: (g.money || 0) + INTERNSHIP_PAY, knowledge: (g.knowledge || 10) + 1 },
    { ...ed, internship: true }, "Your EMS internship paid modestly and taught you how care moves between agencies.");
}

export function completeCapstone(g) {
  const ed = educationOf(g);
  if (ed.capstone || !EMS_RELATED_MAJORS.includes(ed.major) || ed.credits < BACHELORS_CREDITS - TERM_CREDITS) {
    return { ...g, life: { ...(g.life || {}), education: ed } };
  }
  return update(g, { ...ed, capstone: true }, "You completed a capstone on handoff gaps after rural emergency calls.");
}

export function dropClass(g, courseId) {
  const ed = educationOf(g);
  const courses = ed.courses.filter((course) => course.id !== courseId);
  if (courses.length === ed.courses.length) return { ...g, life: { ...(g.life || {}), education: ed } };
  return update(g, { ...ed, courses, tuitionHold: true }, "You dropped a class. A late withdrawal stays on your record.");
}

export function cheatOnExam(g, rng = Math.random) {
  const ed = educationOf(g);
  if (ed.expelled || ed.honorBoardUntil > dayOf(g)) return { ...g, life: { ...(g.life || {}), education: ed } };
  if (rng() < CHEAT_DETECTION_CHANCE) {
    return update(g, { ...ed, expelled: true, honorBoardUntil: dayOf(g) + HONOR_BOARD_DAYS },
      "The proctor flagged your exam. The honor board opened an expulsion review.");
  }
  return update({ ...g, knowledge: (g.knowledge || 10) - 1 },
    { ...ed, honorBoardUntil: dayOf(g) + HONOR_BOARD_DAYS }, "You cheated and got away with it. The risk is still there.");
}

export function resolveHonorBoard(g, upheld = true) {
  const ed = educationOf(g);
  if (!ed.expelled || ed.honorBoardUntil > dayOf(g)) return { ...g, life: { ...(g.life || {}), education: ed } };
  if (!upheld) return update(g, { ...ed, expelled: false }, "The honor board dismissed the case. You remain enrolled.");
  return update({ ...g, money: (g.money || 0) - HONOR_FINE },
    { ...ed, expelled: true, path: "workforce", courses: [], aidLost: true },
    "The honor board upheld the finding. You were expelled and lost financial aid.");
}

export function dropOut(g) {
  const ed = educationOf(g);
  if (!ed.path || ed.path === "workforce") return { ...g, life: { ...(g.life || {}), education: ed } };
  return update(g, { ...ed, path: "workforce", courses: [], tuitionHold: false },
    "You withdrew from school. Returning later is still possible.");
}

export function returnToSchool(g, path = "community") {
  const ed = educationOf(g);
  if (ed.path !== "workforce" || !validPath(path) || path === "workforce" || ed.expelled) {
    return { ...g, life: { ...(g.life || {}), education: ed } };
  }
  return update(g, { ...ed, path, tuitionHold: false, aidLost: ed.aidLost },
    "You re-enrolled. The credits you earned before leaving still count.");
}

export function payTuitionHold(g) {
  const ed = educationOf(g);
  const fee = semesterTuition(ed.path);
  if (!ed.tuitionHold || (g.money || 0) < fee) return { ...g, life: { ...(g.life || {}), education: ed } };
  return update({ ...g, money: g.money - fee }, { ...ed, tuitionHold: false }, "You cleared the tuition hold.");
}

export function setGoal(g, horizon, metric, target) {
  const ed = educationOf(g);
  if (!["short", "long"].includes(horizon) || !GOAL_METRICS.includes(metric) ||
      !Number.isFinite(target) || target <= 0) return { ...g, life: { ...(g.life || {}), education: ed } };
  const duration = horizon === "short" ? GOAL_TERM_DAYS : GOAL_LONG_DAYS;
  const goal = { metric, target, start: metricValue(g, metric), due: dayOf(g) + duration, resolved: false };
  return update(g, { ...ed, goals: { ...ed.goals, [horizon]: goal } },
    `You set a ${horizon === "short" ? "this season" : "five year"} goal: ${metric} to ${target}.`);
}

function metricValue(g, metric) {
  if (metric === "money") return g.money || 0;
  if (metric === "knowledge") return g.knowledge || 0;
  if (metric === "calls") return g.life?.callsRun || 0;
  if (metric === "credits") return educationOf(g).credits;
  return g.fitness || 0;
}

export function goalProgress(g, horizon) {
  const goal = educationOf(g).goals?.[horizon];
  if (!goal) return null;
  return Math.max(0, metricValue(g, goal.metric) - goal.start);
}

function evaluateGoals(g) {
  let next = g;
  for (const horizon of ["short", "long"]) {
    const ed = educationOf(next);
    const goal = ed.goals?.[horizon];
    if (!goal || goal.resolved) continue;
    const progress = goalProgress(next, horizon);
    if (progress >= goal.target) {
      next = update({ ...next, money: (next.money || 0) + GOAL_REWARD },
        { ...ed, goals: { ...ed.goals, [horizon]: { ...goal, resolved: true } } },
        `You reached your ${horizon === "short" ? "season" : "five year"} goal. The progress mattered more than the number.`);
    } else if (dayOf(next) > goal.due) {
      next = update({ ...next, life: { ...(next.life || {}), mood: (next.life?.mood ?? 60) + GOAL_REGRET_MOOD } },
        { ...ed, goals: { ...ed.goals, [horizon]: { ...goal, resolved: true } } },
        `Your ${horizon === "short" ? "season" : "five year"} goal passed unfinished. You decide what to carry forward.`);
    }
  }
  return next;
}

export function setRetirementContribution(g, percent) {
  const ed = educationOf(g);
  if (!ed.retirement || !Number.isFinite(percent) || percent < 0 || percent > 15) {
    return { ...g, life: { ...(g.life || {}), education: ed } };
  }
  return update(g, { ...ed, retirement: { ...ed.retirement, contribution: percent } },
    `You set your retirement contribution to ${percent} percent.`);
}

export function projectedRetirement(g) {
  const account = educationOf(g).retirement;
  if (!account) return 0;
  const years = Math.max(0, AGE_65 - age(g));
  const annualDeposit = account.salary * (account.contribution / 100 + EMPLOYER_MATCH);
  return Math.round(account.balance * (1 + RETIREMENT_RETURN) ** years +
    annualDeposit * (((1 + RETIREMENT_RETURN) ** years - 1) / RETIREMENT_RETURN));
}

function startRetirement(g, jobId) {
  const ed = educationOf(g);
  if (ed.retirement || !FULL_TIME_JOBS.includes(jobId)) return { ...g, life: { ...(g.life || {}), education: ed } };
  const hourlyPay = jobId === "medic911" ? 34 : jobId === "ems911" ? 23 :
    jobId === "ift" ? 19 : jobId === "callTaker" ? 19 : 21; // Hourly wages match life.js JOBS.
  return update(g, { ...ed, retirement: { balance: 0, salary: hourlyPay * FULL_TIME_HOURS, contribution: 3, started: dayOf(g) } },
    "Your first full-time job enrolled you in a retirement plan with a 3 percent employer match.");
}

function annualRetirement(g) {
  const ed = educationOf(g);
  if (!ed.retirement || (dayOf(g) - 1) % DAYS_PER_YEAR !== 0) return { ...g, life: { ...(g.life || {}), education: ed } };
  const account = ed.retirement;
  const contribution = account.salary * (account.contribution / 100 + EMPLOYER_MATCH);
  const balance = Math.round((account.balance + contribution) * (1 + RETIREMENT_RETURN) * 100) / 100;
  return update(g, { ...ed, retirement: { ...account, balance } },
    `Your retirement account grew to $${balance.toFixed(2)} after contributions and market growth.`);
}

export function marry(g, budget = WEDDING_DEFAULT_BUDGET) {
  const ed = educationOf(g);
  const dating = Object.values(g.relationships || {}).some((relationship) => relationship.dating);
  if (age(g) < AGE_OF_MAJORITY || ed.marriage || !dating ||
      !Number.isFinite(budget) || budget < 0 || (g.money || 0) < budget) {
    return { ...g, life: { ...(g.life || {}), education: ed } };
  }
  return update({ ...g, money: g.money - budget, life: { ...(g.life || {}), mood: (g.life?.mood ?? 60) + 10 } },
    { ...ed, marriage: { day: dayOf(g), budget } }, `You planned a wedding for $${budget} and got married.`);
}

export function haveChild(g) {
  const ed = educationOf(g);
  if (!ed.marriage || ed.child || (g.money || 0) < CHILD_COST) return { ...g, life: { ...(g.life || {}), education: ed } };
  return update({ ...g, money: g.money - CHILD_COST, fatigue: (g.fatigue || 0) + 20,
    life: { ...(g.life || {}), mood: (g.life?.mood ?? 60) + 5 } },
  { ...ed, child: { born: dayOf(g), leaveUntil: dayOf(g) + CHILD_LEAVE_DAYS, weeklyCost: CHILDCARE_WEEKLY } },
  "Your child arrived. The first weeks are a blur of leave forms, bottles, and broken sleep.");
}

export function changeCareer(g, career) {
  const ed = educationOf(g);
  if (typeof career !== "string" || !career.trim() || ed.career === career) return { ...g, life: { ...(g.life || {}), education: ed } };
  return update({ ...g, life: { ...(g.life || {}), mood: (g.life?.mood ?? 60) + CAREER_CHANGE_MOOD } },
    { ...ed, career }, `You started moving toward ${career}. Leaving a familiar role is harder than expected.`);
}

export function relocate(g, city) {
  const ed = educationOf(g);
  if (!["Riverside", "Eastside", "Lakewood"].includes(city) || city === ed.city || (g.money || 0) < MOVE_COST) {
    return { ...g, life: { ...(g.life || {}), education: ed } };
  }
  return update({ ...g, money: g.money - MOVE_COST, life: { ...(g.life || {}), mood: (g.life?.mood ?? 60) + RELOCATION_MOOD } },
    { ...ed, city }, `You moved to ${city}. The deposit took most of your savings.`);
}

export function familyEmergency(g, rng = Math.random) {
  const ed = educationOf(g);
  if (ed.family) return { ...g, life: { ...(g.life || {}), education: ed } };
  if (rng() < FAMILY_EMERGENCY_CHANCE) {
    return update({ ...g, money: (g.money || 0) - EMERGENCY_COST,
      life: { ...(g.life || {}), mood: (g.life?.mood ?? 60) - 12 } },
    { ...ed, family: { day: dayOf(g), cost: EMERGENCY_COST }, shiftMisses: ed.shiftMisses + 1 },
    "A family emergency pulled you home. The trip cost money and a shift, but you were there.");
  }
  return { ...g, life: { ...(g.life || {}), education: { ...ed } } };
}

export function inheritance(g, rng = Math.random) {
  const ed = educationOf(g);
  if (ed.seen.inheritance || rng() >= INHERITANCE_CHANCE) return { ...g, life: { ...(g.life || {}), education: { ...ed } } };
  return update({ ...g, money: (g.money || 0) + INHERITANCE_AMOUNT },
    { ...ed, seen: { ...ed.seen, inheritance: true } },
    "A relative left you a modest inheritance. The money helps, but the phone call lingers.");
}

export function seriousIllnessOrInjury(g, rng = Math.random) {
  const ed = educationOf(g);
  if (ed.illnessUntil > dayOf(g) || rng() >= ILLNESS_CHANCE) {
    return { ...g, life: { ...(g.life || {}), education: { ...ed } } };
  } // Chance: no anchor.
  return update({ ...g, money: (g.money || 0) - ILLNESS_COST, fatigue: (g.fatigue || 0) + 20 },
    { ...ed, illnessUntil: dayOf(g) + ILLNESS_SHIFT_DAYS, shiftMisses: ed.shiftMisses + ILLNESS_SHIFT_DAYS },
    "A serious illness or injury took you off the schedule. Bills arrived before you felt ready.");
}

function birthdayHook(g) {
  const ed = educationOf(g);
  const previousAge = ageOn(dayOf(g) - 1, ed.birthday);
  const currentAge = ageOn(dayOf(g), ed.birthday);
  let next = g;
  if (currentAge > previousAge && [AGE_19, ALCOHOL_AGE, AGE_25].includes(currentAge)) {
    next = mark(next, `birthday_${currentAge}`, `You turned ${currentAge}. The years are starting to feel like yours.`);
  }
  if (currentAge >= FIRST_APARTMENT_AGE) next = mark(next, "first_apartment", "You signed the lease on your first apartment.");
  if (currentAge >= FIRST_CAR_AGE && !educationOf(next).seen.first_car && g.life?.transport?.car) {
    next = mark(next, "first_car", "Your first car is parked outside. The insurance bill is real.");
  }
  return next;
}

function promotionHook(g) {
  const ed = educationOf(g);
  const jobs = g.life?.jobs || [];
  for (const jobId of jobs) {
    const promotion = PROMOTIONS[jobId];
    const experience = g.life?.career?.[jobId] || 0;
    if (promotion && experience >= PROMOTION_EXPERIENCE && !ed.seen[`promotion_${jobId}`]) {
      return mark({ ...g, reputation: (g.reputation || 0) + 2, confidence: (g.confidence || 10) + 1 },
        `promotion_${jobId}`, `Your supervisor recommended you for ${promotion.title}. The next step is yours to earn.`);
    }
  }
  return g;
}

function anniversaryHook(g) {
  const jobs = g.life?.jobs || [];
  const workStarted = educationOf(g).workStarted || {};
  for (const jobId of jobs) {
    const firstWorked = workStarted[jobId];
    if (firstWorked && dayOf(g) - firstWorked >= DAYS_PER_YEAR && !educationOf(g).seen[`anniversary_${jobId}`]) {
      return mark(g, `anniversary_${jobId}`, `One year on the job. The people and the routine have changed you.`);
    }
  }
  return g;
}

function childCosts(g) {
  const ed = educationOf(g);
  const child = ed.child;
  if (!child || dayOf(g) <= child.leaveUntil || (dayOf(g) - child.leaveUntil) % 7 !== 0) {
    return { ...g, life: { ...(g.life || {}), education: ed } };
  }
  return update({ ...g, money: (g.money || 0) - child.weeklyCost,
    fatigue: (g.fatigue || 0) + 5,
    life: { ...(g.life || {}), mood: (g.life?.mood ?? 60) - 2 } },
  { ...ed, child: { ...child } }, `Childcare cost $${child.weeklyCost}. You got less sleep than you planned.`);
}

function openWeek(g) {
  if (dayOf(g) < FALL_START_DAY || dayOf(g) >= FALL_START_DAY + 7) return g;
  const week = dayOf(g) - FALL_START_DAY;
  const keys = ["fall_move_in", "fall_orientation", "fall_job_hunt"];
  const lines = [
    "Move-in day. The dorm hallway smells like cardboard and somebody's burnt toast.",
    "Orientation week: maps, forms, and other people pretending they are not nervous.",
    "You start looking for a first job. Rent and books both want an answer.",
  ];
  // No job-hunt line for a student who already has work.
  if (keys[week] === "fall_job_hunt" && g.life?.jobs?.length) return g;
  return mark(g, keys[week], lines[week]);
}

function age65Summary(g) {
  if (age(g) < AGE_65 || educationOf(g).seen.retirement_summary) return g;
  const amount = projectedRetirement(g);
  return mark(g, "retirement_summary", `At 65, your retirement account is projected near $${amount}. It is a forecast, not a promise.`);
}

function dayHook(g, rng) {
  let next = openWeek(g);
  next = birthdayHook(next);
  next = anniversaryHook(next);
  next = annualRetirement(next);
  next = evaluateGoals(next);
  next = age65Summary(next);
  if (dayOf(next) % 28 === 0) next = seriousIllnessOrInjury(next, rng);
  return next;
}

function weekHook(g, rng) {
  let next = inheritance(g, rng);
  next = familyEmergency(next, rng);
  next = childCosts(next);
  return evaluateGoals(next);
}

function hourHook(g) {
  const ed = educationOf(g);
  if (ed.illnessUntil < dayOf(g)) return { ...g, life: { ...(g.life || {}), education: { ...ed } } };
  return { ...g, life: { ...(g.life || {}), education: { ...ed } } };
}

function shiftDoneHook(g, jobId) {
  const ed = educationOf(g);
  const nextWithStart = ed.workStarted[jobId] ? g : update(g, {
    ...ed, workStarted: { ...ed.workStarted, [jobId]: dayOf(g) },
  });
  let next = startRetirement(nextWithStart, jobId);
  next = promotionHook(next);
  return anniversaryHook(next);
}

function callDoneHook(g, info) {
  const ed = educationOf(g);
  if (!info?.correct) return { ...g, life: { ...(g.life || {}), education: { ...ed } } };
  return update({ ...g, reputation: (g.reputation || 0) + 1 },
    { ...ed, credits: ed.credits }, "A careful call added a little weight to your recommendation.");
}

export function chooseObjective(g, horizon, metric, target) {
  return setGoal(g, horizon, metric, target);
}

export function status(g) {
  const ed = educationOf(g);
  const chips = [];
  if (ed.path && ed.path !== "workforce") chips.push({ label: `${MAJORS[ed.major]?.name || "Undeclared"} · ${ed.gpa.toFixed(2)} GPA`, tone: ed.probation ? "bad" : "good" });
  if (ed.tuitionHold) chips.push({ label: "Tuition hold", tone: "bad" });
  if (ed.aidLost) chips.push({ label: "Financial aid suspended", tone: "bad" });
  if (ed.terms) chips.push({ label: `Term ${ed.terms}`, tone: "good" });
  if (ed.milestones.length) chips.push({ label: `${ed.milestones.length} milestones`, tone: "good" });
  if (ed.retirement) chips.push({ label: `401k $${Math.round(ed.retirement.balance)} since day ${ed.retirement.started}`, tone: "good" });
  if (ed.child) chips.push({ label: `Parent since day ${ed.child.born}, leave through day ${ed.child.leaveUntil}, childcare $${ed.child.weeklyCost} weekly`, tone: "warn" });
  if (ed.marriage) chips.push({ label: `Married since day ${ed.marriage.day}, wedding budget $${ed.marriage.budget}`, tone: "good" });
  if (ed.family) chips.push({ label: `Family emergency on day ${ed.family.day}, $${ed.family.cost}`, tone: "warn" });
  if (ed.shiftMisses) chips.push({ label: `${ed.shiftMisses} shifts missed to life events`, tone: "warn" });
  if (ed.illnessUntil >= dayOf(g)) chips.push({ label: `Recovery through day ${ed.illnessUntil}`, tone: "warn" });
  if (ed.career) chips.push({ label: `Career change: ${ed.career}`, tone: "warn" });
  if (ed.studyAbroad) chips.push({ label: "Study abroad complete", tone: "good" });
  return chips;
}

export const ACTIVITIES = [
  { id: "edu_enroll", at: ["home", "studyHall", "college"], name: "Register for a semester", hours: 1, // Appointment duration: no anchor.
    block: (g) => educationOf(g).path === "workforce" ? "Choose a school path first" : null, run: (g) => enrollSemester(g),
    desc: "Compare the tuition bill with the schedule you can actually carry." },
  { id: "edu_class", at: ["home", "studyHall", "college", "lecture"], name: "Attend a semester class", hours: 3, // Weekly class meeting duration: no anchor.
    block: (g) => educationOf(g).courses.some((course) => course.score === null) ? null : "No active semester classes",
    run: (g) => {
      const course = educationOf(g).courses.filter((entry) => entry.score === null)
        .reduce((least, entry) => !least || entry.attendance < least.attendance ? entry : least, null);
      return course ? attendCourse(g, course.id) : { ...g, life: { ...(g.life || {}), education: educationOf(g) } };
    },
    desc: "A scheduled class takes a real block of the week and adds fatigue." },
  { id: "edu_study", at: ["home", "studyHall", "library"], name: "Study for class", hours: 2, // Study block duration: no anchor.
    effects: { knowledge: 1, fatigue: STUDY_FATIGUE, burnout: 1 }, // Stat and burnout effects: no anchor.
    run: (g) => update(g, { ...educationOf(g) }, "You worked through the notes and case studies."),
    desc: "A focused study block for the classes competing with your shifts." },
  { id: "edu_club", at: ["studyHall", "college"], name: "Attend a student club", hours: 2, // Meeting duration: no anchor.
    run: (g) => attendClub(g, educationOf(g).clubs[0]), desc: "Meet other students who are figuring out the same balance." },
  { id: "edu_internship", at: ["hospital", "college"], name: "Complete an EMS internship shift", hours: 4, // Internship shift duration: no anchor.
    block: (g) => educationOf(g).internship ? "Internship already completed" : null,
    run: (g) => takeInternship(g), desc: "See how training and practical work meet on a busy floor." },
  { id: "edu_capstone", at: ["library", "studyHall"], name: "Work on your capstone", hours: 3, // Capstone work session: no anchor.
    block: (g) => educationOf(g).capstone ? "Capstone already complete" : null,
    run: (g) => completeCapstone(g), desc: "Write about the handoff failures that never fit neatly into a textbook." },
];

export const EVENTS = [
  E({ id: "education_scholarship", t: "A scholarship application", at: ["home", "library"], once: true,
    w: (g) => educationOf(g).gpa >= FOUNDATION_GPA && EMS_RELATED_MAJORS.includes(majorOf(g)),
    l: ["An EMS foundation scholarship is taking applications. The essay asks what good care looks like after the ambulance leaves."],
    ch: [{ x: "Apply", e: { ambition: 0.5, mood: 2 } }, { x: "Leave it for another night", e: { mood: -1 } }] }), // Choice effects: no anchor.
  E({ id: "education_study_abroad", t: "A term overseas", at: "college", once: true,
    w: (g) => educationOf(g).credits >= STUDY_ABROAD_CREDITS * 2 && educationOf(g).gpa >= STUDY_ABROAD_GPA,
    l: ["A partner school has a short public health term abroad. It costs more than your old car and might change how you see the work."],
    ch: [{ x: "Look into the funding", e: { ambition: 0.5 } }, { x: "Stay close to home", e: { mood: 1 } }] }), // Choice effects: no anchor.
  E({ id: "education_honor_board", t: "Honor board notice", at: "college", once: true,
    w: (g) => educationOf(g).expelled && educationOf(g).honorBoardUntil <= dayOf(g),
    l: ["The honor board has reviewed the exam report. The panel asks whether pressure excuses a choice."],
    ch: [{ x: "Accept the finding", e: { mood: -6, reputation: -2 } }, { x: "Ask for an appeal", e: { confidence: 0.5 } }] }), // Choice effects: no anchor.
  E({ id: "education_family", t: "A call from home", at: "any", c: 0.1, once: true, // Story chance: no anchor.
    w: (g) => !educationOf(g).family && dayOf(g) > FALL_START_DAY + 20,
    l: ["A family member calls from the hospital waiting room. Nobody knows yet how long this will take."],
    ch: [{ x: "Go home", e: { money: -EMERGENCY_COST, mood: -8 } }, { x: "Stay on shift", e: { burnout: 2 } }] }), // Choice effects: no anchor.
];

export const hooks = {
  hour: (g) => hourHook(g),
  day: (g, rng = Math.random) => dayHook(g, rng),
  week: (g, rng = Math.random) => weekHook(g, rng),
  callDone: (g, info) => callDoneHook(g, info),
  shiftDone: (g, jobId) => shiftDoneHook(g, jobId),
};

export {
  FALL_START_DAY, LOCATIONS, GEO, MAJORS, MAJOR_COURSES, COURSE_NAMES, EMPLOYER_MATCH,
  BACHELORS_CREDITS, ASSOCIATES_CREDITS, VOCATIONAL_CREDITS, WEDDING_DEFAULT_BUDGET,
  CHILDCARE_WEEKLY, ILLNESS_SHIFT_DAYS, AGE_19, ALCOHOL_AGE, AGE_25, AGE_65,
  AGE_OF_MAJORITY, GOAL_REWARD, GOAL_REGRET_MOOD, GOAL_TERM_DAYS, GOAL_LONG_DAYS,
  MERIT_GPA, FOUNDATION_GPA, MERIT_AWARD, NEED_AWARD, FOUNDATION_AWARD,
  STUDY_ABROAD_CREDITS, STUDY_ABROAD_COST, INTERNSHIP_PAY, CLASS_FATIGUE, CLASS_BURNOUT,
  STUDY_FATIGUE, GPA_PASS, PROBATION_GPA, AID_LOSS_GPA, CHEAT_DETECTION_CHANCE,
  HONOR_FINE, HONOR_BOARD_DAYS, CHILD_COST, CHILD_LEAVE_DAYS, EMERGENCY_COST,
  INHERITANCE_AMOUNT, ILLNESS_COST, MOVE_COST, FULL_TIME_HOURS, PROMOTION_EXPERIENCE,
};

export default {
  id: "education", locations: LOCATIONS, geo: GEO, activities: ACTIVITIES, jobs: {}, events: EVENTS,
  hooks, status,
};
