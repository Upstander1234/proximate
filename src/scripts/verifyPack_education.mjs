import { isDeepStrictEqual } from "node:util";
import education, {
  ACTIVITIES, AGE_19, AGE_25, AGE_65, ALCOHOL_AGE, AID_LOSS_GPA, ASSOCIATES_CREDITS,
  BACHELORS_CREDITS, CHEAT_DETECTION_CHANCE, CHILD_COST, CHILD_LEAVE_DAYS, CHILDCARE_WEEKLY,
  CLASS_BURNOUT, CLASS_FATIGUE, COURSE_NAMES, EMPLOYER_MATCH, EVENTS, FALL_START_DAY,
  FOUNDATION_AWARD, FOUNDATION_GPA, GEO, GOAL_REWARD, HONOR_BOARD_DAYS, HONOR_FINE,
  ILLNESS_COST, ILLNESS_SHIFT_DAYS, INHERITANCE_AMOUNT, INTERNSHIP_PAY, LOCATIONS,
  MAJORS, MERIT_AWARD, MERIT_GPA, MOVE_COST, NEED_AWARD, PATH_OPTIONS, PROMOTION_EXPERIENCE, STUDY_ABROAD_COST,
  STUDY_ABROAD_CREDITS, VOCATIONAL_CREDITS, WEDDING_DEFAULT_BUDGET, age, ageOn,
  applyScholarship, attendClub, attendCourse, changeCareer, changeMajor, chooseMajor,
  completeCapstone, completeSemester, dropClass, dropOut, educationOf, enrollSemester,
  familyEmergency, goalProgress, graduate, haveChild, inheritance, joinClub, majorOf,
  marry, payTuitionHold, projectedRetirement, relocate, resolveHonorBoard, returnToSchool,
  seriousIllnessOrInjury, setGoal, setRetirementContribution, status, studyAbroad, takeInternship,
  cheatOnExam, hooks,
} from "../campaign/content/education.js";

let passed = 0;
let failed = 0;
const check = (condition, name) => {
  if (condition) passed += 1;
  else failed += 1;
  console.log(`${condition ? "PASS" : "FAIL"} ${name}`);
};
const base = (overrides = {}) => ({
  level: "layperson", fatigue: 10, money: 5000, reputation: 0, morale: 50,
  fitness: 10, knowledge: 20, confidence: 10, ambition: 10,
  life: { day: 1, hour: 7, location: "home", mood: 60, callsRun: 0, jobs: [], worked: {}, log: [] },
  ...overrides,
});
const seeded = (seed) => () => {
  let value = seed;
  value = (value * 48271) % 2147483647;
  return value / 2147483647;
};
const edState = (g, changes = {}) => ({
  ...g,
  life: { ...g.life, education: { ...educationOf(g), ...changes } },
});

// Item 1: the four starting routes, majors, and calendar age.
let g = chooseMajor(base(), "university", "health_sciences");
check(g.life.education.path === "university" && g.life.path === "university" && majorOf(g) === "health_sciences",
  "choose university and EMS major");
const invalidPath = chooseMajor(g, "not-a-path", "art");
check(invalidPath.life.education.path === "university" && majorOf(invalidPath) === "health_sciences", "reject invalid starting route");
check(chooseMajor(base(), "community", "business").life.path === "community" &&
  chooseMajor(base(), "vocational", "undeclared").life.education.path === "vocational" &&
  chooseMajor(base(), "workforce", "art").life.education.path === "workforce",
  "community, vocational, and work paths are selectable");
check(Object.keys(PATH_OPTIONS).length === 4, "opening route list offers four options");
check(FALL_START_DAY === 57 && ageOn(112, 1) === 18 && ageOn(113, 1) === 19 && ageOn(337, 1) === ALCOHOL_AGE,
  "Fall start and age milestones use the campaign calendar");
check(age({ life: { day: 337 } }) === ALCOHOL_AGE && ageOn(77, 77) === 19, "age uses save day and birthday");

// Item 2: semester course load, attendance, GPA, and switching costs.
g = chooseMajor(base(), "community", "nursing_prep");
const enrolled = enrollSemester(g);
check(enrolled.life.education.courses.length === 3 && enrolled.money < g.money, "semester enrolls courses and charges tuition");
check(enrollSemester({ ...g, money: 0 }).life.education.tuitionHold, "insufficient tuition creates a registration hold");
check(ACTIVITIES.find((activity) => activity.id === "edu_class")?.hours === 3 &&
  ACTIVITIES.find((activity) => activity.id === "edu_class")?.block(enrolled) === null,
  "active courses require recurring class time");
