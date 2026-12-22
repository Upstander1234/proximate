// verifyWaking.mjs: the patient half of A6 (docs/design/3d.md) — waking after naloxone, precipitated
// withdrawal, nausea and vomiting, re-sedation, and whether he has the capacity to refuse. Everything
// the patient experiences is driven through the REAL physiology engine (physio()/giveDose() and the
// 3D call's own patientRuntime), never through a reconstruction of its formulas: the numbers below
// are what the engine said when this was built.
// The family, the withholding gate, the refusal record and the visible signs are in
// verifyWakingPeople.mjs.
import { physio, activePatient, giveDose } from "../physiology.js";
import { seedPastDose } from "../physio/pk.js";
import { createPatientRuntime } from "../sim3d/call/patientRuntime.js";
import { capacity, leaveDrive, CAPACITY, REFUSE_AT } from "../sim3d/call/refusal.js";

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };

/** The 3D call's own runtime, on scene, optionally given naloxone once. */
function call({ id = null, dose = 0, at = 120, seconds = 900, reassureAt = null, dependence = null } = {}) {
  const rt = createPatientRuntime("od");
  rt.arrive();
  if (dependence != null) rt.patient.opioidDependence = dependence;
  const changes = [];
  let given = false, reassured = false;
  const peak = { wd: 0, agit: 0, pupil: 0, hr: 0, sbp: 0 };
  const end = {};
  const trough = { mu: 1, supp: 1 };
  for (let i = 0; i < seconds * 10; i++) {
    rt.update(0.1);
    const t = rt.state.t;
    if (id && !given && t >= at) { given = true; rt.give(id, dose); }
    if (reassureAt != null && !reassured && t >= reassureAt) { reassured = true; rt.refusal.reassure(1); }
    const p = rt.patient;
    peak.wd = Math.max(peak.wd, p.opioidWithdrawal || 0);
    peak.agit = Math.max(peak.agit, p.agitation || 0);
    peak.pupil = Math.max(peak.pupil, rt.pres.pupilMm);
    peak.hr = Math.max(peak.hr, p.hr || 0);
    peak.sbp = Math.max(peak.sbp, p.sbp || 0);
    trough.mu = Math.min(trough.mu, p.opioidMiosis || 0);
    trough.supp = Math.min(trough.supp, p.respDriveSuppression || 0);
    for (const c of rt.takeChanges()) changes.push({ t, ...c });
    end.hr = p.hr; end.sbp = p.sbp;
  }
  return { rt, changes, peak, end, trough, pat: rt.patient, v: rt.vitals };
}

// ---- the condition declares a dependent patient -----------------------------------------------
{
  const rt = createPatientRuntime("od");
  rt.update(0.1);
  check("the overdose patient arrives opioid-dependent (the condition declares it)",
    rt.patient.opioidDependence > 0.5, `dependence ${rt.patient.opioidDependence}`);
  check("nothing has withdrawn him yet, so there is no withdrawal to show",
    (rt.patient.opioidWithdrawal || 0) < 0.01, (rt.patient.opioidWithdrawal || 0).toFixed(3));
}

// ---- he wakes when he should, and not when he should not --------------------------------------
const untreated = call({ seconds: 900 });
check("left alone he does not wake up", untreated.v._cons !== "awake", untreated.v._cons);
check("left alone his opioid is still on the receptor", untreated.pat.opioidMiosis > 0.6, untreated.pat.opioidMiosis.toFixed(3));

const nasal = call({ id: "naloxone_in", dose: 4 });
check("4 mg intranasal naloxone wakes him", nasal.v._cons === "awake", nasal.v._cons);
check("and takes the opioid off the receptor", nasal.trough.mu < 0.15, nasal.trough.mu.toFixed(3));
check("waking is reported to the scene once, as a change", nasal.changes.filter((c) => c.kind === "woke").length === 1);
const woke = nasal.changes.find((c) => c.kind === "woke");
check("he wakes inside the first five minutes of the dose", woke && woke.t > 120 && woke.t < 420, woke && `${woke.t.toFixed(0)} s`);
check("left alone, nothing reports him waking", !untreated.changes.some((c) => c.kind === "woke"));

// ---- precipitated withdrawal ------------------------------------------------------------------
check("a full nasal reversal of a dependent user precipitates real withdrawal",
  nasal.peak.wd > 0.45, nasal.peak.wd.toFixed(3));
check("it reaches the behavioral observable: he is agitated",
  nasal.peak.agit > 0.4, nasal.peak.agit.toFixed(2));
// Compared at the SAME point in the call, not at each arm's own peak: the untreated arm's heart
// rate peaks on a transient in the first seconds, which is not the thing being measured. The
// pressure rise is much the larger of the two, because the surge enters as a non-baroreflex drive
// and the baroreflex then takes most of the chronotropic half back off again — a real property of
// this engine's loop and the same net-out its norepinephrine work already documents, not a missing
// tachycardia.
check("and the autonomic one: rate and pressure up on the noradrenergic surge",
  nasal.end.hr > untreated.end.hr + 2 && nasal.end.sbp > untreated.end.sbp + 8,
  `hr ${untreated.end.hr.toFixed(0)} -> ${nasal.end.hr.toFixed(0)}, sbp ${untreated.end.sbp.toFixed(0)} -> ${nasal.end.sbp.toFixed(0)}`);
