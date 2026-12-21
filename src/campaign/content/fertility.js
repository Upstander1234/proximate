/* eslint-disable no-unused-vars */
// Fertility and family-planning content pack for Zero-To-Hero.
// State lives under g.life.fertility. Pure functions, no top-level life.js imports.

import { E } from "../events/dsl.js";
import { bill } from "./health.js";

// Typical-use failure rates per year (percent). Source: CDC / ACOG typical-use figures.
const CONTRACEPTION = {
  none: { name: "No method", cost: 0, failure: 85, desc: "No protection against pregnancy." },
  condom: { name: "Condoms", cost: 15, failure: 13, desc: "Barrier method. Also reduces STI risk." },
  pill: { name: "Birth control pill", cost: 30, failure: 7, desc: "Daily pill. Requires prescription." },
  patch: { name: "Contraceptive patch", cost: 35, failure: 7, desc: "Weekly patch. Requires prescription." },
  ring: { name: "Vaginal ring", cost: 40, failure: 7, desc: "Monthly ring. Requires prescription." },
  shot: { name: "Depo-Provera shot", cost: 60, failure: 4, desc: "Injection every 3 months. Requires clinic visit." },
  iud_hormonal: { name: "Hormonal IUD", cost: 800, failure: 0.2, desc: "Inserted in clinic. Lasts 3 to 5 years." },
  iud_copper: { name: "Copper IUD", cost: 800, failure: 0.8, desc: "Inserted in clinic. Lasts up to 10 years. Non-hormonal." },
  implant: { name: "Contraceptive implant", cost: 900, failure: 0.05, desc: "Inserted in arm. Lasts 3 years." },
  sterilization: { name: "Sterilization", cost: 2000, failure: 0.5, desc: "Permanent. Not reliably reversible." },
};

// IVF success rates by age (live birth per cycle). Source: CDC ART data, approximate.
const IVF_SUCCESS_BY_AGE = {
  under35: 0.42,
  "35-37": 0.32,
  "38-40": 0.22,
  "41-42": 0.12,
  over42: 0.04,
};

// IUI success rates by age (live birth per cycle). Source: ASRM, approximate.
const IUI_SUCCESS_BY_AGE = {
  under35: 0.15,
  "35-37": 0.12,
  "38-40": 0.08,
  "41-42": 0.05,
  over42: 0.02,
};

// Miscarriage risk by age (per recognized pregnancy). Source: ACOG, approximate.
const MISCARRIAGE_BY_AGE = {
  under35: 0.12,
  "35-37": 0.18,
  "38-40": 0.28,
  "41-42": 0.40,
  over42: 0.55,
};

function ageBand(age) {
  if (age < 35) return "under35";
  if (age < 38) return "35-37";
  if (age < 41) return "38-40";
  if (age < 43) return "41-42";
  return "over42";
}

function fertilityOf(g) {
  return g.life?.fertility || {};
}

function pregnancyOf(g) {
  return g.life?.fertility?.pregnancy || null;
}

// Fertility treatment is billed through the health plan the player bought (health.js):
// its deductible, coinsurance, copay and out-of-pocket maximum decide the share they pay,
// and with no plan they pay the whole charge. Returns the game after the bill and the share paid.
function billTreatment(g, service, charge) {
  const before = g.money || 0;
  const next = bill(g, service, charge);
  return { g: next, paid: before - (next.money || 0) };
}

/**
 * A clinic visit's run(), billed first through the player's plan: the charge is on the
 * health bills, the player's share leaves their cash and the log says what it was,
 * then the visit itself runs on the billed game.
 */
function billedVisit(service, charge, run) {
  return (g, rng) => {
    const { g: billed, paid } = billTreatment(g, service, charge);
    const out = run(billed, rng);
    // The share goes on the visit's own log line, as the IVF and IUI lines do.
    const log = [...(out.life.log || [])], i = log.length - 1, cost = ` Out of pocket: $${Math.round(paid)}.`;
    if (i >= (billed.life.log || []).length) log[i] = { ...log[i], text: log[i].text + cost };
    else log.push({ day: out.life.day, hour: out.life.hour, text: `${service}.${cost}` });
    return { ...out, life: { ...out.life, log } };
  };
}

/** What a charge would cost the player under the plan they hold now, without billing it. */
function insuranceCoverage(g, charge) {
  return billTreatment(g, "estimate", charge).paid;
}

function rngPick(rng, arr) {
  return arr[Math.floor(rng() * arr.length)];
}

function rngBool(rng, p) {
  return rng() < p;
}

