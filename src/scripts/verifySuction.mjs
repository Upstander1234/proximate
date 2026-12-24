// verifySuction.mjs: suctioning the upper airway (docs/design/3d.md, A5).
// Pure rules first, both sides of each: the vacuum window (too low clears nothing, too high takes
// mucosa), the direction of travel under suction (out clears, in pushes the pool past the glottis),
// how far the tip reached, the pass-length limit, and the depth that stimulates the pharynx. Then
// the patient, through the real engine and the real runtime the scene uses: a pass clears the
// fraction it earned and no more, a pass run the wrong way adds shunt, a tip held at the posterior
// pharynx produces a real vagal bradycardia in a patient who can mount one and none in a patient
// who cannot, and a long pass costs the patient the oxygen it interrupts.
import {
  VACUUM_UNIT_MIN_MMHG, VACUUM_WINDOW, PASS_LIMIT_S, FULL_CLEAR_S, MAX_PASS_FRACTION,
  REACH_FRACTION, MAX_PUSHED_SHUNT, vacuumFactor, vacuumTrauma, pass as suctionPass, liveStimulus,
} from "../sim3d/interact/suction.js";
import { pharyngealVagalGain } from "../physio/airwayAttempt.js";
import { PROCS } from "../data/procedures.js";
import { createPatientRuntime } from "../sim3d/call/patientRuntime.js";

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };

/** Pin the randomized traits, for the reason verifyAirwayAdjuncts.mjs's own pinNeutral gives. */
function pinNeutral(rt) {
  const p = rt.patient;
  const r = p.pulmonaryReserve;
  if (r > 0 && r !== 1) { p.compliance /= r; p.airwayResistance *= r; p.tissueResistance *= r; }
  p.pulmonaryReserve = 1; p.metabolicRate = 1; p.baroreflexGain = 1; p.painSensitivity = 1;
  p.vascularReactivity = 1; p.renalReserve = 1; p.fluidKinetics = 1;
  p.hemorrhageVagalSusceptibility = 0;
  return rt;
}

// ---- the vacuum --------------------------------------------------------
const MM = 90;   // this patient's own measured limit, corner of mouth to angle of jaw
const [adultLo, adultHi] = VACUUM_WINDOW.adult;
check("a unit that cannot pull the field minimum is not a suction unit", VACUUM_UNIT_MIN_MMHG >= 300);
check("below the window the dial is proportionally useless, at the window it is all there",
  vacuumFactor(adultLo / 2) === 0.5 && vacuumFactor(adultLo) === 1 && vacuumFactor(adultHi) === 1);
check("no vacuum clears nothing", vacuumFactor(0) === 0 && vacuumFactor(-10) === 0);
check("a child's window is lower than an adult's, an infant's lower still",
  VACUUM_WINDOW.child[1] < VACUUM_WINDOW.adult[1] && VACUUM_WINDOW.infant[1] < VACUUM_WINDOW.child[1]);
check("inside the window the mucosa is left alone",
  vacuumTrauma(adultLo) === 0 && vacuumTrauma(adultHi) === 0);
check("past the window it starts costing mucosa, and keeps costing more",
  vacuumTrauma(adultHi + 30) > 0 && vacuumTrauma(adultHi + 60) > vacuumTrauma(adultHi + 30));
check("a setting that would be safe for an adult is already too much for an infant",
  vacuumTrauma(130, "adult") === 0 && vacuumTrauma(130, "infant") > 0);

// ---- the pass ----------------------------------------------------------
const good = suctionPass({ depthMm: MM * 0.9, maxDepthMm: MM, outSeconds: FULL_CLEAR_S, vacuumMmHg: 120 });
check("suction applied on the way out, at the right vacuum, to the measured depth: it clears",
  Math.abs(good.cleared - MAX_PASS_FRACTION) < 1e-9 && good.pushedShunt === 0 && !good.tooDeep,
  `cleared ${good.cleared.toFixed(2)}`);
