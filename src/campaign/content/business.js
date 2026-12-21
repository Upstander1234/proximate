const ZERO = 0; // no anchor
const ONE = 1; // no anchor
const TWO = 2; // no anchor
const THREE = 3; // no anchor
const FOUR = 4; // no anchor
const FIVE = 5; // no anchor
const HALF = 0.5; // no anchor
const SEVEN = 7; // Days in a week: calendar convention.
const EIGHT = 8; // no anchor
const TEN = 10; // no anchor
const FOURTEEN = 14; // no anchor
const FIFTEEN = 15; // no anchor
const TWENTY = 20; // no anchor
const TWENTY_FIVE = 25; // no anchor
const THIRTY = 30; // no anchor
const FORTY = 40; // no anchor
const FIFTY = 50; // no anchor
const SIXTY = 60; // no anchor
const EIGHTY = 80; // no anchor
const ONE_HUNDRED = 100; // no anchor
const ONE_HUNDRED_FORTY = 140; // no anchor
const TWO_HUNDRED = 200; // no anchor
const FOUR_HUNDRED = 400; // no anchor
const FIVE_HUNDRED = 500; // no anchor
const SIX_HUNDRED = 600; // no anchor
const SEVEN_HUNDRED = 700; // no anchor
const TWELVE_HUNDRED = 1200; // no anchor
const FIFTEEN_HUNDRED = 1500; // no anchor
const BASE_DAY = 1; // First calendar day in the simulator.
const BASE_HOUR = 0; // Midnight fallback for saves without a clock hour.
const STARTUP_FEE = ONE_HUNDRED; // no anchor
const PERMIT_FEE = TWENTY_FIVE; // no anchor
const WEEKLY_RENT_PER_LOCATION = ONE_HUNDRED_FORTY; // no anchor
const INITIAL_PRICE = FOURTEEN; // no anchor
const INITIAL_SUPPLIER_STOCK = ZERO; // no anchor
const TARGET_INVENTORY = EIGHT; // no anchor
const SUPPLIER_UNIT_COST = FIVE; // no anchor
const BASE_CUSTOMERS = FIVE; // no anchor
const PRICE_DEMAND_STEP = FIVE; // no anchor
const CUSTOMER_SATISFACTION_STEP = TWENTY; // no anchor
const DAILY_OPERATING_COST = TEN; // no anchor
const TAX_RATE = 0.12; // no anchor
const CUSTOMER_COMPLAINT_CHANCE = 0.12; // no anchor
const CUSTOMER_PRAISE_CHANCE = 0.08; // no anchor
const COMPETITOR_CHANGE_CHANCE = 0.18; // no anchor
const COMPETITOR_PRESSURE_MAX = FOUR; // no anchor
const INITIAL_SATISFACTION = SIXTY; // no anchor
const INITIAL_COMPETITOR_PRESSURE = ONE; // no anchor
const SATISFACTION_CHANGE = FIVE; // no anchor
const SATISFACTION_MIN = ZERO; // no anchor
const SATISFACTION_MAX = ONE_HUNDRED; // no anchor
const CONSECUTIVE_SUCCESS_DAYS = FOURTEEN; // no anchor
const DISTRESS_DAYS = THREE; // no anchor
const STAFF_DAILY_WAGE = FIFTY; // no anchor
const STAFF_HOURS_PER_DAY = EIGHT; // no anchor
const STAFF_TIME_PER_HIRE = HALF; // no anchor
const OWNER_BASE_HOURS = ONE; // no anchor
const MAX_OWNER_HOURS = EIGHT; // no anchor
const COMMERCIAL_LOAN_MIN = TWO_HUNDRED; // no anchor
const COMMERCIAL_LOAN_MAX = FIFTEEN_HUNDRED; // no anchor
const LOAN_WEEKLY_PAYMENT = SIXTY; // no anchor
const LOAN_DEFAULT_MISSES = THREE; // no anchor
const LOAN_DEFAULT_CREDIT_PENALTY = ONE_HUNDRED; // no anchor
const COVENANT_MIN_SATISFACTION = FORTY; // no anchor
const COVENANT_MIN_COMPLIANCE = EIGHTY; // no anchor
const INITIAL_CREDIT = SEVEN_HUNDRED; // no anchor
const BANKRUPTCY_CREDIT_PENALTY = TWO_HUNDRED; // no anchor
const BANKRUPTCY_DEBT = TWELVE_HUNDRED; // no anchor
const EXPANSION_COST = SIX_HUNDRED; // no anchor
const EXIT_VALUE_PER_LOCATION = FOUR_HUNDRED; // no anchor
const MEDICAL_CONTRACT_REVENUE = ONE_HUNDRED; // no anchor
const EMS_STANDING_CHANGE = FIVE; // no anchor
const EMS_STANDING_MIN = ZERO; // no anchor
const EMS_STANDING_MAX = ONE_HUNDRED; // no anchor
const CUT_COMPLIANCE_PENALTY = TWENTY; // no anchor
const CUT_CORNER_REVENUE = FORTY; // no anchor
const AUDIT_CHANCE = 0.08; // no anchor
const AUDIT_CORNER_MULTIPLIER = 0.3; // no anchor
const AUDIT_FINE_PER_STAGE = ONE_HUNDRED; // no anchor
const AUDIT_COMPLIANCE_PENALTY = FIFTEEN; // no anchor
const CONTRACT_SUSPENSION_STAGE = TWO; // no anchor
const CONTRACT_TERMINATION_STAGE = THREE; // no anchor
const MEDICAL_COMPLIANCE_INITIAL = ONE_HUNDRED; // no anchor
const HOURS_IN_DAY = 24; // Hours in a day: calendar convention.
const DEFAULT_CREDIT = INITIAL_CREDIT;

