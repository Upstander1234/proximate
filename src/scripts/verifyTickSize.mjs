// Regression for open bug A (2026-12-01): the game ticks dt = 0.1*speed s,
// but every other suite steps >= 1 s. At dt=0.1 the full-loop ODE used to
// take EDV/ESV over a window shorter than one beat, so SV and CO collapsed to
// ~0 (chest 0.00 vs 5.18 L/min). This checks that a small tick and a 1 s tick
// give the same cardiac output, pressure and SpO2 after 60 s of scene time.
// Scenarios that arrest or run torsades within the minute are excluded: their
// rhythm timing is stochastic, so the two runs legitimately diverge.
//
// Run: node src/scripts/verifyTickSize.mjs
import { physio, activePatient } from "../physiology.js";
import { SCEN } from "../data/scenarios.js";

// Stochastic within 60 s: arrest timing (fbao, respArrest, choking40,
// rocuroniumOverdose), torsades onset (acquiredLongQT), random apnea spells
// (pertussisInfant). Each was checked by hand to agree across dt before then.
const SKIP = new Set(["fbao", "respArrest", "acquiredLongQT", "choking40", "rocuroniumOverdose", "pertussisInfant"]);
const T = 60;

// Both runs see the same random stream (per-patient trait draws, rhythm
// hazards), so any difference is the tick size and not a different patient.
function seed(n) {
  let a = n >>> 0;
  Math.random = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

function run(scen, dt) {
  seed(12345);
  const s = { scen, t: 0, doses: [], given: {}, activePatientId: null };
  let v;
  for (let i = 1; i * dt <= T + 1e-9; i++) {
    s.t = +(i * dt).toFixed(3); v = physio(s);
    if (i === 1) activePatient(s).hemorrhageVagalSusceptibility = 0;
  }
  return { co: activePatient(s).co, sbp: v.sbp, spo2: v.spo2 ?? v.sao2 };
}

let passed = 0, failed = 0;
for (const key of Object.keys(SCEN)) {
  if (SKIP.has(key)) continue;
  const small = run(key, 0.1), big = run(key, 1);
  const coOk = big.co < 0.3 || Math.abs(small.co / big.co - 1) <= 0.3;
  const sbpOk = Math.abs((small.sbp ?? 0) - (big.sbp ?? 0)) <= 20;
  const spo2Ok = Math.abs((small.spo2 ?? 0) - (big.spo2 ?? 0)) <= 8;
  if (coOk && sbpOk && spo2Ok) passed++;
  else {
    failed++;
    console.log(`  FAIL ${key}: co ${small.co?.toFixed(2)} vs ${big.co?.toFixed(2)}, sbp ${small.sbp} vs ${big.sbp}, spo2 ${small.spo2} vs ${big.spo2}`);
  }
}
console.log(`${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
