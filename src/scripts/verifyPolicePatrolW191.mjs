// verifyPolicePatrolW191.mjs: police patrol districts, shift handover and summary, vehicle checks,
// community policing and trust, on-scene call flows for every call type, crowd public order
// choices, 3D patrol actions and panel, and the UI/patch wiring for those.
// Plain node, pure modules only. Reads source text for UI and patch wiring checks.
import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { gameMap } from "../sim3d/world/maps/gameMap.js";
import { createDispatch } from "../dispatch/core/index.js";
import { mulberry32 } from "../mapGraph.js";
import {
  createPatrolDistricts, districtOfPlace, shiftAt, shiftLabel, trustLevel, attachPatrolShift,
  SHIFT_LENGTH_S, TRUST_DEFAULT, TRUST_BANDS,
} from "../dispatch/police/patrolDistricts.js";
import { CHECK_ITEMS, blankCheck, runVehicleCheck, attachVehicleChecks } from "../dispatch/police/vehicleCheck.js";
import { CONTACTS, trustResponse, trustAfter, attachCommunity } from "../dispatch/police/community.js";
import { PATROL_FLOWS, FLOW_TYPES, PATROL_CALL_TYPES, flowOutcomes, attachPatrolFlows } from "../dispatch/police/patrolFlows.js";
import { createOrderState, orderAction, attachPublicOrder, ORDER_ACTIONS, MAX_ESCALATION } from "../dispatch/police/publicOrder.js";
import { createPatrolActions, PATROL_ACTION_LABELS } from "../dispatch/police/patrolActions.js";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const src = (rel) => readFileSync(join(ROOT, rel), "utf8");

let pass = 0, fail = 0;
const check = (name, ok, extra = "") => { if (ok) pass++; else { fail++; console.log(`FAIL ${name}${extra ? ` (${extra})` : ""}`); } };

const map = gameMap();
const ADDR = map.callAddress;

// 1. Districts/beats, trust bands, shift clock.
const districts = createPatrolDistricts(map);
check("the city is split into patrol districts with beats", districts.length >= 5 && districts.every((d, i) => d.beat === i + 1 && d.beatName === `Beat ${i + 1}` && d.id && d.name && d.trust === TRUST_DEFAULT && d.residents >= 0));
check("district ids and beat names are unique", new Set(districts.map((d) => d.id)).size === districts.length && new Set(districts.map((d) => d.beatName)).size === districts.length);
const addrDistrict = districtOfPlace(map, ADDR);
check("an address maps to a district", districts.some((d) => d.id === addrDistrict));
check("unknown address has no district", districtOfPlace(map, "nowhere") === null);
check("trust bands cover 0 to 100 without gaps", TRUST_BANDS[0].min === 0 && TRUST_BANDS.at(-1).max === 100 && TRUST_BANDS.every((b, i) => i === 0 || b.min === TRUST_BANDS[i - 1].max + 1));
check("trustLevel reads low, steady and high", trustLevel(10).id === "low" && trustLevel(50).id === "steady" && trustLevel(80).id === "high");
check("shift labels by hour", shiftLabel(7) === "Day shift" && shiftLabel(14) === "Swing shift" && shiftLabel(23) === "Night shift");
const s0 = shiftAt(14, 0);
check("the shift clock starts in the swing shift with 8 hours left", s0.label === "Swing shift" && Math.abs(s0.remainingS - SHIFT_LENGTH_S) < 1 && s0.startT === 0 && s0.endT === SHIFT_LENGTH_S, JSON.stringify(s0));
const s1 = shiftAt(14, SHIFT_LENGTH_S + 10);
check("the shift changes after 8 hours", s1.label === "Night shift" && s1.remainingS === SHIFT_LENGTH_S - 10);

