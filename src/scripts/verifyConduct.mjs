import {
  JAIL_HOURS, SUBSTANCES, arrest, bac, backgroundBlock, banned, boardHold, buyIllegal, cravingMoodPerHour,
  courtMissed, courtVisible, crashing, dependence, detectable, drugTest, employerBlock, fareEvasion, focusMult,
  hungover, intoxicated, payFines, randomTestDue, shoplift, testConsequence, trafficStop, unpaidFines, useSubstance,
  usesInDays, attendCourt,
} from "../campaign/conduct.js";

let passed = 0;
let failed = 0;
function ok(condition, message) {
  if (condition) {
    passed += 1;
    console.log(`PASS ${message}`);
  } else {
    failed += 1;
    console.error(`FAIL ${message}`);
  }
}

function game(day = 1, hour = 0) {
  return {
    day,
    hour,
    money: 10000,
    fatigue: 0,
    reputation: 0,
    life: { day, hour, location: "home", mood: 60, jobs: [], log: [] },
  };
}

function at(g, day, hour) {
  return { ...g, life: { ...g.life, day, hour } };
}

function close(actual, expected) {
  return Math.abs(actual - expected) < 0.000001;
}

const original = game();
const afterDrink = useSubstance(original, "alcohol", { amount: 4 });
ok(original.life.conduct === undefined && original.life.log.length === 0 && original.life.mood === 60,
  "useSubstance does not mutate its input");
const immediateCannabis = useSubstance(game(), "cannabis");
const immediateCocaine = useSubstance(game(), "cocaine");
const immediateStimulant = useSubstance({ ...game(), fatigue: 30 }, "stimulant");
ok(immediateCannabis.life.mood === 68 && immediateCocaine.life.mood === 72 &&
  immediateCocaine.fatigue === 0 && immediateStimulant.fatigue === 10,
  "substance use applies immediate mood and fatigue effects");
ok(close(bac(afterDrink), 0.088) &&
  close(bac(at(afterDrink, 1, 2)), 0.058) &&
  close(bac(at(afterDrink, 1, 6)), 0),
"4 drinks at once: BAC 0.088 now, 0.058 two hours later, 0 after 6 h");
const dui = trafficStop(afterDrink, { night: false }, () => 0);
ok(dui.stopped && dui.dui && dui.arrested && dui.suspendLicenseDays === 120,
  "traffic stop at BAC 0.088 is a DUI with 120-day license suspension");
const warning = trafficStop(at(useSubstance(game(), "alcohol", { amount: 2 }), 1, 0.267), {}, () => 0);
ok(warning.stopped && !warning.dui && !warning.arrested, "traffic stop at BAC 0.04 is only a warning");

const fiveDrinks = useSubstance(game(1, 20), "alcohol", { amount: 5 });
const twoDrinks = useSubstance(game(1, 20), "alcohol", { amount: 2 });
ok(hungover(at(fiveDrinks, 2, 8)) && !hungover(at(twoDrinks, 2, 8)),
  "hangover the morning after 5 drinks, not after 2");

const singleCannabis = useSubstance(game(), "cannabis");
ok(detectable(at(singleCannabis, 3, 0), "cannabis") &&
  !detectable(at(singleCannabis, 5, 0), "cannabis"), "single cannabis use detectable at day+2, not day+4");
let repeatedCannabis = game();
for (let index = 0; index < 10; index += 1) {
  repeatedCannabis = useSubstance(repeatedCannabis, "cannabis");
}
ok(detectable(at(repeatedCannabis, 15, 0), "cannabis"),
  "10 cannabis uses remain detectable 14 days after the last");

const stimulant = useSubstance(game(), "stimulant");
ok(close(focusMult(at(stimulant, 1, 2)), 1.4) &&
  crashing(at(stimulant, 1, 10)) && close(focusMult(at(stimulant, 1, 10)), 0.7) &&
  close(focusMult(at(stimulant, 1, 20)), 1), "stimulant boost, crash, and recovery timing");

