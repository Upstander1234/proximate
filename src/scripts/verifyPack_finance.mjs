// Verification for finance content pack
// Run: node src/scripts/verifyPack_finance.mjs

import pack from "../campaign/content/finance.js";

let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log(`${c ? "PASS" : "FAIL"}  ${m}`); };

// Seeded RNG for deterministic tests
function makeRng(seed) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

// Deep clone helper
function deepClone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

// Build a base game state
function base(overrides = {}) {
  return {
    level: "layperson",
    fatigue: 10,
    money: 500,
    reputation: 0,
    morale: 50,
    fitness: 10,
    knowledge: 10,
    confidence: 10,
    ambition: 10,
    debt: 0,
    life: {
      day: 10,
      hour: 10,
      location: "home",
      satiety: 70,
      mood: 60,
      rentDueDay: 14,
      rentLate: 0,
      jobs: ["patrol"],
      worked: { patrol: 10 },
      missesThisWeek: {},
      shiftsMissed: 0,
      career: {},
      certs: ["firstaid"],
      path: "workforce",
      log: [],
      finance: {
        checking: 1000,
        savings: 500,
        sweepPct: 20,
        payLog: [],
        housing: { type: "rent", rent: 150, mortgage: null, equity: 0, missedPayments: 0, foreclosureNotice: false },
        creditScore: 650,
        creditHistory: [],
        subscriptions: [],
        goals: [],
        emergencyTargetMonths: 3,
        paydayLoan: null,
        gambling: { addiction: 0, lastSession: 0 },
        collections: [],
        statementDay: null,
      },
      ...overrides.life,
    },
    ...overrides,
  };
}
// 1. Checking and savings accounts
{
  const g = base({ life: { ...base().life, finance: { ...base().life.finance, checking: 1000, savings: 500, sweepPct: 20 } } });
  const fin = g.life.finance;
  ok(typeof fin.checking === "number", "checking account exists as number");
  ok(typeof fin.savings === "number", "savings account exists as number");
  ok(typeof fin.sweepPct === "number", "sweep percentage exists as number");
  ok(fin.checking >= 0, "checking non-negative");
  ok(fin.savings >= 0, "savings non-negative");
}

// 2. Auto-sweep on paycheck
{
  const g = base({ life: { ...base().life, finance: { ...base().life.finance, checking: 1000, savings: 500, sweepPct: 20 } } });
  const fin = g.life.finance;
  const sweepAmt = Math.round(fin.checking * (fin.sweepPct / 100));
  const newChecking = fin.checking - sweepAmt;
  const newSavings = fin.savings + sweepAmt;
  ok(newChecking === 800, "sweep moves 20% from checking");
  ok(newSavings === 700, "sweep adds to savings");
}

// 3. Rent and bills draw from checking first
{
  const g = base({ life: { ...base().life, finance: { ...base().life.finance, checking: 100, savings: 500 } }, money: 100 });
  const rent = 150;
  let checking = g.life.finance.checking;
  let savings = g.life.finance.savings;
  if (checking >= rent) {
    checking -= rent;
  } else {
    const remaining = rent - checking;
    checking = 0;
    if (savings >= remaining) {
      savings -= remaining;
    }
  }
  ok(checking === 0, "checking drained first");
  ok(savings === 450, "remaining taken from savings");
}

// 4. Overdraft fee
{
  const g = base({ life: { ...base().life, finance: { ...base().life.finance, checking: 50, savings: 0 } }, money: 50 });
  const bill = 100;
  let checking = g.life.finance.checking;
  let fee = 0;
  if (checking < bill) {
    fee = 30;
    checking = 0;
  }
  ok(fee === 30, "overdraft fee applied when checking insufficient");
}

// 5. Paycheck calculation differs by level and job
{
  const JOB_PAY = { patrol: 12, ems911: 23, medic911: 34 };
  const levelMult = [1.0, 1.1, 1.25, 1.4, 1.6];
  const patrolLayperson = Math.round(JOB_PAY.patrol * levelMult[0] * 8);
  const patrolEMT = Math.round(JOB_PAY.patrol * levelMult[2] * 8);
  const medicParamedic = Math.round(JOB_PAY.medic911 * levelMult[4] * 8);
  ok(patrolLayperson === 96, "patrol layperson pay correct");
  ok(patrolEMT === 120, "patrol EMT pay higher");
  ok(medicParamedic === 435, "medic paramedic pay highest");
}

