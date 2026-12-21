import pack, { PRICE, DOWN_RATE, CLOSING_RATE, SELL_FEE, weeklyPayment, propertyOf, valueOf, repairCost } from "../campaign/content/property.js";
import { rngOf, base, harness, structural, runAll } from "./_packKit.mjs";
const { ok, done } = harness("property");
const act = (id) => pack.activities.find((a) => a.id === id);
const owner = (home = {}) => base({ money: 20000, life: { property: { home: { price: PRICE, mortgage: 142500, age: 0, condition: 90, repairs: 0, alarm: false, insured: false, renos: 0, tenant: null, missed: 0, ...home }, outageDays: 0 } } });

structural(ok, pack);
runAll(ok, pack, owner({ repairs: 1 }));

// 1. Buy gated by cash, charges down plus closing, sets the loan.
ok(act("propBuy").block(base({ money: 100 })) !== null, "cannot buy without the down payment");
const bought = act("propBuy").run(base({ money: 20000 }), rngOf(1));
ok(bought.money === 20000 - PRICE * (DOWN_RATE + CLOSING_RATE) && propertyOf(bought).home.mortgage === PRICE * (1 - DOWN_RATE), "buy charges down and closing and sets the mortgage");
ok(act("propBuy").block(bought) !== null, "cannot buy twice");
// Amortization sanity: $142,500 at 6.5 percent over 30 years is about $900 a month.
ok(Math.abs(weeklyPayment(142500) * 52 / 12 - 900.7) < 2, "weekly payment matches the amortization formula");
const sold = act("propSell").run(owner(), rngOf(1));
ok(Math.abs(sold.money - (20000 + valueOf(owner().life.property.home) * (1 - SELL_FEE) - 142500)) < 1 && propertyOf(sold).home === null, "sale nets value less fee less loan");
ok(act("propSell").block(base()) !== null, "cannot sell what you do not own");

// 2. Landlord: screening removes the destructive tenant; quick rental can get one.
let destructive = 0, screenedDestructive = 0;
for (let s = 1; s <= 60; s++) {
  if (propertyOf(act("propTenantQuick").run(owner(), rngOf(s))).home.tenant.trait === "destructive") destructive++;
  if (propertyOf(act("propTenantScreen").run(owner(), rngOf(s))).home.tenant.trait === "destructive") screenedDestructive++;
}
ok(destructive > 5 && screenedDestructive === 0, "screening never yields a destructive tenant, quick rental sometimes does");
const rented = act("propTenantQuick").run(owner(), rngOf(1));
ok(act("propTenantQuick").block(rented) !== null, "one tenant at a time");
const reliable = owner({ tenant: { trait: "reliable" } });
const wk = pack.hooks.week(reliable, () => 0.99);
ok(wk.money > pack.hooks.week(owner(), () => 0.99).money, "tenant rent adds income");
let lateWeeks = 0; for (let s = 1; s <= 40; s++) { const r = pack.hooks.week(owner({ tenant: { trait: "slowPayer" } }), rngOf(s)); if (r.money < pack.hooks.week(reliable, () => 0.99).money) lateWeeks++; }
ok(lateWeeks > 8 && lateWeeks < 40, "slow payer misses rent about half the weeks");
const dest = pack.hooks.week(owner({ tenant: { trait: "destructive" } }), () => 0.99);
ok(propertyOf(dest).home.condition < 90, "destructive tenant wears down the condition");

// 3. Maintenance failures scale with age.
const failRate = (age) => { let n = 0; for (let s = 1; s <= 200; s++) if (propertyOf(pack.hooks.week(owner({ age }), rngOf(s))).home.repairs > 0) n++; return n; };
ok(failRate(200) > failRate(0), "older homes fail more often");
ok(repairCost({ age: 200 }) > repairCost({ age: 0 }), "older homes cost more to repair");
const fixed = act("propRepair").run(owner({ repairs: 1, condition: 70 }), rngOf(1));
ok(propertyOf(fixed).home.repairs === 0 && propertyOf(fixed).home.condition === 82 && fixed.money < 20000, "repair spends money, clears the failure, restores condition");
ok(act("propRepair").block(owner()) !== null, "no repair without a failure");

// 4. Renovation: value up; scams fire without the permit more often; permit costs more.
const reno = act("propRenovate").run(owner(), () => 0.9);
ok(propertyOf(reno).home.renos === 1 && valueOf(propertyOf(reno).home) > valueOf(owner().life.property.home), "renovation raises value");
const scammed = act("propRenovateNoPermit").run(owner(), () => 0.1);
ok(propertyOf(scammed).home.renos === 0 && scammed.money === 20000 - 6000, "unpermitted scam takes the money for no value");
const safe = act("propRenovate").run(owner(), () => 0.1); // 0.1 > 0.05 permit scam rate
ok(propertyOf(safe).home.renos === 1, "the permit protects against a borderline scam roll");

// 5. Utilities and outage blocking.
const outage = { ...owner(), life: { ...owner().life, property: { ...owner().life.property, outageDays: 2 } } };
ok(act("propRenovate").block(outage) !== null && act("propRenovate").block(owner()) === null, "outage blocks renovation");
ok(propertyOf(pack.hooks.day(outage)).outageDays === 1, "outage counts down daily");
ok(pack.hooks.week(owner(), () => 0.99).money < 20000, "bills come out of cash weekly");

// 6. Security: alarm cuts burglaries by the documented factor.
const burglary = (alarm) => { let n = 0; for (let s = 1; s <= 3000; s++) { const o = pack.hooks.week(owner({ alarm }), rngOf(s)); if (o.life.log.some((l) => /breaks into/.test(l.text))) n++; } return n; };
const noAlarm = burglary(false), withAlarm = burglary(true);
ok(withAlarm < noAlarm * 0.65 && withAlarm > 0, `alarm cuts burglary (${noAlarm} vs ${withAlarm})`);

// 7. Disasters: insured homes are paid, uninsured are not.
const quake = (insured) => { for (let s = 1; s < 5000; s++) { const o = pack.hooks.week(owner({ insured }), rngOf(s)); if (o.life.log.some((l) => /Storm damage/.test(l.text))) return o; } return null; };
const ins = quake(true), unins = quake(false);
ok(ins && unins && ins.life.log.some((l) => /Insurance pays/.test(l.text)) && unins.life.log.some((l) => /no insurance/.test(l.text)), "insurance pays, no insurance denies");

// Foreclosure after repeated missed payments.
const broke = base({ money: 0, life: { property: { home: { ...owner().life.property.home, missed: 2 }, outageDays: 0 } } });
ok(propertyOf(pack.hooks.week(broke, () => 0.99)).home === null, "third missed payment forecloses");
ok(pack.status(owner({ repairs: 1 })).length === 2 && pack.status(base()).length === 0, "status shows equity and repairs, nothing without a home");
done();
