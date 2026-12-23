// verifyRestingState.mjs — a healthy, condition-less, dose-less patient must HOLD
// its resting state. Regression guard for the 2026-10-27 (c) fixes: age-appropriate
// arterial resistance/compliance in the ODE, baseline-relative renal references,
// basal lactate production, and the dead-space reference output.
// Run: node src/scripts/verifyRestingState.mjs
import { Patient } from "../physio/patient.js";
const STEP = 4;
let pass = 0, fail = 0;
const check = (name, ok, detail) => { (ok ? pass++ : fail++); console.log(`  ${ok ? "PASS" : "FAIL"}  ${name.padEnd(62)} ${detail}`); };
// Every trait is pinned, not three of them. This suite asks whether the ENGINE holds a resting
// state, so the body has to be the same one every run: a patient dealt a low vascularReactivity
// settles at a genuinely lower renal perfusion, and an 80-year-old woman dealt one crossed the GFR
// band below (gfr 46 against a baseline of 70 at 0.84, measured one trait at a time, every other
// trait exactly neutral). pulmonaryReserve and renalReserve also scale a baseline inside the
// constructor, so they can only be pinned here, through the patient, and not afterwards.
function rest(over, minutes) {
  const p = new Patient({
    baroreflexGain: 1, painSensitivity: 1, hemorrhageVagalSusceptibility: 0, fluidKinetics: 1,
    metabolicRate: 1, vascularReactivity: 1, renalReserve: 1, pulmonaryReserve: 1, ...over,
  }, 0);
  const s = { t: 0, doses: [], given: {}, _roster: [] };
  const at = {};
  for (let T = STEP; T <= minutes * 60; T += STEP) {
    s.t = T; p.lastUpdate = T - STEP; p.update(STEP / 60, s);
    if (T === 30 * 60) at.k30 = p.k;
    if (T === 30 * 60) at.gfr30 = p.gfr;
  }
  return { p, at };
}
const cases = [
  ["male 35", { age: 35, sex: "male", weight: 70 }],
  ["female 35", { age: 35, sex: "female", weight: 60 }],
  ["male 85", { age: 85, sex: "male", weight: 72 }],
  ["female 80", { age: 80, sex: "female", weight: 55 }],
  ["child 8", { age: 8, sex: "male", weight: 28 }],
  ["toddler 2", { age: 2, sex: "male", weight: 12 }],
];
for (const [label, over] of cases) {
  console.log("== " + label);
  const { p, at } = rest(over, 120);
  const base = p.baseGfr;
  check("resting renin stays near zero", p.renin < 0.08, `renin ${p.renin.toFixed(3)} (< 0.08)`);
  check("GFR holds within 20% of baseline for 2 h", p.gfr > 0.8 * base, `gfr ${p.gfr.toFixed(0)} / base ${base.toFixed(0)}`);
  check("GFR not still falling (120 min >= 0.97 x 30 min)", p.gfr >= 0.97 * at.gfr30, `${at.gfr30.toFixed(0)} -> ${p.gfr.toFixed(0)}`);
  check("serum K stays 3.5-4.5 mEq/L", p.k >= 3.5 && p.k <= 4.5, `k ${p.k.toFixed(2)}`);
  check("lactate holds 0.7-1.5 mmol/L", p.lactate >= 0.7 && p.lactate <= 1.5, `lactate ${p.lactate.toFixed(2)}`);
  check("no ATN accumulation", (p.atnProgression || 0) < 0.01, `atn ${(p.atnProgression || 0).toFixed(3)}`);
  const etco2 = p.paco2 * (1 - p.alveolarDeadSpaceFrac);
  check("resting PaCO2-ETCO2 gradient 1-5 mmHg", p.paco2 - etco2 >= 1 && p.paco2 - etco2 <= 5, `gradient ${(p.paco2 - etco2).toFixed(1)}`);
}
console.log("== elderly pressure and pulse pressure");
{
  const m = rest({ age: 85, sex: "male", weight: 72 }, 30).p;
  const y = rest({ age: 30, sex: "male", weight: 72 }, 30).p;
  check("85 y systolic 120-150", m.sbp >= 120 && m.sbp <= 150, `sbp ${m.sbp.toFixed(0)}`);
  check("85 y mean pressure within 12% of its baseline", Math.abs(m.map - m.mapBaseline) / m.mapBaseline < 0.12, `map ${m.map.toFixed(0)} vs ${m.mapBaseline}`);
  check("85 y pulse pressure wider than 30 y", (m.sbp - m.dbp) > (y.sbp - y.dbp) + 8, `${(m.sbp - m.dbp).toFixed(0)} vs ${(y.sbp - y.dbp).toFixed(0)}`);
}
console.log("== hemorrhage no longer self-destructs through potassium");
{
  const p = new Patient({ age: 35, sex: "male", weight: 70, baroreflexGain: 1, painSensitivity: 1 }, 0);
  const s = { t: 0, doses: [], given: {}, _roster: [] };
  let minK = 99, vt = false;
  for (let T = STEP; T <= 150 * 60; T += STEP) {
    s.t = T; p.activeBleedRate = T <= 600 ? 0.1 : 0; p.lastUpdate = T - STEP; p.update(STEP / 60, s);
    minK = Math.min(minK, p.k); if (p.rhythm === "VT") vt = true;
  }
  check("1 L bleed: K never below 3.3 over 150 min", minK >= 3.3, `min K ${minK.toFixed(2)}`);
  check("1 L bleed: no VT without ischemia or electrolyte cause", !vt, vt ? "VT occurred" : "sinus throughout");
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