const TYPES = {
  restaurant: { label: "restaurant", price: INITIAL_PRICE, supplier: "food wholesalers" },
  retail: { label: "retail store", price: TWENTY, supplier: "regional distributors" },
  transport: { label: "transport company", price: THIRTY, supplier: "vehicle and fuel suppliers" },
  medicalTransport: { label: "medical transport company", price: FORTY, supplier: "medical equipment suppliers" },
  consulting: { label: "consulting firm", price: FIFTY, supplier: "professional service vendors" },
};

const emptyBusiness = () => ({
  active: false,
  status: "unstarted",
  type: null,
  companyName: "",
  owner: "player",
  registered: false,
  permits: [],
  rentWeekly: ZERO,
  locations: ZERO,
  inventory: ZERO,
  price: ZERO,
  supplier: "",
  staff: [],
  satisfaction: ZERO,
  complaints: ZERO,
  competitorPressure: ZERO,
  taxesDue: ZERO,
  expenses: ZERO,
  revenue: ZERO,
  lifetimeProfit: ZERO,
  profitableDays: ZERO,
  lossDays: ZERO,
  lastDay: null,
  lastWeek: null,
  loan: null,
  credit: DEFAULT_CREDIT,
  contract: "none",
  compliance: MEDICAL_COMPLIANCE_INITIAL,
  audits: ZERO,
  cornerCutStage: ZERO,
  emsStanding: ZERO,
  bankrupt: false,
});

const businessOf = (g) => g?.life?.business || emptyBusiness();
const dayOf = (g) => g?.life?.day ?? BASE_DAY;
const hourOf = (g) => g?.life?.hour ?? BASE_HOUR;

function withBusiness(g, business) {
  const life = g?.life || {};
  return { ...g, life: { ...life, business } };
}

function log(g, text) {
  const life = g?.life || {};
  return {
    ...g,
    life: {
      ...life,
      log: [...(life.log || []), { day: life.day ?? BASE_DAY, hour: life.hour ?? BASE_HOUR, text }],
    },
  };
}

