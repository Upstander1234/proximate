// verifyCardiac3d.mjs: the 3D call's defibrillator, AED, pacer and capnography,
// driven against the real engine with no scene. Run: node src/scripts/verifyCardiac3d.mjs
import { createPatientRuntime } from "../sim3d/call/patientRuntime.js";
import { createCardiac } from "../sim3d/call/cardiac.js";
import { createMonitorLogic } from "../sim3d/equipment/monitorLogic.js";
import { ANALYZE_S, CHARGE_S } from "../sim3d/equipment/cardiacLogic.js";
import { callMoments } from "../sim3d/call/review.js";

let pass = 0, fail = 0;
const ok = (name, cond, extra = "") => {
  if (cond) pass++; else { fail++; console.log(`FAIL ${name} ${extra}`); }
};

function rig(scen, { job = null } = {}) {
  const rt = createPatientRuntime(scen);
  rt.arrive();
  const logic = createMonitorLogic({ rng: () => 0.5 });
  let t = 0;
  const lines = [], events = [];
  const partner = { name: "Sam", job: job && { task: { id: job } }, cancel() { this.job = null; } };
  const sceneUi = { hands: {}, bagging: false, handsOff() {}, mask: { off() {} }, oxygen3d: null };
  const cardiac = createCardiac({
    monitor: { logic }, runtime: rt, sceneUi, partner, events, say: (s) => lines.push(s), now: () => t,
  });
  let frame = {};
  /** Run s seconds at 10 frames a second: patient, device, monitor, as call3d.js does. */
  const run = (s) => {
    for (let i = 0; i < s * 10; i++) {
      t += 0.1;
      rt.update(0.1);
      frame = cardiac.update();
      logic.tick(t, 0.1, rt.vitals, { bag: frame.bag });
    }
  };
  const until = (cond, max) => { for (let i = 0; i < max && !cond(); i++) run(1); return cond(); };
  return { rt, logic, cardiac, run, until, lines, events, partner, sceneUi,
    get t() { return t; }, get frame() { return frame; }, doses: (id) => rt.state.doses.filter((d) => d.id === id) };
}

// ---- manual defibrillation -----------------------------------------------------------------
{
  const r = rig("respArrest");
  ok("untreated arrest reaches VF", r.until(() => r.rt.vitals.rhythm === "VF", 900), r.rt.vitals.rhythm);
  r.logic.power(true);
  ok("charge needs an energy", !r.cardiac.charge());
  r.cardiac.energy(200);
  r.cardiac.charge();
  r.run(1);
  ok("no shock before the charge is ready", !r.cardiac.shock());
  r.run(CHARGE_S);
  ok("no shock without pads", !r.cardiac.shock());
  r.cardiac.padsOn("al");
  r.run(4);
  ok("pads give a trace and a rate", r.logic.tick(r.t, 0, r.rt.vitals).screen.ecg?.lead === "PADS" && !!r.logic.state.readings.HR);
  r.cardiac.charge(); r.run(CHARGE_S + 0.5);
  ok("charged and shocked", r.cardiac.shock());
  ok("the body jumps", r.rt.pres.jerk > 0);
  r.run(2);
  ok("defibrillation converts VF", r.rt.vitals.rhythm === "sinus", r.rt.vitals.rhythm);
  ok("the shock stays on record", r.doses("defib").length === 1 && r.events.some((e) => e.kind === "dose" && e.id === "defib"));
}

{
  const r = rig("respArrest");
  r.until(() => r.rt.vitals.rhythm === "VF", 900);
  r.logic.power(true); r.cardiac.padsOn("al"); r.cardiac.sync(); r.cardiac.energy(200); r.cardiac.charge(); r.run(CHARGE_S + 0.5);
  ok("sync will not fire on VF", !r.cardiac.shock() && r.lines.at(-1).includes("NO SYNC"), r.lines.at(-1));
}

// ---- AED -------------------------------------------------------------------------------------
{
  const r = rig("respArrest");
  r.until(() => r.rt.vitals.rhythm === "VF", 900);
  r.logic.power(true);
  ok("analysis needs pads", !r.cardiac.analyze());
  r.cardiac.padsOn("al");
  r.sceneUi.cpr = { moving: true };
  r.cardiac.analyze(); r.run(ANALYZE_S + 3);
  ok("compressions stop an analysis", r.lines.some((l) => l.includes("Motion detected")) && !r.lines.some((l) => l.includes("Shock advised")));
  r.sceneUi.cpr = null;
  r.partner.job = { task: { id: "vitals" } };
  r.cardiac.clear();
  ok("Clear takes the partner off", r.partner.job === null);
  r.run(ANALYZE_S + 1);
  ok("shock advised on VF", r.lines.some((l) => l.includes("Shock advised")));
  r.run(CHARGE_S + 0.5);
  ok("AED shock delivered", r.cardiac.shock() && r.doses("aedShock").length === 1);
  r.run(2);
  ok("AED converts VF", r.rt.vitals.rhythm === "sinus", r.rt.vitals.rhythm);
  r.cardiac.analyze(); r.run(ANALYZE_S + 1);
  ok("no shock advised afterwards", r.lines.some((l) => l.includes("No shock advised")) && !r.cardiac.shock(), `${r.rt.vitals.rhythm} ${r.lines.slice(-4).join(" | ")}`);
}

