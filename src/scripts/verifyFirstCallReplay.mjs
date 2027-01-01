// verifyFirstCallReplay.mjs: the first call, from the dispatch phone line through the incident,
// en route transport, radio patch, handoff, chart and chart audit, using the game's own pure
// code paths. Prints a plain list of every problem it finds.
//   node src/scripts/verifyFirstCallReplay.mjs
import { gameMap } from "../sim3d/world/maps/gameMap.js";
import { createDispatch } from "../dispatch/core/index.js";
import { drawCall } from "../dispatch/generate/calls.js";
import { incidentTypeOf } from "../dispatch/generate/callTypes.js";
import { mulberry32 } from "../mapGraph.js";
import { SCEN } from "../data/scenarios.js";
import { planDeskCall3d, deskOutcomePatch } from "../dispatch/deskCall3d.js";
import { createTransport, buildHandoff, buildDebrief } from "../sim3d/call/transport.js";
import { reviewCareReport, reviewLines, chartScore } from "../sim3d/call/careReport.js";
import { blankFields, reviewFields, withFields, firstContact } from "../sim3d/call/reportFields.js";
import { clockHM } from "../sim3d/call/callClock.js";

const START_HOUR = 10;
const problems = [];
const problem = (stage, what) => problems.push(`${stage}: ${what}`);
const noDash = (s) => !/[\u2013\u2014]/.test(String(s ?? ""));
const section = (name, fn) => { try { return fn(); } catch (e) { problem(name, e.message || String(e)); return null; } };

const map = gameMap();
const dispatch = createDispatch({ map });
const call = drawCall(map, mulberry32(1), { hour: START_HOUR, weather: "clear" });
if (!call?.scen || !SCEN[call.scen]) problem("dispatch", `first call has no scenario (${call?.scen})`);

// 1. Phone line, caller report, incident and unit assignment.
const cid = section("dispatch", () => {
  const c = dispatch.ring({ at: call.at, address: call.address, type: call.nature, scen: call.scen, caller: { name: "First Caller", phone: "555-0100" } }, { t: 1 });
  dispatch.answer(c, 4);
  dispatch.heard(c, { address: call.at, complaint: SCEN[call.scen]?.dispatch?.[0] ?? "Chest pressure" }, 12);
  return c;
});
const id = section("incident", () => {
  const made = dispatch.create(cid, { type: incidentTypeOf(call.scen, call.nature), priority: 2 }, 20);
  const inc = dispatch.incidentById(made);
  if (!inc) throw new Error("incident was not created");
  if (!inc.address) throw new Error("incident has no address");
  return made;
});
const incident = id ? dispatch.incidentById(id) : null;
let unitId = null;
section("dispatch", () => {
  const rec = dispatch.recommend(incident.id);
  const need = rec.needs.find((n) => n.need === "als") ?? rec.needs[0];
  if (!need?.options?.length) throw new Error("no unit offered for the first call");
  unitId = need.options[0].unit;
  if (!dispatch.assign(incident.id, unitId, 25)) throw new Error(`assign refused for ${unitId}`);
  if (!dispatch.send(incident.id, 30)) throw new Error("send refused for the first call");
  const trip = dispatch.drive(unitId, incident.address);
  if (!trip || !(trip.etaS > 0) || !(trip.distM > 0)) throw new Error("no drive route or ETA for the first call");
  if (!Number.isFinite(trip.etaS)) throw new Error("ETA is not a number");
  const u = dispatch.unit(unitId);
  if (!u || u.incident !== incident.id) throw new Error("unit is not attached to the incident after sending");
});

// 2. Desk-to-3D plan and scenario data.
const plan = section("desk plan", () => {
  const p = planDeskCall3d(incident, { scen: call.scen, hour: START_HOUR });
  if (p.scen !== call.scen) throw new Error(`desk plan picked ${p.scen}, call is ${call.scen}`);
  if (!p.address) throw new Error("desk plan has no address");
  if (!SCEN[p.scen]) throw new Error(`desk plan scenario ${p.scen} is not in SCEN`);
  return p;
});
const scen = plan ? SCEN[plan.scen] : SCEN[call.scen];
if (!scen?.dispatch?.length) problem("scenario", "scenario has no dispatcher opening line");
if (!scen?.patient || scen.patient.age == null) problem("scenario", "scenario has no patient age");

const complaint = plan?.complaint || scen?.dispatch?.[0] || "Chest pressure";
const dispatchLine = String(scen?.dispatch?.[0] ?? "").toLowerCase();
const sex = /female|woman|\bshe\b|\bher\b/.test(dispatchLine) || /^she$/i.test(String(scen?.pronouns ?? "")) ? "female" : "male";
const age = scen?.patient?.age ?? 45;

// 3. Transport from the scene to the bay, radio patch, handoff and clearing.
const log = [];
let clock = 300;
const transport = createTransport({ map, hospitalId: map.hospitalId, log, now: () => clock, startHour: START_HOUR });
let hospital = transport.hospital;
const events = [
  { t: 300, kind: "finding", what: "scene: on scene", text: "On scene at the walk-up." },
  { t: 305, kind: "finding", what: "patient contact", text: "Patient awake, speaking in full sentences." },
];
const observed = {
  HR: { value: "88", at: 305 },
  RR: { value: "16", at: 305 },
  "SpO\u2082": { value: "96%", at: 305 },
  "BP (R)": { value: "120/80", at: 305 },
};

function makeReport() {
  const o = {};
  for (const [k, v] of Object.entries(observed)) o[k] = { ...v, ageSec: 0, stale: false };
  return buildHandoff({ observed: o, doses: [], findings: events.filter((e) => e.kind === "finding"),
    hospital, age, sex, chiefComplaint: complaint });
}

