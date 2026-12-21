// Money, rent and mood regressions from the 2026-12-14 Zero-To-Hero click-test.
import { newLife, applyEffects, advance, applyJob, doActivity, wait, workShift, startableShift, RENT } from "../campaign/life.js";
import { resolveEvent, choiceBlock, eventById } from "../campaign/storyEvents.js";
import arcs, { arcsOf } from "../campaign/content/arcs.js";

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log("FAIL", m); } };
const g = (o = {}, life = {}) => ({ level: "none", reputation: 0, money: 500, debt: 0, fatigue: 0, knowledge: 10, confidence: 10, fitness: 10, ambition: 10,
  ...o, life: { ...newLife("workforce"), ...life } });
const rng = () => 0.99;
const overRent = (n) => advance(n, 24 * (n.life.rentDueDay + 1 - n.life.day), { asleep: true, rng });

// Missed rent stays owed, plus the fee; paying clears it.
const missed = overRent(g({ money: 0 }));
ok(missed.life.rentOwed === RENT + 25, `missed week owes rent and fee (${missed.life.rentOwed})`);
const twice = overRent(missed);
ok(twice.life.rentOwed === 2 * RENT + 50, `two missed weeks (${twice.life.rentOwed})`);
const caught = overRent({ ...missed, money: 1000 });
ok(caught.life.rentOwed === 0 && caught.money === 1000 - (2 * RENT + 25), `catching up pays arrears and the week (${caught.money})`);

// The eviction arc reads the same number.
let a = arcs.hooks.day(missed, rng);
ok(arcsOf(a).eviction === "open" && arcsOf(a).arrears === missed.life.rentOwed, "arc mirrors rentOwed");
const paid = arcs.activities.find((x) => x.id === "arcEvPay").run({ ...a, money: 500 }, rng);
ok(paid.life.rentOwed === 0 && paid.money === 500 - (RENT + 25) && arcsOf(paid).eviction === "resolved", "paying through the arc clears rent");
ok(arcsOf(arcs.hooks.day(g(), rng)).eviction !== "open", "no arc when nothing is owed");

// No float money; overflow to debt is logged.
let f = applyEffects(g({ money: 40.14 }), { money: -9.1 }, "Test.");
ok(f.money === 31.04, `whole cents (${f.money})`);
f = applyEffects(g({ money: 10 }), { money: -300 }, "Car trouble.");
ok(f.money === 0 && f.debt === 290 && /payment plan/.test(f.life.log.at(-1).text), "forced bill goes to debt with a line");
ok(!applyEffects(g(), { money: -5 }, "x").life.log.some((l) => /payment plan/.test(l.text)), "no line when affordable");

// Voluntary story spending needs cash.
const i = eventById("sea_fall_start").choices.findIndex((c) => c.effects?.money < 0);
ok(choiceBlock(g({ money: 500 }), "sea_fall_start", i) === null, "affordable choice is open");
const flyerBroke = g({ money: 0 });
ok(/Costs \$60/.test(choiceBlock(flyerBroke, "flyer", 0) || ""), "broke: class sign-up is blocked with the price");
ok(choiceBlock(flyerBroke, "flyer", 1) === null, "the free choice stays open");
const refused = resolveEvent(flyerBroke, "flyer", 0);
ok(refused.ambition === 10 && !refused.life.course && /could not sign up/.test(refused.life.log.at(-1).text), "refused sign-up says why and grants nothing");
ok(resolveEvent(g(), "flyer", 0).life.course?.id === "firstaid", "with money the sign-up works");

// "Straight to rent" sets money aside and the next rent charge uses it.
const put = resolveEvent(g({ money: 200 }), "home_first_paycheck", 1);
ok(put.money === 50 && put.life.rentFund === RENT, `set aside (${put.money}, ${put.life.rentFund})`);
const used = overRent({ ...put, money: 0 });
ok(used.life.rentOwed === 0 && used.life.rentFund === 0, "rent fund covers the week");

// Mood: an ordinary week holds up, neglect does not.
let n = g({ money: 3000 });
n = applyJob(n, "stocker");
const at = (location) => { n = { ...n, life: { ...n.life, location } }; };
while (n.life.day < newLife().day + 7) {
  at("home"); n = doActivity(n, "cook", rng);
  n = wait(n, Math.max(0, 13 - n.life.hour)); at("home"); n = doActivity(n, "cook", rng);
  n = wait(n, Math.max(0, 18 - n.life.hour)); at("grocery"); if (startableShift(n.life)) n = workShift(n, "stocker");
  at("home"); n = doActivity(n, "cook", rng); at("home"); n = doActivity(n, "sleep", rng);
}
ok(n.life.mood >= 40, `ordinary week keeps mood (${n.life.mood.toFixed(0)})`);
let bad = g();
for (let d = 0; d < 4; d++) bad = advance(bad, 24, { rng });
ok(bad.life.mood < 20, `neglect still sinks mood (${bad.life.mood.toFixed(0)})`);
ok(bad.life.log.filter((l) => /feeling low/.test(l.text)).length === 1, "one low-mood warning, not one per tick");

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
