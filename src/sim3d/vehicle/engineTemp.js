// engineTemp.js: coolant temperature for the cab's temperature gauge.
// Pure, no engine: raycastVehicle.js steps it with the truck and vehicleModel.js
// maps it to the needle. The values are gameplay approximations, not a cooling
// system model: the engine warms to its thermostat range, runs hotter under load,
// and cools toward the outside air when it is not running.
export const AMBIENT_C = 20;          // [A] a mild day
export const OPERATING_C = 90;        // [A] normal coolant temperature at idle
export const HOT_C = 112;             // [A] sustained heavy load
export const GAUGE_MIN_C = 40;        // [G] gauge's cold end
export const GAUGE_MAX_C = 120;       // [G] gauge's hot end
const WARM_S = 180;                   // [A] cold to thermostat range, seconds
const COOL_S = 240;                   // [A] hot to ambient, seconds
const LOAD_COOL_S = 90;               // [A] catch up toward the load target, seconds

const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));

/** A cold engine (coolant at ambient). Pass `tempC` to resume a saved temperature. */
export function createEngineTemp({ ambientC = AMBIENT_C, tempC = ambientC } = {}) {
  return { ambientC, tempC: Number.isFinite(tempC) ? tempC : ambientC };
}

/**
 * Step the coolant temperature. `running` is whether the engine is burning fuel;
 * `load` is 0..1 (throttle plus speed). Returns the new temperature in C.
 */
export function updateEngineTemp(eng, dt, { running = true, load = 0 } = {}) {
  if (!(dt > 0)) return eng.tempC;
  if (!running) {
    const k = Math.min(1, dt / COOL_S);
    eng.tempC += (eng.ambientC - eng.tempC) * k;
  } else {
    const l = clamp(Number.isFinite(load) ? load : 0, 0, 1);
    const target = OPERATING_C + (HOT_C - OPERATING_C) * l;
    const tau = eng.tempC < OPERATING_C ? WARM_S : LOAD_COOL_S;
    const k = Math.min(1, dt / tau);
    eng.tempC += (target - eng.tempC) * k;
  }
  eng.tempC = clamp(eng.tempC, eng.ambientC, 130);
  return eng.tempC;
}

/** Gauge position 0..1: cold at 40 C, hot at 120 C. */
export const tempFrac = (eng) => clamp((eng.tempC - GAUGE_MIN_C) / (GAUGE_MAX_C - GAUGE_MIN_C), 0, 1);
