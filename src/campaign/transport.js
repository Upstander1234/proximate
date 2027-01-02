export const GEO = {
  home: { x: 0, y: 0, district: "campus" },
  lecture: { x: 0.6, y: 0.4, district: "campus" },
  library: { x: 0.5, y: 0.7, district: "campus" },
  station: { x: 0.9, y: 0.2, district: "campus" },
  gym: { x: 1.1, y: 0.8, district: "campus" },
  coffee: { x: 1.6, y: -0.2, district: "downtown" },
  bikeshop: { x: 1.4, y: -0.6, district: "downtown" },
  grocery: { x: 1.0, y: -1.0, district: "downtown" },
  diner: { x: 2.0, y: -0.5, district: "downtown" },
  bar: { x: 2.4, y: -0.8, district: "downtown" },
  thrift: { x: 2.2, y: -1.2, district: "downtown" },
  courthouse: { x: 2.6, y: -0.2, district: "downtown" },
  dispatch: { x: 2.8, y: 0.3, district: "downtown" },
  mall: { x: 3.5, y: -1.5, district: "downtown" },
  park: { x: -1.2, y: 1.5, district: "riverside" },
  arena: { x: -1.8, y: 2.4, district: "riverside" },
  hospital: { x: -0.5, y: 2.6, district: "riverside" },
  college: { x: 3.6, y: 2.2, district: "eastside" },
  rescue: { x: 4.2, y: 2.8, district: "eastside" },
  ems4: { x: 3.0, y: 1.2, district: "eastside" },
  crosswind: { x: 5.2, y: -0.6, district: "industrial" },
  dealership: { x: 5.5, y: 0.8, district: "industrial" },
};

import { METRO_LINE, TRAIN_LINE, lineTrip } from "./transit.js";

export const MODES = {
  walk: { speed: 5, overhead: 0, fare: 0 }, // Walking is free and has no overhead.
  bus: { speed: 20, wait: 0.17, stopWalk: 0.1, fare: 2 }, // Bus speed includes stops, plus average wait and stop access.
  metro: { speed: 28, wait: 0.12, dwell: 0.025, fare: 2.75 }, // Metro: wait, line run and a short stop at each station.
  train: { speed: 55, wait: 0.25, dwell: 0.02, fare: 4.5 }, // Regional rail: longer wait, faster line run.
  bike: { lockTime: 0.05 }, // Biking uses the owned bike speed and takes time to lock and unlock.
  car: { speed: 32 }, // Driving uses a fixed road speed, plus parking search and walking time.
};

export const VEHICLES = {
  usedBike: { kind: "bike", name: "Used commuter bike", price: 120, speed: 14, lock: "cable" },
  hybridBike: { kind: "bike", name: "New hybrid bike", price: 480, speed: 16, lock: "ulock" },
  ebike: { kind: "bike", name: "E-bike", price: 1450, speed: 24, lock: "ulock" },
  beater: { kind: "car", name: "2009 hatchback", price: 3200, gasPerKm: 0.14, breakdownPerTrip: 0.02, insuranceWeekly: 30 },
  sedan: { kind: "car", name: "Used sedan", price: 8900, gasPerKm: 0.10, breakdownPerTrip: 0.003, insuranceWeekly: 35 },
  compact: { kind: "car", name: "New compact", price: 23500, gasPerKm: 0.08, breakdownPerTrip: 0, insuranceWeekly: 45 },
};

const FREE_LOT = { kind: "lot", upfront: 0, perHour: 0, search: 0.05, walk: 0.05, ticketPerHour: 0 };
const CAMPUS_PERMIT = { kind: "permit", upfront: 0, perHour: 0, search: 0.1, walk: 0.05, ticketPerHour: 0.15 };
const CAMPUS_VISITOR = { kind: "permit", upfront: 3, perHour: 0, search: 0.15, walk: 0.05, ticketPerHour: 0.15 };
const METER = { kind: "meter", upfront: 0, perHour: 1.5, search: 0.2, walk: 0.05, ticketPerHour: 0.12 };
const GARAGE = { kind: "garage", upfront: 6, perHour: 0, search: 0.1, walk: 0.1, ticketPerHour: 0.2 };

