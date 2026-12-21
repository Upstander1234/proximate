// Finance content pack for Zero-To-Hero life simulation.
// Implements banking, paychecks, housing, loans, credit, subscriptions, goals, and bad decisions.

import { E, lvl } from "../events/dsl.js";

const FINANCE_ID = "finance";

function financeOf(g) {
  return g?.life?.finance || {
    checking: 0,
    savings: 0,
    sweepPct: 0,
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
  };
}

function withFinance(g, finance) {
  return { ...g, life: { ...g.life, finance } };
}

function addLog(g, text) {
  const life = { ...g.life, log: [...(g.life.log || []), { day: g.life.day, hour: g.life.hour, text }] };
  return { ...g, life };
}

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}
export const locations = {
  bank: {
    name: "Northwood Credit Union",
    hours: [9, 17],
    blurb: "Checking, savings, loans, and a free coffee machine in the lobby.",
    access: () => null,
  },
  // dealership is in life.js LOCATIONS and casino in the addiction pack; the activities below use them.
};

export const geo = {
  bank: { x: 1.8, y: -0.3, district: "downtown" },
};
export const activities = [
  {
    id: "bankVisit",
    at: ["bank"],
    name: "Visit the credit union",
    hours: 0.5,
    needs: { energy: 10 },
    effects: { mood: 1 },
    desc: "Check balances, move money, or talk to a loan officer.",
    panel: "bank",
  },
  {
    id: "openSavings",
    at: ["bank"],
    name: "Open a savings account",
    hours: 0.25,
    needs: { energy: 10 },
    effects: {},
    desc: "Start a savings account and set an auto-sweep percentage.",
    block: (g) => {
      const fin = financeOf(g);
      if (fin.savings > 0) return "You already have a savings account";
      return null;
    },
    run: (g) => {
      const fin = { ...financeOf(g), savings: 0, sweepPct: 10 };
      return withFinance(g, fin);
    },
  },
  {
    id: "setSweep",
    at: ["bank"],
    name: "Set auto-sweep percentage",
    hours: 0.25,
    needs: { energy: 10 },
    effects: {},
    desc: "Choose what percent of each paycheck goes to savings.",
    block: (g) => {
      const fin = financeOf(g);
      if (fin.savings === 0 && fin.checking === 0) return "Open an account first";
      return null;
    },
    run: (g) => {
      const fin = { ...financeOf(g), sweepPct: clamp(Math.round(10 + Math.random() * 40), 0, 100) };
      return withFinance(g, fin);
    },
  },
  {
    id: "transferFunds",
    at: ["bank"],
    name: "Transfer between accounts",
    hours: 0.25,
    needs: { energy: 10 },
    effects: {},
    desc: "Move money between checking and savings.",
    run: (g) => {
      const fin = financeOf(g);
      const move = Math.min(fin.checking, 50 + Math.random() * 150);
      const nextFin = { ...fin, checking: fin.checking - move, savings: fin.savings + move };
      return withFinance(g, nextFin);
    },
  },
  {
    id: "applyMortgage",
    at: ["bank"],
    name: "Apply for a mortgage",
    hours: 1,
    needs: { energy: 20 },
    effects: { fatigue: 4, mood: -2 },
    desc: "See if you qualify for a home loan. Needs credit score and down payment.",
    block: (g) => {
      const fin = financeOf(g);
      if (fin.housing.type === "mortgage") return "You already have a mortgage";
      if (fin.creditScore < 620) return "Credit score too low for a conventional mortgage";
      if (fin.savings < 5000) return "You need more savings for a down payment";
      return null;
    },
    run: (g) => {
      const fin = financeOf(g);
      const homeValue = 120000 + Math.random() * 80000;
      const down = homeValue * 0.1;
      const principal = homeValue - down;
      const payment = principal * (0.065/12) * (1 + 0.065/12)**360 / ((1 + 0.065/12)**360 - 1);
      const tax = homeValue * 0.012 / 12;
      const totalMonthly = payment + tax;
      const nextFin = {
        ...fin,
        housing: {
          type: "mortgage",
          rent: 0,
          mortgage: { principal, payment, tax, homeValue, rate: 0.065, yearsLeft: 30 },
          equity: down,
          missedPayments: 0,
          foreclosureNotice: false,
        },
        savings: fin.savings - down,
      };
      return addLog(withFinance(g, nextFin), `Mortgage approved: $${Math.round(homeValue)} home, $${Math.round(totalMonthly)}/month including tax. Down payment $${Math.round(down)} paid.`);
    },
  },
  {
    id: "cancelSubscription",
    at: ["home", "bank"],
    name: "Cancel a subscription",
    hours: 0.25,
    needs: { energy: 5 },
    effects: { mood: 1 },
    desc: "Review and cancel any monthly subscriptions.",
    block: (g) => {
      const fin = financeOf(g);
      if (!fin.subscriptions.length) return "No active subscriptions";
      return null;
    },
    run: (g) => {
      const idx = Math.floor(Math.random() * financeOf(g).subscriptions.length);
      const cancelled = financeOf(g).subscriptions[idx];
      const nextSubs = financeOf(g).subscriptions.filter((_, i) => i !== idx);
      const nextFin = { ...financeOf(g), subscriptions: nextSubs };
      return addLog(withFinance(g, nextFin), `Cancelled ${cancelled.name}. Saves $${cancelled.cost}/month.`);
    },
  },
  {
    id: "paydayLoan",
    at: ["bank", "home"],
    name: "Take a payday loan",
    hours: 0.5,
    needs: { energy: 10 },
    effects: { money: 300, mood: -5, burnout: 3 },
    desc: "Fast cash at 400 percent APR. $300 now, due in two weeks with $46 interest. Dangerous trap.",
    block: (g) => {
      const fin = financeOf(g);
      if (fin.paydayLoan) return "You already have an active payday loan";
      return null;
    },
    run: (g) => {
      const fin = { ...financeOf(g), paydayLoan: { principal: 300, dueDay: g.life.day + 14, apr: 4.0, rollovers: 0 } };
      return addLog(withFinance(g, fin), "Payday loan received: $300. Due in 14 days with $46 interest. APR 400 percent.");
    },
  },
  {
    id: "gambleCasino",
    at: ["casino"],
    name: "Gamble at the casino",
    hours: 2,
    needs: { energy: 20, satiety: 20 },
    effects: { fatigue: 8, mood: -2 },
    desc: "Slots, tables, sports book, and free drinks while you play.",
    block: (g) => {
      if ((g.money || 0) < 20) return "Need at least $20 to play";
      return null;
    },
    run: (g) => {
      const fin = financeOf(g);
      const bet = clamp(20 + Math.random() * 80, 20, g.money || 20);
      const win = Math.random() < 0.42;
      const fin2 = { ...fin, gambling: { ...fin.gambling, addiction: clamp(fin.gambling.addiction + (win ? 0.5 : 1.5), 0, 100), lastSession: g.life.day } };
      let moodDelta = -2;
      let moneyDelta = -bet;
      if (win) {
        const payout = bet * (1.5 + Math.random());
        moneyDelta = payout - bet;
        moodDelta = 8;
      }
      const nextFin = { ...fin2, checking: fin2.checking + moneyDelta };
      return addLog(withFinance({ ...g, money: (g.money || 0) + moneyDelta, mood: clamp((g.mood || 60) + moodDelta, 0, 100) }, nextFin),
        win ? `You won $${Math.round(moneyDelta)} at the casino!` : `You lost $${bet} at the casino.`);
    },
  },
  {
    id: "setFinancialGoal",
    at: ["home", "bank"],
    name: "Set a financial goal",
    hours: 0.5,
    needs: { energy: 15 },
    effects: { mood: 2, ambition: 0.5 },
    desc: "Pick a savings target: car, house, education, or vacation.",
    block: (g) => {
      const fin = financeOf(g);
      if (fin.goals.some((goal) => !goal.complete)) return "Finish your current goal first";
      return null;
    },
    run: (g) => {
      const fin = financeOf(g);
      const goals = [
        { id: "car", name: "Car down payment", target: 3000, reward: { mood: 10, confidence: 1 } },
        { id: "house", name: "House down payment", target: 15000, reward: { mood: 15, confidence: 2 } },
        { id: "education", name: "Education fund", target: 5000, reward: { mood: 10, knowledge: 1 } },
        { id: "vacation", name: "Vacation", target: 2000, reward: { mood: 15, burnout: -10 } },
      ];
      const goal = goals[Math.floor(Math.random() * goals.length)];
      const nextFin = { ...fin, goals: [{ ...goal, complete: false, startedDay: g.life.day }] };
      return addLog(withFinance(g, nextFin), `New goal: ${goal.name}. Target $${goal.target}.`);
    },
  },
];

