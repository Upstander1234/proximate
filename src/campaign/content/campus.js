// Campus life content pack for Zero-To-Hero.
// State lives under g.life.campus.
// American English, no em or en dashes in player-facing text.

import { E } from "../events/dsl.js";
import { bac, useSubstance as takeSubstance, drugTest, testConsequence, randomTestDue } from "../conduct.js";

const CAMPUS_ID = "campus";

// Course catalog: at least 30 courses with credits, difficulty, prerequisites, days, hours, professor traits
export const COURSE_CATALOG = [
  { id: "bio101", name: "General Biology I", credits: 4, difficulty: 2, prereqs: [], days: [0, 2], start: 9, hours: 1.5, prof: "demanding" },
  { id: "bio102", name: "General Biology II", credits: 4, difficulty: 3, prereqs: ["bio101"], days: [0, 2], start: 9, hours: 1.5, prof: "demanding" },
  { id: "chem101", name: "General Chemistry I", credits: 4, difficulty: 3, prereqs: [], days: [1, 3], start: 10, hours: 1.5, prof: "strict" },
  { id: "chem102", name: "General Chemistry II", credits: 4, difficulty: 3, prereqs: ["chem101"], days: [1, 3], start: 10, hours: 1.5, prof: "strict" },
  { id: "chem201", name: "Organic Chemistry I", credits: 4, difficulty: 4, prereqs: ["chem102"], days: [0, 2], start: 13, hours: 1.5, prof: "brutal" },
  { id: "chem202", name: "Organic Chemistry II", credits: 4, difficulty: 4, prereqs: ["chem201"], days: [0, 2], start: 13, hours: 1.5, prof: "brutal" },
  { id: "anat101", name: "Human Anatomy", credits: 4, difficulty: 3, prereqs: ["bio101"], days: [1, 3], start: 13, hours: 2, prof: "demanding" },
  { id: "phys201", name: "Human Physiology", credits: 4, difficulty: 3, prereqs: ["anat101"], days: [1, 3], start: 13, hours: 2, prof: "fair" },
  { id: "math101", name: "College Algebra", credits: 3, difficulty: 2, prereqs: [], days: [0, 2, 4], start: 8, hours: 1, prof: "patient" },
  { id: "math102", name: "Calculus I", credits: 4, difficulty: 3, prereqs: ["math101"], days: [0, 2, 4], start: 8, hours: 1.5, prof: "demanding" },
  { id: "stat201", name: "Statistics for Health Sciences", credits: 3, difficulty: 2, prereqs: ["math101"], days: [1, 3], start: 15, hours: 1.5, prof: "clear" },
  { id: "psych101", name: "Introduction to Psychology", credits: 3, difficulty: 1, prereqs: [], days: [0, 2], start: 11, hours: 1.5, prof: "engaging" },
  { id: "psych201", name: "Abnormal Psychology", credits: 3, difficulty: 2, prereqs: ["psych101"], days: [1, 3], start: 11, hours: 1.5, prof: "fair" },
  { id: "soc101", name: "Introduction to Sociology", credits: 3, difficulty: 1, prereqs: [], days: [0, 2], start: 14, hours: 1.5, prof: "engaging" },
  { id: "eng101", name: "College Composition", credits: 3, difficulty: 1, prereqs: [], days: [1, 3], start: 9, hours: 1.5, prof: "patient" },
  { id: "eng201", name: "Technical Writing", credits: 3, difficulty: 2, prereqs: ["eng101"], days: [0, 2], start: 15, hours: 1.5, prof: "strict" },
  { id: "ems201", name: "EMS Systems and Operations", credits: 3, difficulty: 2, prereqs: [], days: [4], start: 13, hours: 3, prof: "experienced" },
  { id: "ems202", name: "Medical Terminology", credits: 2, difficulty: 1, prereqs: [], days: [4], start: 16, hours: 2, prof: "clear" },
  { id: "ems301", name: "Trauma Assessment", credits: 3, difficulty: 3, prereqs: ["ems201", "anat101"], days: [1], start: 13, hours: 3, prof: "demanding" },
  { id: "ems302", name: "Cardiac Emergencies", credits: 3, difficulty: 3, prereqs: ["ems201", "phys201"], days: [3], start: 13, hours: 3, prof: "experienced" },
  { id: "ems401", name: "Critical Care Transport", credits: 3, difficulty: 4, prereqs: ["ems301", "ems302"], days: [2], start: 13, hours: 3, prof: "brutal" },
  { id: "pharm201", name: "Pharmacology Basics", credits: 3, difficulty: 3, prereqs: ["chem101", "phys201"], days: [0, 2], start: 15, hours: 1.5, prof: "strict" },
  { id: "patho301", name: "Pathophysiology", credits: 3, difficulty: 4, prereqs: ["phys201", "pharm201"], days: [1, 3], start: 15, hours: 1.5, prof: "brutal" },
  { id: "ethics201", name: "Medical Ethics", credits: 3, difficulty: 2, prereqs: ["eng101"], days: [4], start: 10, hours: 3, prof: "fair" },
  { id: "pubh201", name: "Public Health Foundations", credits: 3, difficulty: 2, prereqs: [], days: [1, 3], start: 9, hours: 1.5, prof: "engaging" },
  { id: "nutrition201", name: "Nutrition for Health", credits: 3, difficulty: 2, prereqs: ["bio101"], days: [0, 2], start: 11, hours: 1.5, prof: "clear" },
  { id: "kines201", name: "Exercise Physiology", credits: 3, difficulty: 3, prereqs: ["phys201"], days: [1, 3], start: 11, hours: 1.5, prof: "demanding" },
  { id: "span101", name: "Elementary Spanish I", credits: 4, difficulty: 2, prereqs: [], days: [0, 2, 4], start: 10, hours: 1, prof: "patient" },
  { id: "span102", name: "Elementary Spanish II", credits: 4, difficulty: 2, prereqs: ["span101"], days: [0, 2, 4], start: 10, hours: 1, prof: "patient" },
  { id: "comm101", name: "Public Speaking", credits: 3, difficulty: 1, prereqs: [], days: [4], start: 9, hours: 3, prof: "engaging" },
  { id: "hist101", name: "World History to 1500", credits: 3, difficulty: 1, prereqs: [], days: [0, 2], start: 14, hours: 1.5, prof: "clear" },
  { id: "econ101", name: "Principles of Microeconomics", credits: 3, difficulty: 2, prereqs: ["math101"], days: [1, 3], start: 14, hours: 1.5, prof: "fair" },
];

// Professor traits used by courses
const PROF_TRAITS = {
  brutal: { attendanceStrict: true },
  clear: { attendanceStrict: false },
  demanding: { attendanceStrict: true },
  engaging: { attendanceStrict: false },
  experienced: { attendanceStrict: true },
  fair: { attendanceStrict: false },
  patient: { attendanceStrict: false },
  strict: { attendanceStrict: true },
};

// Districts: campus | downtown | riverside | eastside | industrial
export const geo = {
  lectureHallA: { x: 0.6, y: 0.4, district: "campus" },
  lectureHallB: { x: 0.8, y: 0.5, district: "campus" },
  scienceBuilding: { x: 0.5, y: 0.3, district: "campus" },
  studentUnion: { x: 0.7, y: 0.6, district: "campus" },
  adminBuilding: { x: 0.4, y: 0.2, district: "campus" },
  healthCenter: { x: 0.3, y: 0.5, district: "campus" },
  counselingCenter: { x: 0.3, y: 0.6, district: "campus" },
  financialAidOffice: { x: 0.4, y: 0.1, district: "campus" },
  dormNorth: { x: 0.2, y: 0.8, district: "campus" },
  dormSouth: { x: 1.0, y: 0.9, district: "campus" },
  greekRow: { x: 1.2, y: 0.7, district: "campus" },
  offCampusApartments: { x: 1.8, y: 0.0, district: "downtown" },
  campusBar: { x: 1.5, y: -0.1, district: "downtown" },
  tailgateLot: { x: -1.0, y: 2.0, district: "riverside" },
  fraternityHouse: { x: 1.2, y: 0.7, district: "campus" },
  sororityHouse: { x: 1.3, y: 0.8, district: "campus" },
  campusRec: { x: 0.9, y: 0.9, district: "campus" },
};

