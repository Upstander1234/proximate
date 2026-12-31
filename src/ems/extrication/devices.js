// devices.js: extrication and patient-movement equipment, as plain data and rules.
// No Babylon, no DOM and no protected imports, so the kit (./kit.js), the workstation
// panel (./panel.js) and the node checks (src/scripts/verifyExtrication*.mjs) share it.
//
// The six devices of wishlist W249:
//   scoop       two halves that slide under a patient and latch together
//   board       a long backboard
//   headBlocks  side blocks and a forehead strap, only on a board or a scoop
//   straps      a pouch holding the chest, hip and leg straps, fitted per device
//   vacuum      a mattress that is soft with the valve open and rigid once evacuated
//   ked         a vest-style extrication device (KED) with its collar and its own straps
//
// Weights are approximate real-world masses [A] in kilograms. Carry rules follow the way the
// game already carries bags and the monitor: a thing has a weight, can be set down, picked up
// and carried, and what one person can hold is limited.

/** Straps in the pouch, and the order they go on. */
export const STRAP_ORDER = ["chest", "hips", "legs"];
export const STRAP_NAME = { chest: "chest", hips: "hip", legs: "leg" };

/** Devices that support a patient on their own. Only one goes on a patient at a time. */
export const SUPPORT_DEVICES = ["scoop", "board", "vacuum", "ked"];

/** Devices the strap pouch can be fitted to. The KED has its own straps of the same names. */
export const STRAPPED_DEVICES = ["board", "scoop", "vacuum"];

/** How many hands one person has, and how much they can carry in them. */
export const HANDS = 2;

/**
 * Device definitions. `carry.people` is how many rescuers are needed to lift the thing and
 * walk with it, `carry.hands` how many hands it takes. `stow` is where it rides in the
 * ambulance, within reach of the module's side shelf where the bags sit.
 */
export const DEVICES = Object.freeze({
  scoop: {
    id: "scoop", name: "Scoop stretcher", short: "scoop", kg: 9,
    carry: { people: 2, hands: 2 }, stow: { x: -0.95, y: 0.86, z: 0.18 },
    note: "Two halves slide under the patient, then latch at the head and feet.",
  },
  board: {
    id: "board", name: "Long backboard", short: "board", kg: 8,
    carry: { people: 1, hands: 2 }, stow: { x: -0.95, y: 0.70, z: 0.18 },
    note: "A flat board under the patient. Lifting it takes two hands and a partner at the head end.",
  },
  headBlocks: {
    id: "headBlocks", name: "Head blocks", short: "head blocks", kg: 1.5,
    carry: { people: 1, hands: 1 }, stow: { x: -0.95, y: 1.08, z: 0.18 },
    note: "Blocks either side of the head and a strap across the forehead. Only on a board or a scoop.",
  },
  straps: {
    id: "straps", name: "Patient straps", short: "straps", kg: 2.5,
    carry: { people: 1, hands: 1 }, stow: { x: -0.95, y: 1.08, z: 0.36 },
    note: "Chest, hip and leg straps in one pouch, fitted and counted on each device.",
  },
  vacuum: {
    id: "vacuum", name: "Vacuum mattress", short: "vacuum mattress", kg: 12,
    carry: { people: 1, hands: 2 }, stow: { x: -0.95, y: 0.80, z: -0.30 },
    note: "Soft with the valve open. Drawing the air out sets it rigid around the patient.",
  },
  ked: {
    id: "ked", name: "KED vest", short: "KED", kg: 7,
    carry: { people: 1, hands: 1 }, stow: { x: -0.95, y: 0.92, z: -0.30 },
    note: "A vest-style extrication device for a seated patient, with a collar and its own straps.",
  },
});

export const DEVICE_IDS = Object.keys(DEVICES);

/** The equipment carried on the ambulance, for the truck list, the shelf panel and readiness. */
export function truckEquipment() {
  return DEVICE_IDS.map((id) => ({ id, name: DEVICES[id].name, kg: DEVICES[id].kg,
    carry: { ...DEVICES[id].carry }, note: DEVICES[id].note }));
}

/** The names of the truck's equipment as one plain line. */
export const truckEquipmentLine = () => truckEquipment().map((d) => d.name).join(", ");

/**
 * The moves that need the patient free of any device. Every device that rests on or holds
 * the patient blocks all of them until it is removed (see ./kit.js).
 */
export const PATIENT_MOVES = Object.freeze({
  roll: "rolling the patient",
  sitUp: "sitting the patient up",
  walk: "walking the patient",
  transfer: "transferring the patient",
});

/** Why a device name reads in a sentence. */
export const deviceName = (id) => DEVICES[id]?.name ?? id;
export const shortName = (id) => DEVICES[id]?.short ?? id;
