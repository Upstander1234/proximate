// railLogic.js: the trains and level crossings of a drawn map. Pure logic, no Babylon: positions
// are map coordinates (x east, y north; Babylon z = map y) and every answer is a function of
// simulation time, so nothing drifts and a skipped frame changes nothing.
//
// Each line of map.rail (../world/maps/skeleton.js) becomes a path (its corners rounded to a curve a
// train can take) and a timetable. The commuter line is double track and trains keep right; the
// branch is one train going back and forth on a single track, and the freight line runs one train
// at a time, so two trains can never meet head on.
//
// A crossing knows every coming train's arrival from the timetable, as a constant-warning-time
// circuit does. Lights and bell first, then the arms, which are down well before the train.
import { mulberry32 } from "../../mapGraph.js";

export const GAUGE = 1.435;       // m [A] standard gauge
export const TRACK_OFFSET = 2;    // m: half the 4 m (13 ft) between the centers of a double track [A]
export const CAR_W = 3;           // m [A]
const CURVE_R = 120;              // m: a tight yard-lead curve [A: about 15 degrees]
const SHED = 32;                  // m: the building a line ends in, longer than one car
const BRANCH_START = 12;          // m: the branch stops short of the commuter line's platform
const FREIGHT_TRIM = 15;          // m: the freight line ends short of the terminal's platform

// Crossings. Federal minimum warning is 20 s (49 CFR 234.225); arms start at least 3 s after the
// lights and lie flat at least 5 s before the train (234.223). Here the arms are down 22 s before.
export const WARN_S = 36, ARM_DELAY_S = 3.5, ARM_DOWN_S = 10, ARM_UP_S = 8;
const CLEAR_S = 1.5;              // s from the last car clearing to the arms rising; no anchor
const REOPEN_S = 30;              // s: the arms stay down between two trains closer than this [G]
const LOOKAHEAD_S = WARN_S + REOPEN_S;
const LINE_BEFORE_GATE = 2.4;     // m [A: MUTCD 8B.28, stop line about 8 ft short of the gate]
const GATE_FROM_TRACK = 3.8;      // m [A: MUTCD 8D, at least 12 ft from the nearest track's center]
export const ARM_BREAK_S = 90;    // s an arm driven through stays broken; no anchor

// Lengths over couplers, m [A: published dimensions of the class of car].
export const CAR_LEN = {
  loco: 17.7, coach: 25.9, cab: 25.9, railcar: 25.9,                // F59-class diesel, bilevel coaches, a diesel railcar
  freightLoco: 22.3, box: 17, tank: 18, hopper: 18.3, well: 21.6,   // SD70 class, 50 ft boxcar, 30,000 gal tank, covered hopper, 53 ft well
};
// Speeds: 60 mph main line, 40 mph on the branch between close crossings, 25 mph freight. [A]
const KIND = {
  commuter: { v: 26.8, a: 0.7, b: 0.8, dwell: 35 },
  branch: { v: 17.9, a: 0.9, b: 0.9, dwell: 30 },
  freight: { v: 11.2, a: 0.12, b: 0.2, dwell: 0 },
};
/** Minutes between trains one way (for the branch, minutes the train waits at each end). [G] */
export function headwayMin(kind, hour) {
  const h = ((hour % 24) + 24) % 24;
  const rush = (h >= 6 && h < 9.5) || (h >= 15.5 && h < 19), night = h >= 22 || h < 5;
  if (kind === "freight") return night ? 28 : rush ? 45 : 22; // kept off the crossings at rush hour
  if (kind === "branch") return night ? 18 : rush ? 1.5 : h >= 19 ? 6 : 3.5;
  return night ? 45 : rush ? 7 : h >= 19 ? 20 : 12;
}