check("one pass can never clear more than a crew-ordered suction does",
  good.cleared <= PROCS.suction.reducesAirwayFluid + 1e-9,
  `${good.cleared.toFixed(2)} vs the procedure's own ${PROCS.suction.reducesAirwayFluid}`);
const wrongWay = suctionPass({ depthMm: MM * 0.9, maxDepthMm: MM, onWaySeconds: FULL_CLEAR_S, vacuumMmHg: 120 });
check("suction applied on the way IN clears nothing and drives the pool ahead of the tip",
  wrongWay.cleared === 0 && Math.abs(wrongWay.pushedShunt - MAX_PUSHED_SHUNT) < 1e-9,
  `pushed ${wrongWay.pushedShunt.toFixed(3)}`);
const dialDown = suctionPass({ depthMm: MM * 0.9, maxDepthMm: MM, outSeconds: FULL_CLEAR_S, vacuumMmHg: 40 });
check("the same pass with the dial too low barely clears anything",
  dialDown.cleared > 0 && dialDown.cleared < good.cleared * 0.5, `cleared ${dialDown.cleared.toFixed(2)}`);
const dialUp = suctionPass({ depthMm: MM * 0.9, maxDepthMm: MM, outSeconds: FULL_CLEAR_S, vacuumMmHg: 260 });
check("with the dial wound up it clears the same but costs blood",
  Math.abs(dialUp.cleared - good.cleared) < 1e-9 && dialUp.traumaFluid > 0,
  `trauma ${dialUp.traumaFluid.toFixed(3)}`);
const shallow = suctionPass({ depthMm: MM * 0.2, maxDepthMm: MM, outSeconds: FULL_CLEAR_S, vacuumMmHg: 120 });
check("a tip that never reached the pool clears less than one that did",
  shallow.cleared < good.cleared && shallow.cleared > 0, `cleared ${shallow.cleared.toFixed(2)}`);
check("reaching the pool at all takes most of the measured depth",
  suctionPass({ depthMm: MM * REACH_FRACTION, maxDepthMm: MM, outSeconds: FULL_CLEAR_S, vacuumMmHg: 120 }).cleared
    >= good.cleared - 1e-9);
const brief = suctionPass({ depthMm: MM * 0.9, maxDepthMm: MM, outSeconds: 1, vacuumMmHg: 120 });
check("a quick sweep takes some of it, not all of it",
  brief.cleared > 0 && brief.cleared < good.cleared, `cleared ${brief.cleared.toFixed(2)}`);
const deep = suctionPass({ depthMm: MM * 1.4, maxDepthMm: MM, outSeconds: 3, vacuumMmHg: 120 });
check("past the measured depth is past where you can see: it is flagged and it costs blood",
  deep.tooDeep && deep.traumaFluid > 0 && deep.stimulus > good.stimulus,
  `stimulus ${deep.stimulus.toFixed(2)} vs ${good.stimulus.toFixed(2)}`);
const long = suctionPass({ depthMm: MM * 0.9, maxDepthMm: MM, outSeconds: 16, vacuumMmHg: 120 });
check("a pass over the limit is reported as over it, by how much",
  Math.abs(long.overBy - (16 - PASS_LIMIT_S.adult)) < 1e-9, `over by ${long.overBy.toFixed(0)} s`);
check("a child's limit is shorter than an adult's",
  suctionPass({ depthMm: 40, maxDepthMm: 50, outSeconds: 8, who: "child" }).overBy > 0
  && suctionPass({ depthMm: MM * 0.9, maxDepthMm: MM, outSeconds: 8 }).overBy === 0);
check("a tip no deeper than the tongue base hardly stimulates anything",
  suctionPass({ depthMm: MM * 0.5, maxDepthMm: MM, outSeconds: 3, vacuumMmHg: 120 }).stimulus === 0);
