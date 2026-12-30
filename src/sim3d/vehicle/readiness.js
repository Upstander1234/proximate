// readiness.js: the before-shift walk-around of the ambulance, as plain rules. Pure, no engine
// and no protected imports, so the 3D station (shift/stationSignOn.js) and the node checks
// (verifyVehicleReadiness.mjs) share it.
//
// A condition is plain data, the same things a driver looks at on the walk-around:
//   { fuelFrac, tires: { FL, FR, RL, RR } (damage 0 sound .. 1 wrecked), lights, siren,
//     oxygenFrac, supplies: { naloxone_in: n, pack: n, tq: n, ... } }
// checkReadiness(cond) returns { ok, items: [{ id, label, ok, note }], failed }.
// The truck in EMS Station 1 starts a shift low on fuel until somebody checks it and fills it;
// a stored `vehicle` on the shift setup replaces this default (the previous shift's truck).
// Nothing here imports shiftSetup.js: that module pulls the protected drug data in.

export const FUEL_MIN_FRAC = 0.25;    // [G] a quarter tank or more to start a shift
export const OXYGEN_MIN_FRAC = 0.25;  // [G] a quarter cylinder or more
export const TIRE_LIMIT = 0.5;        // damage at or over which a tire is not fit for the shift
// What every unit carries out of the station; counts are checked when the call stocks supplies.
export const REQUIRED_SUPPLIES = ["naloxone_in", "pack", "tq"];
export const SUPPLY_LABEL = { naloxone_in: "Naloxone", pack: "Trauma dressings", tq: "Tourniquet" };
export const WHEELS = ["FL", "FR", "RL", "RR"];
export const WHEEL_LABEL = { FL: "Left front tire", FR: "Right front tire", RL: "Left rear tire", RR: "Right rear tire" };

const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));

/** A truck fit for a shift: full tank, sound tires, lights and siren, oxygen and the required supplies. */
export function freshCondition() {
  return { fuelFrac: 1, tires: { FL: 0, FR: 0, RL: 0, RR: 0 }, lights: true, siren: true, oxygenFrac: 1,
    supplies: Object.fromEntries(REQUIRED_SUPPLIES.map((id) => [id, 1])) };
}

/** The truck in EMS Station 1 at the start of a shift: low on fuel until somebody fills it. */
export function shiftTruck() {
  return { ...freshCondition(), fuelFrac: 0.2 };
}

/** A stored or half-filled condition made whole; a new truck starts from shiftTruck(). */
export function normalizeCondition(raw) {
  const base = shiftTruck();
  if (!raw || typeof raw !== "object") return base;
  const num = (v, fallback) => (Number.isFinite(v) ? clamp(v, 0, 1) : fallback);
  const tires = {};
  for (const w of WHEELS) tires[w] = num(raw.tires?.[w], base.tires[w]);
  const supplies = {};
  for (const id of REQUIRED_SUPPLIES) supplies[id] = Math.max(0, Math.floor(Number.isFinite(raw.supplies?.[id]) ? raw.supplies[id] : base.supplies[id]));
  return {
    fuelFrac: num(raw.fuelFrac, base.fuelFrac),
    tires, lights: raw.lights !== false, siren: raw.siren !== false,
    oxygenFrac: num(raw.oxygenFrac, base.oxygenFrac), supplies,
  };
}

const pct = (f) => `${Math.round(f * 100)}%`;

/** The walk-around. cond: a condition (normalizeCondition first if it came from a save). */
export function checkReadiness(cond) {
  const c = normalizeCondition(cond);
  const items = [];
  const fuelOk = c.fuelFrac >= FUEL_MIN_FRAC;
  items.push({ id: "fuel", label: "Fuel", ok: fuelOk, note: fuelOk ? `${pct(c.fuelFrac)} of a tank` : `Low: ${pct(c.fuelFrac)} of a tank, under a quarter` });
  const badTires = WHEELS.filter((w) => c.tires[w] >= TIRE_LIMIT);
  items.push({ id: "tires", label: "Tires", ok: badTires.length === 0,
    note: badTires.length ? `Worn or hurt: ${badTires.map((w) => WHEEL_LABEL[w].toLowerCase()).join(", ")}` : "All four sound" });
  items.push({ id: "lights", label: "Lights", ok: c.lights, note: c.lights ? "All lamps flash" : "Lamps do not answer" });
  items.push({ id: "siren", label: "Siren", ok: c.siren, note: c.siren ? "Wails and yelps" : "Silent" });
  const oxOk = c.oxygenFrac >= OXYGEN_MIN_FRAC;
  items.push({ id: "oxygen", label: "Oxygen cylinder", ok: oxOk, note: oxOk ? `${pct(c.oxygenFrac)} full` : `Low: ${pct(c.oxygenFrac)} full` });
  const short = REQUIRED_SUPPLIES.filter((id) => !(c.supplies?.[id] >= 1));
  items.push({ id: "supplies", label: "Supplies", ok: short.length === 0,
    note: short.length ? `Missing or spent: ${short.map((id) => SUPPLY_LABEL[id] ?? id).join(", ")}` : "Naloxone, dressings and tourniquet aboard" });
  const failed = items.filter((i) => !i.ok);
  return { ok: failed.length === 0, items, failed: failed.map((i) => i.id) };
}

/** One line for the scene feed, in plain sentences with no em dash. */
export function readinessLine(result) {
  if (result.ok) return "Truck check: the truck passes its checks.";
  const words = result.failed.map((id) => result.items.find((i) => i.id === id)).filter(Boolean)
    .map((i) => `${i.label.toLowerCase()} (${i.note.replace(/^Low: /, "").replace(/^Worn or hurt: /, "").replace(/^Missing or spent: /, "")})`);
  return `Truck check: ${words.join("; ")}.`;
}

/** Fill the tank to full. Returns a new condition. */
export function fillTank(cond) {
  return { ...normalizeCondition(cond), fuelFrac: 1 };
}

/** Whether the condition still needs anything before the truck rolls (fuel is the only road fix at the station). */
export function needsFuel(cond) {
  return normalizeCondition(cond).fuelFrac < 1;
}

/** What the call reads: the truck's fuel and tire damage from the shift's condition. */
export function vehicleStart(cond) {
  const c = normalizeCondition(cond);
  return { fuelFrac: c.fuelFrac, tires: { ...c.tires } };
}