/** A polyline with rounded corners: { pts: [{ x, y, s }], len, at(s) }; at() runs on straight past either end. */
export function railPath(line, { from = 0, to = 0 } = {}) {
  const raw = [line[0]];
  for (let i = 1; i < line.length - 1; i++) {
    const [px, py] = line[i], [ax, ay] = unit(line[i - 1], line[i]), [bx, by] = unit(line[i], line[i + 1]);
    const turn = Math.atan2(ax * by - ay * bx, ax * bx + ay * by), cut = CURVE_R * Math.tan(Math.abs(turn) / 2);
    if (Math.abs(turn) < 1e-3) { raw.push(line[i]); continue; }
    const sx = px - ax * cut, sy = py - ay * cut, side = Math.sign(turn); // the center is on the side it turns to
    const cx = sx - ay * CURVE_R * side, cy = sy + ax * CURVE_R * side, n = Math.ceil(Math.abs(turn) / (Math.PI / 60));
    for (let k = 0; k <= n; k++) {
      const a = (turn * k) / n, c = Math.cos(a), s = Math.sin(a), vx = sx - cx, vy = sy - cy;
      raw.push([cx + vx * c - vy * s, cy + vx * s + vy * c]);
    }
  }
  raw.push(line[line.length - 1]);
  if (from) { const [ux, uy] = unit(raw[0], raw[1]); raw[0] = [raw[0][0] + ux * from, raw[0][1] + uy * from]; }
  if (to) { const n = raw.length, [ux, uy] = unit(raw[n - 2], raw[n - 1]); raw[n - 1] = [raw[n - 1][0] - ux * to, raw[n - 1][1] - uy * to]; }
  const pts = [];
  for (const [x, y] of raw) { const q = pts[pts.length - 1]; pts.push({ x, y, s: q ? q.s + Math.hypot(x - q.x, y - q.y) : 0 }); }
  const at = (s) => {
    let lo = 0, hi = pts.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (pts[m].s <= s) lo = m; else hi = m; }
    const a = pts[lo], b = pts[hi], L = b.s - a.s, ux = (b.x - a.x) / L, uy = (b.y - a.y) / L, d = s - a.s;
    return { x: a.x + ux * d, y: a.y + uy * d, ux, uy };
  };
  return { pts, len: pts[pts.length - 1].s, at };
}
function unit(a, b) { const L = Math.hypot(b[0] - a[0], b[1] - a[1]); return [(b[0] - a[0]) / L, (b[1] - a[1]) / L]; }

/** Arc length of the point of a path nearest (x, y). */
function project(path, x, y) {
  let best = 0, bd = Infinity;
  for (let i = 1; i < path.pts.length; i++) {
    const a = path.pts[i - 1], b = path.pts[i], L = b.s - a.s, ux = (b.x - a.x) / L, uy = (b.y - a.y) / L;
    const t = Math.max(0, Math.min(L, (x - a.x) * ux + (y - a.y) * uy)), d = Math.hypot(a.x + ux * t - x, a.y + uy * t - y);
    if (d < bd) { bd = d; best = a.s + t; }
  }
  return best;
}

const ROAD_W = { highway: 24, arterial: 22, local: 11, lane: 5.5, shoppingStreet: 8 };

/**
 * The fixed layout, shared by the timetable, the traffic and what is drawn:
 * { lines: [{ id, kind, path, double, offsets, sheds, platforms, crossings }], crossings: [...] }.
 * A crossing: x, y (road center on track center), half (half the roadway), rx, ry (unit vector along
 * the road, from its edge's `from` end), s (along its line), foul (m either side of center where a
 * vehicle would be hit), gate and stop (m from center to the arm and to the stop line), and
 * from / d (which node, and how far from it, for traffic).
 */
const layouts = new WeakMap();
export function railLayout(map) {
  if (!map?.rail) return null;
  if (layouts.has(map)) return layouts.get(map);
  const byId = new Map(map.nodes.map((n) => [n.id, n])), edges = new Map(map.edges.map((e) => [e.id, e]));
  const lines = map.rail.lines.map((l) => {
    const kind = l.kind === "freight" ? "freight" : /branch/i.test(l.id) ? "branch" : "commuter";
    const double = kind === "commuter";
    const path = railPath(l.line, { from: kind === "branch" ? BRANCH_START : 0, to: kind === "freight" ? FREIGHT_TRIM : 0 });
    // A line that runs off the map ends in a building its trains come out of; the branch turns back at its last stop.
    return { id: l.id, name: l.name, kind, path, double, offsets: double ? [-TRACK_OFFSET, TRACK_OFFSET] : [0], sheds: kind === "branch" ? 0 : SHED, crossings: [], platforms: [], raw: l };
  });
  const crossings = map.rail.crossings.map((c, i) => {
    const line = lines.find((l) => l.id === c.rail), e = edges.get(c.edge), a = byId.get(e.from), b = byId.get(e.to);
    const L = Math.hypot(b.x - a.x, b.y - a.y), off = line.offsets[line.offsets.length - 1];
    const gate = off + GATE_FROM_TRACK;
    const out = { i, x: c.x, y: c.y, line: line.id, road: c.road, half: (e.widthM ?? ROAD_W[e.type] ?? 11) / 2, rx: (b.x - a.x) / L, ry: (b.y - a.y) / L,
      s: project(line.path, c.x, c.y), foul: off + CAR_W / 2 + 1, gate, stop: gate + LINE_BEFORE_GATE, from: a.id, to: b.id, d: Math.hypot(c.x - a.x, c.y - a.y) };
    line.crossings.push(out);
    return out;
  });
  for (const l of lines) for (const st of l.raw.stations) {
    const len = trainLength(l.kind) + 2, s = fitPlatform(l, project(l.path, ...st.at), len);
    l.platforms.push({ name: st.name, s, len, at: st.at });
  }
  const out = { lines, crossings };
  layouts.set(map, out);
  return out;
}
/** The place nearest `s` where a platform `len` long has no road running through it. */
function fitPlatform(line, s, len) {
  const free = (m) => m - len / 2 > 0 && line.crossings.every((c) => Math.abs(c.s - m) > len / 2 + c.half + 3.5); // past the sidewalk
  for (let d = 0; d <= 90; d++) for (const m of [s + d, s - d]) if (free(m)) return m;
  return s;
}

