// verifyPostArrest.mjs: causal checks for the post-cardiac-arrest state
// (physio/cardiovascular.js's updatePostArrest, read by updateContractility and
// physio/neuro.js) against the real engine, not reconstructed formulas.
// Run: node src/scripts/verifyPostArrest.mjs
import { physio, activePatient } from "../physiology.js";

// Mirrored from cardiovascular.js so the checks can say whether a patient is
// still perfusing. VT is deliberately absent there and so is absent here.
const PERFUSING_IN_TEST = ["sinus", "stemi", "svt", "afib", "flutter", "peakedT", "wideQRS", "junctional", "chb"];

let pass = 0, fail = 0;
const check = (label, ok, info = "") => { (ok ? pass++ : fail++); console.log(`  ${ok ? "PASS" : "FAIL"}  ${label.padEnd(66)} ${info}`); };

// Pinned for the same reason mechanismWiring.mjs pins them: arrestAndRevive
// builds a fresh, separately-randomized patient per arm, so an unpinned trait
// breaks the "nothing differs but the post-arrest state" premise the controlled
// comparison below depends on. It did not show while a fibrillating ventricle's
// oxygen demand was scored at 0.2 and the ATP nadir was flat at 0.853 in both
// arms; once that demand became real the nadir moved with metabolicRate and the
// two arms measured 0.505 and 0.520, past this file's own 0.01 tolerance.
function pinTraitsNeutral(p) {
  if (!p) return;
  p.baroreflexGain = 1; p.metabolicRate = 1; p.painSensitivity = 1; p.vascularReactivity = 1;
  p.setReserveTraits?.({ pulmonaryReserve: 1, renalReserve: 1 });
  p.renalReserve = 1; p.pulmonaryReserve = 1;
  p.fluidKinetics = 1;
  p.hemorrhageVagalSusceptibility = 0;
}

// Arrest the patient for downMin, put a rhythm back the way a shock does, run
// on for watchMin, and hand back the patient at each stage.
// `suppress` runs the control arm: the same arrest, the same revival, with the
// post-arrest state held at zero afterwards. Comparing the two is the only way
// to measure what this term contributes at the far end, because the adrenergic
// surge that follows an arrest scales with the insult too and moves the same
// numbers in the opposite direction.
function arrestAndRevive(downMin, watchMin, suppress = false) {
  const s = { scen: "abdPain", t: 0, doses: [], given: {}, activePatientId: null };
  for (let T = 2; T <= 120; T += 2) { s.t = T; physio(s); if (T === 2) pinTraitsNeutral(activePatient(s)); }
  const before = { ...activePatient(s) };
  let t = 120;
  for (let i = 0; i < (downMin * 60) / 2; i += 1) {
    t += 2; s.t = t; physio(s); activePatient(s).rhythm = "VF";
  }
  const down = { ...activePatient(s) };
  activePatient(s).rhythm = "sinus";
  const marks = [];
  for (let i = 0; i < (watchMin * 60) / 2; i += 1) {
    t += 2; s.t = t; physio(s);
    if (suppress) { const q = activePatient(s); q.arrestStun = 0; q.vasodilation = 0; }
    if ((i + 1) % 30 === 0) marks.push({ ...activePatient(s) });
  }
  return { before, down, marks, after: marks[marks.length - 1] };
}

console.log("[A PATIENT WHO NEVER ARRESTED CARRIES NOTHING]");
{
  const s = { scen: "abdPain", t: 0, doses: [], given: {}, activePatientId: null };
  for (let T = 2; T <= 900; T += 2) { s.t = T; physio(s); }
  const p = activePatient(s);
  check("no stun", (p.arrestStun ?? 0) === 0, String(p.arrestStun ?? 0));
  check("no time since a return of circulation", (p.minSinceRosc ?? 0) === 0, String(p.minSinceRosc ?? 0));
  check("contractility is untouched", p.contractility > 0.9, p.contractility.toFixed(2));
}

console.log("[AN ARREST LEAVES A STUNNED VENTRICLE BEHIND]");
{
  // Five minutes down, because a longer arrest in this engine leaves a
  // ventricle that re-degenerates into VT and the patient is arrested again by
  // the end of the window. That is real behaviour and is asserted on its own
  // below; here the point is the state a surviving rhythm carries.
  const r = arrestAndRevive(5, 15);
  check("the arrest drains myocardial ATP", r.down.atp < r.before.atp - 0.1,
    `${r.before.atp.toFixed(2)} -> ${r.down.atp.toFixed(2)}`);
  check("a stun is set when the rhythm returns", (r.after.arrestStun ?? 0) > 0, (r.after.arrestStun ?? 0).toFixed(2));
  check("it is the depth of the ATP nadir, not a downtime curve",
    Math.abs(r.after.arrestStun - (1 - r.down.atp)) < 0.02,
    `stun ${r.after.arrestStun.toFixed(3)} vs 1-nadir ${(1 - r.down.atp).toFixed(3)}`);
  check("ATP itself recovers on its own fast tau", r.after.atp > 0.95 && r.after.atp > r.down.atp,
    `${r.down.atp.toFixed(2)} -> ${r.after.atp.toFixed(2)}`);
  check("but the stun outlasts that recovery", (r.after.arrestStun ?? 0) > 0.1, (r.after.arrestStun ?? 0).toFixed(2));
  check("the rhythm held, so the clock kept running", PERFUSING_IN_TEST.includes(r.after.rhythm) && r.after.minSinceRosc > 10,
    `${r.after.rhythm}, ${r.after.minSinceRosc.toFixed(1)} min`);
}

