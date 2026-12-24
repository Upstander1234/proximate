// verifyPosition.mjs: which way up the patient is lying, and what gravity does to the airway. The
// drain is measured through the REAL engine, because that is the only way to know the term fires at
// all: pat.lateral is a field the engine never writes itself, so a drain that looked right in
// isolation and was never read would be exactly the decorative field this repo keeps finding.
//
// Run: node src/scripts/verifyPosition.mjs
import {
  POSITIONS, POSITION_KEYS, ROLLABLE, PRONE_LATERAL, ROLL_S, TILT_AT,
  AIRWAY_DRAIN_HALF_S, drainedAirway, halfLifeS, lateralOf, sideOf, labelOf,
  positionForPosture, POSTURE_POSITION, rollBlocked, relievesVenaCava,
} from "../call/position.js";
import { PROCS } from "../data/procedures.js";
import { physio, activePatient } from "../physiology.js";
import { SCEN } from "../data/scenarios.js";
import { createPatientRuntime } from "../sim3d/call/patientRuntime.js";
import { STAGING, loadScenario } from "../sim3d/call/scenario3d.js";

let pass = 0, fail = 0;
const check = (what, ok, detail = "") => {
  if (ok) { pass++; console.log(`  PASS ${what}${detail ? ` (${detail})` : ""}`); }
  else { fail++; console.log(`  FAIL ${what}${detail ? ` (${detail})` : ""}`); }
};
const near = (a, b, tol) => Math.abs(a - b) <= tol;

console.log("[THE POSITIONS]");
check("on their back, on each side, sitting and face down are the five",
  POSITION_KEYS.join(",") === "supine,left,right,sitting,prone", POSITION_KEYS.join(","));
check("flat on the back is not lateral at all", lateralOf("supine") === 0);
check("either side is fully lateral", lateralOf("left") === 1 && lateralOf("right") === 1);
// The one that is easy to get wrong: a patient propped up has the pharynx below the mouth, so what
// comes up pools where it can be breathed in. Sitting someone up is not a drainage position.
check("sitting up does NOT drain", lateralOf("sitting") === 0);
check("face down drains fastest of all", lateralOf("prone") > lateralOf("left"), `${PRONE_LATERAL}`);
check("an unrecognised position reads as flat on the back", lateralOf("sideways") === 0 && lateralOf(undefined) === 0);
check("only the two sides have a side", POSITION_KEYS.filter((k) => sideOf(k)).join(",") === "left,right");
check("and those two are the only ones the player can roll into", ROLLABLE.join(",") === "left,right");
check("every position says what it is out loud", POSITION_KEYS.every((k) => /^[a-z]/.test(labelOf(k))));

console.log("\n[GRAVITY]");
check("a fully lateral patient halves the pool in 40 seconds",
  near(drainedAirway(0.5, 1, AIRWAY_DRAIN_HALF_S / 60), 0.25, 1e-9), `0.5 -> ${drainedAirway(0.5, 1, 40 / 60).toFixed(4)}`);
check("and halves it again in the next 40", near(drainedAirway(0.5, 1, 80 / 60), 0.125, 1e-9));
// The point of the whole file. Before this, nothing but a suction catheter took anything out.
check("flat on the back NOTHING drains, however long you leave them",
  drainedAirway(0.5, 0, 60) === 0.5, `0.5 -> ${drainedAirway(0.5, 0, 60)}`);
check("the drain is first order, so the last of a pool leaves slower than the first",
  (0.5 - drainedAirway(0.5, 1, 20 / 60)) > (drainedAirway(0.5, 1, 20 / 60) - drainedAirway(0.5, 1, 40 / 60)),
  `${(0.5 - drainedAirway(0.5, 1, 20 / 60)).toFixed(4)} then ${(drainedAirway(0.5, 1, 20 / 60) - drainedAirway(0.5, 1, 40 / 60)).toFixed(4)}`);
check("it never goes negative", drainedAirway(0.01, PRONE_LATERAL, 1000) >= 0);
check("an empty airway stays empty", drainedAirway(0, 1, 1) === 0);
// ORDERING, the reason the coefficient is what it is: positioning helps, suction is the treatment.
const SUCTION_FRAC = PROCS.suction.reducesAirwayFluid;
const bySuction = 0.5 * (1 - SUCTION_FRAC), byGravity = drainedAirway(0.5, 1, 15 / 60);
check("one suction pass clears more than fifteen seconds on their side",
  bySuction < byGravity, `suction leaves ${bySuction.toFixed(3)}, gravity leaves ${byGravity.toFixed(3)}`);
