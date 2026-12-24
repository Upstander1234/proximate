// verifyAirwayPatency.mjs: the upper airway as continuous state (physio/airwayPatency.js), the
// first item of the physiology expansion plan.
//
// Two-sided throughout, and the two sides are the whole point of the change: obstruction appears
// when consciousness falls and nothing is holding the airway open, and it goes away when the jaw
// is held, the patient is rolled or a device goes in — and it comes BACK when the hand comes off.
// The old latch could only ever pass the first half.
//
// The patient arms all run the real engine through the real 3D call runtime, the same harness
// verifyAirwayAdjuncts.mjs uses, so what is measured is a patient breathing, not a formula.
import { createPatientRuntime } from "../sim3d/call/patientRuntime.js";
import { updateAirwayPatency, pharyngealTone, airwayClosed, COMPLETE_OBSTRUCTION } from "../physio/airwayPatency.js";

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };

// ---- tone, on its own ------------------------------------------------------
const tone = (o) => pharyngealTone({ consciousness: "awake", ...o });
check("an awake patient holds his own airway open", tone() === 1);
check("tone falls step by step as consciousness does",
  tone({ consciousness: "drowsy" }) < tone({ consciousness: "confused" }) &&
  tone({ consciousness: "unconscious" }) < tone({ consciousness: "drowsy" }) &&
  tone({ consciousness: "coma" }) < tone({ consciousness: "unconscious" }),
  [tone({ consciousness: "confused" }), tone({ consciousness: "drowsy" }), tone({ consciousness: "unconscious" }), tone({ consciousness: "coma" })].join(" "));
check("sedation takes tone on top of the arousal it produces",
  tone({ consciousness: "drowsy", sedationDepth: 0.5 }) < tone({ consciousness: "drowsy" }));
check("a paralytic abolishes it whatever the patient's arousal",
  tone({ consciousness: "awake", neuromuscularBlock: 1 }) === 0);

// ---- obstruction, on its own ----------------------------------------------
const obs = (o) => { const p = { consciousness: "unconscious", airway: "clear", ...o }; updateAirwayPatency(p); return p.airwayObstruction; };
const unsupported = obs();
check("an unconscious supine patient with nothing holding his airway obstructs",
  unsupported > 0.3 && unsupported < COMPLETE_OBSTRUCTION, unsupported.toFixed(2));
check("an awake one does not", obs({ consciousness: "awake" }) === 0);
check("a drowsy one obstructs a little, not a lot",
  obs({ consciousness: "drowsy" }) > 0 && obs({ consciousness: "drowsy" }) < unsupported / 4,
  obs({ consciousness: "drowsy" }).toFixed(3));
check("a comatose one has most of his pharynx shut", obs({ consciousness: "coma" }) > 0.6,
  obs({ consciousness: "coma" }).toFixed(2));
check("a jaw thrust relieves more of it than a head tilt, and neither relieves all of it",
  obs({ airwayManualRelief: 0.8 }) < obs({ airwayManualRelief: 0.6 }) && obs({ airwayManualRelief: 0.8 }) > 0,
  `${obs({ airwayManualRelief: 0.6 }).toFixed(2)} vs ${obs({ airwayManualRelief: 0.8 }).toFixed(2)}`);
check("let go of it and the obstruction is back where it started",
  obs({ airwayManualRelief: 0 }) === unsupported);
check("a hand and an adjunct together leave less than either alone",
  obs({ airwayManualRelief: 0.6, airwayDeviceRelief: 0.75 }) < obs({ airwayDeviceRelief: 0.75 }),
  obs({ airwayManualRelief: 0.6, airwayDeviceRelief: 0.75 }).toFixed(3));
check("rolling him onto his side takes most of it away without anybody holding anything",
  obs({ lateralPosition: 1 }) < unsupported * 0.4 && obs({ lateralPosition: 1 }) > 0,
  obs({ lateralPosition: 1 }).toFixed(2));
check("half way over is half the relief, and the posture the 3D roll writes counts the same as the procedure",
  obs({ lateral: 0.5 }) > obs({ lateral: 1 }) && obs({ lateral: 0.5 }) < unsupported &&
  obs({ lateral: 1 }) === obs({ lateralPosition: 1 }),
  `${obs({ lateral: 0.5 }).toFixed(2)} at half, ${obs({ lateral: 1 }).toFixed(2)} all the way`);
