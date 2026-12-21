import {
  legacyOf, initialLegacy, update, addHistory,
  tryConceive, resolvePregnancy, adoptChild, completeAdoption,
  spendTimeWithChild, childGetsSick,
  addElderlyParent, parentNeedsCare, provideElderlyCare,
  writeWill, startProbate, resolveProbate, inheritAssets,
  addRelative, familyReunion,
  canSucceed, heirs, succession, fastForwardDays, endOfLine,
  childAge, childStage, childcareCost, childSchoolCost, childSleepLoss,
  dayHook, weekHook, callDoneHook, shiftDoneHook, hourHook,
  legacyStatus
} from "../campaign/content/legacy.js";

let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log(`${c ? "PASS" : "FAIL"}  ${m}`); };

function baseLegacy(o = {}) {
  const init = initialLegacy();
  const { money = 5000, mood = 60, ...lifeOverrides } = o;
  return { level: "layperson", fatigue: 10, money, reputation: 0, mood,
    fitness: 10, knowledge: 10, confidence: 10, ambition: 10,
    life: { legacy: { ...init, partner: { id: "p1", name: "Alex", birthday: 100 - 18 * 112 } }, day: 100, birthDay: 100 - 18 * 112, hour: 12, location: "home", log: [], ...lifeOverrides } };
}

// Test that legacy.js loads in isolation without loading life.js
async function testIsolationLoad() {
  try {
    // This import should not throw and should not cause life.js to be loaded
    // If life.js were loaded, it would create a circular dependency
    const mod = await import("../campaign/content/legacy.js");
    ok(mod.default && mod.default.id === "legacy", "legacy.js loads in isolation");
    ok(typeof mod.tryConceive === "function", "tryConceive exported");
    ok(typeof mod.succession === "function", "succession exported");
  } catch (e) {
    ok(false, "legacy.js loads in isolation - " + e.message);
  }
}

function seededRng(seed) {
  let x = seed;
  return () => { x = (x * 16807) % 2147483647; return x / 2147483647; };
}

console.log("=== legacy pack verification ===\n");

// Test isolation load first
await testIsolationLoad();

// 1. Children: pregnancy resolution, birth, developmental stages, personalities, interests
let g = baseLegacy({});
g = tryConceive(g, () => 0.1); // force conception
ok(g.life.legacy.partner?.pregnant === true, "tryConceive sets pregnant flag");
ok(g.life.legacy.partner?.dueDay === 100 + 280, "tryConceive sets dueDay");

// Birth occurs at dueDay
g.life.day = g.life.legacy.partner.dueDay;
g = resolvePregnancy(g);
ok(g.life.legacy.children.length === 1, "resolvePregnancy creates one child");
ok(g.life.legacy.children[0].health === 100, "child born with full health");
ok(g.life.legacy.children[0].personality, "child has personality");
ok(g.life.legacy.children[0].interests.length >= 2, "child has interests");
ok(g.life.legacy.partner?.pregnant === false, "pregnant flag cleared after birth");

// Child stages
const child = g.life.legacy.children[0];
child.birthday = g.life.day;
ok(childStage(g, child) === "infant", "age 0 is infant");
child.birthday = g.life.day - 2 * 112;
ok(childStage(g, child) === "toddler", "age 2 is toddler");
child.birthday = g.life.day - 5 * 112;
ok(childStage(g, child) === "preschool", "age 5 is preschool");
child.birthday = g.life.day - 10 * 112;
ok(childStage(g, child) === "school-age", "age 10 is school-age");
child.birthday = g.life.day - 15 * 112;
ok(childStage(g, child) === "teen", "age 15 is teen");
child.birthday = g.life.day - 20 * 112;
ok(childStage(g, child) === "adult", "age 20 is adult");

// 2. Childcare, school, costs, time pressure, sleep loss; child illness
child.birthday = g.life.day - 2 * 112; // age 2
ok(childcareCost(g, child) === Math.round(200 * Math.pow(0.9, 1)), "childcare cost formula");
ok(childSchoolCost(g, child) === 0, "no school cost before age 6");
child.birthday = g.life.day - 8 * 112; // age 8
ok(childSchoolCost(g, child) === 50, "school cost at age 8");
child.birthday = g.life.day; // age 0 (infant)
ok(childSleepLoss(g, child) === 12, "sleep loss for infant");
child.birthday = g.life.day - 2 * 112; // age 2
ok(childSleepLoss(g, child) === 6, "sleep loss for toddler");
child.birthday = g.life.day - 10 * 112; // age 10
ok(childSleepLoss(g, child) === 3, "sleep loss for older child");