check("and the pupils go wider than merely un-narcotized",
  nasal.peak.pupil > 3.8, `${nasal.peak.pupil.toFixed(2)} mm`);
check("left alone, an opioid simply wearing off is barely a withdrawal at all",
  untreated.peak.wd < 0.1, untreated.peak.wd.toFixed(3));

// Two-sided on the dependence itself: the same reversal of a patient who is not dependent.
const naive = call({ id: "naloxone_in", dose: 4, dependence: 0 });
// The naive arm is not at zero agitation: this engine's own sympathetic and hypoxia terms give any
// reversed overdose patient about 0.12, which was there before withdrawal existed. What matters is
// that NONE of it is withdrawal, and that the dependent patient is several times more agitated.
check("the same dose in a patient who is NOT dependent precipitates nothing",
  naive.peak.wd === 0 && naive.peak.agit < nasal.peak.agit * 0.4,
  `wd ${naive.peak.wd.toFixed(3)}, agit ${naive.peak.agit.toFixed(2)} vs ${nasal.peak.agit.toFixed(2)}`);
check("but it still reverses him", naive.v._cons === "awake" && naive.trough.mu < 0.15,
  `${naive.v._cons}, mu ${naive.trough.mu.toFixed(3)}`);

// Titration. The whole reason the dose is given in increments.
const tiny = call({ id: "naloxone_iv", dose: 0.04 });
const bolus = call({ id: "naloxone_iv", dose: 0.4 });
check("a titrated 0.04 mg increment produces measurably less withdrawal than a 4 mg nasal dose",
  tiny.peak.wd < nasal.peak.wd * 0.6, `${tiny.peak.wd.toFixed(3)} vs ${nasal.peak.wd.toFixed(3)}`);
check("and less agitation with it", tiny.peak.agit < nasal.peak.agit * 0.6,
  `${tiny.peak.agit.toFixed(2)} vs ${nasal.peak.agit.toFixed(2)}`);
check("a full-reversal IV bolus is the worst of the three: fastest displacement, biggest surge",
  bolus.peak.wd > nasal.peak.wd, `${bolus.peak.wd.toFixed(3)} vs ${nasal.peak.wd.toFixed(3)}`);
check("the titrated increment leaves him short of fully reversed, which is the trade",
  tiny.trough.mu > 0.4, tiny.trough.mu.toFixed(3));

// ---- nausea and vomiting reach the airway -------------------------------------------------------
check("withdrawal makes him vomit", nasal.pat.withdrawalEmesis > 0, `${nasal.pat.withdrawalEmesis} episodes`);
check("and it is in his airway, on the same field suction treats",
  nasal.pat.airwayFluid >= 0.25, nasal.pat.airwayFluid.toFixed(2));
check("the scene is told about it", nasal.changes.some((c) => c.kind === "vomit" && c.cause === "withdrawal"));
check("the stomach is finite: it does not vomit forever",
  nasal.pat.withdrawalEmesis <= 3 && (nasal.pat._vomitReserve ?? 3) === 0,
  `${nasal.pat.withdrawalEmesis} of a reserve of 3, ${nasal.pat._vomitReserve} left`);
check("a titrated reversal does not make him vomit at all",
  (tiny.pat.withdrawalEmesis || 0) === 0 && (tiny.pat.airwayFluid || 0) === 0);
check("left alone he does not vomit from withdrawal", (untreated.pat.withdrawalEmesis || 0) === 0);

