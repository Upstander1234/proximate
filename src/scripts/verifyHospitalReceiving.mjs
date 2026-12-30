// verifyHospitalReceiving.mjs: the receiving desk at the hospital doors (src/hospital/receiving.js):
// activation, bay and nurse assignment, offload delay, belongings and crew release.
//   node src/scripts/verifyHospitalReceiving.mjs
import { gameMap } from "../sim3d/world/maps/gameMap.js";
import { SLICE_MAP } from "../sim3d/world/maps/sliceMap.js";
import { hospitalProfile } from "../hospital/profile.js";
import { createHospitalBoard } from "../hospital/status.js";
import { needFromCall, boardAlternatives } from "../hospital/accept.js";
import { createReceiving, planArrival, ACTIVATION, NURSE_NAMES, VALUABLES } from "../hospital/receiving.js";

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };
const noDash = (s) => !String(s ?? "").includes("\u2014");

const map = gameMap();
const board = createHospitalBoard(map, { startHour: 14 });
const P = (id) => board.profileOf(id);
const slice = hospitalProfile(SLICE_MAP.buildings.find((b) => b.id === "slice-hospital"));
const mkStatus = (over = {}) => ({
  diversion: { level: "open", reasons: [], services: {}, ...(over.diversion ?? {}) },
  services: { ...(over.services ?? {}) },
  door: { kind: "open", waitS: 0, ...(over.door ?? {}) },
  ed: { beds: 20, resusTotal: 2, resusFree: 1, free: 6, nurseFree: 3, boarding: 0, ...(over.ed ?? {}) },
  offloadS: 180, ...(over.offloadS != null ? { offloadS: over.offloadS } : {}),
});
const OPEN = mkStatus();

// 1. The wrong destination is refused at the doors, and nothing is assigned.
{
  const burn = needFromCall({ tags: ["burn", "major burn"], age: 40 });
  const desk = createReceiving({ profile: slice, status: OPEN, need: burn, arrivalT: 100 });
  check("before the doors open the desk is waiting", desk.state.phase === "incoming" && desk.bedReady(100) === false && desk.giveReport(100) === false);
  const got = desk.arrive(100);
  check("a major burn is refused at a hospital that is not a burn center", got.accepted === false && got.check.code === "no-capability" && desk.state.phase === "refused", got.check.reason);
  check("a refused patient gets no bay, no nurse and no activation", desk.state.bay === null && desk.state.nurse === null && desk.state.activation === null && desk.state.offloadS === 0);
  check("no bed, no report, no belongings and no release after a refusal", desk.bedReady(9999) === false && desk.giveReport(110) === false
    && desk.patientOffCot(9999) === false && desk.handoverBelongings(["coat"], 110) === null && desk.crewRelease(200).ok === false);
  check("a second arrival call on a refused desk stays refused", desk.arrive(120).accepted === false && desk.state.phase === "refused");
  check("the refusal reason is plain text with no em dash", noDash(got.check.reason) && got.check.reason.length > 10);
}

// 2. A patient with a bed and a nurse free: assigned a bay and a nurse at once.
{
  const need = needFromCall({ type: "fall", age: 70 });
  const desk = createReceiving({ profile: P("west-community"), status: OPEN, need, arrivalT: 0 });
  const got = desk.arrive(0);
  check("the patient is accepted and put in an acute bed", got.accepted && desk.state.bay.kind === "acute" && /^Bed \d+$/.test(desk.state.bay.label), desk.state.bay.label);
  check("a nurse is named from the pool", NURSE_NAMES.includes(desk.state.nurse.name) && desk.state.nurse.at === 0, desk.state.nurse.name);
  check("a free bed means no offload delay", desk.state.offloadS === 0 && desk.bedReady(0) === true && desk.times().bedWaitS === 0);
  const nurseAgain = createReceiving({ profile: P("west-community"), status: OPEN, need, arrivalT: 0 }).arrive(0).nurse.name;
  check("the nurse assignment is deterministic, so a save replays it", nurseAgain === desk.state.nurse.name);
  check("the patient can be moved across before the report is given", desk.patientOffCot(30) === true);
  check("the crew is not released before the report is given", desk.crewRelease(40).ok === false && /report/.test(desk.crewRelease(40).why));
  check("the report goes through", desk.giveReport(50) === true && desk.state.phase === "handedOff");
  const rel = desk.crewRelease(60);
  check("with the report given and the patient off the cot the crew is released", rel.ok === true && rel.turnoverS === 60 && desk.state.phase === "released", JSON.stringify(rel));
  check("a released crew is not released twice", desk.crewRelease(70).ok === false && desk.times().turnoverS === 60);
  check("release is refused while the patient is still on the cot", (() => {
    const d = createReceiving({ profile: P("west-community"), status: OPEN, need, arrivalT: 0 });
    d.arrive(0); d.giveReport(10);
    const r = d.crewRelease(20);
    return !r.ok && /still on our cot/.test(r.why) && d.state.phase === "handedOff";
  })());
}