check("but the side is not nothing either: it takes about a fifth of it",
  near((0.5 - byGravity) / 0.5, 0.23, 0.03), `${(((0.5 - byGravity) / 0.5) * 100).toFixed(1)}%`);
check("face down halves it faster than on one side",
  halfLifeS(PRONE_LATERAL) < halfLifeS(1), `${halfLifeS(PRONE_LATERAL).toFixed(1)}s vs ${halfLifeS(1)}s`);
check("and flat on the back it never halves at all", halfLifeS(0) === Infinity);

console.log("\n[WHEN ROLLING SOMEONE IS THE WRONG CALL]");
// ILCOR's own review found 18.5% of 200 out-of-hospital arrests were FOUND in the recovery position.
check("you do not roll a patient in arrest", rollBlocked({ arrest: true }) === "arrest");
// ILCOR scoped its question to "decreased level of responsiveness of non-traumatic etiology".
check("you do not roll a trauma patient single-handed", rollBlocked({ trauma: true }) === "trauma");
check("arrest comes first when both are true", rollBlocked({ arrest: true, trauma: true }) === "arrest");
check("rolling them where they already are is a no-op",
  rollBlocked({ position: "left", target: "left" }) === "already");
check("an ordinary unresponsive medical patient CAN be rolled",
  rollBlocked({ position: "supine", target: "left" }) === null);
check("and can be rolled back again", rollBlocked({ position: "left", target: "supine" }) === null);

console.log("\n[THE SIDE HAS A REASON]");
// The cava runs to the right of the midline, which is why the manoeuvre has a side in its name.
check("only the LEFT side takes the uterus off the vena cava", relievesVenaCava("left") === true);
check("the right side does not", relievesVenaCava("right") === false);
check("and neither does lying flat", relievesVenaCava("supine") === false);
check("relief needs most of a roll, not the first degree of one", TILT_AT > 0.5 && TILT_AT < 1, `${TILT_AT}`);

console.log("\n[WHERE THEY START]");
check("a patient found on the floor, in bed or on a sofa is on their back",
  ["supine", "bed", "sofaLie"].every((p) => positionForPosture(p) === "supine"));
check("a patient found sitting is sitting",
  ["bedSit", "sofaSit", "floorSit", "chair"].every((p) => positionForPosture(p) === "sitting"));
check("nothing the game stages starts drained",
  Object.values(POSTURE_POSITION).every((p) => lateralOf(p) === 0), Object.keys(POSTURE_POSITION).length + " postures");
check("an unknown posture is on their back", positionForPosture("hammock") === "supine");

console.log("\n[THE ENGINE'S OWN RECOVERY PROCEDURE]");
check("recovery is a procedure the engine already knows", !!PROCS.recovery);
check("and it relieves a pharyngeal collapse, as a head tilt does (physio/airwayPatency.js)",
  PROCS.recovery.airwayOpen?.lateral === 1 && PROCS.headTilt.airwayOpen?.manual > 0,
  `recovery lateral ${PROCS.recovery.airwayOpen?.lateral}, head tilt manual ${PROCS.headTilt.airwayOpen?.manual}`);
check("it writes no vital of its own", Object.keys(PROCS.recovery.fx).length === 0);
check("rolling an adult takes about ten seconds", ROLL_S >= 6 && ROLL_S <= 15, `${ROLL_S}s`);

console.log("\n[THROUGH THE REAL ENGINE]");
// pat.lateral is written by the scene, never by the engine, so the only honest way to know the term
// is wired is to set it on a real patient and run real ticks.
function run(seconds, lateral, fluid = 0.5) {
  const s = { t: 0, scen: "od", given: {}, doses: [], fired: [], log: [], probes: {} };
  const scen = SCEN.od;
  if (scen.seed) Object.assign(s, scen.seed());
  physio(s);
  const pat = activePatient(s);
  pat.airwayFluid = fluid;
  pat.lateral = lateral;
  for (let i = 0; i < seconds; i++) { s.t += 1; pat.lateral = lateral; physio(s); }
  return activePatient(s).airwayFluid;
}
const flat = run(60, 0), onSide = run(60, 1);
check("sixty seconds on their side empties most of a half-full airway",
  onSide < 0.5 && onSide < flat, `0.5 -> ${onSide.toFixed(4)}`);
check("sixty seconds flat on their back does not",
  flat >= 0.5 - 1e-6, `0.5 -> ${flat.toFixed(4)}`);
check("and the engine lands where the formula says it should",
  near(onSide, drainedAirway(0.5, 1, 1), 0.02), `engine ${onSide.toFixed(4)} vs formula ${drainedAirway(0.5, 1, 1).toFixed(4)}`);
