// fillLots.js: pack a street map's blocks with building lots, the way Los
// Angeles and Tokyo are packed (owner direction 2026-12-14: "packed", LA and
// Tokyo as the drawing references). Pure data, no rendering and no 3D: the
// output is reviewed as a 2D plan (sim3d-map.html via CityMap.jsx) before
// any building is generated from it.
//
// Model: walk both sides of every street, placing rectangular footprints
// fronting the street at a zone- and street-dependent setback, rejecting any
// lot that would sit on a road, alley, rail viaduct, station, another lot or
// outside the map. In the Tokyo zone a second, rear row ("flag lots" behind
// the frontage, common in Tokyo residential blocks) fills the block interior.
//
// Dimensions are [A] approximations from typical parcels, not survey data:
// LA bungalow lots are ~12-15 m wide with ~6 m front yards; "dingbat"
// apartments fill ~15 m lots two to three stories up; boulevard strip malls
// sit behind a parking apron; Tokyo detached houses commonly stand on
// 6-9 m frontages built nearly wall to wall. Every value here is a
// gameplay-scale [G] choice within those ranges.
//
// Coordinates: meters, +x east, +y north. Footprint `w` runs along `rot`
// (radians, 0 = east), `d` perpendicular. Building `offset` uses
// CityMap.jsx's convention (dy positive to the SOUTH).

import { mulberry32 } from "../../../mapGraph.js";
import { bayApronCorners, isStation } from "../bayDoor.js";

// ---- geometry -------------------------------------------------------------

export function rectCorners(pos, w, d, rot) {
  const c = Math.cos(rot), s = Math.sin(rot);
  return [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([a, b]) => [
    pos.x + c * a * w / 2 - s * b * d / 2,
    pos.y + s * a * w / 2 + c * b * d / 2,
  ]);
}

function project(corners, ax, ay) {
  let lo = Infinity, hi = -Infinity;
  for (const [x, y] of corners) { const p = x * ax + y * ay; if (p < lo) lo = p; if (p > hi) hi = p; }
  return [lo, hi];
}

// Separating-axis test for two convex quads. Rects that only touch (overlap
// depth <= tol on some axis) are separated: wall-to-wall buildings are legal.
export function rectsOverlap(a, b, tol = 0.05) {
  for (const poly of [a, b]) {
    for (let i = 0; i < 4; i++) {
      const [x1, y1] = poly[i], [x2, y2] = poly[(i + 1) % 4];
      const len = Math.hypot(x2 - x1, y2 - y1) || 1;
      const ax = -(y2 - y1) / len, ay = (x2 - x1) / len;
      const [alo, ahi] = project(a, ax, ay), [blo, bhi] = project(b, ax, ay);
      if (Math.min(ahi, bhi) - Math.max(alo, blo) <= tol) return false;
    }
  }
  return true;
}

function pointSegDist(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
  const t = l2 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l2)) : 0;
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

function segsCross(p1, p2, p3, p4) {
  const d = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const d1 = d(p3, p4, p1), d2 = d(p3, p4, p2), d3 = d(p1, p2, p3), d4 = d(p1, p2, p4);
  return ((d1 > 0) !== (d2 > 0)) && ((d3 > 0) !== (d4 > 0));
}

function pointInQuad(pt, q) {
  let sign = 0;
  for (let i = 0; i < 4; i++) {
    const a = q[i], b = q[(i + 1) % 4];
    const cr = (b[0] - a[0]) * (pt[1] - a[1]) - (b[1] - a[1]) * (pt[0] - a[0]);
    if (cr !== 0) { if (sign && Math.sign(cr) !== sign) return false; sign = Math.sign(cr); }
  }
  return true;
}

// True if the rect comes strictly within `halfWidth` of segment pq.
export function rectHitsSegment(corners, p, q, halfWidth) {
  if (pointInQuad(p, corners) || pointInQuad(q, corners)) return true;
  let best = Infinity;
  for (let i = 0; i < 4; i++) {
    const a = corners[i], b = corners[(i + 1) % 4];
    if (segsCross(a, b, p, q)) return true;
    best = Math.min(best,
      pointSegDist(a[0], a[1], p[0], p[1], q[0], q[1]),
      pointSegDist(p[0], p[1], a[0], a[1], b[0], b[1]),
      pointSegDist(q[0], q[1], a[0], a[1], b[0], b[1]));
  }
  return best < halfWidth;
}

