// verifyFluidKinetics.mjs — transcapillary fluid behaviour after hemorrhage and
// crystalloid (2026-10-28). One pressure-driven path (updateFluidShifts), bounded
// transient absorption, protein moving with water, a per-patient kinetics trait
// and shock-driven glycocalyx loss. Targets are soft physiological bands, NOT
// verified against their primary sources; see CLAUDE.md entry 2026-10-28.
// Run: node src/scripts/verifyFluidKinetics.mjs
import { Patient } from "../physio/patient.js";
const STEP = 4;
let pass = 0, fail = 0;
const check = (name, ok, detail) => { (ok ? pass++ : fail++); console.log(`  ${ok ? "PASS" : "FAIL"}  ${name.padEnd(64)} ${detail}`); };
const mk = (o = {}) => new Patient({ age: 35, sex: "male", weight: 70, baroreflexGain: 1, painSensitivity: 1, fluidKinetics: 1, hemorrhageVagalSusceptibility: 0, ...o }, 0);
function run(p, minutes, tick, marks = []) {
  const s = { t: 0, doses: [], given: {}, _roster: [] }, at = {};
  for (let T = STEP; T <= minutes * 60; T += STEP) {
    s.t = T; if (tick) tick(p, T, s);
    p.lastUpdate = T - STEP; p.update(STEP / 60, s);
    if (marks.includes(T / 60)) at[T / 60] = { bv: p.totalBloodVol, pv: p.plasmaVol, isf: p.interstitialVol, hb: p.hb, gly: p.glycocalyxDamage, ivP: p.ivProtein, albTot: p.ivAlbuminMass + p.isAlbuminMass };
  }
  return at;
}
const bleed1L = (p, T) => { p.activeBleedRate = T <= 600 ? 0.1 : 0; };