export const PARKING = {
  home: { kind: "lot", upfront: 0, perHour: 0, search: 0, walk: 0, ticketPerHour: 0 },
  lecture: CAMPUS_VISITOR,
  library: CAMPUS_VISITOR,
  gym: CAMPUS_VISITOR,
  station: CAMPUS_VISITOR,
  coffee: METER,
  bikeshop: METER,
  grocery: METER,
  diner: METER,
  bar: METER,
  thrift: METER,
  courthouse: METER,
  dispatch: METER,
  mall: FREE_LOT,
  park: FREE_LOT,
  college: FREE_LOT,
  rescue: FREE_LOT,
  ems4: FREE_LOT,
  crosswind: FREE_LOT,
  dealership: FREE_LOT,
  arena: FREE_LOT,
  hospital: GARAGE,
};

const DEFAULT_TRANSPORT = {
  bike: null,
  car: null,
  carLoan: null,
  busPassUntil: 0,
  campusPermitUntil: 0,
  parkedAt: null,
  tickets: [],
  license: { suspendedUntil: 0 },
};

const transportOf = (g) => ({ ...DEFAULT_TRANSPORT, ...g.life.transport,
  license: { ...DEFAULT_TRANSPORT.license, ...g.life.transport?.license },
  tickets: [...(g.life.transport?.tickets || [])] });

const withTransport = (g, transport) => ({ ...g, life: { ...g.life, transport } });
const addLog = (g, text) => ({ ...g, life: { ...g.life, log: [...(g.life.log || []), {
  day: g.life.day ?? 1, hour: g.life.hour ?? 0, text,
}] } });
const updateTransport = (g, changes) => withTransport(g, { ...transportOf(g), ...changes });
const locationOf = (place) => GEO[place] || GEO.home;
const dayOf = (g) => g.life.day ?? 1;
const hourOf = (g) => g.life.hour ?? 0;
const absoluteHour = (day, hour) => day * 24 + hour;
const seasonIndex = (day) => Math.floor(((day - 1) % 112) / 28);
export const availableVehicle = (g, kind) => {
  const id = transportOf(g)[kind];
  return id && VEHICLES[id]?.kind === kind ? VEHICLES[id] : null;
};

export function roadKm(a, b) {
  if (a === b) return 0;
  const from = locationOf(a), to = locationOf(b);
  // Streets run on a grid, so road distance follows the Manhattan path TownMap draws. The 0.9 factor is the
  // share of a Manhattan trip a real route drives (some streets cut diagonally); it is fitted to the existing
  // home to arena walking calibration of 0.75 h (verifyTransport), not measured: no anchor beyond that.
  return Math.max(0.3, 0.9 * (Math.abs(to.x - from.x) + Math.abs(to.y - from.y)));
}

export function parkingPlan(g, to, { risky = false } = {}) {
  const t = transportOf(g), parking = PARKING[to] || FREE_LOT;
  const campusValid = t.campusPermitUntil >= dayOf(g);
  const arenaEvent = to === "arena" && [4, 5].includes((dayOf(g) - 1) % 7) && hourOf(g) >= 17 && hourOf(g) < 24;
  const eventParking = { kind: "lot", upfront: 20, perHour: 0, search: 0.25, walk: 0.1, ticketPerHour: 0 };
  let plan = arenaEvent ? eventParking : parking.kind === "permit" && campusValid ? CAMPUS_PERMIT : parking;
  plan = { ...plan, legal: true, why: null };

  if (risky && plan.ticketPerHour > 0) {
    plan = { ...plan, upfront: 0, perHour: 0, search: 0.02, walk: 0.02, legal: false, why: "Risky parking selected." };
  } else if (plan.upfront > (g.money || 0)) {
    if (plan.ticketPerHour > 0) {
      plan = { ...plan, upfront: 0, perHour: 0, search: 0.02, walk: 0.02, legal: false,
        why: "Not enough cash for legal parking, so risky parking was selected." };
    } else {
      plan = { ...plan, why: "Not enough cash for parking." };
    }
  }
  return plan;
}

export const straightKm = (loc, to) => {
  if (loc === to) return 0;
  const from = locationOf(loc), dest = locationOf(to);
  return Math.hypot(dest.x - from.x, dest.y - from.y);
};