check("a tube bypasses the pharynx altogether", obs({ consciousness: "coma", airwayBypassed: 1 }) === 0);
check("so does a stoma", obs({ consciousness: "coma", tracheostomy: 1 }) === 0);
// Soft-tissue collapse tops out below the complete-obstruction line on purpose: a patient whose
// dilator tone is gone entirely still has an airway a bag can move air into once somebody holds the
// jaw, and the line itself belongs to the foreign body, which nothing in the hands relieves.
check("tone gone entirely is the worst a collapse gets, and it is short of completely shut",
  obs({ consciousness: "unconscious", neuromuscularBlock: 1 }) > 0.8 &&
  obs({ consciousness: "unconscious", neuromuscularBlock: 1 }) < COMPLETE_OBSTRUCTION,
  obs({ consciousness: "unconscious", neuromuscularBlock: 1 }).toFixed(2));
check("CPAP splints it open, because the pressure never comes off",
  obs({ neuromuscularBlock: 1, appliedPEEP: 10 }) < obs({ neuromuscularBlock: 1 }) / 2,
  obs({ neuromuscularBlock: 1, appliedPEEP: 10 }).toFixed(2));

// A foreign body is the one obstruction none of that touches.
check("nothing the crew can do with their hands relieves a foreign body",
  obs({ airway: "occluded", airwayManualRelief: 0.8, airwayDeviceRelief: 0.75, lateralPosition: 1 }) === 1 &&
  airwayClosed({ airwayObstruction: 1 }));
check("and an awake patient with one in his larynx is still obstructed",
  obs({ consciousness: "awake", airway: "occluded" }) === 1);

// ---- the patient, through the engine --------------------------------------
/** Pinned traits, for the same reason verifyAirwayAdjuncts.mjs pins them: these arms are compared. */
function pinNeutral(rt) {
  const p = rt.patient;
  const r = p.pulmonaryReserve;
  if (r > 0 && r !== 1) { p.compliance /= r; p.airwayResistance *= r; p.tissueResistance *= r; }
  p.pulmonaryReserve = 1; p.metabolicRate = 1; p.baroreflexGain = 1; p.painSensitivity = 1;
  p.vascularReactivity = 1; p.renalReserve = 1; p.fluidKinetics = 1;
  p.hemorrhageVagalSusceptibility = 0;
  return rt;
}

// The od scenario is an unconscious opioid overdose: the exact patient this mechanism is about.
// `at` is when the measure goes on, `off` when it comes off again, in sim-seconds.
function run({ proc = null, at = 30, off = null, seconds = 420, bag = false, seal = 1 } = {}) {
  const rt = pinNeutral(createPatientRuntime("od"));
  let dose = null;
  for (let i = 0; i < seconds * 10; i++) {
    if (proc && Math.abs(rt.state.t - at) < 0.05) dose = rt.give(proc);
    // The crew taking their hands off, exactly as sceneUi's "let go of the head" does it: the dose
    // record goes and the live instance pk.js built from it goes with it (patientRuntime.dropDose).
    if (dose && off != null && Math.abs(rt.state.t - off) < 0.05) {
      rt.state.doses = rt.state.doses.filter((d) => d !== dose);
      rt.patient.drugInstances = rt.patient.drugInstances.filter((dr) => dr.doseRef !== dose);
    }
    if (bag && rt.state.t > at) rt.bvm(seal, 1);
    rt.update(0.1);
  }
  const p = rt.patient;
  return { obstruction: p.airwayObstruction, tone: p.pharyngealTone, vt: p.vt, rr: p.rr, va: p.va,
    paco2: p.paco2, sao2: p.sao2, wob: p.workOfBreathing, cons: p.consciousness };
}

const nothing = run();
const thrust = run({ proc: "jawThrust" });
const tilt = run({ proc: "headTilt" });
const opa = run({ proc: "opa" });
const rolled = run({ proc: "recovery" });
const letGo = run({ proc: "jawThrust", at: 30, off: 120 });
const row = (n, r) => console.log(`  ${n.padEnd(22)} ${r.cons.padEnd(12)} tone ${r.tone.toFixed(2)}  obs ${r.obstruction.toFixed(2)}  vt ${r.vt.toFixed(3)}  rr ${r.rr.toFixed(1)}  VA ${r.va.toFixed(2)}  PaCO2 ${r.paco2.toFixed(0)}  SaO2 ${r.sao2.toFixed(0)}  WOB ${r.wob.toFixed(4)}`);
console.log("  7 minutes into the overdose, each arm otherwise identical:");
row("nothing", nothing);
row("head tilt", tilt);
row("jaw thrust", thrust);
row("oral airway", opa);
row("recovery position", rolled);
row("thrust, then let go", letGo);
console.log(`  alveolar ventilation unsupported / held: ${(nothing.va / thrust.va).toFixed(2)} of the held value`);

