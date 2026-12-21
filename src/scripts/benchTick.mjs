// Regression benchmark: measure one physiology engine tick cost
import { physio, activePatient } from "../physiology.js";
import { SCEN } from "../data/scenarios.js";

// Stochastic RNG seed, copied verbatim from verifyTickSize.mjs
function seed(n) {
  let a = n >>> 0;
  Math.random = () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// One sim: { scen, t, doses, given, activePatientId }
function buildSim(scenKey) {
  if (!(scenKey in SCEN)) {
    console.log(`skip ${scenKey}`);
    return null;
  }
  const s = { scen: scenKey, t: 0, doses: [], given: {}, activePatientId: null };
  seed(12345);
  // warm-up 600 ticks (60 s of scene time)
  for (let i = 1; i <= 600; i++) {
    s.t = +(s.t + 0.1).toFixed(3);
    physio(s);
  }
  return s;
}

// Time 600 ticks one by one, record durations
function timeTicks(sim) {
  const durs = [];
  for (let i = 1; i <= 600; i++) {
    const t0 = performance.now();
    sim.t = +(sim.t + 0.1).toFixed(3);
    physio(sim);
    const t1 = performance.now();
    durs.push(t1 - t0);
  }
  return durs;
}

// Percentile helper: sort ascending, take element at index Math.min(n-1, Math.floor(p*n))
function percentile(durs, p) {
  const sorted = [...durs].sort((a, b) => a - b);
  const n = sorted.length;
  const idx = Math.min(n - 1, Math.floor(p * n));
  return sorted[idx];
}

// Build 4 independent od sims, warm each 600 ticks, then time 600 rounds
// where one round ticks all 4 sims once
function timeFourPatients() {
  const sims = [];
  for (let i = 0; i < 4; i++) {
    sims.push(buildSim("od"));
  }
  if (sims.some(s => s === null)) return null;

  const durs = [];
  for (let round = 0; round < 600; round++) {
    const t0 = performance.now();
    sims.forEach(s => {
      s.t = +(s.t + 0.1).toFixed(3);
      physio(s);
    });
    const t1 = performance.now();
    durs.push(t1 - t0);
  }
  return durs;
}

// Main
const scenarioKeys = Object.keys(SCEN);
const measuredKeys = ["od", "anaph", "baseline"];
const toMeasure = new Set();

for (const k of scenarioKeys) {
  if (k === "od" || k === "anaph" || k === "baseline") {
    toMeasure.add(k);
  }
}
// Add first 5 keys not already in the list
let added = 0;
for (const k of scenarioKeys) {
  if (!toMeasure.has(k)) {
    toMeasure.add(k);
    added++;
    if (added >= 5) break;
  }
}

const cases = {};

for (const key of toMeasure) {
  const sim = buildSim(key);
  if (sim === null) continue;
  const durs = timeTicks(sim);
  cases[key] = {
    mean: durs.reduce((a, b) => a + b, 0) / durs.length,
    p50: percentile(durs, 0.5),
    p95: percentile(durs, 0.95),
    p99: percentile(durs, 0.99),
    max: Math.max(...durs),
  };
}

// 4 patients case
const fourDurs = timeFourPatients();
if (fourDurs) {
  cases["4 patients"] = {
    mean: fourDurs.reduce((a, b) => a + b, 0) / fourDurs.length,
    p50: percentile(fourDurs, 0.5),
    p95: percentile(fourDurs, 0.95),
    p99: percentile(fourDurs, 0.99),
    max: Math.max(...fourDurs),
  };
}

// Output
for (const [caseName, stats] of Object.entries(cases)) {
  console.log(
    `${caseName} mean=${stats.mean.toFixed(3)} p50=${stats.p50.toFixed(3)} p95=${stats.p95.toFixed(3)} p99=${stats.p99.toFixed(3)} max=${stats.max.toFixed(3)}`
  );
}

// worst p95 over all cases
let worstP95 = 0, worstCase = "";
for (const [name, stats] of Object.entries(cases)) {
  if (stats.p95 > worstP95) { worstP95 = stats.p95; worstCase = name; }
}
console.log(`worst p95=${worstP95.toFixed(3)} ms over ${worstCase}`);

process.exit(0);