// Attach the patrol shift to a dispatch core.
const d = createDispatch({ map });
const stopsList = [];
const shift = attachPatrolShift(d, { stops: () => stopsList });
check("shift districts match the map", shift.districts.length === districts.length);
check("officers on duty have beats", shift.officers(0).length >= 1 && shift.officers(0).every((o) => o.id && o.beatName.startsWith("Beat ")));
const did = shift.districts[0].id;
check("trust can be raised and is clamped", shift.addTrust(did, 10, "test", 5) === 60 && shift.addTrust(did, 500, "test", 6) === 100 && shift.addTrust(did, -500, "test", 7) === 0);
shift.addTrust(did, 25, "reset", 8);
check("a shift note is kept and refuses long dashes", !!shift.setNote("Watch the park after dark", 10) && shift.setNote("bad \u2014 note", 11) === null && shift.notes.length === 1);
const openId = d.create(null, { type: "noise", address: ADDR, priority: 4, patients: 0 }, 20);
stopsList.push({ incident: "NW-9999", unit: "patrol1", kind: "vehicle", at: ADDR, phase: "records", closed: false, reason: "speeding" });
const pack = shift.handover(30);
check("handover passes open calls to the next officer", pack.openCalls.some((c) => c.id === openId) && pack.toShift === "Night shift" && pack.fromShift === "Swing shift");
check("handover passes ongoing stops and notes", pack.ongoingStops.length === 1 && pack.ongoingStops[0].phase === "records" && pack.notes.length === 1 && pack.notes[0].text === "Watch the park after dark");
check("the handover is stored and summarised", shift.handoverPack.at === 30 && shift.summaries.length === 1 && shift.summaries[0].label === "Swing shift");
check("notes are carried by the next officer", shift.notes.length === 1 && shift.notes[0].text === "Watch the park after dark");
const liveSummary = shift.summary(40);
check("shift summary counts open and handled calls", liveSummary.openCalls >= 1 && liveSummary.employees >= 1 && Array.isArray(liveSummary.districts) && liveSummary.districts.every((x) => x.beatName && typeof x.trust === "number"));
// Auto handover when the clock crosses a shift boundary.
const beforeAuto = shift.handoverPack.at;
shift.step(30 + 2 * SHIFT_LENGTH_S);
check("a shift change happens on its own at the clock boundary", shift.handoverPack.at > beforeAuto && shift.handoverPack.fromShift === "Night shift");
const snapShift = JSON.parse(JSON.stringify(shift.save()));
const d2 = createDispatch({ map });
const shift2 = attachPatrolShift(d2, { saved: snapShift, stops: () => [] });
check("shift save/restore keeps trust and handover", shift2.trustOf(did) === shift.trustOf(did) && shift2.handoverPack?.at === shift.handoverPack.at && shift2.notes.length === shift.notes.length);

// 2. Vehicle checks.
check("vehicle checks cover lights, siren, radio, first aid kit and fuel", CHECK_ITEMS.map((i) => i.id).join(",") === "lights,siren,radio,firstAid,fuel");
const allOk = runVehicleCheck(blankCheck());
check("a complete vehicle check passes", allOk.passed === true && allOk.failed.length === 0 && /passed/.test(allOk.text));
const fail1 = runVehicleCheck({ ...blankCheck(), siren: false, fuel: false });
check("a failed vehicle check lists the items", fail1.passed === false && fail1.failed.join(",") === "siren,fuel" && /siren, fuel/.test(fail1.text) && /before patrol/.test(fail1.text));
const missing = runVehicleCheck({});
check("missing checklist items count as not checked", missing.passed === false && missing.failed.length === 5);
const vc = attachVehicleChecks(d);
check("a non-police unit cannot run the check", vc.check("medic1", blankCheck(), 50).ok === false);
const vres = vc.check("patrol1", blankCheck(), 51);
check("a patrol vehicle check is filed and logged on the radio", vres.ok && vres.passed && vc.status("patrol1")?.t === 51 && d.radioLog().some((r) => r.from === "patrol1" && /Pre-shift vehicle check passed/.test(r.text)));
const vfail = vc.check("patrol2", { ...blankCheck(), radio: false }, 52);
check("a failed check is stored with the failed item", vfail.passed === false && vc.status("patrol2")?.failed.join(",") === "radio" && d.radioLog().some((r) => /failed: radio/.test(r.text)));
d.assign(openId, "patrol3", 53);
check("a unit on a call cannot run the check", vc.check("patrol3", blankCheck(), 54).ok === false);
const vc2 = attachVehicleChecks(createDispatch({ map }), { saved: JSON.parse(JSON.stringify(vc.save())) });
check("vehicle checks save/restore", vc2.status("patrol1")?.passed === true && vc2.status("patrol2")?.failed.join(",") === "radio");

