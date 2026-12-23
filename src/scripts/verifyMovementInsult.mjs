// verifyMovementInsult.mjs — a jolt reaches the patient. The stair chair and the bed transfer both
// emitted one and nothing read it, so a rough carry cost time and the body felt nothing.
// Run: node src/scripts/verifyMovementInsult.mjs
import { Patient } from "../physio/patient.js";
import { joltStimulus } from "../physio/movement.js";
import { createPatientRuntime } from "../sim3d/call/patientRuntime.js";

const STEP = 4;
let pass = 0, fail = 0;
const check = (name, ok, detail = "") => { (ok ? pass++ : fail++); console.log(`  ${ok ? "PASS" : "FAIL"}  ${name.padEnd(60)} ${detail}`); };

// One body, every trait pinned, so a comparison measures the jolt and not the draw (see
// auditTraitDraw.mjs). intrinsicPain is held each tick the way a painful injury holds it.
function body({ pain = 8, ...over } = {}) {
  const p = new Patient({
    age: 40, sex: "male", weight: 80, baroreflexGain: 1, painSensitivity: 1, fluidKinetics: 1,
    metabolicRate: 1, vascularReactivity: 1, renalReserve: 1, pulmonaryReserve: 1,
    hemorrhageVagalSusceptibility: 0, ...over,
  }, 0);
  const s = { t: 0, doses: [], given: {}, _roster: [] };
  const run = (seconds, each) => {
    for (let i = 0; i < seconds / STEP; i++) {
      p.intrinsicPain = pain;
      if (each) each(p, s.t);
      s.t += STEP; p.lastUpdate = s.t - STEP; p.update(STEP / 60, s);
    }
  };
  return { p, s, run };
}

console.log("== a jolt hurts");
{
  const hurt = body({ pain: 8 }); hurt.run(60);
  const beforeHurt = hurt.p.drugPain;
  hurt.run(STEP, (p) => { p.moveStim = joltStimulus(true); });
  check("a hard jolt through an injured body raises the pain it feels", hurt.p.drugPain > beforeHurt + 2,
    `${beforeHurt.toFixed(2)} -> ${hurt.p.drugPain.toFixed(2)} of 10`);

  const well = body({ pain: 0 }); well.run(60);
  const beforeWell = well.p.drugPain;
  well.run(STEP, (p) => { p.moveStim = joltStimulus(true); });
  check("the same jolt through a body with nothing wrong barely registers",
    well.p.drugPain - beforeWell < 0.8 && well.p.drugPain > beforeWell,
    `${beforeWell.toFixed(2)} -> ${well.p.drugPain.toFixed(2)}, a rise of ${(well.p.drugPain - beforeWell).toFixed(2)}`);

  const soft = body({ pain: 8 }); soft.run(60);
  const beforeSoft = soft.p.drugPain;
  soft.run(STEP, (p) => { p.moveStim = joltStimulus(false); });
  check("a soft jolt costs less than a hard one", soft.p.drugPain - beforeSoft < hurt.p.drugPain - beforeHurt,
    `soft +${(soft.p.drugPain - beforeSoft).toFixed(2)} against hard +${(hurt.p.drugPain - beforeHurt).toFixed(2)}`);
}

console.log("== and then it fades");
{
  const b = body({ pain: 8 }); b.run(60);
  const settled = b.p.drugPain;
  b.run(STEP, (p) => { p.moveStim = joltStimulus(true); });
  const spike = b.p.drugPain;
  b.run(60);
  check("a single jolt is spent rather than held", b.p.drugPain < settled + 0.35,
    `${settled.toFixed(2)} -> ${spike.toFixed(2)} -> ${b.p.drugPain.toFixed(2)} a minute later`);
  check("the stimulus itself is spent too", (b.p.moveStim || 0) < 0.01, `moveStim ${(b.p.moveStim || 0).toFixed(4)}`);

  const rough = body({ pain: 8 }); rough.run(60);
  const before = rough.p.drugPain;
  // A bumped descent: a jolt at every nosing for most of a minute, which is what the chair emits
  // when it is held too upright on a flight.
  rough.run(48, (p) => { p.moveStim = joltStimulus(false); });
  check("a bumped descent holds the pain up where one jolt does not", rough.p.drugPain > before + 1,
    `${before.toFixed(2)} -> ${rough.p.drugPain.toFixed(2)} of 10`);
}