// ---- spatial hash ---------------------------------------------------------

const CELL = 40;
function makeHash() {
  const cells = new Map();
  const keysFor = (x0, y0, x1, y1) => {
    const out = [];
    for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++)
      for (let j = Math.floor(y0 / CELL); j <= Math.floor(y1 / CELL); j++) out.push(`${i},${j}`);
    return out;
  };
  return {
    add(item, [x0, y0, x1, y1]) {
      for (const k of keysFor(x0, y0, x1, y1)) { if (!cells.has(k)) cells.set(k, []); cells.get(k).push(item); }
    },
    near([x0, y0, x1, y1]) {
      const seen = new Set();
      for (const k of keysFor(x0, y0, x1, y1)) for (const it of cells.get(k) || []) seen.add(it);
      return seen;
    },
  };
}
const bboxOf = (corners, pad = 0) => {
  const xs = corners.map((c) => c[0]), ys = corners.map((c) => c[1]);
  return [Math.min(...xs) - pad, Math.min(...ys) - pad, Math.max(...xs) + pad, Math.max(...ys) + pad];
};

// ---- zoning ---------------------------------------------------------------

// [kind, probability, w, d, setback, gap, floors, building type]
const ZONES = {
  la: {
    local: [["bungalow", 0.65, [12, 15], [14, 18], 6, [3, 5], [1, 1], "house"],
      ["dingbat", 0.35, [14, 17], [22, 28], 4, [2, 3], [2, 3], "apartment"]],
    arterial: [["strip retail", 0.6, [24, 45], [14, 20], 18, [0, 2], [1, 1], "business"],
      ["midrise", 0.4, [25, 40], [22, 30], 2, [1, 3], [4, 6], "apartment"]],
  },
  tokyo: {
    lane: [["pencil house", 0.7, [6, 9], [9, 14], 0.5, [0, 0.3], [2, 3], "house"],
      ["small block", 0.3, [9, 13], [11, 16], 0.5, [0, 0.3], [3, 5], "apartment"]],
    shoppingStreet: [["shop", 1, [5, 8], [10, 14], 0.5, [0, 0], [2, 3], "business"]],
    arterial: [["tower", 1, [14, 22], [16, 24], 1, [0.5, 1.5], [6, 12], "business"]],
  },
};
// The city map's own zones (./cityMap.js). Same row format. Sizes are [A]
// approximations of what each district is built out of: a Manhattan-style core
// of full-lot office blocks and towers with walk-ups on the side streets, an LA
// boulevard of strip retail, big boxes behind parking and midrise over shops,
// and residential tracts of single-family houses with condos and courtyard
// apartments mixed in.
ZONES.downtown = {
  arterial: [["tower", 0.45, [26, 40], [26, 40], 1, [0.5, 2], [10, 22], "skyscraper"],
    ["office block", 0.55, [24, 38], [22, 34], 1, [0.5, 2], [6, 12], "business"]],
  local: [["walkup", 0.55, [16, 24], [18, 26], 1.5, [0, 1], [4, 6], "apartment"],
    ["storefront block", 0.45, [12, 20], [16, 24], 0.5, [0, 1], [3, 5], "business"]],
};
ZONES.commercial = {
  arterial: [["strip retail", 0.45, [24, 45], [14, 20], 18, [0, 2], [1, 1], "business"],
    ["big box", 0.2, [40, 60], [28, 40], 26, [2, 6], [1, 1], "business"],
    ["midrise over shops", 0.35, [25, 40], [22, 30], 2, [1, 3], [4, 6], "apartment"]],
  local: [["courtyard apartments", 0.5, [20, 28], [22, 30], 4, [2, 4], [2, 3], "apartment"],
    ["warehouse", 0.5, [26, 44], [20, 32], 8, [2, 6], [1, 1], "business"]],
};
ZONES.residential = {
  local: [["single family", 0.52, [11, 15], [13, 17], 6, [3, 5], [1, 2], "house"],
    ["condo", 0.22, [16, 22], [20, 26], 4, [2, 4], [2, 3], "condo"],
    ["duplex", 0.18, [13, 17], [15, 19], 5, [2, 4], [1, 2], "house"],
    // The corner trade: a block or two of every tract has one.
    ["corner store", 0.08, [10, 14], [12, 16], 5, [2, 4], [1, 2], "business"]],
  arterial: [["courtyard apartments", 0.6, [20, 28], [22, 30], 5, [2, 4], [2, 3], "apartment"],
    ["corner store", 0.4, [12, 18], [12, 18], 4, [1, 3], [1, 2], "business"]],
};