console.log("== healthy control holds its fluid compartments (3 h)");
{
  const a = run(mk(), 180, null, [5, 180]);
  check("blood volume within 3% over 3 h", Math.abs(a[180].bv / a[5].bv - 1) < 0.03, `${a[5].bv.toFixed(2)} -> ${a[180].bv.toFixed(2)}`);
  check("no glycocalyx damage at rest", a[180].gly < 0.02, `gly ${a[180].gly.toFixed(3)}`);
  check("total albumin mass conserved within 1.5%", Math.abs(a[180].albTot / a[5].albTot - 1) < 0.015, `${a[5].albTot.toFixed(1)} -> ${a[180].albTot.toFixed(1)}`);
}
console.log("== 1 L hemorrhage: bounded, transient autotransfusion");
{
  const a = run(mk(), 300, bleed1L, [11, 30, 90, 210, 300]);
  const gain90 = a[90].bv - a[11].bv;
  const earlyRate = (a[30].bv - a[11].bv) / 19, lateRate = (a[300].bv - a[210].bv) / 90;
  check("blood volume recovers 0.12-0.60 L by 90 min", gain90 >= 0.12 && gain90 <= 0.60, `+${gain90.toFixed(2)} L`);
  check("the fast phase is transient: recovery rate at 11-30 min >= 4x the rate at 210-300 min", earlyRate >= 4 * Math.max(lateRate, 1e-6), `${(earlyRate * 1000).toFixed(1)} vs ${(lateRate * 1000).toFixed(1)} mL/min`);
  check("Hb falls with the autotransfusion (lags the bleed)", a[90].hb < a[11].hb - 0.3 && a[90].hb > a[11].hb - 2.0, `Hb ${a[11].hb.toFixed(1)} (11 min) -> ${a[90].hb.toFixed(1)} (90 min)`);
  const isf0 = mk().interstitialVol;
  check("the interstitium gives up fluid to the circulation (below its start at 30 min)", a[30].isf < isf0 - 0.03, `${isf0.toFixed(2)} -> ${a[30].isf.toFixed(2)} L`);
}
console.log("== interstitial brake: a depleted interstitium pulls fluid back");
{
  const p = mk(); const isf0 = p.interstitialVol;
  const a = run(p, 60, (q, T) => { if (T === STEP) q.interstitialVol = isf0 - 0.5; }, [1, 60]);
  check("interstitium recovers at least 0.15 L toward baseline by 60 min", a[60].isf - (isf0 - 0.5) > 0.15, `${(isf0 - 0.5).toFixed(2)} -> ${a[60].isf.toFixed(2)} L (baseline ${isf0.toFixed(2)})`);
}
console.log("== intracellular compartment: free water is shared across total body water");
{
  const water = (p) => p.plasmaVol + p.interstitialVol + p.intracellularVol;
  const d5w = mk(); const icf0 = d5w.intracellularVol, na0 = d5w.na;
  run(d5w, 60, (p, T) => { if (T <= 1800) p.plasmaVol += 2.0 / (1800 / STEP); });
  check("2 L free water: Na falls 4-9 mmol/L (ideal ~6.4 from total body water)", na0 - d5w.na >= 4 && na0 - d5w.na <= 9, `${na0.toFixed(1)} -> ${d5w.na.toFixed(1)}`);
  check("...and 55-75% of the water ends up intracellular", (d5w.intracellularVol - icf0) / 2.0 >= 0.55 && (d5w.intracellularVol - icf0) / 2.0 <= 0.75, `${(((d5w.intracellularVol - icf0) / 2.0) * 100).toFixed(0)}%`);
  const iso = mk(); const icfI = iso.intracellularVol, naI = iso.na;
  run(iso, 60, (p, T) => { if (T <= 1800) { const v = 2.0 / (1800 / STEP); p.plasmaVol += v; p.naMass += 154 * v; } });
  check("2 L isotonic fluid: Na unchanged (within 2) and cells unmoved (< 0.3 L)", Math.abs(iso.na - naI) < 2 && Math.abs(iso.intracellularVol - icfI) < 0.3, `Na ${naI.toFixed(1)} -> ${iso.na.toFixed(1)}, ICF ${(iso.intracellularVol - icfI).toFixed(2)} L`);
  const bag = mk(); const naB = bag.na, icfB = bag.intracellularVol;
  run(bag, 90, (p, T, s) => { if (T === 60 || T === 120) s.doses.push({ id: "saline", at: T }); });
  check("two real 500 mL saline bags: Na within 2 of baseline, cells unmoved (< 0.3 L)", Math.abs(bag.na - naB) < 2 && Math.abs(bag.intracellularVol - icfB) < 0.3, `Na ${naB.toFixed(1)} -> ${bag.na.toFixed(1)}, ICF ${(bag.intracellularVol - icfB).toFixed(2)} L`);
  const bl = mk(); const icfL = bl.intracellularVol;
  run(bl, 90, bleed1L);
  check("hemorrhage (isotonic) leaves the intracellular volume alone (< 0.15 L)", Math.abs(bl.intracellularVol - icfL) < 0.15, `${(bl.intracellularVol - icfL).toFixed(2)} L`);
  const rest = mk(); const w0 = water(rest);
  run(rest, 120);
  check("total body water at rest drifts < 0.4 L over 2 h", Math.abs(water(rest) - w0) < 0.4, `${(water(rest) - w0).toFixed(2)} L`);
}
console.log("== protein moves with the water");
{
  const a = run(mk(), 120, bleed1L, [11, 120]);
  check("plasma protein is DILUTED by protein-poor autotransfusion", a[120].ivP < a[11].ivP - 0.0003, `${a[11].ivP.toFixed(4)} -> ${a[120].ivP.toFixed(4)} g/mL`);
  check("total albumin mass unchanged by water movement (bleed removes some)", a[120].albTot < a[11].albTot * 1.01, `${a[11].albTot.toFixed(1)} -> ${a[120].albTot.toFixed(1)}`);
}
console.log("== crystalloid: hypovolemia retains more, glycocalyx loss retains less");
{
  // Retention is the rise in blood volume from just before the bag to 60 min
  // after it, as a fraction of the 500 mL given (the way volume-kinetic studies
  // report it, i.e. relative to the pre-infusion volume).
  const retained = (mkP, pre) => {
    const tick = (p, T, s) => { pre(p, T); if (T === 20 * 60) s.doses.push({ id: "saline", at: T }); };
    const a = run(mkP(), 80, tick, [19, 80]);
    return (a[80].bv - a[19].bv) / 0.5;
  };
  const rHealthy = retained(() => mk(), () => {});
  const rBled = retained(() => mk(), bleed1L);
  check("healthy: a 500 mL bag leaves 15-45% intravascular at 60 min", rHealthy >= 0.15 && rHealthy <= 0.45, `${(rHealthy * 100).toFixed(0)}%`);
  check("hypovolemic retains more than healthy", rBled > rHealthy + 0.05, `${(rBled * 100).toFixed(0)}% vs ${(rHealthy * 100).toFixed(0)}%`);
  const shocked = (p, T) => { p.activeBleedRate = T <= 600 ? 0.1 : 0; if (T > 600) p.glycocalyxDamage = Math.max(p.glycocalyxDamage, 0.8); };
  const rGly = retained(() => mk(), shocked);
  check("shed glycocalyx retains less than the same bleed with intact barrier", rGly < rBled - 0.03, `${(rGly * 100).toFixed(0)}% vs ${(rBled * 100).toFixed(0)}%`);
}
console.log("== per-patient kinetics trait");
{
  // Kf sets how fast the circulation equilibrates with the interstitium, in both
  // directions, so its signature is how quickly an infused bag redistributes.
  const left = (fk) => {
    const a = run(mk({ fluidKinetics: fk }), 14, (p, T, s) => { if (T === 10 * 60) s.doses.push({ id: "saline", at: T }); }, [9, 12]);
    return (a[12].bv - a[9].bv) / 0.5;
  };
  const fast = left(1.5), slow = left(0.6);
  check("faster kinetics redistributes a bag faster (less left 2 min after it starts)", fast < slow - 0.02, `fast ${(fast * 100).toFixed(0)}% vs slow ${(slow * 100).toFixed(0)}%`);
}
console.log("== glycocalyx is shed by prolonged shock and by hypervolaemia");
{
  const shock = run(mk(), 120, (p, T) => { p.activeBleedRate = T <= 1500 ? 0.1 : 0; }, [120])[120].gly;
  check("prolonged severe hemorrhage (2.5 L) raises damage", shock > 0.1, `gly ${shock.toFixed(2)}`);
  const hyper = run(mk(), 90, (p, T, s) => { if (T % 300 === 0 && T <= 1500) s.doses.push({ id: "saline", at: T }); }, [90])[90].gly;
  check("rapid large-volume saline (2.5 L) raises damage via hypervolaemia", hyper > 0.02, `gly ${hyper.toFixed(2)}`);
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