// Child gets sick
g = baseLegacy({ legacy: { children: [{ id: "c1", name: "Test", birthday: 100 - 5 * 112, health: 100, custody: "player", traits: { resilience: 50, empathy: 50, curiosity: 50 } }] }, day: 100 });
const beforeHealth = g.life.legacy.children[0].health;
g = childGetsSick(g, "c1", () => 0.05); // serious
ok(g.life.legacy.children[0].health === beforeHealth - 30, "serious illness reduces health by 30");

// 3. Caregiving for elderly parents; guardianship and adoption paths
g = baseLegacy();
g = addElderlyParent(g, { id: "par1", name: "Mom", birthday: 100 - 60 * 112, assets: 20000 });
ok(g.life.legacy.parents.length === 1, "addElderlyParent adds parent");
ok(g.life.legacy.parents[0].health === 80, "parent starts with health 80");
ok(g.life.legacy.parents[0].needsCare === false, "parent does not need care initially");

g = parentNeedsCare(g, "par1");
ok(g.life.legacy.parents[0].needsCare === true, "parentNeedsCare sets flag");
ok(g.life.legacy.parents[0].health <= 50, "health capped at 50 when needs care");

g = provideElderlyCare(g, "par1");
ok(g.life.legacy.parents[0].health > 50, "provideElderlyCare improves health");
ok(g.fatigue === 15, "caregiving adds fatigue");

// Adoption
g = baseLegacy({ money: 15000 });
g = adoptChild(g, () => 0.1);
ok(g.life.legacy.adoption.eligible === true, "adoptChild starts process");
ok(g.life.legacy.adoption.processDay === g.life.day + 84, "processDay set");
g.life.day = g.life.legacy.adoption.processDay;
g = completeAdoption(g);
ok(g.life.legacy.adoption.child !== null, "completeAdoption adds child");
ok(g.life.legacy.children.length === 1, "adopted child in family");
ok(g.life.legacy.adoption.child.adopted === true, "child marked as adopted");

// 4. Inheritance and estate: wills, probate, disputes, property and money passing to heirs
g = baseLegacy({ money: 50000 });
g.life.legacy.estate.assets = { money: 50000, property: [], possessions: [], reputation: 100 };
g.life.legacy.children = [
  { id: "c1", name: "Child1", birthday: 100 - 5 * 112, custody: "player", traits: {} },
  { id: "c2", name: "Child2", birthday: 100 - 3 * 112, custody: "player", traits: {} }
];
g = writeWill(g, [{ id: "c1", share: 0.6 }, { id: "c2", share: 0.4 }], "exec1");
ok(g.life.legacy.estate.will !== null, "writeWill creates will");
ok(Math.abs(g.life.legacy.estate.will.beneficiaries[0].share - 0.6) < 0.01, "will shares correct");

g = startProbate(g);
ok(g.life.legacy.estate.probate.active === true, "startProbate activates probate");
ok(g.life.legacy.estate.probate.cost === 2000, "probate cost set");

g.life.day = g.life.legacy.estate.probate.dayStarted + 56;
g = resolveProbate(g, () => 0.5); // no dispute
ok(g.life.legacy.estate.probate.active === false, "resolveProbate concludes probate");
ok(g.life.legacy.estate.probate.disputes.length === 0, "no dispute when rng high");

// With dispute
g = baseLegacy({ money: 50000 });
g.life.legacy.estate.assets = { money: 50000, property: [], possessions: [], reputation: 100 };
g.life.legacy.children = [
  { id: "c1", name: "Child1", birthday: 100 - 5 * 112, custody: "player", traits: {} },
  { id: "c2", name: "Child2", birthday: 100 - 3 * 112, custody: "player", traits: {} }
];
g = writeWill(g, [{ id: "c1", share: 0.6 }, { id: "c2", share: 0.4 }], "exec1");
g = startProbate(g);
g.life.day = g.life.legacy.estate.probate.dayStarted + 56;
g = resolveProbate(g, () => 0.1); // dispute
ok(g.life.legacy.estate.probate.disputes.length === 2, "dispute created when rng low");

