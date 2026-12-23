// verifyEdBay.mjs: the receiving bay, the bed, and the move of the patient from our
// cot onto it (src/sim3d/call/edBay.js), plus its wiring into the transport phases.
//   node src/scripts/verifyEdBay.mjs
//
// No browser: this is the rules, not the bay's geometry, which nothing here has seen.
import {
  bayStaff, handsFor, crewHands, crewAtBed, teamCapacity, moveDemandKg, moveEase, createEdBed, createBedTransfer,
  BED_TRAVEL, BED_READY_H, BED_LEFT_H, SLIDE_TOL, FRICTION, TEAM_FACTOR, REFUSE_EASE, SLIDE_S, MAX_GAP,
} from "../sim3d/call/edBay.js";
import { createStretcher, HEIGHTS } from "../sim3d/equipment/stretcher.js";
import { createTransport } from "../sim3d/call/transport.js";
import { SLICE_MAP } from "../sim3d/world/maps/sliceMap.js";
import { bayQuestions, bayVoiceLines, MAX_QUESTIONS, HARD_MOVE_EASE } from "../sim3d/call/edStaffTalk.js";
import { parseRadioReport, reportGaps } from "../sim3d/call/radioReport.js";

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };

// A cot alongside a bed, patient aboard, ready to go but for whatever the case is testing.
function readyCot({ heightIndex = 7, strapped = false, brake = true, rail = "down" } = {}) {
  const cot = createStretcher({ heightIndex });
  cot.loadPatient({ id: "p" });
  cot.state.strapped = strapped;
  cot.state.brake = brake;
  cot.state.railL = rail; cot.state.railR = rail;
  return cot;
}

// 1. Who is in the bay comes from what the patch got them, and from nothing else.
{
  check("a bay with no patch still has somebody in it",
    bayStaff([], true).length === 1 && handsFor(bayStaff([], true)) === 3,
    `${bayStaff([]).length} staff, ${handsFor(bayStaff([]))} hands with our crew of 2`);

  const full = bayStaff(["bed", "monitor", "airway", "team", "resus"], true);
  check("a full patch gets a team at the bedside", full.length === 4, full.map((p) => p.role).join(", "));
  check("the physician in the resuscitation room takes no hands",
    full.filter((p) => p.role === "physician").every((p) => p.hands === 0)
    && handsFor(full) === 5, `${handsFor(full)} hands`);

  // The team a patch bought is not standing there the second the doors open.
  const gathering = bayStaff(["bed", "team", "resus"], false);
  check("before the team has gathered the bay is one nurse",
    gathering.length === 1 && handsFor(gathering) === 3, `${handsFor(gathering)} hands`);

  check("a monitor and an airway kit are kit, not hands",
    handsFor(bayStaff(["bed", "monitor", "airway"], true)) === handsFor(bayStaff(["bed"], true)),
    `${handsFor(bayStaff(["bed", "monitor", "airway"], true))} hands either way`);
}

// 2. Team capacity, and the fact that it does not add up (NIOSH).
{
  const one = teamCapacity(1), two = teamCapacity(2), three = teamCapacity(3), five = teamCapacity(5);
  check("one rescuer is the NIOSH load constant", Math.abs(one - 23) < 0.001, `${one} kg`);
  check("two are worth less than two of one", two > one && two < 2 * one, `${two.toFixed(1)} vs ${(2 * one).toFixed(1)}`);
  check("three are worth less than three of one", three > two && three < 3 * one, `${three.toFixed(1)}`);
  check("past the table it stops growing", five === teamCapacity(TEAM_FACTOR.length - 1), `${five.toFixed(1)} kg`);
}