let attendance = enrolled;
for (const course of enrolled.life.education.courses) {
  for (let index = 0; index < 12; index += 1) attendance = attendCourse(attendance, course.id);
}
const graded = completeSemester(attendance);
check(graded.life.education.gpa > 3 && graded.life.education.credits > 0, "knowledge and attendance produce term GPA and credits");
check(attendance.fatigue === enrolled.fatigue + 36 * CLASS_FATIGUE &&
  attendance.life.burnout >= CLASS_BURNOUT, "course attendance adds fatigue and burnout");
const changed = changeMajor(edState(graded, { credits: 24 }), "business");
check(changed.life.education.credits === 24 - 6 && changed.life.education.major === "business", "major change loses nontransferable credits");
check(changeMajor(g, "nursing_prep").life.education.major === g.life.education.major, "choosing current major costs no credits");

// Item 3: financial aid, clubs, study abroad, internship, and capstone.
const meritStudent = edState(chooseMajor(base(), "university", "health_sciences"), { gpa: MERIT_GPA, credits: 24 });
const merit = applyScholarship(meritStudent, "merit");
check(merit.money === meritStudent.money + MERIT_AWARD && merit.life.education.scholarships.includes("merit"), "merit scholarship is awarded at its GPA threshold");
check(applyScholarship(edState(meritStudent, { gpa: 2 }), "merit").money === meritStudent.money, "merit scholarship rejects a low GPA");
check(applyScholarship({ ...meritStudent, money: 0 }, "need").money === NEED_AWARD, "need-based scholarship reaches a low-savings student");
check(applyScholarship(meritStudent, "emsFoundation").money === meritStudent.money + FOUNDATION_AWARD, "EMS foundation award requires an EMS major and GPA");
check(applyScholarship(edState(meritStudent, { gpa: FOUNDATION_GPA - 1 }), "emsFoundation").money === meritStudent.money,
  "EMS foundation award rejects a GPA below its threshold");
const abroad = studyAbroad({ ...meritStudent, money: STUDY_ABROAD_COST });
check(abroad.life.education.studyAbroad && abroad.life.education.credits === 24 + STUDY_ABROAD_CREDITS,
  "study abroad costs money and adds transfer credit");
check(!studyAbroad(edState(meritStudent, { credits: 0 })).life.education.studyAbroad, "study abroad blocks students without prerequisites");
const club = joinClub(meritStudent, "ems");
check(club.life.education.clubs.includes("ems") && attendClub(club, "ems").life.mood > club.life.mood,
  "student club membership and attendance change state");
check(!joinClub(chooseMajor(base(), "workforce"), "premed").life.education.clubs.length, "club membership requires school enrollment");
const intern = takeInternship(meritStudent);
check(intern.life.education.internship && intern.money === meritStudent.money + INTERNSHIP_PAY,
  "EMS internship pays and improves knowledge");
check(!takeInternship(chooseMajor(base(), "university", "business")).life.education.internship,
  "unrelated major cannot take the EMS internship");
const capstone = completeCapstone(edState(meritStudent, { credits: BACHELORS_CREDITS - 12 }));
check(capstone.life.education.capstone, "eligible EMS student completes a capstone");
check(!completeCapstone(edState(meritStudent, { credits: 0 })).life.education.capstone, "capstone blocks before senior credits");

// Item 4: academic consequences, misconduct, withdrawal, and returning.
const failedTerm = completeSemester({ ...edState(enrolled, { courses: enrolled.life.education.courses, gpa: 1 }), knowledge: 10 });
check(failedTerm.life.education.probation && failedTerm.life.education.aidLost && failedTerm.life.education.gpa <= AID_LOSS_GPA,
  "failed term triggers probation and aid loss");
const dropped = dropClass(enrolled, "anatomy");
check(dropped.life.education.tuitionHold && dropped.life.education.courses.length === 2, "dropping a class leaves a tuition hold");
check(dropClass(enrolled, "missing").life.education.courses.length === 3, "dropping an unknown class has no effect");
const detected = cheatOnExam(edState(enrolled), seeded(1));
const undetected = cheatOnExam(edState(enrolled), seeded(2147483646));
check(detected.life.education.expelled && detected.life.education.honorBoardUntil === 1 + HONOR_BOARD_DAYS,
  `cheating can be detected at the ${CHEAT_DETECTION_CHANCE} risk`);
