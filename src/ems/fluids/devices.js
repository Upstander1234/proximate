// devices.js: IV fluids, tubing and the pressure bag as plain data.
// No Babylon, no DOM and no protected imports, so the kit (./kit.js), the workstation
// panel (./panel.js) and the node checks (src/scripts/verifyFluids*.mjs) share it.
//
// The parts of the IV fluid line on the ambulance:
//   bag          a bag of fluid with its type and size
//   tubing       a macrodrip set with a drip chamber and a roller clamp
//   pressure bag a cuff that squeezes the fluid bag to keep it running
//
// Weights are approximate real-world masses [A] in kilograms. Drop counts are in drops per
// minute as the player counts them at the drip chamber, and the drip factor is the set's own
// printing: 10 drops per mL for a macrodrip set [A].

/** Drops per mL printed on the macrodrip set. [A] */
export const DRIP_FACTOR = 10;

/** Fluid types carried on the ambulance. */
export const FLUID_TYPES = Object.freeze({
  ns: { id: "ns", name: "0.9% sodium chloride", short: "normal saline" },
  lr: { id: "lr", name: "lactated Ringer's", short: "lactated Ringer's" },
});

/**
 * Fluid bags, each a type and a size. `short` reads in a sentence ("1 L normal saline"),
 * `name` is what the stock list prints, `ml` the nominal volume and `kg` the full bag's mass.
 */
export const FLUID_BAGS = Object.freeze({
  ns500: { id: "ns500", fluid: "ns", name: "0.9% sodium chloride 500 mL", short: "500 mL normal saline", ml: 500, kg: 0.56 },
  ns1000: { id: "ns1000", fluid: "ns", name: "0.9% sodium chloride 1 L", short: "1 L normal saline", ml: 1000, kg: 1.06 },
  lr1000: { id: "lr1000", fluid: "lr", name: "lactated Ringer's 1 L", short: "1 L lactated Ringer's", ml: 1000, kg: 1.06 },
});

export const FLUID_BAG_IDS = Object.keys(FLUID_BAGS);

/** The IV tubing set. */
export const TUBING = Object.freeze({
  id: "ivLine", name: "IV tubing", short: "IV tubing", kg: 0.12, dropFactor: DRIP_FACTOR,
  note: "A macrodrip set with a drip chamber and a roller clamp.",
});

/** The pressure infuser bag, wrapped round the fluid bag. [A] 300 mmHg is its usual set pressure. */
export const PRESSURE_BAG = Object.freeze({
  id: "pressureBag", name: "Pressure infuser bag", short: "pressure bag", kg: 0.45, targetMmHg: 300,
  note: "A cuff that squeezes the fluid bag to keep it running.",
});

/** The bag's short name in a sentence. */
export const fluidBagName = (id) => FLUID_BAGS[id]?.short ?? id;

/** The IV fluids, tubing and pressure bag carried on the ambulance, for the truck panels. */
export function truckFluids() {
  return [
    ...FLUID_BAG_IDS.map((id) => ({
      id, name: FLUID_BAGS[id].name, kg: FLUID_BAGS[id].kg, kind: "bag",
      note: `${FLUID_BAGS[id].ml} mL bag.`,
    })),
    { id: TUBING.id, name: TUBING.name, kg: TUBING.kg, kind: "tubing", note: TUBING.note },
    { id: PRESSURE_BAG.id, name: PRESSURE_BAG.name, kg: PRESSURE_BAG.kg, kind: "pressureBag", note: PRESSURE_BAG.note },
  ];
}

/** The names of the truck's IV supplies as one plain line. */
export const truckFluidsLine = () => truckFluids().map((f) => f.name).join(", ");