// 3. What the move asks: a level slide is a push, a mismatch is a lift.
{
  const level = moveDemandKg({ weightKg: 80, surface: "sheet", dH: 0 });
  const small = moveDemandKg({ weightKg: 80, surface: "sheet", dH: SLIDE_TOL - 0.01 });
  const big = moveDemandKg({ weightKg: 80, surface: "sheet", dH: 0.25 });
  check("inside the tolerance a height difference costs nothing",
    Math.abs(level - small) < 1e-9, `${level.toFixed(1)} vs ${small.toFixed(1)} kg`);
  check("a real mismatch costs far more than a level slide",
    big > level * 2.5, `${level.toFixed(1)} kg level, ${big.toFixed(1)} kg up 25 cm`);
  check("the direction does not matter, only the gap",
    Math.abs(moveDemandKg({ weightKg: 80, dH: 0.2 }) - moveDemandKg({ weightKg: 80, dH: -0.2 })) < 1e-9);

  const sheet = moveDemandKg({ weightKg: 80, surface: "sheet", dH: 0 });
  const board = moveDemandKg({ weightKg: 80, surface: "board", dH: 0 });
  const bare = moveDemandKg({ weightKg: 80, surface: "none", dH: 0 });
  check("a slide board is the biggest single difference to a level move",
    board < sheet && sheet < bare && board < sheet / 3,
    `board ${board.toFixed(1)}, sheet ${sheet.toFixed(1)}, bare ${bare.toFixed(1)} kg`);
  check("the friction shares are ordered as the surfaces are",
    FRICTION.board < FRICTION.sheet && FRICTION.sheet < FRICTION.none);

  check("demand rises with the patient",
    moveDemandKg({ weightKg: 160, dH: 0 }) > moveDemandKg({ weightKg: 80, dH: 0 }));
}

// 4. The ease that comes out of it, against what a crew actually manages.
{
  const two = (o) => moveEase({ hands: 2, ...o });
  check("two medics slide an ordinary adult across matched beds",
    two({ weightKg: 80, surface: "sheet", dH: 0 }) > 1.5,
    `ease ${two({ weightKg: 80, surface: "sheet", dH: 0 }).toFixed(2)}`);
  check("two medics lifting the same patient 20 cm are at their limit",
    two({ weightKg: 80, surface: "sheet", dH: 0.20 }) < 1,
    `ease ${two({ weightKg: 80, surface: "sheet", dH: 0.20 }).toFixed(2)}`);
  check("a heavy patient at a matched height is still a slide",
    two({ weightKg: 150, surface: "sheet", dH: 0 }) > 1,
    `ease ${two({ weightKg: 150, surface: "sheet", dH: 0 }).toFixed(2)}`);
  check("a heavy patient up a step is not",
    two({ weightKg: 150, surface: "sheet", dH: 0.15 }) < REFUSE_EASE + 0.2,
    `ease ${two({ weightKg: 150, surface: "sheet", dH: 0.15 }).toFixed(2)}`);
  check("more hands help, and the board helps more",
    moveEase({ weightKg: 150, surface: "sheet", dH: 0.15, hands: 5 })
      > moveEase({ weightKg: 150, surface: "sheet", dH: 0.15, hands: 2 })
    && moveEase({ weightKg: 150, surface: "board", dH: 0, hands: 2 })
      > moveEase({ weightKg: 150, surface: "sheet", dH: 0.15, hands: 5 }));
}

