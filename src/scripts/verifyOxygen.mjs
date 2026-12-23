// verifyOxygen.mjs: tank, regulator, flow and delivery device (docs/design/3d.md, A5).
// Pure rules first, both sides of each: the cylinder-duration formula against the published
// cylinder factors, the regulator's detents, each device's own published FiO2 range, what happens
// when the flow does not fit the device (a simple mask under its flush flow, a non-rebreather whose
// bag collapses), and the reservoir bag that priming fills. Then the patient, through the real
// engine and the real runtime the scene uses: the FiO2 on the dose is read live, so turning the
// flow down or running the tank dry reaches the patient without a second dose; unflushed mask dead
// space is added in series with the patient's own and costs him alveolar ventilation; and taking
// the device off the face puts him back on room air.
import {
  CYLINDER_FACTOR, FULL_PSI, RESIDUAL_PSI, FLOW_STEPS, O2_DEVICES,
  minutesLeft, litersLeft, drawDown, delivery, createReservoir, stepReservoir, reservoirBreath,
  freshFraction, createCylinder, flowing, turnFlow, stepCylinder,
  createOxygenSupply, available, startChange, stepSupply, supplyFlow, CHANGE_S,
} from "../sim3d/interact/oxygen.js";
import { PROCS } from "../data/procedures.js";
import { createPatientRuntime } from "../sim3d/call/patientRuntime.js";

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };
const near = (a, b, tol = 1e-6) => Math.abs(a - b) <= tol;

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

// ---- the cylinder --------------------------------------------------------
// The duration formula and the factors are the standard EMS ones (AAOS Emergency Care and
// Transportation of the Sick and Injured; Brady Emergency Care): minutes = (gauge psi - safe
// residual) x cylinder factor / flow. A D cylinder treated as full at 2000 psig, run at the 15 L/min
// a non-rebreather needs, is a little over nineteen minutes of gas, which is the number that makes
// a second cylinder a decision rather than a formality.
check("the cylinder factors are the published ones, smallest to largest",
  near(CYLINDER_FACTOR.D, 0.16) && near(CYLINDER_FACTOR.E, 0.28) && near(CYLINDER_FACTOR.M, 1.56)
  && near(CYLINDER_FACTOR.G, 2.41) && near(CYLINDER_FACTOR.H, 3.14));
check("a full D cylinder at 15 L/min is about nineteen minutes",
  near(minutesLeft(FULL_PSI, "D", 15), 19.2, 0.05), `${minutesLeft(FULL_PSI, "D", 15).toFixed(1)} min`);
check("the same cylinder at 2 L/min lasts most of a transport",
  near(minutesLeft(FULL_PSI, "D", 2), 144, 0.05), `${minutesLeft(FULL_PSI, "D", 2).toFixed(0)} min`);
check("an E cylinder at the same pressure and flow lasts longer than a D",
  minutesLeft(FULL_PSI, "E", 15) > minutesLeft(FULL_PSI, "D", 15) * 1.7,
  `${minutesLeft(FULL_PSI, "E", 15).toFixed(1)} vs ${minutesLeft(FULL_PSI, "D", 15).toFixed(1)} min`);
check("at the residual line there is nothing left to give",
  minutesLeft(RESIDUAL_PSI, "D", 15) === 0 && litersLeft(RESIDUAL_PSI, "D") === 0);
check("below the residual line it does not go negative",
  minutesLeft(100, "D", 15) === 0 && litersLeft(0, "D") === 0);
check("with the flow off it lasts forever and an unknown cylinder reports nothing",
  minutesLeft(FULL_PSI, "D", 0) === Infinity && minutesLeft(FULL_PSI, "Z", 15) === Infinity);
check("a full D holds the liters the factor says it does",
  near(litersLeft(FULL_PSI, "D"), (FULL_PSI - RESIDUAL_PSI) * 0.16), `${litersLeft(FULL_PSI, "D").toFixed(0)} L`);