/** Time and distance for a transit line trip. The ride follows the line, plus walking access. */
function lineMode(lineTripResult, mode, fare, open) {
  const m = MODES[mode];
  const hoursTaken = lineTripResult.rideKm / m.speed + m.wait + lineTripResult.stops * m.dwell
    + lineTripResult.accessKm / MODES.walk.speed;
  return {
    mode, available: open, why: open ? null : `No ${mode === "metro" ? "metro" : "trains"} now`,
    hours: hoursTaken, cost: fare, km: lineTripResult.km, rideKm: lineTripResult.rideKm,
    accessKm: lineTripResult.accessKm, stops: lineTripResult.stops,
    fromStation: lineTripResult.fromStation.name, toStation: lineTripResult.toStation.name,
    route: mode, effects: {},
  };
}

export function modesFor(g, to) {
  const fromId = g.life.location || "home";
  const km = roadKm(fromId, to);
  const day = dayOf(g), hour = hourOf(g), t = transportOf(g);
  const bike = availableVehicle(g, "bike"), car = availableVehicle(g, "car");
  const winterFactor = seasonIndex(day) === 3 ? 0.8 : 1;
  const bikeSpeed = bike ? bike.speed * winterFactor : 0;
  const plan = parkingPlan(g, to);
  const passValid = t.busPassUntil >= day;
  const suspended = t.license.suspendedUntil >= day;
  const bikeRide = bike ? km / bikeSpeed : 0;
  const carDrive = car ? km / MODES.car.speed : 0;
  const from = locationOf(fromId), dest = locationOf(to);
  const metro = lineMode(lineTrip(from, dest, METRO_LINE), "metro", MODES.metro.fare, hour >= 5.5 && hour < 23.5);
  const train = lineMode(lineTrip(from, dest, TRAIN_LINE), "train", MODES.train.fare, hour >= 6 && hour < 22);
  return [
    { mode: "walk", available: true, why: null, hours: km / MODES.walk.speed, cost: 0, km, route: "road", effects: {} },
    { mode: "bus", available: hour >= 6 && hour < 23, why: hour >= 6 && hour < 23 ? null : "No buses now",
      hours: km / MODES.bus.speed + MODES.bus.wait + MODES.bus.stopWalk, cost: passValid ? 0 : MODES.bus.fare, km, route: "road", effects: {} },
    metro,
    train,
    { mode: "bike", available: Boolean(bike), why: bike ? null : "No bike",
      hours: bikeRide + MODES.bike.lockTime, cost: 0, km, route: "road",
      effects: bike ? { fatigue: bikeRide * 3, fitness: bikeRide * 0.3, stamina: bikeRide * 0.3 } : {} },
    { mode: "car", available: Boolean(car) && !suspended && (!plan.why || !plan.why.includes("Not enough cash for parking.")),
      why: suspended ? "License suspended" : car ? plan.why : "No car",
      hours: carDrive + plan.search + plan.walk, cost: car ? km * car.gasPerKm + plan.upfront : 0, km, route: "road", effects: {} },
  ];
}

export function bestMode(g, to) {
  return modesFor(g, to).filter((entry) => entry.available).reduce((best, entry) =>
    !best || entry.hours < best.hours ? entry : best, null);
}

function nightSegments(start, end) {
  const segments = [];
  for (let cursor = start; cursor < end;) {
    const next = Math.min(end, Math.floor(cursor) + 1);
    const clockHour = ((Math.floor(cursor) % 24) + 24) % 24;
    if (clockHour >= 20 || clockHour < 6) segments.push(next - cursor);
    cursor = next;
  }
  return segments;
}