// 5. The bed: where the bay leaves it, and its own travel.
{
  const ready = createEdBed({ prepared: true });
  const left = createEdBed({ prepared: false });
  check("a bay that was told we were coming has the bed down with its rails dropped",
    ready.height === BED_READY_H && ready.state.rails === "down" && ready.state.board === true,
    `${ready.height} m, rails ${ready.state.rails}, board ${ready.state.board}`);
  check("a bay that was told nothing has it where the last patient left it",
    left.height === BED_LEFT_H && left.state.rails === "up" && left.state.board === false,
    `${left.height} m, rails ${left.state.rails}`);
  check("the ready height is low enough to be low and high enough to be a bed",
    BED_READY_H > BED_TRAVEL[0] && BED_READY_H < BED_LEFT_H && BED_LEFT_H < BED_TRAVEL[1]);

  const b = createEdBed({ prepared: false });
  check("the bed will not go past its own travel",
    b.moveTo(3) && (b.update(60), Math.abs(b.height - BED_TRAVEL[1]) < 1e-9), `${b.height} m`);
  const b2 = createEdBed({ prepared: false });
  b2.moveTo(BED_READY_H);
  check("the bed takes time to come down", b2.state.moving === "down" && (b2.update(0.4), b2.height > BED_READY_H),
    `at ${b2.height.toFixed(2)} m after 0.4 s`);
  b2.update(60);
  check("and gets there", Math.abs(b2.height - BED_READY_H) < 1e-9, `${b2.height.toFixed(2)} m`);
  check("a move to where it already is does nothing", b2.moveTo(BED_READY_H) === false);
  check("the rails can be dropped by hand", b2.setRails(false) === "down" && b2.state.rails === "down");
}

// 6. Everything that can stop the move, one at a time, in words.
{
  const bed = createEdBed({ prepared: true });
  const mk = (cotOpts, extra = {}) => createBedTransfer({ cot: readyCot(cotOpts), bed, staff: bayStaff(["bed"], true), ...extra });

  const empty = createBedTransfer({ cot: createStretcher({ heightIndex: 3 }), bed, staff: [] });
  check("nobody on the cot", empty.blockers[0] === "Nobody is on the cot.", empty.blockers.join(" / "));
  check("not alongside the bed",
    mk({}, { alongside: () => false }).blockers.some((b) => b.includes("not alongside")));
  check("the brake is off", mk({ brake: false }).blockers.some((b) => b.includes("brake")));
  check("the straps are still on", mk({ strapped: true }).blockers.some((b) => b.includes("straps")));
  check("both cot rails are up", mk({ rail: "up" }).blockers.some((b) => b.includes("cot rails")));

  const upBed = createEdBed({ prepared: false });
  const railed = createBedTransfer({ cot: readyCot({}), bed: upBed, staff: bayStaff(["bed"], true) });
  check("the bed's rails are up", railed.blockers.some((b) => b.includes("bed's rails")), railed.blockers.join(" / "));
  check("a cot that is ready has nothing in the way", mk({}).blockers.length === 0, mk({}).blockers.join(" / "));
}

// 7. The move itself.
{
  const events = [];
  const bed = createEdBed({ prepared: true });            // 0.66 m, rails down, board
  const cot = readyCot({ heightIndex: 3 });               // 0.63 m, within the tolerance
  const tr = createBedTransfer({ cot, bed, staff: bayStaff(["bed", "team"], true), on: (k, d) => events.push({ k, ...d }) });

  const begun = tr.begin({ cotTop: cot.height(), weightKg: 80 });
  check("a matched, prepared, crewed move starts and is quick",
    begun.ok && begun.ease > 1 && Math.abs(begun.seconds - SLIDE_S) < 1e-9,
    `ease ${begun.ease.toFixed(2)}, ${begun.seconds.toFixed(1)} s, ${begun.hands} hands`);
  check("starting it twice does not", tr.begin({ cotTop: cot.height(), weightKg: 80 }).ok === false);

  tr.update(SLIDE_S / 2);
  check("the patient is still on our cot half way across",
    cot.state.patient && !bed.state.patient && tr.state.moving);
  tr.update(SLIDE_S);
  check("and on the bed at the end",
    !cot.state.patient && bed.state.patient && tr.state.done && !tr.state.moving);
  check("the scene is told when it starts and when it lands",
    events.some((e) => e.k === "slideStart") && events.some((e) => e.k === "onBed"),
    events.map((e) => e.k).join(", "));
}