export const jobs = {};
export const events = [
  E({
    id: "fin_monthly_statement",
    t: "Monthly statement",
    at: "home",
    c: 1,
    w: (g) => {
      const fin = financeOf(g);
      if (!fin.statementDay) return true;
      return g.life.day - fin.statementDay >= 28;
    },
    l: [
      "Your monthly statement arrived. Time to see where the money went.",
    ],
    ch: [
      { x: "Review carefully", e: { mood: 1 } },
      { x: "Toss it in the pile", e: { mood: -1 } },
    ],
  }),
  E({
    id: "fin_forgotten_subscription",
    t: "Forgotten subscription",
    at: "home",
    c: 0.15,
    w: (g) => {
      const fin = financeOf(g);
      return fin.subscriptions.length > 0 && fin.subscriptions.some((s) => !s.noticed && g.life.day - s.startDay > 60);
    },
    l: [
      "You notice a charge for a subscription you forgot you had. It has been billing quietly for months.",
    ],
    ch: [
      { x: "Cancel it now", e: { mood: 3 } },
      { x: "Keep it for now", e: { mood: -1 } },
    ],
  }),
  E({
    id: "fin_car_repair",
    t: "Car repair bill",
    at: "home",
    c: 0.08,
    w: (g) => {
      const t = g.life.transport;
      return t?.car && (g.money || 0) < 500;
    },
    l: [
      "Your car needs unexpected repairs. The shop quotes $450.",
    ],
    ch: [
      { x: "Pay from checking", e: { money: -450, mood: -3 } },
      { x: "Put it on credit", e: { mood: -5, burnout: 2 } },
      { x: "Delay the repair", e: { mood: -6, fatigue: 4 } },
    ],
  }),
  E({
    id: "fin_dental_emergency",
    t: "Dental emergency",
    at: "home",
    c: 0.06,
    w: (g) => (g.money || 0) < 300,
    l: [
      "A tooth cracked on a popcorn kernel. The dentist wants $350 for an emergency visit.",
    ],
    ch: [
      { x: "Pay from savings", e: { mood: -2 } },
      { x: "Charge it", e: { mood: -4, burnout: 1 } },
      { x: "Wait and hope it stops hurting", e: { mood: -8, fatigue: 6 } },
    ],
  }),
  E({
    id: "fin_er_visit",
    t: "ER visit",
    at: "home",
    c: 0.04,
    w: (g) => (g.money || 0) < 200,
    l: [
      "You woke up with chest pain. It was just severe heartburn, but the ER bill is $800.",
    ],
    ch: [
      { x: "Pay from checking", e: { money: -800, mood: -5 } },
      { x: "Payment plan", e: { mood: -3, burnout: 2 } },
      { x: "Ignore it", e: { mood: -10, burnout: 5 } },
    ],
  }),
  E({
    id: "fin_phone_broken",
    t: "Phone broke",
    at: "home",
    c: 0.07,
    w: (g) => (g.money || 0) < 400,
    l: [
      "Your phone slipped from your pocket and the screen shattered. A replacement is $400.",
    ],
    ch: [
      { x: "Buy new", e: { money: -400, mood: -2 } },
      { x: "Cheap replacement", e: { money: -150, mood: -1 } },
      { x: "Go without for a while", e: { mood: -5 } },
    ],
  }),
  E({
    id: "fin_goal_reached",
    t: "Goal reached",
    at: "home",
    c: 1,
    w: (g) => {
      const fin = financeOf(g);
      return fin.goals.some((goal) => !goal.complete && fin.savings >= goal.target);
    },
    l: [
      "You check your savings and realize you hit your financial goal. That feels good.",
    ],
    ch: [
      { x: "Celebrate modestly", e: { mood: 10, money: -50, burnout: -5 } },
      { x: "Roll it into the next goal", e: { ambition: 1, mood: 5 } },
    ],
  }),
  E({
    id: "fin_payday_rollover",
    t: "Payday loan due",
    at: "home",
    c: 1,
    w: (g) => {
      const fin = financeOf(g);
      return fin.paydayLoan && g.life.day >= fin.paydayLoan.dueDay;
    },
    l: [
      "Your payday loan is due. $346 now, or roll it over for another two weeks with another $46 fee.",
    ],
    ch: [
      { x: "Pay it off", e: { money: -346, mood: 5 } },
      { x: "Roll it over", e: { mood: -8, burnout: 5 } },
    ],
  }),
  E({
    id: "fin_collections_notice",
    t: "Collections notice",
    at: "home",
    c: 0.1,
    w: (g) => {
      const fin = financeOf(g);
      return fin.collections.length === 0 && g.debt > 2000 && g.life.day > 120;
    },
    l: [
      "A collections letter arrives. Your student loan is severely delinquent. They want payment now.",
    ],
    ch: [
      { x: "Set up a payment plan", e: { mood: -2, burnout: -2 } },
      { x: "Ignore it", e: { mood: -10, burnout: 8 } },
    ],
  }),
  E({
    id: "fin_credit_improved",
    t: "Credit score improved",
    at: "home",
    c: 0.1,
    w: (g) => {
      const fin = financeOf(g);
      return fin.creditScore >= 700 && !fin.creditHistory.some((h) => h.score >= 700 && h.notified);
    },
    l: [
      "Your credit score hit 700. Better rates on loans and easier rental applications.",
    ],
    ch: [{ x: "Nice", e: { mood: 5, confidence: 0.5 } }],
  }),
];
function sweepPaycheck(g, fin) {
  const sweepAmt = Math.round(fin.checking * (fin.sweepPct / 100));
  return { ...fin, checking: fin.checking - sweepAmt, savings: fin.savings + sweepAmt };
}

