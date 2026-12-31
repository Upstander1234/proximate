// roles.js: what each kind of fire apparatus is, who rides it, what it carries and the jobs it can
// do on a scene. Plain data keyed by the UNIT_KINDS key a map station lists in `vehicles`.
// Seats for engine, truck (ladder) and rescue match fleet.js. Water and hose figures that already
// exist for pumping kinds come from apparatus.js; the rest are [G] game settings or [A] typical US
// municipal apparatus. Check the typical figures before relying on them outside the game.
//
// The rescue boat and the campus carts are not apparatus roles and stay out of this table.
import { APPARATUS, GAL_TO_L } from "./apparatus.js";

/** [G] Seats, water, hose and crew kit per apparatus kind. */
export const APPARATUS_ROLES = {
  engine: {
    role: "Engine", short: "Engine pump", seats: 4,
    capacity: { waterL: APPARATUS.engine.tankL, hoseM: 300, pumpGpm: 1500, handlines: APPARATUS.engine.lines.length },
    jobs: ["fire attack", "water supply", "hose deployment", "pump operation"],
  },
  // UNIT_KINDS and fleet.js call the ladder truck "truck". The role is Ladder.
  truck: {
    role: "Ladder", short: "Aerial ladder", seats: 4,
    capacity: { waterL: APPARATUS.truck.tankL, hoseM: 200, pumpGpm: 1000, aerialM: 30, groundLadders: 6, handlines: APPARATUS.truck.lines.length },
    jobs: ["aerial rescue", "ladder raise", "ventilation", "fire attack"],
  },
  rescue: {
    role: "Rescue", short: "Heavy rescue", seats: 4,
    capacity: { patients: 1, ropeM: 300, cribbingSets: 4 },
    jobs: ["extrication", "rope rescue", "patient removal", "scene support"],
  },
  brush: {
    role: "Brush", short: "Brush truck", seats: 3,
    capacity: { waterL: APPARATUS.brush.tankL, hoseM: 150, pumpGpm: 200, handlines: APPARATUS.brush.lines.length },
    jobs: ["wildland fire", "mop-up", "exposure protection"],
  },
  waterTender: {
    role: "Tender", short: "Water tender", seats: 2,
    capacity: { waterL: 2000 * GAL_TO_L, pumpGpm: 500 },
    jobs: ["water shuttle", "water supply", "tank refill"],
  },
  hazmat: {
    role: "Hazmat", short: "Hazmat unit", seats: 4,
    capacity: { suits: 4, airMinutes: 30, detectors: 4 },
    jobs: ["hazmat entry", "decontamination", "monitoring"],
  },
  arff: {
    role: "Airport crash", short: "ARFF crash truck", seats: 4,
    capacity: { waterL: APPARATUS.arff.tankL, foamL: 200 * GAL_TO_L, pumpGpm: 1000, handlines: APPARATUS.arff.lines.length },
    jobs: ["runway fire", "foam attack", "rescue"],
  },
};

/** Role names the wishlist uses that differ from the map's unit kind key. */
export const ROLE_ALIASES = { ladder: "truck", tender: "waterTender" };

export function resolveKind(kind) {
  const k = ROLE_ALIASES[kind] ?? kind;
  return APPARATUS_ROLES[k] ? k : null;
}

export function roleForKind(kind) {
  const k = resolveKind(kind);
  return k ? { kind: k, ...APPARATUS_ROLES[k] } : null;
}

export function hasRole(kind) {
  return !!resolveKind(kind);
}

/** True when the kind carries a pump and can discharge water through lines. */
export function isPumpingKind(kind) {
  return kind === "waterTender" || !!APPARATUS[resolveKind(kind)];
}

/** Human summary of the capacity, for the roster panel and check scripts. */
export function capacityText(kind) {
  const r = roleForKind(kind);
  if (!r) return "";
  const c = r.capacity, parts = [];
  if (c.waterL) parts.push(`${Math.round(c.waterL / GAL_TO_L)} gal water`);
  if (c.pumpGpm) parts.push(`${c.pumpGpm} gpm pump`);
  if (c.hoseM) parts.push(`${c.hoseM} m of hose`);
  if (c.aerialM) parts.push(`${c.aerialM} m aerial`);
  if (c.groundLadders) parts.push(`${c.groundLadders} ground ladders`);
  if (c.ropeM) parts.push(`${c.ropeM} m rope`);
  if (c.suits) parts.push(`${c.suits} suits`);
  if (c.airMinutes) parts.push(`${c.airMinutes} min air`);
  if (c.patients) parts.push(`${c.patients} stokes basket`);
  return parts.join(", ");
}
