// interchange.js: one freeway interchange on the city road graph: Route 9 at Alameda Boulevard.
// Route 9 runs east and west through node n15; Alameda Boulevard leaves it to the south, so the
// interchange is a diamond built on the two ramps that join the east and west legs to Alameda.
// A vehicle turning between Route 9 and Alameda takes a ramp, and through traffic stays on the
// highway. The ramps are ordinary ramp road edges, so world drawing and traffic routing see them.
// Pure map data.
export const INTERCHANGE = {
  id: "route9-alameda",
  name: "Route 9 Interchange",
  x: 700, y: 200, offset: 40,
};

const baseOf = (e) => ({ type: e.type, name: e.name, speedMph: e.speedMph,
  ...(e.widthM != null ? { widthM: e.widthM } : {}), ...(e.lanes != null ? { lanes: e.lanes } : {}) });

/** Plan the split of every road segment through (x, y), without changing the map yet. */
function planSplit(map, x, y) {
  const hit = [];
  for (const e of map.edges) {
    const a = map.nodes.find((n) => n.id === e.from), b = map.nodes.find((n) => n.id === e.to);
    if (!a || !b) continue;
    const dx = b.x - a.x, dy = b.y - a.y, L2 = dx * dx + dy * dy || 1;
    const t = ((x - a.x) * dx + (y - a.y) * dy) / L2;
    if (t <= 0.02 || t >= 0.98) continue;
    if (Math.hypot(a.x + dx * t - x, a.y + dy * t - y) > 0.5) continue;
    hit.push(e);
  }
  if (!hit.length) return null;
  const pairs = new Map();
  for (const e of hit) {
    const key = e.from < e.to ? `${e.from}|${e.to}` : `${e.to}|${e.from}`;
    if (!pairs.has(key)) pairs.set(key, { a: e.from < e.to ? e.from : e.to, b: e.from < e.to ? e.to : e.from, base: baseOf(e) });
  }
  return { hit: hit.map((e) => e.id), pairs: [...pairs.values()] };
}

const nodeId = (map, x, y, stem) => {
  const found = map.nodes.find((n) => Math.abs(n.x - x) < 0.5 && Math.abs(n.y - y) < 0.5);
  return found ? found.id : `${stem}_${Math.round(x)}_${Math.round(y)}`;
};

/**
 * Add the Route 9 / Alameda diamond interchange to a map, in place, and return the map.
 * Safe to call twice: a map that already lists the interchange is left as it is.
 */
export function addInterchange(map, opts = {}) {
  const { x, y, offset } = { ...INTERCHANGE, ...opts };
  if (!Array.isArray(map?.nodes) || !Array.isArray(map?.edges)) return map;
  if (map.interchanges?.some((i) => i.id === (opts.id ?? INTERCHANGE.id))) return map;
  const W = { x: x - offset, y, id: nodeId(map, x - offset, y, "ixW") };
  const E = { x: x + offset, y, id: nodeId(map, x + offset, y, "ixE") };
  const S = { x, y: y + offset, id: nodeId(map, x, y + offset, "ixS") };
  const pw = planSplit(map, W.x, W.y), pe = planSplit(map, E.x, E.y), ps = planSplit(map, S.x, S.y);
  // Only change the map if every leg of the interchange can be built.
  if (!pw || !pe || !ps) return map;
  // Apply one leg at a time against the current edges so a shared segment is split once.
  const plots = [];
  for (const leg of [W, E, S]) plots.push(leg);
  const plansFor = { [W.id]: pw, [E.id]: pe, [S.id]: ps };
  const removed = new Set([...pw.hit, ...pe.hit, ...ps.hit]);
  map.edges = map.edges.filter((e) => !removed.has(e.id));
  for (const leg of plots) map.nodes.push({ id: leg.id, x: Math.round(leg.x), y: Math.round(leg.y) });
  const add = (from, to, base) => {
    const eid = `${from}>${to}`;
    if (!map.edges.some((e) => e.id === eid)) map.edges.push({ id: eid, from, to, ...base });
  };
  for (const leg of plots) {
    for (const { a, b, base } of plansFor[leg.id].pairs) {
      add(a, leg.id, base); add(leg.id, b, base); add(b, leg.id, base); add(leg.id, a, base);
    }
  }
  const ramp = { type: "ramp", name: opts.name ?? INTERCHANGE.name, speedMph: 35, widthM: 7, lanes: 1 };
  for (const [a, b] of [[W.id, S.id], [S.id, E.id]]) { add(a, b, ramp); add(b, a, ramp); }
  map.interchanges = [...(map.interchanges ?? []), { ...INTERCHANGE, ...opts, node: nodeId(map, x, y, "ixC"),
    legs: { W: W.id, E: E.id, S: S.id }, ramps: [`${INTERCHANGE.name}:W_S`, `${INTERCHANGE.name}:S_E`] }];
  return map;
}

export default addInterchange;
