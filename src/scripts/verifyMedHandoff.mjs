// The receiving end of an EMS transport: the radio patch, what it puts in the bay, the bedside
// questions, the move from cot to bed, and the patient care report fields. All through public pure
// modules: radioReport.js, edBay.js, edStaffTalk.js, reportFields.js, callClock.js. No engine, no
// patient, no protected module.
// Run: node src/scripts/verifyMedHandoff.mjs
import { parseRadioReport, radioReadback, hospitalPrep, prepLabels, bayDelay, reportGaps, BAY_DELAY_S } from "../sim3d/call/radioReport.js";
import { BED_READY_H, BED_LEFT_H, bayStaff, handsFor, createEdBed, createBedTransfer, REFUSE_EASE, MAX_GAP } from "../sim3d/call/edBay.js";
import { bayQuestions, bayVoiceLines, answerable, BAY_SILENT, MAX_QUESTIONS } from "../sim3d/call/edStaffTalk.js";
import { blankFields, reviewFields, withFields, firstContact } from "../sim3d/call/reportFields.js";
import { clockHM, clockMinutes, parseHM, minutesApart } from "../sim3d/call/callClock.js";

let pass = 0, fail = 0;
const ok = (name, cond, detail = "") => {
  if (cond) { pass++; return; }
  fail++;
  console.log(`FAIL ${name}${detail ? ` (${detail})` : ""}`);
};

// --- The radio patch on the way in -------------------------------------------------------------------
const patchText = "Valley General, medic 12 inbound with a 38 year old male, unresponsive opioid overdose, apneic, we bagged him and gave naloxone, sats 97, pulse 88, BP 128 over 80, critical, ETA 8 minutes.";
const patch = parseRadioReport(patchText);
const prep = hospitalPrep(patch);

ok("the patch reads the patient and the problem", patch.age === 38 && patch.sex === "male" && patch.eta === 8);
ok("the patch reads the treatments and the numbers", ["unresponsive", "opioid", "apneic", "ventilating", "naloxoneGiven", "vitals", "critical"].every((t) => patch.tags.has(t)));
ok("the readback starts with copy and reads back the numbers", (() => {
  const back = radioReadback(patch);
  return back.startsWith("Copy.") && back.includes("38-year-old male") && /sats 97/i.test(back) && back.includes("BP 128 over 80") && back.includes("ETA 8 minutes");
})(), radioReadback(patch));
ok("the patch gets the resus room, a team, an airway, naloxone and a monitor", ["bed", "monitor", "airway", "naloxone", "resus", "team"].every((k) => prep.includes(k)), prep.join(","));
ok("prep labels are readable words", prepLabels(prep).length === prep.length && prepLabels(prep).every((s) => typeof s === "string" && s.length > 2));
ok("a full patch means the bay is ready on arrival", bayDelay(patch) === BAY_DELAY_S.full && bayDelay(patch) === 0);
ok("an empty patch leaves the bay cold", (() => {
  const p = parseRadioReport("");
  return p.empty && radioReadback(p) === "" && hospitalPrep(p).length === 0 && bayDelay(p) === BAY_DELAY_S.none;
})());
ok("a bare patch gets a longer delay than a full one", (() => {
  const bare = parseRadioReport("Inbound, ETA 6.");
  return bayDelay(bare) === BAY_DELAY_S.none && bayDelay(bare) > bayDelay(patch);
})());
ok("the readback only uses what was said", !/naloxone/i.test(radioReadback(parseRadioReport("Inbound, 70 year old woman, chest pain, stable, ETA 4."))));

// --- The report against the record --------------------------------------------------------------------
{
  const record = {
    treatments: [{ id: "bvm" }, { id: "naloxone" }, { id: "o2nc" }],
    observed: { sats: 97, pulse: 88, bp: "128/80" },
    age: 38, sex: "male",
  };
  const gaps = reportGaps(patch, record);
  ok("nothing claimed without a record", gaps.unsupported.length === 0, gaps.unsupported.join(","));
  ok("the oxygen on the record and not in the patch is missed", gaps.missed.length === 1 && gaps.missed[0] === "oxygen", gaps.missed.join(","));
  ok("the patch is marked as said", gaps.said.includes("vitals") && gaps.said.includes("naloxoneGiven"));

  const claim = parseRadioReport("38 year old male, unresponsive, bagged him, gave naloxone, critical, ETA 5.");
  const bare = reportGaps(claim, { treatments: [], observed: {}, age: 38, sex: "male" });
  ok("claims with nothing behind them are unsupported", ["naloxoneGiven", "ventilating", "airway"].every((x) => bare.unsupported.includes(x)) && !bare.unsupported.includes("vitals"), bare.unsupported.join(","));
  ok("a patch with no record and no vitals claim does not invent a missed vitals", !bare.missed.includes("vitals"));
  ok("an empty patch is the whole report missing", reportGaps(parseRadioReport(""), {}).missed[0] === "the whole report");
}

