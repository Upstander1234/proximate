// Regression for the trait-pinning gap (2026-12-23): pulmonaryReserve and
// renalReserve are baked into compliance, airway and tissue resistance and
// baseGfr inside the patient constructor, so a suite that pins the trait
// AFTERWARDS leaves the derived baseline sitting on the draw. Two patients
// mechanismWiring.mjs believed were identical measured 13.5% apart on GFR and
// 12-14% apart on work of breathing and airway resistance, which is wider than
// several of its own assertVersus margins. Patient.setReserveTraits() rescales
// those baselines by the ratio between the old trait and the new one, which is
// exact and keeps every later modifier (copd, renalDisease) intact.
//
// Run: node src/scripts/verifyTraitPinning.mjs
import { physio, activePatient } from "../physiology.js";

let pass = 0, fail = 0;
const check = (label, ok, info = "") => {
  ok ? pass++ : fail++;
  console.log(`${ok ? "PASS" : "FAIL"} ${label}  ${info}`);
};

// One freshly built patient, settled a tick so the scenario has applied itself.
function build(scen, pin) {
  const s = { t: 0, scen, doses: [], done: {}, given: {} };
  physio(s);
  const p = activePatient(s);
  pin?.(p);
  s.t = 1; physio(s);
  return activePatient(s);
}
const PIN = (p) => p.setReserveTraits({ pulmonaryReserve: 1, renalReserve: 1 });
const FIELDS = ["compliance", "airwayResistance", "tissueResistance", "baseGfr"];
const spreadOf = (scen, pin, n = 8) => {
  const out = {};
  for (const f of FIELDS) out[f] = [];
  for (let i = 0; i < n; i++) {
    const p = build(scen, pin);
    for (const f of FIELDS) out[f].push(p[f]);
  }
  const worst = { f: null, rel: 0 };
  for (const f of FIELDS) {
    const lo = Math.min(...out[f]), hi = Math.max(...out[f]);
    const rel = (hi - lo) / ((lo + hi) / 2 || 1);
    if (rel > worst.rel) { worst.f = f; worst.rel = rel; }
  }
  return worst;
};

// ---- The defect itself, so this file says what it is protecting -------------
{
  const drawn = spreadOf("abdPain", (p) => {
    // The old pinning: set the field and nothing else.
    p.renalReserve = 1; p.pulmonaryReserve = 1;
  });
  check("setting the trait alone leaves the baselines on the draw",
    drawn.rel > 0.05, `${drawn.f} varies ${(drawn.rel * 100).toFixed(1)}% across eight patients`);
}
{
  const pinned = spreadOf("abdPain", PIN);
  // Not exactly zero: the rescale divides by the draw and multiplies by one, so
  // two patients agree to the last bits of a double rather than bit for bit.
  check("rescaling them leaves nothing to vary",
    pinned.rel < 1e-9, `widest ${pinned.f ?? "none"} ${pinned.rel.toExponential(1)}`);
}
for (const scen of ["asthmaAttack", "copdExacerbationCall", "bronchiolitisInfant", "chronicKidneyDisease"]) {
  const pinned = spreadOf(scen, PIN, 6);
  check(`and on ${scen} too`, pinned.rel < 1e-9, `widest ${pinned.rel.toExponential(1)}`);
}

// ---- The modifiers a re-derivation from the formula would have wiped --------
{
  // copd multiplies compliance by 1.6 and airway resistance by 1.8 AFTER the
  // trait is applied, so both have to survive the rescale.
  const copd = build("copdExacerbationCall", PIN);
  const plain = build("abdPain", PIN);
  const cRatio = copd.compliance / (0.09 * copd.massScale);
  const rRatio = copd.airwayResistance / (2 / Math.max(0.3, Math.sqrt(copd.massScale)));
  check("copd keeps its 1.6 on compliance", Math.abs(cRatio - 1.6) < 1e-9, cRatio.toFixed(6));
  check("and its 1.8 on airway resistance", Math.abs(rRatio - 1.8) < 1e-9, rRatio.toFixed(6));
  check("while a chest with no disease sits on the bare baseline",
    Math.abs(plain.compliance - 0.09 * plain.massScale) < 1e-9, plain.compliance.toFixed(6));
  check("and copd does not touch tissue resistance",
    Math.abs(copd.tissueResistance - 2.2 / Math.max(0.3, Math.sqrt(copd.massScale))) < 1e-9,
    copd.tissueResistance.toFixed(4));
}