check(!undetected.life.education.expelled && undetected.knowledge < enrolled.knowledge,
  "cheating can go undetected but still carries a consequence");
check(resolveHonorBoard(edState(detected, { honorBoardUntil: 1 }), true).money === detected.money - HONOR_FINE,
  "honor board upholds a case with a fine and expulsion");
check(!resolveHonorBoard(edState(detected, { honorBoardUntil: 1 }), false).life.education.expelled,
  "honor board can dismiss an exam case");
const withdrew = dropOut(enrolled);
check(withdrew.life.education.path === "workforce" && returnToSchool(withdrew, "community").life.education.path === "community",
  "student can drop out and return later");
check(payTuitionHold({ ...dropped, money: 0 }).life.education.tuitionHold, "tuition hold remains until it can be paid");
check(!payTuitionHold({ ...dropped, money: 3000 }).life.education.tuitionHold, "tuition payment clears the hold");

// Item 5: birthdays, graduation, promotions, anniversaries, apartment, and car.
const fall = hooks.day(base({ life: { day: FALL_START_DAY, hour: 7, log: [] } }), seeded(3));
check(fall.life.education.seen.fall_move_in && fall.life.log.length === 1, "move-in fires on Fall day one");
const outsideFall = hooks.day(base({ life: { day: FALL_START_DAY - 1, hour: 7, log: [] } }), seeded(3));
check(!outsideFall.life.education.seen.fall_move_in, "Fall opening does not fire before Fall");
const orientation = hooks.day(base({ life: { day: FALL_START_DAY + 1, hour: 7, log: [] } }), seeded(3));
check(orientation.life.education.seen.fall_orientation, "orientation fires on the opening week's second day");
const jobHunt = hooks.day(base({ life: { day: FALL_START_DAY + 2, hour: 7, log: [] } }), seeded(3));
check(jobHunt.life.education.seen.fall_job_hunt, "first job hunt fires on the opening week's third day");
const afterFallWeek = hooks.day(base({ life: { day: FALL_START_DAY + 7, hour: 7, log: [] } }), seeded(3));
check(!afterFallWeek.life.education.seen.fall_job_hunt, "opening events stop after the first week");
const birthday19 = hooks.day(base({ life: { day: 113, hour: 7, log: [] } }), seeded(4));
check(birthday19.life.education.seen[`birthday_${AGE_19}`] && !birthday19.life.education.seen[`birthday_${ALCOHOL_AGE}`],
  "19th birthday fires before the legal drinking age");
const birthday21 = hooks.day(base({ life: { day: 337, hour: 7, log: [] } }), seeded(4));
check(birthday21.life.education.seen[`birthday_${ALCOHOL_AGE}`] && !birthday21.life.education.seen[`birthday_${AGE_25}`],
  "21st birthday is the alcohol legality gate, before age 25");
const birthday25 = hooks.day(base({ life: { day: 785, hour: 7, log: [] } }), seeded(4));
check(birthday25.life.education.seen[`birthday_${AGE_25}`], "25th birthday fires on its calendar date");
const graduateState = graduate(edState(g, { credits: BACHELORS_CREDITS, capstone: true }));
check(graduateState.life.education.graduated && graduateState.life.milestones === undefined,
  "graduation milestone records in education without mutating unrelated state");
check(!graduate(edState(g, { credits: 0 })).life.education.graduated, "graduation requires earned credits");
const promoted = hooks.shiftDone(base({
  life: { day: 10, hour: 7, jobs: ["ift"], worked: {}, career: { ift: PROMOTION_EXPERIENCE } },
}), "ift", seeded(5));
check(promoted.life.education.seen.promotion_ift && promoted.life.education.retirement,
  "promotion and retirement planning begin on a full-time shift");
const notPromoted = hooks.shiftDone(base({
  life: { day: 10, hour: 7, jobs: ["ift"], worked: {}, career: { ift: PROMOTION_EXPERIENCE - 1 } },
}), "ift", seeded(5));
check(!notPromoted.life.education.seen.promotion_ift, "promotion requires experience in the role");
const firstWorkedShift = hooks.shiftDone(base({
  life: { day: 1, hour: 7, jobs: ["ift"], worked: {}, career: {} },
}), "ift", seeded(6));
const beforeAnniversary = hooks.day({
  ...firstWorkedShift, life: { ...firstWorkedShift.life, day: 112 },
}, seeded(6));
const anniversary = hooks.day({
  ...firstWorkedShift, life: { ...firstWorkedShift.life, day: 113 },
}, seeded(6));
check(!beforeAnniversary.life.education.seen.anniversary_ift, "work anniversary does not fire early");
check(anniversary.life.education.seen.anniversary_ift, "work anniversary is dated from the first shift");
const apartment = hooks.day(base({ life: { day: 225, hour: 7, log: [] } }), seeded(6));
check(apartment.life.education.seen.first_apartment, "first apartment milestone arrives in early adulthood");
const firstCar = hooks.day(base({ life: { day: 449, hour: 7, transport: { car: "beater" }, log: [] } }), seeded(6));
check(firstCar.life.education.seen.first_car, "first owned car creates a dated milestone");