function updateCreditScore(g, fin) {
  let score = fin.creditScore;
  const history = fin.creditHistory || [];
  const recent = history.slice(-12);
  let onTime = recent.filter((h) => h.onTime).length;
  let missed = recent.filter((h) => !h.onTime).length;
  let utilization = fin.checking > 0 ? clamp((fin.creditUsed || 0) / fin.checking, 0, 1) : 0;

  if (onTime > missed) score += 2;
  if (missed > 0) score -= missed * 15;
  if (utilization > 0.7) score -= 10;
  if (utilization < 0.3 && onTime > 0) score += 3;
  if (fin.paydayLoan) score -= 20;
  if (fin.collections.length) score -= 30;
  if (g.debt > 10000 && (g.money || 0) < 100) score -= 10;

  score = clamp(score, 300, 850);

  const newHistory = [...history, { day: g.life.day, score, onTime: missed === 0, utilization: Math.round(utilization * 100) }].slice(-24);
  return { ...fin, creditScore: score, creditHistory: newHistory };
}

function processHousing(g, fin) {
  const housing = fin.housing;
  if (housing.type === "rent") {
    return fin;
  }
  if (housing.type === "mortgage" && housing.mortgage) {
    const m = housing.mortgage;
    const totalDue = m.payment + m.tax;
    if ((g.money || 0) >= totalDue) {
      const principalPaid = m.payment - (m.principal * (m.rate / 12));
      const newPrincipal = Math.max(0, m.principal - principalPaid);
      const newEquity = housing.equity + principalPaid;
      const yearsLeft = Math.max(0, m.yearsLeft - 1 / 12);
      return {
        ...fin,
        housing: {
          ...housing,
          equity: newEquity,
          mortgage: { ...m, principal: newPrincipal, yearsLeft },
          missedPayments: 0,
        },
      };
    } else {
      const missed = housing.missedPayments + 1;
      let foreclosureNotice = housing.foreclosureNotice;
      if (missed >= 3 && !foreclosureNotice) foreclosureNotice = true;
      if (missed >= 6) {
        return {
          ...fin,
          housing: { type: "rent", rent: 150, mortgage: null, equity: 0, missedPayments: 0, foreclosureNotice: false },
        };
      }
      return { ...fin, housing: { ...housing, missedPayments: missed, foreclosureNotice } };
    }
  }
  return fin;
}

