// daylight.js: where the sun is for a date and a time of day in Northwood, and what that
// does to the light. The sun's position is pure math (no Babylon) so it can be checked in
// Node; applyDaylight() sets the lights that render/photoreal.js made.
//
// Position: the NOAA simplified solar position equations (fractional year, equation of
// time, declination, hour angle), good to about a degree, which is far finer than anything
// on screen needs. [A]
// Northwood is invented; it is drawn from a Los Angeles-like Pacific coast, so it takes
// that latitude and longitude and US Pacific time. [G]
// Light levels and colors against sun height are set by eye. [G]

export const NORTHWOOD = { lat: 34.05, lon: -118.25, tzHours: -8 };
const RAD = Math.PI / 180;

const dayOfYear = (date) => Math.floor((Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) - Date.UTC(date.getFullYear(), 0, 0)) / 864e5);

/**
 * Sun position for a local clock time.
 * date: a Date (only its year, month and day are used); hour: local clock hours, 0-24.
 * Returns { elevation, azimuth } in degrees: azimuth from north, clockwise (90 = east).
 * Daylight saving is ignored: hour is standard time. [G]
 */
export function sunPosition(date, hour, { lat, lon, tzHours } = NORTHWOOD) {
  const n = dayOfYear(date), leap = new Date(date.getFullYear(), 1, 29).getDate() === 29;
  const g = ((2 * Math.PI) / (leap ? 366 : 365)) * (n - 1 + (hour - 12) / 24);
  const eot = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g)); // minutes
  const decl = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g)
    + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g); // radians
  const trueSolarMin = hour * 60 + eot + 4 * lon - 60 * tzHours;
  const ha = (trueSolarMin / 4 - 180) * RAD;
  const phi = lat * RAD;
  const cosZen = Math.sin(phi) * Math.sin(decl) + Math.cos(phi) * Math.cos(decl) * Math.cos(ha);
  const zen = Math.acos(Math.max(-1, Math.min(1, cosZen)));
  // Azimuth from north, clockwise.
  const az = Math.atan2(Math.sin(ha), Math.cos(ha) * Math.sin(phi) - Math.tan(decl) * Math.cos(phi)) / RAD + 180;
  return { elevation: 90 - zen / RAD, azimuth: ((az % 360) + 360) % 360 };
}

/** Unit vector toward the sun in world space (+x east, +y up, +z north, as region.js). */
export function sunVector({ elevation, azimuth }) {
  const e = elevation * RAD, a = azimuth * RAD;
  return { x: Math.cos(e) * Math.sin(a), y: Math.sin(e), z: Math.cos(e) * Math.cos(a) };
}

const lerp = (a, b, t) => a + (b - a) * t;
const clamp01 = (v) => Math.max(0, Math.min(1, v));

/**
 * Light levels for a sun height: { sun, sunColor [r,g,b], bounce, env, fog [r,g,b] }.
 * Noon-ish values match what photoreal.js had fixed before (sun 2.2, bounce 1.0, sky 0.85).
 */
export function lightFor(elevation) {
  const day = clamp01((elevation + 2) / 12);   // 0 below the horizon, 1 from about 10 degrees up
  const warm = 1 - clamp01((elevation - 4) / 26); // low sun is warmer
  return {
    sun: 2.2 * clamp01(elevation / 25) ** 0.6,
    sunColor: [1, lerp(0.96, 0.72, warm), lerp(0.9, 0.5, warm)],
    bounce: lerp(0.08, 1.0, day),
    env: lerp(0.08, 0.85, day),
    fog: [lerp(0.08, 0.62, day), lerp(0.09, 0.69, day), lerp(0.13, 0.76, day)],
  };
}

/**
 * Set the lights for a time of day. look: what installPhotoreal returned ({ sun, bounce }).
 * Returns the sun position used.
 */
export function applyDaylight(scene, look, { date = new Date(), hour = 12 } = {}) {
  const pos = sunPosition(date, hour);
  const v = sunVector(pos), l = lightFor(pos.elevation);
  // A directional light points from the sun, so it is the opposite of the vector toward it.
  // Below the horizon the light keeps a high angle so shadows stay sane while it is off.
  look.sun.direction.set(-v.x, -Math.max(v.y, 0.2), -v.z);
  look.sun.intensity = l.sun;
  look.sun.diffuse.set(...l.sunColor);
  if (look.bounce) look.bounce.intensity = l.bounce;
  scene.environmentIntensity = l.env;
  scene.fogColor?.set?.(...l.fog);
  return pos;
}