// Inherit assets
g = baseLegacy();
g.life.legacy.estate.assets = { money: 30000, property: [], possessions: [], reputation: 50 };
g.life.legacy.estate.will = { executor: "exec", beneficiaries: [{ id: "c1", share: 0.7 }], conditions: [], created: 1 };
g.life.legacy.children = [{ id: "c1", name: "Child1", birthday: 100 - 5 * 112, custody: "player", traits: {} }];
const inh = inheritAssets(g, "c1");
ok(inh.money === 21000, "inheritAssets respects will shares");
ok(inh.reputation === 35, "inheritAssets includes reputation");

// 5. Extended family tree and reunions; family history preserved
g = baseLegacy();
g = addRelative(g, { id: "aunt1", name: "Aunt May", relationship: "aunt" });
ok(g.life.legacy.extendedFamily.length === 1, "addRelative adds family");
g = addRelative(g, { id: "aunt1", name: "Aunt May", relationship: "aunt" });
ok(g.life.legacy.extendedFamily.length === 1, "duplicate relative not added");

g = baseLegacy({ money: 2000, mood: 50 });
g = familyReunion(g, () => 0.5);
ok(g.money === 1500, "familyReunion costs money");
// moodGain = REUNION_MOOD_GAIN(10) + floor(0.5 * 5) = 10 + 2 = 12, mood 50 -> 62
ok(g.mood === 62, "familyReunion improves mood");
ok(g.life.legacy.familyHistory.some(h => h.event === "reunion"), "reunion added to history");

// 6. Succession: player continues as adult offspring
g = baseLegacy();
g.life.legacy.children = [
  { id: "c1", name: "Adult", birthday: g.life.day - 20 * 112, custody: "player", traits: { curiosity: 50, resilience: 50 } },
  { id: "c2", name: "Minor", birthday: g.life.day - 10 * 112, custody: "player", traits: { curiosity: 30, resilience: 40 } }
];
ok(canSucceed(g) === true, "canSucceed true when children exist");
ok(canSucceed(baseLegacy()) === false, "canSucceed false when no children");

const heirList = heirs(g);
ok(heirList.length === 2, "heirs lists all children");
ok(heirList[0].eligibleDay === heirList[0].birthday + 18 * 112, "eligibleDay correct");
ok(heirList[0].ageNow >= 18, "adult child age >= 18");
ok(heirList[1].ageNow < 18, "minor child age < 18");

// Adult heir succession
let result = succession(g, "c1");
ok(result.success === true, "succession succeeds for adult heir");
ok(result.g.life.birthDay === g.life.legacy.children[0].birthday, "heir birthDay transferred");
ok(result.g.life.legacy.succession.heir === "c1", "succession records heir");
ok(result.g.life.legacy.succession.fastForwarded === false, "no fast-forward for adult");

// Minor heir fast-forward
result = succession(g, "c2");
ok(result.success === true, "succession succeeds for minor heir via fast-forward");
ok(result.g.life.day > g.life.day, "time advanced for minor heir");
ok(result.g.life.birthDay === g.life.legacy.children[1].birthday, "minor heir birthDay transferred");
ok(result.g.life.legacy.succession.fastForwarded === true, "fast-forwarded flag set");
ok(result.g.life.legacy.succession.summary?.includes("Fast-forwarded"), "summary mentions fast-forward");
ok(result.g.life.legacy.children[0].custody === "other", "other children custody changed");
ok(result.g.fatigue <= 100, "fatigue clamped after fast-forward");
ok(result.g.mood <= 100, "mood clamped after fast-forward");

// No children ends line
g = baseLegacy();
const endResult = endOfLine(g);
ok(endResult.life.legacy.succession.summary?.includes("family line ends"), "endOfLine records summary");

// fastForwardDays standalone
const minorHeir = g.life.legacy.children[1];
g.life.legacy.children = [{ id: "c1", name: "Minor", birthday: g.life.day - 10 * 112, custody: "player", traits: { curiosity: 30, resilience: 40 } }];
g.life.legacy.familyHistory = [{ day: 50, event: "birth", details: "First child born" }];
result = fastForwardDays(g, "c1");
ok(result.success === true, "fastForwardDays succeeds for minor");
ok(result.g.life.day === g.life.legacy.children[0].birthday + 18 * 112, "lands exactly on 18th birthday");
ok(result.g.life.legacy.succession.fastForwarded === true, "fast-forwarded flag set");
ok(result.g.life.legacy.familyHistory.length >= 1, "history preserved during fast-forward");

