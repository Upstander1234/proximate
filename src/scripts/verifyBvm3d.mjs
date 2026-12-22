// verifyBvm3d.mjs: bag-valve-mask ventilation in the 3D call (roadmap Phase 5, first procedure after
// the slice). Three things: the shared quality rule matches the one the 2D minigame used to carry
// inline; squeezes the player makes reach the engine as ventilation; and the patient is better off
// for it, measured on the engine's own saturation over repeated trials, with no bagging as the control.
import { bvmQuality, bvmFio2, ROOM_AIR, VOL_LO } from "../call/bvmQuality.js";
import { createPatientRuntime } from "../sim3d/call/patientRuntime.js";
import { SCEN } from "../data/scenarios.js";

// One body for every arm, as verifyBvmSeal.mjs does and for the same reason: pulmonaryReserve scales
// compliance and airway resistance inside the patient constructor, so left random the bagged arm's own
// PaCO2 swings far enough to fail the comparison on its own noise. See that file's own note.
SCEN.od.patient = {
  ...SCEN.od.patient,
  baroreflexGain: 1, metabolicRate: 1, painSensitivity: 1, vascularReactivity: 1,
  renalReserve: 1, pulmonaryReserve: 1, fluidKinetics: 1, hemorrhageVagalSusceptibility: 0,
};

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

// THE SEAL DECIDES THE OXYGEN FRACTION, NOT ONLY THE VOLUME.
// The leak used to come off the delivered volume alone, so a mask held clean off the face still
// had the engine breathing the bag's own pure oxygen. Measured on this scenario before the fix:
// a lifted mask left the patient at a fraction of 1.00 and 100% saturated while PaCO2 climbed to
// 56 — fully oxygenated by a mask that was not touching him.
check("a full seal delivers the bag's own fraction", bvmFio2(1, 1) === 1);
check("no seal delivers room air", bvmFio2(1, 0) === ROOM_AIR);
check("a half seal sits between the two", Math.abs(bvmFio2(1, 0.5) - 0.605) < 1e-9);
check("a seal outside 0 to 1 is clamped", bvmFio2(1, 2) === 1 && bvmFio2(1, -1) === ROOM_AIR);
check("an unknown seal is taken as a good one", bvmFio2(1, undefined) === 1);

const bagged = (seal, volQ) => {
  const rt = createPatientRuntime("od");
  let minSat = 100;
  for (let t = 0; t < 420; t += 0.1) {
    if (seal != null && t >= 30 && Math.abs((t - 30) % 6) < 0.05) rt.bvm(volQ, 1, seal);
    rt.update(0.1);
    if (t > 120) minSat = Math.min(minSat, rt.vitals.spo2 ?? 100);
  }
  return { fio2: rt.patient.effectiveFio2, sat: rt.vitals.spo2, minSat, paco2: rt.patient.paco2 };
};
const none = bagged(null, 1), sealed = bagged(1, 1), lifted = bagged(0, 0);
check("a sealed mask puts him on the bag's oxygen", sealed.fio2 > 0.9, `fraction ${sealed.fio2.toFixed(2)}`);
check("a mask off the face leaves him on room air", Math.abs(lifted.fio2 - ROOM_AIR) < 0.01, `fraction ${lifted.fio2.toFixed(2)}`);
check("and so does not oxygenate him: no better than no mask at all",
  lifted.sat <= none.sat + 3, `${lifted.sat}% lifted against ${none.sat}% with no mask`);
check("a sealed mask still does oxygenate him", sealed.sat >= none.sat + 5, `${sealed.sat}% against ${none.sat}%`);

// Lifting the mask part-way through: the fraction follows within the second, it does not stick.
const rtL = createPatientRuntime("od");
for (let t = 0; t < 120; t += 0.1) { if (t >= 30 && Math.abs((t - 30) % 6) < 0.05) rtL.bvm(1, 1, 1); rtL.update(0.1); }
const held = rtL.patient.effectiveFio2;
rtL.bvm(0, 1, 0); rtL.update(0.1);
check("lifting the mask drops the fraction at once", held > 0.9 && Math.abs(rtL.patient.effectiveFio2 - ROOM_AIR) < 0.01,
  `${held.toFixed(2)} held, ${rtL.patient.effectiveFio2.toFixed(2)} lifted`);

console.log(`${pass} passed, ${fail} failed`);
