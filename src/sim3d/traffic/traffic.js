// traffic.js: civilian cars on a drawn map. Pure logic, no Babylon: positions are
// map coordinates (x east, y north; Babylon z = map y). Each car is one driver
// (driver.js) on a trip to a destination node; at arrival it picks a new one.
//
// Geometry: a trip is a polyline in the driver's lane (right-hand traffic), edges
// trimmed at each junction's pad and joined by a quadratic turn curve. A car's
// state is its arc position s on that polyline and its speed.
// Longitudinal control: IDM on the nearest obstacle ahead, which is the closest
// of (a car or the ambulance in the same lane ahead, a red/yellow signal stop line,
// an unserved stop sign). Perception is delayed by the driver's reaction time and
// blanked during lapses. Lateral: lane wander with the driver's SDLP.
// Siren: loudness integrates into notice; once noticed, the drawn reaction
// (pull right / freeze / oblivious) applies until the ambulance has passed.
import { drawDriver, driverParams, idmAccel, drawSirenReaction, accumulateNotice, NOTICE_THRESHOLD } from "./driver.js";
import { signalState, approachGroup } from "../world/buildWorld.js";
import { PARK_W, parkingOn, travelWidth } from "../world/streetRules.js";
import { MPH } from "../../world/units.js";
import { railLayout } from "../rail/railLogic.js";
import { ambientConditions } from "../world/ambientConditions.js";

const DEFAULT_WIDTH = { highway: 22, freeway: 22, ramp: 7, arterial: 14, shoppingStreet: 8, lane: 5, local: 9, alley: 5 };
const DEFAULT_LANES = { highway: 6, freeway: 6, arterial: 4, local: 2, lane: 2, alley: 1, ramp: 1, shoppingStreet: 2 };
const CAR_LEN = 4.6; // m, mid-size sedan [A]
const STOP_WAIT_S = 1.5; // full stop at a stop sign before going; no anchor
const SIREN_RANGE_M = 250; // audible range for noticing inside a closed car; no anchor
const PULL_OFFSET_M = 2.2; // how far toward the curb a yielding car moves; no anchor

export function buildRoadGraph(map) {
  const nodeById = new Map(map.nodes.map((n) => [n.id, n]));
  const out = new Map();
  const touching = new Map();
  for (const e of map.edges) {
    const a = nodeById.get(e.from), b = nodeById.get(e.to);
    if (!a || !b) continue;
    const width = e.widthM ?? DEFAULT_WIDTH[e.type] ?? 8, lanes = e.lanes ?? DEFAULT_LANES[e.type] ?? 2;
    const rec = { e, a, b, width, lanes, len: Math.hypot(b.x - a.x, b.y - a.y), speed: (e.speedMph ?? 25) * MPH };
    (out.get(a.id) ?? out.set(a.id, []).get(a.id)).push(rec);
    for (const n of [a, b]) (touching.get(n.id) ?? touching.set(n.id, new Set()).get(n.id)).add(width);
  }
  const radius = (id) => ((touching.get(id)?.size ?? 0) && (out.get(id)?.length ?? 0) >= 2 ? Math.max(...touching.get(id)) / 2 + 1 : 0);
  return { nodeById, out, radius };
}

/** Dijkstra by travel time, never over an edge id in `closed`. Returns a list of edge records, or null. */
export function route(g, fromId, toId, closed = null) {
  const dist = new Map([[fromId, 0]]), prev = new Map(), done = new Set();
  while (true) {
    let u = null, du = Infinity;
    for (const [k, d] of dist) if (!done.has(k) && d < du) { u = k; du = d; }
    if (u === null) return null;
    if (u === toId) break;
    done.add(u);
    for (const r of g.out.get(u) ?? []) {
      if (closed?.has(r.e.id)) continue;
      const d = du + r.len / r.speed;
      if (d < (dist.get(r.b.id) ?? Infinity)) { dist.set(r.b.id, d); prev.set(r.b.id, r); }
    }
  }
  const path = [];
  for (let n = toId; n !== fromId; n = prev.get(n).a.id) path.unshift(prev.get(n));
  return path;
}