check("the catheter out of the mouth stimulates nothing at all, however deep it was",
  liveStimulus({ depthMm: MM, maxDepthMm: MM, inAirway: false }) === 0
  && liveStimulus({ depthMm: MM, maxDepthMm: MM, inAirway: true }) > 0);

// ---- the patient, through the real engine --------------------------------
/** Run the scene's own runtime, with a pool of fluid in the airway to work on. */
function withPool(fluid, fn, seconds = 60) {
  const rt = pinNeutral(createPatientRuntime("od"));
  rt.patient.airwayFluid = fluid;
  const before = { fluid: rt.patient.airwayFluid, shunt: rt.patient.shuntFraction };
  for (let i = 0; i < seconds * 10; i++) { fn(rt, rt.state.t); rt.update(0.1); }
  return { before, fluid: rt.patient.airwayFluid, shunt: rt.patient.shuntFraction, rt };
}
const cleared = withPool(0.5, (rt, t) => {
  if (Math.abs(t - 20) < 0.05) rt.suctionPass(good);
});
check("a good pass takes out the fraction it earned, and the engine keeps the rest",
  cleared.fluid < cleared.before.fluid && cleared.fluid > 0,
  `${cleared.before.fluid.toFixed(2)} -> ${cleared.fluid.toFixed(2)}`);
check("and it is the pass's own fraction, not the procedure's nominal one",
  Math.abs(cleared.fluid - cleared.before.fluid * (1 - good.cleared)) < 0.02,
  `expected about ${(cleared.before.fluid * (1 - good.cleared)).toFixed(2)}`);
const halfPass = withPool(0.5, (rt, t) => {
  if (Math.abs(t - 20) < 0.05) rt.suctionPass(brief);
});
check("a shorter sweep leaves more of it behind than a full one",
  halfPass.fluid > cleared.fluid, `${halfPass.fluid.toFixed(2)} vs ${cleared.fluid.toFixed(2)}`);
const pushed = withPool(0.5, (rt, t) => {
  if (Math.abs(t - 20) < 0.05) rt.suctionPass(wrongWay);
});
check("suctioning on the way in puts the pool where suction cannot reach it",
  pushed.shunt > pushed.before.shunt + 1e-6 && pushed.fluid >= pushed.before.fluid - 1e-9,
  `shunt ${pushed.before.shunt.toFixed(3)} -> ${pushed.shunt.toFixed(3)}`);
const bloodied = withPool(0.1, (rt, t) => {
  if (Math.abs(t - 20) < 0.05) rt.suctionPass(dialUp);
});
check("a dial wound past the window puts blood back in the airway it just cleared",
  bloodied.fluid > 0.1 * (1 - dialUp.cleared) + 0.01, bloodied.fluid.toFixed(3));

// ---- the vagal response to a tip at the posterior pharynx -----------------
// pat.suctionStim is written every tick while the catheter is in, exactly as bvm() writes its
// quality factors; physio/airwayAttempt.js builds pat._pharyngealVagal from it and hands the engine
// its existing pat.vagalSurge, which cardiovascular.js reads as parasympathetic outflow. Nothing
// here writes a heart rate.
function held(stimulus, { paralytic = false, seconds = 90, holdFrom = 20, holdTo = 70 } = {}) {
  const rt = pinNeutral(createPatientRuntime("od"));
  // The jaw is held in BOTH arms, which is what a crew with a catheter in somebody's mouth is
  // doing anyway. Since airway patency became continuous state (physio/airwayPatency.js) this
  // overdose patient's pharynx falls shut on its own, and the hypoxia and bradycardia that follow
  // crowd out the reflex this function measures: the drop read 3 bpm against the 4 the assertion
  // asks for, not because the reflex weakened but because both arms were already failing.
  rt.holdAirway("jawThrust");
  if (paralytic) rt.give("rocuronium");
  let baseline = null, lowest = Infinity, peakSurge = 0, held = 0;
  for (let i = 0; i < seconds * 10; i++) {
    const t = rt.state.t;
    if (t >= holdFrom && t < holdTo) rt.suctionStimulus(stimulus);
    if (Math.abs(t - holdFrom) < 0.05) baseline = rt.patient.hr;
    rt.update(0.1);
    // The reflex's OWN state, read while the tip is still in. pat.vagalSurge is a shared handle
    // (a vagal maneuver and the Cushing reflex both write it), so for anything about this
    // mechanism specifically it is the wrong quantity to read.
    if (Math.abs(t - (holdTo - 1)) < 0.05) held = rt.patient._pharyngealVagal || 0;
    if (t > holdFrom) { lowest = Math.min(lowest, rt.patient.hr); peakSurge = Math.max(peakSurge, rt.patient.vagalSurge || 0); }
  }
  return { baseline, lowest, peakSurge, held, settled: rt.patient.hr, vagal: rt.patient._pharyngealVagal || 0 };
}
const stim = held(1);
check("a catheter held at the posterior pharynx builds a real parasympathetic surge",
  stim.peakSurge > 0.2, `surge ${stim.peakSurge.toFixed(2)}`);