console.log("== it goes through the mechanisms that were already there");
{
  const plain = body({ pain: 6 }); plain.run(60);
  const p0 = plain.p.drugPain;
  plain.run(STEP, (p) => { p.moveStim = joltStimulus(true); });
  const plainRise = plain.p.drugPain - p0;

  const sensitized = body({ pain: 6 }); sensitized.run(60);
  const s0 = sensitized.p.drugPain;
  sensitized.run(STEP, (p) => { p.moveStim = joltStimulus(true); p.centralSensitization = 1; });
  check("a sensitized body pays more for the same jolt", sensitized.p.drugPain - s0 > plainRise,
    `+${(sensitized.p.drugPain - s0).toFixed(2)} against +${plainRise.toFixed(2)}`);

  const blocked = body({ pain: 6 }); blocked.run(60, (p) => { p.nerveBlockDepth = 1; });
  const b0 = blocked.p.drugPain;
  blocked.run(STEP, (p) => { p.moveStim = joltStimulus(true); p.nerveBlockDepth = 1; });
  check("a blocked limb jolted on the stairs hurts less than an unblocked one",
    blocked.p.drugPain < plain.p.drugPain,
    `${b0.toFixed(2)} -> ${blocked.p.drugPain.toFixed(2)} against ${p0.toFixed(2)} -> ${plain.p.drugPain.toFixed(2)}`);
  // But the RISE is the same, because the block is a flat subtraction from a whole-body pain
  // scalar rather than the silencing of one limb: it lowers the floor the jolt lands on and not
  // what the jolt itself is worth, until the subtraction bottoms out at nothing. That is the
  // per-region limitation docs/design/3d.md already records for the survey, showing up here, and
  // it is worth holding so a later per-region pain model has something to break.
  check("though the block lowers the floor rather than the jolt, which is the per-region gap",
    Math.abs((blocked.p.drugPain - b0) - plainRise) < 0.01,
    `blocked +${(blocked.p.drugPain - b0).toFixed(2)}, unblocked +${plainRise.toFixed(2)}`);

  const tender = body({ pain: 6 }); tender.run(60);
  const t0 = tender.p.drugPain;
  tender.run(STEP, (p) => { p.moveStim = joltStimulus(true); p.painSensitivity = 1.4; });
  check("and a patient who feels pain more keenly pays more again", tender.p.drugPain - t0 > plainRise,
    `+${(tender.p.drugPain - t0).toFixed(2)} against +${plainRise.toFixed(2)}`);
}

console.log("== nobody is jolted who is not being moved");
{
  const still = body({ pain: 8 }); still.run(300);
  check("a patient nobody touches never accrues any of it",
    (still.p.moveStim || 0) === 0 && (still.p.movementPain || 0) === 0,
    `moveStim ${still.p.moveStim} movementPain ${still.p.movementPain}`);
}

console.log("== the carrier says a jolt landed, through the runtime");
{
  const rt = createPatientRuntime("od");
  rt.update(0.1);
  const pat = rt.patient;
  check("the runtime starts with nothing on it", (pat.moveStim || 0) === 0, `moveStim ${pat.moveStim}`);
  // The one line a scene wires: on: (ev, d) => { if (ev === "jolt") runtime.jolted(d.hard); }
  rt.jolted(false);
  const soft = pat.moveStim;
  rt.jolted(true);
  check("a hard jolt outranks a soft one landing in the same breath", pat.moveStim > soft && pat.moveStim === joltStimulus(true),
    `${soft} then ${pat.moveStim}`);
  rt.update(0.1);
  check("and the engine spends it", pat.moveStim < joltStimulus(true), `moveStim ${pat.moveStim.toFixed(3)}`);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