// ---- shocking with hands on the patient -------------------------------------------------------
{
  const r = rig("respArrest", { job: "vitals" });
  r.until(() => r.rt.vitals.rhythm === "VF", 900);
  r.logic.power(true); r.cardiac.padsOn("al"); r.cardiac.energy(200); r.cardiac.charge(); r.run(CHARGE_S + 0.5);
  r.cardiac.shock();
  ok("hands on at the shock is recorded", r.events.some((e) => e.kind === "safety") && r.partner.job === null);
}

// ---- synchronized cardioversion ---------------------------------------------------------------
{
  const r = rig("monomorphicVT");
  r.run(5);
  r.logic.power(true); r.cardiac.padsOn("al"); r.cardiac.sync(); r.cardiac.energy(100); r.cardiac.charge(); r.run(CHARGE_S + 0.5);
  ok("sync marks are asked for", r.frame.sync === true);
  ok("cardioversion fires on VT", r.cardiac.shock() && r.doses("cardiovert").length === 1);
  r.run(2);
  ok("cardioversion ends VT", r.rt.vitals.rhythm === "sinus", r.rt.vitals.rhythm);
}

// ---- pacing ------------------------------------------------------------------------------------
{
  const r = rig("thirdDegreeAVBlock");
  r.run(30);
  const slow = r.rt.vitals.hr;
  r.logic.power(true);
  ok("pacer needs pads", !r.cardiac.pace(70));
  r.cardiac.padsOn("al"); r.cardiac.pace(70); r.run(30);
  ok("pads side by side do not capture", r.doses("pacing").length === 0 && r.rt.vitals.hr < 50, r.rt.vitals.hr);
  r.cardiac.pace(0); r.cardiac.padsOff(); r.cardiac.padsOn("ap");
  r.cardiac.pace(40); r.run(30);
  ok("too little current does not capture", r.doses("pacing").length === 0 && !r.frame.captured);
  r.cardiac.pace(70); r.run(40);
  ok("enough current captures", r.frame.captured && r.rt.vitals.hr === 70, `${r.rt.vitals.hr} cap ${r.rt.patient.pacedCapture}`);
  r.cardiac.pace(0); r.run(20);
  ok("pacer off gives the block back", !r.frame.captured && r.rt.vitals.hr <= slow + 3, `${r.rt.vitals.hr} ${slow}`);
  r.cardiac.pace(70); r.run(5); r.cardiac.unhook(); r.run(5);
  ok("pads off stops the pacing", r.doses("pacing").length === 0);
}

// ---- capnography -------------------------------------------------------------------------------
{
  const r = rig("thirdDegreeAVBlock");
  r.run(5); r.logic.power(true);
  r.cardiac.capnoToggle(); r.run(5);
  const rec = r.logic.heardRecord();
  ok("EtCO2 is read", Number(rec.etco2) > 0, JSON.stringify(rec));
  ok("and the call knows the line is on", !!r.rt.state.devices.capno);
  r.logic.tick(r.t, 0.1, { ...r.rt.vitals, rr: 0 });
  ok("no breaths reads zero", r.logic.heardRecord().etco2 === "0");
  // Bagged once every 6 s: the line counts the squeezes, not the patient.
  for (let i = 0; i < 300; i++) r.logic.tick(r.t + i * 0.1, 0.1, r.rt.vitals, { bag: { squeezing: i % 60 < 10 } });
  ok("a bagged rate is the squeeze rate", r.logic.state.readings.RR.value === "10", r.logic.state.readings.RR.value);
  r.cardiac.capnoToggle();
  ok("disconnecting clears it", !r.logic.heardRecord().etco2);
}

// ---- the call review ------------------------------------------------------------------------------
{
  const moments = callMoments([
    { t: 1, kind: "attach", id: "monitor_pads" }, { t: 2, kind: "dose", id: "aedShock" }, { t: 3, kind: "dose", id: "defib", energy: 200 },
    { t: 4, kind: "procedure", id: "pacing", mA: 70 }, { t: 5, kind: "safety", id: "shock delivered while you touched the patient" },
  ], { pr: { Subj: "She", obj: "her", poss: "her" } });
  const text = moments.map((m) => m.text).join(" ");
  ok("the review says what the monitor work was", /defib pads/.test(text) && /with the AED/.test(text) && /200 joules/.test(text)
    && /70 milliamps/.test(text) && /while you touched/.test(text), text);
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