check("running it for its own stated duration brings it to exactly the residual line",
  near(drawDown(FULL_PSI, "D", 15, minutesLeft(FULL_PSI, "D", 15) * 60), RESIDUAL_PSI, 1e-6));
check("and running it on past that empties it rather than going negative",
  drawDown(FULL_PSI, "D", 15, 3600) === 0);
check("a shut valve draws nothing down",
  drawDown(FULL_PSI, "D", 0, 600) === FULL_PSI);

// ---- the regulator -------------------------------------------------------
const cyl = createCylinder("D");
check("a cylinder starts shut, and a shut cylinder passes no gas however the dial is set",
  !cyl.open && (turnFlow(cyl, 10), flowing(cyl) === 0), `dial at ${FLOW_STEPS[cyl.step]} L/min`);
cyl.open = true;
check("opened, it passes what the dial is set to", flowing(cyl) === FLOW_STEPS[cyl.step]);
cyl.step = 0; turnFlow(cyl, -5);
check("the dial stops at the bottom", cyl.step === 0 && flowing(cyl) === 0);
turnFlow(cyl, 99);
check("and at the top", cyl.step === FLOW_STEPS.length - 1 && flowing(cyl) === FLOW_STEPS.at(-1));
check("the detents are the ones a regulator actually has, in order",
  FLOW_STEPS.includes(15) && FLOW_STEPS.includes(2) && FLOW_STEPS.every((v, i, a) => i === 0 || v > a[i - 1]));
const draining = createCylinder("D", RESIDUAL_PSI + 20);
draining.open = true; draining.step = FLOW_STEPS.indexOf(15);
let ticks = 0;
while (draining.psi > 0 && ticks < 100000) { stepCylinder(draining, 0.1); ticks++; }
check("left running, a nearly empty cylinder does empty, and then passes nothing",
  draining.psi === 0 && flowing(draining) === 0, `after ${(ticks / 600).toFixed(1)} min`);

// ---- the devices ---------------------------------------------------------
// Ranges as published: nasal cannula 24 to 44%, simple mask 35 to 50% at 5 to 10 L/min,
// non-rebreather measured at 60 to 80% rather than the 100% the name suggests (AARC Clinical
// Practice Guideline, Oxygen Therapy; Egan's Fundamentals of Respiratory Care).
const nc = O2_DEVICES.cannula, sm = O2_DEVICES.mask, nrb = O2_DEVICES.nrb;
check("a cannula at its lowest flow is the bottom of its range, at its highest the top",
  near(delivery("cannula", nc.minLpm).fio2, nc.fio2[0]) && near(delivery("cannula", nc.maxLpm).fio2, nc.fio2[1]),
  `${delivery("cannula", 1).fio2.toFixed(2)} to ${delivery("cannula", 6).fio2.toFixed(2)}`);
check("a cannula has no mask to rebreathe out of, at any flow",
  delivery("cannula", 1).rebreathedL === 0 && delivery("cannula", 6).rebreathedL === 0
  && !delivery("cannula", 1).collapsed);
check("a simple mask at its stated flows covers its stated range",
  near(delivery("mask", sm.minLpm).fio2, sm.fio2[0]) && near(delivery("mask", sm.maxLpm).fio2, sm.fio2[1]),
  `${delivery("mask", 5).fio2.toFixed(2)} to ${delivery("mask", 10).fio2.toFixed(2)}`);
const starved = delivery("mask", 2);
check("a simple mask under its flush flow is a bag of the patient's own exhaled gas",
  starved.fio2 < sm.fio2[0] && starved.rebreathedL > 0 && starved.collapsed,
  `FiO2 ${starved.fio2.toFixed(2)}, ${starved.rebreathedL.toFixed(2)} L rebreathed`);
check("and the less flow it gets the worse both of those are",
  delivery("mask", 1).fio2 < starved.fio2 && delivery("mask", 1).rebreathedL > starved.rebreathedL);