/** Cars in order from the +s end; `flip` faces a car's front toward -s. */
function consist(kind, dir = 1, pick = 0) {
  // Push-pull: the locomotive stays at the east end and the cab car leads going west.
  if (kind === "commuter") return ["loco", "coach", "coach", "coach", "cab"].map((k) => ({ kind: k, flip: k === "cab" }));
  if (kind === "branch") return [{ kind: "railcar", flip: false }, { kind: "railcar", flip: true }];
  const rnd = mulberry32(pick * 7919 + 13), cars = [{ kind: "freightLoco", flip: false }, { kind: "freightLoco", flip: true }];
  // Cars of a kind come in blocks, as they are switched. [G]
  while (cars.length < 20) { const k = ["box", "tank", "hopper", "well"][Math.floor(rnd() * 4)]; for (let n = 2 + Math.floor(rnd() * 4); n > 0 && cars.length < 20; n--) cars.push({ kind: k, flip: false }); }
  return dir > 0 ? cars : cars.reverse().map((c) => ({ ...c, flip: !c.flip }));
}
const lengthOf = (cars) => cars.reduce((n, c) => n + CAR_LEN[c.kind], 0);
const trainLength = (kind) => lengthOf(consist(kind));

/** Travel from rest to rest over D m: { T, x(t), t(x), v(t) }. */
function hop(D, { v: vmax, a, b }) {
  const v = Math.min(vmax, Math.sqrt((2 * D * a * b) / (a + b))), ta = v / a, tb = v / b, da = (v * ta) / 2, db = (v * tb) / 2, tc = Math.max(0, (D - da - db) / v), T = ta + tc + tb;
  return {
    T, D,
    x: (t) => (t <= 0 ? 0 : t >= T ? D : t < ta ? (a * t * t) / 2 : t < ta + tc ? da + v * (t - ta) : D - (b * (T - t) ** 2) / 2),
    v: (t) => (t <= 0 || t >= T ? 0 : t < ta ? a * t : t < ta + tc ? v : b * (T - t)),
    t: (x) => (x <= 0 ? 0 : x >= D ? T : x < da ? Math.sqrt((2 * x) / a) : x < D - db ? ta + (x - da) / v : T - Math.sqrt((2 * (D - x)) / b)),
  };
}

/**
 * One way of running a line: which stops, how long, and when each crossing is occupied, all
 * relative to its departure. The train's place is that of its leading end, along the line.
 */
function makeRun(line, dir, pick = 0) {
  const cars = consist(line.kind, dir, pick), len = lengthOf(cars), k = KIND[line.kind], L = line.path.len;
  const stops = [...line.platforms].sort((p, q) => dir * (p.s - q.s)).map((p) => p.s + (dir * len) / 2);
  let places;
  if (line.kind === "branch") {
    // Turns back at both ends of what it serves: by the commuter platform, and at the last station.
    places = dir > 0 ? [len, ...stops] : [...stops, 0];
  } else {
    // Out of one building (nose at the door) and into the other (tail through it).
    const inA = SHED - 1, out = L - SHED + 1 + len;
    places = dir > 0 ? [inA, ...stops, out] : [L - inA, ...stops, L - out];
  }
  const legs = [];
  let t = 0;
  for (let i = 1; i < places.length; i++) {
    const h = hop(Math.abs(places[i] - places[i - 1]), k);
    legs.push({ t0: t, from: places[i - 1], h });
    t += h.T + (i < places.length - 1 ? k.dwell : 0);
  }
  const dur = t;
  const legAt = (u) => { let l = legs[0]; for (const g of legs) if (u >= g.t0) l = g; return l; };
  const head = (u) => { const g = legAt(u); return g.from + dir * g.h.x(u - g.t0); };
  const speed = (u) => { const g = legAt(u); return g.h.v(u - g.t0); };
  /** When the leading end first reaches s, seconds after departure (Infinity if it never does). */
  const timeAt = (s) => {
    if (dir * (s - legs[0].from) <= 0) return 0;
    for (const g of legs) { const d = dir * (s - g.from); if (d <= g.h.D + 1e-9) return g.t0 + g.h.t(d); }
    return Infinity;
  };
  const occ = new Map();
  for (const c of line.crossings) {
    const reach = c.half + 1, tIn = timeAt(c.s - dir * reach), tOut = timeAt(c.s + dir * (reach + len));
    if (tIn < Infinity && dir * (c.s + dir * reach - (places[0] - dir * len)) > 0) occ.set(c.i, [tIn, Math.min(tOut, dur)]);
  }
  return { dir, cars, len, dur, head, speed, occ };
}

