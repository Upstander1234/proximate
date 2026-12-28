// fillRegion.js: the districts of the region filled in, block by block, from
// building kits. Each block of the skeleton (skeleton.js) takes the flavor and land
// use of the district at its middle (region.js): local streets at that district's
// spacing (Tokyo lanes about 70 m apart with a shopping street; New York side streets
// 80 m apart between avenues 250 m apart; LA tracts on 120-150 m blocks; big
// commercial and industrial blocks), then fillLots.js walks every frontage and places
// lots from the kit rows for that zone (fillLots ZONES: kind, size, setback, gap,
// floors and building type per street type). Parks, natural land, the airfield, the
// lake and the old core get no streets and no lots.
//
// Spacings are [A] approximations of the reference cities' blocks, the same ones the
// core uses (cityMap.js DISTRICTS), and [G] where noted.
import { GEOGRAPHY, distToLine, regionDistrictAt, isWater, CORE_RECT } from "./region.js";
import { SKELETON_LINES, RAIL_LINES } from "./skeleton.js";
import { SITES } from "./sites.js";
import { fillLots, rectCorners, rectHitsSegment } from "./fillLots.js";

// Per district: street spacing [north-south, east-west] in m, local street type, and the fillLots zone.
const PLAN = {
  tokyo: { sp: [70, 70], type: "lane", zone: "tokyo", shopping: true },
  ny: { sp: [250, 80], type: "local", zone: "downtown" },
  nyDense: { sp: [250, 80], type: "local", zone: "nyWalkup" },
  laDense: { sp: [110, 110], type: "local", zone: "la" },
  suburb: { sp: [150, 120], type: "local", zone: "suburb" },
  commercial: { sp: [220, 200], type: "local", zone: "commercial" },
  industrial: { sp: [260, 240], type: "local", zone: "industrial" },
  medical: { sp: [200, 180], type: "local", zone: "medical" },
  campus: { sp: [180, 170], type: "local", zone: "campus" },
};
const planFor = (d) => {
  if (!d) return null;
  if (d.use === "downtown") return PLAN.ny;
  if (d.use === "denseResidential") return d.flavor === "tokyo" ? PLAN.tokyo : d.flavor === "ny" ? PLAN.nyDense : PLAN.laDense;
  if (d.use === "suburban") return PLAN.suburb;
  if (d.use === "commercial") return PLAN.commercial;
  if (d.use === "industrial") return PLAN.industrial;
  if (d.use === "universityMedical") return d.id === "medicalDistrict" ? PLAN.medical : PLAN.campus;
  return null; // parks, natural land, transportation, the old core
};

/** The fillLots zone for a point in the region, or "none" where nothing is built. */
export function regionZoneAt(x, y) {
  const d = regionDistrictAt(x, y);
  if (!d || d.id === "oldCore") return "none";
  return planFor(d)?.zone ?? "none";
}

const MIN_GAP = 30; // m: no local street this close to a skeleton road or another street [G]