const full = delivery("nrb", 15, { fresh: 1 });
check("a non-rebreather with its bag full is the top of its published range, not 100%",
  near(full.fio2, nrb.fio2[1]) && full.rebreathedL === 0 && !full.collapsed,
  `FiO2 ${full.fio2.toFixed(2)}`);
const halfBag = delivery("nrb", 15, { fresh: 0.5 });
check("a bag that empties part way through the breath dilutes it in proportion",
  halfBag.fio2 < full.fio2 && halfBag.fio2 > 0.21 && halfBag.collapsed && halfBag.rebreathedL > 0,
  `FiO2 ${halfBag.fio2.toFixed(2)}`);
const flatBag = delivery("nrb", 15, { fresh: 0 });
check("a bag that never fills leaves the patient on room air through the side port",
  near(flatBag.fio2, 0.21) && near(flatBag.rebreathedL, nrb.deadSpaceL), `FiO2 ${flatBag.fio2.toFixed(2)}`);
check("no flow at all: a cannula is room air, a mask over the face is worse than room air",
  near(delivery("cannula", 0).fio2, 0.21) && delivery("cannula", 0).rebreathedL === 0
  && near(delivery("mask", 0).fio2, 0.21) && delivery("mask", 0).rebreathedL > 0
  && delivery("nrb", 0).collapsed);
check("asking for a device that does not exist is an error, not a silent 21%",
  (() => { try { delivery("venturi", 15); return false; } catch { return true; } })());
check("each device names a real engine procedure to be given as",
  Object.values(O2_DEVICES).every((d) => !!PROCS[d.proc]),
  Object.values(O2_DEVICES).map((d) => d.proc).join(", "));

// ---- the reservoir, and what priming is ----------------------------------
// Priming is not a flag: the bag fills from the flow whenever nothing is drawing from it, which is
// exactly what holding the mask off the face does. A device put straight on the face with an empty
// bag delivers the first breaths from the side port.
const bag = createReservoir(nrb.reservoirL);
check("an unprimed bag is empty, and its first breath would be room air",
  bag.level === 0 && freshFraction(bag) === 0);
for (let i = 0; i < 40; i++) stepReservoir(bag, 0.1, { flowLpm: 15, drawLps: 0 });   // 4 s off the face at 15 L/min
check("held off the face at 15 L/min it fills in a few seconds",
  near(bag.level, nrb.reservoirL, 1e-9) && freshFraction(bag) === 1, `${bag.level.toFixed(2)} L after 4 s`);
check("and it does not overfill", (stepReservoir(bag, 1, { flowLpm: 15 }), bag.level <= nrb.reservoirL + 1e-9));
// A breath the bag can cover, then one it cannot.
const covered = createReservoir(nrb.reservoirL);
for (let i = 0; i < 40; i++) stepReservoir(covered, 0.1, { flowLpm: 15 });
for (let i = 0; i < 10; i++) stepReservoir(covered, 0.1, { flowLpm: 15, drawLps: 0.5 });   // 0.5 L over 1 s
check("a 0.5 L breath out of a full bag at 15 L/min is all oxygen",
  near(reservoirBreath(covered), 1, 1e-9), `fresh ${covered.fresh.toFixed(2)}`);
const outrun = createReservoir(nrb.reservoirL);
for (let i = 0; i < 10; i++) stepReservoir(outrun, 0.1, { flowLpm: 15, drawLps: 2.5 });    // 2.5 L over 1 s, empty bag
const outrunFresh = reservoirBreath(outrun);
check("a breath bigger than the bag and the flow together is part room air",
  outrunFresh > 0 && outrunFresh < 0.95, `fresh ${outrunFresh.toFixed(2)}`);
check("with the flow off the bag stays flat and the breath is all side port",
  (() => { const r = createReservoir(1); for (let i = 0; i < 10; i++) stepReservoir(r, 0.1, { drawLps: 0.5 }); return reservoirBreath(r) === 0; })());
check("a device with no reservoir is never bag-limited",
  freshFraction(createReservoir(0)) === 1 && freshFraction(null) === 1);

