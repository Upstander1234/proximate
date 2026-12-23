// verifyAirwayAdjuncts.mjs: oropharyngeal and nasopharyngeal airways (docs/design/3d.md, A5).
// Pure rules first, both sides of every one of them: the fit window, the three accepted OPA
// techniques and the two ways of getting it wrong, the child's palate, the NPA's pitch, bevel and
// force, and the gag stimulus each device makes. Then the patient, through the real engine and the
// real runtime the scene uses: a device that does not fit raises airway resistance and the patient
// pays for it, a device that does fit does not, a gag reflex throws an oral airway out and leaves
// a nasal one alone, and a torn nose puts blood in the airway. Finally a text check that the
// clinical size table here has not drifted from the geometry table the models are built from.
import { readFileSync } from "node:fs";
import {
  OPA_LEN_MM, NPA_LEN_MM, FIT_TOL_MM, SEAT_DEPTH, OBSTRUCTION, ROLL_TOL_DEG,
  fitOf, angleGap, insertion,
} from "../sim3d/interact/adjuncts.js";
import { applyAdjunctAttempt, gagReflexChance } from "../physio/airwayAttempt.js";
import { createPatientRuntime } from "../sim3d/call/patientRuntime.js";

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };

// ---- the size tables against the geometry they are drawn from -------------
const src = readFileSync(new URL("../sim3d/equipment/airwayAdjuncts.js", import.meta.url), "utf8");
const lens = (name) => {
  const line = src.match(new RegExp(`export const ${name} = \\{([^\\n]*)\\}`))?.[1] ?? "";
  const out = {};
  for (const m of line.matchAll(/(\d+(?:\.\d+)?):\s*\{[^}]*?len:\s*([\d.]+)/g)) out[m[1]] = Math.round(+m[2] * 1000);
  return out;
};
const geomOpa = lens("OPA_SIZES"), geomNpa = lens("NPA_SIZES");
check("the OPA lengths match the geometry the models are built from",
  Object.keys(OPA_LEN_MM).length === 3 && Object.entries(OPA_LEN_MM).every(([k, v]) => geomOpa[k] === v),
  JSON.stringify(geomOpa));
check("the NPA lengths match the geometry the models are built from",
  Object.keys(NPA_LEN_MM).length === 3 && Object.entries(NPA_LEN_MM).every(([k, v]) => geomNpa[k] === v),
  JSON.stringify(geomNpa));

// ---- the fit window -------------------------------------------------------
check("a device the length of the measurement fits", fitOf(100, 100) === "fit");
check("half a size step out still fits", fitOf(100, 100 - FIT_TOL_MM) === "fit" && fitOf(100, 100 + FIT_TOL_MM) === "fit");
check("a full size step short is short", fitOf(90, 101) === "short");
check("a full size step long is long", fitOf(110, 99) === "long");
check("the three OPA sizes are a size step apart", OPA_LEN_MM[4] - OPA_LEN_MM[3] === 10 && OPA_LEN_MM[5] - OPA_LEN_MM[4] === 10);
check("angleGap wraps the short way round", angleGap(350, 10) === 20 && angleGap(10, 350) === 20 && angleGap(0, 180) === 180);

// ---- OPA technique --------------------------------------------------------
const opa = (o) => insertion({ kind: "opa", lenMm: 100, measureMm: 100, depth: 1, ...o });
const inverted = opa({ rollAtPalate: 180, roll: 0 });
check("inverted and rotated 180 past the palate, correctly sized: the airway opens",
  inverted.opensAirway && inverted.obstruction === 0 && inverted.fault === null);
const lateral = opa({ rollAtPalate: 90, roll: 0 });
check("sideways and rotated 90 works too", lateral.opensAirway);
const lateralOther = opa({ rollAtPalate: 270, roll: 0 });
check("sideways the other way works too", lateralOther.opensAirway);
const straight = opa({ rollAtPalate: 0, roll: 0 });
check("straight in with nothing holding the tongue: the tongue goes back and the airway does not open",
  !straight.opensAirway && straight.fault === "tongueBack" && straight.obstruction === OBSTRUCTION.tongueBack);
const depressed = opa({ rollAtPalate: 0, roll: 0, depressor: true });
check("straight in over a tongue depressor is fine", depressed.opensAirway);
const notFinished = opa({ rollAtPalate: 180, roll: 180 });
check("started inverted and never rotated: still upside down, still obstructing",
  !notFinished.opensAirway && notFinished.fault === "tongueBack");
