// The credit union's checking account is the same balance the player spends, and a
// transfer to savings moves both the spendable balance and the savings row.
import pack from "../campaign/content/finance.js";
import { newLife, doActivity, workShift } from "../campaign/life.js";
import { bankSummary, stationRows, receipt, blockFor } from "../sim3d/story/bank/model.js";

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log("FAIL", m); } };

const base = (money = 200, overrides = {}) => ({
  money, debt: 0, level: "layperson",
  life: {
    ...newLife("workforce"), day: 60, hour: 10, location: "bank",
    finance: {
      checking: 0, savings: 0, sweepPct: 0, payLog: [],
      housing: { type: "rent", rent: 150, mortgage: null, equity: 0, missedPayments: 0, foreclosureNotice: false },
      creditScore: 650, creditHistory: [], subscriptions: [], goals: [],
      emergencyTargetMonths: 3, paydayLoan: null, gambling: { addiction: 0, lastSession: 0 },
      collections: [], statementDay: null,
      ...overrides,
    },
  },
});

// A transfer writes the same spendable balance the rest of the game reads.
{
  const g = base(200);
  const next = doActivity(g, "transferFunds", () => 0.5);
  ok(next.money === 75, `transfer removes the moved amount from spending money (${next.money})`);
  ok(next.life.finance.checking === next.money, "checking and spending money stay one balance");
  ok(next.life.finance.savings === 125, `transfer lands in savings (${next.life.finance.savings})`);
  const sum = bankSummary(next);
  ok(sum.checking === 75 && sum.savings === 125, "the bank summary shows the transfer in both balances");
  const rows = stationRows(sum, "atm");
  ok(rows.some(([label, value]) => label === "Checking" && value === "$75.00"), "cash machine shows checking at $75.00");
  ok(rows.some(([label, value]) => label === "Savings" && value === "$125.00"), "cash machine shows savings at $125.00");
  ok(!rows.some(([label]) => label === "Money on hand"), "cash machine no longer lists a separate money balance");
  const lines = receipt(g, next).join(" | ");
  ok(/Checking: \$200\.00 to \$75\.00/.test(lines), "receipt shows the checking change");
  ok(/Savings: \$0\.00 to \$125\.00/.test(lines), "receipt shows the savings change");
}

// Spending outside the bank uses the same balance the bank shows.
{
  const g = base(200, { checking: 999 });
  const spent = { ...g, money: 40 };
  ok(bankSummary(spent).checking === 40, "bank summary reads the money actually available to spend");
  ok(stationRows(bankSummary(spent), "atm").some(([, value]) => value === "$40.00"), "cash machine rows read the spendable balance");
  const empty = { ...g, money: 0, life: { ...g.life, finance: { ...g.life.finance, checking: 500 } } };
  const transfer = pack.activities.find((a) => a.id === "transferFunds");
  ok(blockFor(transfer, empty) === "Your checking account is empty", "transfer is blocked when the spendable balance is empty");
}

// The bank's own weekly hook leaves the one spendable balance and savings in step.
{
  const g = base(100, { checking: 0, savings: 25, sweepPct: 20 });
  const next = pack.hooks.week(g);
  ok(next.money === 100 && next.life.finance.checking === 100, "a bank week hook keeps spending money equal to checking");
  ok(next.life.finance.savings === 25, "a bank week hook leaves savings unchanged when there is no transfer");
  const swept = doActivity({ ...g, money: 200 }, "setSweep", () => 0.5);
  ok(swept.money === 200 && swept.life.finance.checking === 200, "changing auto-sweep does not split the spendable balance");
}

// Auto-sweep moves part of each shift wage to savings without splitting the one balance.
{
  const rng = Math.random;
  Math.random = () => 0.999;
  try {
    const shifted = (sweepPct, savings = 0) => ({
      ...base(200, { sweepPct, savings }),
      knowledge: 14,
      life: {
        ...base(200, { sweepPct, savings }).life,
        day: 60, hour: 18, location: "gym", jobs: ["cprAide"], certs: ["firstaid"],
      },
    });
    const swept = workShift(shifted(10), "cprAide");
    ok(swept.money === 243.2, `a $48 wage with 10% sweep leaves $243.20 to spend (${swept.money})`);
    ok(swept.life.finance.checking === swept.money, "checking stays equal to spending money after the sweep");
    ok(swept.life.finance.savings === 4.8, `a $48 wage with 10% sweep adds $4.80 to savings (${swept.life.finance.savings})`);
    const zero = workShift(shifted(0, 25), "cprAide");
    ok(zero.money === 248, `a $48 wage with 0% sweep leaves the full wage to spend (${zero.money})`);
    ok(zero.life.finance.checking === 248, "0% sweep keeps checking equal to spending money");
    ok(zero.life.finance.savings === 25, "0% sweep leaves savings unchanged");
  } finally {
    Math.random = rng;
  }
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
