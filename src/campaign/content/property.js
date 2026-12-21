// Property pack: buy and sell a home, landlord life, repairs, renovations, utilities, security and disasters.
// State lives under g.life.property (one owned home) and defaults safely on old saves.
import { say, put, addMoney, addMood, clamp } from "./_util.js";

export const PRICE = 150000;      // no anchor: a modest starter home
export const DOWN_RATE = 0.05;    // minimum conventional down payment, 3 to 5 percent (FHA 3.5, conventional 5)
export const CLOSING_RATE = 0.03; // closing costs run 2 to 5 percent of price (typical buyer figure)
export const SELL_FEE = 0.06;     // agent commission, 5 to 6 percent of price
const APR = 0.065;                // no anchor: a plausible 30-year fixed rate
const MONTHLY = APR / 12;
// Standard amortization: payment = P * r / (1 - (1 + r)^-n), n = 360 payments; paid weekly as 12/52 of a month.
export const weeklyPayment = (principal) => (principal * MONTHLY / (1 - Math.pow(1 + MONTHLY, -360))) * 12 / 52;
const APPRECIATION_WEEKLY = 0.03 / 52; // long-run US house price growth is roughly 3 percent a year
const RENT_WEEKLY = 250;          // no anchor
const UTILITIES_WEEKLY = 45;      // electric, water, gas, internet, trash combined; no anchor
const ALARM_FACTOR = 0.4;         // homes without alarms are about 2.5 times as likely to be burgled (DOJ/ISRI-style figures)
const BURGLARY_WEEKLY = 0.02;     // no anchor
const DISASTER_WEEKLY = 0.005;    // no anchor
const INSURED_PAYOUT = 0.8;       // typical policies pay replacement minus deductible; no anchor on the rate
const FORECLOSE_AFTER = 3;        // missed payments before the lender acts; no anchor
const TENANT_TRAITS = ["reliable", "slowPayer", "destructive"];

const DEFAULT = { home: null, outageDays: 0 };
export const propertyOf = (g) => ({ ...DEFAULT, ...(g.life?.property || {}) });
export const valueOf = (h) => Math.round(h.price * Math.pow(1 + APPRECIATION_WEEKLY, h.age) * (0.8 + 0.2 * h.condition / 100) + 2500 * h.renos);
const setHome = (g, patch) => put(g, "property", { home: { ...propertyOf(g).home, ...patch } });
const owns = (g) => !!propertyOf(g).home;