// 8. A move the team should not be making.
{
  const bed = createEdBed({ prepared: false });   // 0.91 m, no board
  bed.setRails(false);
  const cot = readyCot({ heightIndex: 0 });       // 0.34 m: more than half a meter below the bed
  const tr = createBedTransfer({ cot, bed, staff: bayStaff([], true) });
  const r = tr.begin({ cotTop: cot.height(), weightKg: 110 });
  check("a big mismatch is refused on the gap alone, and the refusal says which way to move the bed",
    r.ok === false && Math.abs(r.dH) > MAX_GAP && /carry, not a transfer/.test(r.why) && /down/.test(r.why), r.why);
  check("the patient stays where they were", cot.state.patient && !bed.state.patient);

  // Same bed, cot raised to meet it: now it goes.
  const cot2 = readyCot({ heightIndex: HEIGHTS.length - 1 });   // 1.02 m
  const tr2 = createBedTransfer({ cot: cot2, bed, staff: bayStaff([], true) });
  const r2 = tr2.begin({ cotTop: cot2.height(), weightKg: 110 });
  check("matching the heights is what makes it possible", r2.ok, `ease ${(r2.ease ?? 0).toFixed(2)}`);

  // A gap small enough to be a lift rather than a carry, and a patient heavy enough that the lift is
  // beyond the hands there. This is the refusal that weight actually produces: at a MATCHED height a
  // sheet slide nearly always goes, however heavy, which is both what this model says and what crews
  // find, so the weight only bites once some of the patient has to come up.
  const near = createEdBed({ prepared: false });
  near.setRails(false); near.moveTo(HEIGHTS[4] + 0.25); near.update(60);
  const heavy = createBedTransfer({ cot: readyCot({ heightIndex: 4 }), bed: near, staff: bayStaff([], true) });
  const r3 = heavy.begin({ cotTop: HEIGHTS[4], weightKg: 150 });
  check("a liftable gap with too much weight for the hands is refused too",
    r3.ok === false && Math.abs(r3.dH) < MAX_GAP && /lift, not a slide/.test(r3.why), r3.why);

  // And the weight wording itself is reachable, for the extreme where nothing is under the patient.
  const flat = createEdBed({ prepared: true });
  const dragged = createBedTransfer({ cot: readyCot({ heightIndex: 3 }), bed: flat, staff: [], crew: 1 });
  flat.state.board = false;
  const r3b = dragged.begin({ cotTop: HEIGHTS[3], weightKg: 400 });
  check("and the weight wording is reachable at a matched height",
    r3b.ok === false && /weight for the hands/.test(r3b.why), r3b.why);

  // A strained move takes longer than an easy one and the scene can mark it: a heavy patient, a
  // small step up to the bed, a sheet and nobody but the crew and one nurse.
  const bed2 = createEdBed({ prepared: false });
  bed2.setRails(false); bed2.moveTo(HEIGHTS[5] + 0.12); bed2.update(60);
  const strained = createBedTransfer({ cot: readyCot({ heightIndex: 5 }), bed: bed2, staff: bayStaff([], true) });
  const r4 = strained.begin({ cotTop: HEIGHTS[5], weightKg: 120 });
  check("a strained move takes longer", r4.ok && r4.seconds > SLIDE_S,
    `${(r4.seconds ?? 0).toFixed(1)} s at ease ${(r4.ease ?? 0).toFixed(2)}`);
  strained.jolt(true);
  check("a jolt is counted and passed on", strained.state.jolts === 1);
}

