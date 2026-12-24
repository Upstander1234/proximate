// verifyBvmSeal.mjs: the hands-on bag-valve-mask seal (docs/design/3d.md, the bag-mask item of the
// first call). Pure rules first: the hold move (force, fatigue, drag), the seal fraction (fit and
// press, both sides), one hand against two. Then the patient: squeezes sealed well, squeezes that
// leak, and no bagging, through the same quality rule and runtime the scene uses, with the
// engine's own saturation and PaCO2 as the measure, over repeated trials.
import { createMoves } from "../sim3d/interact/moves.js";
import { BVM_MASK, sealFraction, FIT_M, OFF_M } from "../sim3d/interact/bvm.js";
import { bvmQuality } from "../call/bvmQuality.js";
import { createPatientRuntime } from "../sim3d/call/patientRuntime.js";
import { SCEN } from "../data/scenarios.js";

// ONE BODY FOR EVERY ARM. The engine draws a fresh patient per runtime, and the per-patient traits
// include pulmonaryReserve, which scales compliance and airway resistance AT CONSTRUCTION — the two
// numbers that set how much of a squeeze reaches the chest. Left random, the sealed arm's own PaCO2
// ranged 44 to 60 across draws, so the comparison between arms was measuring the body as much as
// the technique and the suite failed about one run in three on its own noise. The traits take an
// override from the scenario's patient (physio/patient.js), so they are pinned here, before any
// runtime is built. mechanismWiring.mjs pins the same set after construction, which is too late for
// this one.
SCEN.od.patient = {
  ...SCEN.od.patient,
  baroreflexGain: 1, metabolicRate: 1, painSensitivity: 1, vascularReactivity: 1,
  renalReserve: 1, pulmonaryReserve: 1, fluidKinetics: 1, hemorrhageVagalSusceptibility: 0,
};

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };
const run = (m, seconds, dt = 0.1) => { for (let t = 0; t < seconds; t += dt) m.tick(dt); };

// The hold move.
const m = createMoves(BVM_MASK.one);
check("the mask starts off center, so placing it is the player's work", Math.hypot(m.state.x, m.state.y) > OFF_M);
run(m, 1);
check("nobody pressing: no force", m.pressing === 0);
m.grip(true); run(m, 1);
check("held down, the press builds to full within a second", m.pressing > 0.95, m.pressing.toFixed(2));
run(m, 60);
const tired = m.pressing;
check("a minute of one-handed holding tires the hand", tired < 0.9 && tired > 0.6, tired.toFixed(2));
m.grip(false); run(m, 1);
check("let go, the press is gone", m.pressing === 0);
run(m, 120);
check("resting lets the hand recover", m.state.fatigue < 0.05, m.state.fatigue.toFixed(2));
const free = createMoves(BVM_MASK.one), pressed = createMoves(BVM_MASK.one);
free.drag(50, 0, 0.1); pressed.grip(true); pressed.drag(50, 0, 0.1);
const moved = (q) => q.state.x - BVM_MASK.one.start[0];
check("a pressed mask slides less than a free one for the same hand movement", moved(pressed) > 0 && moved(pressed) < moved(free) * 0.5, `${moved(pressed).toFixed(4)} vs ${moved(free).toFixed(4)}`);

// The seal.
check("centered and pressed: sealed", sealFraction({ x: 0, y: 0 }, 1) === 1);
check("centered but not pressed: everything leaks", sealFraction({ x: 0, y: 0 }, 0) === 0);
check("pressed but off the nose bridge by 3 cm: everything leaks", sealFraction({ x: 0, y: 0.03 }, 1) === 0);
const half = sealFraction({ x: (FIT_M + OFF_M) / 2, y: 0 }, 1);
check("partly off: a partial seal", half > 0.3 && half < 0.7, half.toFixed(2));
check("within the cushion's fit, small offsets do not matter", sealFraction({ x: FIT_M * 0.7, y: 0 }, 1) === 1);
check("a light press seals less than a firm one", sealFraction({ x: 0, y: 0 }, 0.3) < sealFraction({ x: 0, y: 0 }, 0.75));
check("a jerking hand lifts an edge", sealFraction({ x: 0, y: 0, rush: 1 }, 1) < 0.6);

// One hand against two, after two minutes of holding a centered mask.
const hold = (mode) => { const q = createMoves(BVM_MASK[mode]); q.state.x = 0; q.state.y = 0; q.grip(true); run(q, 120); return sealFraction(q.state, q.pressing); };
const s1 = hold("one"), s2 = hold("two");
check("after two minutes, two hands seal better than one (Joffe 2010 direction)", s2 > s1 + 0.1, `${s1.toFixed(2)} vs ${s2.toFixed(2)}`);
check("one tired hand still seals most of the breath", s1 > 0.6, s1.toFixed(2));