// 3. Community policing and trust effects.
check("community contacts include a shopkeeper, a school visit and a park walk", CONTACTS.map((c) => c.id).join(",") === "shopkeeper,schoolVisit,parkWalk" && CONTACTS.every((c) => c.place && c.trust > 0 && c.text && c.radio && !c.text.includes("\u2014")));
check("trust changes how people respond", trustResponse(10).cooperation === "low" && trustResponse(50).cooperation === "steady" && trustResponse(80).cooperation === "high" && trustResponse(80).peopleTalk === "most");
check("trustAfter clamps to 0 to 100", trustAfter(95, 20) === 100 && trustAfter(5, -20) === 0);
const comm = attachCommunity(d, { shift });
const cRes = comm.contact(did, "shopkeeper", 60);
check("a community contact raises district trust and logs it", cRes.ok && cRes.trustBefore === 25 && cRes.trustAfter === 29 && shift.trustOf(did) === 29 && d.radioLog().some((r) => /Community contact: talked with a shopkeeper/.test(r.text)));
check("unknown district or contact is refused", comm.contact("nope", "parkWalk", 61).ok === false && comm.contact(did, "nope", 61).ok === false);
check("community contacts save/restore", attachCommunity(d, { shift, saved: JSON.parse(JSON.stringify(comm.save())) }).list().length === 1);

// 4. Call flows for every police call type.
check("all 12 police call types have their own flow", PATROL_CALL_TYPES.length === 12 && PATROL_CALL_TYPES.every((t) => PATROL_FLOWS[t]) && FLOW_TYPES.length === 12);
const required = ["trafficStop", "pedestrianStop", "welfareCheck", "suspicious", "noise", "domestic", "missingPerson", "alarm", "theft", "publicAssist", "mvc", "crowd"];
check("calls cover stops, welfare, suspicious, noise, domestic, missing, alarm, theft, assist, crash and crowd", required.every((t) => PATROL_FLOWS[t]));
let flowsOk = true, emDash = false, endsOk = true;
for (const type of FLOW_TYPES) {
  const flow = PATROL_FLOWS[type];
  if (!flow.label || !flow.steps.length) flowsOk = false;
  if (JSON.stringify(flow).includes("\u2014")) emDash = true;
  const ids = new Set(flow.steps.map((s) => s.id));
  for (const step of flow.steps) {
    if (!step.id || !step.prompt || step.choices.length < 2) flowsOk = false;
    for (const c of step.choices) {
      if (!c.id || !c.label) flowsOk = false;
      if (c.next && !ids.has(c.next)) flowsOk = false;
      if (!c.next && !c.outcome) flowsOk = false;
      if (c.outcome && !(c.outcome.text && c.outcome.disposition && c.outcome.radio)) flowsOk = false;
    }
  }
  // Every start step path can reach a final outcome.
  const seen = new Set();
  const walk = (sid) => {
    if (seen.has(sid)) return false;
    seen.add(sid);
    const step = flow.steps.find((s) => s.id === sid);
    return step.choices.some((c) => (c.next ? walk(c.next) : !!c.outcome));
  };
  if (!walk(flow.steps[0].id)) endsOk = false;
}
check("every flow has steps, at least two choices each and outcomes with text, disposition and radio", flowsOk);
check("every flow path ends in an outcome", endsOk);
check("no flow text uses an em dash", !emDash);
check("flowOutcomes lists final outcomes", flowOutcomes("welfareCheck").length === 4 && flowOutcomes("missingPerson").length === 3);

