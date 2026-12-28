// interiorLight.js: the light inside the walk-up. A room lit only by the sky map and the sun reads
// as daylight coming from nowhere, which is wrong for a stair core with no window on it and for a
// flat at two in the morning with one bulb on. This hangs real fixtures in the building and lets the
// call turn them on and off.
//
// The numbers are anchored where a number exists to anchor to:
//   [E] IES Lighting Handbook, 10th ed., recommended horizontal illuminance for residential spaces:
//       living room and bedroom 50-100 lx, kitchen work surface 300-500 lx, bathroom 100-200 lx,
//       corridor and stair 50-100 lx.
//   [E] Colour temperature of domestic lamps: an incandescent or warm-white LED is 2700 K; the
//       cheap 4000 K tube used in a stair core and a kitchen reads visibly cooler and greener.
//   [A] The map from lux to a Babylon PointLight's intensity is a gameplay setting. Babylon's
//       intensity is not photometric unless the scene is run in physical-light mode, which this
//       project does not, so LUX_PER_INTENSITY is fitted by eye to put a 60 lx room at about the
//       brightness the photoreal pipeline's exposure expects.
import { PointLight, Vector3, Color3 } from "@babylonjs/core";

// Lamp colours as linear RGB, from the usual blackbody approximations for these two temperatures.
export const WARM_2700K = { r: 1.0, g: 0.78, b: 0.55 };
export const COOL_4000K = { r: 0.93, g: 0.96, b: 1.0 };
export const LUX_PER_INTENSITY = 55;                      // [A] see the header
export const TARGET_LUX = { living: 70, bedroom: 60, kitchen: 320, bathroom: 150, stair: 60, hall: 60, landing: 60, closet: 40, nook: 60 };
const FIXTURE_H = 2.45;                                   // [A] a ceiling rose hangs a little below the 2.7 m ceiling
const LAMP_RANGE = 7;                                     // [A] past this a domestic bulb contributes nothing worth drawing

/** A fixture's light intensity for the illuminance it is meant to give. */
export const intensityForLux = (lux) => lux / LUX_PER_INTENSITY;

/**
 * Which fixture a room's switch throws, for the rooms life/apartmentSearch.js names. The names on
 * the left are that module's own (`nameOfPoint`); the ids on the right are the fixtures `add`
 * installs below. A room with no fixture has no switch, and that is a real feature of this flat:
 * the nook off the kitchen is lit by the kitchen, and the half-landings by the stair light.
 */
export function lampForRoom(room, floor = 1) {
  if (room === "hall" || room === "the entry") return "entry";
  if (room === "landing" || room === "the landing" || room === "half") return `stair${floor}`;
  return ["kitchen", "bathroom", "living", "bedroom", "closet"].includes(room) ? room : null;
}

/**
 * Hang the walk-up's fixtures. `at(lx, lz, floor)` turns a point in the building's local frame into
 * a world position, which is what buildWalkUp's own `worldAt` gives. Returns the switches: nothing
 * is lit until something asks for it, because the crew arriving at a dark stair core at night and
 * having to find the switch is part of the call.
 */
export function installInteriorLight(scene, plan, at, { on = [] } = {}) {
  const lamps = new Map();
  const add = (id, lx, lz, floor, lux, tone, { h = FIXTURE_H, range = LAMP_RANGE } = {}) => {
    const p = at(lx, lz, floor);
    const l = new PointLight(`int_${id}`, new Vector3(p.x, p.y + h, p.z), scene);
    l.diffuse = new Color3(tone.r, tone.g, tone.b);
    l.specular = new Color3(tone.r * 0.3, tone.g * 0.3, tone.b * 0.3);
    l.range = range;
    l.intensity = 0;                                      // off until switched
    l.setEnabled(false);                                  // and no cost to draw while it is
    lamps.set(id, { light: l, lux, want: 0, have: 0, at: { id, x: lx, z: lz, floor, h, lux } });
    return l;
  };

  // The stair core: one bare tube per landing, on the cheap cool lamp, plus one in the entry hall.
  add("entry", plan.rooms.entry.x, plan.rooms.entry.z, 0, TARGET_LUX.hall, COOL_4000K);
  add("stair0", plan.rooms.stairFoot.x, plan.rooms.stairFoot.z, 0, TARGET_LUX.stair, COOL_4000K, { range: 9 });
  for (let k = 1; k < plan.storeys; k++) {
    const land = plan.rects.landing;
    add(`stair${k}`, (land.x0 + land.x1) / 2, (land.z0 + land.z1) / 2, k, TARGET_LUX.stair, COOL_4000K, { range: 9 });
  }
  // The flat. Kitchen and bathroom are the cool lamps; the rooms people sit in are warm.
  const u = plan.unitFloor;
  add("kitchen", plan.rooms.kitchen.x, plan.rooms.kitchen.z, u, TARGET_LUX.kitchen, COOL_4000K, { h: 2.3 });
  add("bathroom", plan.rooms.bathroom.x, plan.rooms.bathroom.z, u, TARGET_LUX.bathroom, COOL_4000K, { h: 2.2, range: 4 });
  add("living", plan.rooms.living.x, plan.rooms.living.z, u, TARGET_LUX.living, WARM_2700K);
  add("bedroom", plan.rooms.bedroom.x, plan.rooms.bedroom.z, u, TARGET_LUX.bedroom, WARM_2700K);
  add("closet", plan.rooms.closet.x, plan.rooms.closet.z, u, TARGET_LUX.closet, WARM_2700K, { h: 2.2, range: 3 });
  // The floor lamp beside the couch, which is the one that is on when the crew arrive.
  const lamp = plan.props.find((q) => q.id === "floorLamp");
  if (lamp) add("floorLamp", lamp.x, lamp.z, u, TARGET_LUX.living, WARM_2700K, { h: 1.5, range: 5 });

  for (const id of on) setLamp(id, true);

  function setLamp(id, want) {
    const l = lamps.get(id);
    if (!l) return false;
    l.want = want ? 1 : 0;
    return true;
  }

  return {
    ids: () => [...lamps.keys()],
    set: setLamp,
    isOn: (id) => (lamps.get(id)?.want ?? 0) > 0.5,
    /** The illuminance a fixture is set to give, for anything that wants to reason about the dark. */
    lux: (id) => lamps.get(id)?.lux ?? 0,
    /** Every fixture that is on, where it hangs in the building's own frame (call/patientLight.js). */
    lit: () => [...lamps.values()].filter((l) => l.want > 0.5).map((l) => l.at),
    /** Filament lamps do not snap on. 80 ms is roughly a tube striking; set by eye. [A] */
    update(dt) {
      for (const l of lamps.values()) {
        if (l.have === l.want) continue;
        const step = dt / 0.08;
        l.have += Math.max(-step, Math.min(step, l.want - l.have));
        l.light.intensity = intensityForLux(l.lux) * l.have;
        l.light.setEnabled(l.have > 0);
      }
    },
    dispose() { for (const l of lamps.values()) l.light.dispose(); lamps.clear(); },
  };
}