ZONES.campus = {
  local: [["academic hall", 0.45, [30, 46], [22, 34], 8, [6, 14], [2, 4], "school"],
    ["dormitory", 0.3, [22, 30], [18, 26], 8, [6, 12], [3, 5], "apartment"],
    ["campus annex", 0.25, [16, 24], [14, 20], 8, [6, 12], [1, 2], "business"]],
  arterial: [["academic hall", 1, [30, 46], [22, 34], 10, [8, 16], [2, 4], "school"]],
};
// Region kits (./fillRegion.js). New York walk-ups: row buildings wall to wall on 6-8 m
// fronts, four to six storeys, bodegas on the corners [A]; LA suburban tracts: ranch houses
// on 15-20 m lots with front yards and the odd strip mall [A]; the medical district:
// medical office buildings, clinics, parking structures [G].
ZONES.nyWalkup = {
  local: [["brownstone", 0.5, [6, 8], [14, 18], 3, [0, 0.2], [3, 4], "apartment"],
    ["walkup", 0.4, [8, 12], [16, 22], 1, [0, 0.2], [4, 6], "apartment"],
    ["bodega", 0.1, [6, 9], [12, 16], 0.5, [0, 0.2], [2, 4], "business"]],
  arterial: [["tenement over shops", 0.7, [12, 20], [18, 24], 0.5, [0, 0.5], [5, 7], "apartment"],
    ["storefront block", 0.3, [12, 20], [16, 24], 0.5, [0, 1], [3, 5], "business"]],
};
ZONES.suburb = {
  local: [["ranch house", 0.75, [15, 20], [12, 16], 7, [4, 7], [1, 1], "house"],
    ["two-story house", 0.22, [13, 17], [11, 14], 7, [4, 7], [2, 2], "house"],
    ["corner store", 0.03, [12, 16], [12, 16], 6, [3, 5], [1, 1], "business"]],
  arterial: [["strip retail", 0.5, [24, 45], [14, 20], 18, [0, 3], [1, 1], "business"],
    ["gas station", 0.15, [18, 24], [14, 18], 14, [6, 10], [1, 1], "business"],
    ["garden apartments", 0.35, [26, 36], [20, 28], 6, [3, 6], [2, 2], "apartment"]],
};
ZONES.medical = {
  local: [["medical office", 0.5, [26, 40], [22, 30], 6, [4, 8], [3, 5], "clinic"],
    ["parking structure", 0.25, [40, 60], [30, 40], 4, [4, 8], [4, 6], "business"],
    ["clinic", 0.25, [18, 26], [16, 22], 6, [4, 8], [1, 2], "clinic"]],
  arterial: [["medical office", 1, [30, 46], [24, 34], 8, [4, 10], [4, 7], "clinic"]],
};
ZONES.industrial = {
  local: [["warehouse", 0.6, [30, 55], [24, 40], 10, [4, 10], [1, 1], "business"],
    ["yard shed", 0.2, [12, 20], [10, 16], 12, [6, 14], [1, 1], "business"],
    ["single room occupancy", 0.2, [12, 18], [14, 20], 5, [1, 3], [2, 3], "apartment"]],
  arterial: [["warehouse", 1, [34, 60], [26, 40], 12, [6, 12], [1, 1], "business"]],
};

