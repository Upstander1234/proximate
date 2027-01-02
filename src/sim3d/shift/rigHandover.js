// rigHandover.js: what the off-going crew tells the oncoming crew about the rig, as plain lines
// read from state the game already keeps: the truck's condition (vehicle/readiness.js) and the
// shift's supply counts (shift/readiness.js `items`). Pure text, so node checks it directly.
import { normalizeCondition, FUEL_MIN_FRAC, OXYGEN_MIN_FRAC, TIRE_LIMIT, REQUIRED_SUPPLIES,
  SUPPLY_LABEL, WHEELS, WHEEL_LABEL } from "../vehicle/readiness.js";

const pct = (f) => `${Math.round(f * 100)}%`;
const lower = (s) => `${s.charAt(0).toLowerCase()}${s.slice(1)}`;

/**
 * vehicle: the shift's saved truck condition (or null for the station truck).
 * items: readinessReport().items, each { id, name, carried, bags, truck }, when supplies are counted.
 * Returns { items: [{ id, kind, text }], line, allClear }. Restocking or fixing changes the inputs,
 * so the next call drops the cleared item.
 */
export function rigHandover({ vehicle = null, items = [] } = {}) {
  const cond = normalizeCondition(vehicle), out = [];
  if (cond.fuelFrac < FUEL_MIN_FRAC) out.push({ id: "fuel", kind: "low", text: `The fuel is low, ${pct(cond.fuelFrac)} of a tank.` });
  const badTires = WHEELS.filter((w) => cond.tires[w] >= TIRE_LIMIT);
  if (badTires.length) {
    const names = badTires.map((w) => lower(WHEEL_LABEL[w]));
    const list = names.length === 1 ? names[0] : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
    out.push({ id: "tires", kind: "broken", text: `The ${list} ${names.length === 1 ? "is" : "are"} worn or hurt.` });
  }
  if (!cond.lights) out.push({ id: "lights", kind: "broken", text: "The lamps do not answer." });
  if (!cond.siren) out.push({ id: "siren", kind: "broken", text: "The siren is silent." });
  if (!cond.brakes) out.push({ id: "brakes", kind: "broken", text: "The brake pedal goes to the floor." });
  if (cond.oxygenFrac < OXYGEN_MIN_FRAC) out.push({ id: "oxygen", kind: "low", text: `The oxygen bottle is low, ${pct(cond.oxygenFrac)} full.` });
  if (!cond.suction) out.push({ id: "suction", kind: "broken", text: "The suction unit has no pull." });
  if (!cond.stretcherLock) out.push({ id: "stretcherLock", kind: "broken", text: "The cot will not lock in its mount." });
  if (!cond.cabinetSeals) out.push({ id: "cabinetSeals", kind: "broken", text: "A cabinet seal is broken." });
  if (!cond.radio) out.push({ id: "radio", kind: "broken", text: "The truck radio will not check on the air." });
  const shortTruck = REQUIRED_SUPPLIES.filter((id) => !(cond.supplies?.[id] >= 1));
  if (shortTruck.length) {
    out.push({ id: "supplies", kind: "missing", text: `Missing from the truck: ${shortTruck.map((id) => lower(SUPPLY_LABEL[id] ?? id)).join(", ")}.` });
  }
  for (const it of items) {
    if (!it?.carried) continue;
    const bags = Math.max(0, Math.floor(Number(it.bags) || 0)), truck = Math.max(0, Math.floor(Number(it.truck) || 0));
    if (bags > 0) continue;
    const name = lower(it.name ?? it.id ?? "supply");
    if (truck <= 0) out.push({ id: `stock:${it.id}`, kind: "missing", text: `No ${name} left in the bags or on the truck.` });
    else out.push({ id: `stock:${it.id}`, kind: "low", text: `No ${name} left in the bags; ${truck} on the truck.` });
  }
  return { items: out, line: handoverLine(out), allClear: out.length === 0 };
}

/** The handover as one spoken line for the scene feed. */
export function handoverLine(items = [], who = "Off-going crew") {
  if (!items.length) return `${who}: "The rig is stocked and nothing is broken. Have a good shift."`;
  return `${who}: ${items.map((i) => i.text).join(" ")}`;
}
