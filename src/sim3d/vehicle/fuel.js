// fuel.js: diesel in the tank, what the engine drinks, and what happens when it runs dry.
// Pure, no engine, so raycastVehicle.js, the readiness checks and the node checks share it.
//
// The tank is the cutaway chassis' 55 US gal (208 L) tank [A]. Fuel burned is the work done
// at the wheels divided by the drivetrain's efficiency, at about 10 kWh per liter of diesel,
// plus idle. [A] all three figures are placeholders (web lookup was down on 2026-12-30;
// check them against the builder's chassis sheet). The cap is a full tank; nothing here
// depends on speed alone, so a truck held at steady speed drinks steadily and one parked at
// idle sips.

export const TANK_L = 208;             // [A] liters, 55 US gal
export const IDLE_LPS = 1.0 / 3600;    // [A] L/s at idle: about 1.0 L/h
export const DRIVE_EFFICIENCY = 0.33;  // [A] share of fuel energy that reaches the wheels
export const L_PER_KWH = 0.10;         // [A] liters of diesel per kWh (about 10 kWh/L)
export const LOW_FRAC = 0.15;          // [G] share of a tank at which the low-fuel warning shows

const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));

/** A tank at `frac` full (0..1, default full). */
export function createFuel({ frac = 1, tankL = TANK_L } = {}) {
  const tank = tankL > 0 ? tankL : TANK_L;
  return { tankL: tank, litres: clamp(Number.isFinite(frac) ? frac : 1, 0, 1) * tank };
}

/** Liters per second the engine drinks at `wheelPowerW` watts put down at the wheels (0 = idle). */
export function fuelRateLps(wheelPowerW, { idle = IDLE_LPS, efficiency = DRIVE_EFFICIENCY, lPerKWh = L_PER_KWH } = {}) {
  const kw = Math.max(0, Number.isFinite(wheelPowerW) ? wheelPowerW : 0) / 1000 / Math.max(0.05, efficiency);
  return idle + (kw * lPerKWh) / 3600;
}

/** Burn fuel over dt seconds at `wheelPowerW` watts. Returns the liters burned (never below empty). */
export function burnFuel(fuel, dt, wheelPowerW = 0) {
  if (!(dt > 0) || !(fuel.litres > 0)) return 0;
  const want = fuelRateLps(wheelPowerW) * dt;
  const burned = Math.min(fuel.litres, want);
  fuel.litres -= burned;
  if (fuel.litres < 1e-6) fuel.litres = 0;
  return burned;
}

/** Fill the tank (to `litres`, default full). Returns what is in it now. */
export function refuel(fuel, litres = fuel.tankL) {
  fuel.litres = clamp(fuel.litres + Math.max(0, Number.isFinite(litres) ? litres : 0), 0, fuel.tankL);
  return fuel.litres;
}

/** Share of the tank that is full, 0..1. */
export const fuelFrac = (fuel) => (fuel.tankL > 0 ? clamp(fuel.litres / fuel.tankL, 0, 1) : 0);
/** At or under the low-fuel warning line. */
export const fuelIsLow = (fuel) => fuelFrac(fuel) <= LOW_FRAC;
/** Nothing left to burn: the engine cannot drive the truck. */
export const fuelIsEmpty = (fuel) => !(fuel.litres > 0);