export const locations = {
  lectureHallA: {
    name: "Lecture Hall A",
    hours: [7, 22],
    blurb: "Large tiered seating. Intro courses and big exams live here.",
    access: (g) => g.life.path === "university" && g.life.school ? null : "University students only"
  },
  lectureHallB: {
    name: "Lecture Hall B",
    hours: [7, 22],
    blurb: "Medium lecture room. Upper-division seminars and review sessions.",
    access: (g) => g.life.path === "university" && g.life.school ? null : "University students only"
  },
  scienceBuilding: {
    name: "Science Building",
    hours: [7, 22],
    blurb: "Labs for biology, chemistry, and anatomy. Smells like formaldehyde and coffee.",
    access: (g) => g.life.path === "university" && g.life.school ? null : "University students only"
  },
  studentUnion: {
    name: "Student Union",
    hours: [7, 2],
    blurb: "Food court, lounge, club offices, and the campus mailroom.",
    access: (g) => g.life.path === "university" && g.life.school ? null : "University students only"
  },
  adminBuilding: {
    name: "Administration Building",
    hours: [8, 17],
    blurb: "Registrar, dean of students, and the bursar. Lines move slowly.",
    access: (g) => g.life.path === "university" && g.life.school ? null : "University students only"
  },
  healthCenter: {
    name: "Student Health Center",
    hours: [8, 20],
    blurb: "Walk-in clinic, STI testing, and basic urgent care. No trauma bay.",
    access: (g) => g.life.path === "university" && g.life.school ? null : "University students only"
  },
  counselingCenter: {
    name: "Campus Counseling Center",
    hours: [9, 17],
    blurb: "Free therapy sessions, crisis drop-in, and group workshops.",
    access: (g) => g.life.path === "university" && g.life.school ? null : "University students only"
  },
  financialAidOffice: {
    name: "Financial Aid Office",
    hours: [9, 16],
    blurb: "FAFSA help, loan counseling, and emergency grant applications.",
    access: (g) => g.life.path === "university" && g.life.school ? null : "University students only"
  },
  dormNorth: {
    name: "North Dormitory",
    hours: [0, 24],
    blurb: "Freshman heavy. Shared bathrooms, an RA on every floor, and thin walls.",
    access: (g) => g.life.path === "university" && g.life.school ? null : "University students only"
  },
  dormSouth: {
    name: "South Dormitory",
    hours: [0, 24],
    blurb: "Upperclassmen and transfers. Suite style with a common kitchen per floor.",
    access: (g) => g.life.path === "university" && g.life.school ? null : "University students only"
  },
  greekRow: {
    name: "Greek Row",
    hours: [0, 24],
    blurb: "Fraternity and sorority houses. Parties on weekends, philanthropy on weekdays.",
    access: (g) => g.life.path === "university" && g.life.school ? null : "University students only"
  },
  offCampusApartments: {
    name: "College Row Student Housing",
    hours: [0, 24],
    blurb: "Cheaper than dorms if you have roommates. No RA, no meal plan, longer commute.",
    access: (g) => g.life.path === "university" && g.life.school ? null : "University students only"
  },
  campusBar: {
    name: "The College Tap",
    hours: [16, 24],
    blurb: "Cheap pitchers, sticky floors, and a bouncer who checks IDs.",
    access: (g) => g.life.path === "university" && g.life.school ? null : "University students only"
  },
  tailgateLot: {
    name: "Tailgate Lot",
    hours: [10, 22],
    blurb: "Grills, coolers, and school spirit before home games. Open Saturdays in Fall.",
    access: (g) => g.life.path === "university" && g.life.school ? null : "University students only"
  },
  fraternityHouse: {
    name: "Fraternity House",
    hours: [0, 24],
    blurb: "Letters on the front, a basement bar, and a pledge class cleaning the kitchen.",
    access: (g) => g.life.path === "university" && g.life.school && g.life.campus?.greek?.house === "fraternity" ? null : "Fraternity members only"
  },
  sororityHouse: {
    name: "Sorority House",
    hours: [0, 24],
    blurb: "Letters on the front, a chapter room, and a strict quiet hours policy.",
    access: (g) => g.life.path === "university" && g.life.school && g.life.campus?.greek?.house === "sorority" ? null : "Sorority members only"
  },
  campusRec: {
    name: "Campus Recreation Center",
    hours: [6, 23],
    blurb: "Courts, pool, climbing wall, and intramural sign-ups.",
    access: (g) => g.life.path === "university" && g.life.school ? null : "University students only"
  },
};

// Course catalog: at least 30 courses with credits, difficulty, prerequisites, days, hours, professor traits


function campusState(g) {
  return g.life.campus || {
    schedule: [],
    waitlist: [],
    credits: 0,
    gpa: 0,
    qualityPoints: 0,
    creditsEarned: 0,
    termGpa: 0,
    termCredits: 0,
    termQualityPoints: 0,
    grades: {},
    attendance: {},
    studyGroups: {},
    officeHours: {},
    academicStanding: "good",
    deansList: false,
    registrationOpen: false,
    registrationWeek: 0,
    housing: "dormNorth",
    roommate: null,
    ra: null,
    mealPlan: true,
    greek: null,
    clubs: [],
    intramurals: [],
    studentGov: false,
    conductRecord: [],
    healthCenterVisits: 0,
    counselingVisits: 0,
    careerCenterVisits: 0,
    financialAidVisits: 0,
    internship: null,
    graduationAudit: {
      genEd: 30,
      major: 40,
      electives: 20,
      ems: 15,
      total: 105,
    },
    hangover: false,
    hangoverHours: 0,
    lastPartyDay: -1,
    partyType: null,
  };
}

function ensureCampus(g) {
  if (!g.life.campus) {
    return { ...g, life: { ...g.life, campus: campusState(g) } };
  }
  return g;
}

function say(g, text) {
  const life = { ...g.life, log: [...(g.life.log || []), { day: g.life.day, hour: g.life.hour, text }] };
  return { ...g, life };
}

function rngChoice(arr, rng) {
  return arr[Math.floor(rng() * arr.length)];
}

function courseKey(courseId, term) {
  return `${courseId}-${term}`;
}

function currentTerm(g) {
  return Math.floor((g.life.day - 1) / 28);
}

function prereqsMet(g, course) {
  const campus = g.life.campus || {};
  const grades = campus.grades || {};
  return course.prereqs.every(p => {
    const passed = Object.keys(grades).some(k => {
      if (!k.startsWith(p + "-")) return false;
      const grade = grades[k];
      return grade && grade.grade >= 1.0 && !grade.withdrawn;
    });
    return passed;
  });
}

function scheduleConflict(course, schedule) {
  return schedule.some(c => {
    const overlapDays = c.days.some(d => course.days.includes(d));
    if (!overlapDays) return false;
    return course.start < c.start + c.hours && c.start < course.start + course.hours;
  });
}

function createEnrollActivity(course) {
  const fee = course.fee || 0;
  return {
    id: `enroll_${course.id}`,
    at: ["adminBuilding", "studentUnion"],
    name: `Enroll: ${course.name}`,
    hours: 0.25,
    needs: { energy: 5 },
    effects: { fatigue: 0, mood: 1 },
    desc: `Enroll in ${course.name} (${course.credits} credits). ${course.prereqs.length ? `Prereqs: ${course.prereqs.join(", ")}.` : "No prerequisites."}`,
    block: (g) => {
      const campus = g.life.campus || {};
      const schedule = campus.schedule || [];
      if (!campus.registrationOpen) return "Registration is not open";
      const enrolled = schedule.some(c => c.id === course.id);
      if (enrolled) return "Already enrolled in this course";
      const grades = campus.grades || {};
      const alreadyPassed = Object.keys(grades).some(k => {
        if (!k.startsWith(course.id + "-")) return false;
        const grade = grades[k];
        return grade && grade.grade >= 1.0 && !grade.withdrawn;
      });
      if (alreadyPassed) return "Already passed this course";
      if (!prereqsMet(g, course)) {
        const missing = course.prereqs.find(p => {
          return !Object.keys(grades).some(k => k.startsWith(p + "-") && grades[k] && grades[k].grade >= 1.0 && !grades[k].withdrawn);
        });
        return missing ? `Needs ${COURSE_CATALOG.find(c => c.id === missing)?.name || missing}` : "Prerequisites not met";
      }
      if (scheduleConflict(course, schedule)) {
        const clash = schedule.find(c => scheduleConflict(course, [c]));
        return clash ? `Schedule conflict with ${clash.name}` : "Schedule conflict";
      }
      const totalCredits = schedule.reduce((sum, c) => sum + c.credits, 0);
      if (totalCredits + course.credits > 18) return "Credit cap exceeded (max 18 credits per term)";
      if (fee > 0 && (g.money || 0) < fee) return `Insufficient funds for course fee ($${fee})`;
      return null;
    },
    run: (g) => {
      let ng = ensureCampus(g);
      const campus = ng.life.campus;
      const courseEntry = { id: course.id, name: course.name, credits: course.credits, days: course.days, start: course.start, hours: course.hours, prof: course.prof, difficulty: course.difficulty, fee };
      const newSchedule = [...campus.schedule, courseEntry];
      ng = { ...ng, life: { ...ng.life, campus: { ...campus, schedule: newSchedule, credits: (campus.credits || 0) + course.credits } } };
      if (fee > 0) {
        ng = { ...ng, money: ng.money - fee };
      }
      ng = say(ng, `Enrolled in ${course.name} for ${course.credits} credits.`);
      return ng;
    },
  };
}