// 9. The wiring: the bay appears when the ambulance does, and the patch decides what is in it.
{
  const mk = (patch) => {
    const t = createTransport({ map: SLICE_MAP, log: [] });
    const amb = { x: t.hospital.bay.x, y: t.hospital.bay.y, vx: 0, vy: 0 };
    t.loadPatient(0); t.depart(10);
    if (patch) t.radioIn(20, patch);
    t.update(1, 300, amb);
    return t;
  };

  const none = createTransport({ map: SLICE_MAP, log: [] });
  check("there is no bay before the ambulance gets there", none.bay === null);

  const cold = mk(null);
  check("no patch leaves the bed where it was",
    cold.bay && cold.bay.bed.height === BED_LEFT_H && cold.bay.bed.state.rails === "up",
    `${cold.bay?.bed.height} m`);
  check("and one nurse in the bay", handsFor(cold.staffNow(300)) === 3, `${handsFor(cold.staffNow(300))} hands`);

  const hot = mk("Medic 1 to Valley General, 32 year old male, unresponsive opioid overdose, apneic, we are bagging him, critical, 5 minutes out.");
  check("a full patch has the bed down with a board on it",
    hot.bay.bed.height === BED_READY_H && hot.bay.bed.state.board === true, `${hot.bay.bed.height} m`);
  check("a full patch also has the team already standing there",
    hot.state.teamReadyAt === hot.state.arrivedAt && handsFor(hot.staffNow(hot.state.arrivedAt)) > 3,
    `${handsFor(hot.staffNow(hot.state.arrivedAt))} hands on arrival`);

  // A patch that says who and what but not how sick gets the bed and the kit, and a team that is
  // still coming: the hands arrive late, which is what a thin patch actually costs at the bedside.
  const half = mk("Medic 1, 32 year old male, apneic, five out.");
  check("a thin patch leaves the team still gathering when the doors open",
    half.state.teamReadyAt > half.state.arrivedAt && handsFor(half.staffNow(half.state.arrivedAt)) === 3,
    `${handsFor(half.staffNow(half.state.arrivedAt))} hands on arrival, team ${half.state.teamReadyAt - half.state.arrivedAt} s out`);
  check("and the hands arrive with it",
    handsFor(half.staffNow(half.state.teamReadyAt + 1)) > 3,
    `${handsFor(half.staffNow(half.state.teamReadyAt + 1))} hands once gathered`);

  // The move is in the times, so the debrief can print how long the patient sat on our cot.
  hot.giveHandoff(400, "report"); hot.patientToBed(430);
  check("how long the bay took to take the patient is in the times",
    hot.times()["bay to bed"] === 430 - hot.state.arrivedAt, JSON.stringify(hot.times()["bay to bed"]));
}

// 10. The rule and the thing that satisfies it arrive together.
{
  const mk = () => {
    const t = createTransport({ map: SLICE_MAP, log: [] });
    const amb = { x: t.hospital.bay.x, y: t.hospital.bay.y, vx: 0, vy: 0 };
    t.loadPatient(0); t.depart(10); t.update(1, 300, amb); t.giveHandoff(320, "report");
    return t;
  };
  const noBed = mk();
  check("with no bed in the world the crew can still clear", noBed.clear(330) === true, noBed.state.phase);

  const withBed = mk();
  withBed.attachBedTransfer(createBedTransfer({ cot: readyCot({}), bed: withBed.bay.bed, staff: withBed.staffNow(300) }));
  check("with a bed they cannot clear until the patient is on it",
    withBed.clear(330) === false && withBed.patientToBed(340) && withBed.clear(350) === true, withBed.state.phase);
}