const half = run(60, lateralOf("left") * 0.5);
check("letting go half way through gives half a drain, not none",
  half < flat - 1e-6 && half > onSide, `half ${half.toFixed(4)} between ${onSide.toFixed(4)} and ${flat.toFixed(4)}`);
// WHAT IT DOES NOT DO, measured rather than assumed, and the reason this is a check and not a
// cheerful assertion that rolling someone fixes their oxygen. An overdose patient flooded to 0.95
// and rolled until the pool is essentially gone (0.005) reads 92% against 93% left flat: the
// difference is inside the rounding. airwayFluid contributes 0.15 of itself to the shunt
// (respiratory.js), which is small against the hypoventilation that is the real problem in an
// opioid overdose. So the drain is a drain. Someone who is not breathing enough still is not
// breathing enough, and the bound below is what keeps a future session from quietly inflating that
// coefficient to make positioning look like a treatment it is not.
function satAfter(seconds, lateral) {
  // The jaw is held in both arms, because this pair measures the DRAIN and nothing else. Lying on
  // your side does two things to an airway: it drains what is in the pharynx, which is this file's
  // term, and it carries the tongue off the posterior wall, which is physio/airwayPatency.js's
  // lateral relief and has its own checks there. With the airway left to fall shut, the two arms
  // read 92% against 58% and the limit below would have looked broken when it was not.
  const s = { t: 0, scen: "od", given: {}, doses: [{ id: "jawThrust", at: 0 }], fired: [], log: [], probes: {} };
  if (SCEN.od.seed) Object.assign(s, SCEN.od.seed());
  physio(s);
  const pat = activePatient(s);
  pat.airwayFluid = 0.95;
  for (let i = 0; i < seconds; i++) { s.t += 1; pat.lateral = lateral; physio(s); }
  return { spo2: physio(s).spo2, fluid: activePatient(s).airwayFluid };
}
const side = satAfter(300, 1), onBack = satAfter(300, 0);
check("five minutes on their side empties a flooded airway almost completely",
  side.fluid < 0.02 && onBack.fluid > 0.9, `${side.fluid.toFixed(3)} against ${onBack.fluid.toFixed(3)} left flat`);
check("and draining it is NOT an oxygenation treatment: the saturation barely moves",
  Math.abs(side.spo2 - onBack.spo2) < 3, `${side.spo2.toFixed(0)}% against ${onBack.spo2.toFixed(0)}%`);

console.log("\n[THE REAL RUNTIME]");
// The chain the scene actually uses, end to end. Worth its own section because it has already broken
// once: the scene used to write the staged position itself as it was built, which made every caller
// holding a partial runtime a trap. Staging is the runtime's knowledge, so the write lives there.
const rt = createPatientRuntime("od");
check("a patient found on the bathroom floor starts flat on their back",
  rt.position === "supine" && rt.patient.lateral === 0, `${rt.position}, lateral ${rt.patient.lateral}`);
rt.setPosition("left", 0.5);
check("half way through a roll the engine is told half", rt.patient.lateral === 0.5, `${rt.patient.lateral}`);
check("and half a roll does not count as the position yet", rt.position === "supine", rt.position);
check("nor does it take the uterus off the vena cava", rt.state.leftLateralTilt === 0);
rt.setPosition("left", 1);
check("a finished roll sets the position", rt.position === "left" && rt.patient.lateral === 1);
check("and the left side takes the uterus off the vena cava", rt.state.leftLateralTilt === 1);
rt.setPosition("right", 1);
check("the right side does not", rt.state.leftLateralTilt === 0, `on ${rt.position}`);
rt.setPosition("supine", 1);
check("rolling them back stops the drain", rt.patient.lateral === 0 && rt.position === "supine");
// The trauma gate reads the scenario's own category, which the 3D staging did NOT expose until this
// branch: it was `S.cat`, and the scene was asking for `sc.cat`, so the gate would have been
// permanently off. Every staged scenario therefore has to answer, and today all of them answer
// "medical", so the gate is correct and simply cannot fire yet. It matters the day a trauma
// scenario is staged, which is why it is checked here rather than left to that day.
check("every 3D-staged scenario says whether it is medical or trauma",
  Object.keys(STAGING).every((k) => ["medical", "trauma"].includes(loadScenario(k).cat)),
  `${Object.keys(STAGING).length} staged`);
check("and the one the overdose call runs is medical, so a roll is allowed",
  loadScenario("od").cat === "medical"
  && rollBlocked({ position: "supine", target: "left", trauma: loadScenario("od").cat === "trauma" }) === null);

console.log(`\n${pass} passed, ${fail} failed.`);
process.exit(fail ? 1 : 0);