// --- The team in the bay ------------------------------------------------------------------------------
{
  const ready = bayStaff(prep, true), cold = bayStaff(prep, false), none = bayStaff([], true);
  ok("a prepared bay has nurses, a technician and a physician", ready.filter((x) => x.role === "nurse").length === 2 && ready.some((x) => x.role === "technician") && ready.some((x) => x.role === "physician"));
  ok("the physician directs and does not take the sheet", ready.find((x) => x.role === "physician")?.hands === 0);
  ok("a bay still gathering has one nurse", cold.length === 1 && cold[0].role === "nurse");
  ok("a bay told nothing still has one nurse", none.length === 1);
  ok("hands count the crew and the staff", handsFor(ready, 2) === 5 && handsFor(cold, 2) === 3);
  ok("a partner holding the airway is not a hand on the sheet", handsFor(ready, [{ busy: "bagging" }, { busy: null }]) === 4);
}

// --- What the receiving team asks -----------------------------------------------------------------------
{
  const staff = bayStaff(prep, true);
  const gaps = { missed: ["oxygen", "naloxoneGiven", "vitals"], unsupported: [] };
  const qs = bayQuestions({ gaps, staff });
  ok("at most two questions", qs.length === MAX_QUESTIONS, String(qs.length));
  ok("the first gap goes to the physician and the second to the nurse", qs[0].role === "physician" && qs[1].role === "nurse", JSON.stringify(qs.map((q) => q.role)));
  ok("the questions are about what the patch missed", qs[0].about === "oxygen" && qs[1].about === "naloxoneGiven");
  ok("voice lines carry who is speaking", bayVoiceLines(qs)[0].startsWith("Doctor: ") && bayVoiceLines(qs)[1].startsWith("Nurse: "), bayVoiceLines(qs).join(" | "));
  ok("every question is a question", qs.every((q) => q.line.endsWith("?")));

  const silent = bayQuestions({ gaps: { missed: [...BAY_SILENT], unsupported: [] }, staff });
  ok("nobody asks what they can see: age, sex, ETA", silent.length === 0, silent.map((q) => q.about).join(","));

  const challenge = bayQuestions({ gaps: { missed: [], unsupported: ["vitals"] }, staff });
  ok("a claim the record does not hold is challenged first", challenge.length === 1 && challenge[0].about === "vitals" && /where did they come from/i.test(challenge[0].line), JSON.stringify(challenge));

  const cold = bayQuestions({ gaps: { missed: ["airway"], unsupported: [] }, staff: bayStaff(prep, false) });
  ok("with only a nurse there, the nurse asks", cold.length === 1 && cold[0].role === "nurse");

  const hard = bayQuestions({ gaps: { missed: [], unsupported: [] }, staff, ease: 0.6 });
  ok("a hard move gets a remark from the technician", hard.length === 1 && hard[0].role === "technician" && hard[0].move === true);
  ok("the remark about the move is not a question to answer", answerable(hard).length === 0);
}