const laneOffset = (r, lane) => {
  // Where cars park at the curb, the moving lanes share what is left.
  const per = Math.max(1, Math.floor(r.lanes / 2)), w = travelWidth(r.e.type, r.width, r.lanes, r.e.bridge) / Math.max(1, r.lanes);
  return r.lanes === 1 ? 0 : w * (Math.min(lane, per - 1) + 0.5);
};

/**
 * Lane polyline of a route. Returns { pts:[{x,y,s}], len, controls:[{s,node,from,kind}] }.
 * `controls` are the stop lines at controlled junctions along the trip.
 */
export function tripPolyline(g, path, lane) {
  const pts = [];
  const edgeStart = [];
  const controls = [];
  const push = (x, y) => {
    const last = pts[pts.length - 1];
    const s = last ? last.s + Math.hypot(x - last.x, y - last.y) : 0;
    if (last && s - last.s < 1e-3) return;
    pts.push({ x, y, s });
  };
  // Lane per edge: the inner lane before a left turn, the outer before a right,
  // otherwise the driver's own lane. (On two-lane roads both are the one lane.)
  const dirs = path.map((r) => [(r.b.x - r.a.x) / r.len, (r.b.y - r.a.y) / r.len]);
  const ends = path.map((r, i) => {
    const ux = dirs[i][0], uy = dirs[i][1], nx = uy, ny = -ux;
    const nd = dirs[i + 1];
    const cr = nd ? ux * nd[1] - uy * nd[0] : 0;
    const off = laneOffset(r, cr > 0.3 ? 0 : cr < -0.3 ? 9 : lane);
    const r0 = g.radius(r.a.id), r1 = g.radius(r.b.id);
    return {
      r, ux, uy,
      p0: { x: r.a.x + ux * r0 + nx * off, y: r.a.y + uy * r0 + ny * off },
      p1: { x: r.b.x - ux * r1 + nx * off, y: r.b.y - uy * r1 + ny * off },
    };
  });
  ends.forEach((E, i) => {
    push(E.p0.x, E.p0.y);
    edgeStart.push(pts[pts.length - 1].s);
    push(E.p1.x, E.p1.y);
    const ctl = E.r.b.control;
    const N = ends[i + 1];
    // Every junction the trip passes through gets a record (kind null when uncontrolled):
    // it carries the box span [s, sOut] and the turn, used for box conflicts.
    const cross = N ? E.ux * N.uy - E.uy * N.ux : 0, dotN = N ? E.ux * N.ux + E.uy * N.uy : 1;
    const rec = { s: pts[pts.length - 1].s, sOut: pts[pts.length - 1].s, node: E.r.b.id, from: E.r.a.id, kind: ctl === "stop" || ctl === "signal" ? ctl : null, edgeIdx: i, inX: E.ux, inY: E.uy, turn: dotN < -0.9 ? "U" : cross > 0.3 ? "L" : cross < -0.3 ? "R" : "S" };
    if (N) controls.push(rec);
    if (!N) return;
    // Turn: quadratic from p1 to next p0 with the control point where the two lane lines meet.
    const den = E.ux * N.uy - E.uy * N.ux;
    let c;
    if (Math.abs(den) < 1e-3) c = { x: (E.p1.x + N.p0.x) / 2, y: (E.p1.y + N.p0.y) / 2 };
    else {
      const t = ((N.p0.x - E.p1.x) * N.uy - (N.p0.y - E.p1.y) * N.ux) / den;
      c = { x: E.p1.x + E.ux * t, y: E.p1.y + E.uy * t };
    }
    for (let k = 1; k <= 8; k++) {
      const t = k / 8, u = 1 - t;
      push(u * u * E.p1.x + 2 * u * t * c.x + t * t * N.p0.x, u * u * E.p1.y + 2 * u * t * c.y + t * t * N.p0.y);
    }
    rec.sOut = pts[pts.length - 1].s;
  });
  return { pts, len: pts[pts.length - 1]?.s ?? 0, controls, edgeStart };
}

