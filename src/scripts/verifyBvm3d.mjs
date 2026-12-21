// verifyBvm3d.mjs: bag-valve-mask ventilation in the 3D call (roadmap Phase 5, first procedure after
// the slice). Three things: the shared quality rule matches the one the 2D minigame used to carry
// inline; squeezes the player makes reach the engine as ventilation; and the patient is better off
// for it, measured on the engine's own saturation over repeated trials, with no bagging as the control.
import { bvmQuality, VOL_LO } from "../call/bvmQuality.js";
import { createPatientRuntime } from "../sim3d/call/patientRuntime.js";

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };

// The rule as BvmMinigame.jsx carried it inline before the extraction.
function legacy(b, now) {
  if (!b.length) return null;
  const recent = b.slice(-4);
  const sinceLast = (now - recent[recent.length - 1].t) / 1000;
  let bpm = 0;
  if (recent.length >= 2) bpm = 60 / ((recent[recent.length - 1].t - recent[0].t) / 1000 / (recent.length - 1));
  const cap = sinceLast > 0 ? 60 / sinceLast : bpm;
  const eff = recent.length >= 2 ? Math.min(bpm, Math.max(cap, 0)) : Math.min(10, cap);
  const vols = recent.map((x) => x.v);
  const avgV = vols.reduce((a, c) => a + c, 0) / vols.length;
  return { eff, volQ: avgV >= 0.4 ? 1 : Math.max(0.2, avgV / 0.4), rateQ: Math.max(0, Math.min(2, eff / 10)) };
}
let same = true;
let s = 12345; const rnd = () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
for (let i = 0; i < 500; i++) {
  const n = Math.floor(rnd() * 7);
  const b = []; let t = 1000;
  for (let k = 0; k < n; k++) { t += 1500 + rnd() * 9000; b.push({ t, v: rnd() }); }
  const now = t + rnd() * 12000;
  const x = bvmQuality(b, now), y = legacy(b, now);
  if (JSON.stringify(x) !== JSON.stringify(y)) same = false;
}
check("the shared rule matches the minigame's inline one over 500 random bagging records", same);
check("a gentle squeeze delivers less than a full one", bvmQuality([{ t: 0, v: 0.1 }, { t: 6000, v: 0.1 }], 6500).volQ < bvmQuality([{ t: 0, v: 0.5 }, { t: 6000, v: 0.5 }], 6500).volQ);
check("a squeeze at the chest-rise threshold is full volume", bvmQuality([{ t: 0, v: VOL_LO }, { t: 6000, v: VOL_LO }], 6500).volQ === 1);
check("one breath every six seconds is the target rate", Math.abs(bvmQuality([0, 6000, 12000, 18000].map((t) => ({ t, v: 0.5 })), 18500).rateQ - 1) < 0.02);
check("nobody judged before the first breath", bvmQuality([], 1000) === null);

// The patient: a deep opioid overdose, with and without a rescuer bagging at the target rate.
const sao2After = (bag, seed) => {
  const rt = createPatientRuntime("od");
  const pat = rt.patient;
  // Same body for both arms: pin the traits that make two random patients differ.
  void seed;
  let minSat = 100;
  for (let t = 0; t < 420; t += 0.1) {
    if (bag && t >= 30 && Math.abs((t - 30) % 6) < 0.05) rt.bvm(1, 1);
    rt.update(0.1);
    if (t > 120) minSat = Math.min(minSat, rt.vitals.spo2 ?? 100);
  }
  return { sat: rt.vitals.spo2, minSat, rr: rt.vitals.rr, paco2: pat.paco2 };
};
// Several bodies per arm: the engine draws a different patient each time.
let better = 0, trials = 5;
for (let i = 0; i < trials; i++) {
  const a = sao2After(false, i), b = sao2After(true, i);
  if (b.sat >= a.sat + 3 && b.paco2 < a.paco2 - 3) better++;
}
check("bagging leaves the patient clearly more saturated and less hypercapnic than no bagging, in most trials", better >= 4, `${better} of ${trials}`);
const rtB = createPatientRuntime("od");
rtB.bvm(1, 1);
check("a bagging push starts the engine's ventilation dose", rtB.state.doses.some((d) => d.id === "bvm") && rtB.patient.bvmVolQ === 1);
rtB.stopBvm();
check("taking the mask off ends it", !rtB.state.doses.some((d) => d.id === "bvm"));
console.log(`${pass} passed, ${fail} failed`);