const MIDRISE = ZONES.la.arterial[1];
const REAR_GAP = 1.5;          // [G] path between a Tokyo frontage lot and the flag lot behind it
// [A] the "pole" of a Tokyo flag lot (hatazao-chi): Japan's Building Standards Act art. 43 asks a
// building lot to touch a road for at least 2 m, so the rear house reaches the street along a
// 2 m strip beside the frontage house.
const FLAG_POLE = 2.0;
const CORRIDOR_PAD = 0.25;     // [G] a lot may not touch the curb line itself
const r1 = (v) => Math.round(v * 10) / 10;

// ---- main -----------------------------------------------------------------

export function fillLots(map, { seed = 1, westEastSplitX = 840, stationPos = null, zoneOf = null } = {}) {
  const rng = mulberry32(seed);
  const pick = ([lo, hi]) => lo + rng() * (hi - lo);
  const pickInt = ([lo, hi]) => Math.floor(lo + rng() * (hi - lo + 1));
  const nodeById = new Map(map.nodes.map((n) => [n.id, n]));
  const roads = map.edges.filter((e) => e.from < e.to).sort((a, b) => (a.id < b.id ? -1 : 1));

  // Obstacles: road corridors, alleys, rail as segments; stations and
  // existing buildings as rects.
  const segHash = makeHash(), rectHash = makeHash();
  const addSeg = (p, q, half) => segHash.add({ p, q, half }, [Math.min(p[0], q[0]) - half, Math.min(p[1], q[1]) - half, Math.max(p[0], q[0]) + half, Math.max(p[1], q[1]) + half]);
  for (const e of roads) {
    const a = nodeById.get(e.from), b = nodeById.get(e.to);
    if (a && b) addSeg([a.x, a.y], [b.x, b.y], (e.widthM || 8) / 2 + CORRIDOR_PAD);
  }
  for (const al of map.alleys || []) addSeg(al.points[0], al.points[1], al.widthM / 2);
  for (const r of map.rail || []) for (let i = 0; i + 1 < r.points.length; i++) addSeg(r.points[i], r.points[i + 1], r.widthM / 2);
  const addRect = (corners) => rectHash.add(corners, bboxOf(corners));
  for (const st of map.stations || []) addRect(rectCorners(st.pos, st.footprint.w, st.footprint.d, st.footprint.rot || 0));
  for (const b of map.buildings || []) if (b.pos && b.footprint) {
    addRect(rectCorners(b.pos, b.footprint.w, b.footprint.d, b.footprint.rot || 0));
    if (isStation(b)) addRect(bayApronCorners(b));   // no lot packs into a station's bay apron
  }

  const W = map.bounds.width, H = map.bounds.height;
  const fits = (corners) => {
    if (corners.some(([x, y]) => x < 0 || y < 0 || x > W || y > H)) return false;
    const bb = bboxOf(corners);
    for (const s of segHash.near(bb)) if (rectHitsSegment(corners, s.p, s.q, s.half)) return false;
    for (const o of rectHash.near(bb)) if (rectsOverlap(corners, o)) return false;
    return true;
  };

  // Node facts used by the zoning rules.
  const touching = new Map();
  for (const e of roads) for (const id of [e.from, e.to]) { if (!touching.has(id)) touching.set(id, []); touching.get(id).push(e); }
  const maxHalf = (id) => Math.max(0, ...(touching.get(id) || []).map((e) => (e.widthM || 8) / 2));
  // A "big corner": arterials with two different names meet there.
  const bigCorners = [...touching].filter(([, es]) => new Set(es.filter((e) => e.type === "arterial").map((e) => e.name)).size >= 2)
    .map(([id]) => nodeById.get(id));
  const sameNameIndex = new Map();
  for (const e of roads) { const list = sameNameIndex.get(e.name) || []; list.push(e.id); sameNameIndex.set(e.name, list); }

  const out = [];
  const place = (rawPos, rawW, rawD, rawRot, row, zone, edge, s, side, A, B) => {
    // Round BEFORE the fit test: the stored geometry is what must not overlap.
    const pos = { x: r1(rawPos.x), y: r1(rawPos.y) }, w = r1(rawW), d = r1(rawD), rot = Math.round(rawRot * 1e4) / 1e4;
    const corners = rectCorners(pos, w, d, rot);
    if (!fits(corners)) return false;
    addRect(corners);
    const node = Math.hypot(pos.x - A.x, pos.y - A.y) <= Math.hypot(pos.x - B.x, pos.y - B.y) ? A : B;
    const k = sameNameIndex.get(edge.name).indexOf(edge.id);
    const num = 100 * (k + 1) + 2 * Math.round(s / 4) + (side === -1 ? 1 : 0);
    let floors = pickInt(row[6]);
    if (zone === "tokyo" && stationPos && Math.hypot(pos.x - stationPos.x, pos.y - stationPos.y) <= 200) floors = Math.round(floors * 1.5);
    out.push({
      id: `lot-${out.length + 1}`, type: row[7], kind: row[0], zone,
      name: `${num} ${edge.name}`, node: node.id,
      offset: { dx: r1(pos.x - node.x), dy: r1(node.y - pos.y) },
      pos, footprint: { w, d, rot }, floors,
    });
    return true;
  };

  for (const edge of roads) {
    if (edge.type === "highway" || edge.type === "ramp") continue;
    const A = nodeById.get(edge.from), B = nodeById.get(edge.to);
    if (!A || !B) continue;
    const len = Math.hypot(B.x - A.x, B.y - A.y);
    const ux = (B.x - A.x) / len, uy = (B.y - A.y) / len, nx = -uy, ny = ux;
    const rot = Math.atan2(uy, ux), half = (edge.widthM || 8) / 2;
    const cA = 4 + maxHalf(A.id), cB = 4 + maxHalf(B.id);
    for (const side of [1, -1]) {
      let s = cA;
      while (s < len - cB) {
        const midX = A.x + ux * s, midY = A.y + uy * s;
        // A map may say which district a point is in (the city map does); the
        // district map's own west/east split is the fallback.
        const zone = zoneOf ? zoneOf(midX, midY) : (midX < westEastSplitX ? "la" : "tokyo");
        const rows = ZONES[zone]?.[edge.type] || Object.values(ZONES[zone] ?? {})[0];
        if (!rows) { s += 10; continue; } // a zone with nothing built (park, natural land)
        let row = rows[rows.length - 1];
        for (let roll = rng(), i = 0; i < rows.length; i++) { if (roll < rows[i][1]) { row = rows[i]; break; } roll -= rows[i][1]; }
        if (zone === "la" && edge.type === "arterial" && bigCorners.some((c) => Math.hypot(midX - c.x, midY - c.y) <= 70)) row = MIDRISE;
        const w = pick(row[2]), d = pick(row[3]), b = row[4], g = pick(row[5]);
        if (s + w > len - cB) break;
        const off = half + b + d / 2;
        const pos = { x: A.x + ux * (s + w / 2) + side * nx * off, y: A.y + uy * (s + w / 2) + side * ny * off };
        if (!place(pos, w, d, rot, row, zone, edge, s, side, A, B)) { s += 2; continue; }
        // Tokyo flag lot: a second house behind the frontage lot.
        if (zone === "tokyo" && edge.type === "lane") {
          const rear = ZONES.tokyo.lane[0], d2 = pick(rear[3]), o2 = off + d / 2 + REAR_GAP + d2 / 2;
          const p2 = { x: A.x + ux * (s + w / 2) + side * nx * o2, y: A.y + uy * (s + w / 2) + side * ny * o2 };
          // The frontage house gives up the pole along its far end. It is narrowed after both lots are
          // placed, so every fit test, random draw and lot number is what it was before the pole.
          if (place(p2, w, d2, rot, rear, zone, edge, s, side, A, B) && w - FLAG_POLE >= 4) {
            const front = out[out.length - 2], nw = r1(w - FLAG_POLE), shift = (w - nw) / 2;
            // Not rounded: the narrowed rectangle stays exactly inside the one that was fit-tested.
            front.pos = { x: front.pos.x - ux * shift, y: front.pos.y - uy * shift };
            front.footprint = { ...front.footprint, w: nw };
            const n = nodeById.get(front.node);
            front.offset = { dx: r1(front.pos.x - n.x), dy: r1(n.y - front.pos.y) };
          }
        }
        s += w + g;
      }
    }
  }
  return { ...map, buildings: [...(map.buildings || []), ...out] };
}

export default fillLots;
