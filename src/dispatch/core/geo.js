// geo.js: where things are on the game's own map, and how units get between them on its roads.
// Map coordinates are meters. No Babylon.
import { buildRoadGraph, route } from "../../sim3d/traffic/traffic.js";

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

  /** A building as a place: { id, name, type, x, y, node, bay: {x, y} }. null if there is none. */
  function placeOf(id) {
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
    const path = a.id === b.id ? [] : route(graph, a.id, b.id, closed());
    if (!path) return null;
    const factor = (code3 ? CODE3 : 1) / slow(code3);
    const legs = [];
    const leg = (p, q, speed) => { const len = Math.hypot(q.x - p.x, q.y - p.y); if (len > 0.01) legs.push({ a: { x: p.x, y: p.y }, b: { x: q.x, y: q.y }, len, speed }); };
    leg(from, a, OFF_ROAD_MS);
    for (const r of path) leg(r.a, r.b, r.speed * factor);
    leg(b, end, OFF_ROAD_MS);
    return { legs, distM: legs.reduce((s, l) => s + l.len, 0), etaS: legs.reduce((s, l) => s + l.len / l.speed, 0) };
  }

  /** Buildings whose name holds every word of the query, shortest names first. */
  function findAddress(query, limit = 8) {
    const words = String(query).toLowerCase().split(/\s+/).filter(Boolean);
    if (!words.length) return [];
    return map.buildings.filter((b) => b.name && words.every((w) => b.name.toLowerCase().includes(w)))
      .sort((a, b) => a.name.length - b.name.length).slice(0, limit).map((b) => placeOf(b.id));
  }

  return { map, placeOf, plan, findAddress, nearestNode };
}