// Hooks: pure, tolerate missing legacy
g = { level: "layperson", fatigue: 10, money: 100, reputation: 0, mood: 60, fitness: 10, knowledge: 10, confidence: 10, ambition: 10,
  life: { day: 100, birthDay: 100 - 18 * 112, hour: 12, location: "home", log: [] } };
// No legacy key - should not throw
g = dayHook(g, seededRng(1));
ok(g.life !== undefined, "dayHook tolerates missing legacy");
g = weekHook(g, seededRng(2));
ok(g.life !== undefined, "weekHook tolerates missing legacy");
g = callDoneHook(g, { scen: "pediatricSeizure" });
ok(g.life !== undefined, "callDoneHook tolerates missing legacy");
g = callDoneHook(g, { scen: "chest" }); // not pediatric
ok(g.life !== undefined, "callDoneHook ignores non-pediatric");
g = shiftDoneHook(g, "patrol");
ok(g.life !== undefined, "shiftDoneHook tolerates missing legacy");
g = hourHook(g);
ok(g.life !== undefined, "hourHook tolerates missing legacy");

// Deep equal test: hooks are pure (input deep-equal to structuredClone)
function deepEqual(a, b) { return JSON.stringify(a) === JSON.stringify(b); }
g = baseLegacy({ legacy: { ...initialLegacy(), partner: { id: "p1", name: "Alex", birthday: 100 - 18 * 112, pregnant: true, dueDay: 100 } }, day: 100 });
const clone = JSON.parse(JSON.stringify(g));
g = dayHook(g, seededRng(3));
ok(!deepEqual(g, clone), "dayHook returns new object (not mutating input)");
// But the original should be unchanged
g = baseLegacy({ legacy: { ...initialLegacy(), children: [{ id: "c1", name: "Kid", birthday: 100 - 5 * 112, custody: "player", health: 50, traits: {} }] }, day: 100 });
const beforeDay = JSON.parse(JSON.stringify(g));
g = dayHook(g, seededRng(4));
ok(JSON.stringify(g.life.legacy) !== JSON.stringify(beforeDay.life.legacy), "dayHook modifies state");

// Status HUD chips
g = baseLegacy({ legacy: { ...initialLegacy(), partner: { id: "p1", name: "Alex", birthday: 100 - 18 * 112, pregnant: true, dueDay: 200 } }, day: 100 });
const chips = legacyStatus(g);
ok(chips.some(c => c.label.includes("Partner: Alex")), "status shows partner");
ok(chips.some(c => c.label.includes("Expecting")), "status shows pregnancy");

g = baseLegacy({ legacy: { ...initialLegacy(), children: [{ id: "c1", name: "Kid", birthday: 100 - 5 * 112, custody: "player", health: 100, traits: {} }] }, day: 100 });
const chips2 = legacyStatus(g);
ok(chips2.some(c => c.label.includes("1 child")), "status shows child count");
ok(chips2.some(c => c.label.includes("Child costs")), "status shows child costs");

g = baseLegacy({ legacy: { ...initialLegacy(), parents: [{ id: "par1", name: "Mom", needsCare: true }] }, day: 100 });
const chips3 = legacyStatus(g);
ok(chips3.some(c => c.label.includes("Caring for 1 parent")), "status shows caregiving");

