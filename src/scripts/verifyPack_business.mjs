import businessPack, {
  bankruptcyFlag, businessHours, declareBankruptcy, expandBusiness, exitBusiness, fireStaff, hireStaff,
  auditMedicalTransport, requestStateContract, setPrice, startBusiness, takeBusinessLoan,
} from "../campaign/content/business.js";

let passed = 0;
let failed = 0;

const check = (condition, message) => {
  if (condition) passed += 1;
  else failed += 1;
  console.log(`${condition ? "PASS" : "FAIL"}  ${message}`);
};

const base = (overrides = {}) => ({
  level: "layperson",
  fatigue: 10, // no anchor
  money: 250, // Matches the verifyLifeLoop fixture.
  reputation: 0, // no anchor
  morale: 50, // no anchor
  fitness: 10, // no anchor
  knowledge: 10, // no anchor
  confidence: 10, // no anchor
  ambition: 10, // no anchor
  life: {
    day: 1, // Matches the verifyLifeLoop fixture.
    hour: 8, // Matches the verifyLifeLoop fixture.
    location: "businessOffice",
    log: [],
  },
  ...overrides,
});

const seededRng = (seed) => {
  let state = seed;
  return () => {
    state = (state * 48271) % 2147483647; // Park-Miller seeded generator.
    return state / 2147483647;
  };
};

const activity = (id) => businessPack.activities.find((entry) => entry.id === id);
const register = (type, options = {}) => startBusiness(base(options), type, seededRng(1));
const business = (g) => g.life.business;

const supportedTypes = ["restaurant", "retail", "transport", "medicalTransport", "consulting"];
const registered = register("restaurant", { money: 1000 }); // no anchor
check(supportedTypes.every((type) => business(register(type, { money: 1000 })).type === type),
  "registration supports restaurant, retail, transport, medical transport, and consulting");
check(business(registered).registered && business(registered).permits.length > 0 &&
  business(registered).rentWeekly > 0 && registered.money < 1000,
"registration records permits and commercial rent while charging setup costs");

const operationsInput = structuredClone(registered);
const operations = businessPack.hooks.day(operationsInput, seededRng(1));
check(business(operationsInput).lastDay === null && business(operations).inventory > 0 &&
  business(operations).supplier && business(operations).expenses > 0,
  "daily operations buy supplier inventory and pay operating expenses without mutating input");
check(business(operations).revenue > 0 && business(operations).taxesDue > 0 &&
  business(operations).complaints > 0 && business(operations).satisfaction < business(registered).satisfaction,
  "sales, taxes, customer complaints, and satisfaction affect state");
const alreadyOperated = businessPack.hooks.day(operations, seededRng(1));
check(JSON.stringify(alreadyOperated) === JSON.stringify(operations),
  "daily operations do not charge twice on the same day");

let staffed = hireStaff(registered, { id: "worker", wage: 80, hours: 8 }); // no anchor
const runActivity = activity("runBusiness");
const afterRun = runActivity.run(staffed, seededRng(1));
const unstaffedRun = runActivity.run(registered, seededRng(1));
check(business(staffed).staff.length === 1 && businessHours(staffed) > businessHours(registered) &&
  afterRun.life.hour > unstaffedRun.life.hour,
  "hiring staff increases payroll and owner hours spent through Run the business");
staffed = fireStaff(staffed, "worker");
check(business(staffed).staff.length === 0 && businessHours(staffed) === runActivity.hours,
  "firing staff reduces payroll and owner hours");
const priced = setPrice(registered, business(registered).price + 100); // no anchor
const priceySales = businessPack.hooks.day(priced, seededRng(99));
check(business(priceySales).price > business(registered).price &&
  business(priceySales).revenue < business(operations).revenue,
  "price changes alter demand and sales revenue");
let thriving = register("consulting", { money: 15000 }); // no anchor
for (let day = 1; day <= 14; day += 1) { // no anchor
  thriving = businessPack.hooks.day({
    ...thriving,
    life: { ...thriving.life, day, business: { ...business(thriving), lastDay: day - 1 } },
  }, seededRng(day));
}
check(business(thriving).status === "successful" && business(thriving).profitableDays >= 14,
  "steady positive operations can establish a successful business");
const wageDay = businessPack.hooks.day(hireStaff({ ...registered, life: { ...registered.life, day: 2 } },
  { id: "worker", wage: 80, hours: 8 }), seededRng(12));
const baseDay = businessPack.hooks.day({ ...registered, life: { ...registered.life, day: 2 } }, seededRng(12));
check(business(wageDay).expenses > business(baseDay).expenses,
  "staff salaries and scheduled hours are included in business expenses");

const loanStart = register("consulting", { money: 1500 }); // no anchor
const loanGood = takeBusinessLoan(loanStart, 200); // no anchor
const paidLoan = businessPack.hooks.week(loanGood);
check(business(paidLoan).loan.balance < business(loanGood).loan.balance &&
  business(paidLoan).loan.missedPayments === 0,
  "commercial loan covenants permit a funded weekly payment");
let defaulting = takeBusinessLoan(register("consulting", { money: 1000 }), 200); // no anchor
defaulting = { ...defaulting, money: 0 };
for (const day of [1, 8, 15]) { // no anchor
  defaulting = businessPack.hooks.week({
    ...defaulting,
    life: { ...defaulting.life, day },
  });
}
check(business(defaulting).loan.status === "defaulted" && business(defaulting).credit < 700 &&
  !business(defaulting).active,
  "three missed commercial loan payments cause default and credit damage");

const expanded = expandBusiness(register("retail", { money: 1500 })); // no anchor
check(business(expanded).locations === 2 && business(expanded).rentWeekly > business(registered).rentWeekly,
  "expansion opens and charges rent for a second location");