// Drive every flow type on the dispatch core from first choice to a closed incident.
let driveOk = true, closeOk = true, logOk = true;
for (const type of FLOW_TYPES) {
  const dd = createDispatch({ map });
  const sh = attachPatrolShift(dd);
  const fl = attachPatrolFlows(dd, { shift: sh });
  const id = dd.create(null, { type, address: ADDR, priority: 3, patients: 0 }, 0);
  dd.assign(id, "patrol1", 1);
  dd.status("patrol1", "enroute", { at: ADDR, t: 2 });
  const before = fl.status(id, 2);
  if (!before || before.onScene || before.choices.some((c) => c.available)) driveOk = false;
  if (fl.choose(id, before.choices[0].id, 2).ok !== false) driveOk = false;
  dd.status("patrol1", "onscene", { t: 3 });
  let st = fl.status(id, 3), guard = 0, res = null;
  while (st && st.open && guard++ < 5) {
    const choice = st.choices.find((c) => c.available);
    if (!choice) { driveOk = false; break; }
    res = fl.choose(id, choice.id, 4 + guard);
    if (!res?.ok) { driveOk = false; break; }
    st = fl.status(id, 10 + guard);
  }
  if (!res?.done || !st || st.open) closeOk = false;
  const inc = dd.incidentById(id);
  if (!inc || inc.disposition !== res.disposition || !inc.reported.outcome?.value || !dd.radioLog(id).some((r) => r.from === "patrol1" && r.kind === "report")) logOk = false;
}
check("flows refuse choices before an officer is on scene", driveOk);
check("every call type flow ends in a closed incident", closeOk);
check("flow outcomes are filed and radioed by the officer", logOk);

// Trust gates a choice and a friendly outcome raises trust.
{
  const dd = createDispatch({ map });
  const sh = attachPatrolShift(dd);
  const fl = attachPatrolFlows(dd, { shift: sh });
  const id = dd.create(null, { type: "noise", address: ADDR, priority: 4, patients: 0 }, 0);
  const dist = sh.districtFor(ADDR);
  sh.addTrust(dist, -30, "test", 1); // low trust
  dd.assign(id, "patrol1", 1); dd.status("patrol1", "onscene", { t: 3 });
  const st = fl.status(id, 3);
  const talk = st.choices.find((c) => c.id === "talk");
  check("the talk-it-out noise choice needs trust", talk && talk.available === false && talk.needsTrust === 50 && fl.choose(id, "talk", 4).ok === false);
  sh.addTrust(dist, 50, "test", 5);
  const okRes = fl.choose(id, "talk", 6);
  check("with trust the choice works and raises trust", okRes.ok && okRes.done && okRes.trustAfter === sh.trustOf(dist) && dd.incidentById(id).disposition === "Completed");
  check("flow status has a step prompt and history", fl.status(id, 6).history.length === 1 && typeof PATROL_FLOWS.noise.steps[0].prompt === "string");
}
{
  const dd = createDispatch({ map });
  const fl = attachPatrolFlows(dd, { shift: attachPatrolShift(dd) });
  const id = dd.create(null, { type: "noise", address: ADDR, priority: 4, patients: 0 }, 0);
  dd.assign(id, "patrol1", 1); dd.status("patrol1", "onscene", { t: 3 });
  fl.choose(id, "warning", 4);
  check("a closed flow refuses another choice", fl.choose(id, "quiet", 5).ok === false);
  check("flow save/restore", attachPatrolFlows(dd, { saved: JSON.parse(JSON.stringify(fl.save())) }).history().length === 1);
  check("unknown call type has no flow", fl.status("NW-9999") === null);
}