const quiet = held(0);
check("and the heart rate falls for it, measured against the same patient left alone",
  stim.lowest < quiet.lowest - 4,
  `${stim.baseline.toFixed(0)} -> ${stim.lowest.toFixed(0)} bpm, against ${quiet.lowest.toFixed(0)} untouched`);
check("and it is a built state, not a switch: bounded, and nothing is latched on",
  stim.vagal > 0 && stim.vagal <= 1 + 1e-9, `state ${stim.vagal.toFixed(2)}`);
check("an untouched pharynx mounts none of it",
  quiet.peakSurge === 0 && quiet.vagal === 0, `surge ${quiet.peakSurge.toFixed(2)}`);
// The gate itself, as a pure function: a paralysed airway and a non-perfusing rhythm have no
// reflex to mount, and sedation blunts the one a sedated patient still has.
check("paralysis and a non-perfusing rhythm abolish the reflex outright",
  pharyngealVagalGain({ neuromuscularBlock: 1 }) === 0
  && pharyngealVagalGain({ rhythm: "asystole" }) === 0
  && pharyngealVagalGain({ rhythm: "vf" }) === 0
  && pharyngealVagalGain({}) === 1);
check("sedation blunts it without abolishing it",
  pharyngealVagalGain({ sedationDepth: 0.5 }) < 1 && pharyngealVagalGain({ sedationDepth: 1 }) >= 0.4,
  `${pharyngealVagalGain({ sedationDepth: 0.5 }).toFixed(2)} / ${pharyngealVagalGain({ sedationDepth: 1 }).toFixed(2)}`);
// And through the real engine, with a real paralytic on board rather than a poked field: pk.js
// re-derives neuromuscularBlock from live doses every tick, so the only honest way to paralyse a
// patient here is to give him the drug.
const blocked = held(1, { paralytic: true });
check("and with a real paralytic on board the reflex collapses while the tip is still in",
  blocked.held < stim.held * 0.3, `state ${blocked.held.toFixed(2)} vs ${stim.held.toFixed(2)}`);
// Worth saying out loud, because it is the trap this check walked into first: paralysing an
// already-barely-breathing patient drives his ICP up, and the Cushing reflex writes the SAME
// pat.vagalSurge handle. The shared handle therefore goes UP in the paralysed arm while this
// mechanism's own state goes to nothing, which is correct for both and a reason to read the state.
check("the shared surge handle can still be driven by something else entirely",
  blocked.peakSurge > 0, `surge ${blocked.peakSurge.toFixed(2)} from a rising ICP`);
const shallowHold = held(0.2);
check("a tip kept shallow produces far less of it than one at the inlet",
  shallowHold.peakSurge < stim.peakSurge, `${shallowHold.peakSurge.toFixed(2)} vs ${stim.peakSurge.toFixed(2)}`);
