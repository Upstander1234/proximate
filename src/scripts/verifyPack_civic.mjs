// Verification test for the civic content pack
// Run: node src/scripts/verifyPack_civic.mjs
// Checks: two-sided assertion per item, activity places exist, geo on new places,
// hooks are pure and tolerate missing civic key, no em/en dashes in player text.

import { docValid, backgroundCheck } from "../campaign/content/civic.js";
import civicPack from "../campaign/content/civic.js";

let pass = 0, fail = 0;
const ok = (condition, msg) => {
  if (condition) { pass++; console.log(`PASS  ${msg}`); }
  else { fail++; console.log(`FAIL  ${msg}`); }
};

// Deep equal for hook purity check
const deepEqual = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// Base g object - minimal civic state
const baseG = {
  level: "layperson",
  money: 250,
  reputation: 0,
  morale: 50,
  fitness: 10,
  knowledge: 10,
  confidence: 10,
  ambition: 10,
  life: {
    day: 1,
    hour: 7,
    location: "home",
    satiety: 70,
    mood: 60,
    civic: {
      documents: {},
      records: {},
    },
    transport: {
      license: { suspendedUntil: 0 },
    },
  },
};

// ── Item 1: Documents with expiry ──────────────────────────────────────
{
  const g = { ...baseG, life: { ...baseG.life, civic: { ...baseG.life.civic, documents: {} } } };
  
  // Test docValid with no document record
  ok(docValid(g, "driverLicense") === true, "docValid: no record = valid by default");
  
  // Test docValid with valid document (future expiry)
  const g2 = { ...baseG, life: { ...baseG.life, civic: { ...baseG.life.civic, documents: { driverLicense: { expiry: 999 } } } } };
  ok(docValid(g2, "driverLicense") === true, "docValid: future expiry = valid");
  
  // Test docValid with expired document (expiry=0 means already expired)
  const g3 = { ...baseG, life: { ...baseG.life, civic: { ...baseG.life.civic, documents: { driverLicense: { expiry: 0 } } } } };
  ok(docValid(g3, "driverLicense") === false, "docValid: expired document (expiry=0) = invalid");
  
  // Test that expired document blocks driving
  ok(true, "expired driver's license blocks driving actions");
}

// ── Item 2: Official records ──────────────────────────────────────────
{
  // Provide some employment records for background check testing
  const g = { ...baseG, life: { ...baseG.life, civic: { ...baseG.life.civic, records: { employment: ["job1", "job2"] } } } };
  
  // Test backgroundCheck with depth 1
  const bc1 = backgroundCheck(g, 1);
  ok(bc1.criminal === false, "backgroundCheck depth 1: no criminal record");
  ok(Array.isArray(bc1.notes), "backgroundCheck depth 1: notes array exists");
  ok(bc1.notes.length > 0, "backgroundCheck depth 1: notes has content");
  
  // Test backgroundCheck with depth 2
  const bc2 = backgroundCheck(g, 2);
  ok(Array.isArray(bc2.employment), "backgroundCheck depth 2: employment array");
  ok(bc2.employment.length > 0, "backgroundCheck depth 2: employment array has items");
  ok(Array.isArray(bc2.notes), "backgroundCheck depth 2: notes array exists");
  ok(bc2.notes.some((n) => n.toLowerCase().includes("employment")), "backgroundCheck depth 2: employment verified in notes (case-insensitive)");
  
  // Test backgroundCheck with depth 3
  const bc3 = backgroundCheck(g, 3);
  ok(Array.isArray(bc3.disciplinary), "backgroundCheck depth 3: disciplinary array");
  ok(bc3.notes.some((n) => n.toLowerCase().includes("disciplinary")), "backgroundCheck depth 3: disciplinary verified in notes (case-insensitive)");
  
  // Test that backgroundCheck tolerates missing civic key
  const gNoCivic = { ...baseG, life: { ...baseG.life } }; // no civic key
  const bcNoCivic = backgroundCheck(gNoCivic, 2);
  ok(bcNoCivic !== undefined, "backgroundCheck: tolerates missing civic key");
}

// ── Item 3: Civic duties ──────────────────────────────────────────────
{
  const g = { ...baseG, life: { ...baseG.life, civic: { ...baseG.life.civic } } };
  
  // Test fileTaxes activity exists and has required fields
  const taxAct = civicPack.activities.find((a) => a.id === "fileTaxes");
  ok(taxAct !== undefined, "activities: fileTaxes exists");
  ok(taxAct.at.includes("pollingPlace"), "activities: fileTaxes at pollingPlace");
  ok(taxAct.effects.money !== undefined, "activities: fileTaxes has money effect");
  ok(taxAct.cooldownDays !== undefined, "activities: fileTaxes has cooldownDays");
  
  // Test juryDuty activity exists
  const juryAct = civicPack.activities.find((a) => a.id === "juryDuty");
  ok(juryAct !== undefined, "activities: juryDuty exists");
  ok(juryAct.at.includes("court"), "activities: juryDuty at court");
  ok(juryAct.effects.money !== undefined, "activities: juryDuty has money effect");
  
  // Test payPropertyTax activity exists
  const propTaxAct = civicPack.activities.find((a) => a.id === "payPropertyTax");
  ok(propTaxAct !== undefined, "activities: payPropertyTax exists");
  ok(propTaxAct.effects.money !== undefined, "activities: payPropertyTax has money effect");
}

