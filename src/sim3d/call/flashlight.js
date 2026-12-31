// flashlight.js: the player's own light, as plain numbers. No Babylon and no DOM, so
// src/scripts/verifyFlashlight.mjs checks the cone, the day look and the night boost in node.
//
// The beam is a cone. Its strength rises as the sun drops, so it adds little in daylight
// and carries across a dark room or a roadside at night. When it is off nothing is drawn.
import { sunPosition } from "../render/daylight.js";

export const FLASHLIGHT_KEY = "KeyK";
export const FLASH_RANGE_M = 22;
export const FLASH_ANGLE = 0.58;              // half-angle, radians
export const FLASH_EXPONENT = 3;
export const FLASH_LUX = 180;                 // [A] centre of the beam at arm's length
export const FLASH_DAY_LEVEL = 0.4;           // [A] the beam stays gentle in daylight
export const FLASH_INTENSITY = 2.2;           // [A] Babylon SpotLight intensity at full strength
export const HEADLAMP_INTENSITY = 1.4;

export function darknessAt(hour = 12, date = new Date()) {
  const elevation = sunPosition(date, hour).elevation;
  const d = (8 - elevation) / 12;
  return Math.max(0, Math.min(1, d));
}

/** 0 when off, 0.4 to 1 as the light goes from daylight to dark. */
export function beamStrength(on, hour = 12, date = new Date()) {
  if (!on) return 0;
  return FLASH_DAY_LEVEL + (1 - FLASH_DAY_LEVEL) * darknessAt(hour, date);
}

/** Illuminance from the beam at a world point, in lux. */
export function flashlightLux({ on = false, hour = 12, date = new Date(), eye, forward, at } = {}) {
  if (!on || !eye || !forward || !at) return 0;
  const dx = at.x - eye.x, dy = at.y - eye.y, dz = at.z - eye.z;
  const dist = Math.hypot(dx, dy, dz);
  if (!(dist > 0.001) || dist > FLASH_RANGE_M) return 0;
  const fl = Math.hypot(forward.x, forward.y, forward.z) || 1;
  const cos = (dx * forward.x + dy * forward.y + dz * forward.z) / (dist * fl);
  const edge = Math.cos(FLASH_ANGLE);
  if (cos <= edge) return 0;
  const spot = (cos - edge) / (1 - edge);
  const falloff = Math.max(0, 1 - dist / FLASH_RANGE_M);
  return FLASH_LUX * beamStrength(on, hour, date) * falloff * falloff * spot;
}