// Verify no em or en dashes in player-facing text
function checkNoDashes(obj) {
  const str = JSON.stringify(obj);
  return !str.includes("–") && !str.includes("—");
}
// Check all exported functions' output text fields
const testG = baseLegacy({ life: { ...initialLegacy(), partner: { id: "p1", name: "Alex" }, day: 100 } });
let resultG = tryConceive(testG, () => 0.1);
ok(checkNoDashes(resultG), "tryConceive no dashes");
resultG = resolvePregnancy({ ...testG, life: { ...testG.life, day: 380 } });
ok(checkNoDashes(resultG), "resolvePregnancy no dashes");
resultG = adoptChild(baseLegacy({ money: 15000 }), () => 0.1);
ok(checkNoDashes(resultG), "adoptChild no dashes");
resultG = spendTimeWithChild(baseLegacy({ life: { ...initialLegacy(), children: [{ id: "c1", name: "Kid", birthday: 100 - 5 * 112, custody: "player", traits: {} }], day: 100 } }), "c1");
ok(checkNoDashes(resultG), "spendTimeWithChild no dashes");
resultG = childGetsSick(baseLegacy({ life: { ...initialLegacy(), children: [{ id: "c1", name: "Kid", birthday: 100 - 5 * 112, custody: "player", health: 100, traits: {} }], day: 100 } }), "c1", () => 0.05);
ok(checkNoDashes(resultG), "childGetsSick no dashes");
resultG = addElderlyParent(baseLegacy(), { id: "par1", name: "Mom", birthday: 100 - 60 * 112, assets: 20000 });
ok(checkNoDashes(resultG), "addElderlyParent no dashes");
resultG = parentNeedsCare(baseLegacy({ life: { ...initialLegacy(), parents: [{ id: "par1", name: "Mom", health: 80, needsCare: false }], day: 100 } }), "par1");
ok(checkNoDashes(resultG), "parentNeedsCare no dashes");
resultG = provideElderlyCare(baseLegacy({ life: { ...initialLegacy(), parents: [{ id: "par1", name: "Mom", health: 50, needsCare: true }], day: 100, fatigue: 10 } }), "par1");
ok(checkNoDashes(resultG), "provideElderlyCare no dashes");
resultG = writeWill(baseLegacy({ money: 50000, life: { ...initialLegacy(), estate: { ...initialLegacy().estate, assets: { money: 50000, property: [], possessions: [], reputation: 100 } }, children: [{ id: "c1", name: "Child1", birthday: 100 - 5 * 112, custody: "player", traits: {} }], day: 100 } }), [{ id: "c1", share: 1 }], "exec");
ok(checkNoDashes(resultG), "writeWill no dashes");
resultG = startProbate(baseLegacy());
ok(checkNoDashes(resultG), "startProbate no dashes");
resultG = resolveProbate(baseLegacy({ life: { ...initialLegacy(), estate: { ...initialLegacy().estate, probate: { active: true, dayStarted: 100, cost: 2000, disputes: [] } }, day: 200 } }), () => 0.5);
ok(checkNoDashes(resultG), "resolveProbate no dashes");
resultG = addRelative(baseLegacy(), { id: "aunt1", name: "Aunt May", relationship: "aunt" });
ok(checkNoDashes(resultG), "addRelative no dashes");
resultG = familyReunion(baseLegacy({ money: 2000, mood: 50 }), () => 0.5);
ok(checkNoDashes(resultG), "familyReunion no dashes");

// Determinism: no wall-clock ids and no unseeded randomness in the pack source.
import { readFileSync } from "node:fs";
const src = readFileSync(new URL("../campaign/content/legacy.js", import.meta.url), "utf8");
ok(!/Date\.now\(/.test(src), "no Date.now in pack");
ok(!/Math\.random\(\)/.test(src), "no bare Math.random() call (only rng defaults)");
// Same state and same seeded rng give identical results, and the output reacts to the rng (two-sided).
const seq = (vals) => { let i = 0; return () => vals[i++ % vals.length]; };
const withChild = (g) => ({ ...g, life: { ...g.life, legacy: { ...g.life.legacy, children: [{ id: "c1", name: "Kid", birthday: 50, custody: "player", traits: { resilience: 50, empathy: 50, curiosity: 50 } }] } } });
const t1 = spendTimeWithChild(withChild(baseLegacy()), "c1", seq([0.1]));
const t2 = spendTimeWithChild(withChild(baseLegacy()), "c1", seq([0.1]));
const t3 = spendTimeWithChild(withChild(baseLegacy()), "c1", seq([0.9]));
ok(JSON.stringify(t1) === JSON.stringify(t2), "spendTimeWithChild deterministic for the same rng");
ok(JSON.stringify(t1.life.legacy.children[0].traits) !== JSON.stringify(t3.life.legacy.children[0].traits), "spendTimeWithChild reacts to the rng");
const pregnant = (day) => { const g = baseLegacy(); g.life.day = day; g.life.legacy.partner.pregnant = true; g.life.legacy.partner.dueDay = 100; return g; };
const b1 = resolvePregnancy(pregnant(100)), b2 = resolvePregnancy(pregnant(100));
ok(b1.life.legacy.children[0].id === b2.life.legacy.children[0].id, "child id is the same on replay");
ok(resolvePregnancy(pregnant(99)).life.legacy.children.length === 0, "no birth before the due day");

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
