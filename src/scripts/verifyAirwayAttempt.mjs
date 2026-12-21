// verifyAirwayAttempt.mjs: causal checks for physio/airwayAttempt.js against
// the real engine (physio()/activePatient()), not reconstructed formulas.
// Run: node src/scripts/verifyAirwayAttempt.mjs
import { physio, activePatient } from "../physiology.js";
import { applyAirwayAttempt, bladeStimulus, gagReflexChance } from "../physio/airwayAttempt.js";

let pass = 0, fail = 0;
const check = (label, ok, info = "") => { (ok ? pass++ : fail++); console.log(`  ${ok ? "PASS" : "FAIL"}  ${label.padEnd(64)} ${info}`); };

function fresh(scen = "abdPain") {
  const s = { scen, t: 0, doses: [], given: {}, activePatientId: null };
  for (let T = 2; T <= 60; T += 2) { s.t = T; physio(s); }
  const p = activePatient(s);
  p.baroreflexGain = 1; p.metabolicRate = 1; p.painSensitivity = 1; p.vascularReactivity = 1;
  return { s, p };
}
function advance(s, seconds) { const t0 = s.t; for (let T = 2; T <= seconds; T += 2) { s.t = t0 + T; physio(s); } }

console.log("[GAG REFLEX]");
{
  const { p } = fresh();
  const awake = gagReflexChance(p, 1);
  p.sedationDepth = 0.9; const sedated = gagReflexChance(p, 1);
  p.sedationDepth = 0; p.neuromuscularBlock = 1; const paralyzed = gagReflexChance(p, 1);
  p.neuromuscularBlock = 0; p.rhythm = "asystole"; const arrest = gagReflexChance(p, 1);
  check("awake patient has a strong reflex", awake > 0.7, awake.toFixed(3));
  check("sedation suppresses it", sedated < awake * 0.3, `${sedated.toFixed(3)} vs ${awake.toFixed(3)}`);
  check("paralysis abolishes it", paralyzed === 0);
  check("cardiac arrest abolishes it", arrest === 0);
}

console.log("[FAILED ATTEMPTS]");
{
  // Awake patient, repeated misses: vomit only after tolerance is exceeded.
  let vomitedEarly = 0, vomitedLate = 0;
  for (let i = 0; i < 40; i++) {
    const { p } = fresh();
    p._laryngoTolerance = 3; p.airwayFluid = 0;
    for (let k = 0; k < 3; k++) applyAirwayAttempt(p, "esophagealRecognized", { viewGrade: 1 });
    if ((p._vomitReserve ?? 3) < 3) vomitedEarly++;
    for (let k = 0; k < 4; k++) applyAirwayAttempt(p, "esophagealRecognized", { viewGrade: 1 });
    if ((p._vomitReserve ?? 3) < 3) vomitedLate++;
  }
  check("no emesis within the miss tolerance", vomitedEarly === 0, `${vomitedEarly}/40`);
  check("emesis becomes common once tolerance is exceeded", vomitedLate >= 25, `${vomitedLate}/40`);
  // Poor view causes tooth/blood trauma at a measurable rate; good view does not.
  let teethBad = 0, teethGood = 0;
  for (let i = 0; i < 200; i++) {
    const a = fresh().p; applyAirwayAttempt(a, "noview", { viewGrade: 4 }); if (a.teethBroken > 0) teethBad++;
    const b = fresh().p; applyAirwayAttempt(b, "esophagealRecognized", { viewGrade: 1 }); if (b.teethBroken > 0) teethGood++;
  }
  check("poor view can break teeth, good view cannot", teethBad > 10 && teethGood === 0, `${teethBad}/200 vs ${teethGood}/200`);
  // Finite emesis: reserve never goes below zero and fluid stays bounded.
  const { p } = fresh(); p._laryngoTolerance = 0;
  for (let k = 0; k < 30; k++) applyAirwayAttempt(p, "esophagealRecognized", { viewGrade: 3 });
  check("emesis is finite and fluid bounded", p._vomitReserve >= 0 && p.airwayFluid <= 0.7, `reserve ${p._vomitReserve}, fluid ${p.airwayFluid.toFixed(2)}`);
}

console.log("[SEDATION GATES THE CONSEQUENCES]");
{
  let awakeV = 0, sedV = 0;
  for (let i = 0; i < 60; i++) {
    const a = fresh().p; a._laryngoTolerance = 0;
    for (let k = 0; k < 3; k++) applyAirwayAttempt(a, "esophagealRecognized", { viewGrade: 1 });
    if (a._vomitReserve < 3) awakeV++;
    const b = fresh().p; b._laryngoTolerance = 0; b.sedationDepth = 0.95; b.consciousness = "unconscious";
    for (let k = 0; k < 3; k++) applyAirwayAttempt(b, "esophagealRecognized", { viewGrade: 1 });
    if (b._vomitReserve < 3) sedV++;
  }
  check("sedated patient vomits far less than awake", sedV < awakeV * 0.3, `${sedV}/60 vs ${awakeV}/60`);
}

console.log("[AWAKE-TUBE IRRITATION, THROUGH THE REAL TICK LOOP]");
{
  const { s, p } = fresh();
  const fluid0 = p.airwayFluid || 0;
  applyAirwayAttempt(p, "success", { viewGrade: 1 });
  check("awake tube starts an irritation episode", p._airwayIrritation > 0, p._airwayIrritation.toFixed(2));
  advance(s, 40);
  check("episode raises airway fluid via the engine tick", (p.airwayFluid || 0) > fluid0, `${fluid0.toFixed(3)} -> ${(p.airwayFluid || 0).toFixed(3)}`);
  advance(s, 90);
  check("episode ends on its own after ~45 s", !(p._airwayIrritation > 0));
  const c = fresh(); c.p.sedationDepth = 0.95; c.p.consciousness = "unconscious";
  applyAirwayAttempt(c.p, "success", { viewGrade: 1 });
  check("sedated patient gets no irritation episode", !(c.p._airwayIrritation > 0));
}

console.log("[BLADE PRESSOR RESPONSE, THROUGH THE REAL TICK LOOP]");
{
  const a = fresh(), b = fresh();
  advance(a.s, 20); advance(b.s, 20);
  const base = b.p.neuralSymp;
  bladeStimulus(a.p);
  const peak0 = a.p.laryngoStimulus;
  advance(a.s, 20);
  advance(b.s, 20);
  check("stimulus raises sympathetic drive vs untouched control", a.p.neuralSymp > b.p.neuralSymp, `${a.p.neuralSymp.toFixed(3)} vs ${b.p.neuralSymp.toFixed(3)} (rest ${base.toFixed(3)})`);
  advance(a.s, 120);
  check("stimulus decays to zero inside ~1-2 min", a.p.laryngoStimulus === 0, `was ${peak0.toFixed(2)}`);
  const c = fresh(); c.p.sedationDepth = 0.9; c.p.respDriveSuppression = 0.3; bladeStimulus(c.p);
  check("sedation/opioid blunts the response", c.p.laryngoStimulus < peak0 * 0.3, c.p.laryngoStimulus.toFixed(3));
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