const sold = exitBusiness(expanded, "sell");
const transferred = exitBusiness(expanded, "transfer");
const closed = exitBusiness(expanded, "close");
check(!business(sold).active && business(sold).status === "sold" && sold.money > expanded.money &&
  business(transferred).owner === "new owner" && business(closed).status === "closed",
  "selling, transferring, and closing end operations with distinct outcomes");
let insolvent = register("restaurant", { money: 250 });
insolvent = setPrice(insolvent, 1); // no anchor
insolvent = {
  ...insolvent,
  money: 0,
  life: { ...insolvent.life, day: 2, business: { ...business(insolvent), inventory: 0 } },
};
insolvent = businessPack.hooks.day(insolvent, seededRng(50));
const bankrupt = declareBankruptcy(insolvent);
check(business(insolvent).status === "insolvent" && bankruptcyFlag(bankrupt) &&
  bankrupt.debt > 0 && business(bankrupt).credit < business(insolvent).credit,
  "losses can make a business insolvent, and bankruptcy damages credit");

let medical = register("medicalTransport", { money: 1500 }); // no anchor
medical = requestStateContract(medical);
const standing = businessPack.hooks.callDone(medical, { correct: true, died: false }, seededRng(2));
medical = businessPack.hooks.shiftDone(standing, "ift", seededRng(3));
medical = businessPack.activities.find((entry) => entry.id === "businessCutCorners").run(medical, seededRng(4));
medical = businessPack.activities.find((entry) => entry.id === "businessCutCorners").run(medical, seededRng(5));
medical = businessPack.activities.find((entry) => entry.id === "businessCutCorners").run(medical, seededRng(6));
const audited = businessPack.hooks.day({
  ...medical,
  life: { ...medical.life, day: 2, business: { ...business(medical), lastDay: null } },
}, seededRng(1));
const forcedAudit = businessPack.activities.find((entry) => entry.id === "businessRequestContract").run(
  register("medicalTransport", { money: 1500 }), seededRng(7));
const cleanAudit = auditMedicalTransport(forcedAudit, seededRng(1));
let ladder = forcedAudit;
const cornered = businessPack.activities.find((entry) => entry.id === "businessCutCorners");
ladder = cornered.run(ladder, seededRng(8));
ladder = auditMedicalTransport(ladder, seededRng(1));
const firstAuditContract = business(ladder).contract;
ladder = cornered.run(ladder, seededRng(9));
ladder = auditMedicalTransport(ladder, seededRng(1));
const secondAuditContract = business(ladder).contract;
ladder = cornered.run(ladder, seededRng(10));
ladder = auditMedicalTransport(ladder, seededRng(1));
const finalAuditContract = business(ladder).contract;
let corners = cornered.run(forcedAudit, seededRng(8));
corners = cornered.run(corners, seededRng(9));
corners = cornered.run(corners, seededRng(10));
const escalatedAudit = businessPack.hooks.day({
  ...corners,
  life: { ...corners.life, day: 2, business: { ...business(corners), lastDay: null } },
}, seededRng(1));
check(business(medical).contract === "active" && business(medical).emsStanding > 0 &&
  business(medical).compliance < 100,
  "medical transport coordinates EMS standing and records consequences for skipped checks");
check(business(audited).audits > 0 && business(escalatedAudit).contract === "terminated" &&
  business(escalatedAudit).compliance < business(corners).compliance,
  "risk-based compliance audits can fine a company and terminate its EMS contract");
check(business(cleanAudit).audits > 0 && firstAuditContract === "active" &&
  secondAuditContract === "probation" && finalAuditContract === "terminated",
  "clean audits pass while repeated violations escalate from active to probation to termination");

const hooks = [
  (g, rng) => businessPack.hooks.hour(g, rng),
  (g, rng) => businessPack.hooks.day(g, rng),
  (g, rng) => businessPack.hooks.week(g, rng),
  (g, rng) => businessPack.hooks.callDone(g, { correct: true, died: false }, rng),
  (g, rng) => businessPack.hooks.shiftDone(g, "ift", rng),
];
let hookPurity = true;
let missingStateSafe = true;
for (const hook of hooks) {
  const input = structuredClone(registered);
  const original = structuredClone(input);
  hook(input, seededRng(11));
  hookPurity &&= JSON.stringify(input) === JSON.stringify(original);
  const oldSave = base();
  const oldSaveOriginal = structuredClone(oldSave);
  hook(oldSave, seededRng(11));
  missingStateSafe &&= JSON.stringify(oldSave) === JSON.stringify(oldSaveOriginal);
}
check(hookPurity, "all hooks are pure and preserve their input");
check(missingStateSafe, "all hooks safely tolerate saves without business state");

const placeIds = new Set(Object.keys(businessPack.locations));
check(businessPack.activities.every((entry) => entry.at.every((place) => placeIds.has(place))),
  "every activity is placed at a location in the pack");
check([...placeIds].every((place) => businessPack.geo[place]),
  "every new place has map coordinates and a district");
const playerText = [
  ...Object.values(businessPack.locations).flatMap((place) => [place.name, place.blurb]),
  ...businessPack.activities.flatMap((entry) => [entry.name, entry.desc]),
  ...businessPack.status(bankrupt).map((entry) => entry.label),
  ...(bankrupt.life.log || []).map((entry) => entry.text),
];
check(playerText.every((text) => !/[\u2013\u2014]/u.test(text)),
  "player-facing text contains no em dash or en dash");

console.log(`${passed} passed, ${failed} failed`);
if (failed > 0) process.exitCode = 1;