section("transport", () => {
  if (transport.state.phase !== "scene") throw new Error(`transport starts in ${transport.state.phase}`);
  if (!transport.loadPatient(300)) throw new Error("loadPatient refused");
  if (transport.state.phase !== "loading") throw new Error(`phase after loadPatient is ${transport.state.phase}`);
  if (!transport.depart(360)) throw new Error("depart refused");
  if (transport.state.phase !== "transporting") throw new Error(`phase after depart is ${transport.state.phase}`);
  const patch = `${age} year old ${sex === "female" ? "female" : "male"} with ${complaint.toLowerCase()}. HR 88, RR 16, SpO2 96 percent, BP 120 over 80.`;
  if (!transport.radioIn(400, patch)) throw new Error("radioIn refused a plain patch");
  transport.update(1, 500, { x: transport.hospital.bay.x, y: transport.hospital.bay.y, vx: 0, vy: 0 });
  clock = 500;
  if (transport.state.phase === "diverted") {
    const alt = transport.state.alternatives?.[0];
    if (!alt) throw new Error(`hospital diverted the first call and offered no alternative: ${transport.state.refusal?.reason ?? "no reason"}`);
    if (!transport.divertTo(alt.id, 505)) throw new Error("divertTo refused an offered alternative");
    transport.update(1, 560, { x: transport.hospital.bay.x, y: transport.hospital.bay.y, vx: 0, vy: 0 });
    clock = 560;
    if (transport.state.phase === "diverted") throw new Error("diverted hospital also refused the patient");
  }
  if (transport.state.phase !== "atHospital") throw new Error(`transport did not reach the bay (phase ${transport.state.phase})`);
  hospital = transport.hospital;
  transport.patientToBed(610);
  const report = makeReport();
  if (!transport.giveHandoff(620, report.text)) throw new Error("giveHandoff refused at the bay");
  if (transport.state.phase !== "handoff") throw new Error(`phase after handoff is ${transport.state.phase}`);
  if (!transport.clear(700)) throw new Error("clear refused after handoff");
  if (transport.state.phase !== "cleared") throw new Error(`phase after clear is ${transport.state.phase}`);
});

// 4. Handoff and debrief text.
const report = makeReport();
section("handoff", () => {
  if (!report.text.includes(`${age} year old`)) throw new Error("handoff does not state age and sex");
  if (!report.text.includes("Vitals:")) throw new Error("handoff has no vitals block");
  for (const v of ["88", "16", "96%", "120/80"]) if (!report.text.includes(v)) throw new Error(`handoff is missing measured value ${v}`);
  if (!report.text.includes(hospital?.name ?? "")) throw new Error("handoff does not name the receiving hospital");
  if (!noDash(report.text)) throw new Error("handoff contains an em dash or en dash");
  if (/\bundefined\b|\bNaN\b/.test(report.text)) throw new Error("handoff contains undefined or NaN");
  const debrief = buildDebrief({ events, times: transport.times(), handoff: report, pr: { Subj: "Patient" } });
  if (!debrief.text.includes("Handoff given.")) throw new Error("debrief does not record the handoff");
  if (!noDash(debrief.text)) throw new Error("debrief contains an em dash or en dash");
  if (/\bundefined\b|\bNaN\b/.test(debrief.text)) throw new Error("debrief contains undefined or NaN");
});

// 5. Write and audit the finished chart.
const narrative = `${age} year old ${sex} with ${complaint.replace(/\.\s*$/, "").toLowerCase()}.\n`
  + `HR 88, RR 16, SpO2 96%, BP 120/80.\n`
  + `Transported to ${hospital?.name ?? "the hospital"} without change, handoff given to the receiving nurse.`;
const record = {
  age, sex, complaint, observed,
  treatments: [], findings: events.filter((e) => e.kind === "finding"),
  hospital: hospital?.name ?? "", refusal: null, handoff: true,
};
section("chart", () => {
  if (!hospital?.name) throw new Error("no hospital name for the chart disposition");
  const read = reviewCareReport(narrative, record);
  const contact = firstContact(events);
  if (contact == null) throw new Error("no first contact time on the call record");
  const fields = { ...blankFields(), contact: clockHM(START_HOUR, contact), crew: "Alex", signature: "Alex", received: true };
  const truth = { contact, partner: "Alex", transported: true, startHour: START_HOUR };
  const faults = reviewFields(fields, truth);
  const audit = withFields(read, faults);
  if (!audit.filed) throw new Error("chart audit says nothing was written");
  for (const line of reviewLines(audit)) {
    if (line !== "The chart matches the record.") problem("chart audit", line);
  }
  if (chartScore(audit) !== 100) problem("chart audit", `score is ${chartScore(audit)}, expected 100`);
  const outcome = deskOutcomePatch({ title: "First call", correct: true, died: false, handoff: true,
    destination: hospital.name, impression: "Chest pain" });
  if (outcome.close !== "Completed") problem("desk outcome", `close is ${JSON.stringify(outcome.close)}, expected "Completed"`);
  if (!outcome.note || /without a clean finish|undefined/.test(outcome.note)) problem("desk outcome", `note is ${JSON.stringify(outcome.note)}`);
});

console.log(`First call replay (seed 1, hour ${START_HOUR}): ${call?.scen ?? "?"} / ${call?.at ?? "?"} -> ${hospital?.name ?? "no hospital"}`);
if (!problems.length) console.log("Problems: none");
else {
  console.log(`Problems (${problems.length}):`);
  for (const p of problems) console.log(`- ${p}`);
}
process.exit(problems.length ? 1 : 0);