export default {
  id: "fertility",

  locations: {
    familyClinic: {
      name: "Northwood Family Planning Clinic",
      hours: [8, 18],
      blurb: "Contraception counseling, fertility testing, and early prenatal care. Sliding-scale fees.",
      access: () => null,
    },
    fertilityCenter: {
      name: "Northwood Fertility Center",
      hours: [7, 17],
      blurb: "IVF, IUI, donor services, and reproductive surgery. High-cost specialty care.",
      access: () => null,
    },
    adoptionAgency: {
      name: "Heartland Adoption Services",
      hours: [9, 17],
      blurb: "Domestic and international adoption. Home studies and post-placement support.",
      access: () => null,
    },
  },

  geo: {
    familyClinic: { x: 1.8, y: -0.3, district: "downtown" },
    fertilityCenter: { x: 2.5, y: 0.5, district: "downtown" },
    adoptionAgency: { x: 3.0, y: 1.0, district: "eastside" },
  },

  activities: [
    {
      id: "contraceptionConsult",
      at: ["familyClinic"],
      name: "Contraception consultation",
      hours: 1,
      needs: { energy: 15 },
      effects: { mood: 2, knowledge: 0.5 }, // the $40 visit is billed in run(), through the player's plan
      cooldownDays: 90,
      desc: "Talk through options and get a prescription or device fitted.",
      run: billedVisit("Contraception consultation", 40, (g, _rng) => {
        const __unused = _rng;
        const f = fertilityOf(g);
        const method = f.contraception || "none";
        const info = CONTRACEPTION[method] || CONTRACEPTION.none;
        const life = { ...g.life, fertility: { ...f, lastConsultDay: g.life.day } };
        const text = `You reviewed contraception options. Current method: ${info.name} (typical-use failure ${info.failure}% per year).`;
        life.log = [...(life.log || []), { day: g.life.day, hour: g.life.hour, text }];
        return { ...g, life };
      }),
    },
    {
      id: "startContraception",
      at: ["familyClinic"],
      name: "Start contraception",
      hours: 1.5,
      needs: { energy: 20 },
      effects: { money: 0, mood: 1 },
      cooldownDays: 180,
      desc: "Begin a new method. Cost depends on choice.",
      block: (g) => {
        const f = fertilityOf(g);
        if (f.contraception && f.contraception !== "none") return "You already use a method. Stop it first.";
        return null;
      },
      run: (g, rng) => {
        const f = fertilityOf(g);
        const methods = Object.keys(CONTRACEPTION).filter((k) => k !== "none" && k !== "sterilization");
        const weights = methods.map((m) => 1 / (CONTRACEPTION[m].failure + 0.5));
        const total = weights.reduce((a, b) => a + b, 0);
        let r = rng() * total;
        let chosen = methods[0];
        for (let i = 0; i < methods.length; i++) {
          r -= weights[i];
          if (r <= 0) { chosen = methods[i]; break; }
        }
        const info = CONTRACEPTION[chosen];
        // The method's upfront cost is billed through the player's plan.
        const { g: billed, paid } = billTreatment(g, info.name, info.cost);
        const life = { ...billed.life, fertility: { ...f, contraception: chosen, contraceptionStartDay: g.life.day } };
        const text = `You started ${info.name}. Out of pocket: $${Math.round(paid)}. Typical-use failure ${info.failure}% per year.`;
        life.log = [...(life.log || []), { day: g.life.day, hour: g.life.hour, text }];
        return { ...billed, life };
      },
    },
    {
      id: "stopContraception",
      at: ["familyClinic", "home"],
      name: "Stop contraception",
      hours: 0.5,
      needs: { energy: 10 },
      effects: { mood: -1 },
      cooldownDays: 30,
      desc: "Discontinue your current method. Fertility returns on its own schedule.",
      block: (g) => {
        const f = fertilityOf(g);
        if (!f.contraception || f.contraception === "none") return "No method to stop.";
        return null;
      },
      run: (g, _rng) => {
        void _rng;
        const f = fertilityOf(g);
        const old = f.contraception;
        const life = { ...g.life, fertility: { ...f, contraception: "none", contraceptionStopDay: g.life.day } };
        const text = `You stopped ${CONTRACEPTION[old]?.name || old}. Fertility may take a few cycles to return.`;
        life.log = [...(life.log || []), { day: g.life.day, hour: g.life.hour, text }];
        return { ...g, life };
      },
    },
    {
      id: "fertilityTesting",
      at: ["familyClinic", "fertilityCenter"],
      name: "Fertility testing",
      hours: 2,
      needs: { energy: 25 },
      effects: { mood: -2, knowledge: 1 }, // the $250 visit is billed in run(), through the player's plan
      cooldownDays: 365,
      desc: "Blood work, ultrasound, and semen analysis if applicable. Results take a week.",
      run: billedVisit("Fertility testing", 250, (g, rng) => {
        const f = fertilityOf(g);
        const age = g.age || 25;
        const ovarianReserve = rng() < 0.7 ? "normal" : "diminished";
        const tubalPatent = rng() < 0.85 ? "patent" : "blocked";
        const spermQuality = rng() < 0.8 ? "normal" : "suboptimal";
        const life = {
          ...g.life,
          fertility: {
            ...f,
            lastTestDay: g.life.day,
            ovarianReserve,
            tubalPatent,
            spermQuality,
            ageAtTest: age,
          },
        };
        const text = `Fertility testing complete. Ovarian reserve: ${ovarianReserve}. Tubes: ${tubalPatent}. Sperm: ${spermQuality}.`;
        life.log = [...(life.log || []), { day: g.life.day, hour: g.life.hour, text }];
        return { ...g, life };
      }),
    },
    {
      id: "ivfCycle",
      at: ["fertilityCenter"],
      name: "IVF cycle",
      hours: 20,
      needs: { energy: 40, satiety: 30 },
      effects: { mood: -10, burnout: 15 }, // the $12,000 cycle is billed in run(), through the player's plan
      cooldownDays: 60,
      desc: "Ovarian stimulation, egg retrieval, fertilization, and embryo transfer. One full cycle.",
      block: (g) => {
        const f = fertilityOf(g);
        if (pregnancyOf(g)) return "Already pregnant.";
        if (f.ivfCycleInProgress) return "Cycle already in progress.";
        return null;
      },
      run: (g, rng) => {
        const f = fertilityOf(g);
        const age = g.age || 25;
        const band = ageBand(age);
        const successRate = IVF_SUCCESS_BY_AGE[band];
        const { g: billed, paid } = billTreatment(g, "IVF cycle", 12000);
        const outOfPocket = Math.round(paid);
        const success = rngBool(rng, successRate);
        const life = {
          ...g.life,
          fertility: {
            ...f,
            ivfCycles: (f.ivfCycles || 0) + 1,
            lastIvfDay: g.life.day,
            ivfCycleInProgress: false,
            ivfSuccess: success,
          },
        };
        let text = `IVF cycle ${(f.ivfCycles || 0) + 1} complete. `;
        if (success) {
          text += "Positive beta! You are pregnant.";
          life.fertility.pregnancy = {
            week: 4,
            conceptionDay: g.life.day,
            type: "ivf",
            dueDay: g.life.day + 266,
            complications: [],
            prenatalVisits: 0,
            onLeave: false,
            grief: false,
          };
        } else {
          text += "Negative beta. The cycle did not result in pregnancy.";
          life.fertility.moodPenalty = (life.fertility.moodPenalty || 0) + 5;
          life.fertility.relationshipStrain = (life.fertility.relationshipStrain || 0) + 3;
        }
        text += ` Out of pocket: $${outOfPocket}.`;
        life.log = [...(life.log || []), { day: g.life.day, hour: g.life.hour, text }];
        return { ...billed, life: { ...life, health: billed.life.health } };
      },
    },
    {
      id: "iuiCycle",
      at: ["fertilityCenter", "familyClinic"],
      name: "IUI cycle",
      hours: 4,
      needs: { energy: 20, satiety: 20 },
      effects: { mood: -4, burnout: 5 }, // the $1,500 cycle is billed in run(), through the player's plan
      cooldownDays: 28,
      desc: "Intrauterine insemination with ovarian monitoring. Less invasive than IVF.",
      block: (g) => {
        if (pregnancyOf(g)) return "Already pregnant.";
        return null;
      },
      run: (g, rng) => {
        const f = fertilityOf(g);
        const age = g.age || 25;
        const band = ageBand(age);
        const successRate = IUI_SUCCESS_BY_AGE[band];
        const { g: billed, paid } = billTreatment(g, "IUI cycle", 1500);
        const outOfPocket = Math.round(paid);
        const success = rngBool(rng, successRate);
        const life = {
          ...g.life,
          fertility: {
            ...f,
            iuiCycles: (f.iuiCycles || 0) + 1,
            lastIuiDay: g.life.day,
            iuiSuccess: success,
          },
        };
        let text = `IUI cycle ${(f.iuiCycles || 0) + 1} complete. `;
        if (success) {
          text += "Positive pregnancy test! You are pregnant.";
          life.fertility.pregnancy = {
            week: 4,
            conceptionDay: g.life.day,
            type: "iui",
            dueDay: g.life.day + 266,
            complications: [],
            prenatalVisits: 0,
            onLeave: false,
            grief: false,
          };
        } else {
          text += "Negative result. No pregnancy this cycle.";
          life.fertility.moodPenalty = (life.fertility.moodPenalty || 0) + 2;
          life.fertility.relationshipStrain = (life.fertility.relationshipStrain || 0) + 1;
        }
        text += ` Out of pocket: $${outOfPocket}.`;
        life.log = [...(life.log || []), { day: g.life.day, hour: g.life.hour, text }];
        return { ...billed, life: { ...life, health: billed.life.health } };
      },
    },
    {
      id: "donorConsult",
      at: ["fertilityCenter"],
      name: "Donor egg or sperm consultation",
      hours: 1.5,
      needs: { energy: 20 },
      effects: { mood: 1, knowledge: 0.5 }, // the $200 visit is billed in run(), through the player's plan
      cooldownDays: 180,
      desc: "Review donor profiles, legal implications, and costs.",
      run: billedVisit("Donor consultation", 200, (g, _rng) => {
        void _rng;
        const f = fertilityOf(g);
        const life = { ...g.life, fertility: { ...f, donorConsulted: true } };
        const text = "You reviewed donor options. Egg donor cycles add $15,000 to $30,000. Sperm donor adds $500 to $1,000 per vial.";
        life.log = [...(life.log || []), { day: g.life.day, hour: g.life.hour, text }];
        return { ...g, life };
      }),
    },
    {
      id: "surrogacyConsult",
      at: ["fertilityCenter", "adoptionAgency"],
      name: "Surrogacy consultation",
      hours: 2,
      needs: { energy: 25 },
      effects: { money: -300, mood: 0, knowledge: 1 },
      cooldownDays: 365,
      desc: "Explore gestational surrogacy. Agency fees, legal, and surrogate compensation.",
      run: (g, _rng) => {
        void _rng;
        const f = fertilityOf(g);
        const life = { ...g.life, fertility: { ...f, surrogacyConsulted: true } };
        const text = "Surrogacy consultation complete. Total cost typically $80,000 to $150,000. Not covered by insurance.";
        life.log = [...(life.log || []), { day: g.life.day, hour: g.life.hour, text }];
        return { ...g, life };
      },
    },
    {
      id: "adoptionConsult",
      at: ["adoptionAgency"],
      name: "Adoption consultation",
      hours: 1.5,
      needs: { energy: 20 },
      effects: { money: -150, mood: 1, knowledge: 0.5 },
      cooldownDays: 180,
      desc: "Learn about domestic, foster, and international adoption paths.",
      run: (g, _rng) => {
        void _rng;
        const f = fertilityOf(g);
        const life = { ...g.life, fertility: { ...f, adoptionConsulted: true } };
        const text = "Adoption consultation complete. Domestic infant: $20,000 to $45,000. Foster care: minimal cost. International: $25,000 to $50,000.";
        life.log = [...(life.log || []), { day: g.life.day, hour: g.life.hour, text }];
        return { ...g, life };
      },
    },
    {
      id: "couplesCounseling",
      at: ["familyClinic", "home"],
      name: "Couples counseling for fertility stress",
      hours: 1.5,
      needs: { energy: 15 },
      effects: { mood: 5, burnout: -5 }, // the $80 visit is billed in run(), through the player's plan
      cooldownDays: 14,
      desc: "Process grief, resentment, and decision fatigue together. Helps relationship strain.",
      block: (g) => {
        const f = fertilityOf(g);
        if (!f.relationshipStrain || f.relationshipStrain < 5) return "No significant strain to address.";
        return null;
      },
      run: billedVisit("Couples counseling", 80, (g, rng) => {
        const f = fertilityOf(g);
        const reduction = Math.min(f.relationshipStrain, 5 + Math.floor(rng() * 5));
        const life = {
          ...g.life,
          fertility: { ...f, relationshipStrain: Math.max(0, f.relationshipStrain - reduction) },
        };
        const text = `Counseling session helped. Relationship strain reduced by ${reduction}.`;
        life.log = [...(life.log || []), { day: g.life.day, hour: g.life.hour, text }];
        return { ...g, life };
      }),
    },
    {
      id: "prenatalVisit",
      at: ["familyClinic", "hospital"],
      name: "Prenatal visit",
      hours: 1.5,
      needs: { energy: 15, satiety: 15 },
      effects: { mood: 3 }, // the $120 visit is billed in run(), through the player's plan
      cooldownDays: 14,
      desc: "Routine checkup. Blood pressure, fetal heart tones, labs as needed.",
      block: (g) => {
        const p = pregnancyOf(g);
        if (!p) return "Not pregnant.";
        if (p.onLeave && p.week > 36) return "On maternity leave; visits continue at hospital.";
        return null;
      },
      run: billedVisit("Prenatal visit", 120, (g, rng) => {
        const p = pregnancyOf(g);
        const f = fertilityOf(g);
        const week = Math.min(p.week + 1, 40);
        const life = {
          ...g.life,
          fertility: {
            ...f,
            pregnancy: { ...p, week, prenatalVisits: (p.prenatalVisits || 0) + 1, lastVisitDay: g.life.day },
          },
        };
        let text = `Prenatal visit at ${week} weeks. All normal.`;
        if (rng() < 0.05) {
          const complications = ["gestationalDiabetes", "preeclampsia", "pretermLabor", "placentaPrevia", "ih"];
          const c = rngPick(rng, complications);
          life.fertility.pregnancy.complications = [...(p.complications || []), c];
          text = `Prenatal visit at ${week} weeks. New finding: ${c}. You will be monitored closely.`;
        }
        life.log = [...(life.log || []), { day: g.life.day, hour: g.life.hour, text }];
        return { ...g, life };
      }),
    },
    {
      id: "maternityLeave",
      at: ["home", "familyClinic"],
      name: "Start maternity leave",
      hours: 0.5,
      needs: { energy: 10 },
      effects: { mood: 5 },
      cooldownDays: 365,
      desc: "Take FMLA or employer leave. Job protection if eligible.",
      block: (g, _rng) => {
        void _rng;
        const p = pregnancyOf(g);
        if (!p) return "Not pregnant.";
        if (p.onLeave) return "Already on leave.";
        if (p.week < 28) return "Too early for standard leave (28+ weeks).";
        return null;
      },
      run: (g, _rng) => {
        void _rng;
        void _rng;
        const p = pregnancyOf(g);
        const f = fertilityOf(g);
        const eligible = (g.life.career && Object.values(g.life.career).some((v) => v >= 24)) || (g.life.jobs?.length > 0);
        const life = {
          ...g.life,
          fertility: { ...f, pregnancy: { ...p, onLeave: true, leaveStartWeek: p.week, fmlaEligible: eligible } },
        };
        const text = eligible
          ? "You started FMLA-protected maternity leave. Your job is held for 12 weeks."
          : "You started maternity leave. Your employer is not required to hold your position (less than 12 months tenure).";
        life.log = [...(life.log || []), { day: g.life.day, hour: g.life.hour, text }];
        return { ...g, life };
      },
    },
    {
      id: "returnFromLeave",
      at: ["home", "familyClinic"],
      name: "Return from maternity leave",
      hours: 0.5,
      needs: { energy: 15 },
      effects: { mood: 2, burnout: 5 },
      cooldownDays: 365,
      desc: "Go back to work after leave. Fatigue and burnout may spike.",
      block: (g, _rng) => {
        void _rng;
        const p = pregnancyOf(g);
        if (!p || !p.onLeave) return "Not on leave.";
        return null;
      },
      run: (g, _rng) => {
        void _rng;
        void _rng;
        const p = pregnancyOf(g);
        const f = fertilityOf(g);
        const life = { ...g.life, fertility: { ...f, pregnancy: { ...p, onLeave: false } } };
        const text = "You returned to work. The transition is exhausting.";
        life.log = [...(life.log || []), { day: g.life.day, hour: g.life.hour, text }];
        return { ...g, life };
      },
    },
    {
      id: "savingsGoalTreatment",
      at: ["home", "familyClinic"],
      name: "Set fertility treatment savings goal",
      hours: 0.5,
      needs: { energy: 10 },
      effects: { mood: 2 },
      cooldownDays: 30,
      desc: "Pick a target amount and monthly contribution. Track progress in the HUD.",
      run: (g, rng) => {
        const f = fertilityOf(g);
        const target = 5000 + Math.floor(rng() * 20000);
        const monthly = Math.max(100, Math.floor(target / 12));
        const life = {
          ...g.life,
          fertility: { ...f, savingsGoal: { target, monthly, saved: 0, startDay: g.life.day } },
        };
        const text = `Savings goal set: $${target} for treatment. Plan to save $${monthly} per month.`;
        life.log = [...(life.log || []), { day: g.life.day, hour: g.life.hour, text }];
        return { ...g, life };
      },
    },
    {
      id: "contributeSavings",
      at: ["home"],
      name: "Contribute to fertility savings",
      hours: 0.25,
      needs: { energy: 5 },
      effects: { money: 0, mood: 1 },
      cooldownDays: 7,
      desc: "Move money from your cash to the treatment fund.",
      block: (g) => {
        const f = fertilityOf(g);
        if (!f.savingsGoal) return "No savings goal set.";
        if ((g.money || 0) < f.savingsGoal.monthly) return "Not enough cash for the monthly contribution.";
        return null;
      },
      run: (g, rng) => {
        const f = fertilityOf(g);
        const monthly = f.savingsGoal.monthly;
        const life = {
          ...g.life,
          fertility: {
            ...f,
            savingsGoal: { ...f.savingsGoal, saved: f.savingsGoal.saved + monthly },
          },
        };
        const text = `Contributed $${monthly} to treatment fund. Saved $${life.fertility.savingsGoal.saved} of $${f.savingsGoal.target}.`;
        life.log = [...(life.log || []), { day: g.life.day, hour: g.life.hour, text }];
        return { ...g, life, money: (g.money || 0) - monthly };
      },
    },
    {
      id: "financeTreatment",
      at: ["fertilityCenter", "familyClinic"],
      name: "Finance treatment cycle",
      hours: 1,
      needs: { energy: 20 },
      effects: { money: 0, mood: -3, burnout: 3 },
      cooldownDays: 60,
      desc: "Take a loan or payment plan for IVF/IUI. Interest accrues weekly.",
      block: (g) => {
        const f = fertilityOf(g);
        if (f.treatmentLoan && f.treatmentLoan.balance > 0) return "You already have a treatment loan.";
        return null;
      },
      run: (g, rng) => {
        const f = fertilityOf(g);
        const amount = 10000 + Math.floor(rng() * 15000);
        const weekly = Math.round(amount * 0.08 / 52);
        const life = {
          ...g.life,
          fertility: {
            ...f,
            treatmentLoan: { principal: amount, balance: amount, weeklyPayment: weekly, startDay: g.life.day },
          },
        };
        const text = `Treatment loan approved: $${amount}. Weekly payment $${weekly}. Interest accrues until paid off.`;
        life.log = [...(life.log || []), { day: g.life.day, hour: g.life.hour, text }];
        return { ...g, life };
      },
    },
    {
      id: "skipPrenatalCare",
      at: ["home"],
      name: "Skip prenatal visits",
      hours: 0,
      needs: { energy: 0 },
      effects: { mood: 2 },
      cooldownDays: 14,
      desc: "Miss scheduled checkups. Risk of undetected complications rises.",
      block: (g) => {
        const p = pregnancyOf(g);
        if (!p) return "Not pregnant.";
        if (p.prenatalVisits === 0) return "No visits to skip yet.";
        return null;
      },
      run: (g, _rng) => {
        const p = pregnancyOf(g);
        const f = fertilityOf(g);
        const life = { ...g.life, fertility: { ...f, pregnancy: { ...p, skippedVisits: (p.skippedVisits || 0) + 1 } } };
        const text = "You skipped a prenatal visit. You feel a little guilty but relieved to have the time.";
        life.log = [...(life.log || []), { day: g.life.day, hour: g.life.hour, text }];
        return { ...g, life };
      },
    },
    {
      id: "workDangerousShiftPregnant",
      at: ["station", "ems4", "hospital", "crosswind"],
      name: "Work a high-risk shift while pregnant",
      hours: 12,
      needs: { energy: 50, satiety: 30 },
      effects: { money: 0, fatigue: 30, mood: -8, burnout: 10 },
      cooldownDays: 3,
      desc: "Lift patients, run codes, and handle hazmat. Back strain and exposure risk.",
      block: (g) => {
        const p = pregnancyOf(g);
        if (!p) return "Not pregnant.";
        if (p.onLeave) return "On maternity leave.";
        if (p.week < 14) return "First trimester: risk is lower but not zero.";
        return null;
      },
      run: (g, rng) => {
        const p = pregnancyOf(g);
        const f = fertilityOf(g);
        const strain = rng() < 0.15 ? "backStrain" : null;
        const exposure = rng() < 0.05 ? "chemicalExposure" : null;
        const complications = [...(p.complications || [])];
        if (strain) complications.push(strain);
        if (exposure) complications.push(exposure);
        const life = {
          ...g.life,
          fertility: { ...f, pregnancy: { ...p, complications } },
        };
        let text = "You worked a grueling shift. Your back aches and you worry about the baby.";
        if (strain) text += " You strained your back lifting a patient.";
        if (exposure) text += " You had a potential chemical exposure.";
        life.log = [...(life.log || []), { day: g.life.day, hour: g.life.hour, text }];
        return { ...g, life };
      },
    },
    {
      id: "lieToEmployerPregnancy",
      at: ["home", "familyClinic"],
      name: "Conceal pregnancy from employer",
      hours: 0.5,
      needs: { energy: 10 },
      effects: { mood: -5, burnout: 5 },
      cooldownDays: 365,
      desc: "Delay telling your boss. Legal protection may be lost if things go wrong.",
      block: (g) => {
        const p = pregnancyOf(g);
        if (!p) return "Not pregnant.";
        if (p.employerKnows) return "Employer already knows.";
        if (p.week > 20) return "Too far along to conceal.";
        return null;
      },
      run: (g, _rng) => {
        const p = pregnancyOf(g);
        const f = fertilityOf(g);
        const life = { ...g.life, fertility: { ...f, pregnancy: { ...p, concealed: true } } };
        const text = "You decided not to tell your employer yet. If you need accommodations later, you may have less protection.";
        life.log = [...(life.log || []), { day: g.life.day, hour: g.life.hour, text }];
        return { ...g, life };
      },
    },
    {
      id: "clinicScam",
      at: ["fertilityCenter"],
      name: "Fall for a fertility clinic scam",
      hours: 1,
      needs: { energy: 15 },
      effects: { money: -5000, mood: -15, burnout: 10 },
      cooldownDays: 365,
      desc: "A too-good-to-be-true offer takes your money and delivers nothing.",
      block: (g) => {
        const f = fertilityOf(g);
        if (f.scammed) return "Already learned this lesson.";
        return null;
      },
      run: (g, rng) => {
        const f = fertilityOf(g);
        const loss = 3000 + Math.floor(rng() * 7000);
        const life = { ...g.life, fertility: { ...f, scammed: true, scamLoss: loss } };
        const text = `You paid $${loss} to a clinic promising guaranteed success. They closed weeks later. No refund.`;
        life.log = [...(life.log || []), { day: g.life.day, hour: g.life.hour, text }];
        return { ...g, life, money: (g.money || 0) - loss };
      },
    },
  ],
  jobs: {},
  events: [
    E({
      id: "pregnancy_positive",
      t: "Positive pregnancy test",
      at: "any",
      once: true,
      w: (g) => {
        const p = pregnancyOf(g);
        return !!p && p.week === 4 && !g.life.flags.pregnancyAnnounced;
      },
      l: [
        "You stare at the test. Two lines. You are pregnant.",
        "A rush of feelings. Joy. Fear. Disbelief. Plans rearrange themselves.",
      ],
      ch: [
        {
          x: "Tell your partner immediately",
          r: ["you: I'm pregnant.", "partner: We'll figure it out together."],
          e: { mood: 10, burnout: -5 },
          rel: { partner: 10 },
        },
        {
          x: "Wait a few days to process",
          r: ["you: I need a moment.", "partner: Take your time. I'm here."],
          e: { mood: 2, burnout: 2 },
          rel: { partner: 2 },
        },
        {
          x: "You don't have a partner to tell",
          r: ["you: This is mine to carry.", "narrator: You are not alone. Resources exist."],
          e: { mood: 0, burnout: 5 },
        },
      ],
      f: { pregnancyAnnounced: true },
    }),
    E({
      id: "miscarriage",
      t: "Miscarriage",
      at: "any",
      c: 0,
      once: false,
      w: (g) => {
        const p = pregnancyOf(g);
        return !!p && p.miscarriage && !g.life.flags.miscarriageHandled;
      },
      l: [
        "The bleeding started. The cramps followed. You knew before the ultrasound confirmed it.",
        "The pregnancy is gone. The silence in the room is the loudest thing you have ever heard.",
      ],
      ch: [
        {
          x: "Take time off to grieve",
          r: ["you: I can't work right now.", "supervisor: Take the days you need."],
          e: { mood: -15, burnout: 10 },
          f: { miscarriageHandled: true, tookLeave: true },
        },
        {
          x: "Return to shift the next day",
          r: ["you: I need the routine.", "supervisor: If you're sure. We're here."],
          e: { mood: -5, burnout: 15 },
          f: { miscarriageHandled: true, tookLeave: false },
        },
        {
          x: "Seek counseling",
          r: ["you: I need to talk to someone.", "counselor: Grief has no timeline. We'll go at your pace."],
          e: { mood: -8, burnout: 5 },
          f: { miscarriageHandled: true, counseling: true },
        },
      ],
    }),
    E({
      id: "financial_strain_treatment",
      t: "Treatment funds exhausted",
      at: "any",
      c: 0,
      w: (g) => {
        const f = fertilityOf(g);
        return !!f.treatmentLoan && f.treatmentLoan.balance > 0 && (g.money || 0) < f.treatmentLoan.weeklyPayment && !g.life.flags.financeStrain;
      },
      l: [
        "The loan payment is due. Your account is short.",
        "Another cycle means more debt. Stopping means giving up on the chance.",
      ],
      ch: [
        {
          x: "Pause treatment and rebuild savings",
          r: ["you: I need to stop for now.", "partner: We'll try again when we're ready."],
          e: { mood: -5, burnout: -5 },
          f: { financeStrain: true, pausedTreatment: true },
        },
        {
          x: "Borrow from family",
          r: ["you: Can you help us?", "family: Of course. No interest. Pay us when you can."],
          e: { money: 5000, mood: 5, burnout: 2 },
          f: { financeStrain: true, borrowedFamily: true },
          rel: { family: 5 },
        },
        {
          x: "Put it on a high-interest credit card",
          r: ["you: Just one more cycle.", "narrator: The balance grows faster than you can pay it."],
          e: { money: 3000, mood: -3, burnout: 8 },
          f: { financeStrain: true, creditCardDebt: true },
        },
      ],
    }),
    E({
      id: "employer_reaction_pregnancy",
      t: "Employer learns of pregnancy",
      at: "any",
      w: (g) => {
        const p = pregnancyOf(g);
        return !!p && p.week >= 12 && !p.employerKnows && g.life.jobs?.length > 0;
      },
      l: ["Your supervisor notices the changes. The conversation happens."],
      ch: [
        {
          x: "Request accommodations",
          r: ["you: I need light duty and extra breaks.", "supervisor: We'll make it work. You're valued here."],
          e: { mood: 5, burnout: -3 },
          f: { employerKnows: true, accommodations: true },
        },
        {
          x: "Say you can handle the regular workload",
          r: ["you: I'm fine. Nothing changes.", "supervisor: Let us know if that changes."],
          e: { mood: 0, burnout: 5 },
          f: { employerKnows: true, accommodations: false },
        },
        {
          x: "Face subtle discrimination",
          r: ["supervisor: We're restructuring. Your position might not exist after leave.", "you: Is that legal?", "supervisor: Everything's legal if you don't fight it."],
          e: { mood: -15, burnout: 10, reputation: -10 },
          f: { employerKnows: true, discrimination: true },
        },
      ],
    }),
    E({
      id: "family_reaction_pregnancy",
      t: "Family reaction to pregnancy",
      at: "any",
      once: true,
      w: (g) => {
        const p = pregnancyOf(g);
        return !!p && p.week >= 8 && !g.life.flags.familyTold;
      },
      l: ["You sit them down. The news lands differently for everyone."],
      ch: [
        {
          x: "Supportive and excited",
          r: ["parent: A grandbaby! We'll help however we can.", "you: Thank you. That means everything."],
          e: { mood: 15, burnout: -5 },
          f: { familyTold: true, familySupport: "supportive" },
          rel: { family: 15 },
        },
        {
          x: "Concerned but accepting",
          r: ["parent: Are you sure you're ready? It's a lot.", "you: We'll make it work."],
          e: { mood: 5, burnout: 2 },
          f: { familyTold: true, familySupport: "concerned" },
          rel: { family: 5 },
        },
        {
          x: "Disapproving or hostile",
          r: ["parent: You're throwing your life away. Don't expect help from us.", "you: I didn't ask for permission."],
          e: { mood: -10, burnout: 8 },
          f: { familyTold: true, familySupport: "hostile" },
          rel: { family: -10 },
        },
      ],
    }),
    E({
      id: "birth_outcome",
      t: "Birth",
      at: "hospital",
      w: (g) => {
        const p = pregnancyOf(g);
        return !!p && p.week >= 37 && !p.birthOutcome;
      },
      l: [
        "The contractions came. The hours passed. The team guided you through.",
        "A cry. A small, perfect person placed on your chest.",
      ],
      ch: [
        {
          x: "Vaginal birth, no major complications",
          r: ["provider: Healthy baby. You did amazing.", "you: They're here. They're really here."],
          e: { mood: 20, fatigue: 40, burnout: 5 },
          f: { birthOutcome: "vaginal", healthyBaby: true },
        },
        {
          x: "Cesarean section",
          r: ["provider: Baby is healthy. You'll heal from the surgery.", "you: Whatever it took. They're safe."],
          e: { mood: 15, fatigue: 50, burnout: 10 },
          f: { birthOutcome: "cesarean", healthyBaby: true },
        },
        {
          x: "Complication requiring NICU",
          r: ["provider: The baby needs extra support. We're giving them the best care.", "you: Just let me see them."],
          e: { mood: 5, fatigue: 60, burnout: 20 },
          f: { birthOutcome: "nicu", healthyBaby: false, nicuDays: 7 + Math.floor(Math.random() * 21) },
        },
      ],
    }),
  ],
  hooks: {
    hour(g, rng) {
      const f = fertilityOf(g);
      if (!f || Object.keys(f).length === 0) return g;
      let life = { ...g.life, fertility: { ...f } };
      let money = g.money || 0;
      const p = life.fertility.pregnancy;
      if (p) {
        const hoursSinceConception = (g.life.day * 24 + g.life.hour) - (p.conceptionDay * 24);
        const newWeek = Math.min(40, Math.max(4, Math.floor(hoursSinceConception / 168) + 4));
        if (newWeek > p.week) {
          life.fertility.pregnancy = { ...p, week: newWeek };
          if (newWeek < 20) {
            const age = g.age || 25;
            const band = ageBand(age);
            const baseRisk = MISCARRIAGE_BY_AGE[band] / 16;
            const skippedMult = (p.skippedVisits || 0) > 0 ? 1.5 : 1;
            if (rng() < baseRisk * skippedMult) {
              life.fertility.pregnancy = { ...life.fertility.pregnancy, miscarriage: true, miscarriageWeek: newWeek };
              life.log = [...(life.log || []), { day: g.life.day, hour: g.life.hour, text: `Miscarriage at ${newWeek} weeks. The pregnancy has ended.` }];
              life.fertility.moodPenalty = (life.fertility.moodPenalty || 0) + 20;
              life.fertility.relationshipStrain = (life.fertility.relationshipStrain || 0) + 10;
            }
          }
          if (newWeek >= 24 && newWeek < 37 && p.complications?.includes("pretermLabor")) {
            if (rng() < 0.02) {
              life.fertility.pregnancy = { ...life.fertility.pregnancy, pretermLabor: true };
              life.log = [...(life.log || []), { day: g.life.day, hour: g.life.hour, text: `Preterm labor at ${newWeek} weeks. You are admitted for monitoring.` }];
            }
          }
        }
      }
      if (life.fertility.treatmentLoan && life.fertility.treatmentLoan.balance > 0) {
        const payment = life.fertility.treatmentLoan.weeklyPayment;
        if (money >= payment) {
          money -= payment;
          life.fertility.treatmentLoan = { ...life.fertility.treatmentLoan, balance: Math.max(0, life.fertility.treatmentLoan.balance - payment) };
          life.log = [...(life.log || []), { day: g.life.day, hour: g.life.hour, text: `Treatment loan payment: $${payment}. Remaining balance: $${life.fertility.treatmentLoan.balance}.` }];
        }
      }
      if (life.fertility.savingsGoal && life.fertility.savingsGoal.autoContribute && money >= life.fertility.savingsGoal.monthly) {
        const monthly = life.fertility.savingsGoal.monthly;
        money -= monthly;
        life.fertility.savingsGoal = { ...life.fertility.savingsGoal, saved: life.fertility.savingsGoal.saved + monthly };
        life.log = [...(life.log || []), { day: g.life.day, hour: g.life.hour, text: `Auto-contributed $${monthly} to treatment fund.` }];
      }
      return { ...g, money, life };
    },

    day(g, rng) {
      const f = fertilityOf(g);
      if (!f || Object.keys(f).length === 0) return g;
      let life = { ...g.life, fertility: { ...f } };
      let mood = g.mood ?? 60;
      if (life.fertility.moodPenalty && life.fertility.moodPenalty > 0) {
        life.fertility.moodPenalty = Math.max(0, life.fertility.moodPenalty - 0.5);
        mood = Math.max(0, mood - 0.5);
      }
      if (life.fertility.relationshipStrain && life.fertility.relationshipStrain > 0) {
        life.fertility.relationshipStrain = Math.max(0, life.fertility.relationshipStrain - 0.1);
      }
      if (life.fertility.contraception && life.fertility.contraception !== "none" && !pregnancyOf({ life })) {
        const method = life.fertility.contraception;
        const info = CONTRACEPTION[method];
        if (info) {
          const dailyFail = info.failure / 100 / 365;
          if (rng() < dailyFail) {
            life.fertility.pregnancy = {
              week: 4,
              conceptionDay: g.life.day,
              type: "contraceptionFailure",
              dueDay: g.life.day + 266,
              complications: [],
              prenatalVisits: 0,
              onLeave: false,
              grief: false,
            };
            life.log = [...(life.log || []), { day: g.life.day, hour: g.life.hour, text: `Contraception failed. You are pregnant.` }];
          }
        }
      }
      return { ...g, mood, life };
    },

    week(g, _rng) {
      const f = fertilityOf(g);
      if (!f || Object.keys(f).length === 0) return g;
      let life = { ...g.life, fertility: { ...f } };
      if (life.fertility.treatmentLoan && life.fertility.treatmentLoan.balance > 0) {
        const interest = Math.round(life.fertility.treatmentLoan.balance * 0.08 / 52);
        life.fertility.treatmentLoan.balance += interest;
        life.log = [...(life.log || []), { day: g.life.day, hour: g.life.hour, text: `Treatment loan interest accrued: $${interest}. New balance: $${life.fertility.treatmentLoan.balance}.` }];
      }
      if (life.fertility.savingsGoal) {
        const goal = life.fertility.savingsGoal;
        if (goal.saved >= goal.target) {
          life.log = [...(life.log || []), { day: g.life.day, hour: g.life.hour, text: `Savings goal reached: $${goal.saved}. You can fund a treatment cycle.` }];
        }
      }
      return { ...g, life };
    },

    callDone(g, info, _rng) {
      const f = fertilityOf(g);
      if (!f || Object.keys(f).length === 0) return g;
      const p = pregnancyOf(g);
      if (p && info.source === "shift" && info.jobId && (info.died || info.correct === false)) {
        let life = { ...g.life, fertility: { ...f } };
        // Use a local rng call for the 10% chance
        const localRng = Math.random;
        if (localRng() < 0.1) {
          const complications = [...(p.complications || []), "shiftTrauma"];
          life.fertility.pregnancy = { ...p, complications };
          life.log = [...(life.log || []), { day: g.life.day, hour: g.life.hour, text: "The call was rough. You're monitoring the pregnancy more closely now." }];
        }
        return { ...g, life };
      }
      return g;
    },

    shiftDone(g, _jobId, _rng) {
      const f = fertilityOf(g);
      if (!f || Object.keys(f).length === 0) return g;
      const p = pregnancyOf(g);
      if (p && p.week > 12 && p.week < 36 && !p.onLeave) {
        let life = { ...g.life, fertility: { ...f } };
        let fatigue = g.fatigue ?? 0;
        let mood = g.mood ?? 60;
        fatigue = Math.min(100, fatigue + 5);
        mood = Math.max(0, mood - 2);
        life.log = [...(life.log || []), { day: g.life.day, hour: g.life.hour, text: "The shift was long. Your body reminds you that you're growing a person." }];
        return { ...g, fatigue, mood, life };
      }
      return g;
    },
  },

  status(g) {
    const f = fertilityOf(g);
    if (!f || Object.keys(f).length === 0) return [];
    const chips = [];
    const p = pregnancyOf(g);
    if (p) {
      chips.push({ label: `Pregnant ${p.week}w`, tone: p.complications?.length ? "warn" : "good" });
      if (p.onLeave) chips.push({ label: "On maternity leave", tone: "good" });
      if (p.miscarriage) chips.push({ label: "Miscarriage", tone: "bad" });
      if (p.pretermLabor) chips.push({ label: "Preterm labor", tone: "bad" });
    }
    if (f.contraception && f.contraception !== "none") {
      const info = CONTRACEPTION[f.contraception];
      chips.push({ label: `Contraception: ${info.name}`, tone: "good" });
    }
    if (f.ivfCycles > 0 || f.iuiCycles > 0) {
      chips.push({ label: `Cycles: IVF ${f.ivfCycles || 0} / IUI ${f.iuiCycles || 0}`, tone: f.ivfSuccess || f.iuiSuccess ? "good" : "warn" });
    }
    if (f.treatmentLoan && f.treatmentLoan.balance > 0) {
      chips.push({ label: `Treatment loan: $${f.treatmentLoan.balance}`, tone: "warn" });
    }
    if (f.savingsGoal) {
      chips.push({ label: `Treatment fund: $${f.savingsGoal.saved} / $${f.savingsGoal.target}`, tone: f.savingsGoal.saved >= f.savingsGoal.target ? "good" : "warn" });
    }
    if (f.relationshipStrain && f.relationshipStrain > 10) {
      chips.push({ label: "Relationship strain", tone: "bad" });
    }
    if (f.moodPenalty && f.moodPenalty > 10) {
      chips.push({ label: "Grief from failed cycles", tone: "bad" });
    }
    return chips;
  },

  panels: {},
};

// Export helpers for other packs / tests
export { fertilityOf, pregnancyOf, ageBand, IVF_SUCCESS_BY_AGE, IUI_SUCCESS_BY_AGE, MISCARRIAGE_BY_AGE, CONTRACEPTION, insuranceCoverage };
/* eslint-enable no-unused-vars */