console.log("== hands that are actually free");
{
  check("a plain number still means that many free hands, as every caller passed before",
    crewHands(2) === 2 && crewHands(0) === 0 && crewHands() === 2, `${crewHands(2)} / ${crewHands(0)} / ${crewHands()}`);

  const both = crewAtBed({ crew: 2 });
  check("two of us with nothing in our hands is two", crewHands(both) === 2, `${crewHands(both)} free of ${both.length}`);

  const held = crewAtBed({ crew: 2, airwayHeld: true });
  check("a player holding the airway is not on the count of three", crewHands(held) === 1,
    `${crewHands(held)} free, ${held.find((m) => m.busy)?.busy}`);

  const working = crewAtBed({ crew: 2, partner: { name: "Dana", job: { task: { name: "12-lead" } } } });
  check("nor is a partner part way through a job", crewHands(working) === 1,
    `${crewHands(working)} free, ${working.find((m) => m.busy)?.busy}`);

  const fetching = crewAtBed({ crew: 2, fetch: { id: "cot" } });
  check("nor one away at the truck for something", crewHands(fetching) === 1, `${crewHands(fetching)} free`);

  const neither = crewAtBed({ crew: 2, bagging: true, partner: { name: "Dana", job: { task: { name: "line" } } } });
  check("and a crew with both pairs of hands full is nobody", crewHands(neither) === 0, `${crewHands(neither)} free`);

  check("the bay's own helpers are counted the same either way",
    handsFor(bayStaff(["team"], true), both) === handsFor(bayStaff(["team"], true), 2),
    `${handsFor(bayStaff(["team"], true), both)} hands`);
  check("and a busy crew takes its hands off that total",
    handsFor(bayStaff(["team"], true), held) === handsFor(bayStaff(["team"], true), both) - 1,
    `${handsFor(bayStaff(["team"], true), held)} against ${handsFor(bayStaff(["team"], true), both)}`);

  // The count that matters is the one at the lift, not at the time the transfer was built.
  let holding = true;
  const live = () => crewAtBed({ crew: 2, airwayHeld: holding });
  const before = crewHands(live);
  holding = false;
  check("a live count answers for the moment of the lift", before === 1 && crewHands(live) === 2,
    `${before} with the airway held, ${crewHands(live)} once it is let go`);
}

console.log("== and fewer hands make a rougher move");
{
  const full = crewAtBed({ crew: 2 });
  const short = crewAtBed({ crew: 2, airwayHeld: true });
  const level = { weightKg: 85, surface: "sheet", dH: 0 };
  check("a short-handed crew has less margin on a level slide",
    moveEase({ ...level, hands: handsFor([], short) }) < moveEase({ ...level, hands: handsFor([], full) }),
    `${moveEase({ ...level, hands: handsFor([], short) }).toFixed(2)} against ${moveEase({ ...level, hands: handsFor([], full) }).toFixed(2)}`);
  // A height mismatch is where the lift term bites, and 12 cm is the gap this crew straddles:
  // measured, both of them clear it and one of them does not. A bigger mismatch is beyond any
  // number of hands, which is the module's own reason a crew matches the heights first.
  const step = { weightKg: 85, surface: "sheet", dH: 0.12 };
  check("and a mismatched height is where being short-handed bites",
    moveEase({ ...step, hands: handsFor([], short) }) < 1 && moveEase({ ...step, hands: handsFor([], full) }) >= 1,
    `${moveEase({ ...step, hands: handsFor([], short) }).toFixed(2)} against ${moveEase({ ...step, hands: handsFor([], full) }).toFixed(2)}`);
  const big = { weightKg: 85, surface: "sheet", dH: 0.20 };
  check("while a big one is beyond the bay's whole team as well",
    moveEase({ ...big, hands: handsFor(bayStaff(["team"], true), full) }) < 1,
    `ease ${moveEase({ ...big, hands: handsFor(bayStaff(["team"], true), full) }).toFixed(2)} on ${handsFor(bayStaff(["team"], true), full)} hands`);
}

