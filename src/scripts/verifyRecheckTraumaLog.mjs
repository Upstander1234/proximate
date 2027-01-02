// verifyRecheckTraumaLog.mjs: W324 rechecks without reminders, W326 trauma team waiting on scene,
// and W329 the monitor event log beside the notes.
//   node src/scripts/verifyRecheckTraumaLog.mjs
import { readFileSync } from "node:fs";
import { createPartnerTalk } from "../sim3d/call/partnerTalk.js";
import { createTraumaAlert, traumaWaitStatus, traumaTeamS, TRAUMA_STANDDOWN_S } from "../sim3d/call/traumaWait.js";
import { createMonitorLog, monitorLogLines, monitorEventText } from "../sim3d/call/monitorLog.js";
import { createTransport } from "../sim3d/call/transport.js";
import { SLICE_MAP } from "../sim3d/world/maps/sliceMap.js";

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { if (ok) pass++; else { fail++; console.log(`FAIL ${n}${info ? `  ${info}` : ""}`); } };
const noDash = (s) => !String(s ?? "").includes("\u2014");

// ---- W324: no automatic recheck nudges by default ----
{
  const state = {
    t: 1000, onSceneAt: 0, vitals: { HR: { value: "80", at: 0 } },
    devices: { pulseox: 1, bpcuff: 1, thermometer: {} }, done: {}, sampleAsked: 1, opqrstAsked: 1, doses: [],
  };
  const observed = () => ({ spo2: { value: 97, at: 0 }, bp: { value: { sys: 120, dia: 80 }, at: 0 }, pr: { value: 80, at: 0 } });
  const partner = { name: "Sam", job: null, cancel() {} };
  const given = [];
  const make = (extra = {}) => createPartnerTalk({ partner, order: (id) => { given.push(id); return { say: "Sam: ok" }; }, state, observed,
    can: (id) => id === "vitals", signs: () => null, ...extra });
  let talk = make();
  let line = (await talk.hear("what next?"))[0]?.say ?? "";
  check("default: stable repeat vitals are not offered unprompted", !/another set|fresh set|get a set of vitals/i.test(line), line);
  talk = make({ reminders: () => true });
  line = (await talk.hear("what next?"))[0]?.say ?? "";
  check("opt-in reminders: a due repeat vitals is offered", /another set of vitals/i.test(line), line);
  state.vitals = { HR: { value: "80", at: 950 } };
  state.doses = [{ id: "albuterol", at: 970 }];
  talk = make();
  line = (await talk.hear("what next?"))[0]?.say ?? "";
  check("default: no fresh set after a drug", !/fresh set|another set/i.test(line), line);
  talk = make({ reminders: () => true });
  line = (await talk.hear("what next?"))[0]?.say ?? "";
  check("opt-in reminders: fresh vitals after a drug is offered", /fresh set of vitals after that/i.test(line), line);
  given.length = 0;
  await make().hear("Get me a set of vitals");
  check("the player can still order vitals outright", given.includes("vitals"), given.join());
  const settings = readFileSync(new URL("../sim3d/ui/settings.js", import.meta.url), "utf8");
  check("the setting is opt-in and off by default", /recheckReminders:\s*\{[^}]*toggle: true[^}]*def: false/.test(settings));
}