// And it lets go again once the catheter comes out: the surge is not a latch.
const released = (() => {
  const rt = pinNeutral(createPatientRuntime("od"));
  for (let i = 0; i < 1800; i++) {
    if (rt.state.t >= 20 && rt.state.t < 50) rt.suctionStimulus(1);
    else rt.suctionStimulus(0);
    rt.update(0.1);
  }
  return { vagal: rt.patient._pharyngealVagal || 0, surge: rt.patient.vagalSurge || 0 };
})();
check("the catheter comes out and the reflex lets go", released.vagal < 0.05 && released.surge < 0.05,
  `vagal ${released.vagal.toFixed(3)}`);

// ---- the oxygen a long pass costs ----------------------------------------
// Suctioning takes the patient's gas as well as the fluid, because nothing is reaching the lungs
// while the catheter is in the mouth and the mask is off the face. The engine already owns that
// entirely: the scene's suction action takes the mask off (sceneUi.js), and the cost of the pass is
// the interruption itself. Measured here rather than asserted, on the overdose patient the 3D scene
// actually suctions.
//
// NOTE, and the bag has to really come off for any of this: pat.bvmVolQ lapses 12 s after the last
// write, but the bvm DOSE does not, so merely stopping the quality writes leaves the engine
// ventilating the patient. Only stopBvm() takes it away. Until the dropDose fix in
// sim3d/call/patientRuntime.js, stopBvm filtered s.doses while pk.js kept the DrugInstance it was
// built from, so it did not take it away either: every arm of this measurement came back
// byte-identical, including the one with no interruption at all.
//
// MEASURED on respArrest as well, and reported rather than asserted: that patient's own untreated
// curve is SpO2 90 -> 33 in ten seconds and cardiac arrest inside thirty, so with the bag off he
// floors out whatever the length of the pass and the two arms cannot be told apart. For a genuinely
// apneic patient the pass-length limit is not what separates a safe pass from an unsafe one in this
// engine. Any interruption is expensive.
function bagThrough(interruptionS) {
  const rt = pinNeutral(createPatientRuntime("od"));
  const stop = 90, back = stop + interruptionS;
  let lowest = Infinity, peakCo2 = 0, off = false;
  for (let i = 0; i < 2400; i++) {
    const t = rt.state.t;
    const bagging = t > 20 && (t < stop || t >= back);
    if (bagging) { off = false; rt.bvm(1, 1); }
    else if (!off && t > 20) { rt.stopBvm(); off = true; }
    rt.update(0.1);
    if (t > stop) { lowest = Math.min(lowest, rt.patient.sao2); peakCo2 = Math.max(peakCo2, rt.patient.paco2); }
  }
  return { lowest, peakCo2 };
}
const none = bagThrough(0), atLimit = bagThrough(PASS_LIMIT_S.adult), overLimit = bagThrough(PASS_LIMIT_S.adult * 4);
console.log(`  lowest SpO2 / peak PaCO2 with no pass ${none.lowest.toFixed(1)}%/${none.peakCo2.toFixed(1)}, `
  + `a ${PASS_LIMIT_S.adult} s pass ${atLimit.lowest.toFixed(1)}%/${atLimit.peakCo2.toFixed(1)}, `
  + `a ${PASS_LIMIT_S.adult * 4} s pass ${overLimit.lowest.toFixed(1)}%/${overLimit.peakCo2.toFixed(1)}`);
check("a pass off the bag costs the patient oxygen, and not suctioning at all costs none",
  atLimit.lowest < none.lowest - 2 && atLimit.peakCo2 > none.peakCo2 + 2,
  `${none.lowest.toFixed(1)}% -> ${atLimit.lowest.toFixed(1)}%`);
check("and a pass four times over the limit costs more than one inside it",
  overLimit.peakCo2 > atLimit.peakCo2 + 1.5 && overLimit.lowest < atLimit.lowest,
  `PaCO2 ${atLimit.peakCo2.toFixed(1)} -> ${overLimit.peakCo2.toFixed(1)} mmHg`);

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
