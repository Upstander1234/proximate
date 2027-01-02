// streetRules.js: the facts about a street that the painted lines, the moving cars and the
// parked cars have to agree on. Pure numbers, so it runs anywhere.
import { CAR_LENGTH_M, CAR_WIDTH_M, CAR_HEIGHT_M, LANE_WIDTH_M, PARKING_LANE_WIDTH_M, FIRE_APPARATUS } from "./dimensions.js";

/** Top of the road surface, m: buildWorld lays it here, and covers and grates sit just on it. */
export const ROAD_Y = 0.006;

/** Width of a curbside parking lane, m. [A: NACTO Urban Street Design Guide, 7-9 ft] */
export const PARK_W = PARKING_LANE_WIDTH_M;

const MIN_LANE = 3; // m: [A] the narrowest usual urban travel lane, 10 ft (NACTO)
/** Nominal urban travel lane, m. */
export const LANE_WIDTH = LANE_WIDTH_M;

/**
 * Does this road have a parking lane at each curb? Arterials and locals wide enough to keep all
 * their travel lanes beside them; not lanes, shopping streets, highways or bridge decks.
 */
export function parkingOn(type, width, lanes, bridge = false) {
  return !bridge && (type === "arterial" || type === "local") && width - 2 * PARK_W >= MIN_LANE * Math.max(2, lanes);
}

/** The width left for moving traffic. */
export const travelWidth = (type, width, lanes, bridge) => (parkingOn(type, width, lanes, bridge) ? width - 2 * PARK_W : width);

/**
 * Real outside sizes, m: length, width, height. [A: typical mid-size sedan, mid-size SUV,
 * full-size pickup]. The Kenney models are squat and wide, so each axis is scaled on its own.
 */
export const CAR_SIZE = {
  sedan: { len: CAR_LENGTH_M, w: CAR_WIDTH_M, h: CAR_HEIGHT_M },
  suv: { len: 4.6, w: 1.85, h: 1.75 },
  suv2: { len: 4.8, w: 1.9, h: 1.8 },
  truck: { len: 5.6, w: 2.0, h: 1.9 },
};

/** Every parked or driving model's size, m: the civilian cars, the patrol car and the fire
 * apparatus (tools/blender/street_vehicles.py builds them to these). [A: typical US police
 * sedan, pumper, rear-mount aerial, walk-around heavy rescue, tandem-axle water tender, walk-in
 * hazmat unit, type 6 brush truck, 6x6 airport crash tender and 4x4 beach lifeguard pickup] */
export const VEHICLE_SIZE = {
  ...CAR_SIZE,
  police: { len: 5.1, w: 1.9, h: 1.5 },
  engine: { len: FIRE_APPARATUS.engine.length, w: FIRE_APPARATUS.engine.width, h: FIRE_APPARATUS.engine.height },
  ladder: { len: FIRE_APPARATUS.ladder.length, w: FIRE_APPARATUS.ladder.width, h: FIRE_APPARATUS.ladder.height },
  rescue: { len: FIRE_APPARATUS.rescue.length, w: FIRE_APPARATUS.rescue.width, h: FIRE_APPARATUS.rescue.height },
  tender: { len: FIRE_APPARATUS.tender.length, w: FIRE_APPARATUS.tender.width, h: FIRE_APPARATUS.tender.height },
  hazmat: { len: FIRE_APPARATUS.hazmat.length, w: FIRE_APPARATUS.hazmat.width, h: FIRE_APPARATUS.hazmat.height },
  brush: { len: FIRE_APPARATUS.brush.length, w: FIRE_APPARATUS.brush.width, h: FIRE_APPARATUS.brush.height },
  arff: { len: FIRE_APPARATUS.arff.length, w: FIRE_APPARATUS.arff.width, h: FIRE_APPARATUS.arff.height },
  lifeguard: { len: FIRE_APPARATUS.lifeguard.length, w: FIRE_APPARATUS.lifeguard.width, h: FIRE_APPARATUS.lifeguard.height },
};