// ---- W326: trauma team status while still on scene ----
{
  check("the trauma team uses the receiving desk's activation times", traumaTeamS({ traumaLevel: 3 }) === 600 && traumaTeamS({ traumaLevel: 1 }) === 900);
  const alert = createTraumaAlert({ calledAt: 100, hospitalName: "Valley General Hospital", traumaLevel: 3 });
  const gathering = traumaWaitStatus(alert, 200);
  check("before ready the team is gathering and says what it waits for",
    gathering.state === "gathering" && gathering.waitingFor === "the patient" && gathering.readyInS === 500
    && gathering.lines.some((l) => /Waiting for: the patient/.test(l)) && gathering.lines.every(noDash), gathering.lines.join(" | "));
  const waiting = traumaWaitStatus(alert, 850);
  check("once ready it shows how long the team has been ready",
    waiting.state === "waiting" && waiting.readyForS === 150 && waiting.lines.some((l) => /Ready for: 2 minutes 30 seconds/.test(l))
    && waiting.lines.some((l) => /Stands down in/.test(l)), waiting.lines.join(" | "));
  const stood = traumaWaitStatus(alert, 100 + 600 + TRAUMA_STANDDOWN_S + 1);
  check("after a long wait the team stands down and the bay is released",
    stood.state === "stoodDown" && stood.lines.some((l) => /stood down after 10 minutes ready/.test(l))
    && stood.lines.some((l) => /Trauma bay released/.test(l)) && stood.lines.every(noDash), stood.lines.join(" | "));
  const tr = createTransport({ map: SLICE_MAP });
  const called = tr.callTraumaAlert(100);
  check("a trauma alert can be called on scene", !!called && called.hospitalName === "Valley General Hospital" && tr.canCallTraumaAlert(200) === false);
  check("transport exposes the destination status while on scene", tr.traumaWait(200)?.state === "gathering" && tr.traumaWait(850)?.state === "waiting");
  check("a second alert is refused while the team is waiting", tr.callTraumaAlert(850) === null);
  check("after stand-down a fresh alert can be called", tr.canCallTraumaAlert(1500) && !!tr.callTraumaAlert(1500));
  tr.loadPatient(120); tr.depart(130);
  check("once the patient leaves the scene the on-scene wait status ends", tr.traumaWait(900) === null);
  const panel = readFileSync(new URL("../sim3d/call/callNotesPanel.js", import.meta.url), "utf8");
  const call = readFileSync(new URL("../sim3d/game/call3d.js", import.meta.url), "utf8");
  const radio = readFileSync(new URL("../dispatch/radio/callRadio.js", import.meta.url), "utf8");
  check("the destination panel shows the trauma wait and has a phone layout", /dataset\.callDestination/.test(panel) && /@media \(max-width:760px\)/.test(panel));
  check("the panel can appear on foot for the destination status", /!!show \|\| destOn/.test(panel));
  check("the call wires the wait status and the radio alert", /traumaWait = transport\?\.traumaWait/.test(call) && /traumaAlert: \{/.test(call) && /"Trauma alert"/.test(radio));
}

// ---- W329: monitor event log beside the notes ----
{
  const events = [
    { t: 10, kind: "attach", id: "monitor_ecg" },
    { t: 30, kind: "procedure", id: "splint" },
    { t: 65, kind: "dose", id: "naloxone_in", amount: 4 },
    { t: 70, kind: "procedure", id: "shock", energy: 200 },
    { t: 80, kind: "finding", what: "aed", text: "AED: no shock advised." },
    { t: 90, kind: "finding", what: "pupils", text: "Pupils equal." },
  ];
  const lines = monitorLogLines(events, { startHour: 14 });
  check("the log lists shock, drug and monitor events only", lines.length === 4
    && lines.some((l) => /Connected ECG electrodes/.test(l))
    && lines.some((l) => /Gave 4 mg naloxone/.test(l))
    && lines.some((l) => /Defibrillation 200 J/.test(l))
    && lines.some((l) => /AED: no shock advised/.test(l))
    && !lines.some((l) => /splint|Pupils/.test(l)), lines.join(" | "));
  check("the lines are in order, newest last, with shift time", lines[0].startsWith("14:00 ")
    && lines[1].startsWith("14:01 ") && lines.at(-1).startsWith("14:01 "), lines.join(" | "));
  check("no em dash in any monitor log line", lines.every(noDash));
  check("a push with a route reads plainly", monitorEventText({ kind: "dose", id: "epiIM", amount: 0.5, route: "IM" }) === "Gave 0.5 mg epinephrine IM.");

  const log = createMonitorLog();
  let got = log.see(10, { frame: { screen: { on: false }, alarms: [] } });
  check("a dark screen logs nothing", got.length === 0);
  got = log.see(11, { frame: { screen: { on: true, ecg: { live: false, hr: null }, spo2: { live: false }, nibp: { reading: null }, capno: null }, alarms: [] } });
  check("sensors that have not acquired show and log nothing", got.length === 0);
  const frame = (over = {}, alarms = []) => ({
    screen: { on: true, ecg: { live: true, hr: "80" }, spo2: { live: true, spo2: "96", pr: "80" }, nibp: { reading: null }, capno: null, ...over },
    alarms,
  });
  got = log.see(20, { frame: frame(), rhythm: "sinus" });
  check("the first visible readings are logged", got.some((e) => e.text === "HR 80") && got.some((e) => e.text === "SpO2 96%"), got.map((e) => e.text).join(" | "));
  check("the same screen again adds nothing", log.see(25, { frame: frame(), rhythm: "sinus" }).length === 0);
  got = log.see(30, { frame: frame({ ecg: { live: true, hr: "---" }, spo2: { live: true, spo2: "84", pr: "70" } },
    [{ type: "spo2Low", label: "SpO₂ LOW" }]), rhythm: "VF" });
  const texts = got.map((e) => e.text);
  check("a rhythm change, drop and alarm are logged once", texts.includes("ECG rhythm changed.")
    && texts.includes("SpO2 84% (down from 96%)") && texts.includes("HR --- (was 80)") && texts.includes("Alarm: SpO2 LOW"), texts.join(" | "));
  got = log.see(40, { frame: frame({ ecg: { live: true, hr: "---" }, spo2: { live: true, spo2: "84", pr: "70" },
    nibp: { reading: { sys: 120, dia: 80, map: 93, at: 40 } } }), rhythm: "VF" });
  check("a cuff reading is logged and a cleared alarm is marked", got.some((e) => e.text === "BP 120/80 (MAP 93)")
    && got.some((e) => e.text === "Alarm cleared: SpO2 LOW"), got.map((e) => e.text).join(" | "));
  check("nothing is logged when the monitor goes dark", log.see(50, { frame: { screen: { on: false } } }).length === 0);
  check("the recorded lines carry shift timestamps", /^14:00 HR 80$/.test(log.lines({ startHour: 14 })[0]), log.lines({ startHour: 14 })[0]);

  const pad = readFileSync(new URL("../sim3d/ui/jotPad.js", import.meta.url), "utf8");
  const call = readFileSync(new URL("../sim3d/game/call3d.js", import.meta.url), "utf8");
  check("the event log sits beside the notes and can add to them or copy", /px-jot-cols/.test(pad) && /dataset\.monitorLog/.test(pad)
    && /dataset\.monitorLogAdd/.test(pad) && /dataset\.monitorLogCopy/.test(pad) && /addToNotes/.test(pad));
  check("the pad has a compact phone layout", /@media \(max-width:760px\)/.test(pad) && /flex-direction:column/.test(pad));
  check("new entries scroll to the bottom", /logList\.scrollTop = logList\.scrollHeight/.test(pad));
  check("the call records only the monitor's visible changes", /monitorLog\.see\(clock\.simTime/.test(call)
    && /monitorLogLines\(callEvents, \{ startHour: CALL_HOUR \}\)/.test(call));
  check("no em dash in the new player-facing modules", noDash(readFileSync(new URL("../sim3d/call/monitorLog.js", import.meta.url), "utf8"))
    && noDash(readFileSync(new URL("../sim3d/call/traumaWait.js", import.meta.url), "utf8")) && noDash(pad));
}

console.log(`verifyRecheckTraumaLog: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