const cocaine = useSubstance(game(), "cocaine");
const preTest = drugTest(at(cocaine, 3, 0), { employer: "EMS", kind: "pre" });
const afterPre = testConsequence(preTest.g, { employer: "EMS", kind: "pre", positive: preTest.positive });
ok(preTest.positive.includes("cocaine") && employerBlock(afterPre, "EMS") !== null &&
  afterPre.life.conduct.employerBans.EMS === 59, "pre-test cocaine positive bans the employer for 56 days");
const randomAfterFive = drugTest(at(cocaine, 6, 0), { employer: "EMS", kind: "random" });
ok(!randomAfterFive.positive.includes("cocaine"), "random test 5 days after cocaine is negative");
const cannabisTest = drugTest(singleCannabis, { employer: "EMS", kind: "random" });
const alcoholAndCocaine = useSubstance(useSubstance(game(), "alcohol", { amount: 3 }), "cocaine");
const randomPanel = drugTest(alcoholAndCocaine, { employer: "EMS", kind: "random" });
const postPanel = drugTest(alcoholAndCocaine, { employer: "EMS", kind: "post" });
ok(cannabisTest.positive.includes("cannabis") && !randomPanel.positive.includes("alcohol") &&
  postPanel.positive.includes("alcohol"), "cannabis tests positive; random excludes alcohol and post includes it");

const firstPositive = testConsequence(game(), { employer: "EMS", kind: "random", positive: ["cocaine"] });
ok(!boardHold(firstPositive), "one positive does not trigger an EMS board hold");
const secondPositive = testConsequence(at(firstPositive, 2, 0),
  { employer: "Other EMS", kind: "random", positive: ["cannabis"] });
ok(secondPositive.life.conduct.boardHoldUntil === 58 && boardHold(secondPositive),
  "two positives within 112 days open board review");

const possession = buyIllegal(game(), "stimulant", { where: "park", price: 20 }, () => 0);
const noPossessionArrest = buyIllegal(game(), "stimulant", { where: "park", price: 20 }, () => 0.999);
ok(possession.arrested && possession.g.life.conduct.court.day === 11 && !noPossessionArrest.arrested,
  "illegal purchase arrests at rng 0 with court in 10 days, not at rng 0.999");
ok(JAIL_HOURS === 12, "arrest exports 12 holding-cell hours");

const arrested = arrest(game(), "test offense", { fine: 100 });
const courtDate = arrested.life.conduct.court;
const attended = attendCourt(at(arrested, courtDate.day, 9));
const missed = courtMissed(at(arrested, courtDate.day, 13));
const warrantStop = trafficStop(missed, {}, () => 0);
ok(attended.life.conduct.court === null && unpaidFines(attended) === 100 &&
  missed.life.conduct.warrant && unpaidFines(missed) === 200 &&
  warrantStop.arrested && warrantStop.g.life.conduct.court.offense === "failure to appear" &&
  warrantStop.g.life.conduct.court.fine === 400,
"court attendance adds fine; missing court doubles it and a warrant stop arrests");
const paid = payFines({ ...missed, money: 500 });
ok(unpaidFines(paid) === 0 && paid.money === 300 && unpaidFines(missed) === 200,
  "payFines pays all fines only on the returned state");

const duiRecord = arrest(game(), "driving under the influence", { fine: 1800 });
ok(backgroundBlock(at(duiRecord, 101, 0), { strict: true }) === "Background check: driving under the influence" &&
  backgroundBlock(at(duiRecord, 231, 0), { strict: true }) === null &&
  backgroundBlock(duiRecord, { strict: false }) === null &&
  backgroundBlock(missed, { strict: false }) !== null,
"strict background check blocks recent DUI only; non-strict blocks warrants");

