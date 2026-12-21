// Airway consciousness gates and the cric incision bleed.
// Run: node src/scripts/verifyZ4Airway.mjs
import { airwayBlockReason, orderBlockReason } from "../orderGates.js";
import { physio, activePatient } from "../physiology.js";
import { updateHemorrhage } from "../physio/metabolic.js";

let pass = 0, fail = 0;
const ok = (c, name) => { if (c) pass++; else { fail++; console.log("FAIL: " + name); } };
const v = (cons, rr = 16) => ({ _cons: cons, rr, hr: 80, sbp: 120, rhythm: "sinus" });

for (const id of ["ett", "laryngoscopy", "sga", "cric"]) {
  for (const c of ["awake", "confused", "drowsy"]) ok(!!airwayBlockReason(id, { v: v(c, 6) }), `${id} blocked when ${c}`);
  for (const c of ["unconscious", "coma"]) ok(!airwayBlockReason(id, { v: v(c) }), `${id} allowed when ${c}`);
}
ok(!!airwayBlockReason("bvm", { v: v("awake") }), "BVM refused by an awake patient breathing normally");
ok(!!airwayBlockReason("bvm", { v: v("awake"), measuredSpo2: 97 }), "BVM refused with a good measured SpO2");
ok(!airwayBlockReason("bvm", { v: v("awake", 6) }), "BVM allowed for slow breathing");
ok(!airwayBlockReason("bvm", { v: v("awake", 34) }), "BVM allowed for very labored breathing");
ok(!airwayBlockReason("bvm", { v: v("drowsy"), measuredSpo2: 85 }), "BVM allowed for a low measured SpO2");
ok(!airwayBlockReason("bvm", { v: v("unconscious") }), "BVM allowed when unconscious");
ok(!airwayBlockReason("opa", { v: v("awake") }), "other devices are not gated here");
ok(!!orderBlockReason("bvm", { v: v("awake") }), "crew BVM order refused");
ok(!orderBlockReason("bvm", { v: v("unconscious", 0) }), "crew BVM order accepted");

// Patient traits are drawn from Math.random at construction, so every run is seeded
// identically; that makes two runs the same patient and lets them be compared.
function seed() { let x = 12345; Math.random = () => ((x = (x * 1664525 + 1013904223) >>> 0) / 2 ** 32); }
function run(events, minutes = 10) {
  seed();
  const s = { scen: "abdPain", t: 0, doses: [], given: {}, activePatientId: null };
  for (let T = 10; T <= minutes * 60; T += 10) {
    s.t = T;
    for (const e of events) if (e.at === T) s.doses.push({ id: e.id, at: T });
    physio(s);
  }
  return activePatient(s);
}
const none = run([]);
const cut = run([{ id: "cric", at: 60 }]);
const twice = run([{ id: "cric", at: 60 }, { id: "cric", at: 120 }]);
const shut = run([{ id: "cric", at: 60 }, { id: "sutureCric", at: 180 }]);
const base = none.activeBleedRate;
ok(!none.woundBleedByLocation.cricSite, "no cric, no neck bleed");
ok(Math.abs(cut.activeBleedRate - base - 0.005) < 1e-9, "cric adds the bleed once across many ticks");
ok(Math.abs(twice.activeBleedRate - base - 0.005) < 1e-9, "a second cric dose does not add it again");
// Same patient, volume at 2 min against 10 min (traits differ between patients, so never compare across runs).
ok(Math.abs(shut.activeBleedRate - base) < 1e-9 && shut.woundBleedByLocation.cricSite === 0, "suturing removes exactly that bleed");
// The consumer: the engine's own hemorrhage step takes blood at the declared rate, once the site is open.
const probe = (rate) => { const q = activePatient({ scen: "abdPain", t: 0, doses: [], given: {}, activePatientId: null, ...{} }); q.activeBleedRate = rate; const v0 = q.totalBloodVol; updateHemorrhage(q, 0.1); return v0 - q.totalBloodVol; };
ok(probe(0.005) > 0 && probe(0) === 0, "the hemorrhage step takes blood for the open site and none without it");

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
