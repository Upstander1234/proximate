// doors.js: where each building's street door goes, so that every building on the map can be
// walked into from a street. Pure logic, no Babylon, so it can be checked in Node
// (src/scripts/verifyDoorAccess.mjs).
//
// The floor plans (./interiors.js) put the street door in the local +x wall. Lots along a street
// (./maps/fillLots.js) run their width along the street, so +x is a SIDE wall, and in a row of
// houses or shops that wall stands right against the neighbor: the door opened into the next
// building. For each building, in this order:
//   1. a +x door that a person can reach from the street stays as it is;
//   2. otherwise the building is turned a half turn (the footprint is the same rectangle, so
//      nothing else moves), if that puts the door where it can be reached;
//   3. otherwise a quarter turn (width and depth swap, the same rectangle again), but only when the
//      plan keeps its stair and every room can still be walked to;
//   (2 and 3 never for a plan with a vehicle door of its own, a station's bay or a hospital's
//   ambulance entrance, which has to keep facing where the map drew it;)
//   4. otherwise the building keeps its turn and its street door moves to another wall (the
//      street front, usually), at a place along that wall that keeps the stair clear and reaches
//      every room. This is the row house case: a quarter turn would leave it too narrow for a stair.
// Of the options that work, the one nearest the street wins. "Reachable" is a walk on open
// ground to the sidewalk, between buildings and round them, a person's width clear.

import { interiorLayout, WALL_T, STREET_DOOR_W } from "./interiors.js";
import { SIDEWALK_WIDTH_M } from "../../world/units.js";

export const SIDEWALK_W = SIDEWALK_WIDTH_M;
export const BODY = 0.3;            // [A] half a person's shoulder width plus a little: a 0.6 m slot is passable
export const DOOR_CLEAR = 1.2;      // [A] open ground kept in front of a door, its full width
const WALK_FROM = 0.7;              // m out from the wall where the walk to the street starts
const STEP = 0.25;                  // walk grid, m
const REACH = 60;                   // m: how far a straight walk from a door looks for a sidewalk
const GRID_REACH = 40;              // m: how far round the buildings a walk is searched before giving up

const HALF_PI = Math.PI / 2;

/** Corners of a footprint in map coordinates, the same as fillLots' rectCorners. */
function corners(pos, w, d, rot) {
  const c = Math.cos(rot), s = Math.sin(rot), hw = w / 2, hd = d / 2;
  return [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]].map(([x, y]) => [pos.x + x * c - y * s, pos.y + x * s + y * c]);
}

/** Map point of a building-local point (lx along the width, lz along the depth), as buildWorld's toW. */
export function localToMap(pos, rot, lx, lz) {
  const c = Math.cos(rot), s = Math.sin(rot);
  return { x: pos.x + lx * c - lz * s, y: pos.y + lx * s + lz * c };
}

const SIDE_INFO = {
  px: (X, Z) => ({ axis: "z", fixed: X, sign: 1, half: Z }),
  mx: (X, Z) => ({ axis: "z", fixed: -X, sign: -1, half: Z }),
  pz: (X, Z) => ({ axis: "x", fixed: Z, sign: 1, half: X }),
  mz: (X, Z) => ({ axis: "x", fixed: -Z, sign: -1, half: X }),
};
export const DOOR_SIDES = Object.keys(SIDE_INFO);

/** A local point `out` meters outside side `side` of an X by Z footprint, `at` along the wall. */
export function sidePoint(side, X, Z, at, out) {
  const F = SIDE_INFO[side](X, Z), n = F.fixed + F.sign * out;
  return F.axis === "z" ? { x: n, z: at } : { x: at, z: n };
}

/**
 * The city's obstacles to walking and its sidewalks, hashed for quick lookups. Buildings are
 * rectangles grown by BODY, so a free cell is somewhere a person's middle can be.
 */
