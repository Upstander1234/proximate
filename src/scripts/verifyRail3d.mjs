// verifyRail3d.mjs: trains, level crossings and the traffic that waits at them, with no browser.
// Run: node src/scripts/verifyRail3d.mjs
import { gameMap } from "../sim3d/world/maps/gameMap.js";
import { createRail, railLayout, railPath, headwayMin, mastsOf, armLength, CAR_LEN, TRACK_OFFSET, ARM_DOWN_S } from "../sim3d/rail/railLogic.js";
import { createTraffic } from "../sim3d/traffic/traffic.js";
import { mulberry32 } from "../mapGraph.js";

let pass = 0, fail = 0;
const ok = (c, name) => { if (c) pass++; else { fail++; console.log("FAIL", name); } };
const map = gameMap("city");
const layout = railLayout(map);

// ── The lines ─────────────────────────────────────────────────────────────
ok(railLayout(gameMap("slice")) === null && createRail(gameMap("slice")) === null, "a map with no rail has no trains");
{
  const p = railPath([[0, 0], [1000, 0], [1000, 1000]]);
  const steps = p.pts.slice(1).map((q, i) => Math.atan2(q.y - p.pts[i].y, q.x - p.pts[i].x));
  ok(steps.slice(1).every((a, i) => Math.abs(a - steps[i]) < 0.06), "a corner is a curve, with no kink in it");
}
for (const l of layout.lines) for (const c of l.crossings) {
  const p = l.path.at(c.s);
  ok(Math.hypot(p.x - c.x, p.y - c.y) < 1.5, `${l.id} at ${c.road}: the crossing is on the track`);
}
for (const l of layout.lines) for (const p of l.platforms) {
  ok(l.crossings.every((c) => Math.abs(c.s - p.s) > p.len / 2 + c.half), `${p.name}: no road runs through the platform`);
  const at = l.path.at(p.s);
  ok(Math.hypot(at.x - p.at[0], at.y - p.at[1]) <= 91, `${p.name}: the platform is by its station`);
}
for (const c of layout.crossings) for (const m of mastsOf(c)) {
  const side = (m.x - c.x) * m.rx + (m.y - c.y) * m.ry, back = -((m.x - c.x) * m.dx + (m.y - c.y) * m.dy);
  if (!(side > c.half && armLength(c) < side && armLength(c) > c.half * 0.9 && back >= c.gate - 0.01)) { ok(false, `${c.road}: a mast on the right, its arm over its own half of the road`); break; }
}

// ── The timetable, over two hours from several times of day ───────────────
for (const hour of [2, 7.5, 13, 23.5]) {
  const rail = createRail(map, { hour, seed: 3 });
  let off = 0, meet = 0, jump = 0, early = Infinity, lit = Infinity, upUnder = 0, seen = 0, stuckDown = 0;
  const lastS = new Map(), downAt = new Map(), litAt = new Map(), busy = new Map(), openS = new Map();
  const dt = 0.5;
  for (let t = 0; t < 7200; t += dt) {
    const on = new Map();
    const trains = rail.trains(t);
    for (const a of trains) {
      const prev = lastS.get(a.id);
      if (prev !== undefined && Math.abs(a.s - prev) > 27 * dt + 0.01) jump++;
      lastS.set(a.id, a.s);
      for (const c of rail.carsOf(a)) {
        const p = a.line.path.at(Math.max(0, Math.min(a.line.path.len, c.s)));
        const d = Math.abs((c.x - p.x) * p.uy - (c.y - p.y) * p.ux);
        if (!c.hidden && Math.abs(d - (a.line.double ? TRACK_OFFSET : 0)) > 0.6) off++;
      }
      // Two trains never share a track.
      for (const b of trains) if (b.id > a.id && b.line === a.line && (!a.line.double || a.dir === b.dir)) {
        const span = (q) => (q.dir > 0 ? [q.s - q.len, q.s] : [q.s, q.s + q.len]), [p, q] = [span(a), span(b)], L = a.line.path.len;
        const vis = (r) => [Math.max(32, r[0]), Math.min(L - 32, r[1])];
        const [u, v] = [vis(p), vis(q)];
        if (Math.min(u[1], v[1]) - Math.max(u[0], v[0]) > 0) meet++;
      }
      for (const c of a.line.crossings) {
        const lo = a.dir > 0 ? a.s - a.len : a.s, hi = lo + a.len;
        if (hi > c.s - c.half && lo < c.s + c.half) on.set(c.i, true);
      }
    }
    for (const c of rail.crossings) {
      const x = rail.crossing(c.i, t);
      if (x.arm > 0.999) { if (!downAt.has(c.i)) downAt.set(c.i, t); } else downAt.delete(c.i);
      if (x.flashing) { if (!litAt.has(c.i)) litAt.set(c.i, t); } else litAt.delete(c.i);
      if (on.get(c.i)) {
        if (!(x.arm > 0.999 && x.closed)) upUnder++;
        if (!busy.get(c.i) && t > 60) { early = Math.min(early, t - (downAt.get(c.i) ?? t)); lit = Math.min(lit, t - (litAt.get(c.i) ?? t)); seen++; }
      }
      busy.set(c.i, on.get(c.i));
      if (x.closed) openS.set(c.i, (openS.get(c.i) ?? 0) + dt);
    }
  }
  stuckDown = Math.max(...openS.values()) / 7200;
  console.log(`hour ${hour}: ${seen} arrivals, arms down at least ${early.toFixed(1)} s before, lights ${lit.toFixed(1)} s, busiest crossing closed ${(100 * stuckDown).toFixed(0)}% of the time`);
  ok(seen > 0, `${hour}: trains come`);
  ok(!off, `${hour}: every car stays on its track (${off})`);
  ok(!jump, `${hour}: no train jumps (${jump})`);
  ok(!meet, `${hour}: no two trains on one track (${meet})`);
  ok(early >= 20, `${hour}: the arms are down 20 s before the train`);
  ok(lit >= 20 + ARM_DOWN_S, `${hour}: the lights come first`);
  ok(!upUnder, `${hour}: and stay down until it is clear (${upUnder})`);
  ok(stuckDown < 0.45, `${hour}: no crossing is shut most of the time`);
}
ok(headwayMin("commuter", 8) < headwayMin("commuter", 13) && headwayMin("commuter", 13) < headwayMin("commuter", 2), "more trains at rush hour, few at night");
{
  const rail = createRail(map, { hour: 13, seed: 3 });
  let longest = {};
  for (let t = 0; t < 3600; t += 20) for (const a of rail.trains(t)) longest[a.line.kind] = Math.max(longest[a.line.kind] ?? 0, a.len);
  ok(longest.freight > 2 * longest.commuter && CAR_LEN.coach === 25.9, "a freight is long, a commuter train short");
  // Same time asked twice, and out of order, gives the same train.
  const c = rail.crossings[0].i, a = rail.crossing(c, 3000).arm; rail.crossing(c, 3030); ok(rail.crossing(c, 3000).arm === a, "the state is a function of time");
}