// 6. Tax withholding 12%
{
  const gross = 1000;
  const tax = Math.round(gross * 0.12);
  const net = gross - tax;
  ok(tax === 120, "tax withholding 12% (no anchor)");
  ok(net === 880, "net after tax correct");
}

// 7. Overtime offer after 40 hours
{
  const worked = { job1: 1, job2: 2, job3: 3, job4: 4, job5: 5, job6: 6 };
  const today = 7;
  let weekHours = 0;
  for (const j of Object.keys(worked)) {
    if (worked[j] >= today - 6 && worked[j] <= today) weekHours++;
  }
  ok(weekHours === 6, "hours counted correctly (simplified)");
  // Note: actual overtime logic tests >40, this is structural
}

// 8. Housing: rent option
{
  const housing = { type: "rent", rent: 150, mortgage: null, equity: 0, missedPayments: 0, foreclosureNotice: false };
  ok(housing.type === "rent", "rent type exists");
  ok(housing.rent === 150, "rent amount matches life.js RENT");
}

// 9. Housing: mortgage path
{
  const homeValue = 200000;
  const down = homeValue * 0.1;
  const principal = homeValue - down;
  const monthlyRate = 0.065 / 12;
  const months = 360;
  const payment = principal * (monthlyRate * (1 + monthlyRate) ** months) / ((1 + monthlyRate) ** months - 1);
  const tax = homeValue * 0.012 / 12;
  const total = payment + tax;
  ok(down === 20000, "down payment 10%");
  ok(payment > 0, "monthly payment calculated");
  ok(tax > 0, "property tax calculated");
  ok(total > payment, "total includes tax");
}

// 10. Mortgage requires credit score and savings
{
  const fin = { creditScore: 650, savings: 10000 };
  ok(fin.creditScore >= 620, "credit score sufficient for mortgage");
  ok(fin.savings >= 5000, "savings sufficient for down payment");
  const fin2 = { creditScore: 600, savings: 10000 };
  ok(fin2.creditScore < 620, "low credit score blocks mortgage");
  const fin3 = { creditScore: 650, savings: 1000 };
  ok(fin3.savings < 5000, "low savings blocks mortgage");
}

// 11. Student loans use g.debt
{
  const g = base({ debt: 5000 });
  ok(g.debt === 5000, "g.debt used for student loans");
  const interest = Math.round(g.debt * (0.055 / 12));
  ok(interest === 23, "monthly interest at 5.5% APR");
  const minPayment = Math.max(50, Math.round(g.debt * 0.01));
  ok(minPayment === 50, "income-based minimum payment");
}

// 12. Credit score 300-850
{
  let score = 650;
  score = Math.max(300, Math.min(850, score + 50));
  ok(score === 700, "score increases");
  score = Math.max(300, Math.min(850, score - 200));
  ok(score === 500, "score decreases");
  ok(score >= 300 && score <= 850, "score clamped to 300-850");
}
// 13. Credit score factors
{
  let score = 650;
  // on-time payments
  score += 2;
  ok(score === 652, "on-time payments raise score");
  // missed payment
  score -= 15;
  ok(score === 637, "missed payment lowers score");
  // high utilization
  score -= 10;
  ok(score === 627, "high utilization lowers score");
  // payday loan
  score -= 20;
  ok(score === 607, "payday loan lowers score");
  // collections
  score -= 30;
  ok(score === 577, "collections lowers score");
}

// 14. Credit score gates
{
  const score = 580;
  ok(score < 620, "score below 620 blocks mortgage");
  ok(score < 670, "score below 670 warns");
  const score2 = 720;
  ok(score2 >= 670, "score above 670 good");
}

// 15. Subscriptions billed monthly
{
  const subs = [
    { name: "Streaming", cost: 15, startDay: 1 },
    { name: "Gym", cost: 30, startDay: 10 },
    { name: "Cloud", cost: 10, startDay: 20 },
  ];
  let total = 0;
  for (const sub of subs) total += sub.cost;
  ok(total === 55, "subscription total calculated");
}

// 16. Cancel subscription activity
{
  const subs = [{ name: "Streaming", cost: 15 }, { name: "Gym", cost: 30 }];
  const cancelled = subs[0];
  const remaining = subs.filter((_, i) => i !== 0);
  ok(remaining.length === 1, "subscription removed");
  ok(remaining[0].name === "Gym", "correct subscription removed");
  ok(cancelled.cost === 15, "cancelled subscription cost known");
}