export function walkWorld(map) {
  const CELL = 24;
  const rects = new Map(), byCell = new Map();
  const key = (i, j) => `${i},${j}`;
  for (const b of map.buildings ?? []) {
    if (b.type === "park" || !b.pos || !b.footprint) continue;
    const { w, d, rot = 0 } = b.footprint;
    const r = { id: b.id, pos: b.pos, c: Math.cos(rot), s: Math.sin(rot), X: w / 2, Z: d / 2, box: null };
    const cs = corners(b.pos, w, d, rot);
    const xs = cs.map((p) => p[0]), ys = cs.map((p) => p[1]);
    r.box = [Math.min(...xs) - BODY, Math.min(...ys) - BODY, Math.max(...xs) + BODY, Math.max(...ys) + BODY];
    rects.set(b.id, r);
    for (let i = Math.floor(r.box[0] / CELL); i <= Math.floor(r.box[2] / CELL); i++) {
      for (let j = Math.floor(r.box[1] / CELL); j <= Math.floor(r.box[3] / CELL); j++) {
        (byCell.get(key(i, j)) ?? byCell.set(key(i, j), []).get(key(i, j))).push(r);
      }
    }
  }
  const nodeById = new Map(map.nodes.map((n) => [n.id, n]));
  const roads = [], seen = new Set(), roadCell = new Map();
  for (const e of map.edges ?? []) {
    const k = e.from < e.to ? `${e.from}|${e.to}` : `${e.to}|${e.from}`;
    if (seen.has(k)) continue;
    seen.add(k);
    const a = nodeById.get(e.from), b = nodeById.get(e.to);
    if (!a || !b) continue;
    // Highways and ramps have no sidewalk to walk to.
    if (e.type === "highway" || e.type === "ramp") continue;
    const r = { a, b, reach: (e.widthM ?? 8) / 2 + SIDEWALK_W };
    roads.push(r);
    const pad = r.reach;
    for (let i = Math.floor((Math.min(a.x, b.x) - pad) / CELL); i <= Math.floor((Math.max(a.x, b.x) + pad) / CELL); i++) {
      for (let j = Math.floor((Math.min(a.y, b.y) - pad) / CELL); j <= Math.floor((Math.max(a.y, b.y) + pad) / CELL); j++) {
        (roadCell.get(key(i, j)) ?? roadCell.set(key(i, j), []).get(key(i, j))).push(r);
      }
    }
  }
  const inRect = (r, x, y, grow) => {
    const dx = x - r.pos.x, dy = y - r.pos.y;
    // Map to local: the inverse of localToMap.
    const lx = dx * r.c + dy * r.s, lz = -dx * r.s + dy * r.c;
    return Math.abs(lx) <= r.X + grow && Math.abs(lz) <= r.Z + grow;
  };
  /** The building whose grown rectangle holds (x, y), other than `skip`, or null. */
  function blockedBy(x, y, skip = null, grow = BODY) {
    for (const r of byCell.get(key(Math.floor(x / CELL), Math.floor(y / CELL))) ?? []) {
      if (r.id !== skip && inRect(r, x, y, grow)) return r;
    }
    return null;
  }
  const segDist = (x, y, a, b) => {
    const vx = b.x - a.x, vy = b.y - a.y, l2 = vx * vx + vy * vy;
    const t = l2 ? Math.max(0, Math.min(1, ((x - a.x) * vx + (y - a.y) * vy) / l2)) : 0;
    return Math.hypot(x - a.x - t * vx, y - a.y - t * vy);
  };
  /** True where (x, y) is on a street or its sidewalk. */
  function onStreet(x, y) {
    for (const r of roadCell.get(key(Math.floor(x / CELL), Math.floor(y / CELL))) ?? []) if (segDist(x, y, r.a, r.b) <= r.reach) return true;
    return false;
  }
  /**
   * Breadth-first walk on a STEP grid from p to a sidewalk round the buildings; meters or null. A cell
   * is looked at only when the walk reaches it, against the buildings and streets in its 4 m bucket.
   */
  function gridWalk(p) {
    const N = Math.ceil((2 * GRID_REACH) / STEP) + 1, x0 = p.x - GRID_REACH, y0 = p.y - GRID_REACH;
    const B = 4, NB = Math.ceil((2 * GRID_REACH) / B) + 1, bucketR = new Array(NB * NB), bucketS = new Array(NB * NB);
    const span = (lo, hi) => [Math.max(0, Math.floor((lo - x0) / B)), Math.min(NB - 1, Math.floor((hi - x0) / B))];
    const spanY = (lo, hi) => [Math.max(0, Math.floor((lo - y0) / B)), Math.min(NB - 1, Math.floor((hi - y0) / B))];
    const seenR = new Set(), seenS = new Set();
    for (let ci = Math.floor(x0 / CELL); ci <= Math.floor((x0 + 2 * GRID_REACH) / CELL); ci++) {
      for (let cj = Math.floor(y0 / CELL); cj <= Math.floor((y0 + 2 * GRID_REACH) / CELL); cj++) {
        for (const r of byCell.get(key(ci, cj)) ?? []) {
          if (seenR.has(r)) continue;
          seenR.add(r);
          const [i0, i1] = span(r.box[0], r.box[2]), [j0, j1] = spanY(r.box[1], r.box[3]);
          for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) (bucketR[j * NB + i] ??= []).push(r);
        }
        for (const r of roadCell.get(key(ci, cj)) ?? []) {
          if (seenS.has(r)) continue;
          seenS.add(r);
          const [i0, i1] = span(Math.min(r.a.x, r.b.x) - r.reach, Math.max(r.a.x, r.b.x) + r.reach);
          const [j0, j1] = spanY(Math.min(r.a.y, r.b.y) - r.reach, Math.max(r.a.y, r.b.y) + r.reach);
          for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
            // Only buckets the sidewalk band actually reaches.
            if (segDist(x0 + (i + 0.5) * B, y0 + (j + 0.5) * B, r.a, r.b) <= r.reach + B) (bucketS[j * NB + i] ??= []).push(r);
          }
        }
      }
    }
    const cell = new Uint8Array(N * N); // 0 not looked at, 1 open, 2 blocked, 3 sidewalk
    const look = (i, j) => {
      const x = x0 + i * STEP, y = y0 + j * STEP, b = Math.min(NB - 1, Math.floor((y - y0) / B)) * NB + Math.min(NB - 1, Math.floor((x - x0) / B));
      for (const r of bucketR[b] ?? []) if (inRect(r, x, y, BODY)) return 2;
      for (const r of bucketS[b] ?? []) if (segDist(x, y, r.a, r.b) <= r.reach) return 3;
      return 1;
    };
    const si = Math.round((p.x - x0) / STEP), sj = Math.round((p.y - y0) / STEP), start = sj * N + si;
    cell[start] = look(si, sj);
    if (cell[start] === 2) return null;
    if (cell[start] === 3) return 0;
    const dist = new Int32Array(N * N).fill(-1), q = new Int32Array(N * N);
    let head = 0, tail = 0;
    q[tail++] = start; dist[start] = 0;
    while (head < tail) {
      const c = q[head++], ci = c % N, cj = (c - ci) / N;
      for (let n = 0; n < 4; n++) {
        const ni = ci + (n === 0 ? 1 : n === 1 ? -1 : 0), nj = cj + (n === 2 ? 1 : n === 3 ? -1 : 0);
        if (ni < 0 || nj < 0 || ni >= N || nj >= N) continue;
        const k = nj * N + ni;
        if (dist[k] >= 0) continue;
        if (!cell[k]) cell[k] = look(ni, nj);
        if (cell[k] === 2) continue;
        dist[k] = dist[c] + 1;
        if (cell[k] === 3) return dist[k] * STEP;
        q[tail++] = k;
      }
    }
    return null;
  }
  /** The nearest sidewalk point of each street within `within` meters of (x, y), nearest first. */
  function streetsNear(x, y, within) {
    const out = [], seenR = new Set();
    const ci = Math.floor(x / CELL), cj = Math.floor(y / CELL), n = Math.ceil(within / CELL);
    for (let i = ci - n; i <= ci + n; i++) for (let j = cj - n; j <= cj + n; j++) {
      for (const r of roadCell.get(key(i, j)) ?? []) {
        if (seenR.has(r)) continue;
        seenR.add(r);
        const vx = r.b.x - r.a.x, vy = r.b.y - r.a.y, l2 = vx * vx + vy * vy;
        const t = l2 ? Math.max(0, Math.min(1, ((x - r.a.x) * vx + (y - r.a.y) * vy) / l2)) : 0;
        const px = r.a.x + t * vx, py = r.a.y + t * vy, dd = Math.hypot(x - px, y - py) || 1;
        if (dd - r.reach > within) continue;
        const k = Math.min(dd, r.reach - 0.05);
        out.push({ x: px + ((x - px) / dd) * k, y: py + ((y - py) / dd) * k, dist: Math.max(0, dd - r.reach) });
      }
    }
    return out.sort((a, b) => a.dist - b.dist);
  }
  return { rects, blockedBy, onStreet, streetsNear, gridWalk };
}

