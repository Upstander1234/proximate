// skeleton.js: the road and rail skeleton of Northwood beyond the old core
// (region.js). Arterials on about a 1 km grid, the old core's boulevards carried
// on out of it, a coast highway, the Northwood Beltway round the outside, bridges
// where a road crosses the river or the flood channel, and two rail lines with
// their level crossings. Local streets come later, district by district.
//
// Added to the map after the core is built and its lots are filled, so the core's
// node ids, edges and buildings stay exactly what they were: a skeleton road meets
// the core only at the far end of a core boulevard, by its coordinates.
//
// Freeways and interchanges are not grade-separated yet: every crossing is a junction
// (the 3D ground is flat, with no ramps or decks to drive on). The coast highway and
// the beltway are surface highways with signals, as PCH-style roads are.
import { GEOGRAPHY, distToLine } from "./region.js";

const SPEED = { arterial: 35, highway: 45, local: 25, lane: 15, shoppingStreet: 15 };
const WIDTH = { arterial: 22, highway: 24, local: 11, lane: 5.5, shoppingStreet: 8 }; // as cityMap.js
const NORTH = 9600, EAST = 9600; // the beltway; the region runs to 10,000

// [axis, at, from, to, type, name]. Vertical lines run south to north (y), horizontal west to east (x).
export const SKELETON_LINES = [
  // The core's boulevards carried north out of it (they end at y = 1700 in cityMap.js).
  ["v", 700, 1700, NORTH, "arterial", "Alameda Boulevard"],
  ["v", 1200, 1700, NORTH, "arterial", "Central Boulevard"],
  ["v", 1700, 1700, NORTH, "arterial", "Vermont Boulevard"],
  ["v", 2200, 1700, NORTH, "arterial", "Crenshaw Boulevard"],
  // ...and east out of it (they end at x = 2200). Olympic and Wilshire stop at the airfield fence and resume past it.
  ["h", 200, 2200, EAST, "highway", "Route 9"],
  ["h", 700, 2200, 4600, "arterial", "Olympic Boulevard"],
  ["h", 700, 7900, EAST, "arterial", "Olympic Boulevard"],
  ["h", 1200, 2200, 4600, "arterial", "Wilshire Boulevard"],
  ["h", 1200, 7900, EAST, "arterial", "Wilshire Boulevard"],
  ["h", 1700, 2200, EAST, "arterial", "Franklin Boulevard"],
  // New north-south arterials.
  ["v", 2900, 200, NORTH, "highway", "Coast Highway"],
  ["v", 3900, 200, NORTH, "arterial", "Orchard Avenue"],
  ["v", 4600, 200, NORTH, "arterial", "Medical Center Drive"], // west of the river where it runs south out of the hills,
  ["v", 6900, 1700, NORTH, "arterial", "Lakeview Avenue"],
  ["v", 8100, 200, NORTH, "arterial", "Mesa Boulevard"], // clear of the river at Franklin,
  ["v", 8900, 200, NORTH, "arterial", "Canyon Boulevard"],
  ["v", EAST, 200, NORTH, "highway", "Northwood Beltway"],
  // New east-west arterials. Lake Boulevard breaks round the reservoir.
  ["h", 2600, 700, EAST, "arterial", "Grand Avenue"],
  ["h", 3400, 700, EAST, "arterial", "Pacific Boulevard"],
  ["h", 4400, 700, EAST, "arterial", "Ocean View Boulevard"],
  ["h", 5400, 700, EAST, "arterial", "College Boulevard"],
  ["h", 6400, 700, 4600, "arterial", "Lake Boulevard"],
  ["h", 6400, 6900, EAST, "arterial", "Lake Boulevard"],
  ["h", 7400, 700, EAST, "arterial", "Foothill Boulevard"],
  ["h", 8400, 700, EAST, "local", "Canyon Road"],
  ["h", NORTH, 700, EAST, "highway", "Northwood Beltway"],
];

// Rail. [A] standard gauge 1.435 m. Commuter line east-west through Midtown with a branch
// north through Shinmachi (Tokyo-style level crossings in a dense quarter); a freight
// line from the harbor to the rail yards.
export const RAIL_LINES = [
  { id: "commuter", name: "Northwood Commuter Line", kind: "commuter", line: [[400, 3000], [EAST + 200, 3000]],
    stations: [{ name: "Midtown Station", at: [1450, 3000] }, { name: "Rail Yards Terminal", at: [4150, 3000] },
      { name: "Airport Station", at: [6200, 3000] }, { name: "Eastgate Station", at: [8400, 3000] }] },
  { id: "shinmachiBranch", name: "Shinmachi Branch", kind: "commuter", line: [[1450, 3000], [1450, 7400]],
    stations: [{ name: "Shinmachi Station", at: [1450, 4900] }, { name: "Ocean Park Station", at: [1450, 6900] }] },
  { id: "freight", name: "Harbor Freight Line", kind: "freight", line: [[2600, 60], [4150, 60], [4150, 3000]], stations: [] },
];

