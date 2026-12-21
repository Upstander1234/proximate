// verifyDriver.mjs: checks for src/sim3d/traffic/driver.js. Run: node src/scripts/verifyDriver.mjs
import { mulberry32 } from "../mapGraph.js";
import {
  drawDriver, driverParams, idmAccel, sirenWeights, drawSirenReaction, dopplerFactor,
  fatigueBacEquivalent, crashRelativeRisk, IDM_BASE, BASE_REACTION_S, BASE_SDLP_M,
} from "../sim3d/traffic/driver.js";

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log("FAIL", m); } };
const near = (a, b, tol) => Math.abs(a - b) <= tol;
const sober = { bac: 0, hoursAwake: 8, phone: false, age: 40, aggression: 0, musicLoud: false, urgency: 0 };
const v = 13.4; // 30 mph

// Neutral driver reproduces the cited base values.
const p0 = driverParams(sober, v);
ok(near(p0.T, IDM_BASE.T, 1e-9) && near(p0.reaction, BASE_REACTION_S, 1e-9) && near(p0.sdlp, BASE_SDLP_M, 1e-9) && near(p0.v0, v, 1e-9), "neutral driver = base params");
// Fatigue anchors: 17 h -> 0.05, 24 h -> 0.10, 8 h -> 0.
ok(near(fatigueBacEquivalent(17), 0.05, 1e-9) && near(fatigueBacEquivalent(24), 0.10, 1e-9) && fatigueBacEquivalent(8) === 0, "fatigue BAC equivalence");
// Alcohol worsens reaction, wander and lapses; sober does not.
const drunk = driverParams({ ...sober, bac: 0.12 }, v);
ok(drunk.reaction > p0.reaction + 0.2 && drunk.sdlp > p0.sdlp + 0.05 && drunk.lapsePerMin > 5 * p0.lapsePerMin, "drunk impaired");
ok(near(driverParams({ ...sober, bac: 0.05 }, v).sdlp - p0.sdlp, 0.024, 1e-9), "SDLP +2.4 cm at 0.05");
// 24 h awake sober is about as impaired as 0.10 BAC rested (same reaction term).
ok(near(driverParams({ ...sober, hoursAwake: 24 }, v).sdlp, driverParams({ ...sober, bac: 0.10 }, v).sdlp, 1e-9), "24 h awake ~ 0.10");
// Phone: +0.25 s and frequent lapses.
const ph = driverParams({ ...sober, phone: true }, v);
ok(near(ph.reaction - p0.reaction, 0.25, 1e-9) && ph.lapsePerMin > 4, "phone");
// Aggression: faster, shorter headway; calm: slower, longer.
const ag = driverParams({ ...sober, aggression: 2 }, v), calm = driverParams({ ...sober, aggression: -2 }, v);
ok(ag.v0 > v && ag.T < IDM_BASE.T && calm.v0 < v && calm.T > IDM_BASE.T, "aggression two-sided");
// Relative risk table endpoints and monotonic.
ok(crashRelativeRisk(0) === 1 && near(crashRelativeRisk(0.08), 2.69, 1e-9) && crashRelativeRisk(0.09) > 2.69 && crashRelativeRisk(0.09) < 4.79, "RR table");

// IDM: free road accelerates at a from rest, zero at v0; brakes hard when closing on a stopped leader.
ok(near(idmAccel(p0, 0, Infinity, 0), p0.a, 1e-9) && near(idmAccel(p0, p0.v0, Infinity, 0), 0, 1e-9), "IDM free road");
ok(idmAccel(p0, 13, 10, 13) < -3, "IDM brakes for stopped leader");
{ const se = (p0.s0 + 10 * p0.T) / Math.sqrt(1 - Math.pow(10 / p0.v0, 4)); ok(Math.abs(idmAccel(p0, 10, se, 0)) < 1e-9, "IDM zero accel at its equilibrium gap"); }
// IDM simulation: follower behind a leader that stops never collides (sober).
{
  let xL = 50, vL = 13, x = 0, vF = 13, minGap = Infinity;
  for (let t = 0; t < 40; t += 0.05) {
    vL = t > 5 ? Math.max(0, vL - 4 * 0.05) : vL;
    xL += vL * 0.05;
    const gap = xL - x - 4.5;
    vF = Math.max(0, vF + idmAccel(p0, vF, gap, vF - vL) * 0.05);
    x += vF * 0.05; minGap = Math.min(minGap, gap);
  }
  ok(minGap > 0.5, `IDM no collision (min gap ${minGap.toFixed(2)})`);
}

// Siren weights: sober = base, impaired shifts toward freeze/oblivious, sums to 1.
const w0 = sirenWeights(sober), wd = sirenWeights({ ...sober, bac: 0.12, phone: true });
ok(near(w0.pullRight, 0.7, 1e-9) && near(w0.freeze, 0.15, 1e-9), "sober siren weights = base");
ok(wd.oblivious > w0.oblivious && wd.freeze > w0.freeze && near(wd.pullRight + wd.freeze + wd.oblivious, 1, 1e-9), "impaired siren weights shift");
{
  const rng = mulberry32(7); const n = 20000; const c = { pullRight: 0, freeze: 0, oblivious: 0 };
  for (let i = 0; i < n; i++) c[drawSirenReaction(rng, sober)]++;
  ok(near(c.pullRight / n, 0.7, 0.015) && near(c.freeze / n, 0.15, 0.01), "siren draw frequencies");
}

// Population draws: deterministic by seed; night has more drinkers than day; ranges sane.
{
  const a = drawDriver(mulberry32(3), { hour: 23 }), b = drawDriver(mulberry32(3), { hour: 23 });
  ok(JSON.stringify(a) === JSON.stringify(b), "deterministic draw");
  const count = (hour) => { const r = mulberry32(11); let k = 0; for (let i = 0; i < 20000; i++) if (drawDriver(r, { hour }).bac > 0) k++; return k / 20000; };
  const night = count(23), day = count(12);
  ok(near(night, 0.083, 0.01) && near(day, 0.011, 0.004), `alcohol prevalence night ${night} day ${day}`);
  const r = mulberry32(5); let bad = 0;
  for (let i = 0; i < 5000; i++) { const d = drawDriver(r, { hour: i % 24 }); const p = driverParams(d, v); if (!(d.age >= 16 && d.age <= 90 && d.hoursAwake >= 0 && d.hoursAwake < 24 && p.v0 > 0 && p.T > 0 && Number.isFinite(p.lapsePerMin))) bad++; }
  ok(bad === 0, "draw ranges");
}

// Doppler: approaching source raises pitch, receding lowers it, co-moving = 1, perpendicular = 1.
{
  const f1 = dopplerFactor([0, 0, 0], [0, 0, 20], [0, 0, 100], [0, 0, 0]);
  const f2 = dopplerFactor([0, 0, 0], [0, 0, -20], [0, 0, 100], [0, 0, 0]);
  ok(near(f1, 343 / 323, 1e-9) && near(f2, 343 / 363, 1e-9), "Doppler approach/recede");
  ok(near(dopplerFactor([0, 0, 0], [0, 0, 20], [0, 0, 5], [0, 0, 20]), 1, 1e-9), "Doppler co-moving listener = 1");
  ok(near(dopplerFactor([0, 0, 0], [20, 0, 0], [0, 0, 50], [0, 0, 0]), 1, 1e-9), "Doppler perpendicular = 1");
  ok(near(dopplerFactor([0, 0, 0], [0, 0, 0], [0, 0, 50], [0, 0, -20]), 363 / 343, 1e-9), "Doppler moving listener");
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