console.log("[DEEPER ISCHEMIA MEANS A WORSE STUN, AND IT REACHES CONTRACTILITY]");
{
  // Both sides of the dose-response, and the far-end observable: the same
  // patient, revived at the same moment after the shock, is measurably weaker
  // for having been down longer. Compared against the engine's own
  // contractility rather than an absolute figure, because the adrenergic surge
  // that follows an arrest is large and is modelled separately.
  const short = arrestAndRevive(2, 15);
  const long = arrestAndRevive(5, 15);
  check("both patients still have a rhythm, so the comparison means something",
    PERFUSING_IN_TEST.includes(short.after.rhythm) && PERFUSING_IN_TEST.includes(long.after.rhythm),
    `${short.after.rhythm} / ${long.after.rhythm}`);
  check("a longer arrest drains ATP further", long.down.atp < short.down.atp,
    `${long.down.atp.toFixed(2)} vs ${short.down.atp.toFixed(2)}`);
  check("and leaves a worse stun", long.after.arrestStun > short.after.arrestStun,
    `${long.after.arrestStun.toFixed(2)} vs ${short.after.arrestStun.toFixed(2)}`);
  check("and reaches the vessels as vasoplegia", long.after.vasodilation > short.after.vasodilation,
    `${long.after.vasodilation.toFixed(3)} vs ${short.after.vasodilation.toFixed(3)}`);
  check("nothing exceeds its bounds", long.after.arrestStun <= 1 && long.after.vasodilation <= 1,
    `${long.after.arrestStun.toFixed(2)} / ${long.after.vasodilation.toFixed(2)}`);
}

console.log("[THE STUN DOES NOT UN-HAPPEN WITHIN A CALL]");
{
  // The clinical claim, asserted as an asymmetry: ATP comes back in minutes,
  // the stunning takes days. A term that quietly decayed over a transport leg
  // would make the whole state cosmetic.
  const r = arrestAndRevive(5, 40);
  const earlier = r.marks[4].arrestStun, later = r.after.arrestStun;
  check("the rhythm held for the whole window", PERFUSING_IN_TEST.includes(r.after.rhythm), r.after.rhythm);
  check("still stunned forty minutes on", later > 0.1, later.toFixed(3));
  check("it decays, rather than being frozen", later < earlier, `${earlier.toFixed(4)} -> ${later.toFixed(4)}`);
  check("but barely, across a whole call", later > earlier * 0.9, `${(later / earlier).toFixed(3)} of its value`);
}

console.log("[AGAINST THE SAME ARREST WITHOUT THE TERM]");
{
  // The controlled comparison. Between these two arms nothing differs but the
  // post-arrest state itself, so whatever moves is this term's doing.
  //
  // Note what this measures and what it does not. The term lowers contractility
  // and the pressure against its own control, which is what it is for. It does
  // NOT make the revived patient hypotensive in absolute terms: five minutes
  // down drains myocardial ATP by only 0.15 in this engine, because
  // updateMyocardialOxygen scores a fibrillating ventricle's oxygen demand at
  // 0.2 against a resting coronary supply near 3.5, so the nadir the stun is
  // taken from is shallow; and the adrenergic surge after ROSC carries
  // beta1Tone to five times resting and holds the pressure up. Both are
  // upstream calibration questions of their own, recorded in the plan's defect
  // list, not something this term can settle.
  const withTerm = arrestAndRevive(5, 15);
  const control = arrestAndRevive(5, 15, true);
  check("the control really has no post-arrest state", (control.after.arrestStun ?? 0) === 0
    && (control.after.vasodilation ?? 0) === 0, "stun 0, vasodilation 0");
  check("both arms are in the same rhythm", control.after.rhythm === withTerm.after.rhythm,
    `${withTerm.after.rhythm} / ${control.after.rhythm}`);
  check("both reached the same ATP nadir", Math.abs(withTerm.down.atp - control.down.atp) < 0.01,
    `${withTerm.down.atp.toFixed(3)} / ${control.down.atp.toFixed(3)}`);
  check("the stunned ventricle is weaker than its own control",
    withTerm.after.contractility < control.after.contractility,
    `${withTerm.after.contractility.toFixed(3)} vs ${control.after.contractility.toFixed(3)}`);
  // The pressure is DEFENDED at this stun depth, and that is the right answer
  // rather than a miss: a five percent contractility hit in a patient with an
  // intact baroreflex should not move the mean pressure, and this engine's
  // reflex is closed-loop. The assertion is therefore two-sided: defended here,
  // and not defended once the stun is deep enough that it cannot be.
  check("a shallow stun is still compensated, so the pressure holds",
    Math.abs(withTerm.after.map - control.after.map) < 8,
    `MAP ${Math.round(withTerm.after.map)} vs ${Math.round(control.after.map)}`);
}