function createDropCourseActivity() {
  return {
    id: "dropCourse",
    at: ["adminBuilding", "studentUnion"],
    name: "Drop a course",
    hours: 0.25,
    needs: { energy: 5 },
    effects: { fatigue: 0, mood: -1 },
    desc: "Drop your most recent enrollment. After day 14 a W is recorded with no refund. Before day 14 the fee is refunded.",
    block: (g) => {
      const campus = g.life.campus || {};
      const schedule = campus.schedule || [];
      if (schedule.length === 0) return "No courses to drop";
      return null;
    },
    run: (g) => {
      let ng = ensureCampus(g);
      const campus = ng.life.campus;
      const term = currentTerm(ng);
      const dayOfTerm = (ng.life.day - 1) % 28;
      const dropped = campus.schedule[campus.schedule.length - 1];
      if (!dropped) return ng;
      const newSchedule = campus.schedule.slice(0, -1);
      const newCredits = Math.max(0, (campus.credits || 0) - dropped.credits);
      const key = courseKey(dropped.id, term);
      const fee = dropped.fee || 0;
      if (dayOfTerm > 14) {
        const newGrade = { grade: 0, withdrawn: true };
        ng = { ...ng, life: { ...ng.life, campus: { ...campus, schedule: newSchedule, credits: newCredits, grades: { ...campus.grades, [key]: newGrade } } } };
        ng = say(ng, `Dropped ${dropped.name}. Withdrawal (W) recorded on transcript. No refund.`);
      } else {
        ng = { ...ng, life: { ...ng.life, campus: { ...campus, schedule: newSchedule, credits: newCredits } } };
        if (fee > 0) {
          ng = { ...ng, money: ng.money + fee };
        }
        ng = say(ng, `Dropped ${dropped.name}. Fee refunded.`);
      }
      return ng;
    },
  };
}