/**
 * createRail(map, { hour, seed }) -> null for a map without rail, else
 * { lines, crossings, trains(t), carsOf(train), crossing(i, t), closed(i, t), blockers(...) }. t: simulation seconds; hour: clock at t = 0.
 */
export function createRail(map, { hour = 12, seed = 1 } = {}) {
  const layout = railLayout(map);
  if (!layout) return null;
  const rnd = mulberry32(seed + 4099), t0 = hour * 3600;
  let nextId = 1;
  // One timetable per direction of a double track, one for each single track.
  const tables = layout.lines.flatMap((line) => {
    const runs = [1, -1].map((dir) => (line.kind === "freight" ? [0, 1, 2] : [0]).map((p) => makeRun(line, dir, p)));
    const make = (dirs) => {
      const longest = Math.max(...dirs.flatMap((d) => runs[d > 0 ? 0 : 1]).map((r) => r.dur));
      const first = headwayMin(line.kind, hour) * 60;
      // Started far enough back that the line is already busy at t = 0, at a random point of its cycle.
      return { line, dirs, runs, longest, next: -longest - first * (1 + rnd()), list: [], n: Math.floor(rnd() * 2) };
    };
    return line.double ? [make([1]), make([-1])] : [make([1, -1])];
  });
  const headwayS = (table, dep) => headwayMin(table.line.kind, (t0 + dep) / 3600) * 60;
  function fill(table, t) {
    while (table.next < t + LOOKAHEAD_S + 1) {
      const dir = table.dirs[table.n % table.dirs.length], opts = table.runs[dir > 0 ? 0 : 1], run = opts[table.n % opts.length], dep = table.next;
      table.n++;
      const wait = headwayS(table, dep) * (0.85 + 0.3 * rnd());
      // The branch train waits at its end; a freight leaves only once the last one is off the line.
      table.next = dep + (table.line.kind === "branch" ? run.dur + wait : table.line.kind === "freight" ? Math.max(wait, run.dur + 120) : wait);
      table.list.push({ id: nextId++, line: table.line, run, dep, until: table.line.kind === "branch" ? table.next : dep + run.dur });
    }
    // Forgotten once long gone (t may be asked a little out of order within a frame).
    while (table.list.length && table.list[0].until < t - 60) table.list.shift();
    return table.list;
  }
  const byLine = new Map(layout.lines.map((l) => [l.id, tables.filter((q) => q.line === l)]));

  /** Every train running at t: { id, line, dir, s (its leading end), v, len, run }. */
  function trains(t) {
    const out = [];
    for (const table of tables) for (const q of fill(table, t)) {
      if (t < q.dep || t >= q.until) continue;
      out.push({ id: q.id, line: q.line, dir: q.run.dir, s: q.run.head(t - q.dep), v: q.run.speed(t - q.dep), len: q.run.len, run: q.run });
    }
    return out;
  }
  /**
   * A train's cars: { kind, x, y, ux, uy (where its front faces), s, len, hidden (inside a line's end building) }.
   * A car sits on its two trucks, so it cuts a curve as a real one does.
   */
  function carsOf(train) {
    const { line, dir, run } = train, L = line.path.len, off = line.double ? dir * TRACK_OFFSET : 0;
    let end = dir > 0 ? train.s : train.s + train.len; // the +s end of the train
    return run.cars.map((c) => {
      const len = CAR_LEN[c.kind], s = end - len / 2, h = len * 0.35;
      end -= len;
      const a = line.path.at(s - h), b = line.path.at(s + h), M = Math.hypot(b.x - a.x, b.y - a.y), ux = (b.x - a.x) / M, uy = (b.y - a.y) / M, f = c.flip ? -1 : 1;
      const hidden = line.sheds > 0 && (s + len / 2 <= line.sheds || s - len / 2 >= L - line.sheds);
      return { kind: c.kind, flip: c.flip, len, s, x: (a.x + b.x) / 2 + uy * off, y: (a.y + b.y) / 2 - ux * off, ux: ux * f, uy: uy * f, hidden };
    });
  }

  /** The warning now or next at a crossing: [from, clear], trains close together joined; null if none is near. */
  function warning(i, t) {
    const c = layout.crossings[i], spans = [];
    for (const table of byLine.get(c.line)) for (const q of fill(table, t)) {
      const o = q.run.occ.get(i);
      if (!o) continue;
      const from = q.dep + o[0] - WARN_S, to = q.dep + o[1] + CLEAR_S;
      if (to > t - REOPEN_S - 10 && from < t + REOPEN_S) spans.push([from, to]);
    }
    spans.sort((p, q) => p[0] - q[0]);
    let cur = null;
    for (const p of spans) {
      if (cur && p[0] - cur[1] < REOPEN_S) cur[1] = Math.max(cur[1], p[1]);
      else { if (cur && t < cur[1] + ARM_UP_S) break; cur = [...p]; }
    }
    return cur;
  }
  /** { flashing, arm: 0 up to 1 down, closed (vehicles must not enter) } */
  function crossing(i, t) {
    const w = warning(i, t);
    if (!w || t < w[0] || t >= w[1] + ARM_UP_S) return { flashing: false, arm: 0, closed: false };
    const down = Math.max(0, Math.min(1, (t - w[0] - ARM_DELAY_S) / ARM_DOWN_S)), up = Math.max(0, (t - w[1]) / ARM_UP_S);
    return { flashing: true, arm: Math.max(0, down - up), closed: true };
  }
  const closed = (i, t) => crossing(i, t).closed;

  /**
   * What the partner at the wheel should treat as parked across the road (../vehicle/autoDriver.js
   * takes a list of cars): the closed arms ahead, over the whole width so nobody pulls out round
   * them. Nothing for a crossing it is already on or too close to stop short of.
   */
  function blockers(x, y, hx, hy, v, t) {
    const out = [];
    for (const c of layout.crossings) {
      if (Math.abs(c.x - x) > 90 || Math.abs(c.y - y) > 90) continue;
      const along = (c.x - x) * c.rx + (c.y - y) * c.ry, across = Math.abs((c.x - x) * c.ry - (c.y - y) * c.rx);
      const side = Math.sign(along), room = Math.abs(along) - c.gate - 4; // nose to arm
      if (across > c.half + 3 || (hx * c.rx + hy * c.ry) * side < 0.5 || room < (v * v) / 8 || !closed(c.i, t)) continue;
      const gx = c.x - side * c.rx * c.gate, gy = c.y - side * c.ry * c.gate;
      for (let o = -c.half; o <= c.half; o += 2) out.push({ x: gx + c.ry * o, y: gy - c.rx * o, v: 0, rail: true });
    }
    return out;
  }

  return { lines: layout.lines, crossings: layout.crossings, trains, carsOf, crossing, closed, blockers };
}