/**
 * The walk from map point p to a sidewalk: its length in meters, or null when there is none
 * within REACH. A straight line is tried first; a grid search round the buildings after that.
 */
export function walkToStreet(world, p, self, via = [], grid = true) {
  if (world.blockedBy(p.x, p.y, self)) return null;
  if (world.onStreet(p.x, p.y)) return 0;
  const clearLine = (a, b) => {
    const len = Math.hypot(b.x - a.x, b.y - a.y), n = Math.ceil(len / 0.2);
    for (let k = 1; k <= n; k++) {
      const t = k / n;
      if (world.blockedBy(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, null)) return false;
    }
    return true;
  };
  // Straight to a sidewalk, then by one turning point (round the building's own corners or
  // straight out from the door first), before the grid search.
  let best = Infinity;
  for (const t of world.streetsNear(p.x, p.y, REACH).slice(0, 4)) {
    const len = Math.hypot(t.x - p.x, t.y - p.y);
    if (len < best && clearLine(p, t)) best = len;
  }
  if (best < Infinity) return best;
  for (const w of via) {
    if (world.blockedBy(w.x, w.y, null) || !clearLine(p, w)) continue;
    const leg = Math.hypot(w.x - p.x, w.y - p.y);
    if (world.onStreet(w.x, w.y)) { best = Math.min(best, leg); continue; }
    for (const t of world.streetsNear(w.x, w.y, REACH).slice(0, 3)) {
      const len = leg + Math.hypot(t.x - w.x, t.y - w.y);
      if (len < best && clearLine(w, t)) best = len;
    }
  }
  if (best < Infinity) return best;
  if (!grid) return null;
  // Grid search (breadth first, 4 neighbors, so a step never cuts a corner) out to GRID_REACH:
  // the buildings around are drawn into the grid once, grown by BODY, and the sidewalks marked.
  return world.gridWalk(p);
}