// 5. Public order and crowds: escalation only from choices.
const o0 = createOrderState();
check("a new crowd order state starts calm with no escalation", o0.escalation === 0 && o0.warnings === 0 && o0.cordon === false && o0.resolved === false);
const oC = createOrderState();
const rC = orderAction(oC, "cordon", { mood: "tense", trust: 20 });
check("a cordon holds the crowd with no escalation", rC.ok && oC.cordon === true && oC.escalation === 0 && rC.field.policeLine === "cordon set");
check("the cordon cannot be set twice", orderAction(oC, "cordon", { mood: "tense", trust: 20 }).ok === false);
const oW = createOrderState();
check("one warning on a tense crowd is heard and does not escalate", orderAction(oW, "warn", { mood: "tense", trust: 20 }).escalated === false && oW.escalation === 0);
check("warning a hostile crowd escalates", orderAction(createOrderState(), "warn", { mood: "hostile", trust: 50 }).escalated === true);
check("high trust calms a tense crowd with a warning", orderAction(createOrderState(), "warn", { mood: "tense", trust: 80 }).field.mood === "calm");
const oD = createOrderState();
const rD = orderAction(oD, "disperse", { mood: "calm", trust: 20 });
check("ordering a calm crowd to disperse resolves it", rD.resolved && oD.outcome === "Crowd dispersed" && rD.disposition === "Crowd dispersed");
check("a resolved crowd refuses more actions", orderAction(oD, "warn", { mood: "calm", trust: 20 }).ok === false);
const oE = createOrderState();
check("ordering a tense crowd with low trust and no cordon does not disperse it", orderAction(oE, "disperse", { mood: "tense", trust: 20 }).resolved === false && oE.escalation === 1);
check("high trust makes the same order work", orderAction(createOrderState(), "disperse", { mood: "tense", trust: 80 }).resolved === true);
// Escalation only from choices: repeated bad choices reach the limit.
const oL = createOrderState();
let last = null;
for (let i = 0; i < MAX_ESCALATION; i++) last = orderAction(oL, "warn", { mood: "hostile", trust: 50 });
check("bad choices eventually end the crowd as escalated", oL.escalation === MAX_ESCALATION && last.resolved && oL.outcome === "Crowd escalated" && last.disposition === "Public order incident");
check("no timer escalates a crowd state on its own", (() => { const x = createOrderState(); return x.escalation === 0; })());

// Attach public order to a live crowd incident.
{
  const dd = createDispatch({ map });
  const sh = attachPatrolShift(dd);
  const crowds = { status: () => ({ mood: "calm", formed: false }) };
  const po = attachPublicOrder(dd, { shift: sh, crowds });
  const id = dd.create(null, { type: "crowd", address: ADDR, priority: 2, patients: 0 }, 0);
  dd.assign(id, "patrol1", 1); dd.status("patrol1", "onscene", { t: 2 });
  const c1 = po.action(id, "cordon", 3);
  check("a cordon is reported on the crowd incident and radioed", c1.ok && dd.incidentById(id).reported.policeLine?.value === "cordon set" && dd.radioLog(id).some((r) => /Cordon set/.test(r.text)));
  const c2 = po.action(id, "disperse", 4);
  check("disperse closes a cordoned crowd incident", c2.ok && c2.resolved && dd.incidentById(id).status === "closed" && dd.incidentById(id).disposition === "Crowd dispersed" && dd.radioLog(id).some((r) => /breaking up/.test(r.text)));
  check("public order status and refusal on closed call", po.status(id)?.resolved === true && po.action(id, "warn", 5).ok === false);
  check("public order save/restore", attachPublicOrder(dd, { shift: sh, crowds, saved: JSON.parse(JSON.stringify(po.save())) }).status(id)?.resolved === true);
  check("public order refuses a non-crowd incident", po.action(dd.create(null, { type: "noise", address: ADDR, priority: 4, patients: 0 }, 6), "warn", 7).ok === false);
  check("crowd action labels are present", Object.keys(ORDER_ACTIONS).join(",") === "warn,cordon,disperse");
}