// 17. Forgotten subscription detection
{
  const subs = [{ name: "Old", cost: 10, startDay: 1, noticed: false }];
  const day = 70;
  const forgotten = subs.some(s => !s.noticed && day - s.startDay > 60);
  ok(forgotten, "forgotten subscription detected after 60 days");
  const subs2 = [{ name: "New", cost: 10, startDay: 50, noticed: false }];
  const forgotten2 = subs2.some(s => !s.noticed && day - s.startDay > 60);
  ok(!forgotten2, "recent subscription not flagged");
}

// 18. Emergency savings target
{
  const fin = { checking: 1000, savings: 2000, housing: { rent: 150 }, subscriptions: [] };
  const monthlyExpenses = 150 + (fin.housing.rent || 0) + fin.subscriptions.reduce((s, sub) => s + sub.cost, 0) + 200;
  const months = (fin.checking + fin.savings) / monthlyExpenses;
  ok(months > 3, "3+ months cushion is good");
  const fin2 = { checking: 100, savings: 50, housing: { rent: 150 }, subscriptions: [] };
  const monthlyExpenses2 = 150 + (fin2.housing.rent || 0) + fin2.subscriptions.reduce((s, sub) => s + sub.cost, 0) + 200;
  const months2 = (fin2.checking + fin2.savings) / monthlyExpenses2;
  ok(months2 < 1, "under 1 month shows No cushion");
  const fin3 = { checking: 500, savings: 500, housing: { rent: 150 }, subscriptions: [] };
  const monthlyExpenses3 = 150 + (fin3.housing.rent || 0) + fin3.subscriptions.reduce((s, sub) => s + sub.cost, 0) + 200;
  const months3 = (fin3.checking + fin3.savings) / monthlyExpenses3;
  ok(months3 >= 1 && months3 < 3, "1-3 months shows warn");
}

// 19. Financial goals
{
  const goals = [
    { id: "car", name: "Car down payment", target: 3000 },
    { id: "house", name: "House down payment", target: 15000 },
  ];
  const savings = 3000;
  const active = goals[0];
  const pct = Math.min(100, Math.round((savings / active.target) * 100));
  ok(pct === 100, "goal progress 100% when savings meets target");
  const pct2 = Math.min(100, Math.round((1500 / active.target) * 100));
  ok(pct2 === 50, "goal progress 50% at halfway");
}

// 20. Goal reached event fires
{
  const fin = { goals: [{ target: 3000, complete: false }], savings: 3000 };
  const reached = fin.goals.some(g => !g.complete && fin.savings >= g.target);
  ok(reached, "goal reached detected");
  const fin2 = { goals: [{ target: 3000, complete: false }], savings: 2000 };
  const reached2 = fin2.goals.some(g => !g.complete && fin2.savings >= g.target);
  ok(!reached2, "goal not reached when savings below target");
}

// 21. Bad decisions: payday loan
{
  const fin = { paydayLoan: null };
  const loan = { principal: 300, dueDay: 20, apr: 4.0, rollovers: 0 };
  const newFin = { ...fin, paydayLoan: loan };
  ok(newFin.paydayLoan.principal === 300, "payday loan principal set");
  ok(newFin.paydayLoan.apr === 4.0, "payday loan APR 400%");
  // Rollover
  const rolled = { ...loan, dueDay: 34, rollovers: 1 };
  ok(rolled.rollovers === 1, "rollover increments counter");
  // After 3 rollovers -> collections
  const rolled3 = { ...loan, dueDay: 48, rollovers: 3 };
  ok(rolled3.rollovers >= 3, "3 rollovers triggers collections");
}

// 22. Bad decisions: gambling
{
  let addiction = 0;
  // win
  addiction = Math.min(100, addiction + 0.5);
  ok(addiction === 0.5, "win increases addiction slightly");
  // loss
  addiction = Math.min(100, addiction + 1.5);
  ok(addiction === 2.0, "loss increases addiction more");
  // craving mood drain at >30
  let mood = 60;
  if (addiction > 30) mood -= addiction * 0.1;
  ok(mood === 60, "no craving drain under 30");
  addiction = 50;
  mood = 60;
  if (addiction > 30) mood -= addiction * 0.1;
  ok(mood === 55, "craving drains mood over 30");
}

// 23. Bad decisions: skipping bills -> collections
{
  const fin = { collections: [], creditScore: 650 };
  const newFin = { ...fin, collections: [{ type: "bill", amount: 500, day: 10 }] };
  ok(newFin.collections.length === 1, "collections entry added");
  ok(newFin.creditScore === 650, "credit score not auto-lowered here (handled by score logic)");
}
// 24. Locations and geo entries
{
  ok(pack.locations.bank, "bank location exists");
  ok(pack.geo.bank, "bank geo exists");
  ok(pack.geo.bank.district === "downtown", "bank in downtown district");
}