function processSubscriptions(g, fin) {
  let total = 0;
  for (const sub of fin.subscriptions) {
    total += sub.cost;
  }
  return { ...fin, checking: fin.checking - total };
}

function processPaydayLoan(g, fin) {
  if (!fin.paydayLoan) return fin;
  if (g.life.day >= fin.paydayLoan.dueDay) {
    const due = fin.paydayLoan.principal + 46;
    if ((g.money || 0) >= due) {
      return { ...fin, paydayLoan: null, checking: fin.checking - due };
    }
    const rolled = { ...fin.paydayLoan, dueDay: fin.paydayLoan.dueDay + 14, rollovers: fin.paydayLoan.rollovers + 1 };
    if (rolled.rollovers >= 3) {
      return { ...fin, paydayLoan: { ...rolled, principal: rolled.principal + 46 }, collections: [...fin.collections, { type: "payday", amount: rolled.principal + 46, day: g.life.day }] };
    }
    return { ...fin, paydayLoan: rolled };
  }
  return fin;
}

function processGambling(g, fin) {
  if (fin.gambling.addiction > 20 && g.life.day - fin.gambling.lastSession > 7) {
    return { ...fin, gambling: { ...fin.gambling, addiction: clamp(fin.gambling.addiction - 1, 0, 100) } };
  }
  return fin;
}