// 3. No bed and no nurse: the patient stays on our cot and the crew waits (offload delay).
{
  const need = needFromCall({ type: "fall", age: 70 });
  const busy = mkStatus({ ed: { free: 0, resusFree: 0, nurseFree: 0, boarding: 8 }, offloadS: 1800 });
  const desk = createReceiving({ profile: P("west-community"), status: busy, need, arrivalT: 0 });
  const got = desk.arrive(0);
  check("with no bed free the patient is boarded in the hallway", got.accepted && desk.state.bay.kind === "hallway" && desk.state.bay.label === "the hallway");
  check("the wait is the department's offload delay", desk.state.bedWaitS === 1800 && desk.state.nurseWaitS === 1800 && desk.state.offloadS === 1800 && desk.state.bedAt === 1800, `${desk.state.offloadS} s`);
  check("no bed is ready before the wait is up", desk.bedReady(1799) === false && desk.bedReady(1800) === true);
  check("the patient cannot leave our cot before a bed is free", desk.patientOffCot(600) === false && desk.giveReport(300) === true);
  const early = desk.crewRelease(1700);
  check("the crew is held until the patient is off their cot", early.ok === false && /still on our cot/.test(early.why));
  check("at 30 minutes the bed is free and the patient moves across", desk.patientOffCot(1800) === true);
  const done = desk.crewRelease(1900);
  check("then the crew is released, with the turn round on the record", done.ok === true && done.turnoverS === 1900 && desk.times().turnoverS === 1900, JSON.stringify(done));
  check("the desk's offload figure is reported as the wait", desk.times().offloadS === 1800 && desk.times().bedWaitS === 1800);
}

// 4. Resuscitation bay for a life threat and for an activated trauma, when one is free.
{
  const arrest = needFromCall({ type: "cardiacArrest", age: 60 });
  const desk = createReceiving({ profile: P("city-trauma"), status: OPEN, need: arrest, arrivalT: 0 });
  desk.arrive(0);
  check("a cardiac arrest goes straight to a resuscitation bay", desk.state.bay.kind === "resus" && /^Resus \d+$/.test(desk.state.bay.label), desk.state.bay.label);
  const noResus = mkStatus({ ed: { free: 4, resusFree: 0, nurseFree: 2 } });
  const d2 = createReceiving({ profile: P("city-trauma"), status: noResus, need: arrest, arrivalT: 0 });
  d2.arrive(0);
  check("with every resuscitation bay taken the patient goes to a free acute bed instead", d2.state.bay.kind === "acute");
  const full = mkStatus({ ed: { free: 0, resusFree: 0, nurseFree: 1 }, offloadS: 900 });
  const d3 = createReceiving({ profile: P("city-trauma"), status: full, need: arrest, arrivalT: 0 });
  d3.arrive(0);
  check("and with no bed at all, to the hallway", d3.state.bay.kind === "hallway");
}