export function depart(g, rng = Math.random) {
  const t = transportOf(g), parked = t.parkedAt;
  if (!parked || parked.loc !== g.life.location
    || (parked.mode !== "car" && parked.mode !== "bike") || !availableVehicle(g, parked.mode)) return g;

  const hoursParked = Math.max(0, absoluteHour(dayOf(g), hourOf(g)) - absoluteHour(parked.day, parked.hour));
  let next = updateTransport(g, { parkedAt: null });
  if (parked.mode === "car" && parked.legal && (PARKING[parked.loc] || FREE_LOT).kind === "meter" && hoursParked > 0) {
    const fee = (PARKING[parked.loc] || FREE_LOT).perHour * Math.ceil(hoursParked);
    next = { ...next, money: (next.money || 0) - fee };
    next = addLog(next, `You paid $${fee.toFixed(2)} for parking.`);
  }
  if (parked.mode === "car" && !parked.legal) {
    const ticketChance = 1 - (1 - ((PARKING[parked.loc] || FREE_LOT).ticketPerHour)) ** hoursParked;
    if (rng() < ticketChance) {
      const ticket = { day: dayOf(g), amount: 45, paid: false };
      next = updateTransport(next, { tickets: [...transportOf(next).tickets, ticket] });
      next = addLog(next, `You got a $45 parking ticket at ${parked.loc}.`);
    }
  }
  if (parked.mode === "bike" && parked.loc !== "home") {
    const bike = availableVehicle(g, "bike");
    const lockChance = bike?.lock === "ulock" ? 0.005 : 0.03;
    const district = locationOf(parked.loc).district;
    if (district === "downtown" || district === "riverside") {
      const stolen = nightSegments(absoluteHour(parked.day, parked.hour), absoluteHour(dayOf(g), hourOf(g)))
        .some((segmentHours) => rng() < 1 - (1 - lockChance) ** segmentHours);
      if (stolen && bike) {
        next = updateTransport(next, { bike: null });
        next = addLog(next, `Your bike was stolen from outside ${parked.loc}.`);
      }
    }
  }
  return next;
}

export function arrive(g, to, mode, plan = null) {
  const t = transportOf(g);
  const parkedAt = mode === "bike" || mode === "car"
    ? { loc: to, mode, day: dayOf(g), hour: hourOf(g), legal: plan?.legal ?? true }
    : null;
  return updateTransport(g, { ...t, parkedAt });
}

export function tripOutcome(g, to, mode, opts = {}, rng = Math.random) {
  const entry = modesFor(g, to).find((candidate) => candidate.mode === mode);
  const plan = mode === "car" ? parkingPlan(g, to, { risky: opts.risky }) : null;
  const result = {
    hours: entry?.hours || 0, cost: entry?.cost || 0, effects: entry?.effects || {}, log: [],
    breakdown: false,
  };
  if (!entry?.available) {
    return { hours: 0, cost: 0, effects: {}, log: [entry?.why || "Travel mode unavailable."], breakdown: false };
  }
  if (plan?.why) result.log.push(plan.why);
  if (mode === "car" && plan?.why && plan.why.includes("Not enough cash for parking.")) {
    return { hours: 0, cost: 0, effects: {}, log: ["Not enough cash for parking."], breakdown: false };
  }
  if (mode === "car") {
    const car = availableVehicle(g, "car");
    if (car && plan) {
      result.hours = entry.km / MODES.car.speed + plan.search + plan.walk;
      result.cost = entry.km * car.gasPerKm + plan.upfront;
    }
    if (car && rng() < car.breakdownPerTrip) {
      result.hours += 1;
      result.cost += 180;
      result.breakdown = true;
      result.log.push("The car broke down. Repairs cost $180 and took an extra hour.");
    }
  }
  return result;
}

export function buyBlock(g, id, { finance = false } = {}, { isPaidJob } = {}) {
  const vehicle = VEHICLES[id];
  if (!vehicle) return "Unknown vehicle";
  const t = transportOf(g);
  if (t[vehicle.kind]) return vehicle.kind === "car" ? "You already own a car" : "You already own a bike";
  if (!finance && (g.money || 0) < vehicle.price) return `You need $${vehicle.price} to buy this`;
  if (finance) {
    if (vehicle.kind !== "car") return "Bikes cannot be financed";
    const jobs = g.life.jobs || [];
    if (!jobs.some((jobId) => isPaidJob ? isPaidJob(jobId) : false)) return "You need a paid job to finance a car";
    if ((g.money || 0) < vehicle.price * 0.1) return "You need the 10% down payment";
  }
  return null;
}

export function buyVehicle(g, id, opts = {}, jobsInfo = {}) {
  if (buyBlock(g, id, opts, jobsInfo)) return g;
  const vehicle = VEHICLES[id], finance = opts.finance || false;
  const down = finance ? vehicle.price * 0.1 : vehicle.price;
  const t = transportOf(g);
  const carLoan = finance ? {
    balance: vehicle.price - down,
    weekly: (vehicle.price - down) * (0.09 / 52) / (1 - (1 + 0.09 / 52) ** -156),
    missed: 0,
  } : t.carLoan;
  return { ...updateTransport(g, { ...t, [vehicle.kind]: id, carLoan }), money: (g.money || 0) - down };
}

