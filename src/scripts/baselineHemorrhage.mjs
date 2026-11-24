// baselineHemorrhage.mjs — MEASUREMENT ONLY (no assertions). Traces the engine's
// current hemorrhage / refill / crystalloid / ETCO2 behaviour so later changes
// can be calibrated against it. Pins every per-patient trait for repeatability.
import { Patient } from "../physio/patient.js";
const STEP = 4, S = () => ({ t: 0, doses: [], given: {}, _roster: [] });
const PIN = { baroreflexGain: 1, painSensitivity: 1 };
const mk = (o = {}) => new Patient({ age: 35, sex: "male", weight: 70, ...PIN, ...o }, 0);
function run(pat, minutes, tick, every = 300) {
  const s = S(); const rows = [];
  for (let T = STEP; T <= minutes * 60; T += STEP) {
    s.t = T; if (tick) tick(pat, T, s);
    pat.lastUpdate = T - STEP; pat.update(STEP / 60, s);
    if (T % every === 0) rows.push(snap(pat, T));
  }
  return rows;
}
const snap = (p, T) => ({ min: T / 60, bv: +p.totalBloodVol.toFixed(2), pv: +p.plasmaVol.toFixed(2),
  isf: +p.interstitialVol.toFixed(2), hb: +p.hb.toFixed(1), hr: Math.round(p.hr), sbp: Math.round(p.sbp),
  co: +p.co.toFixed(2), cvp: +(p.cvp ?? 0).toFixed(1), vdf: +(p.alveolarDeadSpaceFrac ?? 0).toFixed(2),
  paco2: +p.paco2.toFixed(1), etco2: +(p.paco2 * (1 - (p.alveolarDeadSpaceFrac ?? 0.06))).toFixed(1) });
const show = (t, rows) => { console.log("\n== " + t); console.table(rows); };

// A) Control: no bleed, 60 min — must be flat
show("A control 60 min", run(mk(), 60, null, 900));
// B) Hemorrhage 10 min then stop; watch refill/Hb/HR for 4 h
let b = mk();
show("B bleed 0.1 L/min x 10 min (1 L), then observe 240 min", run(b, 250, (p, T) => { p.activeBleedRate = T <= 600 ? 0.1 : 0; }, 900));
// C) Same bleed, then 1 L crystalloid bolus at 20 min; retention
const c = mk();
const sC = S();
show("C bleed 1 L then 1 L saline at 20 min (doses.push saline)", run(c, 180, (p, T, s) => {
  p.activeBleedRate = T <= 600 ? 0.1 : 0;
  if (T === 20 * 60) s.doses.push({ id: "saline", at: T });
}, 600));
// D) Healthy patient 1 L saline
show("D healthy + saline bolus", run(mk(), 180, (p, T, s) => { if (T === 60) s.doses.push({ id: "saline", at: T }); }, 600));
// E) ETCO2 vs falling CO at fixed ventilation: progressive bleed
show("E ETCO2 vs CO under progressive bleed", run(mk(), 40, (p, T) => { p.activeBleedRate = T <= 1800 ? 0.07 : 0; }, 240));
