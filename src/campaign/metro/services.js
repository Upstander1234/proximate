/**
 * services.js: metro EMS system model (pure functions over a plain state object).
 * state = { units: [{ id, type, status, pos:{x,y}, traumaLevel? }], incidents: Map, tick }
 * Parameters without a real-world anchor are marked "no anchor".
 */
import {
  ROAD_SPEEDS, WEATHER_SPEED_FACTORS, EVENT_SPEED_FACTORS, INCIDENT_SPEED_FACTOR,
  intersectionRisk, incident,
} from "./traffic.js";

export function newState() {
  return { units: [], incidents: new Map(), tick: 0 };
}

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

// Nearest available unit of a type, or null.
export function nearestAvailable(state, point, type) {
  let best = null;
  for (const u of state.units) {
    if (u.type !== type || u.status !== "available") continue;
    const d = dist(u.pos, point);
    if (!best || d < best.dist) best = { id: u.id, pos: u.pos, dist: d };
  }
  return best;
}

// Effective speed on a road class under the context's weather, events and incidents.
export function effectiveSpeed(state, ctx, road = "residential") {
  let speed = ROAD_SPEEDS[road] ?? ROAD_SPEEDS.residential;
  for (const [k, on] of Object.entries(ctx?.weather ?? {})) {
    if (on && WEATHER_SPEED_FACTORS[k]) speed *= WEATHER_SPEED_FACTORS[k];
  }
  for (const e of ctx?.events ?? []) speed *= EVENT_SPEED_FACTORS[e] ?? 1;
  if (incident(state)(road)) speed *= INCIDENT_SPEED_FACTOR;
  return speed;
}

// Seconds to cover `distance` map units, plus a delay at 30 s per unit of intersection risk
// (30 s is no anchor).
export function travelSeconds(state, ctx, distance, road = "residential") {
  const speed = effectiveSpeed(state, ctx, road);
  if (speed <= 0) return Infinity;
  if (distance <= 0) return 0;
  return Math.round(distance / speed + intersectionRisk(speed) * 30);
}

// Seconds for the nearest available ambulance to reach the point.
export function responseTime(state, point, ctx, road = "residential") {
  const u = nearestAvailable(state, point, "ambulance");
  return u ? travelSeconds(state, ctx, u.dist, road) : Infinity;
}

// Coverage per grid cell: available ambulances within `radius` cells, over `full`, capped at 1.
// radius 500 and full 3 are no anchor.
export function coverage(state, grid, radius = 500, full = 3) {
  return grid.map((row, r) => row.map((_, c) => {
    let n = 0;
    for (const u of state.units) {
      if (u.type === "ambulance" && u.status === "available" && dist(u.pos, { x: c, y: r }) <= radius) n++;
    }
    return Math.min(n / full, 1);
  }));
}

// Trauma destination from the patient's point. Time is the transport time to each hospital.
// Severe patients (level 1 or 2) need a Level I or II center within 30 min, else null so the
// caller can decide; others take any Level I-III center within 30 min, else the nearest.
// Anchor: ACS-COT field triage guideline (30 min to a trauma center is the usual ceiling).
export function traumaTriage(state, patientLevel, point, ctx) {
  const MAX = 1800;
  const all = [];
  for (const u of state.units) {
    if (u.type !== "hospital" || u.status !== "available") continue;
    const time = travelSeconds(state, ctx, dist(u.pos, point));
    if (time === Infinity) continue;
    all.push({ hospital: { id: u.id, traumaLevel: u.traumaLevel ?? null, stemi: !!u.stemi }, time });
  }
  if (!all.length) return null;
  const byLevelThenTime = (a, b) =>
    (a.hospital.traumaLevel ?? 99) - (b.hospital.traumaLevel ?? 99) || a.time - b.time;
  const maxLevel = patientLevel <= 2 ? 2 : 3;
  const ok = all.filter((c) => c.hospital.traumaLevel && c.hospital.traumaLevel <= maxLevel && c.time <= MAX);
  if (ok.length) return ok.sort(byLevelThenTime)[0];
  if (patientLevel <= 2) return null;
  return all.sort((a, b) => a.time - b.time)[0];
}
