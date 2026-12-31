// geo.js: where things are on the game's own map, and how units get between them on its roads.
// Map coordinates are meters. No Babylon.
import { buildRoadGraph } from "../../sim3d/traffic/traffic.js";
import { HELICOPTER } from "../air/specs.js";

// [G] Lights and siren against the posted limit, over a whole trip.
const CODE3 = 1.2;
const OFF_ROAD_MS = 6; // [G] the last stretch between the street and a door

// slow(code3): what the hour's traffic and the weather multiply a drive by.
export function createGeo(map, { closed = () => null, slow = () => 1 } = {}) {
  const graph = buildRoadGraph(map);
  const nodes = new Map(map.nodes.map((n) => [n.id, n]));
  const buildings = new Map(map.buildings.map((b) => [b.id, b]));
  const onRoad = map.nodes.filter((n) => graph.out.has(n.id));

  function nearestNode(p) {
    let best = null, bd = Infinity;
    for (const n of onRoad) { const d = Math.hypot(n.x - p.x, n.y - p.y); if (d < bd) { bd = d; best = n; } }
    return best;
  }

  // One search back from a destination times every unit at once and gives each its way there, so
  // a full roster costs no more than one unit. The hour scales every road alike, so a tree holds
  // until a road closes.
  const into = new Map();
  for (const list of graph.out.values()) for (const r of list) (into.get(r.b.id) ?? into.set(r.b.id, []).get(r.b.id)).push(r);
  const trees = new Map(); // "node|closed edges" -> Map node id -> the road to take next

  function treeTo(id, shut) {
    const key = `${id}|${shut?.size ? [...shut].sort().join(",") : ""}`;
    let next = trees.get(key);
    if (next) return next;
    next = new Map([[id, null]]);
    const best = new Map([[id, 0]]), heap = [[0, id]]; // a binary heap of [seconds, node id]
    const push = (item) => {
      let i = heap.push(item) - 1;
      for (let p = (i - 1) >> 1; i > 0 && heap[p][0] > item[0]; i = p, p = (i - 1) >> 1) heap[i] = heap[p];
      heap[i] = item;
    };
    const pop = () => {
      const top = heap[0], tail = heap.pop();
      if (heap.length) {
        let i = 0;
        for (let c = 1; c < heap.length; c = 2 * i + 1) {
          if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++;
          if (heap[c][0] >= tail[0]) break;
          heap[i] = heap[c]; i = c;
        }
        heap[i] = tail;
      }
      return top;
    };
    while (heap.length) {
      const [d, u] = pop();
      if (d > best.get(u)) continue;
      for (const r of into.get(u) ?? []) {
        if (shut?.has(r.e.id)) continue;
        const nd = d + r.len / r.speed;
        if (nd < (best.get(r.a.id) ?? Infinity)) { best.set(r.a.id, nd); next.set(r.a.id, r); push([nd, r.a.id]); }
      }
    }
    if (trees.size >= 128) trees.delete(trees.keys().next().value);
    trees.set(key, next);
    return next;
  }

  /** The roads from node a to node b, or null when they are cut off. */
  function roads(a, b) {
    if (a === b) return [];
    const next = treeTo(b, closed());
    const path = [];
    for (let n = a; n !== b; n = path.at(-1).b.id) {
      const r = next.get(n);
      if (!r) return null;
      path.push(r);
    }
    return path;
  }

  // Where the highways leave the map: what comes from out of town drives in by one of these.
  const COUNTY = "county:";
  const onHighway = new Set();
  for (const e of map.edges) if (e.type === "highway" || e.type === "freeway") { onHighway.add(e.from); onHighway.add(e.to); }
  const ends = onRoad.filter((n) => onHighway.has(n.id));
  const furthest = (by) => ends.reduce((a, n) => (by(n) > by(a) ? n : a), ends[0]);
  const countyLines = ends.length
    ? [...new Set([furthest((n) => n.x), furthest((n) => -n.x), furthest((n) => n.y), furthest((n) => -n.y)])].map((n) => COUNTY + n.id)
    : [];
  const countyLine = (id) => {
    const n = nodes.get(id.slice(COUNTY.length));
    return n ? { id, name: "the county line", type: "countyLine", x: n.x, y: n.y, node: n.id, bay: { x: n.x, y: n.y } } : null;
  };

  /** A building (or a county line) as a place: { id, name, type, x, y, node, bay: {x, y} }. null if there is none. */
  function placeOf(id) {
    if (typeof id === "string" && id.startsWith(COUNTY)) return countyLine(id);
    const b = buildings.get(id);
    if (!b) return null;
    const n = nodes.get(b.node);
    const at = (o) => ({ x: n.x + (o?.dx ?? 0), y: n.y - (o?.dy ?? 0) });
    const p = b.pos ?? at(b.offset);
    return { id: b.id, name: b.name, type: b.type, x: p.x, y: p.y, node: b.node, bay: b.bay && b.bay !== true ? at(b.bay) : { x: p.x, y: p.y } };
  }

  /**
   * The drive from a point to a building id or a point: { legs: [{a, b, len, speed}], distM, etaS },
   * or null when closed roads cut it off.
   */
  function plan(from, to, { code3 = true } = {}) {
    const place = typeof to === "string" ? placeOf(to) : null;
    const end = place ? (place.type === "hospital" ? place.bay : { x: place.x, y: place.y }) : to;
    if (!end) throw new Error(`no such place: ${to}`);
    const a = nearestNode(from), b = place ? nodes.get(place.node) : nearestNode(end);
    const path = roads(a.id, b.id);
    if (!path) return null;
    const factor = (code3 ? CODE3 : 1) / slow(code3);
    const legs = [];
    const leg = (p, q, speed) => { const len = Math.hypot(q.x - p.x, q.y - p.y); if (len > 0.01) legs.push({ a: { x: p.x, y: p.y }, b: { x: q.x, y: q.y }, len, speed }); };
    leg(from, a, OFF_ROAD_MS);
    for (const r of path) leg(r.a, r.b, r.speed * factor);
    leg(b, end, OFF_ROAD_MS);
    return { legs, distM: legs.reduce((s, l) => s + l.len, 0), etaS: legs.reduce((s, l) => s + l.len / l.speed, 0) };
  }

  /**
   * The flight from a point to a building id or a point: one straight leg, climb and landing
   * overhead included. No road, no road closure and no traffic. null when the place is unknown.
   */
  function planAir(from, to) {
    const place = typeof to === "string" ? placeOf(to) : null;
    const end = place ? (place.type === "hospital" ? place.bay : { x: place.x, y: place.y }) : to;
    if (!end) throw new Error(`no such place: ${to}`);
    const distM = Math.hypot(end.x - from.x, end.y - from.y);
    if (distM < 0.01) return { legs: [], distM: 0, etaS: 0 };
    const etaS = distM / HELICOPTER.cruiseMs + HELICOPTER.takeoffLandingS;
    const speed = distM / etaS;
    return { legs: [{ a: { x: from.x, y: from.y }, b: { x: end.x, y: end.y }, len: distM, speed }], distM, etaS };
  }

  /** Buildings whose name holds every word of the query, shortest names first. */
  function findAddress(query, limit = 8) {
    const words = String(query).toLowerCase().split(/\s+/).filter(Boolean);
    if (!words.length) return [];
    return map.buildings.filter((b) => b.name && words.every((w) => b.name.toLowerCase().includes(w)))
      .sort((a, b) => a.name.length - b.name.length).slice(0, limit).map((b) => placeOf(b.id));
  }

  return { map, placeOf, plan, planAir, findAddress, nearestNode, countyLines };
}