// Activities
export const activities = [
  // === Registration ===
  createDropCourseActivity(),
  ...COURSE_CATALOG.map(createEnrollActivity),
  {
    id: "viewCatalog",
    at: ["adminBuilding", "studentUnion", "library", "dormNorth", "dormSouth"],
    name: "Browse course catalog",
    hours: 0.5,
    effects: { fatigue: 1, knowledge: 0.2 },
    desc: "Review courses, prerequisites, professors, and times.",
  },
  {
    id: "meetAdvisor",
    at: ["adminBuilding"],
    name: "Meet with academic advisor",
    hours: 1,
    needs: { energy: 15 },
    effects: { fatigue: 3, mood: 2, knowledge: 0.5 },
    cooldownDays: 14,
    desc: "Plan your degree path and check graduation requirements.",
    run: (g) => {
      let ng = ensureCampus(g);
      const audit = ng.life.campus.graduationAudit || { total: 0, genEd: 0, major: 0, electives: 0, ems: 0 };
      ng = say(ng, `Advisor review: ${audit.total} credits remaining (${audit.genEd} gen ed, ${audit.major} major, ${audit.electives} electives, ${audit.ems} EMS).`);
      return ng;
    },
  },
  // === Study Activities ===
  {
    id: "attendLecture",
    at: ["lectureHallA", "lectureHallB", "scienceBuilding"],
    name: "Attend lecture",
    hours: 1.5,
    needs: { energy: 20, satiety: 10 },
    effects: { fatigue: 5, mood: -1, knowledge: 1 },
    desc: "Show up, take notes, ask questions. Attendance affects grades.",
    block: (g) => {
      const campus = g.life.campus || {};
      const schedule = campus.schedule || [];
      const now = g.life.day;
      const hour = g.life.hour;
      const wd = (now - 1) % 7;
      const current = schedule.find(c => c.days.includes(wd) && hour >= c.start - 0.5 && hour <= c.start + 0.5);
      if (!current) return "No class at this time";
      return null;
    },
    run: (g) => {
      let ng = ensureCampus(g);
      const campus = ng.life.campus;
      const now = ng.life.day;
      const hour = ng.life.hour;
      const wd = (now - 1) % 7;
      const current = campus.schedule.find(c => c.days.includes(wd) && hour >= c.start - 0.5 && hour <= c.start + 0.5);
      if (!current) return ng;

      const key = courseKey(current.id, currentTerm(ng));
      const att = { ...(campus.attendance[key] || { attended: 0, total: 0 }), attended: (campus.attendance[key]?.attended || 0) + 1, total: (campus.attendance[key]?.total || 0) + 1 };

      const prof = PROF_TRAITS[current.prof] || PROF_TRAITS.fair;

      ng = say(ng, `Attended ${current.name}. ${prof.attendanceStrict ? "Professor took attendance." : ""}`);
      return { ...ng, life: { ...ng.life, campus: { ...campus, attendance: { ...campus.attendance, [key]: att } } } };
    },
  },
  {
    id: "studySolo",
    at: ["library", "dormNorth", "dormSouth", "studentUnion", "coffee"],
    name: "Study alone",
    hours: 2,
    needs: { energy: 15, satiety: 10 },
    effects: { fatigue: 6, mood: -2, knowledge: 1.5 },
    desc: "Review notes, read textbooks, do problem sets.",
    run: (g) => {
      let ng = ensureCampus(g);
      const campus = ng.life.campus;
      let bonus = 0;
      if (campus.schedule.length > 0) bonus = 0.3;
      return { ...ng, knowledge: ng.knowledge + bonus };
    },
  },
  {
    id: "joinStudyGroup",
    at: ["library", "studentUnion"],
    name: "Join study group",
    hours: 2,
    days: [1, 2, 3, 4],
    from: 18,
    needs: { energy: 15 },
    effects: { fatigue: 5, mood: 3, knowledge: 1, confidence: 0.5 },
    social: true,
    desc: "Weekly group for a specific course. Explaining concepts out loud helps.",
    block: (g) => {
      const campus = g.life.campus || {};
      if (campus.schedule.length === 0) return "Not enrolled in any courses";
      return null;
    },
    run: (g, rng) => {
      let ng = ensureCampus(g);
      const campus = ng.life.campus;
      const course = rngChoice(campus.schedule, rng);
      const key = courseKey(course.id, currentTerm(ng));
      ng = { ...ng, life: { ...ng.life, campus: { ...campus, studyGroups: { ...campus.studyGroups, [key]: true } } } };
      ng = say(ng, `Joined study group for ${course.name}.`);
      return ng;
    },
  },
  {
    id: "officeHours",
    at: ["scienceBuilding", "lectureHallA", "lectureHallB", "adminBuilding"],
    name: "Attend office hours",
    hours: 1,
    days: [0, 1, 2, 3, 4],
    from: 14,
    needs: { energy: 10 },
    effects: { fatigue: 3, mood: 1, knowledge: 1, confidence: 1 },
    desc: "Ask the professor directly. Builds rapport and clarifies hard topics.",
    block: (g) => {
      const campus = g.life.campus || {};
      if (campus.schedule.length === 0) return "Not enrolled in any courses";
      return null;
    },
    run: (g, rng) => {
      let ng = ensureCampus(g);
      const campus = ng.life.campus;
      const course = rngChoice(campus.schedule, rng);
      const key = courseKey(course.id, currentTerm(ng));
      const newCount = (campus.officeHours[key] || 0) + 1;
      ng = { ...ng, life: { ...ng.life, campus: { ...campus, officeHours: { ...campus.officeHours, [key]: newCount } } } };
      ng = say(ng, `Went to office hours for ${course.name}.`);
      return ng;
    },
  },
  {
    id: "cheatOnExam",
    at: ["lectureHallA", "lectureHallB", "scienceBuilding", "library"],
    name: "Cheat on an exam",
    hours: 0.5,
    needs: { energy: 5 },
    effects: { fatigue: 2, mood: -5 },
    desc: "Risk a conduct violation for a better grade. Not worth it.",
    block: (g) => {
      const campus = g.life.campus || {};
      const schedule = campus.schedule || [];
      const now = g.life.day;
      const hour = g.life.hour;
      const wd = (now - 1) % 7;
      const current = schedule.find(c => c.days.includes(wd) && hour >= c.start - 0.5 && hour <= c.start + 0.5);
      if (!current) return "No exam right now";
      return null;
    },
    run: (g, rng) => {
      let ng = ensureCampus(g);
      const campus = ng.life.campus;
      if (rng() < 0.3) {
        const newConductRecord = [...(campus.conductRecord || []), { day: ng.life.day, offense: "Academic dishonesty", sanction: "probation" }];
        ng = { ...ng, life: { ...ng.life, campus: { ...campus, conductRecord: newConductRecord, academicStanding: "probation" } }, reputation: Math.max(-100, (ng.reputation || 0) - 10) };
        ng = say(ng, "You were caught cheating. Academic probation imposed.");
      } else {
        ng = say(ng, "You got away with it this time. The guilt lingers.");
        ng = { ...ng, life: { ...ng.life, mood: Math.max(0, ng.life.mood - 5) } };
      }
      return ng;
    },
  },
  // === Housing ===
  {
    id: "moveCampusDorm",
    at: ["adminBuilding", "dormNorth", "dormSouth"],
    name: "Request dorm change",
    hours: 1,
    effects: { fatigue: 2, mood: 2, money: -50 },
    cooldownDays: 60,
    desc: "Switch dorms or request a roommate change. Fee applies.",
    run: (g) => {
      let ng = ensureCampus(g);
      const campus = ng.life.campus;
      const newDorm = campus.housing === "dormNorth" ? "dormSouth" : "dormNorth";
      ng = { ...ng, life: { ...ng.life, campus: { ...campus, housing: newDorm, roommate: null } } };
      ng = say(ng, `Moved to ${newDorm === "dormNorth" ? "North Dormitory" : "South Dormitory"}. New roommate assigned.`);
      return ng;
    },
  },
  {
    id: "moveOffCampus",
    at: ["adminBuilding", "offCampusApartments"],
    name: "Move off campus",
    hours: 2,
    effects: { fatigue: 5, money: -500, mood: 5 },
    cooldownDays: 180,
    desc: "Sign a lease, find roommates, and give up the meal plan. Rent is due monthly.",
    run: (g) => {
      let ng = ensureCampus(g);
      const campus = ng.life.campus;
      ng = { ...ng, life: { ...ng.life, campus: { ...campus, housing: "offCampusApartments", mealPlan: false } } };
      ng = say(ng, "Signed a lease off campus. No more dining hall swipes. Rent is due the first of every month.");
      return ng;
    },
  },
  {
    id: "buyGroceries",
    at: ["grocery", "offCampusApartments"],
    name: "Buy groceries for the week",
    hours: 1,
    effects: { money: -60, mood: 2 },
    desc: "Cheaper than the meal plan if you cook. Requires a kitchen.",
    block: (g) => {
      const campus = g.life.campus || {};
      if (campus.mealPlan) return "You have a meal plan";
      return null;
    },
  },

  // === Campus Services ===
  {
    id: "visitHealthCenter",
    at: ["healthCenter"],
    name: "Visit student health center",
    hours: 1.5,
    needs: { energy: 10, satiety: 10 },
    effects: { fatigue: 3, mood: 3, money: -20 },
    desc: "Walk-in for illness, injury, STI testing, or a physical.",
    run: (g) => {
      let ng = ensureCampus(g);
      const campus = ng.life.campus;
      ng = { ...ng, life: { ...ng.life, campus: { ...campus, healthCenterVisits: (campus.healthCenterVisits || 0) + 1 } } };
      ng = say(ng, "Health center visit done. They gave you a note for class if you need one.");
      return ng;
    },
  },
  {
    id: "visitCounseling",
    at: ["counselingCenter"],
    name: "Attend counseling session",
    hours: 1,
    needs: { energy: 10 },
    effects: { fatigue: 2, mood: 8, burnout: -5 },
    cooldownDays: 3,
    desc: "Individual therapy, crisis drop-in, or a workshop. Free for students.",
    run: (g) => {
      let ng = ensureCampus(g);
      const campus = ng.life.campus;
      ng = { ...ng, life: { ...ng.life, campus: { ...campus, counselingVisits: (campus.counselingVisits || 0) + 1 } } };
      ng = say(ng, "Counseling session helped. You feel lighter.");
      return ng;
    },
  },
  {
    id: "visitCareerCenter",
    at: ["careerCenter"],
    name: "Visit career center",
    hours: 1,
    needs: { energy: 10 },
    effects: { fatigue: 2, knowledge: 0.5, confidence: 1 },
    cooldownDays: 7,
    desc: "Resume review, mock interview, or internship search help.",
    run: (g, rng) => {
      let ng = ensureCampus(g);
      const campus = ng.life.campus;
      ng = { ...ng, life: { ...ng.life, campus: { ...campus, careerCenterVisits: (campus.careerCenterVisits || 0) + 1 } } };
      if (!campus.internship && rng() < 0.2) {
        ng = { ...ng, life: { ...ng.life, campus: { ...ng.life.campus, internship: { employer: "Northwood General EMS", hours: 10, paid: true, term: currentTerm(ng) } } } };
        ng = say(ng, "Career center helped you land a paid EMS internship at Northwood General.");
      } else {
        ng = say(ng, "Resume polished. Mock interview scheduled.");
      }
      return ng;
    },
  },
  {
    id: "visitFinancialAid",
    at: ["financialAidOffice"],
    name: "Visit financial aid office",
    hours: 1,
    needs: { energy: 10 },
    effects: { fatigue: 2, mood: 1 },
    cooldownDays: 30,
    desc: "FAFSA help, loan counseling, emergency grant applications.",
    run: (g, rng) => {
      let ng = ensureCampus(g);
      const campus = ng.life.campus;
      ng = { ...ng, life: { ...ng.life, campus: { ...campus, financialAidVisits: (campus.financialAidVisits || 0) + 1 } } };
      if (ng.money < 100 && rng() < 0.3) {
        ng = { ...ng, money: ng.money + 500 };
        ng = say(ng, "Emergency grant approved: 500 dollars deposited to your account.");
      } else {
        ng = say(ng, "FAFSA submitted. Loan counseling completed.");
      }
      return ng;
    },
  },
  // === Greek Life ===
  {
    id: "rushGreek",
    at: ["studentUnion", "greekRow", "fraternityHouse", "sororityHouse"],
    name: "Attend rush events",
    hours: 2,
    days: [0, 1, 2, 3, 4],
    from: 16,
    needs: { energy: 20, satiety: 15 },
    effects: { fatigue: 5, mood: 5, money: -20 },
    social: true,
    desc: "Rush week: meet chapters, attend info sessions, get a feel for Greek life.",
    block: (g) => {
      const campus = g.life.campus || {};
      if (campus.greek) return "Already in a chapter or pledging";
      const term = currentTerm(g);
      if (term % 4 !== 0) return "Rush only happens in Fall term";
      if ((g.life.day - 1) % 28 > 14) return "Rush week is over";
      return null;
    },
    run: (g, rng) => {
      let ng = ensureCampus(g);
      const campus = ng.life.campus;
      const chapters = ["Alpha Phi Omega", "Beta Theta Pi", "Gamma Sigma", "Delta Zeta", "Epsilon Chi"];
      const org = rngChoice(chapters, rng);
      const newGreek = { org, status: "rush", house: org.includes("Sorority") || org.includes("Zeta") || org.includes("Chi") ? "sorority" : "fraternity", duesPaid: false, standing: 50 };
      ng = { ...ng, life: { ...ng.life, campus: { ...campus, greek: newGreek } } };
      ng = say(ng, `Attended rush for ${org}. Bid day is coming up.`);
      return ng;
    },
  },
  {
    id: "acceptBid",
    at: ["studentUnion", "greekRow", "fraternityHouse", "sororityHouse"],
    name: "Accept a bid",
    hours: 0.5,
    needs: { energy: 10 },
    effects: { fatigue: 1, mood: 10, money: -300 },
    desc: "Accept your bid and begin pledging. Dues are due now.",
    block: (g) => {
      const campus = g.life.campus || {};
      if (!campus.greek || campus.greek.status !== "rush") return "No active bid to accept";
      return null;
    },
    run: (g) => {
      let ng = ensureCampus(g);
      const campus = ng.life.campus;
      const newGreek = { ...campus.greek, status: "pledge", duesPaid: true };
      const newHousing = campus.greek.house === "fraternity" ? "fraternityHouse" : "sororityHouse";
      ng = { ...ng, life: { ...ng.life, campus: { ...campus, greek: newGreek, housing: newHousing } } };
      ng = say(ng, `Accepted bid to ${campus.greek.org}. Pledging begins now. Dues paid: 300 dollars.`);
      return ng;
    },
  },
  {
    id: "payDues",
    at: ["fraternityHouse", "sororityHouse", "studentUnion"],
    name: "Pay chapter dues",
    hours: 0.25,
    effects: { money: -150, mood: 1 },
    cooldownDays: 90,
    desc: "Semester dues keep you in good standing.",
    block: (g) => {
      const campus = g.life.campus || {};
      if (!campus.greek || campus.greek.status !== "active") return "Not an active member";
      if (campus.greek.duesPaid) return "Dues already paid this term";
      return null;
    },
    run: (g) => {
      let ng = ensureCampus(g);
      const campus = ng.life.campus;
      const newGreek = { ...campus.greek, duesPaid: true };
      ng = { ...ng, life: { ...ng.life, campus: { ...campus, greek: newGreek } } };
      ng = say(ng, "Chapter dues paid. You are in good standing.");
      return ng;
    },
  },
  {
    id: "pledgeEvent",
    at: ["fraternityHouse", "sororityHouse"],
    name: "Attend pledge event",
    hours: 3,
    days: [1, 3, 5],
    from: 18,
    needs: { energy: 30, satiety: 20 },
    effects: { fatigue: 15, mood: -5, burnout: 3 },
    desc: "Mandatory pledge activities. Some are bonding, some cross lines.",
    block: (g) => {
      const campus = g.life.campus || {};
      if (!campus.greek || campus.greek.status !== "pledge") return "Not pledging";
      return null;
    },
    run: (g, rng) => {
      let ng = ensureCampus(g);
      if (rng() < 0.4) {
        ng = say(ng, "The pledge event involves forced drinking and humiliation. You can participate, refuse, or report it.");
        ng = { ...ng, life: { ...ng.life, campus: { ...ng.life.campus, pledgeHazing: { day: ng.life.day, type: "alcohol", severity: rng() < 0.5 ? "moderate" : "severe" } } } };
      } else {
        ng = say(ng, "Pledge event was a service project or study session. Tiring but worthwhile.");
      }
      return ng;
    },
  },
  {
    id: "initiate",
    at: ["fraternityHouse", "sororityHouse"],
    name: "Complete initiation",
    hours: 4,
    needs: { energy: 40, satiety: 30 },
    effects: { fatigue: 20, mood: 15, burnout: 5 },
    desc: "Finish pledging and become an active member. A long night.",
    block: (g) => {
      const campus = g.life.campus || {};
      if (!campus.greek || campus.greek.status !== "pledge") return "Not pledging";
      return null;
    },
    run: (g) => {
      let ng = ensureCampus(g);
      const campus = ng.life.campus;
      const newGreek = { ...campus.greek, status: "active", standing: 70 };
      ng = { ...ng, life: { ...ng.life, campus: { ...campus, greek: newGreek } } };
      ng = say(ng, `Initiated into ${campus.greek.org}. You are now an active member.`);
      return ng;
    },
  },
  {
    id: "reportHazing",
    at: ["adminBuilding", "counselingCenter", "healthCenter"],
    name: "Report hazing",
    hours: 1,
    needs: { energy: 10 },
    effects: { mood: -10, reputation: 5 },
    desc: "File a formal report. The chapter faces investigation. You may face retaliation.",
    block: (g) => {
      const campus = g.life.campus || {};
      if (!campus.greek || !campus.pledgeHazing) return "Nothing to report";
      return null;
    },
    run: (g, rng) => {
      let ng = ensureCampus(g);
      const campus = ng.life.campus;
      const hazing = campus.pledgeHazing;
      const newConductRecord = [...(campus.conductRecord || []), { day: ng.life.day, offense: `Reported hazing: ${hazing.type} (${hazing.severity})`, sanction: "investigation" }];
      if (rng() < 0.7) {
        const newGreek = { ...campus.greek, standing: Math.max(0, campus.greek.standing - 30) };
        ng = { ...ng, life: { ...ng.life, campus: { ...campus, conductRecord: newConductRecord, greek: newGreek, pledgeHazing: null } }, mood: Math.max(0, ng.mood - 15) };
        ng = say(ng, "Hazing reported. Chapter placed on probation. You face social backlash.");
      } else {
        ng = { ...ng, life: { ...ng.life, campus: { ...campus, conductRecord: newConductRecord, pledgeHazing: null } } };
        ng = say(ng, "Hazing reported. Investigation pending.");
      }
      return ng;
    },
  },
  {
    id: "greekPhilanthropy",
    at: ["studentUnion", "greekRow", "campusRec", "park"],
    name: "Participate in philanthropy",
    hours: 3,
    days: [5, 6],
    from: 10,
    needs: { energy: 20, satiety: 15 },
    effects: { fatigue: 8, mood: 8, burnout: -3, reputation: 2 },
    social: true,
    desc: "Fundraiser, service project, or awareness event. Good for the chapter and the community.",
    block: (g) => {
      const campus = g.life.campus || {};
      if (!campus.greek || campus.greek.status !== "active") return "Not an active member";
      return null;
    },
    run: (g) => {
      let ng = ensureCampus(g);
      const campus = ng.life.campus;
      const newGreek = { ...campus.greek, standing: Math.min(100, campus.greek.standing + 10) };
      ng = { ...ng, life: { ...ng.life, campus: { ...campus, greek: newGreek } } };
      ng = say(ng, "Philanthropy event successful. Chapter standing improved.");
      return ng;
    },
  },
  {
    id: "greekParty",
    at: ["fraternityHouse", "sororityHouse"],
    name: "Attend chapter party",
    hours: 3,
    days: [4, 5],
    from: 22,
    needs: { energy: 20, satiety: 15 },
    effects: { fatigue: 10, mood: 5, money: -10 },
    social: true,
    substance: "alcohol",
    desc: "Themed party at the house. Alcohol flows. Risk of conduct violations.",
    block: (g) => {
      const campus = g.life.campus || {};
      if (!campus.greek || campus.greek.status !== "active") return "Not an active member";
      return null;
    },
    run: (g, rng) => {
      let ng = ensureCampus(g);
      const drinks = 1 + Math.floor(rng() * 3);
      ng = takeSubstance(ng, "alcohol", { amount: drinks });
      const campus = ng.life.campus;
      ng = { ...ng, life: { ...ng.life, campus: { ...campus, hangover: true, hangoverHours: 12, lastPartyDay: ng.life.day, partyType: "greek" } } };
      ng = say(ng, `Chapter party. You had ${drinks} drinks. Tomorrow will hurt.`);
      return ng;
    },
  },
  // === Campus Parties ===
  {
    id: "dormParty",
    at: ["dormNorth", "dormSouth"],
    name: "Go to a dorm party",
    hours: 2,
    days: [4, 5],
    from: 22,
    needs: { energy: 15, satiety: 10 },
    effects: { fatigue: 8, mood: 5, money: -5 },
    social: true,
    substance: "alcohol",
    desc: "Loud music, cheap beer, and an RA who might show up.",
    block: (g) => {
      const campus = g.life.campus || {};
      if (campus.housing !== "dormNorth" && campus.housing !== "dormSouth") return "Not living in a dorm";
      return null;
    },
    run: (g, rng) => {
      let ng = ensureCampus(g);
      const drinks = 1 + Math.floor(rng() * 3);
      ng = takeSubstance(ng, "alcohol", { amount: drinks });
      const campus = ng.life.campus;
      if (rng() < 0.2) {
        const newConductRecord = [...(campus.conductRecord || []), { day: ng.life.day, offense: "Underage drinking in dorm", sanction: "warning" }];
        ng = { ...ng, life: { ...ng.life, campus: { ...campus, conductRecord: newConductRecord } }, mood: Math.max(0, ng.mood - 10) };
        ng = say(ng, "RA busted the party. Written warning for underage drinking.");
      } else {
        ng = { ...ng, life: { ...ng.life, campus: { ...campus, hangover: true, hangoverHours: 10, lastPartyDay: ng.life.day, partyType: "dorm" } } };
        ng = say(ng, `Dorm party. ${drinks} drinks. Hope the RA does not knock.`);
      }
      return ng;
    },
  },
  {
    id: "houseParty",
    at: ["offCampusApartments", "greekRow"],
    name: "Go to a house party",
    hours: 3,
    days: [4, 5],
    from: 22,
    needs: { energy: 20, satiety: 15 },
    effects: { fatigue: 10, mood: 6, money: -15 },
    social: true,
    substance: "alcohol",
    desc: "Off campus kegger. No RA, but campus police patrol the neighborhood.",
    block: (g) => {
      const campus = g.life.campus || {};
      if (campus.housing !== "offCampusApartments" && campus.housing !== "greekRow") return "Not living off campus or on Greek Row";
      return null;
    },
    run: (g, rng) => {
      let ng = ensureCampus(g);
      const drinks = 2 + Math.floor(rng() * 4);
      ng = takeSubstance(ng, "alcohol", { amount: drinks });
      const campus = ng.life.campus;
      if (rng() < 0.15) {
        const newConductRecord = [...(campus.conductRecord || []), { day: ng.life.day, offense: "Noise violation and underage drinking", sanction: "citation" }];
        ng = { ...ng, life: { ...ng.life, campus: { ...campus, conductRecord: newConductRecord } }, money: ng.money - 200, mood: Math.max(0, ng.mood - 15) };
        ng = say(ng, "Campus police shut it down. Citation: 200 dollar fine.");
      } else {
        ng = { ...ng, life: { ...ng.life, campus: { ...campus, hangover: true, hangoverHours: 12, lastPartyDay: ng.life.day, partyType: "house" } } };
        ng = say(ng, `House party. ${drinks} drinks. Good times.`);
      }
      return ng;
    },
  },
  {
    id: "tailgate",
    at: ["tailgateLot"],
    name: "Tailgate before the game",
    hours: 4,
    days: [5],
    from: 10,
    needs: { energy: 20, satiety: 10 },
    effects: { fatigue: 12, mood: 8, money: -20 },
    social: true,
    substance: "alcohol",
    desc: "Grill, drinks, school spirit. Starts early on game Saturdays.",
    block: (g) => {
      const season = Math.floor(((g.life.day - 1) % 112) / 28);
      if (season !== 0) return "Tailgates only in Fall";
      if ((g.life.day - 1) % 7 !== 5) return "Game day is Saturday";
      return null;
    },
    run: (g, rng) => {
      let ng = ensureCampus(g);
      const drinks = 2 + Math.floor(rng() * 3);
      ng = takeSubstance(ng, "alcohol", { amount: drinks });
      const campus = ng.life.campus;
      ng = { ...ng, life: { ...ng.life, campus: { ...campus, hangover: true, hangoverHours: 10, lastPartyDay: ng.life.day, partyType: "tailgate" } } };
      ng = say(ng, `Tailgate. ${drinks} drinks. Go team.`);
      return ng;
    },
  },
  {
    id: "formal",
    at: ["studentUnion", "campusRec", "offCampusApartments"],
    name: "Attend a formal",
    hours: 4,
    days: [5],
    from: 19,
    needs: { energy: 25, satiety: 20 },
    effects: { fatigue: 15, mood: 10, money: -50 },
    social: true,
    substance: "alcohol",
    desc: "Dress up, dance, open bar. Chapter formals, club formals, or campus wide.",
    run: (g, rng) => {
      let ng = ensureCampus(g);
      const drinks = 3 + Math.floor(rng() * 3);
      ng = takeSubstance(ng, "alcohol", { amount: drinks });
      const campus = ng.life.campus;
      ng = { ...ng, life: { ...ng.life, campus: { ...campus, hangover: true, hangoverHours: 14, lastPartyDay: ng.life.day, partyType: "formal" } } };
      ng = say(ng, `Formal event. ${drinks} drinks. You looked good.`);
      return ng;
    },
  },
  // === Clubs and Intramurals ===
  {
    id: "joinClub",
    at: ["studentUnion", "campusRec"],
    name: "Join a student club",
    hours: 1,
    effects: { fatigue: 2, mood: 3, money: -10 },
    desc: "EMS club, pre med society, outdoor adventure, gaming, or hundreds of others.",
    run: (g, rng) => {
      let ng = ensureCampus(g);
      const campus = ng.life.campus;
      const clubs = ["EMS Club", "Pre Med Society", "Outdoor Adventure", "Gaming Guild", "Dance Team", "Debate Society", "Volunteer Corps"];
      const club = rngChoice(clubs, rng);
      if (!(campus.clubs || []).includes(club)) {
        ng = { ...ng, life: { ...ng.life, campus: { ...campus, clubs: [...(campus.clubs || []), club] } } };
        ng = say(ng, `Joined ${club}. Meetings are weekly.`);
      } else {
        ng = say(ng, `Already in ${club}.`);
      }
      return ng;
    },
  },
  {
    id: "intramuralSports",
    at: ["campusRec", "park"],
    name: "Play intramural sports",
    hours: 2,
    days: [1, 3, 5],
    from: 18,
    needs: { energy: 30, satiety: 20 },
    effects: { fatigue: 12, satiety: -10, mood: 6, fitness: 1.5, stamina: 1 },
    social: true,
    desc: "Flag football, basketball, soccer, volleyball. Weekly games.",
    run: (g, rng) => {
      let ng = ensureCampus(g);
      const campus = ng.life.campus;
      const sports = ["Flag Football", "Basketball", "Soccer", "Volleyball", "Ultimate Frisbee"];
      const sport = rngChoice(sports, rng);
      if (!(campus.intramurals || []).includes(sport)) {
        ng = { ...ng, life: { ...ng.life, campus: { ...campus, intramurals: [...(campus.intramurals || []), sport] } } };
        ng = say(ng, `Signed up for intramural ${sport}. Games are weekly.`);
      } else {
        ng = say(ng, `Already playing ${sport}.`);
      }
      return ng;
    },
  },
  {
    id: "studentGovernment",
    at: ["studentUnion", "adminBuilding"],
    name: "Run for student government",
    hours: 2,
    effects: { fatigue: 5, mood: 2, confidence: 2, reputation: 3 },
    cooldownDays: 112,
    desc: "Campaign, debate, and serve. Builds leadership for your resume.",
    block: (g) => g.life.campus?.studentGov ? "Already holding office" : null,
    run: (g, rng) => {
      let ng = ensureCampus(g);
      if (rng() < 0.4) {
        const campus = ng.life.campus;
        ng = { ...ng, life: { ...ng.life, campus: { ...campus, studentGov: true } } };
        ng = say(ng, "Elected to student senate. Weekly meetings, real budget authority.");
      } else {
        ng = say(ng, "Lost the election. Good experience anyway.");
      }
      return ng;
    },
  },
];