export function sampleAt(poly, s) {
  return sampleAtInto(poly, s, { x: 0, y: 0, ux: 0, uy: 0 });
}
/**
 * The same sample, written into `out` instead of a new object: the traffic step samples each car
 * 30 times per fixed step and looks a car up every step, so one object per sample was tens of
 * thousands of short-lived allocations a second and the garbage collector hitched the frame.
 */
export function sampleAtInto(poly, s, out) {
  const P = poly.pts;
  if (s <= 0) return segDirInto(P, 0, 0, out);
  let lo = 0, hi = P.length - 1;
  if (s >= P[hi].s) return segDirInto(P, hi - 1, 1, out);
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (P[m].s <= s) lo = m; else hi = m; }
  const t = (s - P[lo].s) / Math.max(1e-6, P[hi].s - P[lo].s);
  return segDirInto(P, lo, t, out);
}
function segDirInto(P, i, t, out) {
  const a = P[i], b = P[i + 1] ?? P[i];
  const L = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  out.x = a.x + (b.x - a.x) * t; out.y = a.y + (b.y - a.y) * t;
  out.ux = (b.x - a.x) / L; out.uy = (b.y - a.y) / L;
  return out;
}

/**
 * createTraffic(map, world, opts) -> { cars, step(dt, t, amb), setCrossingClosed(fn) }.
 * fn(i, t): whether level crossing i of the map is closed to traffic (../rail/railLogic.js).
 * world: buildWorld's result (signals with heads, used for phase offsets).
 * opts: { rng, count, hour, avoid (node ids never chosen as trip ends),
 *   focus (() => { x, y }: trips start and end within `reach` m of it, so a 100 km^2 map keeps its
 *   cars round the player instead of spread across the region),
 *   driverOverride (fields merged into every drawn driver; tests use it for sober, rested drivers),
 *   weather (a { drive, grip } object, or a getter for it, read each step: rain, fog, snow and a
 *   road still wet after rain slow the cars and stretch their braking; left out, it reads the
 *   world's current conditions from world/ambientConditions.js, which is a dry clear day until
 *   game/immersion.js sets them) }.
 * amb: { x, y, vx, vy, sirenOn } in map coordinates, or null.
 */