/** Where a rail line crosses a road at grade: [{ x, y, rail, road }]. */
export function railCrossings(map) {
  const out = [], byId = new Map(map.nodes.map((n) => [n.id, n]));
  for (const r of RAIL_LINES) for (let i = 1; i < r.line.length; i++) {
    const [ax, ay] = r.line[i - 1], [bx, by] = r.line[i];
    for (const e of map.edges) {
      if (e.from > e.to) continue;
      const p = byId.get(e.from), q = byId.get(e.to), hit = segHit(ax, ay, bx, by, p.x, p.y, q.x, q.y);
      if (hit) out.push({ x: Math.round(hit[0]), y: Math.round(hit[1]), rail: r.id, road: e.name, edge: e.id });
    }
  }
  return out;
}

function segHit(ax, ay, bx, by, cx, cy, dx, dy) {
  const r1x = bx - ax, r1y = by - ay, r2x = dx - cx, r2y = dy - cy, den = r1x * r2y - r1y * r2x;
  if (Math.abs(den) < 1e-9) return null;
  const t = ((cx - ax) * r2y - (cy - ay) * r2x) / den, u = ((cx - ax) * r1y - (cy - ay) * r1x) / den;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? [ax + t * r1x, ay + t * r1y] : null;
}

// A bridge is the stretch of road over water, plus a bank either side. [G]
const BANK = 30;

/**
 * Add the skeleton to a built core map: nodes (ids r0, r1, ...) where its lines meet each
 * other, the core's boulevard ends reused by position, bridge nodes either side of every water
 * crossing, two-way edges, signals at junctions of through roads. Returns the map.
 */
export function addSkeleton(map, { extra = [] } = {}) {
  const at = new Map(map.nodes.map((n) => [`${n.x}_${n.y}`, n]));
  let next = 0;
  const node = (x, y) => {
    x = Math.round(x); y = Math.round(y);
    const k = `${x}_${y}`;
    if (!at.has(k)) { const n = { id: `r${next++}`, x, y, skeleton: true }; at.set(k, n); map.nodes.push(n); }
    return at.get(k);
  };
  const lines = [...SKELETON_LINES, ...extra].map(([axis, pos, from, to, type, name]) => ({ axis, at: pos, from, to, type, name }));
  const water = [...GEOGRAPHY.rivers, ...GEOGRAPHY.channels];
  const added = new Set();
  for (const line of lines) {
    const stops = new Set([line.from, line.to]);
    for (const o of lines) {
      if (o.axis === line.axis || o.at < line.from || o.at > line.to || line.at < o.from || line.at > o.to) continue;
      stops.add(o.at);
    }
    // Banks of every water crossing along the line, found by stepping it.
    for (const w of water) {
      let wet = false, start = 0;
      for (let s = line.from; s <= line.to; s += 5) {
        const [x, y] = line.axis === "v" ? [line.at, s] : [s, line.at];
        const now = distToLine(x, y, w.line) < w.width / 2;
        if (now && !wet) start = s;
        if (!now && wet) {
          // A bank that would fall within 40 m of a junction uses the junction instead. [G]
          const snap = (v) => [...stops].find((o) => Math.abs(o - v) < 40) ?? v;
          const s0 = snap(Math.max(line.from, start - BANK)), s1 = snap(Math.min(line.to, s + BANK));
          stops.add(s0); stops.add(s1); line.bridges = [...(line.bridges ?? []), [s0, s1]];
        }
        wet = now;
      }
    }
    const along = [...stops].sort((a, b) => a - b);
    for (let i = 1; i < along.length; i++) {
      const pt = (s) => (line.axis === "v" ? node(line.at, s) : node(s, line.at));
      const A = pt(along[i - 1]), B = pt(along[i]);
      if (A.id === B.id || added.has(`${A.id}>${B.id}`)) continue;
      // A bridge is any stretch with water under it.
      let bridge = false;
      for (let t = 0.05; t < 1 && !bridge; t += 0.05) { const v = along[i - 1] + t * (along[i] - along[i - 1]); bridge = water.some((w) => distToLine(line.axis === "v" ? line.at : v, line.axis === "v" ? v : line.at, w.line) < w.width / 2); }
      const base = { type: line.type, name: line.name, speedMph: SPEED[line.type], widthM: WIDTH[line.type], skeleton: true, ...(bridge ? { bridge: true } : {}) };
      map.edges.push({ id: `${A.id}>${B.id}`, from: A.id, to: B.id, ...base }, { id: `${B.id}>${A.id}`, from: B.id, to: A.id, ...base });
      added.add(`${A.id}>${B.id}`); added.add(`${B.id}>${A.id}`);
    }
  }
  // Signals where through roads meet; the core keeps its own controls.
  // As the core does it: a signal where through roads meet, a stop sign where a lesser street
  // meets one, nothing where lanes meet lanes.
  const rank = { highway: 3, arterial: 3, shoppingStreet: 1, local: 1, lane: 0 };
  const best = new Map();
  for (const e of map.edges) if (e.skeleton) {
    const r = rank[e.type] ?? 1, b = best.get(e.from) ?? { hi: -1, lo: 9, n: 0 };
    best.set(e.from, { hi: Math.max(b.hi, r), lo: Math.min(b.lo, r), n: b.n + 1 });
  }
  for (const n of map.nodes) {
    const b = n.skeleton && best.get(n.id);
    if (!b || b.n < 3) continue;
    if (b.hi >= 3 && b.lo >= 3) n.control = "signal";
    else if (b.hi >= 1) n.control = "stop";
  }
  map.rail = { lines: RAIL_LINES, crossings: railCrossings(map) };
  return map;
}