function updateBusiness(g, update) {
  return withBusiness(g, update({ ...emptyBusiness(), ...businessOf(g) }));
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function charge(g, amount) {
  return { ...g, money: (g.money ?? ZERO) - amount };
}

function operating(g, business = businessOf(g)) {
  return business.active && business.registered && ["active", "successful", "distressed"].includes(business.status);
}

function startBusiness(g, type, rng = Math.random) {
  void rng;
  const details = TYPES[type];
  if (!details) return log(g, "Choose a recognized business type before registering.");
  if (operating(g)) return log(g, "You already own an operating business.");
  const cost = STARTUP_FEE + PERMIT_FEE;
  if ((g.money ?? ZERO) < cost) return log(g, `You need $${cost} for registration and permits.`);
  const next = charge(g, cost);
  const business = {
    ...emptyBusiness(),
    active: true,
    status: "active",
    type,
    companyName: `Northwood ${details.label}`,
    registered: true,
    permits: ["business license", "occupancy permit"],
    rentWeekly: WEEKLY_RENT_PER_LOCATION,
    locations: ONE,
    inventory: INITIAL_SUPPLIER_STOCK,
    price: details.price,
    supplier: details.supplier,
    satisfaction: INITIAL_SATISFACTION,
    competitorPressure: INITIAL_COMPETITOR_PRESSURE,
    contract: type === "medicalTransport" ? "eligible" : "none",
    compliance: MEDICAL_COMPLIANCE_INITIAL,
  };
  return log(withBusiness(next, business), `${business.companyName} is registered with permits and a commercial lease.`);
}

function businessBlock(g) {
  return operating(g) ? null : "Register a business first.";
}

function startBlock(g) {
  return operating(g) ? "You already own an operating business." :
    (g.money ?? ZERO) < STARTUP_FEE + PERMIT_FEE ? `You need $${STARTUP_FEE + PERMIT_FEE} to register.` : null;
}

function businessHours(g) {
  const business = businessOf(g);
  if (!operating(g)) return ZERO;
  const staffTime = business.staff.length * STAFF_TIME_PER_HIRE;
  return Math.min(MAX_OWNER_HOURS, OWNER_BASE_HOURS + staffTime + Math.max(ZERO, business.locations - ONE));
}

function advanceOwnerClock(g, hours) {
  if (hours <= ZERO) return g;
  const absolute = (dayOf(g) - ONE) * HOURS_IN_DAY + hourOf(g) + hours;
  const day = Math.floor(absolute / HOURS_IN_DAY) + ONE;
  const hour = absolute % HOURS_IN_DAY;
  const fatigue = clamp((g.fatigue ?? ZERO) + hours * TWO, ZERO, ONE_HUNDRED);
  return { ...g, fatigue, life: { ...g.life, day, hour } };
}

function runBusinessActivity(g) {
  const business = businessOf(g);
  if (!operating(g, business)) return log(g, "There is no active business to run today.");
  const hours = businessHours(g);
  const additionalHours = Math.max(ZERO, hours - OWNER_BASE_HOURS);
  let next = advanceOwnerClock(g, additionalHours);
  next = updateBusiness(next, (state) => ({
    ...state,
    satisfaction: clamp(state.satisfaction + ONE, SATISFACTION_MIN, SATISFACTION_MAX),
  }));
  return log(next, `You spent ${hours} hours overseeing the business.`);
}

function hireStaff(g, { id, wage = STAFF_DAILY_WAGE, hours = STAFF_HOURS_PER_DAY } = {}) {
  if (!operating(g)) return log(g, "Register a business before hiring staff.");
  const staffId = id || `staff-${businessOf(g).staff.length + ONE}`;
  if (businessOf(g).staff.some((person) => person.id === staffId)) return g;
  return updateBusiness(g, (business) => ({
    ...business,
    staff: [...business.staff, { id: staffId, wage, hours }],
  }));
}

function fireStaff(g, id) {
  if (!operating(g)) return g;
  const staff = businessOf(g).staff;
  const targetId = id || staff.at(-ONE)?.id;
  if (!targetId || !staff.some((person) => person.id === targetId)) return g;
  return updateBusiness(g, (business) => ({
    ...business,
    staff: business.staff.filter((person) => person.id !== targetId),
  }));
}

function setPrice(g, price) {
  if (!operating(g) || !Number.isFinite(price) || price <= ZERO) return g;
  return updateBusiness(g, (business) => ({ ...business, price }));
}

function dailyOperations(g, rng = Math.random) {
  const business = businessOf(g);
  const today = dayOf(g);
  if (!operating(g, business) || business.lastDay === today) return g;

  const purchaseUnits = Math.max(ZERO, TARGET_INVENTORY - business.inventory);
  const supplierCost = purchaseUnits * SUPPLIER_UNIT_COST;
  const rent = Math.ceil(business.rentWeekly / SEVEN);
  const wages = business.staff.reduce((sum, person) => sum + person.wage * person.hours / STAFF_HOURS_PER_DAY, ZERO);
  const fixedCosts = rent + wages + DAILY_OPERATING_COST;
  const demand = Math.max(ZERO, BASE_CUSTOMERS +
    Math.floor(business.satisfaction / CUSTOMER_SATISFACTION_STEP) -
    business.competitorPressure -
    Math.max(ZERO, Math.floor((business.price - TYPES[business.type].price) / PRICE_DEMAND_STEP)));
  const unitsSold = Math.min(business.inventory + purchaseUnits, demand);
  const supply = business.inventory + purchaseUnits;
  const revenue = unitsSold * business.price +
    (business.type === "medicalTransport" && business.contract === "active" ? MEDICAL_CONTRACT_REVENUE : ZERO) +
    (business.type === "medicalTransport" && business.cornerCutStage > ZERO ? CUT_CORNER_REVENUE : ZERO);
  const preTaxProfit = revenue - supplierCost - fixedCosts;
  const taxes = Math.max(ZERO, Math.floor(preTaxProfit * TAX_RATE));
  const net = preTaxProfit - taxes;
  let satisfaction = business.satisfaction;
  let complaints = business.complaints;
  let complaintText = "";
  if (rng() < CUSTOMER_COMPLAINT_CHANCE) {
    complaints += ONE;
    satisfaction = clamp(satisfaction - SATISFACTION_CHANGE, SATISFACTION_MIN, SATISFACTION_MAX);
    complaintText = " A customer complaint was recorded.";
  } else if (rng() < CUSTOMER_PRAISE_CHANCE) {
    satisfaction = clamp(satisfaction + SATISFACTION_CHANGE, SATISFACTION_MIN, SATISFACTION_MAX);
  }
  let pressure = business.competitorPressure;
  if (rng() < COMPETITOR_CHANGE_CHANCE) pressure = clamp(pressure + (rng() < HALF ? -ONE : ONE), ZERO, COMPETITOR_PRESSURE_MAX);
  let status = business.status;
  let profitableDays = net > ZERO ? business.profitableDays + ONE : ZERO;
  let lossDays = net <= ZERO ? business.lossDays + ONE : ZERO;
  if (profitableDays >= CONSECUTIVE_SUCCESS_DAYS) status = "successful";
  if (lossDays >= DISTRESS_DAYS || (g.money ?? ZERO) + net < ZERO) status = "distressed";
  if ((g.money ?? ZERO) + net < ZERO) {
    status = "insolvent";
  }
  let next = {
    ...g,
    money: (g.money ?? ZERO) + net,
    life: { ...g.life },
  };
  next = updateBusiness(next, (state) => ({
    ...state,
    inventory: Math.max(ZERO, supply - unitsSold),
    satisfaction,
    complaints,
    competitorPressure: pressure,
    taxesDue: state.taxesDue + taxes,
    expenses: state.expenses + supplierCost + fixedCosts + taxes,
    revenue: state.revenue + revenue,
    lifetimeProfit: state.lifetimeProfit + net,
    profitableDays,
    lossDays,
    lastDay: today,
    status,
    active: status !== "insolvent",
  }));
  next = log(next, `Supplier ${business.supplier} delivered ${purchaseUnits} units. Business operations: $${revenue} revenue, $${supplierCost + fixedCosts} expenses, and $${taxes} tax accrued.${complaintText}`);
  if (business.type === "medicalTransport" && ["active", "probation"].includes(business.contract)) {
    next = auditMedicalTransport(next, rng);
  }
  return next;
}

function takeBusinessLoan(g, amount = FIVE_HUNDRED) {
  const business = businessOf(g);
  if (!operating(g)) return log(g, "Register a business before applying for a commercial loan.");
  if (business.loan) return log(g, "The business already has an outstanding commercial loan.");
  if (!Number.isFinite(amount) || amount < COMMERCIAL_LOAN_MIN || amount > COMMERCIAL_LOAN_MAX) {
    return log(g, `Commercial loans range from $${COMMERCIAL_LOAN_MIN} to $${COMMERCIAL_LOAN_MAX}.`);
  }
  const loan = {
    balance: amount,
    weeklyPayment: LOAN_WEEKLY_PAYMENT,
    missedPayments: ZERO,
    status: "current",
    covenants: {
      minimumSatisfaction: COVENANT_MIN_SATISFACTION,
      minimumCompliance: COVENANT_MIN_COMPLIANCE,
    },
  };
  return log(withBusiness({ ...g, money: (g.money ?? ZERO) + amount }, { ...business, loan }),
    `The lender approved a $${amount} commercial loan with operating, tax, and compliance covenants.`);
}

function checkCovenants(business) {
  const loan = business.loan;
  if (!loan) return true;
  return business.satisfaction >= loan.covenants.minimumSatisfaction &&
    business.compliance >= loan.covenants.minimumCompliance &&
    business.taxesDue === ZERO;
}

function weeklyBusiness(g) {
  let business = businessOf(g);
  const week = Math.floor((dayOf(g) - ONE) / SEVEN);
  const hasLiabilities = business.loan || business.taxesDue > ZERO;
  if ((!operating(g, business) && !hasLiabilities) || business.lastWeek === week) return g;
  let next = g;
  const taxOwed = business.taxesDue;
  if (taxOwed > ZERO && (next.money ?? ZERO) >= taxOwed) {
    next = { ...next, money: next.money - taxOwed };
    business = { ...business, taxesDue: ZERO };
    next = log(next, `You paid $${taxOwed} in business taxes.`);
  } else if (taxOwed > ZERO) {
    next = log(next, `Business taxes of $${taxOwed} remain unpaid.`);
  }
  if (business.loan && business.loan.status !== "defaulted") {
    const loan = business.loan;
    const covenantsMet = checkCovenants(business);
    if ((next.money ?? ZERO) >= loan.weeklyPayment && covenantsMet) {
      const payment = Math.min(loan.weeklyPayment, loan.balance);
      next = { ...next, money: next.money - payment };
      business = {
        ...business,
        loan: { ...loan, balance: Math.max(ZERO, loan.balance - payment), missedPayments: ZERO,
          status: loan.balance <= payment ? "paid" : "current" },
      };
      next = log(next, `You paid $${payment} on the commercial loan.`);
    } else {
      const missedPayments = loan.missedPayments + ONE;
      const defaulted = missedPayments >= LOAN_DEFAULT_MISSES;
      business = {
        ...business,
        loan: { ...loan, missedPayments, status: defaulted ? "defaulted" : "delinquent" },
        credit: defaulted ? Math.max(ZERO, business.credit - LOAN_DEFAULT_CREDIT_PENALTY) : business.credit,
        status: defaulted ? "defaulted" : business.status,
        active: defaulted ? false : business.active,
      };
      next = log(next, defaulted ?
        "The lender declared the business loan in default and reported it to the credit bureaus." :
        "You missed a commercial loan payment or failed a loan covenant.");
    }
  }
  return updateBusiness(next, () => ({ ...business, lastWeek: week }));
}

function expandBusiness(g) {
  const business = businessOf(g);
  if (!operating(g, business)) return log(g, "Register an operating business before expanding.");
  if (business.locations >= TWO) return log(g, "The business already has a second location.");
  if ((g.money ?? ZERO) < EXPANSION_COST) return log(g, `You need $${EXPANSION_COST} to lease and equip another location.`);
  const next = { ...g, money: g.money - EXPANSION_COST };
  return log(updateBusiness(next, (state) => ({
    ...state,
    locations: TWO,
    rentWeekly: WEEKLY_RENT_PER_LOCATION * TWO,
  })), "You opened a second location with a separate commercial lease.");
}

function exitBusiness(g, option = "close") {
  const business = businessOf(g);
  if (!business.active) return g;
  let cashChange = ZERO;
  let status = "closed";
  let owner = "former owner";
  if (option === "sell") {
    cashChange = EXIT_VALUE_PER_LOCATION * business.locations;
    status = "sold";
  } else if (option === "transfer") {
    status = "transferred";
    owner = "new owner";
  }
  const next = { ...g, money: (g.money ?? ZERO) + cashChange };
  return log(updateBusiness(next, (state) => ({ ...state, active: false, status, owner, contract: "ended" })),
    option === "sell" ? `You sold the business for $${cashChange}.` :
      option === "transfer" ? "You transferred the business to a new owner." : "You closed the business and ended the lease.");
}

function declareBankruptcy(g) {
  const business = businessOf(g);
  if (!business.active && business.status !== "defaulted" && business.status !== "insolvent" && !business.loan) return g;
  const next = { ...g, debt: (g.debt ?? ZERO) + BANKRUPTCY_DEBT };
  return log(updateBusiness(next, (state) => ({
    ...state,
    active: false,
    status: "bankrupt",
    bankrupt: true,
    credit: Math.max(ZERO, state.credit - BANKRUPTCY_CREDIT_PENALTY),
    owner: "former owner",
    contract: "ended",
  })), "You filed for business bankruptcy. The debt remains, and your credit record was damaged.");
}

function requestStateContract(g) {
  const business = businessOf(g);
  if (!operating(g, business) || business.type !== "medicalTransport") {
    return log(g, "Only an active medical transport company can request the state EMS contract.");
  }
  return log(updateBusiness(g, (state) => ({ ...state, contract: "active" })),
    "The state awarded your medical transport company a limited EMS transfer contract.");
}

function auditMedicalTransport(g, rng = Math.random) {
  const business = businessOf(g);
  if (business.type !== "medicalTransport" || !["active", "probation"].includes(business.contract)) return g;
  const chance = AUDIT_CHANCE + business.cornerCutStage * AUDIT_CORNER_MULTIPLIER;
  if (rng() >= Math.min(ONE, chance)) return g;
  const stage = business.cornerCutStage;
  const failed = stage > ZERO;
  const fine = failed ? AUDIT_FINE_PER_STAGE * stage : ZERO;
  const contract = stage >= CONTRACT_TERMINATION_STAGE ? "terminated" :
    stage >= CONTRACT_SUSPENSION_STAGE ? "probation" : business.contract;
  let next = { ...g, money: (g.money ?? ZERO) - fine };
  next = updateBusiness(next, (state) => ({
    ...state,
    audits: state.audits + ONE,
    compliance: clamp(state.compliance - (failed ? AUDIT_COMPLIANCE_PENALTY * stage : -ONE),
      ZERO, MEDICAL_COMPLIANCE_INITIAL),
    contract,
  }));
  return log(next, failed ?
    `A compliance audit found violations. The company was fined $${fine} and its contract is ${contract}.` :
    "A compliance audit found the required records in order.");
}

function cutMedicalTransportCorners(g) {
  const business = businessOf(g);
  if (!operating(g, business) || business.type !== "medicalTransport") {
    return log(g, "There are no medical transport shortcuts to take.");
  }
  const stage = Math.min(CONTRACT_TERMINATION_STAGE, business.cornerCutStage + ONE);
  const penalty = stage === ONE ? CUT_COMPLIANCE_PENALTY / TWO : CUT_COMPLIANCE_PENALTY;
  return log(updateBusiness(g, (state) => ({
    ...state,
    cornerCutStage: stage,
    compliance: clamp(state.compliance - penalty, ZERO, MEDICAL_COMPLIANCE_INITIAL),
  })), stage >= CONTRACT_TERMINATION_STAGE ?
    "You skipped required checks again. The contract is at risk of termination." :
      "You skipped a required vehicle check to save time. Compliance fell and an audit could expose it.");
}

function callDone(g, info = {}) {
  const business = businessOf(g);
  if (!operating(g, business) || business.type !== "medicalTransport" || business.contract === "none") return g;
  const change = info.correct && !info.died ? EMS_STANDING_CHANGE : -EMS_STANDING_CHANGE;
  return updateBusiness(g, (state) => ({
    ...state,
    emsStanding: clamp(state.emsStanding + change, EMS_STANDING_MIN, EMS_STANDING_MAX),
    compliance: clamp(state.compliance + (change > ZERO ? ONE : -TWO), ZERO, MEDICAL_COMPLIANCE_INITIAL),
  }));
}

function shiftDone(g, jobId) {
  void jobId;
  const business = businessOf(g);
  if (!operating(g, business) || business.type !== "medicalTransport") return g;
  return updateBusiness(g, (state) => ({
    ...state,
    emsStanding: clamp(state.emsStanding + ONE, EMS_STANDING_MIN, EMS_STANDING_MAX),
  }));
}

function bankruptcyFlag(g) {
  return businessOf(g).bankrupt === true;
}

const officeHours = [EIGHT, TWENTY]; // no anchor
const businessActivity = (id, name, desc, run, block = businessBlock) => ({
  id,
  at: ["businessOffice"],
  name,
  hours: OWNER_BASE_HOURS,
  desc,
  block,
  run,
});

export { bankruptcyFlag, businessHours, startBusiness, hireStaff, fireStaff, setPrice, takeBusinessLoan,
  expandBusiness, exitBusiness, declareBankruptcy, requestStateContract, cutMedicalTransportCorners,
  dailyOperations, weeklyBusiness, auditMedicalTransport };

export default {
  id: "business",
  locations: {
    businessOffice: {
      name: "Northwood Business Center",
      hours: officeHours,
      blurb: "Small commercial leases, permit filings, and a shared desk for local owners.",
    },
  },
  geo: {
    businessOffice: { x: 3.1, y: -0.3, district: "downtown" }, // no anchor
  },
  activities: [
    businessActivity("businessStartRestaurant", "Start a business: restaurant",
      "Register a restaurant, obtain permits, and sign a commercial lease.", (g, rng) => startBusiness(g, "restaurant", rng), startBlock),
    businessActivity("businessStartRetail", "Start a business: retail store",
      "Register a retail store, obtain permits, and sign a commercial lease.", (g, rng) => startBusiness(g, "retail", rng), startBlock),
    businessActivity("businessStartTransport", "Start a business: transport company",
      "Register a transport company, obtain permits, and sign a commercial lease.", (g, rng) => startBusiness(g, "transport", rng), startBlock),
    businessActivity("businessStartMedicalTransport", "Start a business: medical transport",
      "Register a medical transport company, obtain permits, and sign a commercial lease.", (g, rng) => startBusiness(g, "medicalTransport", rng), startBlock),
    businessActivity("businessStartConsulting", "Start a business: consulting",
      "Register a consulting firm, obtain permits, and sign a commercial lease.", (g, rng) => startBusiness(g, "consulting", rng), startBlock),
    businessActivity("runBusiness", "Run the business",
      "Handle owner oversight. Staff and additional locations increase the hours you spend.", runBusinessActivity),
    businessActivity("hireBusinessStaff", "Hire a staff member",
      "Add a paid employee to help serve customers.", (g) => hireStaff(g)),
    businessActivity("fireBusinessStaff", "Fire a staff member",
      "End the latest employee's job. Payroll falls, but the team may notice.", (g) => fireStaff(g)),
    businessActivity("adjustBusinessPrices", "Adjust prices",
      "Set prices that balance revenue against customer demand.", (g) => setPrice(g, businessOf(g).price + ONE)),
    businessActivity("businessLoan", "Apply for a commercial loan",
      "Request a loan with weekly payments and operating, tax, and compliance covenants.", (g) => takeBusinessLoan(g)),
    businessActivity("businessExpansion", "Open a second location",
      "Lease and equip another commercial location.", expandBusiness),
    businessActivity("businessRequestContract", "Request the state EMS contract",
      "Apply for a medical transport contract and accept its compliance requirements.", requestStateContract),
    businessActivity("businessCutCorners", "Skip a vehicle check",
      "Save time today by skipping a required check. Compliance audits can expose the decision.", cutMedicalTransportCorners),
    businessActivity("businessSell", "Sell the business",
      "Sell the business and leave its daily operations to a new owner.", (g) => exitBusiness(g, "sell")),
    businessActivity("businessTransfer", "Transfer the business",
      "Transfer ownership without a sale payment.", (g) => exitBusiness(g, "transfer")),
    businessActivity("businessClose", "Close the business",
      "End the commercial lease and stop operating.", (g) => exitBusiness(g, "close")),
    businessActivity("businessBankruptcy", "File for business bankruptcy",
      "Close an insolvent or defaulted business. Debt and credit consequences remain.", declareBankruptcy),
  ],
  hooks: {
    hour(g, rng) {
      void rng;
      return g;
    },
    day(g, rng) {
      return dailyOperations(g, rng);
    },
    week(g) {
      return weeklyBusiness(g);
    },
    callDone(g, info, rng) {
      void rng;
      return callDone(g, info);
    },
    shiftDone(g, jobId, rng) {
      void rng;
      return shiftDone(g, jobId);
    },
  },
  status(g) {
    const business = businessOf(g);
    if (!business.active && !business.bankrupt && !business.loan) return [];
    const tone = business.status === "successful" ? "good" :
      ["distressed", "insolvent", "defaulted", "bankrupt"].includes(business.status) ? "bad" : "warn";
    return [
      { label: `Business: ${business.status}`, tone },
      { label: `Customer satisfaction: ${business.satisfaction}`, tone: business.satisfaction < COVENANT_MIN_SATISFACTION ? "bad" : "good" },
      { label: `Business credit: ${business.credit}`, tone: business.credit < INITIAL_CREDIT ? "warn" : "good" },
      { label: `EMS contract: ${business.contract}`, tone: ["terminated", "ended"].includes(business.contract) ?
        "bad" : business.contract === "probation" ? "warn" : "good" },
      { label: `Owner: ${business.owner}`, tone: "warn" },
      { label: `Permits: ${business.permits.length}`, tone: "good" },
      { label: `Business revenue: $${business.revenue}`, tone: "good" },
      { label: `Business expenses: $${business.expenses}`, tone: "warn" },
      { label: `Lifetime profit: $${business.lifetimeProfit}`, tone: business.lifetimeProfit >= ZERO ? "good" : "bad" },
      { label: `Customer complaints: ${business.complaints}`, tone: business.complaints > ZERO ? "warn" : "good" },
      { label: `Compliance audits: ${business.audits}`, tone: business.audits > ZERO ? "warn" : "good" },
      { label: `EMS standing: ${business.emsStanding}`, tone: "good" },
    ];
  },
};
