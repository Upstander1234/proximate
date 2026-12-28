// coverage.js: what the city loses when an ambulance is sent. For every part of town that the
// free ambulances can reach in good time: how much further away the next one is without this one.
import { NEIGHBORHOODS } from "../../sim3d/world/maps/cityMap.js";
import { REGION_DISTRICTS } from "../../sim3d/world/maps/region.js";
import { timesTo } from "./travel.js";

const AREA_REACH_S = 600; // [G] an area further than this from every ambulance station is mutual aid ground
const CAP_S = 900;        // [G] past a quarter of an hour, further is no worse

const points = new WeakMap();

/** The parts of town, each as a road node and the people living there. */
function areas(map) {
  let out = points.get(map);
  if (out) return out;
  const roads = new Set(map.edges.map((e) => e.to));
  const nodeAt = (x, y) => {
    let best = null, bd = Infinity;
    for (const n of map.nodes) {
      const d = Math.hypot(n.x - x, n.y - y);
      if (d < bd && roads.has(n.id)) { bd = d; best = n; }
    }
    return best.id;
  };
  const middle = ([x0, y0, x1, y1]) => nodeAt((x0 + x1) / 2, (y0 + y1) / 2);
  const core = REGION_DISTRICTS.find((d) => d.id === "oldCore").people;
  const coreEach = core.density * (2.4 * 1.9) / NEIGHBORHOODS.length;
  out = [
    ...NEIGHBORHOODS.map((n) => ({ name: n.name, node: middle(n.rect), residents: coreEach })),
    ...REGION_DISTRICTS.filter((d) => d.id !== "oldCore").map((d) => {
      const [x0, y0, x1, y1] = d.rect;
      return { name: d.name, node: middle(d.rect), residents: d.people.density * (x1 - x0) * (y1 - y0) / 1e6 };
    }),
  ];
  points.set(map, out);
  return out;
}

const tables = new WeakMap();

// A road search per area, kept until the roads or the traffic change.
function timesFor(map, hour, closed) {
  const key = `${Math.floor(hour)}|${closed?.size ? [...closed].sort().join(",") : ""}`;
  let kept = tables.get(map);
  if (!kept || kept.key !== key) {
    kept = { key, of: new Map() };
    tables.set(map, kept);
  }
  return (node) => kept.of.get(node) ?? kept.of.set(node, timesTo(map, node, { hour: Math.floor(hour), closed })).get(node);
}

/**
 * free: [{ id, node }] the ambulances that can be sent. homes: the road nodes ambulances are based at.
 * Returns id -> { costS (people-weighted seconds added), worst: { name, addedS } | null }.
 */
export function coverageCost(map, free, { homes = [], hour = 12, closed = null } = {}) {
  const times = timesFor(map, hour, closed);
  const served = areas(map).filter((a) => homes.some((h) => times(a.node)(h) <= AREA_REACH_S));
  const out = new Map(free.map((u) => [u.id, { costS: 0, worst: null }]));
  const total = served.reduce((s, a) => s + a.residents, 0);
  for (const area of served) {
    const to = times(area.node);
    let first = CAP_S, second = CAP_S, owner = null;
    for (const u of free) {
      const t = Math.min(CAP_S, to(u.node));
      if (t < first) { second = first; first = t; owner = u.id; } else if (t < second) second = t;
    }
    if (!owner) continue;
    const cost = out.get(owner), added = second - first;
    cost.costS += added * area.residents / total;
    if (added > (cost.worst?.addedS ?? 0)) cost.worst = { name: area.name, addedS: added };
  }
  return out;
}