function processEmergencyShocks(g, fin) {
  const shocks = [
    { name: "car repair", cost: 450, chance: 0.02 },
    { name: "dental", cost: 350, chance: 0.015 },
    { name: "ER bill", cost: 800, chance: 0.01 },
    { name: "phone", cost: 400, chance: 0.015 },
  ];
  let checking = fin.checking;
  let savings = fin.savings;
  for (const shock of shocks) {
    if (Math.random() < shock.chance) {
      const cost = shock.cost;
      if (checking >= cost) {
        checking -= cost;
      } else {
        const remaining = cost - checking;
        checking = 0;
        if (savings >= remaining) {
          savings -= remaining;
        } else {
          savings = 0;
        }
      }
    }
  }
  return { ...fin, checking, savings };
}
export const hooks = {
  hour: (g) => g,
  day: (g) => {
    if (!g.life) return g;
    let fin = financeOf(g);
    fin = processHousing(g, fin);
    fin = processSubscriptions(g, fin);
    fin = processPaydayLoan(g, fin);
    fin = processGambling(g, fin);
    fin = processEmergencyShocks(g, fin);
    fin = updateCreditScore(g, fin);
    return withFinance(g, fin);
  },
  week: (g) => {
    if (!g.life) return g;
    let fin = financeOf(g);

    if (g.life.path && (g.life.path === "university" || g.life.path === "community")) {
      const tuition = g.life.path === "university" ? 120 : 45;
      if ((g.money || 0) >= tuition) {
        fin = { ...fin, checking: fin.checking - tuition };
      } else {
        fin = { ...fin, payLog: [...fin.payLog, { day: g.life.day, type: "tuition", amount: tuition, note: "Deferred to loan" }] };
      }
    }

    for (const jobId of g.life.jobs) {
      const JOB_PAY = {
        patrol: 12, volunteerRescue: 0, fleetPorter: 15, cprAide: 16, eventMedic: 20,
        callTaker: 19, edTech: 21, ift: 19, ems911: 23, medic911: 34,
        barista: 14, stocker: 15, lifeguard: 17, tutor: 18, barback: 13,
      };
      const basePay = JOB_PAY[jobId] || 15;
      const level = [0, 1, 2, 3, 4].includes(lvl(g)) ? lvl(g) : 0;
      const levelMult = [1.0, 1.1, 1.25, 1.4, 1.6][level] || 1.0;
      const hours = 8;
      const gross = Math.round(basePay * levelMult * hours);
      const tax = Math.round(gross * 0.12);
      const net = gross - tax;
      fin = { ...fin, checking: fin.checking + net };
      fin = { ...fin, payLog: [...fin.payLog, { day: g.life.day, jobId, gross, tax, net }].slice(-20) };
      fin = sweepPaycheck(g, fin);
    }

    if (g.debt > 0) {
      Math.round(g.debt * (0.055 / 12));
      const minPayment = Math.max(50, Math.round(g.debt * 0.01));
      const payment = Math.min(minPayment, g.debt);
      fin = { ...fin, checking: fin.checking - payment };
    }

    fin = { ...fin, statementDay: g.life.day };
    return withFinance(g, fin);
  },
  callDone: (g) => g,
  shiftDone: (g) => {
    if (!g.life) return g;
    const fin = financeOf(g);
    const worked = g.life.worked || {};
    const today = g.life.day;
    let weekHours = 0;
    for (const j of Object.keys(worked)) {
      if (worked[j] >= today - 6 && worked[j] <= today) weekHours++;
    }
    if (weekHours > 40 && Math.random() < 0.3) {
      return withFinance(g, { ...fin, overtimeOffer: { day: g.life.day, jobId: g.life.jobs[0] || "unknown", hours: weekHours - 40 } });
    }
    return g;
  },
};