console.log("[A DEEP STUN OUTRUNS THE BAROREFLEX]");
{
  // Set the stun directly on a settled patient, which isolates this term from
  // the arrest's own adrenergic surge, and compare against the same patient
  // without it. This is the depth Laurent's 8-hour cardiac index of 2.1 implies,
  // and at it the reflex can no longer hold the pressure.
  function held(stun) {
    const s2 = { scen: "abdPain", t: 0, doses: [], given: {}, activePatientId: null };
    for (let T = 2; T <= 120; T += 2) { s2.t = T; physio(s2); }
    let t2 = 120;
    for (let i = 0; i < 300; i += 1) {
      t2 += 2; s2.t = t2; physio(s2);
      const q = activePatient(s2);
      if (stun > 0) q.arrestStun = stun; else { q.arrestStun = 0; q.vasodilation = 0; }
    }
    return activePatient(s2);
  }
  const deep = held(0.9), none = held(0);
  check("the deeply stunned ventricle is much weaker", deep.contractility < none.contractility * 0.8,
    `${deep.contractility.toFixed(2)} vs ${none.contractility.toFixed(2)}`);
  check("its stroke volume falls", deep.sv < none.sv, `${(deep.sv ?? 0).toFixed(1)} vs ${(none.sv ?? 0).toFixed(1)}`);
  check("and the pressure follows it down", deep.map < none.map - 5,
    `MAP ${Math.round(deep.map)} vs ${Math.round(none.map)}`);
  check("the patient is not killed outright by the term alone", deep.map > 20, `MAP ${Math.round(deep.map)}`);
}

console.log("[A SECOND ARREST KEEPS THE WORSE STUN AND RESTARTS THE CLOCK]");
{
  // Ten minutes down leaves a ventricle that re-degenerates, so this is the
  // engine's own behaviour rather than a contrived case. The stun must survive
  // the second arrest (it is the damage already done) while the clock, which
  // only means "how long since circulation came back", must not.
  const r = arrestAndRevive(10, 15);
  check("the patient did re-arrest", !PERFUSING_IN_TEST.includes(r.after.rhythm), r.after.rhythm);
  check("the stun survives it", (r.after.arrestStun ?? 0) > 0.2, (r.after.arrestStun ?? 0).toFixed(3));
  check("the clock does not", (r.after.minSinceRosc ?? 0) === 0, String(r.after.minSinceRosc ?? 0));
}

console.log("[THE REPERFUSION-INJURY TERM IS NO LONGER INERT]");
{
  // It used to read pat._rosc, a quarter-second timer that reset itself on the
  // line that converted the rhythm, and only on the PEA path. A patient
  // defibrillated out of VF never reached it at all. Both sides: a revived
  // patient's brain injury keeps climbing after the rhythm is back, and a
  // patient who never arrested pays nothing.
  const r = arrestAndRevive(4, 20);
  const control = arrestAndRevive(4, 20, true);
  check("the brain was injured by the arrest", r.marks[0].brainInjury > 0, r.marks[0].brainInjury.toFixed(3));
  // Against its own control again, because neuro.js's recovery branch runs in
  // the same window and is the larger of the two: what the reperfusion term
  // does is slow that recovery, not reverse it.
  check("reperfusion injury measurably slows the brain's recovery",
    r.after.brainInjury > control.after.brainInjury,
    `${r.after.brainInjury.toFixed(4)} vs ${control.after.brainInjury.toFixed(4)}`);
  const s = { scen: "abdPain", t: 0, doses: [], given: {}, activePatientId: null };
  for (let T = 2; T <= 1200; T += 2) { s.t = T; physio(s); }
  check("a patient who never arrested accrues none", (activePatient(s).brainInjury ?? 0) === 0,
    String(activePatient(s).brainInjury ?? 0));
}

console.log(`\n${fail === 0 ? "ALL PASS" : "FAILURES"}: ${pass} passed, ${fail} failed`);
process.exit(fail === 0 ? 0 : 1);
