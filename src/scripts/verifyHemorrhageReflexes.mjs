// verifyHemorrhageReflexes.mjs — autonomic compensation to hemorrhage (2026-10-29).
// Cardiopulmonary volume afferent (sustained drive), the ventricular vagal reflex
// as a per-patient susceptibility with hysteresis, regional-hypoperfusion lactate,
// and GFR protected by efferent constriction. Bands follow the widely taught
// class I-III hemorrhage picture; they are soft targets, NOT verified against a
// primary source (see the CLAUDE.md entry).
// Run: node src/scripts/verifyHemorrhageReflexes.mjs
import { Patient } from "../physio/patient.js";
const STEP = 4;
let pass = 0, fail = 0;
const check = (name, ok, detail) => { (ok ? pass++ : fail++); console.log(`  ${ok ? "PASS" : "FAIL"}  ${name.padEnd(66)} ${detail}`); };
const mk = (o = {}) => new Patient({ age: 35, sex: "male", weight: 70, baroreflexGain: 1, painSensitivity: 1, fluidKinetics: 1, hemorrhageVagalSusceptibility: 0, ...o }, 0);
// THE AIRWAY IS HELD OPEN THROUGHOUT, so that what this suite measures is the circulation.
// Since airway patency became continuous state (physio/airwayPatency.js), a patient who loses
// consciousness from blood loss also loses the pharyngeal tone that holds his airway open, and a
// class III hemorrhage on his back with nobody managing his airway now obstructs, desaturates and
// arrests: measured here, the fully susceptible 41%-loss patient reached coma, obstruction 0.93 and
// HR 0 by 8 minutes, where on the old latch he sat at SpO2 98% indefinitely. That is the right
// answer to leaving an unconscious patient's airway alone, and it is the wrong patient for a
// hemorrhage-reflex measurement, because every number after the obstruction belongs to the airway.
// So these arms get what a crew would be doing: a hand on the jaw, as a held jaw thrust in the dose
// record, which pk.js rebuilds the relief from every tick.
function bleed(p, rate, minutes, marks, over = null) {
  const s = { t: 0, doses: [{ id: "jawThrust", at: 0 }], given: {}, _roster: [] }, at = {};
  for (let T = STEP; T <= minutes * 60; T += STEP) {
    s.t = T; p.activeBleedRate = T <= 600 ? rate : 0; if (over) over(p, T, s);
    p.lastUpdate = T - STEP; p.update(STEP / 60, s);
    if (marks.includes(T / 60)) at[T / 60] = { hr: p.hr, sbp: p.sbp, dbp: p.dbp, map: p.map, lact: p.lactate, gfr: p.gfr, base: p.baseGfr, neural: p.neuralSymp, refl: p._vagalReflex ?? 0, rhythm: p.rhythm, k: p.k, loss: 1 - p.totalBloodVol / p.targetBloodVol };
  }
  return at;
}

console.log("== compensation is graded and SUSTAINED (not fading at 20 min)");
{
  // 70 kg man, blood volume 4.9 L: 1.0 / 1.5 / 2.0 / 2.5 L is a 20 / 31 / 41 / 51% INITIAL loss.
  const c1 = bleed(mk(), 0.1, 90, [10, 60, 90]);   // 1.0 L, 20%
  const c2 = bleed(mk(), 0.15, 90, [10, 60, 90]);  // 1.5 L, 31%
  const c3 = bleed(mk(), 0.2, 90, [10, 60, 90]);   // 2.0 L, 41%
  const c5 = bleed(mk(), 0.25, 30, [10, 30]);      // 2.5 L, 51%
  check("HR rises with loss: 20% < 31% < 41% (at 60 min)", c1[60].hr < c2[60].hr && c2[60].hr < c3[60].hr, `${c1[60].hr.toFixed(0)} < ${c2[60].hr.toFixed(0)} < ${c3[60].hr.toFixed(0)}`);
  check("20% loss: HR 90-115 at 10 min and still raised (>= 90) at 90 min", c1[10].hr >= 90 && c1[10].hr <= 115 && c1[90].hr >= 90, `${c1[10].hr.toFixed(0)} -> ${c1[90].hr.toFixed(0)}`);
  check("31% loss: HR 95-125 at 10 min and still >= 95 at 90 min", c2[10].hr >= 95 && c2[10].hr <= 125 && c2[90].hr >= 95, `${c2[10].hr.toFixed(0)} -> ${c2[90].hr.toFixed(0)}`);
  check("41% loss: HR 110-140 and SBP below 100 at 60 min", c3[60].hr >= 110 && c3[60].hr <= 140 && c3[60].sbp < 100, `HR ${c3[60].hr.toFixed(0)}, SBP ${c3[60].sbp.toFixed(0)}`);
  check("31% loss: SBP held (> 85) and DBP not falling (>= 70) at 60 min", c2[60].sbp > 85 && c2[60].dbp >= 70, `SBP ${c2[60].sbp.toFixed(0)}, DBP ${c2[60].dbp.toFixed(0)}`);
  check("pulse pressure narrows with loss (41% < 20%)", (c3[60].sbp - c3[60].dbp) < (c1[60].sbp - c1[60].dbp), `${(c3[60].sbp - c3[60].dbp).toFixed(0)} < ${(c1[60].sbp - c1[60].dbp).toFixed(0)}`);
  check("51% loss (class IV) is worse than 41% at 30 min (lower SBP or lethal rhythm)", c5[30].sbp < c3[60].sbp - 5 || c5[30].rhythm !== "sinus", `SBP ${c5[30].sbp.toFixed(0)} (${c5[30].rhythm}) vs ${c3[60].sbp.toFixed(0)}`);
}