function emergencyMonths(fin) {
  const monthlyExpenses = 150 + (fin.housing.rent || 0) + fin.subscriptions.reduce((s, sub) => s + sub.cost, 0) + 200;
  if (monthlyExpenses <= 0) return 99;
  const totalLiquid = fin.checking + fin.savings;
  return totalLiquid / monthlyExpenses;
}

export function status(g) {
  const fin = financeOf(g);
  const chips = [];
  const months = emergencyMonths(fin);
  if (months < 1) {
    chips.push({ label: "No cushion", tone: "bad" });
  } else if (months < 3) {
    chips.push({ label: `Emergency fund: ${months.toFixed(1)} mo`, tone: "warn" });
  } else {
    chips.push({ label: `Emergency fund: ${months.toFixed(1)} mo`, tone: "good" });
  }
  if (fin.creditScore < 580) {
    chips.push({ label: `Credit: ${fin.creditScore}`, tone: "bad" });
  } else if (fin.creditScore < 670) {
    chips.push({ label: `Credit: ${fin.creditScore}`, tone: "warn" });
  } else {
    chips.push({ label: `Credit: ${fin.creditScore}`, tone: "good" });
  }
  if (fin.paydayLoan) {
    chips.push({ label: "Payday loan active", tone: "bad" });
  }
  if (fin.gambling.addiction > 30) {
    chips.push({ label: "Gambling problem", tone: "bad" });
  }
  if (fin.collections.length > 0) {
    chips.push({ label: "In collections", tone: "bad" });
  }
  const activeGoal = fin.goals.find((goal) => !goal.complete);
  if (activeGoal) {
    const pct = Math.min(100, Math.round((fin.savings / activeGoal.target) * 100));
    chips.push({ label: `Goal: ${pct}%`, tone: pct >= 100 ? "good" : "warn" });
  }
  return chips;
}

export const panels = {
  bank: null,
};

export default {
  id: FINANCE_ID,
  locations,
  geo,
  activities,
  jobs,
  events,
  hooks,
  status,
  panels,
};
