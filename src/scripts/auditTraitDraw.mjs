// auditTraitDraw.mjs — every patient is dealt eight traits at construction, and a check that builds
// a patient and pins none of them is measuring the body it drew as well as the mechanism it is
// about. Five clean runs do not settle that: an extreme body is rare. This runs the engine with
// every trait pinned to the LOW end of its own range, then the MIDDLE, then the HIGH end, so the
// question is answered in three runs rather than hundreds.
//
// It is two things at once. It measures how far the draw can move a resting body, which is the
// figure anyone setting a band needs. And it proves the instrument bites, so the instrument cannot
// quietly stop working: if patient.js's draw is rewritten, the pin fails loudly here instead of
// pinning nothing while every suite still passes.
//
// To ask the same question of any other suite, run it at both ends and compare:
//   for g in -1 1; do PROXIMATE_TRAIT_GAUSS=$g \
//     node --import ./src/scripts/_traitDrawLoader.mjs src/scripts/verifyX.mjs; done
// A suite whose result differs between the two ends has an assertion measuring the draw. On
// 2026-12-23 every patient-building suite that pins no trait was run that way and none differed.
//
// Run: node src/scripts/auditTraitDraw.mjs
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { Patient } from "../physio/patient.js";

const TRAITS = [
  // trait, spread, so the low end is 1 - spread and the high end 1 + spread. The clamp bounds in
  // patient.js sit outside these, because the draw itself is bounded to +-1 before the spread.
  ["baroreflexGain", 0.18], ["fluidKinetics", 0.22], ["metabolicRate", 0.12],
  ["painSensitivity", 0.22], ["vascularReactivity", 0.16], ["renalReserve", 0.15],
  ["pulmonaryReserve", 0.12],
];
const STEP = 4, SETTLE_MIN = 60;

// A resting, condition-less, dose-less adult, left alone for an hour: the quietest body the engine
// can produce, so anything that moves here moves because of the traits and nothing else.
function measure() {
  const p = new Patient({ age: 35, sex: "male", weight: 70 }, 0);
  const s = { t: 0, doses: [], given: {}, _roster: [] };
  for (let T = STEP; T <= SETTLE_MIN * 60; T += STEP) { s.t = T; p.lastUpdate = T - STEP; p.update(STEP / 60, s); }
  const out = { vo2: p.vo2Demand, gfr: p.gfr, map: p.map, paco2: p.paco2, vagal: p.hemorrhageVagalSusceptibility };
  for (const [t] of TRAITS) out[t] = p[t];
  return out;
}

if (process.argv.includes("--measure")) {
  console.log(JSON.stringify(measure()));
} else {
  const self = fileURLToPath(import.meta.url);
  const loader = new URL("./_traitDrawLoader.mjs", import.meta.url).pathname;
  const at = {};
  for (const g of [-1, 0, 1]) {
    const raw = execFileSync(process.execPath, ["--import", loader, self, "--measure"], {
      env: { ...process.env, PROXIMATE_TRAIT_GAUSS: String(g) }, encoding: "utf8", maxBuffer: 1 << 24,
    });
    at[g] = JSON.parse(raw.trim().split("\n").pop());
  }
  let pass = 0, fail = 0;
  const check = (name, ok, detail) => { (ok ? pass++ : fail++); console.log(`  ${ok ? "PASS" : "FAIL"}  ${name.padEnd(58)} ${detail}`); };

  console.log("== the pin bites");
  for (const [t, spread] of TRAITS) {
    const lo = at[-1][t], mid = at[0][t], hi = at[1][t];
    check(`${t} sits at both ends of its own range`,
      Math.abs(lo - (1 - spread)) < 1e-9 && Math.abs(mid - 1) < 1e-9 && Math.abs(hi - (1 + spread)) < 1e-9,
      `${lo.toFixed(3)} / ${mid.toFixed(3)} / ${hi.toFixed(3)} against ${(1 - spread).toFixed(2)} / 1 / ${(1 + spread).toFixed(2)}`);
  }
  check("the vagal susceptibility is a minority phenotype, so its ends are 0 and 1",
    at[-1].vagal === 0 && at[0].vagal === 0 && at[1].vagal === 1,
    `${at[-1].vagal} / ${at[0].vagal} / ${at[1].vagal}`);

  console.log("== and the draw is not small, so a narrow band would catch it");
  // Measured 2026-12-23 on a resting 35-year-old man at 70 kg, an hour in. Thresholds sit just
  // inside each measured spread: they exist to fail if a rewrite ever makes the draw inert, which
  // would make every "nothing differed" result above meaningless.
  const spread = (k) => at[1][k] - at[-1][k];
  check("resting oxygen demand moves by more than 40 mL/min", spread("vo2") > 40,
    `${at[-1].vo2.toFixed(1)} -> ${at[1].vo2.toFixed(1)} mL/min, a spread of ${spread("vo2").toFixed(1)}`);
  check("GFR moves by more than 25 mL/min", spread("gfr") > 25,
    `${at[-1].gfr.toFixed(1)} -> ${at[1].gfr.toFixed(1)} mL/min, a spread of ${spread("gfr").toFixed(1)}`);
  check("mean pressure moves by more than 6 mmHg", spread("map") > 6,
    `${at[-1].map.toFixed(1)} -> ${at[1].map.toFixed(1)} mmHg, a spread of ${spread("map").toFixed(1)}`);
  check("all three climb with the draw rather than wandering",
    at[-1].vo2 < at[0].vo2 && at[0].vo2 < at[1].vo2 && at[-1].gfr < at[0].gfr && at[0].gfr < at[1].gfr
      && at[-1].map < at[0].map && at[0].map < at[1].map,
    `vo2 ${at[-1].vo2.toFixed(0)}/${at[0].vo2.toFixed(0)}/${at[1].vo2.toFixed(0)}, gfr ${at[-1].gfr.toFixed(0)}/${at[0].gfr.toFixed(0)}/${at[1].gfr.toFixed(0)}`);
  // The one resting number the draw barely reaches, and worth holding: the ventilatory controller
  // chases PaCO2 back to its setpoint whatever the body produces, so a bigger oxygen demand buys a
  // faster respiratory rate rather than a higher PaCO2. A regression that broke that would show up
  // here as resting PaCO2 becoming trait-sensitive.
  check("resting PaCO2 stays put, the controller absorbs the demand", Math.abs(spread("paco2")) < 2,
    `${at[-1].paco2.toFixed(2)} -> ${at[1].paco2.toFixed(2)} mmHg, rr carries it instead`);

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
}