// Events using E() from dsl.js
export const events = [
  E({
    id: "campus_alcohol_poisoning",
    t: "Alcohol Poisoning Emergency",
    at: "any",
    c: 0.02,
    once: false,
    w: (g) => {
      const campus = g.life.campus || {};
      return campus.lastPartyDay === g.life.day && campus.hangover && bac(g) > 0.25;
    },
    l: [
      "narr: You find someone unconscious at the party. They are not breathing normally. Their skin is cold and pale.",
      "narr: This is alcohol poisoning. They need EMS now.",
    ],
    ch: [
      { x: "Call 911 and stay with them", r: ["you: I am calling 911. Stay with me."], e: { mood: -5, burnout: 2 }, call: "od" },
      { x: "Get a sober friend to help move them", r: ["you: Help me get them to the car."], e: { mood: -10, burnout: 5 }, f: { leftUnattended: true } },
      { x: "Panic and leave", r: ["you: I... I cannot deal with this."], e: { mood: -20, burnout: 10 }, f: { fled: true } },
    ],
  }),

  E({
    id: "campus_sexual_consent_workshop",
    t: "Consent Workshop",
    at: "any",
    c: 0.05,
    once: true,
    w: (g) => g.life.day > 10 && g.life.day < 30 && g.life.path === "university",
    l: [
      "narr: A campus wide workshop on sexual consent and bystander intervention is happening at the student union.",
      "facilitator: Consent is freely given, reversible, informed, enthusiastic, and specific. It is not the absence of a no.",
    ],
    ch: [
      { x: "Attentively participate", r: ["you: This matters. I am listening."], e: { mood: 2, confidence: 1, knowledge: 0.5 } },
      { x: "Go but zone out", r: ["you: *checks phone*"], e: { mood: -1 } },
      { x: "Skip it", r: ["you: I have studying to do."], e: { mood: -2 } },
    ],
  }),

  E({
    id: "campus_campus_police_warning",
    t: "Campus Police Warning",
    at: "any",
    c: 0.03,
    once: false,
    w: (g) => {
      const campus = g.life.campus || {};
      return campus.conductRecord.some(r => r.day === g.life.day - 1 && (r.offense.includes("noise") || r.offense.includes("underage")));
    },
    l: [
      "officer: This is your second noise complaint this month. Next time it is a citation and a conduct hearing.",
      "officer: Keep it down. We do not want to see you again tonight.",
    ],
    ch: [
      { x: "Apologize and quiet down", r: ["you: Yes officer. Sorry officer."], e: { mood: -3 } },
      { x: "Argue", r: ["you: This is a college campus. People party."], e: { mood: -10 }, f: { escalated: true } },
    ],
  }),

  E({
    id: "campus_hazing_choice",
    t: "Pledge Hazing",
    at: "any",
    i: true,
    c: 0,
    once: false,
    w: (g) => {
      const campus = g.life.campus || {};
      return campus.greek?.status === "pledge" && campus.pledgeHazing;
    },
    l: [
      "narr: The active members line up shots. Drink or do the wall sit. They are watching.",
      "active: Come on, pledge. Everyone does it. It is tradition.",
    ],
    ch: [
      { x: "Drink the shots", r: ["you: *drinks*"], e: { mood: -5, burnout: 3 }, f: { hazingParticipated: true }, call: "od" },
      { x: "Refuse and walk out", r: ["you: I am not doing this."], e: { mood: -10, confidence: 2 }, f: { hazingRefused: true } },
      { x: "Report it later", r: ["you: *drinks* I will report this."], e: { mood: -8, burnout: 2 }, f: { hazingReported: true } },
    ],
  }),
  E({
    id: "campus_grade_posted",
    t: "Grades Posted",
    at: "any",
    c: 0.1,
    once: false,
    w: (g) => {
      const campus = g.life.campus || {};
      return g.life.day % 28 === 0 && campus.schedule.length > 0;
    },
    l: [
      "narr: Final grades for the term are posted. Your GPA updates.",
      "narr: You check each course. Some relief, some disappointment.",
    ],
    ch: [
      { x: "Check and move on", r: ["you: Okay. Next term."], e: { mood: 1 } },
      { x: "Obsess over every point", r: ["you: *refreshes page*"], e: { mood: -5, burnout: 2 } },
    ],
  }),

  E({
    id: "campus_academic_probation",
    t: "Academic Probation Notice",
    at: "any",
    i: true,
    c: 0,
    once: false,
    w: (g) => {
      const campus = g.life.campus || {};
      return campus.academicStanding === "probation" && !g.life.flags.probationNotified;
    },
    l: [
      "dean: Your cumulative GPA has fallen below 2.0. You are placed on academic probation.",
      "dean: You have one term to raise it. School linked programs will not accept you until you are off probation.",
    ],
    ch: [
      { x: "Accept and make a plan", r: ["you: I will fix this."], e: { mood: -5, ambition: 2 }, f: { probationPlan: true } },
      { x: "Appeal the decision", r: ["you: There were extenuating circumstances."], e: { mood: -2 }, f: { probationAppeal: true } },
    ],
  }),

  E({
    id: "campus_deans_list",
    t: "Dean List Notification",
    at: "any",
    c: 0,
    once: false,
    w: (g) => {
      const campus = g.life.campus || {};
      return campus.termGpa >= 3.5 && campus.termCredits >= 12 && !campus.deansList;
    },
    l: [
      "narr: Congratulations. You made the Dean List this term.",
      "narr: A certificate will be mailed. Scholarship committees notice.",
    ],
    ch: [
      { x: "Celebrate quietly", r: ["you: Hard work paid off."], e: { mood: 10, confidence: 2 } },
      { x: "Tell everyone", r: ["you: *posts on social media*"], e: { mood: 5, confidence: 1 } },
    ],
  }),

  E({
    id: "campus_internship_offer",
    t: "Internship Offer",
    at: "any",
    c: 0.02,
    once: false,
    w: (g) => {
      const campus = g.life.campus || {};
      return campus.careerCenterVisits > 0 && !campus.internship && (g.life.campus?.gpa || 0) >= 2.5;
    },
    l: [
      "recruiter: We would like to offer you a summer EMS internship. 20 hours a week, paid, with ride time.",
      "recruiter: It counts for academic credit if your advisor approves.",
    ],
    ch: [
      { x: "Accept", r: ["you: Yes. When do I start?"], e: { mood: 10, confidence: 2 }, f: { internshipAccepted: true } },
      { x: "Decline", r: ["you: I need to focus on classes."], e: { mood: -2 } },
    ],
  }),

  E({
    id: "campus_transfer_option",
    t: "Transfer Consideration",
    at: "any",
    c: 0.02,
    once: false,
    w: (g) => {
      const campus = g.life.campus || {};
      return campus.academicStanding === "probation" || (campus.gpa || 0) < 2.0;
    },
    l: [
      "narr: You see a flyer for the community college transfer program. Lower tuition, flexible schedule, guaranteed admission with a 2.5 GPA.",
      "narr: It would mean leaving campus life behind. But it might save your degree.",
    ],
    ch: [
      { x: "Apply to transfer", r: ["you: I need a fresh start."], e: { mood: 2, ambition: 1 }, f: { transferApplied: true } },
      { x: "Stay and fight", r: ["you: I came here to finish."], e: { mood: -2, ambition: 2 } },
    ],
  }),

  E({
    id: "campus_drop_out",
    t: "Withdrawal Consideration",
    at: "any",
    c: 0.01,
    once: false,
    w: (g) => {
      const campus = g.life.campus || {};
      return (campus.burnout || 0) >= 80 && (campus.gpa || 0) < 2.5;
    },
    l: [
      "narr: You are exhausted. Your grades are slipping. The debt is growing. A voice says: just stop.",
      "narr: You could withdraw today. No more tuition. No more classes. Just work.",
    ],
    ch: [
      { x: "Withdraw", r: ["you: I am done."], e: { mood: 5, ambition: -5 }, f: { withdrew: true } },
      { x: "Talk to a counselor first", r: ["you: I need help."], e: { mood: 2 }, call: "panicAttackHyperventilation" },
      { x: "Push through one more day", r: ["you: Not today."], e: { mood: -3, burnout: -2 } },
    ],
  }),

  E({
    id: "campus_roommate_conflict",
    t: "Roommate Conflict",
    at: "any",
    c: 0.03,
    once: false,
    w: (g) => {
      const campus = g.life.campus || {};
      return (campus.housing === "dormNorth" || campus.housing === "dormSouth") && g.life.day > 20;
    },
    l: [
      "roommate: Your alarm went off at 6 AM again. Some of us have 8 AM classes.",
      "you: I have clinicals. You knew that when we moved in.",
    ],
    ch: [
      { x: "Compromise", r: ["you: I will use headphones and vibrate only."], e: { mood: 2 } },
      { x: "Request a room change", r: ["you: I am done. I am moving."], e: { mood: -5, money: -50 }, f: { roomChangeRequested: true } },
      { x: "Escalate to RA", r: ["you: RA, we need mediation."], e: { mood: -2 } },
    ],
  }),

  E({
    id: "campus_ra_inspection",
    t: "RA Room Inspection",
    at: "any",
    c: 0.05,
    once: false,
    w: (g) => {
      const campus = g.life.campus || {};
      return (campus.housing === "dormNorth" || campus.housing === "dormSouth") && g.life.day % 14 === 0;
    },
    l: [
      "ra: Monthly health and safety inspection. Open up.",
      "ra: *looks around* No candles, no prohibited appliances. You are clear this month.",
    ],
    ch: [
      { x: "Relieved", r: ["you: Thanks."], e: { mood: 1 } },
      { x: "Had contraband hidden", r: ["you: *sweats*"], e: { mood: -5 }, f: { hadContraband: true } },
    ],
  }),
];