// ---- the patient, through the real engine --------------------------------
/** Put a device on the face and leave it there; optionally change what it is delivering part way. */
function onFace(proc, fio2, rebreathedL, { seconds = 240, at = 20, then = null, thenAt = 150, off = null } = {}) {
  const rt = pinNeutral(createPatientRuntime("od"));
  for (let i = 0; i < seconds * 10; i++) {
    const t = rt.state.t;
    if (Math.abs(t - at) < 0.05) rt.oxygenOn(proc, fio2, rebreathedL);
    if (then && Math.abs(t - thenAt) < 0.05) rt.oxygenOn(proc, then.fio2, then.rebreathedL);
    if (off != null && Math.abs(t - off) < 0.05) rt.oxygenOff();
    rt.update(0.1);
  }
  const p = rt.patient;
  return { fio2: p.effectiveFio2, ds: p.apparatusDeadSpace, va: p.va, paco2: p.paco2, sao2: p.sao2, eds: p.effectiveDeadSpace };
}
const roomAir = onFace("o2nc", 0.21, 0, { at: 1e9 });   // nothing ever goes on
const onNrb = onFace("o2nrb", full.fio2, 0);
check("room air is room air", near(roomAir.fio2, 0.21, 0.001), roomAir.fio2.toFixed(2));
check("a non-rebreather on the face raises the oxygen the patient is breathing",
  onNrb.fio2 > 0.6, onNrb.fio2.toFixed(2));
check("and it reaches him: he is better saturated for it",
  onNrb.sao2 > roomAir.sao2 + 2, `${roomAir.sao2.toFixed(1)}% -> ${onNrb.sao2.toFixed(1)}%`);
// The FiO2 is read off the dose record every tick, so a regulator turned down or a cylinder running
// dry reaches the patient without a second dose being given.
const turnedDown = onFace("o2nrb", full.fio2, 0, { then: { fio2: 0.21, rebreathedL: nrb.deadSpaceL } });
check("turning the flow down on a device already on the face reaches the patient",
  near(turnedDown.fio2, 0.21, 0.02) && turnedDown.fio2 < onNrb.fio2 - 0.3,
  `${onNrb.fio2.toFixed(2)} -> ${turnedDown.fio2.toFixed(2)}`);
const takenOff = onFace("o2nrb", full.fio2, 0, { off: 150 });
check("taking it off the face puts him back on room air",
  near(takenOff.fio2, 0.21, 0.001) && takenOff.ds === 0, takenOff.fio2.toFixed(2));
// Unflushed mask dead space, in series with the patient's own.
const flushed = onFace("o2mask", delivery("mask", 10).fio2, 0);
const unflushed = onFace("o2mask", starved.fio2, starved.rebreathedL);
console.log(`  mask flushed: FiO2 ${flushed.fio2.toFixed(2)}, alveolar ventilation ${flushed.va.toFixed(2)} L/min, PaCO2 ${flushed.paco2.toFixed(1)}`);
console.log(`  mask starved: FiO2 ${unflushed.fio2.toFixed(2)}, alveolar ventilation ${unflushed.va.toFixed(2)} L/min, PaCO2 ${unflushed.paco2.toFixed(1)}`);
check("a mask that is being flushed adds no dead space of its own",
  flushed.ds === 0 && near(flushed.eds, roomAir.eds, 0.002), `${flushed.ds} L`);
check("one that is not is carried in series with the patient's own dead space",
  near(unflushed.ds, starved.rebreathedL, 1e-6) && unflushed.eds > flushed.eds + 0.05,
  `dead space ${flushed.eds.toFixed(3)} -> ${unflushed.eds.toFixed(3)} L`);
check("and it costs him alveolar ventilation and keeps CO2",
  unflushed.va < flushed.va && unflushed.paco2 > flushed.paco2 + 2,
  `${flushed.va.toFixed(2)} -> ${unflushed.va.toFixed(2)} L/min, PaCO2 ${flushed.paco2.toFixed(1)} -> ${unflushed.paco2.toFixed(1)}`);