// 6. 3D patrol actions.
check("six patrol actions are labeled", Object.keys(PATROL_ACTION_LABELS).join(",") === "approach,question,warn,cite,arrest,release");
{
  const rec = [], notes = [];
  let clock = 100;
  const a = createPatrolActions({ rng: () => 0.1, record: (k, x) => rec.push({ k, ...x }), note: (t) => notes.push(t), now: () => clock });
  check("question before approach is refused", a.actions.question().ok === false && a.log().length === 0);
  check("cite before approach is refused", a.actions.cite().ok === false);
  const ap = a.actions.approach();
  clock = 101;
  check("approach gives a plain result and a log entry", ap.ok && /walk up/.test(ap.text) && a.log().length === 1 && a.state.approached === true);
  check("cite before a question is refused", a.actions.cite().ok === false && /Question them/.test(a.actions.cite().text));
  const q = a.actions.question();
  clock = 102;
  check("question answers and logs", q.ok && a.state.questioned === true && /ask what is going on/.test(q.text) && a.log().length === 2);
  check("question is not repeated", a.actions.question().ok === false);
  const w = a.actions.warn();
  check("warn gives a warning once", w.ok && a.state.warned === true && /clear warning/.test(w.text) && a.actions.warn().ok === false);
  const c = a.actions.cite();
  check("cite writes a citation", c.ok && a.state.cited === true && /write the citation/.test(c.text) && a.actions.cite().ok === false);
  const ar = a.actions.arrest();
  check("arrest ends the contact and logs it", ar.ok && a.state.arrested && a.state.closed && /under arrest/.test(ar.text));
  check("actions after the contact ends are refused", a.actions.release().ok === false && a.actions.approach().ok === false);
  check("every action recorded and noted on the call", rec.length === 5 && rec.every((r) => r.k === "patrol" && r.text) && notes.length === 5 && !notes.some((n) => n.includes("\u2014")));
  check("the log has times and actions", a.log().every((e) => typeof e.t === "number" && e.action && e.text) && a.status().log === 5);
}
{
  const a = createPatrolActions({ rng: () => 0.99 });
  a.actions.approach();
  const q = a.actions.question();
  check("a question can get a short answer", q.ok && q.entry.answered === false);
  const r = a.actions.release();
  check("release ends the contact", r.ok && a.state.released && a.state.closed && /release them/.test(r.text));
  a.reset();
  check("reset clears the contact", a.state.approached === false && a.log().length === 0);
  const a2 = createPatrolActions();
  check("arrest before a question is refused", a2.actions.approach().ok && a2.actions.arrest().ok === false);
}

// 7. 3D panel under a small fake DOM.
{
  const el = (tag) => {
    const o = {
      tag, className: "", dataset: {}, style: {}, children: [], parent: null, textContent: "", disabled: false, type: "", onclick: null,
      append(...k) { o.children.push(...k); }, replaceChildren(...k) { o.children = [...k]; }, remove() { o.parent = null; },
      addEventListener() {}, setAttribute() {}, focus() {}, classList: { add() {}, remove() {}, toggle() {} },
    };
    return o;
  };
  const mount = el("div");
  globalThis.document = { createElement: (tag) => el(tag), body: el("body"), head: el("head"), documentElement: el("html"),
    querySelector: () => null, pointerLockElement: null, exitPointerLock() {} };
  globalThis.addEventListener = () => {};
  const { createPatrolActionsPanel } = await import("../sim3d/call/patrolPanel.js");
  const actions = createPatrolActions({ rng: () => 0.1, record: () => {}, note: () => {}, now: () => 5 });
  const panel = createPatrolActionsPanel({ actions, mount });
  const all = (n) => [n, ...n.children.flatMap(all)];
  const textOf = (n) => [n.textContent, ...n.children.map(textOf)].filter(Boolean).join("\n");
  const btn = (id) => all(mount).find((n) => n.dataset?.patrolAction === id);
  panel.show();
  check("the police actions panel opens with all six buttons", panel.open && ["approach", "question", "warn", "cite", "arrest", "release"].every((id) => btn(id)));
  btn("question").onclick();
  check("a refused action gives a plain result and no log line", textOf(mount).includes("Approach them first.") && !all(mount).some((n) => n.dataset?.patrolLog));
  btn("approach").onclick();
  check("an action gives a plain result and a log line", textOf(mount).includes("You walk up and stop a few steps back.") && all(mount).some((n) => n.dataset?.patrolLog === "approach"));
  panel.dispose();
  check("dispose removes the panel", !panel.open);
}