// ---- Pinning to something other than neutral --------------------------------
{
  // A trait pinned low has to land where a patient drawn low would have.
  const low = build("abdPain", (p) => p.setReserveTraits({ pulmonaryReserve: 0.85, renalReserve: 0.8 }));
  const one = build("abdPain", PIN);
  check("a low lung reserve lands below neutral",
    Math.abs(low.compliance - one.compliance * 0.85) < 1e-9 && low.airwayResistance > one.airwayResistance,
    `compliance ${low.compliance.toFixed(5)} vs ${one.compliance.toFixed(5)}, resistance ${low.airwayResistance.toFixed(3)} vs ${one.airwayResistance.toFixed(3)}`);
  check("and a low kidney reserve filters less",
    Math.abs(low.baseGfr - one.baseGfr * 0.8) < 1e-6, `${low.baseGfr.toFixed(2)} vs ${one.baseGfr.toFixed(2)}`);

  const high = build("abdPain", (p) => p.setReserveTraits({ pulmonaryReserve: 1.15, renalReserve: 1.2 }));
  check("a high reserve goes the other way",
    high.compliance > one.compliance && high.airwayResistance < one.airwayResistance && high.baseGfr > one.baseGfr,
    `compliance ${high.compliance.toFixed(5)}, resistance ${high.airwayResistance.toFixed(3)}, gfr ${high.baseGfr.toFixed(1)}`);
}

// ---- Called twice, and called with nothing ----------------------------------
{
  const once = build("abdPain", PIN);
  const twice = build("abdPain", (p) => { PIN(p); PIN(p); PIN(p); });
  check("pinning more than once changes nothing",
    FIELDS.every((f) => Math.abs(once[f] - twice[f]) < 1e-12),
    FIELDS.map((f) => twice[f].toFixed(4)).join(", "));
  const bare = build("abdPain", (p) => p.setReserveTraits());
  check("and pinning nothing leaves the draw alone",
    bare.pulmonaryReserve >= 0.85 && bare.pulmonaryReserve <= 1.15 && bare.renalReserve >= 0.8 && bare.renalReserve <= 1.2,
    `lung ${bare.pulmonaryReserve.toFixed(3)}, kidney ${bare.renalReserve.toFixed(3)}`);
}

// ---- The small-patient clamp -------------------------------------------------
{
  // An infant is small enough that sqrt(massScale) * reserve falls under the
  // 0.3 floor, so the resistance rescale is NOT a plain multiply. It still has
  // to land exactly where construction with a neutral trait would.
  const low = build("bronchiolitisInfant", (p) => p.setReserveTraits({ pulmonaryReserve: 0.85 }));
  const root = Math.sqrt(low.massScale);
  check("the clamp is the binding term for a small patient with a low reserve",
    root * 0.85 < 0.3 && root > 0.3, `root ${root.toFixed(4)}, root*0.85 ${(root * 0.85).toFixed(4)}`);
  check("and a clamped resistance lands where construction would put it",
    Math.abs(low.tissueResistance - 2.2 / Math.max(0.3, root * 0.85)) < 1e-9,
    `tissue ${low.tissueResistance.toFixed(4)} against ${(2.2 / Math.max(0.3, root * 0.85)).toFixed(4)}`);
  const one = build("bronchiolitisInfant", PIN);
  check("so the low reserve is NOT a plain multiply away from neutral",
    Math.abs(low.tissueResistance - one.tissueResistance / 0.85) > 0.01,
    `clamped ${low.tissueResistance.toFixed(4)}, plain multiply would be ${(one.tissueResistance / 0.85).toFixed(4)}`);
}

console.log(`${pass} passed, ${fail} failed`);