// ── The partner at the wheel ──────────────────────────────────────────────
{
  const rail = createRail(map, { hour: 13, seed: 3 }), c = rail.crossings.find((q) => q.half === 11);
  let t = 0; while (!rail.closed(c.i, t)) t++;
  const at = (back) => [c.x - c.rx * back, c.y - c.ry * back];
  const wall = rail.blockers(...at(50), c.rx, c.ry, 10, t);
  ok(wall.length >= 11, "a closed crossing ahead blocks the whole road");
  ok(!rail.blockers(...at(50), -c.rx, -c.ry, 10, t).length, "not when driving away from it");
  ok(!rail.blockers(...at(4), c.rx, c.ry, 3, t).length, "nor once on it");
  let open = t; while (rail.closed(c.i, open)) open++;
  ok(!rail.blockers(...at(50), c.rx, c.ry, 10, open).length, "nor once it opens");
}

// ── Traffic: nobody stops on the tracks, and they queue at the arms ───────
for (const [name, x, y, hour, siren] of [["Midtown", 1450, 3000, 8, false], ["Midtown", 1450, 3000, 8, true], ["Shinmachi", 1450, 4300, 8, false], ["Rail Yards", 4150, 2600, 13, false]]) {
  const rail = createRail(map, { hour, seed: 5 }), near = rail.crossings.filter((c) => Math.hypot(c.x - x, c.y - y) < 1000);
  const traffic = createTraffic(map, null, { rng: mulberry32(11), count: 90, hour, focus: () => ({ x, y }), reach: 450 });
  traffic.setCrossingClosed(rail.closed);
  let hit = 0, waited = 0, passed = 0, long = 0;
  const still = new Map(), was = new Map(), dt = 1 / 20, stops = new Set();
  for (let t = 0; t < 600; t += dt) {
    // An ambulance with its siren on, up and down a road across the line.
    const amb = siren ? { x: 1701.8, y: 3000 + 280 * Math.sin(t / 24), vx: 0, vy: 11.7 * Math.cos(t / 24), len: 7, sirenOn: true } : null;
    traffic.step(dt, t, amb);
    const trains = Math.round(t / dt) % 5 === 0 ? rail.trains(t) : null;
    const boxes = trains?.flatMap((a) => rail.carsOf(a));
    for (const car of traffic.cars) for (const c of near) {
      const dx = car.x - c.x, dy = car.y - c.y;
      if (dx * dx + dy * dy > 1600) continue;
      const along = dx * c.rx + dy * c.ry, across = Math.abs(dx * c.ry - dy * c.rx), key = `${car.id}|${c.i}`;
      if (across > c.half || Math.abs(car.hx * c.rx + car.hy * c.ry) < 0.9) continue;
      const on = Math.abs(along) < c.foul + car.len / 2;
      if (on && car.v < 0.3) { still.set(key, (still.get(key) ?? 0) + dt); if (still.get(key) > 1) { long = Math.max(long, still.get(key)); stops.add(key); } } else still.delete(key);
      if (was.get(key) !== undefined && Math.sign(was.get(key)) !== Math.sign(along)) passed++;
      was.set(key, along);
      if (!on && car.v < 0.3 && rail.closed(c.i, t) && Math.abs(along) < 30) waited += dt;
      if (on && boxes?.some((b) => Math.hypot(b.x - car.x, b.y - car.y) < b.len / 2 + 5 && hits(b, car))) hit++;
    }
  }
  console.log(`${name}${siren ? " with a siren" : ""}: ${passed} crossings made, ${waited.toFixed(0)} car-seconds queued, ${stops.size} stopped on the tracks (longest ${long.toFixed(1)} s), ${hit} touched by a train`);
  ok(passed > 20, `${name}: cars do cross`);
  ok(waited > 20, `${name}: and queue at a closed crossing`);
  ok(!stops.size, `${name}: nobody stops on the tracks`);
  ok(!hit, `${name}: no train meets a car`);
}
/** Does a rail car's box overlap a car's center line? */
function hits(b, car) {
  for (const k of [-1, 0, 1]) {
    const px = car.x + (car.hx * k * car.len) / 2 - b.x, py = car.y + (car.hy * k * car.len) / 2 - b.y;
    if (Math.abs(px * b.ux + py * b.uy) < b.len / 2 && Math.abs(px * b.uy - py * b.ux) < 1.5 + 0.9) return true;
  }
  return false;
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