// 5. Activation requests: the right team, and only for the patient that calls for it.
{
  const trauma = needFromCall({ type: "trauma", age: 30 });
  const atCity = createReceiving({ profile: P("city-trauma"), status: OPEN, need: trauma, arrivalT: 0 });
  atCity.arrive(0);
  check("a trauma at a Level I center activates the trauma team", atCity.state.activation?.label === "Trauma team" && atCity.state.activation.teamS === ACTIVATION.trauma.teamS, JSON.stringify(atCity.state.activation));
  const atSlice = createReceiving({ profile: slice, status: OPEN, need: trauma, arrivalT: 0 });
  atSlice.arrive(0);
  check("a Level III center runs a limited trauma activation", atSlice.state.activation?.teamS === ACTIVATION.trauma.limitedS && atSlice.state.activation.teamS < ACTIVATION.trauma.teamS);
  check("the team is not at the bedside the second the doors open", atSlice.state.bay.kind === "resus" && atSlice.state.activation.readyAt === ACTIVATION.trauma.limitedS);
  const stroke = needFromCall({ type: "stroke", age: 70 });
  const atComprehensive = createReceiving({ profile: P("city-trauma"), status: OPEN, need: stroke, arrivalT: 0 });
  atComprehensive.arrive(0);
  check("a stroke activates the stroke team", atComprehensive.state.activation?.label === "Stroke team" && atComprehensive.state.activation.teamS === ACTIVATION.stroke.teamS);
  const stemi = needFromCall({ tags: ["stemi"], age: 55 });
  const atStemi = createReceiving({ profile: P("nsu-medical"), status: OPEN, need: stemi, arrivalT: 0 });
  atStemi.arrive(0);
  check("a STEMI activates the cath lab team", atStemi.state.activation?.label === "Cath lab team");
  const fall = createReceiving({ profile: P("west-community"), status: OPEN, need: needFromCall({ type: "fall", age: 70 }), arrivalT: 0 });
  fall.arrive(0);
  check("a fall activates nobody", fall.state.activation === null && fall.times().teamS === null);
  const outStatus = mkStatus({ services: { stroke: { ok: false, code: "outage", reason: "the CT scanner is down for service" } } });
  const noAct = createReceiving({ profile: P("city-trauma"), status: outStatus, need: stroke, arrivalT: 0 });
  const got = noAct.arrive(0);
  check("a service that is down is refused rather than activated for", got.accepted === false && noAct.state.activation === null);
}

// 6. The intercom door adds its wait before the patient is off the cot.
{
  const soon = needFromCall({ type: "fall", age: 70 });
  const intercom = mkStatus({ door: { kind: "intercom", waitS: 90 } });
  const desk = createReceiving({ profile: P("west-community"), status: intercom, need: soon, arrivalT: 0 });
  desk.arrive(0);
  check("the intercom wait counts toward the offload time", desk.state.doorWaitS === 90 && desk.state.offloadS === 90 && desk.bedReady(89) === false && desk.bedReady(90) === true, `${desk.state.offloadS} s`);
  check("and the nurse arrives after the door wait", desk.state.nurse.at === 90);
}

// 7. Belongings: valuables are secured and signed for by the nurse, the rest stays with the patient.
{
  const need = needFromCall({ type: "fall", age: 70 });
  const desk = createReceiving({ profile: P("west-community"), status: OPEN, need, arrivalT: 0 });
  desk.arrive(0);
  const by = desk.state.nurse.name;
  const receipt = desk.handoverBelongings(["phone", "wallet", "coat", "backpack", "house keys"], 40);
  check("the phone, wallet and keys are named as valuables", receipt.valuables.join(", ") === "phone, wallet, house keys", receipt.valuables.join(", "));
  check("the coat and backpack go with the patient", receipt.personal.join(", ") === "coat, backpack", receipt.personal.join(", "));
  const val = desk.state.belongings.filter((b) => b.kind === "valuable"), per = desk.state.belongings.filter((b) => b.kind === "personal");
  check("valuables are secured by the receiving nurse, by name", val.every((b) => b.secured && b.with === "nurse" && b.by === by) && val.length === 3);
  check("personal property stays with the patient, unsecured", per.every((b) => !b.secured && b.with === "patient" && b.by === null) && per.length === 2);
  check("the receipt says who took what and where it went", receipt.receipt.length === 2 && receipt.receipt[0] === `Valuables secured by ${by}: phone, wallet, house keys.`
    && receipt.receipt[1] === "Goes with the patient: coat, backpack.", receipt.receipt.join(" | "));
  check("handing over the same item twice does not list it twice", desk.handoverBelongings(["phone", { item: "Phone" }, "medicine bottle"], 50).count === 1 && desk.state.belongings.length === 6, `${desk.state.belongings.length} items`);
  check("the receipt is shown for the new item only, and belongings are still secured", desk.state.receipt.length === 1 && /medicine bottle/.test(desk.state.receipt[0]) && desk.state.belongings.length === 6);
  check("valuables pattern matches what nurses lock up, not clothing", VALUABLES.test("wallet") && VALUABLES.test("house keys") && !VALUABLES.test("coat") && !VALUABLES.test("backpack"));
  check("an empty handover changes nothing and says nothing", desk.handoverBelongings([], 60).count === 0 && desk.state.belongings.length === 6 && desk.state.receipt.length === 0);
  check("the checklist shows belongings handed over", desk.checklist().belongings === true && desk.checklist().report === false && desk.checklist().released === false);
}

