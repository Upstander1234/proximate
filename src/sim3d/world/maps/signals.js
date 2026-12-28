// signals.js: the traffic signals a city this size has, on top of the ones the street graph
// gives where two main roads meet (cityMap.js, skeleton.js). Two real patterns:
//
//   - Downtown (the core's downtown and Midtown) signals every corner, as downtown Los
//     Angeles and Manhattan do.
//   - Along a boulevard elsewhere there is a signal every couple of blocks, not only where
//     another boulevard crosses.
//
// Only a junction that had a stop sign is upgraded, so lane corners stay uncontrolled.
import { regionDistrictAt, CORE_RECT } from "./region.js";

// Least distance from an added boulevard or highway signal to any other signal. [G] Short, so
// that the core's 170 m blocks still get one mid-run; highways are spaced wider.
export const SIGNAL_SPACING = { arterial: 160, highway: 400 }; // m

/** Is this point downtown: the core's downtown district, or a downtown district of the region. */
export function isDowntown(map, x, y) {
  if (x <= CORE_RECT[2] && y <= CORE_RECT[3]) {
    return map.districts.some(({ zone, rect: [x0, y0, x1, y1] }) => zone === "downtown" && x >= x0 && x <= x1 && y >= y0 && y <= y1);
  }
  return regionDistrictAt(x, y)?.use === "downtown";
}

/** Upgrade stop-sign junctions to signals where a real city would have them. Returns the map. */
export function addSignals(map) {
  // node id -> its neighbors and the types of street meeting there. Where a district's local
  // street is drawn along a boulevard, both types count.
  const legs = new Map();
  for (const e of map.edges) {
    for (const [a, b] of [[e.from, e.to], [e.to, e.from]]) {
      const at = legs.get(a) ?? legs.set(a, { to: new Set(), types: new Set() }).get(a);
      at.to.add(b); at.types.add(e.type);
    }
  }
  const waiting = []; // boulevard junctions outside downtown, spaced out below
  const lit = map.nodes.filter((n) => n.control === "signal");
  for (const n of map.nodes) {
    const at = legs.get(n.id);
    if (n.control !== "stop" || !at || at.to.size < 3) continue;
    if (isDowntown(map, n.x, n.y)) { n.control = "signal"; lit.push(n); continue; }
    const main = at.types.has("arterial") ? "arterial" : at.types.has("highway") ? "highway" : null;
    // A boulevard with only alleys or lanes off it keeps its stop signs.
    if (!main || !(at.types.has("local") || at.types.has("shoppingStreet"))) continue;
    // A shopping street's crossing wins a tie, then a four-way over a T.
    waiting.push({ n, min: SIGNAL_SPACING[main], rank: (at.types.has("shoppingStreet") ? 10 : 0) + at.to.size, d: Infinity });
  }
  const near = (c, s) => { c.d = Math.min(c.d, Math.hypot(c.n.x - s.x, c.n.y - s.y)); };
  for (const c of waiting) for (const s of lit) near(c, s);
  // Farthest from any signal first, so a long block gets its signal in the middle.
  for (;;) {
    let best = null;
    for (const c of waiting) {
      if (c.n.control === "signal" || c.d < c.min) continue;
      if (!best || c.d > best.d || (c.d === best.d && c.rank > best.rank)) best = c;
    }
    if (!best) return map;
    best.n.control = "signal";
    for (const c of waiting) near(c, best.n);
  }
}