console.log("== lactate rises with hypoperfusion, not at rest");
{
  const ctl = bleed(mk(), 0, 90, [90]);
  const c1 = bleed(mk(), 0.1, 90, [90]), c3 = bleed(mk(), 0.2, 90, [90]);
  check("no bleed: lactate stays 0.7-1.5", ctl[90].lact >= 0.7 && ctl[90].lact <= 1.5, `${ctl[90].lact.toFixed(2)}`);
  check("20% loss: lactate 1.3-2.8 at 90 min", c1[90].lact >= 1.3 && c1[90].lact <= 2.8, `${c1[90].lact.toFixed(2)}`);
  check("41% loss: lactate 2.5-6 at 90 min and above the 20% case", c3[90].lact >= 2.5 && c3[90].lact <= 6 && c3[90].lact > c1[90].lact, `${c3[90].lact.toFixed(2)} vs ${c1[90].lact.toFixed(2)}`);
}

console.log("== GFR is held while perfusion pressure stays in the autoregulatory range");
{
  const a = bleed(mk(), 0.15, 90, [90]);
  check("31% loss, MAP > 75: GFR within 15% of baseline at 90 min", a[90].map > 75 && a[90].gfr > 0.85 * a[90].base, `GFR ${a[90].gfr.toFixed(0)} / ${a[90].base.toFixed(0)}, MAP ${a[90].map.toFixed(0)}`);
}

console.log("== ventricular vagal reflex: a susceptibility, not a rule");
{
  const none = bleed(mk({ hemorrhageVagalSusceptibility: 0 }), 0.2, 30, [10, 30]);
  const full = bleed(mk({ hemorrhageVagalSusceptibility: 1 }), 0.2, 30, [10, 30]);
  const mid = bleed(mk({ hemorrhageVagalSusceptibility: 0.4 }), 0.2, 30, [10, 30]);
  check("non-susceptible patient stays tachycardic (HR > 100)", none[10].hr > 100, `HR ${none[10].hr.toFixed(0)}`);
  check("fully susceptible patient has relative bradycardia (HR < 90) AND hypotension", full[10].hr < 90 && full[10].sbp < none[10].sbp - 15, `HR ${full[10].hr.toFixed(0)}, SBP ${full[10].sbp.toFixed(0)} vs ${none[10].sbp.toFixed(0)}`);
  check("graded: partial susceptibility sits between the two (HR)", mid[10].hr < none[10].hr && mid[10].hr > full[10].hr, `${full[10].hr.toFixed(0)} < ${mid[10].hr.toFixed(0)} < ${none[10].hr.toFixed(0)}`);
  check("reflex state is engaged (activation > 0.35) in the susceptible patient", full[10].refl > 0.35, `reflex ${full[10].refl.toFixed(2)}`);
}
{
  const slow = bleed(mk({ hemorrhageVagalSusceptibility: 1 }), 0.04, 60, [60]);   // 0.04 L/min for 10 min = 0.4 L
  check("a small slow bleed does not trigger it even in a susceptible patient", slow[60].refl < 0.2 && slow[60].hr < 95 && slow[60].hr > 65, `reflex ${slow[60].refl.toFixed(2)}, HR ${slow[60].hr.toFixed(0)}`);
}
{
  // Relief by volume: give back what was lost and the reflex must release (hysteresis off-threshold).
  const rescue = bleed(mk({ hemorrhageVagalSusceptibility: 1 }), 0.2, 40, [12, 40], (p, T, s) => { if (T === 12 * 60 || T === 12 * 60 + 60 || T === 12 * 60 + 120 || T === 12 * 60 + 180) s.doses.push({ id: "saline", at: T }); });
  check("reflex was engaged then released after 2 L of saline", rescue[12].refl > 0.35 && rescue[40].refl < rescue[12].refl * 0.6, `${rescue[12].refl.toFixed(2)} -> ${rescue[40].refl.toFixed(2)}`);
}

console.log("== the susceptibility trait distribution (default draw)");
{
  const N = 4000; const v = []; for (let i = 0; i < N; i++) v.push(new Patient({ age: 35, sex: "male", weight: 70 }, 0).hemorrhageVagalSusceptibility);
  v.sort((a, b) => a - b);
  check("median 0.02-0.12, and 8-16% of patients above 0.6", v[N / 2] >= 0.02 && v[N / 2] <= 0.12 && v.filter(x => x > 0.6).length / N >= 0.08 && v.filter(x => x > 0.6).length / N <= 0.16, `median ${v[N / 2].toFixed(2)}, ${(v.filter(x => x > 0.6).length / N * 100).toFixed(0)}% > 0.6`);
}

console.log("== non-hemorrhage patients are untouched");
{
  const a = bleed(mk(), 0, 60, [60]);
  check("resting patient: HR 65-85, no reflex engaged", a[60].hr >= 65 && a[60].hr <= 85 && a[60].refl < 0.05, `HR ${a[60].hr.toFixed(0)}, reflex ${a[60].refl.toFixed(2)}`);
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