/** The local streets, as skeleton-style lines [axis, at, from, to, type, name]. */
export function localLines() {
  const xs = [...new Set(SKELETON_LINES.filter((l) => l[0] === "v").map((l) => l[1]))].sort((a, b) => a - b);
  const ys = [...new Set(SKELETON_LINES.filter((l) => l[0] === "h").map((l) => l[1]))].sort((a, b) => a - b);
  const siteRects = SITES.map(([[x, y], q, b]) => {
    const sx = q.includes("e") ? 1 : -1, sy = q.includes("n") ? 1 : -1, cl = 20.5 + 8;
    return [Math.min(x, x + sx * (cl + b.footprint.w)), Math.min(y, y + sy * (cl + b.footprint.d)), Math.max(x, x + sx * (cl + b.footprint.w)), Math.max(y, y + sy * (cl + b.footprint.d))];
  });
  const lake = GEOGRAPHY.lakes[0];
  const rail = RAIL_LINES.map((r) => r.line);
  const ok = (axis, at, from, to) => {
    const seg = axis === "v" ? [[at, from], [at, to]] : [[from, at], [to, at]];
    if (distToLine(lake.c[0], lake.c[1], seg) < lake.r + 40) return false;
    // Local streets do not bridge water: the skeleton's roads do that.
    for (let t = from; t <= to; t += 10) if (isWater(axis === "v" ? at : t, axis === "v" ? t : at, 15)) return false;
    for (const [x0, y0, x1, y1] of siteRects) {
      if (axis === "v" ? at > x0 && at < x1 && to > y0 && from < y1 : at > y0 && at < y1 && to > x0 && from < x1) return false;
    }
    // Not running alongside a railway (crossing it is fine).
    for (const l of rail) for (let i = 1; i < l.length; i++) {
      const [a, b] = [l[i - 1], l[i]], vertical = a[0] === b[0];
      if ((axis === "v") !== vertical) continue;
      const off = vertical ? a[0] : a[1], r0 = Math.min(vertical ? a[1] : a[0], vertical ? b[1] : b[0]), r1 = Math.max(vertical ? a[1] : a[0], vertical ? b[1] : b[0]);
      if (Math.abs(off - at) < MIN_GAP && Math.min(to, r1) > Math.max(from, r0)) return false;
    }
    return true;
  };
  const out = [];
  let n = 0;
  for (let i = 1; i < xs.length; i++) for (let j = 1; j < ys.length; j++) {
    const x0 = xs[i - 1], x1 = xs[i], y0 = ys[j - 1], y1 = ys[j], cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    if (x0 < CORE_RECT[2] && y0 < CORE_RECT[3]) continue; // the old core and the blocks that touch it
    const d = regionDistrictAt(cx, cy), plan = planFor(d);
    if (!plan || d.id === "oldCore") continue;
    const [spx, spy] = plan.sp;
    const vs = [], hs = [];
    for (let x = x0 + spx; x < x1 - MIN_GAP; x += spx) vs.push(Math.round(x));
    for (let y = y0 + spy; y < y1 - MIN_GAP; y += spy) hs.push(Math.round(y));
    const shopping = plan.shopping ? hs[Math.floor(hs.length / 2)] : null;
    for (const x of vs) out.push(["v", x, y0, y1, plan.type, `${d.name} ${ord(++n)} Street`]);
    for (const y of hs) out.push(["h", y, x0, x1, y === shopping ? "shoppingStreet" : plan.type, y === shopping ? `${d.name} Shopping Street` : `${d.name} ${ord(++n)} Avenue`]);
  }
  // Two streets meeting a road from opposite sides a few meters apart are one crossing (as the
  // core's lineUp does): the later moves to meet the earlier. Then the checks.
  const placed = [];
  for (const l of out) {
    const o = placed.find((p) => p[0] === l[0] && Math.abs(p[1] - l[1]) < MIN_GAP && l[2] <= p[3] && p[2] <= l[3]);
    if (o) l[1] = o[1];
    if (ok(l[0], l[1], l[2], l[3])) placed.push(l);
  }
  return placed;
}
export const ord = (k) => `${k}${["th", "st", "nd", "rd"][(k % 100 > 10 && k % 100 < 14) || k % 10 > 3 ? 0 : k % 10]}`;

/**
 * Lots along every street beyond the core, from the kit rows of each district's zone. Water,
 * rail and every building already standing are obstacles. Ids are kit-1, kit-2, ...
 */
export function fillRegion(map, { seed = 11 } = {}) {
  const byId = new Map(map.nodes.map((n) => [n.id, n]));
  const edges = map.edges.filter((e) => e.skeleton);
  const sub = {
    nodes: map.nodes, edges, bounds: { width: 10000, height: 10000 },
    buildings: map.buildings.filter((b) => b.region || (b.pos && b.pos.x > CORE_RECT[2] - 200) || (b.pos && b.pos.y > CORE_RECT[3] - 200)),
    // Water as wide "alleys" so no lot stands in it, rail as rail.
    alleys: [...GEOGRAPHY.rivers, ...GEOGRAPHY.channels].flatMap((w) => w.line.slice(1).map((p, i) => ({ points: [w.line[i], p], widthM: w.width + 24 }))),
    rail: RAIL_LINES.flatMap((r) => r.line.slice(1).map((p, i) => ({ points: [r.line[i], p], widthM: 14 }))),
  };
  const filled = fillLots(sub, { seed, zoneOf: regionZoneAt });
  const lots = filled.buildings.slice(sub.buildings.length);
  // A lot that would stand on a core street (the edge strip) is dropped.
  const coreRoads = map.edges.filter((e) => !e.skeleton && e.from < e.to).map((e) => [byId.get(e.from), byId.get(e.to), e.widthM / 2 + 2.5]);
  let k = 0;
  for (const b of lots) {
    if (b.pos.x < CORE_RECT[2] + 60 && b.pos.y < CORE_RECT[3] + 60) {
      const c = rectCorners(b.pos, b.footprint.w, b.footprint.d, b.footprint.rot);
      if (coreRoads.some(([p, q, h]) => rectHitsSegment(c, [p.x, p.y], [q.x, q.y], h))) continue;
    }
    map.buildings.push({ ...b, id: `kit-${++k}`, region: true, neighborhood: regionDistrictAt(b.pos.x, b.pos.y)?.id ?? "oldCore" });
  }
  return map;
}

