// model.js: what the 3D credit union shows and offers. Pure (no Babylon, no React): the stations,
// which of the campaign's own bank activities each one carries, and the money figures read off a
// Zero-To-Hero state. The rules stay in campaign/content/finance.js and campaign/life.js.
import { RENT, PATHS, arrearsOf, blockedReason, usd } from "../../../campaign/life.js";

export const STATIONS = [
  { id: "atm", label: "Cash machine", acts: ["transferFunds"] },
  { id: "teller", label: "Teller", acts: ["openSavings", "setSweep", "cancelSubscription"] },
  { id: "loans", label: "Loan desk", acts: ["applyMortgage", "paydayLoan", "setFinancialGoal"] },
];

const listed = new Set(STATIONS.flatMap((s) => s.acts));

/** The credit union's activities for one station. One no station names goes to the teller. */
export function stationActivities(activities, stationId) {
  const acts = STATIONS.find((s) => s.id === stationId)?.acts ?? [];
  return activities.filter((a) => a.at.includes("bank") && !a.panel
    && (acts.includes(a.id) || (stationId === "teller" && !listed.has(a.id))));
}

/** Why a button is greyed, or null: the campaign's reason, and a transfer with nothing to move. */
export function blockFor(activity, g) {
  return blockedReason(activity, g)
    || (activity.id === "transferFunds" && !((g.life.finance?.checking ?? 0) > 0) ? "Your checking account is empty" : null);
}

/** The money figures of a state. A life with no finance record yet has the pack's starting values. */
export function bankSummary(g) {
  const life = g.life ?? {}, fin = life.finance ?? {};
  const goal = (fin.goals ?? []).find((x) => !x.complete) ?? null;
  return {
    money: g.money || 0,
    checking: fin.checking || 0,
    savings: fin.savings || 0,
    sweepPct: fin.sweepPct || 0,
    creditScore: fin.creditScore ?? 650,
    studentLoan: g.debt || 0,
    carLoan: life.transport?.carLoan ?? null,
    payday: fin.paydayLoan ?? null,
    mortgage: fin.housing?.mortgage ?? null,
    subscriptions: fin.subscriptions ?? [],
    goal,
    rentDueIn: (life.rentDueDay ?? life.day ?? 0) - (life.day ?? 0),
    rent: RENT,
    tuition: PATHS[life.path]?.tuition || 0,
    overdue: arrearsOf(life),
  };
}

const signed = (x) => (x < 0 ? `-${usd(-x)}` : usd(x));
const dueWords = (days) => (days <= 0 ? "tonight" : `in ${days} day${days > 1 ? "s" : ""}`);

/** [label, value] rows a station shows, on its screen in the room and in its panel. */
export function stationRows(summary, stationId) {
  const s = summary;
  if (stationId === "atm") {
    return [["Money on hand", signed(s.money)], ["Checking", signed(s.checking)], ["Savings", signed(s.savings)]];
  }
  if (stationId === "teller") {
    const rows = [["Savings", signed(s.savings)], ["Auto-sweep", `${s.sweepPct}% of pay`],
      ["Rent", `${usd(s.rent)} due ${dueWords(s.rentDueIn)}`]];
    if (s.tuition) rows.push(["Tuition", `${usd(s.tuition)} due ${dueWords(s.rentDueIn)}`]);
    if (s.overdue > 0) rows.push(["Overdue rent", usd(s.overdue)]);
    rows.push(["Subscriptions", s.subscriptions.length ? s.subscriptions.map((x) => x.name).join(", ") : "None"]);
    return rows;
  }
  const rows = [["Credit score", String(s.creditScore)], ["Student loan", s.studentLoan ? usd(s.studentLoan) : "None"],
    ["Car loan", s.carLoan ? `${usd(s.carLoan.balance)}, ${usd(s.carLoan.weekly)} a week` : "None"],
    ["Payday loan", s.payday ? `${usd(s.payday.principal)} due` : "None"],
    ["Mortgage", s.mortgage ? `${usd(s.mortgage.principal)} left` : "None"]];
  if (s.goal) rows.push([s.goal.name, `${usd(s.savings)} of ${usd(s.goal.target)}`]);
  return rows;
}

/** What an action did, in lines a player reads: money that moved, then the campaign's own log lines. */
export function receipt(before, after) {
  const a = bankSummary(before), b = bankSummary(after), out = [];
  for (const [key, label] of [["money", "Money on hand"], ["checking", "Checking"], ["savings", "Savings"],
    ["studentLoan", "Student loan"]]) {
    if (Math.abs(a[key] - b[key]) >= 0.005) out.push(`${label}: ${signed(a[key])} to ${signed(b[key])}`);
  }
  if (a.sweepPct !== b.sweepPct) out.push(`Auto-sweep: ${a.sweepPct}% to ${b.sweepPct}%`);
  const seen = before.life?.log?.length ?? 0;
  out.push(...(after.life?.log ?? []).slice(seen).map((l) => l.text));
  return out.length ? out : ["Nothing changed."];
}
