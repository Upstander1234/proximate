// specs.js: the air medical helicopter's numbers, weather limits and airworthiness rules.
// Plain data and functions: no DOM, no Babylon, no patient state.
//
// Aircraft: a light twin-engine air medical helicopter, the common US scene response type.
// [A] anchors are noted beside each number; [G] is a gameplay choice with no anchor.

export const HELICOPTER = {
  // [A] About 113 kt true airspeed (58 m/s) for a light twin air medical helicopter.
  cruiseMs: 58,
  // [G] Start, lift, approach and landing overhead for each flight.
  takeoffLandingS: 240,
  // [A] Usable fuel, about 520 L for a light twin.
  fuelCapacityL: 520,
  // [A] About 20 min at cruise burn, the VFR day reserve for a helicopter.
  reserveL: 90,
  // [A] Cruise fuel flow, about 270 L/h.
  burnLph: 270,
  // [A] FAA 100-hour inspection interval, in flight hours.
  maintenanceLimitH: 100,
};

// [A] Simplified local VFR operating minimums for scene helicopter operations.
export const WEATHER_LIMITS = {
  minCeilingFt: 1000,
  minVisibilityMi: 2,
  maxWindKt: 25,
};

// [G] The sim's weather kinds (sim3d/render/weatherTable.js) as flight conditions.
// Ceiling and visibility follow the usual weather categories; wind is a surface estimate.
export const FLIGHT_WEATHER = {
  clear: { ceilingFt: 15000, visibilityMi: 10, windKt: 5 },
  rain: { ceilingFt: 2000, visibilityMi: 4, windKt: 18 },
  fog: { ceilingFt: 200, visibilityMi: 0.5, windKt: 3 },
  snow: { ceilingFt: 900, visibilityMi: 1.5, windKt: 20 },
  heat: { ceilingFt: 12000, visibilityMi: 8, windKt: 8 },
  ice: { ceilingFt: 900, visibilityMi: 2, windKt: 12 },
  flood: { ceilingFt: 800, visibilityMi: 1.5, windKt: 30 },
  wind: { ceilingFt: 5000, visibilityMi: 8, windKt: 38 },
  cold: { ceilingFt: 800, visibilityMi: 2, windKt: 12 },
  lightning: { ceilingFt: 900, visibilityMi: 3, windKt: 30 },
  dust: { ceilingFt: 800, visibilityMi: 0.4, windKt: 22 },
};

/** Can a helicopter fly in this weather? Returns { ok, reasons, conditions, limits }. */
export function weatherFlight(weather = "clear") {
  // A live state object { kind, intensity } is accepted too, without touching the flight code.
  const kind = typeof weather === "string" ? weather : weather?.kind ?? "clear";
  const intensity = typeof weather === "object" && Number.isFinite(weather?.intensity) ? Math.max(0, Math.min(1, weather.intensity)) : 1;
  const base = FLIGHT_WEATHER[kind] ?? FLIGHT_WEATHER.clear;
  const conditions = typeof weather === "string" ? base : {
    ceilingFt: Math.round(base.ceilingFt * (0.7 + 0.3 * intensity)),
    visibilityMi: Number((base.visibilityMi * (0.5 + 0.5 * intensity)).toFixed(2)),
    windKt: Math.round(base.windKt * (0.6 + 0.4 * intensity)),
  };
  const reasons = [];
  if (conditions.ceilingFt < WEATHER_LIMITS.minCeilingFt) reasons.push(`ceiling ${conditions.ceilingFt} ft below ${WEATHER_LIMITS.minCeilingFt} ft`);
  if (conditions.visibilityMi < WEATHER_LIMITS.minVisibilityMi) reasons.push(`visibility ${conditions.visibilityMi} mi below ${WEATHER_LIMITS.minVisibilityMi} mi`);
  if (conditions.windKt > WEATHER_LIMITS.maxWindKt) reasons.push(`wind ${conditions.windKt} kt above ${WEATHER_LIMITS.maxWindKt} kt`);
  return { ok: !reasons.length, reasons, conditions, limits: WEATHER_LIMITS };
}

/** Weather, fuel and maintenance checked together. state: { fuelL, maintenanceH }. */
export function airworthiness(state, weather = "clear") {
  const w = weatherFlight(weather);
  const reasons = [...w.reasons];
  if (state.fuelL <= HELICOPTER.reserveL) reasons.push("fuel at reserve");
  if (state.maintenanceH >= HELICOPTER.maintenanceLimitH) reasons.push("maintenance inspection due");
  return { ok: !reasons.length, reasons, weather: w };
}

/** The one-word air state shown on the unit board. */
export function airStateName(state, weather = "clear") {
  if (state.fuelL <= HELICOPTER.reserveL) return "fuel";
  if (state.maintenanceH >= HELICOPTER.maintenanceLimitH) return "maintenance";
  return weatherFlight(weather).ok ? "ready" : "weather";
}
