// verifyPatientActions.mjs: W235 patient physical actions driven by existing state, plus the
// ring/monitor/mask wiring. Pure and source text only, no protected imports.
import { readFileSync } from "node:fs";
import { patientAlert, patientDrive, restlessPatient, possibleAction, createPatientActions, ACTION_TEXT, ACTION_LINE, PULL_AGITATION, STAND_AGITATION } from "../sim3d/call/patientActions.js";

let pass = 0, fail = 0;
const ok = (cond, what, detail = "") => { if (cond) pass++; else { fail++; console.log("FAIL", what, detail); } };
const noDash = (s) => !String(s).includes("\u2014");

const awake = { v: { _cons: "awake" }, signs: { awake: true, agitation: 0.2 }, pat: { agitation: 0.2 }, contacts: { maskOn: true, monitorLead: true }, onCot: false };
const asleep = { v: { _cons: "drowsy" }, signs: { awake: false, agitation: 0.9 }, pat: { agitation: 0.9 }, contacts: { maskOn: true, monitorLead: true }, onCot: false };
ok(patientAlert(awake) && !patientAlert(asleep), "alertness comes from existing state");
ok(patientDrive(asleep) === 0, "asleep patient does not act");
ok(!restlessPatient(awake) && possibleAction(awake) == null, "calm awake patient does not act");

const agitated = { ...awake, signs: { awake: true, agitation: PULL_AGITATION }, pat: { agitation: PULL_AGITATION } };
ok(restlessPatient(agitated) && possibleAction(agitated) === "pullMask", "agitated patient with mask reaches for it");
ok(possibleAction({ ...agitated, contacts: { maskOn: false, monitorLead: true } }) === "pullLead", "agitated patient with lead pulls at it");
const very = { ...agitated, signs: { awake: true, agitation: STAND_AGITATION }, pat: { agitation: STAND_AGITATION }, contacts: { maskOn: false, monitorLead: false }, onCot: true };
ok(possibleAction(very) === "leaveCot", "very agitated patient on cot tries to leave it");
ok(possibleAction({ ...very, onCot: false }) === "tryStand", "very agitated patient off cot tries to stand");
ok(patientDrive({ v: { _cons: "awake" }, signs: { awake: true, rate: "fast" }, pat: {}, contacts: {} }) > 0, "fast rate adds to drive");

// Mask pull completes if the player does nothing and is counted as unresolved.
{
  const a = createPatientActions();
  const ev = a.step(agitated, 10);
  ok(ev.length === 1 && ev[0].phase === "start" && ev[0].action === "pullMask", "mask pull starts");
  ok(a.active && a.episodes === 1 && a.unresolved === 0, "active episode counted");
  ok(a.step(agitated, 11).length === 0, "still under way before the window ends");
  const done = a.step(agitated, 10 + 5);
  ok(done.length === 1 && done[0].phase === "complete" && done[0].action === "pullMask", "mask pull completes");
  ok(a.unresolved === 1 && a.summary.unresolved === 1, "unanswered action is unresolved");
  ok(a.step(agitated, 20).length === 0, "cooldown holds after an action");
}
// Lead pull can be stopped by any of steady, reassure or restrain.
for (const kind of ["steady", "reassure", "restrain"]) {
  const a = createPatientActions();
  const info = { ...agitated, contacts: { maskOn: false, monitorLead: true }, onCot: false };
  a.step(info, 20);
  const r = a.respond(kind, 21);
  ok(r && r.prevented && r.action === "pullLead" && r.kind === kind, `${kind} stops the lead pull`);
  ok(a.unresolved === 0 && a.summary.responses[kind] === 1 && !a.active, `${kind} recorded as prevented`);
  ok(a.step(info, 22).length === 0, `${kind} keeps the patient quiet`);
  ok(a.step(info, 22 + 25).length >= 0, "later state is still readable");
}
ok(createPatientActions().respond("unknown") === null, "unknown response ignored");
ok(noDash(Object.values(ACTION_TEXT).join(" ")) && noDash(Object.values(ACTION_LINE).join(" ")), "patient action text has no em dash");

// Wiring in the call scene.
const callSrc = readFileSync(new URL("../sim3d/game/call3d.js", import.meta.url), "utf8");
const sceneSrc = readFileSync(new URL("../sim3d/call/sceneUi.js", import.meta.url), "utf8");
ok(/patientActions\.step/.test(callSrc) && /patientActions\??\.respond/.test(callSrc), "call steps and records patient actions");
ok(/Steady the patient/.test(callSrc) && /Reassure the patient/.test(callSrc) && /Restrain the patient/.test(callSrc), "patient ring has steady, reassure and restrain");
ok(/mask\?\.off\("patient"\)/.test(callSrc) && /by: "patient"/.test(callSrc), "patient can remove mask and lead");
ok(/monitor\.logic\.detach|L\.detach/.test(callSrc) && /The monitor loses that trace/.test(callSrc), "monitor reading loses the removed lead");
ok(/setPosture\?\.\("bedSit"\)/.test(callSrc) && /start to move away/.test(callSrc), "standing or leaving is shown on the body");
ok(/by === "patient"/.test(sceneSrc) && /off: \(by\) => maskOff\(by\)/.test(sceneSrc), "scene mask off reports the patient as the cause");

console.log(`verifyPatientActions: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