// Item 6: short and long objectives resolve with progress, reward, or regret.
let goal = setGoal(base(), "short", "knowledge", 5);
check(goalProgress(goal, "short") === 0, "goal progress starts at zero");
goal = hooks.day({ ...goal, knowledge: goal.knowledge + 5 }, seeded(7));
check(goal.life.education.goals.short.resolved && goal.money === 5000 + GOAL_REWARD,
  "completed short goal resolves with a reward");
let longGoal = setGoal(base(), "long", "calls", 5);
longGoal = hooks.day({ ...longGoal, life: { ...longGoal.life, day: longGoal.life.day + 5 * 112 + 1 } }, seeded(7));
check(longGoal.life.education.goals.long.resolved && longGoal.life.mood < 60, "unfinished five-year goal resolves with regret");
check(!setGoal(base(), "invalid", "knowledge", 5).life.education.goals.invalid, "invalid objective is rejected");

// Item 7: full-time retirement match, contribution choice, projection, and age-65 summary.
const retirement = hooks.shiftDone(base({ life: { day: 10, hour: 7, jobs: ["ems911"], worked: {} } }), "ems911", seeded(8));
check(retirement.life.education.retirement.balance === 0 && retirement.life.education.retirement.contribution === 3,
  "first full-time job starts a matched retirement account");
check(!hooks.shiftDone(base(), "patrol", seeded(8)).life.education.retirement &&
  hooks.shiftDone(retirement, "patrol", seeded(8)).life.education.retirement.started === retirement.life.education.retirement.started,
  "part-time work cannot start or replace retirement enrollment");
const contributed = setRetirementContribution(retirement, 6);
check(contributed.life.education.retirement.contribution === 6 && projectedRetirement(contributed) > 0,
  "yearly contribution choice changes the age-65 projection");
check(setRetirementContribution(retirement, 99).life.education.retirement.contribution === 3,
  "retirement contribution rejects values above the allowed range");
check(EMPLOYER_MATCH === 0.03, "employer retirement match is 3 percent");
const retireAt65 = hooks.day(edState(base({ life: { day: 5265, hour: 7, log: [] } }),
  { birthday: 1, retirement: { balance: 10000, salary: 40000, contribution: 3, started: 100 } }), seeded(9));
check(retireAt65.life.education.seen.retirement_summary && retireAt65.life.log.some((line) => line.text.includes("At 65")),
  "far-future retirement summary fires at age 65");

// Item 8: marriage, child, career change, relocation, family emergency, inheritance, and illness.
const datingAdult = base({
  money: 10000,
  life: { day: 337, hour: 7, mood: 60, log: [] },
  relationships: { partner: { dating: true } },
});
const married = marry(datingAdult, WEDDING_DEFAULT_BUDGET);
check(married.life.education.marriage.budget === WEDDING_DEFAULT_BUDGET && married.money < datingAdult.money,
  "marriage requires a partner and a real wedding budget");
check(!marry(base(), WEDDING_DEFAULT_BUDGET).life.education.marriage, "marriage blocks without a relationship");
check(marry(base({ relationships: { partner: { dating: true } } }), WEDDING_DEFAULT_BUDGET)
  .life.education.marriage, "marriage is available to an adult who can afford the budget");
const parent = haveChild(married);
check(parent.life.education.child && parent.life.education.child.leaveUntil === 337 + CHILD_LEAVE_DAYS &&
  parent.fatigue > married.fatigue && parent.money === married.money - CHILD_COST,
  "having a child costs money, creates leave, and loses sleep");