// The three accepted start positions are 45 degrees apart from each other's windows, so the
// windows meet and any start but a near-vertical one is read as one of them. That is deliberate
// (a device started on the diagonal is still being rotated off the palate); what the rule is
// actually guarding is the boundary with straight-in, which needs a depressor.
check("barely off vertical is still straight in; another couple of degrees over and it is sideways",
  !opa({ rollAtPalate: ROLL_TOL_DEG - 2, roll: 0 }).opensAirway
  && opa({ rollAtPalate: ROLL_TOL_DEG + 2, roll: 0 }).opensAirway);
const child = insertion({ kind: "opa", lenMm: 90, measureMm: 90, depth: 1, rollAtPalate: 180, roll: 0, child: true });
check("rotating one in a child tears the palate and does not open the airway",
  !child.opensAirway && child.fault === "palate" && child.traumaFluid > 0);
const childStraight = insertion({ kind: "opa", lenMm: 90, measureMm: 90, depth: 1, rollAtPalate: 0, roll: 0, depressor: true, child: true });
check("a child gets it straight in over a depressor", childStraight.opensAirway);

// ---- OPA size, with the technique right -----------------------------------
const short = opa({ rollAtPalate: 180, roll: 0, lenMm: 90, measureMm: 110 });
check("too short: in, but not holding the tongue off the pharynx",
  short.seated && !short.opensAirway && short.fault === "short" && short.obstruction === OBSTRUCTION.short);
const long = opa({ rollAtPalate: 180, roll: 0, lenMm: 110, measureMm: 90 });
check("too long: in, and worse than too short", long.seated && !long.opensAirway
  && long.fault === "long" && long.obstruction > short.obstruction);
const notIn = opa({ rollAtPalate: 180, roll: 0, depth: SEAT_DEPTH - 0.1 });
check("not pushed in far enough: nothing is seated and nothing opens", !notIn.seated && !notIn.opensAirway);

// ---- NPA ------------------------------------------------------------------
const npa = (o) => insertion({ kind: "npa", lenMm: 140, measureMm: 140, depth: 1, lubricated: 1, ...o });
const good = npa({});
check("lubricated, bevel to the septum, straight back along the floor: the airway opens",
  good.opensAirway && good.traumaFluid === 0 && good.fault === null);
const up = npa({ pitch: 35 });
check("driven upward into the turbinates: it does not pass, and it bleeds",
  !up.seated && !up.opensAirway && up.fault === "turbinate" && up.traumaFluid > 0);
check("a few degrees off the floor is still along the floor", npa({ pitch: 12 }).opensAirway);
const dry = npa({ lubricated: 0 });
check("dry: it goes in, and it costs blood", dry.opensAirway && dry.traumaFluid > 0);
const forced = npa({ peakForce: 1 });
check("forced: blood again", forced.opensAirway && forced.traumaFluid > 0);
check("forced AND dry is worse than either alone", npa({ lubricated: 0, peakForce: 1 }).traumaFluid > dry.traumaFluid);
const backwards = npa({ roll: 180 });
check("bevel the wrong way costs blood too", backwards.traumaFluid > 0);
check("too short does nothing", npa({ lenMm: 130, measureMm: 150 }).fault === "short");
const npaLong = npa({ lenMm: 150, measureMm: 130 });
check("too long reaches the larynx: no airway, and much more of a stimulus",
  !npaLong.opensAirway && npaLong.fault === "long" && npaLong.gagStimulus > good.gagStimulus * 2);

// ---- the stimulus each device makes ---------------------------------------
check("a plate on the back of the tongue is a far bigger stimulus than a tube through the nose",
  inverted.gagStimulus >= 2 && good.gagStimulus < 1, `${inverted.gagStimulus} vs ${good.gagStimulus}`);

// ---- the patient: the reflex (the engine's own) ----------------------------
const awake = () => ({ consciousness: "awake", rhythm: "sinus", sedationDepth: 0, _vomitReserve: 3, airwayFluid: 0 });
const paralysed = () => ({ consciousness: "unconscious", rhythm: "sinus", neuromuscularBlock: 1, _vomitReserve: 3, airwayFluid: 0 });
const deep = () => ({ consciousness: "coma", rhythm: "sinus", sedationDepth: 0.9, _vomitReserve: 3, airwayFluid: 0 });
check("an awake airway has a gag; a paralysed one has none; a deep coma almost none",
  gagReflexChance(awake(), 2) > 0.9 && gagReflexChance(paralysed(), 2) === 0 && gagReflexChance(deep(), 2) < 0.05,
  `${gagReflexChance(awake(), 2).toFixed(2)} / ${gagReflexChance(paralysed(), 2)} / ${gagReflexChance(deep(), 2).toFixed(3)}`);
