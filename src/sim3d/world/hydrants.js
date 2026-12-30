// hydrants.js: where the fire hydrants stand along the kerbs of a map, and which one an engine
// takes for a fire. Pure numbers, no Babylon, so Node checks it and the fireground reads the same
// hydrants the 3D world draws.
//
// A hydrant is planned by ./streetscape.js with the street's own things (about every 90 m along a
// block, alternating sides [A: NFPA 1 spacing of 300 to 500 ft], 0.45 m in from the curb). This
// module runs that same plan, with nothing blocked and nobody's doorway kept clear, for each road
// of a map and keeps only the hydrants. Roads and junctions are read the way world/buildWorld.js
// reads them, so a hydrant comes out where the kerb is.
import { planStreet } from "./streetscape.js";

// Curb-to-curb widths and lane counts when an edge gives none: the city's own defaults, as
// world/buildWorld.js and traffic/traffic.js use them. [A]
const DEFAULT_WIDTH = { highway: 22, freeway: 22, ramp: 7, arterial: 14, shoppingStreet: 8, lane: 5, local: 9, alley: 5 };
const DEFAULT_LANES = { highway: 6, freeway: 6, ramp: 1, arterial: 4, local: 2, lane: 2, alley: 1, shoppingStreet: 2 };

/**
 * [G] How far an engine lays a supply line from a hydrant to the fire, m: 120 m, about 400 ft of
 * supply hose. A fire with no hydrant inside this is fought from the engine's own tank only.
 */
export const HYDRANT_REACH_M = 120;

/** The undirected roads of a map, with the trimmed run buildWorld draws (s0..s1) and its direction. */
export function roadRuns(map) {
  const nodeById = new Map((map.nodes ?? []).map((n) => [n.id, n]));
  const roads = [], seen = new Set();
  for (const e of map.edges ?? []) {
    const key = e.from < e.to ? `${e.from}|${e.to}` : `${e.to}|${e.from}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const a = nodeById.get(e.from), b = nodeById.get(e.to);
    if (!a || !b) continue;
    roads.push({ e, a, b, width: e.widthM ?? DEFAULT_WIDTH[e.type] ?? 8, lanes: e.lanes ?? DEFAULT_LANES[e.type] ?? 2 });
  }
  const touching = new Map();
  for (const r of roads) for (const n of [r.a, r.b]) (touching.get(n.id) ?? touching.set(n.id, []).get(n.id)).push(r);
  const radius = (n) => Math.max(0, ...(touching.get(n.id) ?? []).map((r) => r.width / 2));
  const junction = (n) => (touching.get(n.id)?.length ?? 0) >= 2;
  const out = [];
  for (const r of roads) {
    const dx = r.b.x - r.a.x, dy = r.b.y - r.a.y, L = Math.hypot(dx, dy);
    if (!(L > 0)) continue;
    const ra = junction(r.a) ? radius(r.a) + 1 : 0, rb = junction(r.b) ? radius(r.b) + 1 : 0;
    out.push({ ...r, L, ux: dx / L, uy: dy / L, s0: ra, s1: L - rb });
  }
  return out;
}

/** Plan the hydrants along one road run: [{ x, y, rotY, road }] in map coordinates. */
export function hydrantsAlong(run, opts = {}) {
  const road = { id: `${run.e.from}|${run.e.to}`, ax: run.a.x, ay: run.a.y, ux: run.ux, uy: run.uy, s0: run.s0, s1: run.s1,
    width: run.width, lanes: run.lanes, type: run.e.type, zone: "residential", bridge: !!run.e.bridge };
  const { props } = planStreet(road, { keepOut: [], blocked: () => false, hits: () => false, ...opts });
  return props.filter((p) => p.k === "hydrant").map((p, i) => ({
    id: `${road.id}#${i}`, x: p.x, y: p.z, z: p.z, rotY: p.rotY, road: road.id, red: p.v % 3 === 0, width: run.width,
  }));
}

const cache = new WeakMap();

/**
 * Every hydrant on a map: [{ id, x, y, z, rotY, road, red, width }] in map coordinates (z is y,
 * the Babylon axis). The same map gives the same answer; the city's list is kept once made.
 * opts go to planStreet (blocked, hits, keepOut) for a caller that wants a stricter plan.
 */
export function hydrantIndex(map, opts = undefined) {
  if (opts === undefined) {
    let list = cache.get(map);
    if (!list) cache.set(map, (list = buildIndex(map, {})));
    return list;
  }
  return buildIndex(map, opts);
}

function buildIndex(map, opts) {
  const out = [];
  for (const run of roadRuns(map)) {
    if (run.s1 - run.s0 < 1) continue;
    for (const h of hydrantsAlong(run, opts)) out.push(h);
  }
  return out;
}

/** The hydrant nearest `at` ({ x, y }) within `reachM` meters, or null. Ties go to the lower id. */
export function nearestHydrant(hydrants, at, reachM = Infinity) {
  let best = null, bd = reachM;
  for (const h of hydrants ?? []) {
    const d = Math.hypot(h.x - at.x, h.y - at.y);
    if (d < bd || (d === bd && best && h.id < best.id)) { bd = d; best = h; }
  }
  return best ? { hydrant: best, distM: bd } : null;
}