// --- From the cot to the bed -----------------------------------------------------------------------------
{
  ok("a prepared bed is low with the rails down and a board on it", (() => {
    const b = createEdBed({ prepared: true });
    return b.height === BED_READY_H && b.state.rails === "down" && b.state.board === true;
  })());
  ok("an unprepared bed is wherever the last patient left it, rails up", (() => {
    const b = createEdBed({ prepared: false });
    return b.height === BED_LEFT_H && b.state.rails === "up" && b.state.board === false;
  })());
  ok("the bed travels to the height asked", (() => {
    const b = createEdBed({ prepared: false });
    const moved = b.moveTo(BED_READY_H);
    for (let i = 0; i < 40; i++) b.update(0.25);
    return moved && Math.abs(b.height - BED_READY_H) < 1e-6;
  })());

  const cot = (top = BED_READY_H, strapped = false) => ({ state: { patient: { id: "pt-1" }, brake: true, strapped, railL: "down", railR: "down" }, height: () => top });
  const staff = bayStaff(prep, true);
  const events = [];

  // The straps and the bed rail have to be out of the way first.
  {
    const bed = createEdBed({ prepared: true }), c = cot(BED_READY_H, true), tr = createBedTransfer({ cot: c, bed, staff, crew: 2, on: (e) => events.push(e) });
    ok("strapped in, the move is blocked", tr.blockers.length === 1 && tr.blockers[0] === "The straps are still across the patient.", tr.blockers.join(" | "));
    ok("and begin says what is in the way", tr.begin({ cotTop: BED_READY_H, weightKg: 80 }).ok === false);
    c.state.strapped = false;
    const r = tr.begin({ cotTop: BED_READY_H, weightKg: 80 });
    ok("straps off and bed matched: the move goes", r.ok === true && r.dH === 0 && r.hands === 5 && r.ease >= 1, JSON.stringify(r));
    ok("the slide takes the base time and no longer", Math.abs(r.seconds - 6) < 1e-6, String(r.seconds));
    tr.update(3);
    ok("the patient is still on the cot halfway", c.state.patient !== null && bed.state.patient === null && !tr.state.done);
    tr.update(3.5);
    ok("the patient ends on the bed", tr.state.done && c.state.patient === null && bed.state.patient?.id === "pt-1");
    ok("the scene is told when the slide starts and ends", events.includes("slideStart") && events.includes("onBed"));
  }

  // Unprepared bay: the bed is high, the transfer is a slow slide, not a refusal for a 80 kg patient.
  {
    const bed = createEdBed({ prepared: false });
    bed.setRails(false);
    const c = cot();
    const tr = createBedTransfer({ cot: c, bed, staff, crew: 2 });
    const r = tr.begin({ cotTop: BED_READY_H, weightKg: 80 });
    ok("an unprepared bed above the cot still allows the move", r.ok === true && r.dH > 0.2 && r.dH <= MAX_GAP, JSON.stringify(r));
    ok("but it is slower than a matched bed", r.ease < 1 && r.seconds > 6, `ease ${r.ease.toFixed(2)}, ${r.seconds.toFixed(1)} s`);
    ok("the same move with too few hands and a heavy patient is refused", (() => {
      const tr2 = createBedTransfer({ cot: cot(), bed, staff: [], crew: 1 });
      const r2 = tr2.begin({ cotTop: BED_READY_H, weightKg: 200 });
      return r2.ok === false && r2.ease < REFUSE_EASE && /lift, not a slide/.test(r2.why);
    })());
    ok("a prepared bed at the matched height takes the same 200 kg patient with the team", (() => {
      const b2 = createEdBed({ prepared: true });
      const r2 = createBedTransfer({ cot: cot(), bed: b2, staff, crew: 2 }).begin({ cotTop: BED_READY_H, weightKg: 200 });
      return r2.ok === true;
    })());
  }

  // A gap too large to slide across.
  {
    const bed = createEdBed({ prepared: false });
    bed.setRails(false);
    const tr = createBedTransfer({ cot: cot(0.56), bed, staff, crew: 2 });
    const r = tr.begin({ cotTop: 0.56, weightKg: 80 });
    ok("a gap past the limit is a carry, not a transfer", r.ok === false && /carry, not a transfer/.test(r.why), r.why);
    ok("the bed rails up blocks the move", (() => {
      const b = createEdBed({ prepared: false });
      const c = cot();
      c.state.strapped = false;
      return createBedTransfer({ cot: c, bed: b, staff, crew: 2 }).blockers.includes("The bed's rails are up.");
    })());
    ok("the cot brake has to be set", (() => {
      const c = cot();
      c.state.strapped = false;
      c.state.brake = false;
      return createBedTransfer({ cot: c, bed: createEdBed({ prepared: true }), staff, crew: 2 }).blockers.includes("Set the cot's brake first.");
    })());
  }
}

// --- The patient care report fields -----------------------------------------------------------------------
{
  const truth = { contact: 125, partner: "Smith", transported: true, startHour: 12 };
  ok("the call clock reads the contact time", clockHM(12, 125) === "12:02" && parseHM("12:02") === clockMinutes(12, 125));
  ok("minutes apart across an hour", minutesApart(parseHM("11:58"), parseHM("12:02")) === 4);
  ok("a blank form is missing everything", reviewFields(blankFields(), truth).missing.length === 4);
  ok("a filled form has no faults", (() => {
    const f = { contact: "12:02", crew: "Paramedic Smith", signature: "J. Doe", received: true };
    const r = reviewFields(f, truth);
    return r.missing.length === 0 && r.wrong.length === 0;
  })());
  ok("a contact time far off is flagged with what it should be", (() => {
    const r = reviewFields({ contact: "12:10", crew: "Paramedic Smith", signature: "J. Doe", received: true }, truth);
    return r.missing.length === 0 && r.wrong.length === 1 && r.wrong[0].what === "contact time" && /12:02/.test(r.wrong[0].why);
  })());
  ok("a contact time within the tolerance is accepted", (() => {
    const r = reviewFields({ contact: "12:04", crew: "Paramedic Smith", signature: "J. Doe", received: true }, truth);
    return r.missing.length === 0 && r.wrong.length === 0;
  })());
  ok("the partner has to be listed with the crew", (() => {
    const r = reviewFields({ contact: "12:02", crew: "EMT Jones", signature: "J. Doe", received: true }, truth);
    return r.missing.length === 1 && r.missing[0].what === "crew" && /Smith/.test(r.missing[0].why);
  })());
  ok("a transported patient needs the receiving signature", (() => {
    const r = reviewFields({ contact: "12:02", crew: "Paramedic Smith", signature: "J. Doe", received: false }, truth);
    return r.missing.length === 1 && r.missing[0].what === "receiving signature";
  })());
  ok("field faults join the narrative's own list", (() => {
    const base = { missing: [{ what: "dose", why: "x" }], wrong: [] };
    const r = withFields(base, reviewFields(blankFields(), truth));
    return r.missing.length === 5 && r.missing[0].what === "dose" && base.missing.length === 1;
  })());
  ok("patient contact is the first hands on the patient, not scene work", firstContact([
    { kind: "finding", what: "scene:medications", t: 30 },
    { kind: "finding", what: "pupils", t: 95 },
    { kind: "dose", what: "naloxone", t: 110 },
  ]) === 95);
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
