// streetRules.js: the facts about a street that the painted lines, the moving cars and the
// parked cars have to agree on. No imports, so it runs anywhere.

/** Top of the road surface, m: buildWorld lays it here, and covers and grates sit just on it. */
export const ROAD_Y = 0.006;

/** Width of a curbside parking lane, m. [A: NACTO Urban Street Design Guide, 7-9 ft] */
export const PARK_W = 2.4;

const MIN_LANE = 3; // m: [A] the narrowest usual urban travel lane, 10 ft (NACTO)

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
  sedan: { len: 4.8, w: 1.85, h: 1.45 },
  suv: { len: 4.8, w: 1.95, h: 1.75 },
  suv2: { len: 4.9, w: 1.95, h: 1.8 },
  truck: { len: 5.6, w: 2.0, h: 1.9 },
};

/** Every parked or driving model's size, m: the civilian cars, the patrol car and the fire
 * apparatus (tools/blender/street_vehicles.py builds them to these). [A: typical US police
 * sedan, pumper, rear-mount aerial, walk-around heavy rescue, tandem-axle water tender, walk-in
 * hazmat unit, type 6 brush truck, 6x6 airport crash tender and 4x4 beach lifeguard pickup] */
export const VEHICLE_SIZE = {
  ...CAR_SIZE,
  police: { len: 5.1, w: 1.9, h: 1.5 },
  engine: { len: 9.8, w: 2.5, h: 3.0 },
  ladder: { len: 11.8, w: 2.5, h: 3.5 },
  rescue: { len: 10.4, w: 2.5, h: 3.2 },
  tender: { len: 9.6, w: 2.5, h: 3.0 },
  hazmat: { len: 10.0, w: 2.5, h: 3.4 },
  brush: { len: 6.6, w: 2.4, h: 2.5 },
  arff: { len: 12.2, w: 3.05, h: 3.6 },
  lifeguard: { len: 5.9, w: 2.03, h: 2.3 },
};