/** The two masts of a crossing, each on the right of the traffic it stops: { x, y, dx, dy (the way that traffic goes), rx, ry (toward its right) }. */
export const MAST_FROM_ROAD = 1.3; // m [A: MUTCD 8D, at least 4 ft 3 in from the curb]
export function mastsOf(c) {
  return [1, -1].map((side) => {
    const dx = c.rx * side, dy = c.ry * side, rx = dy, ry = -dx, o = c.half + MAST_FROM_ROAD;
    return { x: c.x - dx * c.gate + rx * o, y: c.y - dy * c.gate + ry * o, dx, dy, rx, ry };
  });
}
/** From the mast to just short of the road's center line, so the two arms do not meet. */
export const armLength = (c) => c.half + MAST_FROM_ROAD - 0.3;

/**
 * Has the truck gone into this mast's arm? truck: { x, y, hx, hy (unit heading), hl, hw (half length
 * and width) }; arm: 0 up to 1 down. Raised past about 45 degrees it clears a vehicle's roof only near
 * its tip, so it counts as in the way from half down.
 */
export function armStruck(c, m, arm, truck) {
  if (arm < 0.5 || !truck || Math.abs(c.x - truck.x) > 40 || Math.abs(c.y - truck.y) > 40) return false;
  for (let o = 0.4, n = armLength(c); o <= n; o += 0.5) {
    const dx = m.x - m.rx * o - truck.x, dy = m.y - m.ry * o - truck.y;
    if (Math.abs(dx * truck.hx + dy * truck.hy) < truck.hl && Math.abs(dx * truck.hy - dy * truck.hx) < truck.hw) return true;
  }
  return false;
}
