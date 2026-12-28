// travel.js: how long a unit takes to get somewhere over the game's own roads, at this hour and
// in this weather. One search back from the destination times every unit at once.
import { MPH } from "../../world/units.js";
import { trafficAt } from "./clock.js";

// [A] Lights and siren save roughly a fifth of a drive: traffic costs half as much and the unit
// runs a little over the limit.
const SIREN_SPEEDUP = 1.15;
export const SIREN_TRAFFIC_SHARE = 0.5;

const cache = new WeakMap();

function graph(map) {
  let g = cache.get(map);
  if (g) return g;
  const index = new Map(map.nodes.map((n, i) => [n.id, i]));
  const into = map.nodes.map(() => []);
  for (const e of map.edges) {
    const a = index.get(e.from), b = index.get(e.to);
    if (a === undefined || b === undefined) continue;
    const len = e.length ?? Math.hypot(map.nodes[b].x - map.nodes[a].x, map.nodes[b].y - map.nodes[a].y);
    into[b].push({ from: a, id: e.id, s: len / ((e.speedMph || 25) * MPH) });
  }
  g = { index, into };
  cache.set(map, g);
  return g;
}

/** What free-flow time is multiplied by. */
export function slowdown({ hour = 12, weather = "clear", emergency = true } = {}) {
  const traffic = trafficAt(hour, weather);
  return emergency ? (1 + (traffic - 1) * SIREN_TRAFFIC_SHARE) / SIREN_SPEEDUP : traffic;
}

/** Free-flow seconds from every node to `toNode`, never over an edge id in `closed`. */
function search(map, toNode, closed) {
  const { index, into } = graph(map);
  const dist = new Float64Array(into.length).fill(Infinity);
  const start = index.get(toNode);
  if (start === undefined) return dist;
  dist[start] = 0;
  const heap = [[0, start]]; // a binary heap of [seconds, node]
  const pop = () => {
    const top = heap[0], tail = heap.pop();
    if (heap.length) {
      let i = 0;
      for (;;) {
        let c = 2 * i + 1;
        if (c >= heap.length) break;
        if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++;
        if (heap[c][0] >= tail[0]) break;
        heap[i] = heap[c]; i = c;
      }
      heap[i] = tail;
    }
    return top;
  };
  const push = (item) => {
    let i = heap.push(item) - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (heap[p][0] <= item[0]) break;
      heap[i] = heap[p]; i = p;
    }
    heap[i] = item;
  };
  while (heap.length) {
    const [d, u] = pop();
    if (d > dist[u]) continue;
    for (const e of into[u]) {
      if (closed?.has(e.id)) continue;
      const nd = d + e.s;
      if (nd < dist[e.from]) { dist[e.from] = nd; push([nd, e.from]); }
    }
  }
  return dist;
}

/**
 * A table of times to one destination: (fromNode) -> seconds, Infinity where there is no road.
 * opts: { hour, weather, emergency, closed } (closed: a Set of edge ids, incident closedEdges()).
 */
export function timesTo(map, toNode, opts = {}) {
  const dist = search(map, toNode, opts.closed), { index } = graph(map), k = slowdown(opts);
  return (fromNode) => {
    const i = index.get(fromNode);
    return i === undefined ? Infinity : dist[i] * k;
  };
}

/** Seconds of driving from one node to another. */
export const etaFor = (map, fromNode, toNode, opts = {}) => timesTo(map, toNode, opts)(fromNode);