// --- What the receiving team says -------------------------------------------------------------
// The bay already knows who is standing there and the report already knows what it left out.
// These are the one or two things they say back (call/edStaffTalk.js).
{
  const REC = {
    observed: { HR: { value: "48" } },
    treatments: [{ id: "bvm" }, { id: "naloxoneIN" }],
    age: 32, sex: "male",
  };
  const gapsFor = (text) => reportGaps(parseRadioReport(text), REC);
  const full = "32 year old male, unresponsive opioid overdose, HR 48, bagged and given 4 of naloxone, five minutes out.";
  const staff = bayStaff(["team", "resus"], true);

  // A handoff that said everything gets no questions. This is the one that matters: a team that
  // asks about what it was just told is worse than a silent one.
  const none = bayQuestions({ gaps: gapsFor(full), staff });
  check("a complete handoff is not questioned", none.length === 0, bayVoiceLines(none).join(" / "));

  // "bagged", not "bagging": the patch's own vocabulary only had the present tense, so a crew who
  // said the natural thing was marked as having left the airway and the ventilation out.
  const pastTense = gapsFor("he has been bagged the whole way");
  check("the past tense of bagging reads as said",
    !pastTense.missed.includes("ventilating") && !pastTense.missed.includes("airway"),
    pastTense.missed.join(","));

  const drug = bayQuestions({ gaps: gapsFor("32 year old male, unresponsive opioid overdose, HR 48, we have been bagging him, five minutes out."), staff });
  check("the drug left out is asked about, by the nurse",
    drug.length === 1 && drug[0].about === "naloxoneGiven" && drug[0].role === "nurse",
    bayVoiceLines(drug).join(" / "));

  const bare = bayQuestions({ gaps: gapsFor("32 year old male, unresponsive, five minutes out."), staff });
  check(`a bare handoff draws no more than ${MAX_QUESTIONS}`, bare.length === MAX_QUESTIONS, bare.length);
  check("and the drug comes before the vitals", bare[0].about === "naloxoneGiven",
    bare.map((q) => q.about).join(","));
  check("the airway question is the physician's where there is one",
    bare.some((q) => q.role === "physician"), bayVoiceLines(bare).join(" / "));

  // A claim the record does not hold is a correction, not a question, and it is said first.
  const claimed = bayQuestions({
    gaps: gapsFor("32 year old male, unresponsive opioid overdose, HR 48, bagged, 4 of naloxone, IV in the left AC, five out."),
    staff,
  });
  check("a line the record does not hold is put to them first",
    claimed[0].about === "access" && /not seeing one/.test(claimed[0].line), bayVoiceLines(claimed).join(" / "));

  // Nobody asks what they can see. Age, sex and the ETA cost the patch, never the bedside.
  const seen = bayQuestions({ gaps: { missed: ["age", "sex", "eta"] }, staff });
  check("nobody asks what is in front of them", seen.length === 0, bayVoiceLines(seen).join(" / "));

  // With one nurse there, she says all of it: there is nobody else to say it.
  const alone = bayQuestions({ gaps: gapsFor("32 year old male, unresponsive, five minutes out."), staff: bayStaff([], true) });
  check("one nurse says what the physician would have",
    alone.length === MAX_QUESTIONS && alone.every((q) => q.role === "nurse"), bayVoiceLines(alone).join(" / "));

  // A move that went badly gets one remark, after the report and counted apart from it.
  const rough = bayQuestions({ gaps: gapsFor(full), staff, ease: HARD_MOVE_EASE - 0.3 });
  check("a hard move is remarked on even after a clean report",
    rough.length === 1 && rough[0].move === true, bayVoiceLines(rough).join(" / "));
  check("and an easy one is not", bayQuestions({ gaps: gapsFor(full), staff, ease: HARD_MOVE_EASE + 0.3 }).length === 0);

  // The lines name who said them, because a screen prints them as speech.
  check("each line names its speaker", bayVoiceLines(drug)[0].startsWith("Nurse: "), bayVoiceLines(drug)[0]);

  // And the handoff carries them into the run log, which is where the player reads them.
  const log = [];
  const tr = createTransport({ map: SLICE_MAP, log });
  const amb = { x: tr.hospital.bay.x, y: tr.hospital.bay.y, vx: 0, vy: 0 };
  tr.loadPatient(0); tr.depart(10); tr.update(1, 300, amb);
  tr.giveHandoff(320, "report", ["Nurse: Did he get any naloxone? How much, and when?"]);
  check("the team's reply lands in the run log",
    log.some((l) => /Did he get any naloxone/.test(l.text)), log.at(-1)?.text);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