// Hooks: pure functions g -> g
export const hooks = {
  hour(g) {
    let ng = ensureCampus(g);
    const campus = ng.life.campus;

    if (campus.hangover && campus.hangoverHours > 0) {
      campus.hangoverHours -= 1;
      if (campus.hangoverHours <= 0) {
        campus.hangover = false;
        ng = say(ng, "Hangover finally lifted. You feel human again.");
      } else {
        ng = { ...ng, life: { ...ng.life, mood: Math.max(0, ng.life.mood - 1) } };
      }
    }

    return ng;
  },

  day(g, rng) {
    let ng = ensureCampus(g);
    const campus = ng.life.campus;

    const term = currentTerm(ng);
    const dayOfTerm = (ng.life.day - 1) % 28;
    if (dayOfTerm === 0 && term > 0) {
      const prevTerm = term - 1;
      const newGrades = { ...campus.grades };
      let earnedCredits = 0;
      for (const course of campus.schedule) {
        const key = courseKey(course.id, prevTerm);
        if (!newGrades[key] || !newGrades[key].withdrawn) {
          const att = campus.attendance[key] || { attended: 0, total: 0 };
          const studyGroup = campus.studyGroups[key] ? 0.1 : 0;
          const officeHours = campus.officeHours[key] || 0;
          const attendanceRatio = att.total > 0 ? att.attended / att.total : 1;
          const baseGrade = Math.min(4.0, attendanceRatio * 3.0 + studyGroup * 5 + officeHours * 0.2);
          const grade = Math.max(0, Math.round(baseGrade * 10) / 10);
          newGrades[key] = { grade, withdrawn: false };
          if (grade >= 1.0) earnedCredits += course.credits;
        }
      }
      const newCreditsEarned = (campus.creditsEarned || 0) + earnedCredits;
      const newAudit = { ...campus.graduationAudit, total: Math.max(0, (campus.graduationAudit?.total || 105) - earnedCredits) };
      ng = { ...ng, life: { ...ng.life, campus: { ...campus, grades: newGrades, schedule: [], credits: 0, attendance: {}, studyGroups: {}, officeHours: {}, creditsEarned: newCreditsEarned, graduationAudit: newAudit, registrationOpen: true, registrationWeek: term } } };
      ng = say(ng, `Term ${prevTerm + 1} complete. ${earnedCredits} credits earned. Registration opens for term ${term + 1}.`);
    } else if (dayOfTerm === 0) {
      ng = { ...ng, life: { ...ng.life, campus: { ...campus, registrationOpen: true, registrationWeek: term } } };
      ng = say(ng, "Registration opens today for next term. Meet with your advisor.");
    } else if (dayOfTerm === 7) {
      ng = { ...ng, life: { ...ng.life, campus: { ...campus, registrationOpen: false } } };
      ng = say(ng, "Registration closed. Late adds require instructor permission.");
    }

    if (campus.lastPartyDay === ng.life.day - 1 && campus.hangover) {
      ng = { ...ng, fatigue: Math.min(100, (ng.fatigue || 0) + 10), life: { ...ng.life, mood: Math.max(0, ng.life.mood - 5) } };
      ng = say(ng, "Woke up with a headache. Classes feel impossible today.");
    }

    if (campus.greek?.status === "active" || (campus.intramurals?.length || 0) > 0) {
      if (randomTestDue(ng, rng)) {
        const test = drugTest(ng, { employer: "University Athletics", kind: "random" }, rng);
        ng = test.g;
        if (test.positive.length > 0) {
          ng = testConsequence(ng, { employer: "University Athletics", kind: "random", positive: test.positive });
        }
      }
    }

    return ng;
  },

  week(g, rng) {
    let ng = ensureCampus(g);
    const campus = ng.life.campus;

    Object.keys(campus.studyGroups || {}).forEach(key => {
      if (campus.studyGroups[key]) {
        ng = { ...ng, knowledge: ng.knowledge + 0.2 };
      }
    });

    const officeHours = campus.officeHours || {};
    const newOfficeHours = { ...officeHours };
    Object.keys(officeHours).forEach(key => {
      const count = officeHours[key] || 0;
      if (count > 0) {
        ng = { ...ng, knowledge: ng.knowledge + 0.1 * count, confidence: ng.confidence + 0.05 * count };
        newOfficeHours[key] = 0;
      }
    });
    if (Object.keys(newOfficeHours).length !== Object.keys(officeHours).length || Object.keys(newOfficeHours).some(k => newOfficeHours[k] !== officeHours[k])) {
      ng = { ...ng, life: { ...ng.life, campus: { ...ng.life.campus, officeHours: newOfficeHours } } };
    }

    if (campus.greek?.status === "active") {
      if (rng() < 0.3) {
        const newGreek = { ...campus.greek, standing: Math.max(0, campus.greek.standing - 5) };
        ng = { ...ng, life: { ...ng.life, campus: { ...ng.life.campus, greek: newGreek } } };
      }
      if (!campus.greek.duesPaid && rng() < 0.5) {
        ng = say(ng, "Chapter treasurer texted: dues are late. Pay by Friday or lose voting rights.");
      }
    }

    if (campus.internship) {
      ng = say(ng, `Internship shift this week: ${campus.internship.hours} hours at ${campus.internship.employer}.`);
      if (campus.internship.paid) {
        ng = { ...ng, money: ng.money + campus.internship.hours * 15 };
      }
      ng = { ...ng, knowledge: ng.knowledge + 0.5, confidence: ng.confidence + 0.2 };
    }

    if (campus.credits > 15) {
      const extraBurnout = (campus.credits - 15) * 2;
      ng = { ...ng, life: { ...ng.life, burnout: Math.min(100, (ng.life.burnout || 0) + extraBurnout) } };
      if (extraBurnout > 0) {
        ng = say(ng, `Heavy course load (${campus.credits} credits) is wearing on you.`);
      }
    }

    return ng;
  },

  callDone(g, info) {
    let ng = ensureCampus(g);

    if (info.scen === "od" && info.correct) {
      ng = { ...ng, reputation: Math.min(100, (ng.reputation || 0) + 3) };
      ng = say(ng, "The paramedics thanked you for calling 911. That person is alive because of you.");
    }

    if (info.scen === "od" && info.source === "bystander" && g.life.flags?.fled) {
      const campus = ng.life.campus;
      const newConductRecord = [...(campus.conductRecord || []), { day: ng.life.day, offense: "Failed to render aid at party", sanction: "conduct hearing" }];
      ng = { ...ng, life: { ...ng.life, campus: { ...campus, conductRecord: newConductRecord } }, reputation: Math.max(-100, (ng.reputation || 0) - 10) };
      ng = say(ng, "Someone saw you leave. A conduct hearing is scheduled.");
    }

    return ng;
  },

  shiftDone(g) {
    let ng = ensureCampus(g);
    const campus = ng.life.campus;
    if (ng.life.path === "university" && campus.credits > 12) {
      ng = { ...ng, life: { ...ng.life, burnout: Math.min(100, (ng.life.burnout || 0) + 2) } };
    }
    return ng;
  },
};