const trials = (make, kind, stimulus) => {
  let gagged = 0, expelled = 0;
  for (let i = 0; i < 40; i++) { const r = applyAdjunctAttempt(make(), kind, { stimulus }); if (r.gagged) gagged++; if (r.expelled) expelled++; }
  return { gagged, expelled };
};
const oralAwake = trials(awake, "opa", 2);
check("an oral airway in an airway with a live gag is gagged on nearly every time and comes back out",
  oralAwake.gagged >= 36 && oralAwake.expelled === oralAwake.gagged, `${oralAwake.gagged} of 40`);
const nasalAwake = trials(awake, "npa", 0.6);
check("a nasal airway in the same patient is tolerated far more often, and never spat out",
  nasalAwake.gagged < oralAwake.gagged && nasalAwake.expelled === 0, `${nasalAwake.gagged} of 40 gagged`);
const oralDeep = trials(deep, "opa", 2);
check("the same oral airway in a deep coma is tolerated", oralDeep.gagged === 0);
const bled = paralysed();
applyAdjunctAttempt(bled, "npa", { stimulus: 0.6, traumaFluid: up.traumaFluid });
check("a torn nose puts blood in the airway, where suction can reach it",
  bled.airwayFluid >= up.traumaFluid - 1e-9, bled.airwayFluid.toFixed(3));
const vomiter = awake();
let sawVomit = false;
for (let i = 0; i < 30 && !sawVomit; i++) sawVomit = applyAdjunctAttempt(vomiter, "opa", { stimulus: 2 }).vomited;
check("gagging can bring the stomach with it, and the stomach runs out", sawVomit && vomiter._vomitReserve < 3,
  `reserve ${vomiter._vomitReserve}`);

// ---- the patient: a device that does not fit, through the real engine ------
// The scene's own runtime and the engine's own opa procedure, measured at the far end of the chain
// rather than at the field that was written.
//
// MEASURED, and the honest finding is split in two. For a patient breathing for himself, this
// engine very nearly compensates a pure resistance rise away: respiratory.js drives inspiratory
// effort by `loadIndex ^ 0.32` (loadIndex carries R/normalR) and then divides by `1/C + R/Ti`, so
// for a resistance-only load the numerator and the denominator almost cancel. Tidal volume
// therefore does NOT fall; what rises is the work of breathing, which is a real published field and
// a real bedside finding (an obstructed patient working harder for the same air). The same
// arithmetic applies to severe bronchospasm, where this engine's severity comes from shunt and
// fatigue instead, so this is a property of the respiratory model and not of this device. It is
// stated here rather than tuned away: enlarging the obstruction coefficient until tidal volume
// moved would be fitting a number to a test.
//
// Bagging is the case that matters clinically for an unresponsive patient with an oral airway in,
// and there the consequence is large and correctly signed: delivered volume is referenced to
// normalC/normalR through respiratory.js's deliveryFactor, so a blocked pharynx measurably defeats
// bag-mask ventilation.
/**
 * Pin this patient's own randomized traits, the way mechanismWiring.mjs's pinTraitsNeutral does and
 * for the same reason: every arm below builds a fresh patient, so an unpinned trait breaks the
 * "otherwise identical" premise the comparisons rest on. pulmonaryReserve needs more than the field
 * set to 1, because patient.js spends it at construction on compliance and the two resistances
 * (patient.js, the massScale block) and nothing recomputes them afterward; respiratory.js's
 * deliveryFactor references exactly those, so leaving the draw in place moved the bagged arm by
 * enough to flip its assertion about one run in seven. Reversing the construction-time scaling is
 * the whole fix.
 */
function pinNeutral(rt) {
  const p = rt.patient;
  const r = p.pulmonaryReserve;
  if (r > 0 && r !== 1) { p.compliance /= r; p.airwayResistance *= r; p.tissueResistance *= r; }
  p.pulmonaryReserve = 1; p.metabolicRate = 1; p.baroreflexGain = 1; p.painSensitivity = 1;
  p.vascularReactivity = 1; p.renalReserve = 1; p.fluidKinetics = 1;
  p.hemorrhageVagalSusceptibility = 0;
  return rt;
}