const shoplifted = shoplift(game(), { where: "mall", value: 40 }, () => 0);
ok(shoplifted.caught && banned(at(shoplifted.g, 101, 0), "mall") &&
  !banned(at(shoplifted.g, 114, 0), "mall"), "mall shoplifting ban lasts 112 days");

let cocaineUses = game();
for (let index = 0; index < 4; index += 1) {
  cocaineUses = useSubstance(at(cocaineUses, 1, index), "cocaine");
}
let threeCocaineUses = game();
for (let index = 0; index < 3; index += 1) {
  threeCocaineUses = useSubstance(at(threeCocaineUses, 1, index), "cocaine");
}
ok(dependence(cocaineUses, "cocaine") && !dependence(threeCocaineUses, "cocaine"),
  "cocaine dependence starts at 4 uses, not 3");
ok(cravingMoodPerHour(at(cocaineUses, 2, 9)) === 1 &&
  cravingMoodPerHour(at(cocaineUses, 1, 15)) === 0, "craving starts after 24 hours without use");

// Five drinking sessions, each running past midnight: five 24-hour periods, not ten calendar days.
const nights = (count) => {
  let g = game();
  for (let night = 0; night < count; night += 1) {
    g = useSubstance(at(g, night * 2 + 1, 23), "alcohol", { amount: 3 });
    g = useSubstance(at(g, night * 2 + 2, 1), "alcohol", { amount: 3 });
  }
  return g;
};
ok(!dependence(nights(3), "alcohol") && dependence(nights(5), "alcohol"),
  "alcohol dependence counts 24-hour periods, so a night past midnight counts once");

const oldUse = useSubstance(game(), "cocaine");
const agedUse = useSubstance(at(oldUse, 62, 0), "cocaine");
ok(agedUse.life.conduct.uses.length === 1 && agedUse.life.conduct.uses[0].t === 62 * 24,
  "uses older than 60 days are pruned on the next use");

const oldSave = game();
const purityProbe = game();
const purityBefore = JSON.stringify(purityProbe);
drugTest(purityProbe, { employer: "EMS", kind: "pre" });
arrest(purityProbe, "test offense");
shoplift(purityProbe, { where: "mall", value: 40 }, () => 0);
fareEvasion(purityProbe, () => 0);
payFines(purityProbe);
ok(JSON.stringify(purityProbe) === purityBefore, "tests and justice rules do not mutate their inputs");
const toleratesMissingConduct = [
  useSubstance(oldSave, "cannabis"), bac(oldSave), focusMult(oldSave), intoxicated(oldSave), hungover(oldSave), crashing(oldSave),
  detectable(oldSave, "alcohol"), usesInDays(oldSave, "cocaine", 14).length,
  dependence(oldSave, "cocaine"), cravingMoodPerHour(oldSave), drugTest(oldSave, { employer: "EMS", kind: "pre" }).g,
  testConsequence(oldSave, { employer: "EMS", kind: "pre", positive: [] }), employerBlock(oldSave, "EMS"),
  boardHold(oldSave), randomTestDue(oldSave, () => 0.999), arrest(oldSave, "test").life.conduct,
  buyIllegal(oldSave, "cocaine", { where: "park", price: 1 }, () => 0.999).g,
  trafficStop(oldSave, {}, () => 0.999).g, shoplift(oldSave, { where: "mall", value: 1 }, () => 0.999).g,
  fareEvasion(oldSave, () => 0.999).g, attendCourt(oldSave), courtMissed(oldSave), unpaidFines(oldSave),
  payFines(oldSave), banned(oldSave, "mall"), backgroundBlock(oldSave, { strict: true }), courtVisible(oldSave),
  SUBSTANCES.alcohol,
];
ok(toleratesMissingConduct.length === 28 && toleratesMissingConduct.every((value) => value !== undefined),
  "every exported function tolerates life without a conduct key");

console.log(`${passed} passed, ${failed} failed`);
if (failed > 0) process.exitCode = 1;
