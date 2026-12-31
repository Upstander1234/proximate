// bagManifest.js: what is inside one of the crew's bags, and what is left of it.
//
// The bag is already the unit the call works in: gear.js describes the four bags, call/loadCarry.js
// says which action comes out of which bag, and shift/shiftSetup.js counts the supplies that run
// out at the station's shelves. Nothing in the call let the player look inside a bag and see what
// it holds. This is the data behind that view: the bag's own gear taken from gear.js's note, and
// the counted supplies that belong in it while limited supplies are on.
//
// Pure: no Babylon, no DOM. bagPanel.js draws it; src/scripts/verifyBagManifest.mjs checks it.
import { BAGS } from "../../gear.js";
import { SHELF_ITEMS, stockFor, itemName, capacity } from "../shift/shiftSetup.js";
import { truckEquipment } from "../../ems/extrication/devices.js";
import { truckFluids } from "../../ems/fluids/devices.js";

/**
 * Which bag each counted supply travels in. Read off call/loadCarry.js's BAG_FOR_ACTION: a
 * tourniquet, a dressing, a chest seal, a collar and a splint are the trauma bag's; oral and nasal
 * airways are the airway bag's; naloxone is the drug box's. Glucose strips ride in a pocket with
 * the meter (loadCarry.js NO_BAG has "gluc"), so they belong to no bag.
 */
export const SUPPLY_BAG = Object.freeze({
  tq: "trauma", pack: "trauma", chestSeal: "trauma", cCollar: "trauma", splint: "trauma",
  opa: "airway", npa: "airway",
  naloxone_in: "drug",
  glucoseStrips: null,
});

/** The counted supplies carried in this bag kind, in shelf order. */
export function bagSupplies(kind) {
  return SHELF_ITEMS.filter((id) => SUPPLY_BAG[id] === kind);
}

/** The counted supplies that ride on the crew, not in any bag. */
export function pocketSupplies() {
  return SHELF_ITEMS.filter((id) => SUPPLY_BAG[id] === null);
}

/** The bag's durable gear, from its own description in gear.js ("12-lead, cuff, SpO2, ..."). */
export function bagGear(kind) {
  return String(BAGS[kind]?.note ?? "").split(",").map((s) => s.trim()).filter(Boolean);
}

/**
 * One bag, ready to draw. `setup` is the shift's setup (shift/shiftSetup.js); its `limited` flag
 * decides whether counts are shown, and the numbers are the same stockFor() the menu gate reads.
 *   gear:     durable items named by the bag's own note in gear.js
 *   supplies: [{ id, name, allowed, counted, inBag, spare, out }]
 *     allowed  this provider's certification may carry it at all
 *     counted  limited supplies are on and it is allowed, so inBag and spare are numbers
 *     inBag    how many are in the bags now; spare, how many are left on the truck
 *     out      none is left in the bags, so the menu gate greys out what uses it
 */
export function bagManifest(kind, setup = null) {
  const bag = BAGS[kind];
  const limited = !!setup?.limited;
  const stock = limited ? stockFor(setup) : null;
  const supplies = bagSupplies(kind).map((id) => {
    const allowed = !!setup && capacity(setup, id) > 0;
    const counted = limited && allowed;
    const n = counted ? stock.bags[id] : null, spare = counted ? stock.truck[id] : null;
    return { id, name: itemName(id), allowed, counted, inBag: n, spare, out: counted && n === 0 };
  });
  return { kind, name: bag?.name ?? kind, carry: bag?.carry ?? null, gear: bagGear(kind), supplies, limited,
    equipment: truckEquipment(), fluids: truckFluids() };
}
