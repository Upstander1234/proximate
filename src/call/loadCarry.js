// loadCarry.js: what one person can carry in from the truck in one trip, and which bag a given
// piece of gear is in. No renderer and no Babylon, so src/scripts/verifyLoadCarry.mjs measures all
// of it under node.
//
// What was wrong before. The 3D call had one jump bag (sim3d/equipment/kitBag.js) that held
// everything, and game/call3d.js gated every scene action except "rouse" and "look" on whether that
// one bag was handy. So the kit was all-or-nothing: with the bag you could do the whole call, and
// without it you could not put on a pair of gloves. gear.js has described four real bags since it
// was written, each with its own contents and its own `carry` slot ("hand" or "back"), and nothing
// in 3D read either field.
//
// So this is not a new system. It is gear.js's own BAGS table finally deciding two things it was
// always written to decide: what fits on one person for one trip, and where a given piece of gear
// actually is.
//
// Numbers:
//   [A] SLOTS. Two hands and one back is anatomy, not a balance choice: the monitor and the drug
//       box have handles (`carry: "hand"`), the airway and trauma bags have straps
//       (`carry: "back"`), and a second bag slung over the other shoulder while both hands are full
//       is how it is done badly, not how it is done. One person therefore cannot bring all four in
//       one trip, which is the decision this whole file exists to put in front of the player.
import { BAGS } from "../gear.js";

/** [A] One person: two hands, one back. */
export const SLOTS = Object.freeze({ hand: 2, back: 1 });

/** Which slot a bag needs, from gear.js's own `carry` field. */
export function slotFor(key) { return BAGS[key]?.carry ?? null; }

/** How many of each slot a set of bags uses up. */
export function slotsUsed(keys = []) {
  const used = { hand: 0, back: 0 };
  for (const k of keys) { const s = slotFor(k); if (s) used[s] += 1; }
  return used;
}

/** What is still free with these bags on you. */
export function roomLeft(keys = []) {
  const used = slotsUsed(keys);
  return { hand: SLOTS.hand - used.hand, back: SLOTS.back - used.back };
}

/** Whether one more bag would go on top of what is already carried. */
export function canCarry(keys = [], key) {
  const s = slotFor(key);
  if (!s) return false;
  if (keys.includes(key)) return false;
  return roomLeft(keys)[s] > 0;
}

/**
 * The most of `wanted` one person gets in on one trip, in the order they asked for them, and what
 * is left behind. Order is the player's own priority, not a sort: a crew that takes the trauma bag
 * first to an overdose leaves the drug box on the truck, and that is the point.
 */
export function oneTrip(wanted = []) {
  const taken = [], left = [];
  for (const k of wanted) (canCarry(taken, k) ? taken : left).push(k);
  return { taken, left };
}

/**
 * Which bag a scene action's gear comes out of, or null for anything on your own person. Every
 * entry is read off that bag's own `note` in gear.js, quoted beside it, so the table cannot drift
 * from what the bag says it holds.
 */
export const BAG_FOR_ACTION = Object.freeze({
  // monitor: "12-lead, cuff, SpO2, EtCO2, pads"
  ox: "monitor", pulseox: "monitor", cuff: "monitor", cuff_off: "monitor", bpcuff: "monitor",
  ecgAcquire: "monitor", pads: "monitor", defib: "monitor", etco2: "monitor",
  attachPulseOx: "monitor", attachBpCuff: "monitor", vitals: "monitor", attachThermo: "monitor",
  // airway: "O2, BVM, OPA/NPA, SGA, suction"
  bvm: "airway", bvmHelper: "airway", mouthMask: "airway",
  adjunct: "airway", adjunct_out: "airway", opa: "airway", npa: "airway", sga: "airway",
  suction: "airway", oxygen: "airway", o2_off: "airway", o2: "airway",
  o2nrb: "airway", o2nc: "airway", o2mask: "airway", vent: "airway", cpap: "airway",
  // drug: "IV/IO kit, fluids, formulary"
  narcan: "drug", aspirin: "drug", nitro: "drug", epiAuto: "drug", naloxone_in: "drug", naloxone_iv: "drug", iv: "drug", io: "drug",
  epiIM: "drug", glucagonIM: "drug", albuterolNeb: "drug", nebEpiTask: "drug", ipratropiumNeb: "drug",
  // trauma: "Dressings, TQs, seals, decompression"
  tourniquet: "trauma", chestSeal: "trauma", needleD: "trauma", dressing: "trauma", splint: "trauma", cCollar: "trauma",
  // Added to the trauma kit: a wood door wedge and a privacy sheet.
  wedge: "trauma", sheet: "trauma",
});

/**
 * Nothing in the bags: your own hands, your own pockets, the stethoscope round your neck. Listed
 * rather than inferred, because an action this table has never heard of has to stay usable (a new
 * action is not the same thing as an action that needs no gear), and the gate reads the two apart.
 */
export const NO_BAG = Object.freeze(new Set([
  "rouse", "look", "avpu", "pupils", "skin", "fast", "sweep", "listen", "lung_back", "steth",
  "airway", "airway_off", "headTilt", "jawThrust", "gloves", "ppe", "sizeup", "genImp",
  // The glucometer is carried on the person, which is how 2D already has it
  // (actions.js gates "gluc" on pocket:"glucometer"). 3D has no pocket inventory yet,
  // so here it is simply on you. If one is ever built, this is the line to move.
  "gluc", "glucoseCheck",
]));

/** The bag this action's gear is in, or null when it needs none or is not in the table. */
export function bagForAction(id) { return BAG_FOR_ACTION[id] ?? null; }

/**
 * Why this action cannot be done with only `here` to hand, or null when it can. `here` is the bag
 * keys within reach. An action the table has never heard of is allowed through, so a new action is
 * never silently locked away in a bag nobody packed.
 */
export function missingBagFor(id, here = []) {
  const k = bagForAction(id);
  if (!k || here.includes(k)) return null;
  return k;
}

/** The bag's own name, for a line the player reads. */
export function bagName(key) { return BAGS[key]?.name ?? key; }