function withAdjunct(obstruction, { seconds = 420, bag = false } = {}) {
  const rt = pinNeutral(createPatientRuntime("od"));
  for (let i = 0; i < seconds * 10; i++) {
    if (Math.abs(rt.state.t - 30) < 0.05) rt.adjunctIn("opa", { obstruction, opensAirway: obstruction === 0 });
    if (bag && rt.state.t > 30) rt.bvm(1, 1);   // a good seal and a good rate, so the only variable is the pharynx
    rt.update(0.1);
  }
  const p = rt.patient;
  return { vt: p.vt, paco2: p.paco2, wob: p.workOfBreathing, res: p.deviceAirwayObstruction,
    obstruction: p.airwayObstruction };
}
const fitted = withAdjunct(0), tooLong = withAdjunct(OBSTRUCTION.long);
const fittedBag = withAdjunct(0, { bag: true }), tooLongBag = withAdjunct(OBSTRUCTION.long, { bag: true });
console.log(`  spontaneous  fitted vt/PaCO2/WOB ${fitted.vt.toFixed(3)}/${fitted.paco2.toFixed(0)}/${fitted.wob.toFixed(4)}`);
console.log(`               too long            ${tooLong.vt.toFixed(3)}/${tooLong.paco2.toFixed(0)}/${tooLong.wob.toFixed(4)}`);
console.log(`  bagged       fitted vt/PaCO2     ${fittedBag.vt.toFixed(3)}/${fittedBag.paco2.toFixed(0)}`);
console.log(`               too long            ${tooLongBag.vt.toFixed(3)}/${tooLongBag.paco2.toFixed(0)}`);
check("a fitted adjunct leaves the pharynx alone and holds it open",
  fitted.res === 0 && fitted.obstruction < 0.15, fitted.obstruction.toFixed(2));
check("one that is too long is blocking the pharynx for as long as it is in",
  Math.abs(tooLong.res - OBSTRUCTION.long) < 1e-6, tooLong.res.toFixed(2));
check("breathing for himself, he works harder for his air",
  tooLong.wob > fitted.wob * 1.02,
  `WOB ${tooLong.wob.toFixed(4)} vs ${fitted.wob.toFixed(4)}`);
check("and bagging him through it moves measurably less air and keeps CO2",
  tooLongBag.vt < fittedBag.vt * 0.95 && tooLongBag.paco2 > fittedBag.paco2 + 4,
  `${tooLongBag.vt.toFixed(3)} vs ${fittedBag.vt.toFixed(3)} L, ${tooLongBag.paco2.toFixed(0)} vs ${fittedBag.paco2.toFixed(0)} mmHg`);

// Taken back out, the pharynx is the patient's own again on the very next tick.
const pulled = (() => {
  const rt = pinNeutral(createPatientRuntime("od"));
  for (let i = 0; i < 1200; i++) {
    if (Math.abs(rt.state.t - 30) < 0.05) rt.adjunctIn("opa", { obstruction: OBSTRUCTION.long, opensAirway: false });
    if (Math.abs(rt.state.t - 90) < 0.05) rt.adjunctOut();
    rt.update(0.1);
  }
  return rt.patient.deviceAirwayObstruction;
})();
check("pull it out and the obstruction goes with it", pulled === 0);

// A device that does not open the airway must not open it. Patency is continuous state now
// (physio/airwayPatency.js), so the question is asked of the obstruction the patient's own pharynx
// is producing, not of a latch: an unconscious patient's airway falls shut, a fitted adjunct holds
// it open for as long as it is in, and one that went in badly does not.
const gate = (() => {
  const rt = pinNeutral(createPatientRuntime("od"));
  for (let i = 0; i < 600; i++) rt.update(0.1);   // let the overdose take him down
  const unsupported = rt.patient.airwayObstruction;
  rt.adjunctIn("opa", { obstruction: OBSTRUCTION.short, opensAirway: false });
  for (let i = 0; i < 100; i++) rt.update(0.1);
  const badly = rt.patient.airwayObstruction;
  rt.adjunctOut();
  rt.adjunctIn("opa", { obstruction: 0, opensAirway: true });
  for (let i = 0; i < 100; i++) rt.update(0.1);
  return { unsupported, badly, fitted: rt.patient.airwayObstruction };
})();
check("an adjunct that does not fit does not open an airway that has fallen shut",
  gate.badly > gate.unsupported * 0.9 && gate.badly > 0.1,
  `${gate.badly.toFixed(2)} against an unsupported ${gate.unsupported.toFixed(2)}`);
check("one that does fit opens it", gate.fitted < gate.unsupported / 2, gate.fitted.toFixed(2));

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