// The patient: a deep opioid overdose, bagged by squeezes of 0.65 of the bag every 6 s from 30 s,
// each multiplied by the seal, judged once a second exactly as the scene does it.
function bagged(seal, seconds = 420) {
  const rt = createPatientRuntime("od");
  const breaths = [];
  let squeezeAt = null, lastPush = 0;
  for (let i = 0; i < seconds * 10; i++) {
    const t = rt.state.t;
    if (seal != null && t >= 30) {
      if (squeezeAt == null && Math.abs((t - 30) % 6) < 0.05) squeezeAt = t;
      if (squeezeAt != null && t - squeezeAt >= 1.04) { breaths.push({ t: t * 1000, v: 0.65 * seal }); squeezeAt = null; }
      // The seal goes over with the squeezes, as the scene hands it over: it sets the oxygen
      // fraction the mask delivers as well as the volume that gets past the cushion.
      if (breaths.length && t - lastPush >= 1) { lastPush = t; const q = bvmQuality(breaths, t * 1000, { floor: 0 }); if (q) rt.bvm(q.volQ, q.rateQ, seal); }
    }
    rt.update(0.1);
  }
  return { sat: rt.vitals.spo2, paco2: rt.patient.paco2, fio2: rt.patient.effectiveFio2 };
}
const trials = 5;
let goodBeatsLeak = 0, goodBeatsNone = 0, leakNoBetterThanHalf = 0;
const rows = [];
for (let i = 0; i < trials; i++) {
  const good = bagged(1), leak = bagged(0.15), none = bagged(null);
  rows.push(`${good.sat}/${good.paco2.toFixed(0)}/${good.fio2.toFixed(2)} ${leak.sat}/${leak.paco2.toFixed(0)}/${leak.fio2.toFixed(2)} ${none.sat}/${none.paco2.toFixed(0)}/${none.fio2.toFixed(2)}`);
  if (good.paco2 < leak.paco2 - 3) goodBeatsLeak++;
  if (good.sat >= none.sat + 3 && good.paco2 < none.paco2 - 3) goodBeatsNone++;
  // A mask that leaks 85% leaves PaCO2 much nearer the unbagged patient than the well-sealed one.
  if (leak.paco2 - good.paco2 > (none.paco2 - good.paco2) * 0.5) leakNoBetterThanHalf++;
}
console.log("  sat/PaCO2/fraction per trial: sealed, leaking, not bagged:", rows.join(" | "));
check("a sealed mask ventilates: clearly better than no bagging, in most trials", goodBeatsNone >= 4, `${goodBeatsNone} of ${trials}`);
check("a leaking mask leaves PaCO2 higher than a sealed one, in most trials", goodBeatsLeak >= 4, `${goodBeatsLeak} of ${trials}`);
// THE OXIMETER HIDES IT. A mask leaking 85% still raises the fraction enough to keep the
// saturation reassuring (the hypoxia here is hypoventilation, not shunt), while the CO2 stays
// frankly bad. That is the trap the capnograph exists to catch, and it only shows up now that
// the seal sets the fraction as well as the volume.
//
// THE COMPARATOR CHANGED, and the claim is now against the sealed mask rather than against no
// mask at all. This check used to read "the CO2 stays as high as an unbagged patient's", which
// was only true while an unmanaged airway cost a patient nothing. Since the pharynx can fall
// shut (physio/airwayPatency.js), this fixture's unbagged arm went from 93% at PaCO2 55 to 68%
// at 80, because nobody is holding the airway of an unresponsive patient nobody is bagging, and
// a mask leaking 85% is now genuinely better than that: 98% at 68. Measured both ways. What the
// check exists to protect is unchanged and is the first clause: the oximeter reads reassuringly
// while the CO2 is nowhere near adequate, 68 against the sealed mask's 47. The 15 is that
// measured 21 with a margin.
const lastLeak = bagged(0.15), lastGood = bagged(1);
check("a leaking mask still reads well on the oximeter while the CO2 says it is not ventilating",
  lastLeak.sat >= 97 && lastLeak.paco2 > lastGood.paco2 + 15,
  `${lastLeak.sat}% at PaCO2 ${lastLeak.paco2.toFixed(0)}, sealed ${lastGood.sat}% at ${lastGood.paco2.toFixed(0)}`);
check("a mask leaking 85% gives less than half the sealed mask's CO2 clearance, in most trials", leakNoBetterThanHalf >= 4, `${leakNoBetterThanHalf} of ${trials}`);
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