export function sellVehicle(g, kind) {
  const t = transportOf(g), id = t[kind], vehicle = VEHICLES[id];
  if (!vehicle || vehicle.kind !== kind) return g;
  const resale = vehicle.price * (kind === "car" ? 0.55 : 0.5);
  const loan = kind === "car" ? (t.carLoan?.balance || 0) : 0;
  const net = resale - loan;
  if (net < 0 && (g.money || 0) < -net) return g;
  const nextTransport = { ...t, [kind]: null, parkedAt: t.parkedAt?.mode === kind ? null : t.parkedAt };
  if (kind === "car") nextTransport.carLoan = null;
  return { ...updateTransport(g, nextTransport), money: (g.money || 0) + net };
}

function buyPass(g, type, price) {
  if ((g.money || 0) < price) return g;
  const endDay = Math.ceil(dayOf(g) / 28) * 28;
  return { ...updateTransport(g, { [type]: endDay }), money: (g.money || 0) - price };
}

export const buyBusPass = (g) => buyPass(g, "busPassUntil", 40);
export const buyCampusPermit = (g) => buyPass(g, "campusPermitUntil", 90);

export function payTickets(g) {
  const t = transportOf(g);
  const unpaid = t.tickets.filter((ticket) => !ticket.paid);
  const total = unpaid.reduce((sum, ticket) => sum + ticket.amount, 0);
  if (total === 0) return g;
  if ((g.money || 0) < total) return addLog(g, `You need $${total} to pay all parking tickets.`);
  return { ...updateTransport(g, { tickets: t.tickets.map((ticket) => ticket.paid ? ticket : { ...ticket, paid: true }) }),
    money: (g.money || 0) - total };
}

export function weeklyTransport(g) {
  const t = transportOf(g);
  let next = g;
  let updated = t;
  const car = availableVehicle(g, "car");
  if (car) {
    next = { ...next, money: (next.money || 0) - car.insuranceWeekly };
    next = addLog(next, `Car insurance cost $${car.insuranceWeekly}.`);
    if (updated.carLoan) {
      const loan = updated.carLoan;
      if ((next.money || 0) >= loan.weekly) {
        const payment = Math.min(loan.weekly, loan.balance);
        next = { ...next, money: next.money - payment };
        updated = { ...updated, carLoan: { ...loan, balance: Math.max(0, loan.balance - payment), missed: 0 } };
        next = addLog(next, `You paid $${payment.toFixed(2)} on your car loan.`);
      } else {
        const missed = loan.missed + 1;
        updated = { ...updated, carLoan: { ...loan, missed } };
        next = addLog(next, "You missed your weekly car loan payment.");
        if (missed >= 3) {
          updated = { ...updated, car: null, carLoan: null,
            parkedAt: updated.parkedAt?.mode === "car" ? null : updated.parkedAt };
          next = addLog(next, "Your car was repossessed after three missed payments.");
        }
      }
    }
  }
  const day = dayOf(g);
  updated = { ...updated, tickets: updated.tickets.map((ticket) => {
    if (!ticket.paid && !ticket.escalated && day - ticket.day > 28) {
      return { ...ticket, amount: ticket.amount * 2, escalated: true };
    }
    return ticket;
  }) };
  const unpaidCount = updated.tickets.filter((ticket) => !ticket.paid).length;
  if (unpaidCount >= 3 && updated.license.suspendedUntil < day + 28) {
    updated = { ...updated, license: { ...updated.license, suspendedUntil: day + 28 } };
    next = addLog(next, "Your license was suspended for 28 days due to unpaid parking tickets.");
  }
  return withTransport(next, updated);
}

export function suspendLicense(g, days, reason) {
  const t = transportOf(g);
  const suspendedUntil = Math.max(t.license.suspendedUntil, dayOf(g) + days);
  const next = updateTransport(g, { license: { ...t.license, suspendedUntil } });
  return addLog(next, `Your license was suspended for ${days} days. ${reason}`);
}

export function licenseValid(g) {
  return transportOf(g).license.suspendedUntil < dayOf(g);
}
