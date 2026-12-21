import assert from "node:assert/strict";
import pack, {
  addAllergy, attendPT, bill, careAccess, chooseDirective, diagnose, enroll, emergency, injure,
  limits, manageCondition, openEnrollment, record, seriousIllness, startTherapy, status, therapyVisit,
  visit,
} from "../campaign/content/health.js";

let pass = 0;
let fail = 0;
const check = (name, test) => {
  try {
    test();
    pass += 1;
    console.log(`PASS  ${name}`);
  } catch (error) {
    fail += 1;
    console.log(`FAIL  ${name}: ${error.message}`);
  }
};

const base = (o = {}) => ({ level: "layperson", fatigue: 10, money: 250, reputation: 0, morale: 50,
  fitness: 10, knowledge: 10, confidence: 10, ambition: 10,
  life: { day: 1, hour: 8, location: "home", jobs: ["patrol"], log: [], mood: 60, burnout: 10 }, ...o });
const seeded = (seed) => {
  let state = seed;
  return () => {
    state = (state * 48271) % 2147483647; // Park-Miller seeded sequence.
    return state / 2147483647; // Normalize the seeded integer into [0, 1).
  };
};
const tick = (g, days, rng = seeded(1)) => {
  let next = g;
  for (let day = 0; day < days; day += 1) {
    next = { ...next, life: { ...next.life, day: next.life.day + 1 } };
    next = pack.hooks.day(next, rng);
  }
  return next;
};
const allStrings = (value, output = [], seen = new Set()) => {
  if (typeof value === "string") output.push(value);
  else if (value && typeof value === "object" && !seen.has(value)) {
    seen.add(value);
    Object.values(value).forEach((item) => allStrings(item, output, seen));
  }
  return output;
};

check("1. longitudinal record stores dated history", () => {
  const original = base();
  const empty = record(original);
  let next = diagnose(original, "asthma");
  next = addAllergy(next, "penicillin");
  next = manageCondition(next, "asthma");
  next = injure(next, "wrist strain", "minor", seeded(1));
  const history = record(next);
  assert.equal(empty.diagnoses.length, 0);
  assert.equal(history.diagnoses[0].condition, "asthma");
  assert.equal(history.diagnoses[0].day, 1);
  assert.equal(history.allergies[0].name, "penicillin");
  assert.equal(history.medications[0].name, "rescue inhaler");
  assert.equal(history.injuries[0].kind, "wrist strain");
  assert.equal(history.injuries[0].day, 1);
  assert.equal(history.procedures.length, 0);
  assert.equal(original.life.health, undefined);
});

check("2. insurance enrollment and plan bills change patient costs", () => {
  const uninsured = bill(base(), "clinic", 100); // Test charge: $100.
  assert.equal(uninsured.money, 150);
  assert.equal(uninsured.life.health.bills[0].patientCost, 100);
  let insured = enroll(base(), "employer");
  assert.equal(insured.life.health.insurance.name, "Northwood employer plan");
  insured = bill(insured, "specialist", 1000); // Test charge: $1,000.
  assert.equal(insured.life.health.bills[0].patientCost, 945);
  assert.equal(insured.life.health.insurance.deductibleMet, 900);
  assert.equal(openEnrollment({ ...insured, life: { ...insured.life, day: 2 } }), false);
  assert.equal(openEnrollment({ ...base(), life: { day: 57 } }), true);
  const marketplace = pack.hooks.day({ ...base(), life: { ...base().life, day: 57, jobs: [] } }, seeded(99));
  assert.equal(marketplace.life.health.insurance.name, "Marketplace plan");
  assert.equal(marketplace.life.health.openEnrollmentYear, 1);
  const employer = pack.hooks.day({ ...base(), life: { ...base().life, day: 57 } }, seeded(99));
  assert.equal(employer.life.health.insurance.name, "Northwood employer plan");
  assert.equal(enroll({ ...insured, life: { ...insured.life, day: 2 } }, "marketplace").life.health.insurance.name,
    "Northwood employer plan");
  const renewed = pack.hooks.week(insured);
  assert.equal(renewed.money, insured.money - 45);
});

check("3. care access, preventive visits, and overdue status work", () => {
  const before = status(base()).find((chip) => chip.label.includes("overdue"));
  assert.ok(before);
  for (const service of ["physical", "primary", "urgent", "emergency", "specialist", "pharmacy", "therapy", "dental", "vision", "vaccine"]) {
    const access = careAccess(service);
    assert.ok(access.wait > 0 && access.cost > 0);
    assert.ok(pack.locations[access.place]);
    assert.ok(pack.geo[access.place]);
  }
  let next = visit(base(), "physical", seeded(1));
  assert.equal(next.life.health.care.preventive.physical, 1);
  const after = status(next).find((chip) => chip.label.includes("overdue"));
  assert.ok(after);
  assert.ok(!after.label.includes("physical"));
  assert.equal(next.life.health.bills[0].patientCost, 160);
  const vaccinated = visit(base(), "vaccine", seeded(1));
  assert.equal(vaccinated.life.health.care.preventive.vaccine, 1);
  assert.equal(vaccinated.life.health.bills[0].patientCost, 65);
});