// 8. planArrival: turning the desk into the bay's log lines and the team-ready wait.
{
  const trauma = needFromCall({ type: "trauma", age: 30 });
  const status = mkStatus({ ed: { free: 0, resusFree: 1, nurseFree: 0 }, offloadS: 600 });
  const desk = createReceiving({ profile: P("harbor-hospital"), status, need: trauma, arrivalT: 0 });
  const plan = planArrival({ desk, patchWaitS: 0, arrivalT: 0, alternatives: [] });
  check("a trauma activation sets the wait to the team's arrival", plan.accepted && plan.waitS === ACTIVATION.trauma.teamS && plan.receiving.activation === "Trauma team", `${plan.waitS} s`);
  check("the notes name the team and the room and nurse", plan.notes.some((l) => /Trauma team activated, about 15 min out/.test(l)) && plan.notes.some((l) => /^Room: Resus \d+\. Nurse: \w+\.$/.test(l)) && plan.notes.every(noDash), plan.notes.join(" | "));
  check("the receiving summary is plain data", plan.receiving.bayKind === "resus" && NURSE_NAMES.includes(plan.receiving.nurse) && plan.receiving.offloadS === 600 && plan.receiving.activationS === ACTIVATION.trauma.teamS);

  const busy = mkStatus({ ed: { free: 0, resusFree: 0, nurseFree: 0, boarding: 9 }, offloadS: 2400, diversion: { level: "saturation", reasons: ["no emergency bed is free"] } });
  const d2 = createReceiving({ profile: P("west-community"), status: busy, need: needFromCall({ type: "fall", age: 70 }), arrivalT: 0 });
  const p2 = planArrival({ desk: d2, patchWaitS: 35, arrivalT: 0 });
  check("a full department holds the patient on the cot and says how long", p2.accepted && p2.waitS === 2400 && p2.notes.some((l) => /No bed is free: the patient stays on our cot, about 40 min/.test(l)), p2.notes.join(" | "));
  check("an advisory from the receiving hospital rides into the notes", p2.notes.some((l) => /high volume/.test(l)), p2.notes.join(" | "));

  const refusal = planArrival({ desk: createReceiving({ profile: slice, status: OPEN, need: needFromCall({ tags: ["burn", "major burn"], age: 40 }), arrivalT: 0 }), arrivalT: 0, alternatives: [{ id: "nsu-medical", name: "NSU" }] });
  check("a refusal comes back with its reason and the alternatives", refusal.accepted === false && refusal.refusal.code === "no-capability" && refusal.alternatives[0].id === "nsu-medical");
}

// 9. The real board drives the desk: a busy real hour gives a real wait, a quiet one does not.
{
  const need = needFromCall({ type: "fall", age: 70 });
  let worked = 0, refused = 0, fullAccepted = 0, fullRefused = 0, noBedSamples = 0, wrong = 0;
  for (const id of ["west-community", "shinmachi-general", "canyon-valley"]) {
    for (let m = 0; m < 1440; m += 5) {
      const t = m * 60;
      const st = board.statusOf(id, t);
      const d = createReceiving({ profile: P(id), status: st, need, arrivalT: t });
      const got = d.arrive(t);
      const noBed = st.ed.free === 0;
      if (noBed) noBedSamples++;
      if (!got.accepted) {
        refused++;
        if (noBed) fullRefused++;
        if (got.check.code !== "diverted") wrong++;
        continue;
      }
      worked++;
      if (noBed) fullAccepted++;
      if (noBed !== (d.state.bay.kind === "hallway")) wrong++;
      if (noBed && d.state.offloadS < 1800) wrong++;
    }
  }
  check("a real department with no bed free either diverts a stable patient or keeps them on the cot for 30 minutes or more",
    worked > 0 && refused > 0 && noBedSamples > 0 && fullAccepted + fullRefused === noBedSamples && wrong === 0,
    `${worked} accepted, ${refused} refused, ${noBedSamples} samples with no bed (${fullAccepted} accepted, ${fullRefused} refused), ${wrong} wrong`);
  const alt = boardAlternatives(board, needFromCall({ tags: ["burn", "major burn"], age: 40 }), "west-community", 0).map((a) => a.id);
  check("the desk's alternatives come straight from the board", alt.length === 1 && alt[0] === "nsu-medical", alt.join(", "));
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