export function createTraffic(map, world, { rng, count = 24, hour = 14, avoid = [], driverOverride = null, focus = null, reach = 900, weather = null, closed = null } = {}) {
  const g = buildRoadGraph(map);
  let closedFn = closed;
  const closedNow = () => {
    if (!closedFn) return null;
    const v = typeof closedFn === "function" ? closedFn() : closedFn;
    return v instanceof Set ? v : new Set(v ?? []);
  };
  const nodeIds = map.nodes.map((n) => n.id).filter((id) => !avoid.includes(id) && (g.out.get(id)?.length ?? 0) > 0);
  const sigOffset = new Map((world?.signals ?? []).map((s) => [s.node, s.offset]));
  const pick = (arr) => arr[Math.floor(rng() * arr.length)];
  // Level crossings by the two directions of the road they are on.
  const railOn = new Map();
  for (const c of railLayout(map)?.crossings ?? []) {
    const L = Math.hypot(g.nodeById.get(c.to).x - g.nodeById.get(c.from).x, g.nodeById.get(c.to).y - g.nodeById.get(c.from).y);
    for (const [k, d] of [[`${c.from}>${c.to}`, c.d], [`${c.to}>${c.from}`, L - c.d]]) (railOn.get(k) ?? railOn.set(k, []).get(k)).push({ c, d });
  }
  let crossingClosed = () => false;
  // A trip end near the focus when there is one (falls back to anywhere if nothing is in reach).
  const pickNode = () => {
    if (!focus) return pick(nodeIds);
    const f = focus(), near = nodeIds.filter((id) => { const n = g.nodeById.get(id); return Math.abs(n.x - f.x) < reach && Math.abs(n.y - f.y) < reach; });
    return pick(near.length >= 2 ? near : nodeIds);
  };

  // New trip from `fromId`. With `via` (the edge the car is on now), the trip is
  // [via, ...route] so the polyline continues the current lane without a jump; a
  // route that starts by doubling back is refused unless the node is a dead end.
  function newTrip(car, fromId, via = null) {
    const deadEnd = (g.out.get(fromId)?.length ?? 0) <= 1;
    for (let tries = 0; tries < 12; tries++) {
      const to = pickNode();
      if (to === fromId) continue;
      const r = route(g, fromId, to, closedNow());
      if (!r?.length) continue;
      if (via && !deadEnd && tries < 11 && r[0].b.id === via.a.id) continue;
      const path = via ? [via, ...r] : r;
      car.path = path; car.dest = to;
      car.poly = tripPolyline(g, path, car.lane);
      car.poly.rails = path.flatMap((r, i) => (railOn.get(`${r.a.id}>${r.b.id}`) ?? [])
        .map(({ c, d }) => ({ c, s: car.poly.edgeStart[i] + d - g.radius(r.a.id) })).sort((p, q) => p.s - q.s));
      car.ctlDone = new Set(); car.edge = path[0];
      return true;
    }
    return false;
  }

  const cars = [];
  for (let i = 0; i < count; i++) {
    const d = { ...drawDriver(rng, { hour, purpose: pick(["commute", "errand", "leisure", "late"]) }), ...driverOverride };
    const car = { id: i, d, lane: rng() < 0.5 ? 0 : 1, s: 0, v: 0, a: 0, lat: 0, pull: 0, notice: 0, reaction: null, yielding: false, lapse: 0, hist: [], perceived: null, x: 0, y: 0, hx: 0, hy: 1, len: CAR_LEN, kind: pick(["sedan", "sedan", "suv", "suv2", "truck"]) };
    if (!newTrip(car, pickNode())) continue;
    // Start partway along the first edge so cars are spread out.
    car.p = driverParams(d, car.path[0].speed);
    car.v = car.p.v0 * 0.6;
    // Spread out: retry the start point until no car is within 10 m.
    let ok = false;
    for (let k = 0; k < 20 && !ok; k++) {
      car.s = rng() * Math.max(0, (car.poly.controls[0]?.s ?? car.poly.len) - 15);
      place(car);
      ok = cars.every((o) => Math.hypot(o.x - car.x, o.y - car.y) > 10);
    }
    if (!ok) continue;
    cars.push(car);
  }

  function place(car) {
    const q = sampleAtInto(car.poly, car.s, car.pos ?? (car.pos = { x: 0, y: 0, ux: 0, uy: 0 }));
    car.hx = q.ux; car.hy = q.uy;
    // Lateral: right normal (uy, -ux); positive lat toward the curb.
    car.x = q.x + q.uy * (car.lat + car.pull);
    car.y = q.y - q.ux * (car.lat + car.pull);
  }

  function edgeAt(car) {
    const c = car.poly.controls.find((k) => k.s >= car.s - 1);
    return car.path[c ? c.edgeIdx : car.path.length - 1];
  }

  /** The junction box a car is in now (from its stop line to the end of its turn), or null. */
  function boxOf(car) {
    // A car that has decided to go (committed) holds the box from that moment, so two
    // cars released at once from stop lines cannot both enter.
    for (const c of car.poly.controls) if ((c.committed || car.s >= c.s - car.len / 2 + 0.5) && car.s <= c.sOut + car.len / 2 && car.s >= c.s - car.len / 2 - 40) return c;
    return null;
  }
  // Two movements through one junction conflict unless they come from the same
  // approach (car following handles that) or are opposing and both go straight.
  // Right turns from opposite approaches also clear each other.
  function conflicts(a, b) {
    const dot = a.inX * b.inX + a.inY * b.inY;
    if (dot > 0.9) return false;
    if (dot < -0.9) return !((a.turn === "S" || a.turn === "R") && (b.turn === "S" || b.turn === "R"));
    return true;
  }
  /** May `car` enter junction `c` now? Not while a conflicting car occupies the box,
   * and a left turner yields to oncoming traffic due within its crossing time. */
  function boxClear(car, c, all) {
    for (const o of all) {
      if (o === car) continue;
      const ob = o.box;
      if (ob && ob.node === c.node && conflicts(c, ob)) return false;
      if (c.turn === "L" && !ob) {
        // Oncoming car approaching the same node on the opposing approach.
        const oc = o.poly.controls.find((k) => k.node === c.node && k.s >= o.s - o.len / 2);
        if (oc && oc.inX * c.inX + oc.inY * c.inY < -0.9) {
          const eta = (oc.s - o.s) / Math.max(0.5, o.v);
          if (eta < 5 && oc.s - o.s < 60 && !o.held) return false; // 5 s critical gap for a permissive left [HCM ~4.1-5.5 s]
        }
      }
    }
    return true;
  }

  /**
   * Distance to the stop line of a level crossing the car must not enter, or Infinity. Closed: stop
   * if there is room to. Open: still wait short of the tracks until there is room for the whole car
   * past them, counting on the one ahead (gap, vLead) to brake as hard as it can.
   */
  function railHold(car, t, gap, vLead) {
    for (const { c, s } of car.poly.rails) {
      const nose = car.s + car.len / 2, dist = s - c.stop - nose;
      if (dist < -1) continue;
      if (dist > 90) break;
      if (dist < (car.v * car.v) / 7 - 0.5) continue; // committed: too close to stop [G: 3.5 m/s2]
      if (dist > (car.v * car.v) / 7 + car.v * car.p.reaction && dist > 30) { if (crossingClosed(c.i, t)) return Math.max(0.05, dist); continue; }
      const past = s + c.foul + car.len - nose;       // how far the nose goes for the tail to be clear
      if (crossingClosed(c.i, t) || (gap > dist && gap + Math.max(0, vLead) ** 2 / 16 < past + car.p.s0 + 1)) return Math.max(0.05, dist);
    }
    return Infinity;
  }
  /** Would the car, stopping within `room` m from now, come to rest on the tracks? */
  const restsOnTracks = (car, room) => car.poly.rails.some(({ c, s }) => car.s + car.len / 2 + room > s - c.foul - 1 && car.s - car.len / 2 < s + c.foul + 1);

  /**
   * Nearest obstacle ahead, written into `out` as { gap, vLead }. `others` is the cars plus the
   * ambulance, built once per step; `all` is the cars alone, which is what junction boxes look at.
   */
  function obstacle(car, t, all, others, dt, out) {
    let gap = Infinity, vLead = 0;
    // Look ahead along our own lane path (so leaders on a curve are found), sampling
    // every 2 m up to 60 m; anything within 1.7 m of a sample is in our way. The samples are
    // written into the same 30 points every step.
    const ahead = car.look ?? (car.look = []);
    for (let k = 0; k < 30; k++) {
      const q = ahead[k] ?? (ahead[k] = { x: 0, y: 0, ux: 0, uy: 0 });
      sampleAtInto(car.poly, car.s + 1 + 2 * k, q);
    }
    for (const o of others) {
      if (o === car) continue;
      // Inside a junction box, the entry gate already resolved crossing movements;
      // yielding to them again here can deadlock the box, so only same-approach
      // cars (queue order) are followed.
      if (car.box && o.box && o.box.node === car.box.node && o.box.inX * car.box.inX + o.box.inY * car.box.inY < 0.9) continue;
      const dx0 = o.x - car.x, dy0 = o.y - car.y;
      if (dx0 * dx0 + dy0 * dy0 > 70 * 70) continue;
      // Only things in front of our nose (two side-by-side cars must not both wait on each other).
      if (dx0 * car.hx + dy0 * car.hy <= 0) continue;
      for (let k = 0; k < ahead.length; k++) {
        const q = ahead[k];
        if (Math.hypot(o.x - q.x, o.y - q.y) > 1.7) continue;
        const g0 = 1 + 2 * k - (car.len + o.len) / 2;
        if (g0 < gap) {
          gap = g0;
          const oh = Math.hypot(o.hx, o.hy) || 1;
          vLead = o.isAmb ? (o.hx * q.ux + o.hy * q.uy) : o.v * ((o.hx * q.ux + o.hy * q.uy) / oh);
        }
        break;
      }
    }
    const rail = railHold(car, t, gap, vLead);
    if (rail < gap) { gap = rail; vLead = 0; }
    // Junction controls.
    for (const c of car.poly.controls) {
      if (car.ctlDone.has(c.s)) continue;
      const dist = c.s - car.s - car.len / 2;
      if (dist < -2) { car.ctlDone.add(c.s); continue; }
      if (dist > 120) break;
      let hold = false;
      if (!c.kind) {
        // Uncontrolled junction: just do not enter a box held by a conflicting movement.
        if (!c.committed && dist > -0.5 && dist < 8 + (car.v * car.v) / (2 * 3)) hold = !boxClear(car, c, all);
      } else if (c.kind === "signal") {
        const node = g.nodeById.get(c.node), from = g.nodeById.get(c.from);
        const st = signalState(t, sigOffset.get(c.node) ?? 0);
        const mine = st.phase === approachGroup(from, node);
        const aspect = mine ? st.aspect : "red";
        if (aspect === "red") hold = true;
        else if (aspect === "yellow") {
          // Stop if it can comfortably; some drivers run it anyway (decided once per approach).
          c.runDecision ??= rng() < car.p.runYellow;
          hold = !c.runDecision && dist > (car.v * car.v) / (2 * 3.0);
        }
        if (hold && dist < -0.5) hold = false; // already over the line
        if (hold) c.committed = false; // a commitment made on green does not survive a red
        if (!hold && !c.committed && dist > -0.5 && dist < 8 && !boxClear(car, c, all)) hold = true;
      } else {
        // Stop sign: hold until stopped at the line for STOP_WAIT_S, and the box is clear.
        c.roll ??= rng() < car.p.rollStop;
        if (dist < 3 && car.v < (c.roll ? 2.5 : 0.3)) c.waitT = (c.waitT ?? 0) + dt;
        hold = !c.committed && !(dist < 3 && (c.waitT ?? 0) >= (c.roll ? 0.2 : STOP_WAIT_S) && boxClear(car, c, all));
        if (!hold) car.ctlDone.add(c.s);
      }
      // Commit only as the head of the queue (no car between us and the line).
      if (!hold && gap > dist && dist < 8 + (car.v * car.v) / (2 * 3)) { c.committed = true; car.box = c; }
      if (hold) { car.held = dist < 10; if (dist < gap) { gap = Math.max(0.05, dist); vLead = 0; } out.gap = gap; out.vLead = vLead; return out; }
    }
    car.held = false;
    out.gap = gap; out.vLead = vLead;
    return out;
  }

  // Reused every step: the cars plus the ambulance as an obstacle, and one obstacle result per car.
  const others = [];
  const ambOther = { x: 0, y: 0, v: 0, hx: 0, hy: 0, len: 7, isAmb: true };

  function step(dt, t, amb) {
    // Weather this step: the driver's model is rebuilt when it changes, so a shower that starts
    // mid-trip lowers desired speed and braking without resetting the car. With no weather given,
    // it reads the world's ambient conditions. Read only here, never at construction.
    const w = weather ? (typeof weather === "function" ? weather() : weather) : ambientConditions();
    const wKey = w ? `${w.drive}/${w.grip}` : "";
    for (const car of cars) {
      car.box = boxOf(car);
      if (car.wKey !== wKey) {
        car.wKey = wKey;
        car.p = driverParams(car.d, (car.edge ?? car.path[0]).speed, w);
      }
    }
    others.length = 0;
    for (const car of cars) others.push(car);
    if (amb) {
      ambOther.x = amb.x; ambOther.y = amb.y; ambOther.v = Math.hypot(amb.vx, amb.vy);
      ambOther.hx = amb.vx; ambOther.hy = amb.vy; ambOther.len = amb.len ?? 7;
      others.push(ambOther);
    }
    for (const car of cars) {
      // Siren notice and reaction.
      if (amb?.sirenOn && !car.yielding && car.reaction !== "oblivious") {
        const dist = Math.hypot(amb.x - car.x, amb.y - car.y);
        const level = Math.max(0, 1 - dist / SIREN_RANGE_M);
        car.notice = accumulateNotice(car.notice, level, car.p, dt);
        if (car.notice >= NOTICE_THRESHOLD) {
          car.reaction ??= drawSirenReaction(rng, car.d);
          if (car.reaction !== "oblivious") car.yielding = true;
        }
      }
      if (car.yielding) {
        // Release once the ambulance is ahead of us and pulling away, or the siren is off and far.
        const dx = amb ? amb.x - car.x : 0, dy = amb ? amb.y - car.y : 0;
        const ahead = dx * car.hx + dy * car.hy, dist = Math.hypot(dx, dy);
        if (!amb || (ahead > 25 && dist > 30) || (!amb.sirenOn && dist > 60)) { car.yielding = false; car.notice = 0; }
      }

      // Perception with reaction delay and lapses.
      const now = obstacle(car, t, cars, others, dt, car.obs ?? (car.obs = { gap: 0, vLead: 0 }));
      // The history keeps two snapshots in reused slots, and what was perceived is copied into its
      // own object so a slot that falls off the front can be used again without changing it.
      const slot = car.histFree?.pop() ?? {};
      slot.t = t; slot.gap = now.gap; slot.vLead = now.vLead;
      car.hist.push(slot);
      while (car.hist.length > 2 && car.hist[1].t <= t - car.p.reaction) {
        (car.histFree ?? (car.histFree = [])).push(car.hist.shift());
      }
      if (car.lapse > 0) car.lapse -= dt;
      else {
        if (rng() < (car.p.lapsePerMin / 60) * dt) car.lapse = 1 + rng() * 1.5;
        const first = car.hist[0];
        const seen = car.perceived ?? (car.perceived = { t: 0, gap: 0, vLead: 0 });
        seen.t = first.t; seen.gap = first.gap; seen.vLead = first.vLead;
      }
      // Stop lines and very close leaders are never ignored entirely: a lapsing driver
      // still reacts once the hazard is under 4 m (startle). No anchor.
      const per = now.gap < 4 ? now : (car.perceived ?? now);
      const gapNow = Math.max(0.05, per.gap - (per === now ? 0 : car.v * (t - per.t)));
      let acc = idmAccel(car.p, car.v, gapNow, car.v - per.vLead);
      // Nobody pulls over for a siren on a level crossing: they clear it first.
      const giveWay = car.yielding && !restsOnTracks(car, (car.v * car.v) / 7 + car.v * 0.4 + 2);
      if (giveWay) acc = Math.min(acc, -Math.min(3.5, car.v / 0.8));
      car.a = Math.max(-8, Math.min(car.p.a, acc));
      car.v = Math.max(0, car.v + car.a * dt);
      car.s += car.v * dt;

      // Lateral: Ornstein-Uhlenbeck lane wander with stationary sd = SDLP, plus a pull-over.
      const tau = 3; // s, wander correlation time; no anchor
      car.lat += (-car.lat / tau) * dt + car.p.sdlp * Math.sqrt((2 * dt) / tau) * gaussLite(rng);
      // Beside parked cars there is only the gap between them and the lane to pull into.
      const r = car.edge;
      const room = r && parkingOn(r.e.type, r.width, r.lanes, r.e.bridge) ? Math.max(0, r.width / 2 - PARK_W - laneOffset(r, car.lane) - 1) : PULL_OFFSET_M;
      const pullTarget = giveWay && car.reaction === "pullRight" ? Math.min(PULL_OFFSET_M, room) : 0;
      car.pull += Math.sign(pullTarget - car.pull) * Math.min(Math.abs(pullTarget - car.pull), 1.0 * dt);

      // On the last edge of the trip: choose the next destination now and splice it on.
      const last = car.path.length - 1;
      if (car.s >= car.poly.edgeStart[last]) {
        const sOn = car.s - car.poly.edgeStart[last], via = car.path[last];
        if (newTrip(car, car.dest, via)) car.s = sOn;
        else car.s = Math.min(car.s, car.poly.len - 1);
      }
      {
        const r = edgeAt(car);
        if (r && r !== car.edge) { car.edge = r; car.p = driverParams(car.d, r.speed, w); }
      }
      place(car);
      car.box = boxOf(car); // live, so a car later in this loop sees it
    }
  }

  return { cars, step, graph: g, setClosed(fn) { closedFn = fn ?? null; }, setCrossingClosed(fn) { crossingClosed = fn ?? (() => false); } };
}

function gaussLite(rng) {
  const u = Math.max(1e-12, rng()), v = rng();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}