check(!haveChild(base()).life.education.child, "having a child requires a marriage");
const career = changeCareer(base(), "nursing");
check(career.life.education.career === "nursing" && career.life.mood > 60, "career change affects pack state and mood");
check(changeCareer(career, "nursing").life.education.career === "nursing", "repeating a career choice has no duplicate effect");
const moved = relocate(base(), "Riverside");
check(moved.life.education.city === "Riverside" && moved.money === 5000 - MOVE_COST, "relocation charges moving costs");
check(relocate({ ...base(), money: 0 }, "Riverside").life.education.city === "Northwood", "relocation blocks when unaffordable");
const emergency = familyEmergency(base(), seeded(1));
check(emergency.life.education.family && emergency.money < 5000, "family emergency costs money and changes mood");
check(!familyEmergency(base(), seeded(2147483646)).life.education.family, "family emergency is not guaranteed");
const legacy = inheritance(base(), seeded(1));
check(legacy.money === 5000 + INHERITANCE_AMOUNT, "inheritance can change finances");
check(inheritance(base(), seeded(2147483646)).money === 5000, "inheritance chance can produce no event");
const illness = seriousIllnessOrInjury(base(), seeded(1));
check(illness.life.education.shiftMisses === ILLNESS_SHIFT_DAYS && illness.money === 5000 - ILLNESS_COST,
  "serious illness costs money and missed shifts");
check(seriousIllnessOrInjury(base(), seeded(50000)).life.education.shiftMisses === 0,
  "serious illness has a chance not to occur");
const parentWeek = hooks.week({ ...parent, life: { ...parent.life, day: parent.life.education.child.leaveUntil + 7 } }, seeded(2147483646));
check(parentWeek.money === parent.money - CHILDCARE_WEEKLY, "childcare creates a continuing weekly cost");
check(CHILD_LEAVE_DAYS > 0 && ILLNESS_SHIFT_DAYS > 0, "leave and illness both create time away from shifts");

// Item 9: calendar helpers and one-time week-one story fires.
check(education.id === "education" && Object.keys(LOCATIONS).every((place) => Object.hasOwn(GEO, place)),
  "pack identity and each new location has map coordinates");
const lifeLocations = ["home", "station", "library", "gym", "diner", "park", "arena", "dispatch", "hospital",
  "crosswind", "ems4", "lecture", "college", "rescue", "thrift", "mall", "coffee", "grocery", "bar",
  "dealership", "bikeshop"];
check(ACTIVITIES.every((activity) => activity.at.every((place) =>
  Object.hasOwn(LOCATIONS, place) || lifeLocations.includes(place))), "all activity places exist in the base or pack map");
check(EVENTS.every((event) => event.id.startsWith("education_")), "all story events belong to the education pack");
check(Object.values(MAJORS).some((major) => major.ems) && COURSE_NAMES.anatomy, "major and course catalogs are populated");
check(VOCATIONAL_CREDITS > 0 && ASSOCIATES_CREDITS > 0, "vocational and community pathways have completion targets");

// Every hook is pure, returns a fresh object, and accepts an old save without education state.
const hookCalls = [
  ["hour", (input) => hooks.hour(input)],
  ["day", (input) => hooks.day(input, seeded(11))],
  ["week", (input) => hooks.week(input, seeded(11))],
  ["callDone", (input) => hooks.callDone(input, { correct: true }, seeded(11))],
  ["shiftDone", (input) => hooks.shiftDone(input, "ift", seeded(11))],
];
for (const [name, invoke] of hookCalls) {
  const input = base({ life: { day: 57, hour: 8, jobs: ["ift"], worked: { ift: 1 }, log: [] } });
  const before = structuredClone(input);
  const result = invoke(input);
  check(result !== input && isDeepStrictEqual(input, before), `${name} hook returns a new object without mutating`);
  const oldSave = base({ life: { day: 57, hour: 8, jobs: [], worked: {}, log: [] } });
  delete oldSave.life.education;
  const oldResult = invoke(oldSave);
  check(oldResult !== oldSave && oldResult.life.education, `${name} hook accepts saves without education state`);
}

// No player-facing text may use an em dash or en dash.
const allStrings = [
  ...Object.values(LOCATIONS).flatMap((place) => [place.name, place.blurb]),
  ...ACTIVITIES.flatMap((activity) => [activity.name, activity.desc, activity.block?.(base())].filter(Boolean)),
  ...EVENTS.flatMap((event) => [event.title, ...event.lines.map((line) => line.text),
    ...event.choices.flatMap((choice) => [choice.text, ...(choice.reply || []).map((line) => line.text)])]),
  ...status(edState(base(), { aidLost: true, tuitionHold: true, milestones: [{ day: 57 }], terms: 1 }))
    .map((chip) => chip.label),
];
check(allStrings.every((text) => !/[\u2013\u2014]/u.test(text)), "player-facing pack text contains no en or em dash");

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
