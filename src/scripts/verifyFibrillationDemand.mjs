// verifyFibrillationDemand.mjs: causal checks for the fibrillating ventricle's
// oxygen demand (physio/cardiovascular.js's updateMyocardialOxygen) against the
// real engine, not reconstructed formulas.
// Run: node src/scripts/verifyFibrillationDemand.mjs
import { physio, activePatient } from "../physiology.js";

let pass = 0, fail = 0;
const check = (label, ok, info = "") => { (ok ? pass++ : fail++); console.log(`  ${ok ? "PASS" : "FAIL"}  ${label.padEnd(68)} ${info}`); };

// Hold a rhythm and report the patient at each minute mark. The rhythm is
// re-asserted every tick because the engine will otherwise move it.
function hold(rhythm, minutes) {
  const s = { scen: "abdPain", t: 0, doses: [], given: {}, activePatientId: null };
  for (let T = 2; T <= 120; T += 2) { s.t = T; physio(s); }
  const before = { ...activePatient(s) };
  let t = 120;
  const marks = [];
  for (let i = 0; i < (minutes * 60) / 2; i += 1) {
    t += 2; s.t = t; physio(s);
    if (rhythm) activePatient(s).rhythm = rhythm;
    if ((i + 1) % 30 === 0) marks.push({ ...activePatient(s) });
  }
  return { before, marks, after: marks[marks.length - 1] };
}
// Minutes until myocardial ATP reaches its floor, or null if it never does.
const floorAt = (marks) => {
  const i = marks.findIndex((m) => (m.atp ?? 1) <= 0.03);
  return i < 0 ? null : i + 1;
};

console.log("[A PERFUSING PATIENT IS UNTOUCHED]");
{
  const r = hold(null, 20);
  check("myocardial ATP stays full", (r.after.atp ?? 0) > 0.99, (r.after.atp ?? 0).toFixed(3));
  check("the oxygen balance stays positive", (r.after.myoO2Balance ?? 0) > 0, (r.after.myoO2Balance ?? 0).toFixed(2));
  check("demand is the pumping term, well above any floor",
    (r.after.myoO2Balance ?? 0) < 3.5, (r.after.myoO2Balance ?? 0).toFixed(2));
}

console.log("[FIBRILLATION COSTS MORE THAN ASYSTOLE]");
{
  // The whole point. Both rhythms produce no output at all, so the pumping term
  // is zero in each and only the floor separates them. Monroe and French
  // measured the fibrillating ventricle at 4.6 to 14.6 cc/100 g/min against the
  // arrested heart's 2, so fibrillation must be the more expensive of the two.
  const vf = hold("VF", 12);
  const asys = hold("asystole", 12);
  check("fibrillation runs a bigger oxygen deficit",
    (vf.marks[2].myoO2Balance ?? 0) < (asys.marks[2].myoO2Balance ?? 0),
    `${(vf.marks[2].myoO2Balance ?? 0).toFixed(2)} vs ${(asys.marks[2].myoO2Balance ?? 0).toFixed(2)}`);
  check("the fibrillating floor sits near the measured 0.58 to 1.80 band",
    -(vf.marks[2].myoO2Balance ?? 0) > 0.5 && -(vf.marks[2].myoO2Balance ?? 0) < 1.9,
    (-(vf.marks[2].myoO2Balance ?? 0)).toFixed(2));
  check("asystole keeps its basal floor near 0.2",
    Math.abs(-(asys.marks[2].myoO2Balance ?? 0) - 0.2) < 0.05,
    (-(asys.marks[2].myoO2Balance ?? 0)).toFixed(3));
  check("so the fibrillating heart empties sooner than the asystolic one",
    (vf.marks[5].atp ?? 1) < (asys.marks[5].atp ?? 1),
    `at 6 min: ${(vf.marks[5].atp ?? 0).toFixed(2)} vs ${(asys.marks[5].atp ?? 0).toFixed(2)}`);
}

console.log("[THE CLOCK IS THE ONE THE CLINICAL PICTURE IMPLIES]");
{
  // Before this change a fibrillating heart with no coronary flow took about
  // 33 minutes to empty, which left a shockable myocardium for half an hour.
  // Both sides are asserted: it has to empty within the window an untreated VF
  // arrest actually has, and it must not empty so fast that a crew arriving in
  // the first few minutes finds nothing to work with.
  const vf = hold("VF", 20);
  const at = floorAt(vf.marks);
  check("an untreated fibrillating heart does empty", at !== null, at === null ? "never" : `${at} min`);
  check("and does so inside the window untreated VF has", at !== null && at <= 15, `${at} min`);
  check("but not before a crew could reach it", at !== null && at >= 6, `${at} min`);
  check("it still has most of its reserve at three minutes", (vf.marks[2].atp ?? 0) > 0.5,
    (vf.marks[2].atp ?? 0).toFixed(2));
}

console.log("[DISTENSION RAISES THE COST, WHICH IS THE PAPER'S OWN FINDING]");
{
  // Monroe and French's central result: as the fibrillating ventricle was
  // distended its oxygen consumption rose from 4.6 to 14.6, while the arrested
  // heart's stayed flat however far it was distended. So the fibrillating
  // floor here must move with ventricular volume, and the asystolic one must
  // not. Measured on the same engine both ways rather than asserted.
  const vf = hold("VF", 8);
  const asys = hold("asystole", 8);
  const vfEarly = -(vf.marks[0].myoO2Balance ?? 0), vfLate = -(vf.marks[3].myoO2Balance ?? 0);
  check("the fibrillating ventricle does distend", vf.marks[3].edv > vf.before.edv,
    `${Math.round(vf.before.edv)} -> ${Math.round(vf.marks[3].edv)} mL`);
  check("its demand is above the slack end once it has", vfLate > 0.58, vfLate.toFixed(3));
  check("and above where it started", vfLate >= vfEarly, `${vfEarly.toFixed(3)} -> ${vfLate.toFixed(3)}`);
  check("the arrested heart's does not move with volume",
    Math.abs(-(asys.marks[3].myoO2Balance ?? 0) - -(asys.marks[0].myoO2Balance ?? 0)) < 0.02,
    `${(-(asys.marks[0].myoO2Balance ?? 0)).toFixed(3)} -> ${(-(asys.marks[3].myoO2Balance ?? 0)).toFixed(3)}`);
  check("nothing exceeds the measured distended end", vfLate <= 1.81, vfLate.toFixed(3));
}

console.log(`\n${fail === 0 ? "ALL PASS" : "FAILURES"}: ${pass} passed, ${fail} failed`);
process.exit(fail === 0 ? 0 : 1);