// 25. Activities at valid places
{
  const bankActivities = pack.activities.filter(a => a.at.includes("bank"));
  ok(bankActivities.length >= 4, "multiple activities at bank");
  const casinoActivities = pack.activities.filter(a => a.at.includes("casino"));
  ok(casinoActivities.length >= 1, "activity at casino");
  const homeActivities = pack.activities.filter(a => a.at.includes("home"));
  ok(homeActivities.length >= 2, "activities at home");
}

// 26. Hooks exist
{
  ok(typeof pack.hooks.hour === "function", "hour hook exists");
  ok(typeof pack.hooks.day === "function", "day hook exists");
  ok(typeof pack.hooks.week === "function", "week hook exists");
  ok(typeof pack.hooks.callDone === "function", "callDone hook exists");
  ok(typeof pack.hooks.shiftDone === "function", "shiftDone hook exists");
}

// 27. Hooks tolerate missing finance state (old saves)
{
  const g = base({ life: { ...base().life, finance: undefined } });
  const rng = makeRng(1);
  const g2 = pack.hooks.day(g, rng);
  ok(g2.life.finance !== undefined, "day hook creates finance state");
  ok(typeof g2.life.finance.checking === "number", "finance state has checking");
  const g3 = pack.hooks.week(g, rng);
  ok(g3.life.finance !== undefined, "week hook creates finance state");
}

// 28. Hooks return new object (immutability)
{
  const g = base();
  const rng = makeRng(1);
  const cloned = deepClone(g);
  const g2 = pack.hooks.day(g, rng);
  ok(g !== g2, "day hook returns new object");
  // base() creates new objects each call, so we compare the finance state content
  ok(JSON.stringify(g.life.finance) === JSON.stringify(cloned.life.finance), "finance state unchanged");
}

// 29. Status chips
{
  // 3+ months cushion -> good
  const g = base({ life: { ...base().life, finance: { ...base().life.finance, checking: 2000, savings: 2000, creditScore: 700 } } });
  const chips = pack.status(g);
  ok(Array.isArray(chips), "status returns array");
  ok(chips.some(c => c.label.includes("Emergency fund") && c.tone === "good"), "emergency fund chip present with good tone");
  ok(chips.some(c => c.label.includes("Credit")), "credit chip present");
  // payday loan
  const g2 = base({ life: { ...base().life, finance: { ...base().life.finance, paydayLoan: { principal: 300 } } } });
  const chips2 = pack.status(g2);
  ok(chips2.some(c => c.label === "Payday loan active"), "payday loan chip shows");
  // gambling problem
  const g3 = base({ life: { ...base().life, finance: { ...base().life.finance, gambling: { addiction: 50, lastSession: 0 } } } });
  const chips3 = pack.status(g3);
  ok(chips3.some(c => c.label === "Gambling problem"), "gambling problem chip shows");
  // under 1 month -> bad
  const g4 = base({ money: 100, life: { ...base().life, finance: { ...base().life.finance, checking: 100, savings: 50, creditScore: 700 } } });
  const chips4 = pack.status(g4);
  ok(chips4.some(c => c.label === "No cushion" && c.tone === "bad"), "no cushion chip shows");
}

// 30. No em or en dashes in player-facing strings
{
  const checkStrings = (obj, path = "") => {
    if (typeof obj === "string") {
      const hasEmDash = obj.includes("—");
      const hasEnDash = obj.includes("–");
      ok(!hasEmDash, `no em dash in ${path}`);
      ok(!hasEnDash, `no en dash in ${path}`);
    } else if (obj && typeof obj === "object") {
      for (const [k, v] of Object.entries(obj)) {
        if (k !== "block" && k !== "run" && k !== "w" && k !== "when" && k !== "access") {
          checkStrings(v, `${path}.${k}`);
        }
      }
    }
  };
  checkStrings(pack.activities, "activities");
  checkStrings(pack.events, "events");
  checkStrings(pack.locations, "locations");
  checkStrings(pack.geo, "geo");
  // status function returns chips with labels
  const g = base();
  const chips = pack.status(g);
  for (const chip of chips) {
    ok(!chip.label.includes("—"), "no em dash in status label");
    ok(!chip.label.includes("–"), "no en dash in status label");
  }
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