/** The street door of a layout: its side and its center along the wall. */
export function streetDoor(layout) {
  return layout.streetDoor ?? { side: "px", at: 0 };
}

/**
 * Whether a door at (side, at) on a building at pos/rot with half sizes X, Z can be reached: the
 * ground in front of it (its width, DOOR_CLEAR out) is clear of every building, and from there a
 * walk leads to a sidewalk. Returns the walk's length, or null.
 */
export function doorWalk(world, id, pos, rot, X, Z, side, at, grid = true) {
  for (const out of [0.25, 0.6, DOOR_CLEAR]) {
    for (const t of [-0.4, 0, 0.4]) {
      const l = sidePoint(side, X, Z, at + t * STREET_DOOR_W, out), m = localToMap(pos, rot, l.x, l.z);
      if (world.blockedBy(m.x, m.y, id, 0.05)) return null;
    }
  }
  // The walk starts a step out from the door, where a person standing in it would be.
  const l = sidePoint(side, X, Z, at, WALK_FROM), m = localToMap(pos, rot, l.x, l.z);
  const via = [];
  for (const k of [2, 4, 8]) { const o = sidePoint(side, X, Z, at, k); via.push(localToMap(pos, rot, o.x, o.z)); }
  for (const [cx, cz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) via.push(localToMap(pos, rot, cx * (X + 0.7), cz * (Z + 0.7)));
  const w = walkToStreet(world, m, id, via, grid);
  return w === null ? null : w + WALK_FROM;
}

/**
 * How many rooms of a layout can be walked to from outside its street door, through the shell's
 * door gaps and the plan's own doors. A flood fill on a 0.25 m grid with a margin of open ground
 * round the footprint (verifyInteriorLayouts.mjs does a finer one on the plans themselves).
 */
const reachCache = new Map();
export function roomsReached(layout) {
  // A corridor block opens every room onto its corridor, so a door into the corridor's end or into
  // the middle of a room's outside wall reaches them all; no flood fill is needed for it.
  if (layout.plan === "corridorBlock") return corridorReached(layout);
  // The answer depends only on the plan, its size and its doors, and many lots share those.
  const sd = streetDoor(layout), ck = `${layout.plan}|${layout.X.toFixed(2)}|${layout.Z.toFixed(2)}|${sd.side}|${sd.at}`;
  if (!reachCache.has(ck)) reachCache.set(ck, floodRooms(layout));
  return reachCache.get(ck);
}
function floodRooms(layout) {
  const { X, Z, walls, rooms, shellDoors: D } = layout, CELL = 0.25, PAD = 1.0;
  const shell = [
    { axis: "z", fixed: X, a: -Z, b: Z, gaps: D.px }, { axis: "z", fixed: -X, a: -Z, b: Z, gaps: D.mx },
    { axis: "x", fixed: Z, a: -X, b: X, gaps: D.pz }, { axis: "x", fixed: -Z, a: -X, b: X, gaps: D.mz },
  ];
  const x0 = -X - PAD, z0 = -Z - PAD;
  const nx = Math.ceil((2 * X + 2 * PAD) / CELL) + 1, nz = Math.ceil((2 * Z + 2 * PAD) / CELL) + 1;
  const solid = new Uint8Array(nx * nz);
  const ix = (x) => Math.round((x - x0) / CELL), iz = (z) => Math.round((z - z0) / CELL);
  for (const w of [...walls, ...shell]) {
    const gaps = [...(w.gaps ?? [])].sort((a, b) => a[0] - b[0]);
    const spans = [];
    let s = w.a;
    for (const [g0, g1] of gaps) { if (g0 > s) spans.push([s, g0]); s = Math.max(s, g1); }
    if (w.b > s) spans.push([s, w.b]);
    for (const [s0, s1] of spans) {
      // Cells whose middle is within the wall's thickness (plus a hair) along the span.
      for (let i = ix(w.axis === "x" ? s0 : w.fixed - 0.2); i <= ix(w.axis === "x" ? s1 : w.fixed + 0.2); i++) {
        for (let j = iz(w.axis === "x" ? w.fixed - 0.2 : s0); j <= iz(w.axis === "x" ? w.fixed + 0.2 : s1); j++) {
          if (i < 0 || j < 0 || i >= nx || j >= nz) continue;
          const cx = x0 + i * CELL, cz = z0 + j * CELL;
          const along = w.axis === "x" ? cx : cz, across = w.axis === "x" ? cz : cx;
          if (along >= s0 - 0.02 && along <= s1 + 0.02 && Math.abs(across - w.fixed) <= WALL_T / 2 + CELL / 2) solid[j * nx + i] = 1;
        }
      }
    }
  }
  const out = sidePoint(sd(layout).side, X, Z, sd(layout).at, PAD * 0.6);
  const start = iz(out.z) * nx + ix(out.x);
  if (solid[start]) return 0;
  const seen = new Uint8Array(nx * nz), stack = new Int32Array(nx * nz);
  let top = 0;
  stack[top++] = start; seen[start] = 1;
  while (top) {
    const c = stack[--top], ci = c % nx;
    for (const k of [ci + 1 < nx ? c + 1 : -1, ci > 0 ? c - 1 : -1, c + nx < nx * nz ? c + nx : -1, c - nx >= 0 ? c - nx : -1]) {
      if (k < 0 || seen[k] || solid[k]) continue;
      seen[k] = 1; stack[top++] = k;
    }
  }
  let n = 0;
  for (const r of Object.values(rooms)) { const k = iz(r.z) * nx + ix(r.x); if (k >= 0 && k < nx * nz && seen[k]) n++; }
  return n;
}
const sd = (layout) => streetDoor(layout);

/** Rooms reached in a corridor block (./interiors.js corridorBlock): all, or none if the door meets a partition. */
function corridorReached(layout) {
  const { X, rooms } = layout, { side, at } = streetDoor(layout), n = Math.max(2, Math.floor((2 * X) / 9));
  const total = Object.keys(rooms).length;
  if (side === "px" || side === "mx") return Math.abs(at) + STREET_DOOR_W / 2 <= 1.2 - 0.1 ? total : 0;
  const step = (2 * X) / n;
  for (let i = 1; i < n; i++) if (Math.abs(at - (-X + i * step)) < STREET_DOOR_W / 2 + WALL_T / 2 + 0.1) return 0;
  return total;
}

/** Places for a street door along a wall, best first: room middles in a corridor block, else the middle out. */
function doorPlaces(layout, side, half) {
  const edge = half - STREET_DOOR_W / 2 - 0.4;
  if (edge < 0) return [];
  if (layout.plan === "corridorBlock" && (side === "pz" || side === "mz")) {
    const n = Math.max(2, Math.floor((2 * layout.X) / 9)), step = (2 * layout.X) / n;
    const mids = [];
    for (let i = 0; i < n; i++) mids.push(-layout.X + (i + 0.5) * step);
    return mids.filter((m) => Math.abs(m) <= edge).sort((a, b) => Math.abs(a) - Math.abs(b));
  }
  const ats = [0];
  for (let a = 0.75; a <= edge; a += 0.75) ats.push(a, -a);
  return ats;
}

/** The plan name a map building gets, the way buildWorld asks for it. */
const planType = (b) => b.interior ?? b.kind ?? b.type;

/**
 * Where every building's street door goes. Returns a Map from building id to
 * { footprint, door: { side, at }, turn, walk } for the buildings that change (turn is the number
 * of quarter turns, 0 to 3; walk the meters to the sidewalk), plus `unreached`, the ids of any
 * building no option could open to a street (it keeps its door).
 */
/**
 * Where one building's street door goes: null when the plan's own +x door can be reached and stays,
 * else { footprint, door: { side, at }, turn, walk } (turn is the number of quarter turns, 0 to 3,
 * walk the meters to the sidewalk), or { unreached: true } when no option opens it to a street.
 * Each building is planned on its own (other buildings' doors never matter), so buildings can be
 * planned in any order, or only as they are needed.
 */
export function planDoor(b, world) {
  const { w, d, rot = 0 } = b.footprint, floors = b.floors ?? 1, type = planType(b);
  const base = interiorLayout(type, { w, d, rot }, floors);
  if (base.ownDoor) return { footprint: b.footprint, door: base.streetDoor, turn: 0 }; // the plan says where its door goes
  const hadStair = !!base.stair;
  // A walk-up's plan is built round its stair and its street door is always mid +x (walkUpPlan.js),
  // so its door cannot move to another wall: only the whole building turns, and only while the
  // turned footprint still holds a walk-up.
  const walkUp = !!base.walkUp;
  // A plan that moves its door must reach as many rooms as it did (a few small shop plans
  // already miss one; this pass does not make any plan worse).
  let baseRooms = null;
  const roomsOk = (L) => roomsReached(L) >= (baseRooms ??= roomsReached(base));
  // The options, in the order above. `fits` checks the plan once the door is known to be reachable.
  // A plan with a vehicle door of its own (a station's bay, a hospital's ambulance entrance) is
  // never turned: that door has to keep facing where the map drew it. Only its street door moves.
  const vehicleDoor = Object.entries(base.shellDoors).some(([s, g]) => (s === "px" ? g.length > 1 : g.length > 0));
  const turns = (vehicleDoor ? [] : [2, 1, 3]).map((turn) => {
    const quarter = turn % 2 === 1;
    const fp = quarter ? { w: d, d: w, rot: rot + turn * HALF_PI } : { w, d, rot: rot + Math.PI };
    return { footprint: fp, door: { side: "px", at: 0 }, turn, fits: () => {
      if (!quarter) return true;
      const L = interiorLayout(type, fp, floors);
      if (walkUp) return !!L.walkUp;
      return !(hadStair && !L.stair) && roomsOk(L);
    } };
  });
  const moved = [];
  for (const side of walkUp ? [] : ["pz", "mz", "mx"]) {
    for (const at of doorPlaces(base, side, side === "mx" ? d / 2 : w / 2)) {
      moved.push({ footprint: { w, d, rot }, door: { side, at }, turn: 0, fits: () => {
        const L = interiorLayout(type, { w, d, rot }, floors, { side, at });
        return !(hadStair && !L.stair) && roomsOk(L);
      } });
    }
  }
  const walkOf = (fp, door, grid) => doorWalk(world, b.id, b.pos, fp.rot, fp.w / 2, fp.d / 2, door.side, door.at, grid);
  // First by straight walks alone (cheap); the grid search only when none of those works.
  for (const grid of [false, true]) {
    if (walkOf({ w, d, rot }, { side: "px", at: 0 }, grid) !== null) return null;
    const found = [];
    for (const c of turns) { const walk = walkOf(c.footprint, c.door, grid); if (walk !== null && c.fits()) found.push({ ...c, walk }); }
    // A moved door only where no turn works: the first place along each wall that works.
    if (!found.length) {
      for (const side of ["pz", "mz", "mx"]) {
        for (const c of moved) {
          if (c.door.side !== side) continue;
          const walk = walkOf(c.footprint, c.door, grid);
          if (walk !== null && c.fits()) { found.push({ ...c, walk }); break; }
        }
      }
    }
    if (found.length) {
      found.sort((p, q) => p.walk - q.walk);
      const { fits: _f, ...change } = found[0];
      return change;
    }
  }
  return { unreached: true };
}

/** planDoor for every building on the map: { changes, unreached, kept }. */
export function planDoors(map, world = walkWorld(map)) {
  const changes = new Map(), unreached = [];
  let kept = 0;
  for (const b of map.buildings ?? []) {
    if (b.type === "park" || !b.pos || !b.footprint) continue;
    const p = planDoor(b, world);
    if (!p) kept++;
    else if (p.unreached) unreached.push(b.id);
    else changes.set(b.id, p);
  }
  return { changes, unreached, kept };
}