check("the obtunded overdose obstructs his own airway and nobody had to script it",
  nothing.obstruction > 0.2, nothing.obstruction.toFixed(2));
check("that costs him real alveolar ventilation, and not so much that he is apneic",
  nothing.va < thrust.va * 0.9 && nothing.va > thrust.va * 0.1,
  `${(nothing.va / thrust.va * 100).toFixed(0)}% of the held value`);
check("and it costs him work of breathing, which is what tires him out",
  nothing.wob > thrust.wob * 1.05, `${nothing.wob.toFixed(4)} vs ${thrust.wob.toFixed(4)}`);
check("a head tilt gets his air back", tilt.va > nothing.va * 1.1 && tilt.paco2 < nothing.paco2 - 5,
  `VA ${tilt.va.toFixed(2)} vs ${nothing.va.toFixed(2)}, PaCO2 ${tilt.paco2.toFixed(0)} vs ${nothing.paco2.toFixed(0)}`);
check("a jaw thrust leaves less of the pharynx shut than a head tilt does",
  thrust.obstruction < tilt.obstruction,
  `${thrust.obstruction.toFixed(2)} vs ${tilt.obstruction.toFixed(2)}`);
// At this patient's depth both maneuvers clear enough of the obstruction that the flow ceiling no
// longer binds, so their ventilation is the same and the difference between them shows in how much
// pharynx is left shut (above) — which is what would separate them on a deeper patient.
check("an oral airway does the job without a pair of hands",
  opa.va > nothing.va * 1.1 && opa.obstruction < nothing.obstruction / 2);
check("the recovery position does too",
  rolled.va > nothing.va * 1.1 && rolled.obstruction < nothing.obstruction / 2);
check("let go of the jaw and the airway falls shut again, worse than it ever was held",
  letGo.obstruction > thrust.obstruction + 0.3 && letGo.va < thrust.va * 0.85,
  `obstruction ${letGo.obstruction.toFixed(2)} against ${thrust.obstruction.toFixed(2)} held, VA ${letGo.va.toFixed(2)} against ${thrust.va.toFixed(2)}`);
check("holding it changed nothing permanent: CO2 climbs again after the hand comes off",
  letGo.paco2 > thrust.paco2 + 2, `${letGo.paco2.toFixed(0)} vs ${thrust.paco2.toFixed(0)} mmHg`);

// THE MASK'S OWN GRIP. A C-grip on a sealed mask lifts the mandible, so bagging somebody holds
// their airway open too (data/procedures.js, bvm's airwayOpen) — but only while the mask is really
// against the face. A mask lifted clear vents the squeeze to the room and holds nothing, and these
// two arms are the difference: the same bagging, the same patient, one sealed and one not.
const bagSealed = run({ bag: true });
const bagLifted = run({ bag: true, seal: 0 });
console.log(`  bagged with a seal: obs ${bagSealed.obstruction.toFixed(2)} vt ${bagSealed.vt.toFixed(3)} PaCO2 ${bagSealed.paco2.toFixed(0)}; mask lifted off: obs ${bagLifted.obstruction.toFixed(2)} vt ${bagLifted.vt.toFixed(3)} PaCO2 ${bagLifted.paco2.toFixed(0)}`);
check("a sealed mask holds the airway open as well as ventilating through it",
  bagSealed.obstruction < 0.15 && bagSealed.paco2 < nothing.paco2 - 10,
  `obstruction ${bagSealed.obstruction.toFixed(2)}, PaCO2 ${bagSealed.paco2.toFixed(0)} against ${nothing.paco2.toFixed(0)} unbagged`);
check("a mask held off the face holds nothing, and the pharynx stays shut",
  bagLifted.obstruction > bagSealed.obstruction + 0.2 && bagLifted.paco2 > bagSealed.paco2,
  `${bagLifted.obstruction.toFixed(2)} against ${bagSealed.obstruction.toFixed(2)}`);

// A complete obstruction still moves nothing at all, bag or no bag: the fbao patient is unchanged
// by the new graded middle.
const fbao = (() => {
  const rt = pinNeutral(createPatientRuntime("od"));
  rt.patient.airway = "occluded";
  for (let i = 0; i < 100; i++) { rt.bvm(1, 1); rt.update(0.1); }
  return { obstruction: rt.patient.airwayObstruction, vt: rt.patient.vt };
})();
check("a complete obstruction moves no air however hard anybody bags it",
  fbao.obstruction === 1 && fbao.vt === 0);

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