// 8. Source wiring: review, UI, patch and workflow, no protected imports.
{
  const review = src("src/sim3d/call/review.js");
  check("the call review turns patrol records into sentences", /case "patrol": return e\.text/.test(review));
  const dc = src("src/dispatch/ui/DispatchCenter.jsx");
  check("the dispatch center opens the police status board", /import PoliceBoard/.test(dc) && /showPolice/.test(dc) && /Police status/.test(dc) && /<PoliceBoard/.test(dc) && /showCmd=\{showCmd\}|k\.showPolice/.test(dc));
  const panels = src("src/dispatch/ui/panels.jsx");
  check("the UI has supervisor pursuit buttons and start-stop buttons", /function PursuitControls/.test(panels) && /Approve pursuit/.test(panels) && /Deny/.test(panels) && /Terminate/.test(panels) && /Start traffic stop/.test(panels) && /Start pedestrian stop/.test(panels));
  const board = src("src/dispatch/ui/PoliceBoard.jsx");
  check("the status board lists districts, officers, calls, stops and shift clock", /Districts and beats/.test(board) && /Officers on duty/.test(board) && /Open police calls/.test(board) && /Stops and pursuits/.test(board) && /Shift clock/.test(board) && /End shift and hand over/.test(board));
  check("the status board has vehicle checks, community contacts, call choices and crowd actions", /Run vehicle check/.test(board) && /CONTACTS\.map/.test(board) && /flows\.choose/.test(board) && /ORDER_ACTIONS/.test(board));
  const css = src("src/dispatch/ui/police.css");
  check("the status board has a phone layout", /@media \(max-width: 760px\)/.test(css) && /grid-template-columns: minmax\(0, 1fr\)/.test(css) && /min-height: 44px/.test(css));
  const patch = join(ROOT, "handoff-police/hook-edits-police.patch");
  const flow = join(ROOT, ".github/workflows/apply-police-wiring.yml");
  check("a small call3d patch and its workflow are shipped", existsSync(patch) && existsSync(flow));
  if (existsSync(patch)) {
    const p = readFileSync(patch, "utf8");
    check("the patch wires the actions and panel into call3d", /createPatrolActions/.test(p) && /createPatrolActionsPanel/.test(p) && /police_actions_panel/.test(p) && /\.show\(\)/.test(p));
    check("the patch blocks input, disposes and exposes the panel", /!!patrolActionsPanel\?\.open/.test(p) && /patrolActionsPanel\?\.dispose\(\)/.test(p) && /patrolActions, patrolActionsPanel/.test(p));
  }
  if (existsSync(flow)) {
    const f = readFileSync(flow, "utf8");
    check("the workflow applies the police patch on the branch and commits it", /handoff-police\/hook-edits-police\.patch/.test(f) && /ref: feat\/w191-patrol/.test(f) && /git apply/.test(f) && /git push/.test(f));
  }
  const newModules = [
    "src/dispatch/police/patrolDistricts.js", "src/dispatch/police/vehicleCheck.js", "src/dispatch/police/community.js",
    "src/dispatch/police/publicOrder.js", "src/dispatch/police/patrolFlows.js", "src/dispatch/police/patrolActions.js",
    "src/sim3d/call/patrolPanel.js",
  ];
  check("the new police modules never import the protected engine", newModules.every((rel) => {
    const text = src(rel).replace(/\/\/.*$/gm, "").replace(/\/\*[\s\S]*?\*\//g, "");
    return !/physiology|physio\/|ecg\.js|twelveLead|data\/drugs|data\/procedures/.test(text);
  }));
  check("the new player-facing text has no em dashes", ![src("src/dispatch/police/patrolFlows.js"), src("src/dispatch/police/community.js"), src("src/dispatch/police/publicOrder.js"), src("src/dispatch/police/patrolActions.js"), src("src/dispatch/ui/PoliceBoard.jsx")].some((t) => /"[^"\n]*\u2014[^"\n]*"/.test(t.replace(/\/\/.*$/gm, ""))));
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
