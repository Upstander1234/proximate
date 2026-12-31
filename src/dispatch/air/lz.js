// lz.js: landing zone rules for the air ambulance. Pure data and functions: no DOM, no radio.
// A zone is chosen from the map, then prepared, lit and secured before the aircraft is talked down.

// [A] 100 ft x 100 ft is the usual minimum scene landing zone for a helicopter.
export const LZ_MIN_SIDE_M = 30;
export const LZ_STAGES = ["picked", "prepared", "lit", "secured", "cleared"];

/** Night hours need ground lighting for a scene landing zone. [G] 19:00 to 07:00. */
export function needsLighting(hour) {
  const h = ((hour % 24) + 24) % 24;
  return h < 7 || h >= 19;
}

const area = (b) => (b.footprint?.w ?? 0) * (b.footprint?.d ?? 0);

/**
 * Open, flat ground near a point that can take a helicopter: parks and plazas with both sides
 * at least 60 m. Returns the nearest `limit`, best first, as plain zone records.
 * at: { x, y } or a place record with x and y.
 */
export function lzZones(map, at, limit = 5) {
  if (!at || at.x == null || at.y == null) return [];
  const out = [];
  for (const b of map.buildings ?? []) {
    if (b.type !== "park" || !b.pos || !b.name) continue;
    const w = b.footprint?.w ?? 0, d = b.footprint?.d ?? 0;
    if (w < 60 || d < 60) continue;
    const side = Math.round(Math.min(w, d));
    out.push({
      id: b.id, name: b.name, x: b.pos.x, y: b.pos.y, sideM: side,
      distM: Math.round(Math.hypot(b.pos.x - at.x, b.pos.y - at.y)),
    });
  }
  out.sort((a, b) => a.distM - b.distM || area(b) - area(a) || a.id.localeCompare(b.id));
  return out.slice(0, limit);
}

/** Is this zone big enough for a landing zone? */
export function zoneFits(zone) {
  return !!zone && zone.sideM >= LZ_MIN_SIDE_M;
}

/** The next stage after `stage`, or null when the zone is already cleared. */
export function nextStage(stage) {
  const i = LZ_STAGES.indexOf(stage);
  return i >= 0 && i < LZ_STAGES.length - 1 ? LZ_STAGES[i + 1] : null;
}