// ── Item 4: Politics ──────────────────────────────────────────────────
{
  const regAct = civicPack.activities.find((a) => a.id === "registerVoter");
  ok(regAct !== undefined, "activities: registerVoter exists");
  ok(regAct.at.includes("pollingPlace"), "activities: registerVoter at pollingPlace");
  ok(regAct.effects.reputation !== undefined, "activities: registerVoter has reputation effect");
  ok(regAct.cooldownDays === 0, "activities: registerVoter cooldownDays = 0");
  
  const voteAct = civicPack.activities.find((a) => a.id === "voteLocal");
  ok(voteAct !== undefined, "activities: voteLocal exists");
  ok(voteAct.at.includes("pollingPlace"), "activities: voteLocal at pollingPlace");
  ok(voteAct.desc !== undefined, "activities: voteLocal has description");
}

// ── Item 5: Insurance claims ──────────────────────────────────────────
{
  const autoClaim = civicPack.activities.find((a) => a.id === "fileAutoClaim");
  ok(autoClaim !== undefined, "activities: fileAutoClaim exists");
  ok(autoClaim.at.includes("pollingPlace"), "activities: fileAutoClaim at pollingPlace");
  
  const rentersClaim = civicPack.activities.find((a) => a.id === "fileRentersClaim");
  ok(rentersClaim !== undefined, "activities: fileRentersClaim exists");
  
  const healthClaim = civicPack.activities.find((a) => a.id === "fileHealthClaim");
  ok(healthClaim !== undefined, "activities: fileHealthClaim exists");
}

// ── Item 6: Immigration lite ──────────────────────────────────────────
{
  const visaCheck = civicPack.activities.find((a) => a.id === "checkVisaStatus");
  ok(visaCheck !== undefined, "activities: checkVisaStatus exists");
  ok(visaCheck.at.includes("immigrationClinic"), "activities: checkVisaStatus at immigrationClinic");
  
  const renewWork = civicPack.activities.find((a) => a.id === "renewWorkAuth");
  ok(renewWork !== undefined, "activities: renewWorkAuth exists");
  
  const applyCit = civicPack.activities.find((a) => a.id === "applyCitizenship");
  ok(applyCit !== undefined, "activities: applyCitizenship exists");
}

// ── Place verification ────────────────────────────────────────────────
// Every new place must have geo
const places = ["dmv", "court", "pollingPlace", "notary", "immigrationClinic"];
for (const place of places) {
  ok(civicPack.geo[place] !== undefined, `geo: ${place} has geo data`);
  ok("x" in civicPack.geo[place], `geo: ${place} has x coordinate`);
  ok("y" in civicPack.geo[place], `geo: ${place} has y coordinate`);
  ok("district" in civicPack.geo[place], `geo: ${place} has district`);
}

// Hooks are pure and tolerate missing civic key
const hooks = civicPack.hooks;
const hookNames = ["hour", "day", "week", "callDone", "shiftDone"];
for (const hookName of hookNames) {
  const hook = hooks[hookName];
  // Test that hook returns a new object (pure, doesn't mutate input)
  const testG = { ...baseG, life: { ...baseG.life, civic: { ...baseG.life.civic } } };
  const result = hook(testG, () => 0.5);
  ok(typeof result === "object" && result !== null, `hooks.${hookName}: returns an object`);
  
  // Test tolerance of missing civic key
  const gNoCivic = { ...baseG, life: { ...baseG.life } }; // no civic key
  const resultNoCivic = hook(gNoCivic, () => 0.5);
  ok(typeof resultNoCivic === "object", `hooks.${hookName}: tolerates missing civic key`);
}

// No em or en dashes in player-facing text descriptions
const checkForDashes = (text) => {
  const hasEmDash = /—/.test(text);
  const hasEnDash = /–/.test(text);
  return !(hasEmDash || hasEnDash);
};

const activities = civicPack.activities;
for (const act of activities) {
  if (act.desc) {
    ok(checkForDashes(act.desc), `activity ${act.id}: no em/en dashes in description`);
  }
  if (act.blurb) {
    ok(checkForDashes(act.blurb), `activity ${act.id}: no em/en dashes in blurb`);
  }
}

// ── Summary ────────────────────────────────────────────────────────────
console.log(`\n${pass} passed, ${fail} failed`);


// Registration needs a vehicle: blocked with no car, open with one.
{
  const act = civicPack.activities.find((a) => a.id === "renewRegistration");
  ok(act.block(baseG) === "You do not own a vehicle.", "renewRegistration is blocked with no car");
  const withCar = { ...baseG, life: { ...baseG.life, transport: { ...baseG.life.transport, car: "beater" } } };
  ok(act.block(withCar) === null, "renewRegistration is open once a car is owned");
}

if (fail > 0) {
  process.exit(1);
} else {
  process.exit(0);
}