// HUD status chips
export function status(g) {
  const campus = g.life?.campus;
  if (!campus) return [];

  const chips = [];

  if (campus.academicStanding === "probation") {
    chips.push({ label: "Academic Probation", tone: "bad" });
  } else if (campus.academicStanding === "suspension") {
    chips.push({ label: "Academic Suspension", tone: "bad" });
  }
  if (campus.deansList) {
    chips.push({ label: "Dean List", tone: "good" });
  }
  if ((campus.gpa || 0) >= 3.0) {
    chips.push({ label: `GPA ${(campus.gpa || 0).toFixed(2)}`, tone: "good" });
  } else if ((campus.gpa || 0) > 0) {
    chips.push({ label: `GPA ${(campus.gpa || 0).toFixed(2)}`, tone: "warn" });
  }

  if (campus.greek) {
    const statusMap = { rush: "Rushing", pledge: "Pledging", active: "Active", alum: "Alum" };
    chips.push({ label: `${campus.greek.org} (${statusMap[campus.greek.status]})`, tone: campus.greek.status === "active" ? "good" : "warn" });
  }

  if (campus.hangover) {
    chips.push({ label: "Hangover", tone: "bad" });
  }

  if (campus.internship) {
    chips.push({ label: `Intern: ${campus.internship.employer}`, tone: "good" });
  }

  const remaining = campus.graduationAudit?.total || 0;
  if (remaining > 0 && remaining <= 30) {
    chips.push({ label: `${remaining} credits to graduate`, tone: remaining <= 15 ? "good" : "warn" });
  }

  return chips;
}

export default {
  id: CAMPUS_ID,
  locations,
  geo,
  activities,
  events,
  hooks,
  status,
  jobs: {},
  panels: {},
};