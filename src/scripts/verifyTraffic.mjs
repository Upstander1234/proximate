// verifyTraffic.mjs: headless checks for src/sim3d/traffic/traffic.js on the slice map.
// node src/scripts/verifyTraffic.mjs
import { createTraffic, route, buildRoadGraph, tripPolyline, sampleAt } from "../sim3d/traffic/traffic.js";
import { signalState, approachGroup } from "../sim3d/world/buildWorld.js";
import { SLICE_MAP } from "../sim3d/world/maps/sliceMap.js";
import { mulberry32 } from "../mapGraph.js";

let pass = 0, fail = 0;
const check = (name, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${name}${info ? "  " + info : ""}`); };
const world = { signals: [{ node: "m2", offset: 0 }] };
const DT = 1 / 30;

// Routing and polyline geometry.
{
  const g = buildRoadGraph(SLICE_MAP);
  const p = route(g, "st", "h2");
  check("route st->h2 goes through m2", p && p.map((r) => r.b.id).join(",") === "m0,m1,m2,h1,h2", p?.map((r) => r.b.id).join(","));
  const poly = tripPolyline(g, p, 0);
  let maxStep = 0;
  for (let i = 1; i < poly.pts.length; i++) maxStep = Math.max(maxStep, Math.hypot(poly.pts[i].x - poly.pts[i - 1].x, poly.pts[i].y - poly.pts[i - 1].y));
  check("polyline is continuous", maxStep < 400, `max segment ${maxStep.toFixed(1)} m`);
  // Right-hand traffic: eastbound on Main sits south of the centerline (map y < 460).
  const q = sampleAt(poly, 200);
  check("eastbound car keeps right (south of y=460)", q.y < 460 && q.y > 450, `y=${q.y.toFixed(2)}`);
  check("controls include stop at m1 and signal at m2", poly.controls.some((c) => c.node === "m1" && c.kind === "stop") && poly.controls.some((c) => c.node === "m2" && c.kind === "signal"));
}

const SOBER = { bac: 0, phone: false, hoursAwake: 8, musicLoud: false };
function run(seconds, { seed = 1, count = 24, amb = null, hour = 14, driverOverride = null } = {}) {
  const rng = mulberry32(seed);
  const T = createTraffic(SLICE_MAP, world, { rng, count, hour, avoid: ["st"], driverOverride });
  const stats = { nan: 0, overlap: 0, redRun: 0, stopRun: 0, trips: 0, minGapSameLane: Infinity, yield: 0, reactions: {} };
  const lastDest = new Map(T.cars.map((c) => [c.id, c.dest]));
  const prevS = new Map();
  for (let t = 0; t < seconds; t += DT) {
    const a = amb?.(t) ?? null;
    T.step(DT, t, a);
    for (const c of T.cars) {
      if (!Number.isFinite(c.x + c.y + c.v)) stats.nan++;
      if (lastDest.get(c.id) !== c.dest) { stats.trips++; lastDest.set(c.id, c.dest); prevS.delete(c.id); }
      // Crossing a controlled line this step?
      const s0 = prevS.get(c.id);
      if (s0 !== undefined) for (const k of c.poly.controls) {
        const line = k.s - c.len / 2;
        if (s0 < line && c.s >= line) {
          if (k.kind === "signal") {
            const st = signalState(t, 0);
            const mine = st.phase === approachGroup(T.graph.nodeById.get(k.from), T.graph.nodeById.get(k.node));
            // Violation: crossing while the cross street has green or yellow (all-red is tolerated).
            if (!mine && st.aspect !== "red") stats.redRun++;
          } else if (k.kind === "stop" && c.v > 3.5) stats.stopRun++;
        }
      }
      prevS.set(c.id, c.s);
      if (c.yielding) stats.yield++;
      if (c.reaction) stats.reactions[c.id] = c.reaction;
    }
    for (let i = 0; i < T.cars.length; i++) for (let j = i + 1; j < T.cars.length; j++) {
      const A = T.cars[i], B = T.cars[j];
      const d = Math.hypot(A.x - B.x, A.y - B.y);
      const same = A.hx * B.hx + A.hy * B.hy > 0.9;
      if (same && Math.abs(-(B.x - A.x) * A.hy + (B.y - A.y) * A.hx) < 1.5) stats.minGapSameLane = Math.min(stats.minGapSameLane, d - A.len);
      if (d < 2.0) stats.overlap++;
    }
  }
  return { T, stats };
}

// Ten minutes of traffic, ten seeds, 30 cars.
// Known limit (2026-12-14): junction boxes are resolved by an entry gate, not by
// per-movement trajectories, so two cars can graze inside a box for a moment. The
// bound below is about 5 s of total contact per 10 minutes with sober, rested drivers.
{
  let trips = 0, red = 0, stopRun = 0, nan = 0, soberOverlap = 0, gridlock = 0;
  for (let seed = 1; seed <= 10; seed++) {
    const { T, stats } = run(600, { seed, count: 30 });
    trips += stats.trips; red += stats.redRun; stopRun += stats.stopRun; nan += stats.nan;
    if (T.cars.filter((c) => c.v > 0.5).length < T.cars.length / 3) gridlock++;
    soberOverlap = Math.max(soberOverlap, run(600, { seed, count: 30, driverOverride: SOBER }).stats.overlap);
  }
  check("no non-finite positions", nan === 0);
  check("cars complete trips", trips >= 100, `${trips} trips`);
  check("no car crosses while the cross street has green or yellow", red === 0, `${red}`);
  check("stop signs: no crossing above 3.5 m/s", stopRun === 0, `${stopRun}`);
  check("no gridlock after 10 minutes", gridlock === 0, `${gridlock}/10 seeds gridlocked`);
  check("sober drivers: contact under 150 steps (5 s) per 10 min", soberOverlap < 150, `worst ${soberOverlap}`);
}

// Silent without a siren: nobody yields.
{
  const { stats } = run(120, { seed: 5, amb: () => ({ x: 300, y: 456, vx: 0, vy: 0, sirenOn: false }) });
  check("no siren: no car yields", stats.yield === 0);
}

// Ambulance with siren driving east on Main: most nearby cars react, a share stays oblivious.
{
  let notice = 0, obl = 0, pull = 0, freeze = 0;
  for (let seed = 1; seed <= 10; seed++) {
    const { stats } = run(90, { seed, count: 30, amb: (t) => ({ x: 160 + 13 * t, y: 456.5, vx: 13, vy: 0, sirenOn: true }) });
    for (const r of Object.values(stats.reactions)) { notice++; if (r === "oblivious") obl++; else if (r === "pullRight") pull++; else freeze++; }
  }
  check("siren: drivers notice", notice > 30, `${notice} drew a reaction`);
  check("siren: pull-right is the majority", pull / notice > 0.5, `pull ${pull} freeze ${freeze} oblivious ${obl}`);
  check("siren: some never respond", obl > 0);
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