const pack = {
  id: "property",
  locations: { realty: { name: "Northwood Realty", hours: [9, 17], blurb: "Listings, closings and a lockbox for every key." } },
  geo: { realty: { x: 2.0, y: -0.6, district: "downtown" } },

  activities: [
    {
      id: "propBuy", at: ["realty"], name: "Buy a starter home", hours: 3, days: [0, 1, 2, 3, 4],
      desc: "Down payment plus closing costs, then a weekly mortgage.",
      block: (g) => (owns(g) ? "You already own a home." : (g.money || 0) < PRICE * (DOWN_RATE + CLOSING_RATE) ? `You need about $${Math.round(PRICE * (DOWN_RATE + CLOSING_RATE))} for the down payment and closing.` : null),
      run: (g) => {
        const out = addMoney(g, -PRICE * (DOWN_RATE + CLOSING_RATE));
        return say(put(out, "property", { home: { price: PRICE, mortgage: PRICE * (1 - DOWN_RATE), age: 0, condition: 90, repairs: 0, alarm: false, insured: false, renos: 0, tenant: null, missed: 0 } }), "You close on a home. The keys are yours.");
      },
    },
    {
      id: "propSell", at: ["realty"], name: "Sell your home", hours: 3, days: [0, 1, 2, 3, 4],
      block: (g) => (owns(g) ? null : "You do not own a home."),
      run: (g) => {
        const h = propertyOf(g).home;
        const net = valueOf(h) * (1 - SELL_FEE) - h.mortgage;
        const out = addMoney(g, net);
        return say(put(out, "property", { home: null }), `You sell the home and net about $${Math.round(net)} after the agent and the loan.`);
      },
    },
    {
      id: "propTenantScreen", at: ["home"], name: "Screen a tenant (background check)", hours: 2, effects: { money: -40 }, // screening fees run about $30 to $50
      block: (g) => (!owns(g) ? "You do not own a home." : propertyOf(g).home.tenant ? "The unit is rented." : null),
      run: (g, rng) => {
        // A check filters out the worst applicant: destructive tenants are caught and replaced by a re-draw.
        let trait = TENANT_TRAITS[Math.floor(rng() * 3)];
        if (trait === "destructive") trait = TENANT_TRAITS[Math.floor(rng() * 2)];
        return say(setHome(g, { tenant: { trait, screened: true } }), `You sign a screened tenant (${trait}).`);
      },
    },
    {
      id: "propTenantQuick", at: ["home"], name: "Rent to the first applicant", hours: 1,
      desc: "Faster and free, but you will not know who you got.",
      block: (g) => (!owns(g) ? "You do not own a home." : propertyOf(g).home.tenant ? "The unit is rented." : null),
      run: (g, rng) => say(setHome(g, { tenant: { trait: TENANT_TRAITS[Math.floor(rng() * 3)], screened: false } }), "You hand over the keys to the first applicant."),
    },
    {
      id: "propRepair", at: ["home"], name: "Pay for a pending repair", hours: 3,
      block: (g) => { const h = propertyOf(g).home; return !h ? "You do not own a home." : h.repairs < 1 ? "Nothing needs fixing." : (g.money || 0) < repairCost(h) ? `A repair costs about $${repairCost(h)}.` : null; },
      run: (g) => {
        const h = propertyOf(g).home;
        return say(addMoney(setHome(g, { repairs: h.repairs - 1, condition: clamp(h.condition + 12, 0, 100) }), -repairCost(h)), "A contractor fixes it.");
      },
    },
    {
      id: "propRenovate", at: ["home"], name: "Renovate the kitchen (with permit)", hours: 6, effects: { mood: 4 },
      desc: "Adds value and comfort. A permit costs extra and cuts the odds of a bad contractor.",
      block: (g) => (!owns(g) ? "You do not own a home." : propertyOf(g).outageDays > 0 ? "The power is out." : (g.money || 0) < RENO_COST + PERMIT ? `Needs about $${RENO_COST + PERMIT}.` : null),
      run: (g, rng) => renovate(g, rng, true),
    },
    {
      id: "propRenovateNoPermit", at: ["home"], name: "Renovate the kitchen (no permit)", hours: 6,
      desc: "Cheaper now. Unpermitted work attracts scammers and can cost you at sale.",
      block: (g) => (!owns(g) ? "You do not own a home." : propertyOf(g).outageDays > 0 ? "The power is out." : (g.money || 0) < RENO_COST ? `Needs about $${RENO_COST}.` : null),
      run: (g, rng) => renovate(g, rng, false),
    },
    {
      id: "propAlarm", at: ["home"], name: "Install an alarm and good locks", hours: 2, effects: { money: -300 }, // no anchor on price
      block: (g) => (!owns(g) ? "You do not own a home." : propertyOf(g).home.alarm ? "Already installed." : null),
      run: (g) => setHome(g, { alarm: true }),
    },
    {
      id: "propInsure", at: ["home"], name: "Buy homeowner's insurance", hours: 1,
      block: (g) => (!owns(g) ? "You do not own a home." : propertyOf(g).home.insured ? "Already insured." : null),
      run: (g) => setHome(g, { insured: true }),
    },
  ],

  hooks: {
    week(g, rng) {
      const p = propertyOf(g);
      let h = p.home;
      if (!h) return g;
      let out = g;
      h = { ...h, age: h.age + 1 };
      // Mortgage, utilities (and insurance if bought) come out of cash; a short payment is a missed payment.
      const pay = weeklyPayment(h.mortgage);
      const bills = pay + UTILITIES_WEEKLY + (h.insured ? 20 : 0); // premium no anchor
      if ((out.money || 0) >= bills) { out = addMoney(out, -bills); h = { ...h, missed: 0 }; }
      else { h = { ...h, missed: h.missed + 1 }; out = say(out, "You miss a mortgage payment."); }
      // Rent: reliable pays; slow payers pay half the weeks; destructive pay but damage the unit.
      if (h.tenant) {
        const t = h.tenant.trait;
        const pays = t === "slowPayer" ? rng() < 0.5 : true;
        if (pays) out = addMoney(out, RENT_WEEKLY); else out = say(out, "The tenant is late with rent again.");
        if (t === "destructive") h = { ...h, condition: clamp(h.condition - 6, 0, 100) };
      }
      // Maintenance: failure odds rise with age and low condition; no anchor on the slope (older homes fail more).
      const fail = clamp(0.04 + 0.002 * h.age + (100 - h.condition) / 1000, 0, 0.5);
      if (rng() < fail) { h = { ...h, repairs: h.repairs + 1, condition: clamp(h.condition - 8, 0, 100) }; out = say(out, "Something breaks at the house."); }
      // Burglary, alarm-scaled.
      if (rng() < BURGLARY_WEEKLY * (h.alarm ? ALARM_FACTOR : 1)) { out = say(addMood(addMoney(out, -300), -8), "Someone breaks into the house."); }
      // Disaster: insurance pays a share of the damage or denies the claim.
      if (rng() < DISASTER_WEEKLY) {
        const loss = valueOf(h) * 0.15;
        out = h.insured ? say(addMoney(out, loss * INSURED_PAYOUT), `Storm damage. Insurance pays $${Math.round(loss * INSURED_PAYOUT)}.`) : say(addMood(out, -10), "Storm damage and no insurance.");
        h = { ...h, condition: clamp(h.condition - 25, 0, 100) };
      }
      // Utility outage blocks work on the house for a day or two.
      const outageDays = rng() < 0.04 ? 1 + Math.floor(rng() * 2) : p.outageDays;
      // Foreclosure when payments stay missed.
      if (h.missed >= FORECLOSE_AFTER) return say(put(out, "property", { home: null, outageDays: 0 }), "The lender forecloses on your home.");
      return put(out, "property", { home: h, outageDays });
    },
    day(g) {
      const p = propertyOf(g);
      return p.outageDays > 0 ? put(g, "property", { outageDays: p.outageDays - 1 }) : g;
    },
  },

  status(g) {
    const h = propertyOf(g).home;
    if (!h) return [];
    const chips = [{ label: `Home equity $${Math.round(valueOf(h) - h.mortgage)}`, tone: "good" }];
    if (h.repairs > 0) chips.push({ label: `${h.repairs} repair${h.repairs > 1 ? "s" : ""} pending`, tone: "warn" });
    if (h.missed > 0) chips.push({ label: `${h.missed} missed payment${h.missed > 1 ? "s" : ""}`, tone: "bad" });
    return chips;
  },
};

const RENO_COST = 6000; // no anchor
const PERMIT = 250;     // no anchor
export const repairCost = (h) => Math.round(300 * (1 + h.age / 104)); // older homes cost more to fix; no anchor on slope
function renovate(g, rng, permit) {
  const scam = rng() < (permit ? 0.05 : 0.2); // no anchor
  const cost = RENO_COST + (permit ? PERMIT : 0);
  const h = propertyOf(g).home;
  const out = addMoney(g, -cost);
  if (scam) return say(setHome(out, {}), "The contractor takes the deposit and disappears.");
  return say(setHome(out, { renos: h.renos + 1, condition: clamp(h.condition + 10, 0, 100) }), "The renovation adds comfort and value.");
}

export default pack;
