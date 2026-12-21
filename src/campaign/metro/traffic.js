/**
 * traffic.js: road-network speed model for the metro EMS services.
 * Parameters without a real-world anchor are marked "no anchor".
 */

// Free-flow speeds by road class, in map units per second.
// No anchor: relative ordering only (faster class, higher speed).
export const ROAD_SPEEDS = {
  motorway: 30, trunk: 25, primary: 20, secondary: 15, tertiary: 12,
  residential: 8, living_street: 5, footpath: 3,
};

// Default incident duration in ticks (seconds).
// Anchor: typical lane clearance 15-30 min (FHWA traffic incident management).
export const INCIDENT_DURATION = 900;

// Speed multipliers.
// Anchor: FHWA weather and traffic study (rain about -10 to -15%, snow and ice larger).
// The snow, ice and fog values are rough: no anchor.
export const WEATHER_SPEED_FACTORS = { clear: 1.0, rain: 0.85, snow: 0.65, ice: 0.5, fog: 0.75 };

// Event egress slowdown. No anchor.
export const EVENT_SPEED_FACTORS = { none: 1.0, stadium: 0.8, concert: 0.85, parade: 0.75 };

// Speed multiplier for a road with an active incident. No anchor.
export const INCIDENT_SPEED_FACTOR = 0.7;

// Lights and siren gain over free flow. Range 1.2 to 1.4 is a rough figure: no anchor.
export const SIREN_SPEED_GAIN = 1.3;

// Probability of an intersection conflict per crossing, rising with speed squared,
// capped at 0.3. No anchor.
export function intersectionRisk(speed) {
  const s = Math.max(4, Math.min(speed, 35));
  return Math.min(0.3, Math.pow(s / 15, 2) / 10);
}

// True while an incident on `road` is active at state.tick. incidents is a Map of
// road -> { startTick, duration }.
export function incident(state) {
  return function roadIsBlocked(road) {
    const inc = state?.incidents?.get(road);
    if (!inc) return false;
    const now = state.tick ?? 0;
    return now >= inc.startTick && now < inc.startTick + inc.duration;
  };
}

// A closed bridge cuts speed to 60%. No anchor.
export function bridgeChokepoint(closed, baseSpeed) {
  return closed ? baseSpeed * 0.6 : baseSpeed;
}