// ---- re-sedation ---------------------------------------------------------------------------------
// The engine's own fentanyl clears faster than naloxone does, so this patient cannot re-narcotize
// inside the call however long it runs: that is a real property of these two drugs' kinetics, and it
// is the "does not re-sedate" side of the check.
{
  const long = call({ id: "naloxone_in", dose: 4, seconds: 1800 });
  const p = long.pat;
  check("with naloxone outlasting the opioid he does not go back under",
    long.v._cons === "awake" && !long.changes.some((c) => c.kind === "wentUnder"), long.v._cons);
  check("and the block only deepens as the fentanyl clears",
    p.opioidBlockade > 0.9 && p.opioidMiosis < 0.06,
    `blockade ${p.opioidBlockade.toFixed(3)}, mu ${p.opioidMiosis.toFixed(3)}`);
}
// The other way round: an opioid that outlasts the antagonist. Driven on the real engine with a
// depot-sized morphine load, whose slow effect-site equilibration (keo 0.04, t1/2ke0 ~17 min) is
// still climbing while a small naloxone increment is already clearing.
{
  const s = { scen: "od", t: 0, doses: [], given: {}, done: {}, activePatientId: null, fired: {} };
  physio(s);
  const pat = activePatient(s);
  const step = (sec) => { for (let i = 0; i < sec * 10; i++) { s.t = +(s.t + 0.1).toFixed(3); physio(s); } };
  step(1);
  pat.drugInstances.length = 0;                       // the scenario's own fentanyl, swapped for a depot
  pat.drugInstances.push(seedPastDose(pat, "morphine", 150, 1));
  step(59);
  giveDose(s, { id: "naloxone_iv", at: s.t, amount: 0.4 });
  step(120);
  const best = { mu: pat.opioidMiosis, supp: pat.respDriveSuppression, blk: pat.opioidBlockade };
  step(1800);
  const worse = { mu: pat.opioidMiosis, supp: pat.respDriveSuppression, blk: pat.opioidBlockade };
  check("when the antagonist clears first, the block fades",
    worse.blk < best.blk - 0.05, `${best.blk.toFixed(3)} -> ${worse.blk.toFixed(3)}`);
  // A small rise in occupancy, and a near-doubling of the respiratory suppression it buys: the
  // receptor is already well up its own concentration-effect curve here, so the dangerous half of
  // re-narcotization shows in the breathing long before it shows in the occupancy.
  check("the opioid comes back onto the receptor",
    worse.mu > best.mu + 0.015, `mu ${best.mu.toFixed(3)} -> ${worse.mu.toFixed(3)}`);
  check("and his breathing is suppressed again: real re-narcotization",
    worse.supp > best.supp * 1.4, `suppression ${best.supp.toFixed(3)} -> ${worse.supp.toFixed(3)}`);
}

// ---- capacity, both sides ------------------------------------------------------------------------
check("awake, clear-headed and oxygenated: he can decide",
  capacity({ _cons: "awake", spo2: 98, agitation: 0.2 }, { sedationDepth: 0.01 }).has);
for (const [name, v, p] of [
  ["still unconscious", { _cons: "unconscious", spo2: 98 }, { sedationDepth: 0.01 }],
  ["confused", { _cons: "confused", spo2: 98 }, { sedationDepth: 0.01 }],
  ["still sedated", { _cons: "awake", spo2: 98 }, { sedationDepth: CAPACITY.sedation }],
  ["hypoxic", { _cons: "awake", spo2: CAPACITY.spo2 - 1 }, { sedationDepth: 0.01 }],
  ["thrashing", { _cons: "awake", spo2: 98, agitation: CAPACITY.agitation }, { sedationDepth: 0.01 }],
]) {
  const c = capacity(v, p);
  check(`${name}: he cannot`, !c.has && c.blockers.length > 0, c.blockers.join("; "));
}
check("the real patient has capacity once a nasal reversal has woken him",
  capacity(nasal.v, nasal.pat).has, capacity(nasal.v, nasal.pat).blockers.join("; ") || "no blockers");
check("and does not while he is still under",
  !capacity(untreated.v, untreated.pat).has, capacity(untreated.v, untreated.pat).blockers.join("; "));

// ---- wanting to leave ------------------------------------------------------------------------------
check("nothing done to him, nothing to run from",
  leaveDrive({ peakWithdrawal: 0, withdrawal: 0 }) < REFUSE_AT);
check("put into full withdrawal, he wants away",
  leaveDrive({ peakWithdrawal: 0.6, withdrawal: 0.6 }) > REFUSE_AT,
  leaveDrive({ peakWithdrawal: 0.6, withdrawal: 0.6 }).toFixed(2));
check("talked to, he does not",
  leaveDrive({ peakWithdrawal: 0.6, withdrawal: 0.6, reassured: 1 }) < REFUSE_AT,
  leaveDrive({ peakWithdrawal: 0.6, withdrawal: 0.6, reassured: 1 }).toFixed(2));

// Through the real engine, on the real patient, three ways.
check("a full nasal reversal of a dependent user ends in a refusal",
  nasal.rt.refusal.refusing && nasal.changes.some((c) => c.kind === "refusal" && c.state === "refusing"),
  `drive ${nasal.changes.find((c) => c.kind === "refusal")?.drive}`);
check("the refusal only happens once he has the capacity to make it",
  nasal.changes.find((c) => c.kind === "refusal")?.capacity.has === true);
check("a titrated reversal does not end in a refusal", !tiny.rt.refusal.refusing);
check("left alone there is no refusal, because there is nobody to do the refusing",
  !untreated.rt.refusal.refusing && !untreated.changes.some((c) => c.kind === "refusal"));
{
  const talked = call({ id: "naloxone_in", dose: 4, reassureAt: 330 });
  check("the same reversal, with somebody telling him what happened, is talked round",
    !talked.rt.refusal.refusing && talked.changes.some((c) => c.kind === "refusal" && c.state === "consented"),
    talked.changes.filter((c) => c.kind === "refusal").map((c) => c.state).join(" -> "));
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