check("a mask run too low is worse for him than no mask at all, which is the point of the flow fitting the device",
  unflushed.paco2 > roomAir.paco2, `${roomAir.paco2.toFixed(1)} -> ${unflushed.paco2.toFixed(1)} mmHg`);

// ---- the rest of the supply: the spare in the bag and the onboard cylinder ----------------------
// A5b's neighbor: the session used to carry one D cylinder, so a player who reached the residual
// line had nothing to change to and a call that outran it simply ended with the patient on room
// air for good.
console.log("\n[WHAT ELSE THE CREW HAS]");
{
  const sup = createOxygenSupply();
  check("the crew carries a spare as well as the one on the regulator",
    sup.spares.length === 1 && sup.inUse.kind === "D", `${sup.inUse.kind} in use, ${sup.spares.length} spare`);
  check("the onboard cylinder is a far bigger one", CYLINDER_FACTOR[sup.onboard.kind] > CYLINDER_FACTOR.D * 5,
    `${sup.onboard.kind} ${CYLINDER_FACTOR[sup.onboard.kind]} against D ${CYLINDER_FACTOR.D} L/psi`);
  check("but it is not reachable on the pavement", !available(sup).includes(sup.onboard),
    `${available(sup).length} to hand`);
  check("and it is once the patient is in the back", available(sup, { aboard: true })[0] === sup.onboard);
  check("the onboard one is worth the change", minutesLeft(FULL_PSI, sup.onboard.kind, 15) > minutesLeft(FULL_PSI, "D", 15) * 5,
    `${minutesLeft(FULL_PSI, sup.onboard.kind, 15).toFixed(0)} against ${minutesLeft(FULL_PSI, "D", 15).toFixed(0)} min at 15 L/min`);
}
{
  // The change itself, on a cylinder run down to the residual line at 15 L/min.
  const sup = createOxygenSupply();
  sup.inUse.open = true; sup.inUse.step = FLOW_STEPS.indexOf(15);
  let t = 0;
  while (sup.inUse.psi > RESIDUAL_PSI && t < 60 * 60) { stepSupply(sup, 1); t++; }
  check("a D at 15 L/min reaches the residual line inside twenty minutes", t / 60 > 18 && t / 60 < 20,
    `${(t / 60).toFixed(1)} min`);
  check("and it is still passing gas below that line, because the line is practice and not a wall",
    supplyFlow(sup) === 15, `${supplyFlow(sup)} L/min at ${sup.inUse.psi.toFixed(0)} psi`);
  const fitting = startChange(sup, null, { aboard: false });
  check("a spare can be fitted", !!fitting && fitting.kind === "D");
  check("nothing flows while the regulator is off the cylinder", supplyFlow(sup) === 0);
  stepSupply(sup, CHANGE_S / 2);
  check("and nothing flows halfway through it either", supplyFlow(sup) === 0, `${sup.changing.toFixed(0)} s left`);
  check("a second change cannot be started on top of the first", startChange(sup, null) === null);
  stepSupply(sup, CHANGE_S / 2);
  check("the fresh cylinder is on the regulator when the change is done",
    sup.inUse === fitting && sup.changing === 0 && sup.changes === 1, `${sup.inUse.psi.toFixed(0)} psi`);
  check("the regulator kept its dial setting", FLOW_STEPS[sup.inUse.step] === 15);
  check("but a fresh cylinder's valve is shut, so nothing flows until it is opened",
    !sup.inUse.open && supplyFlow(sup) === 0);
  sup.inUse.open = true;
  check("and opening it delivers again", supplyFlow(sup) === 15);
  check("the empty one is set aside", sup.spent.length === 1 && sup.spares.length === 0);
  check("with nothing left to change to", startChange(sup, null) === null && available(sup).length === 0);
  check("until the patient is in the back", available(sup, { aboard: true }).length === 1);
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