check("4. injuries expose limits, rehab, and recovery timelines", () => {
  const original = base();
  const injured = injure(original, "shoulder injury", "severe", seeded(1));
  assert.deepEqual(limits(original), []);
  assert.ok(limits(injured).includes("Avoid strenuous work"));
  assert.equal(injured.life.health.injuries[0].permanent, true);
  const rehab = attendPT(injured, seeded(1));
  assert.equal(rehab.life.health.injuries[0].remainingDays, 82);
  assert.equal(rehab.life.health.injuries[0].rehabSessions, 1);
  const minor = injure(base(), "ankle sprain", "minor", seeded(99));
  const recovered = tick(minor, 7, seeded(99));
  assert.equal(recovered.life.health.injuries[0].remainingDays, 0);
  assert.ok(!limits(recovered).includes("Avoid heavy lifting"));
});

check("5. chronic condition management prevents work-limiting flares", () => {
  let uncontrolled = diagnose(base(), "asthma");
  assert.ok(limits(uncontrolled).some((entry) => entry.includes("asthma")));
  uncontrolled = pack.hooks.day(uncontrolled, seeded(1));
  assert.equal(uncontrolled.life.health.conditions.asthma.flareCount, 1);
  assert.equal(uncontrolled.life.missedShifts, 1);
  const controlled = manageCondition(uncontrolled, "asthma");
  const nextDay = pack.hooks.day(controlled, seeded(1));
  assert.equal(nextDay.life.health.conditions.asthma.flareCount, 1);
  assert.equal(nextDay.life.missedShifts, 1);
  assert.ok(!limits(controlled).some((entry) => entry.includes("asthma")));
});

check("6. mental healthcare has access barriers and improves wellbeing", () => {
  const waiting = startTherapy(base());
  assert.equal(waiting.life.health.mental.waitlistDays, 21);
  assert.ok(status(waiting).some((chip) => chip.label.includes("waitlist")));
  const available = tick(waiting, 21, seeded(99));
  assert.equal(available.life.health.mental.therapy, true);
  const treated = therapyVisit(available, seeded(1));
  assert.equal(treated.life.health.mental.visits, 1);
  assert.equal(treated.life.mood, 65);
  assert.equal(treated.life.burnout, 7);
  assert.equal(treated.life.health.bills.at(-1).patientCost, 140);
});

check("7. hospitalization creates a bill, recovery, and leave benefits", () => {
  const patient = emergency(base(), seeded(1));
  assert.equal(patient.life.health.hospitalization.reason, "medical emergency");
  assert.equal(patient.life.health.bills[0].service, "hospitalization");
  assert.equal(patient.life.health.bills[0].patientCost, 6400);
  assert.ok(limits(patient).includes("Limit strenuous activity during recovery"));
  const benefit = pack.hooks.week(patient);
  assert.equal(benefit.money, patient.money + 120);
  const recovered = tick(patient, 14, seeded(99));
  assert.equal(recovered.life.health.hospitalization.remainingDays, 0);
  assert.equal(recovered.life.health.hospitalization.discharged, true);
  assert.ok(!limits(recovered).includes("Limit strenuous activity during recovery"));
});

check("8. advance directive and proxy guide a later serious-illness event", () => {
  let patient = chooseDirective(base(), "comfortFocused", "Jordan Lee");
  assert.equal(patient.life.health.directive, "comfortFocused");
  assert.equal(patient.life.health.proxy, "Jordan Lee");
  patient = emergency(patient, seeded(1));
  patient = seriousIllness(patient);
  assert.equal(patient.life.health.hospitalization.preferences.directive, "comfortFocused");
  assert.equal(patient.life.health.hospitalization.preferences.proxy, "Jordan Lee");
  assert.ok(pack.status(patient).some((chip) => chip.label.includes("Jordan Lee")));
  assert.equal(pack.events[0].when(patient), true);
});

check("all health activities point to defined places with map coordinates", () => {
  assert.ok(pack.activities.length > 0);
  for (const activity of pack.activities) {
    assert.ok(activity.at.length > 0);
    for (const place of activity.at) {
      assert.ok(pack.locations[place], `${activity.id} references ${place}`);
      assert.ok(pack.geo[place], `${place} has geo coordinates`);
    }
  }
});

check("hooks are pure and tolerate a missing health key", () => {
  for (const hook of Object.values(pack.hooks)) {
    const input = base();
    const copy = structuredClone(input);
    hook(input, seeded(1));
    assert.deepEqual(input, copy);
  }
  assert.doesNotThrow(() => pack.hooks.day({ life: { day: 1, hour: 0, log: [] } }, seeded(1)));
  assert.doesNotThrow(() => pack.hooks.week({ life: { day: 1, hour: 0, log: [] } }, seeded(1)));
});

check("player-facing strings contain no em or en dashes", () => {
  const strings = [
    ...allStrings(pack.locations),
    ...allStrings(pack.activities.map(({ name, desc }) => ({ name, desc }))),
    ...allStrings(pack.events.map((event) => ({ title: event.title, lines: event.lines, choices: event.choices }))),
    ...allStrings(pack.status(base())),
  ];
  assert.ok(strings.every((text) => !/[\u2013\u2014]/u.test(text)));
  const logged = injure(base(), "wrist strain", "minor", seeded(1));
  assert.ok(logged.life.log.every((entry) => !/[\u2013\u2014]/u.test(entry.text)));
});

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
