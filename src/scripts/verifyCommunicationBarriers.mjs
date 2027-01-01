// verifyCommunicationBarriers.mjs: hearing impairment, language difference and a very confused
// state change how a question gets an answer, never the body. Pure Node checks for the barrier
// rules, the ways round them, the fact guard and the 3D call wiring. No physiology is imported.
// Run: node src/scripts/verifyCommunicationBarriers.mjs
import { readFileSync } from "node:fs";
import {
  COMMUNICATION_BARRIERS, INTERPRETER_WAIT_S, INTERPRETER_EXACT_CHANCE, COMMUNICATION_LINES,
  communicationPlan, methodsFor, createCommunication,
} from "../sim3d/call/communicationBarriers.js";
import { truthfulLine } from "../dialogue/dialogueFactGuard.js";

let pass = 0, fail = 0;
const ok = (name, cond, extra = "") => { if (cond) pass++; else { fail++; console.log(`FAIL ${name}${extra ? "  " + extra : ""}`); } };
const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const noDash = (s) => !/[\u2013\u2014]/.test(String(s ?? ""));
const noReading = (s) => !/\b\d+\b|mmhg|spo2|\bbp\b|diagnos|finding/i.test(String(s ?? ""));

// ---- barriers, methods and stock lines ----------------------------------------------------------
ok("the three barriers are hearing, language and confusion",
  Object.keys(COMMUNICATION_BARRIERS).sort().join(",") === "confusion,hearing,language");
ok("a hearing barrier offers facing and writing", methodsFor("hearing").map((m) => m.method).join(",") === "face,write");
ok("a language barrier offers a phone interpreter and, when someone is there, family",
  methodsFor("language", { hasOther: true }).map((m) => m.method).join(",") === "interpreter,family"
  && methodsFor("language", { hasOther: false }).map((m) => m.method).join(",") === "interpreter");
ok("a confused patient offers asking again", methodsFor("confusion").map((m) => m.method).join(",") === "again");
ok("a person with no barrier has no special methods", methodsFor(null).length === 0);
ok("every communication line is plain, has no dash and passes the fact guard",
  COMMUNICATION_LINES.every((line) => noDash(line) && noReading(line) && truthfulLine(line, {}).ok));

// ---- deterministic plan covers each barrier for either person -----------------------------------
const pA = communicationPlan({ key: "od", seed: 7, hasBystander: true });
ok("a plan is deterministic", JSON.stringify(pA) === JSON.stringify(communicationPlan({ key: "od", seed: 7, hasBystander: true })));
ok("no bystander plans no bystander barrier", communicationPlan({ key: "od", seed: 7, hasBystander: false }).bystander === null);
const seen = { patient: new Set(), bystander: new Set() };
for (let seed = 1; seed <= 400; seed++) {
  const p = communicationPlan({ key: "od", seed, hasBystander: true });
  if (p.patient) seen.patient.add(p.patient);
  if (p.bystander) seen.bystander.add(p.bystander);
}
ok("patient calls get hearing, language and confusion barriers across seeds",
  ["hearing", "language", "confusion"].every((b) => seen.patient.has(b)));
ok("bystander calls get hearing, language and confusion barriers across seeds",
  ["hearing", "language", "confusion"].every((b) => seen.bystander.has(b)));

// ---- hearing: face or write first ---------------------------------------------------------------
const hearing = createCommunication({ plan: { patient: "hearing" }, key: "h", now: () => 0 });
const hBlocked = hearing.gate("patient", { text: "What happened?", now: 0 });
ok("a deaf patient does not get the question until the player faces or writes",
  !hBlocked.allow && hBlocked.why === "hearing" && hBlocked.needs.includes("face") && hBlocked.needs.includes("write")
  && noDash(hBlocked.line));
ok("facing them lets the question through",
  hearing.prepare("patient", "face", { now: 0 }).ok && hearing.gate("patient", { text: "What happened?", now: 0 }).allow === true
  && hearing.gate("patient", { text: "What happened?", now: 0 }).via === "face");
const writing = createCommunication({ plan: { patient: "hearing" } });
writing.prepare("patient", "write", { now: 0 });
ok("writing the question lets it through", writing.gate("patient", { text: "Any allergies?", now: 0 }).via === "write");

// ---- language: interpreter takes time and may not be exact; family needs someone there ----------
const lang = createCommunication({ plan: { patient: "language" }, key: "lang", now: () => 0 });
const lBlocked = lang.gate("patient", { text: "What happened?", now: 0 });
ok("a language gap blocks the question before any interpreter is set up",
  !lBlocked.allow && lBlocked.why === "language" && lBlocked.needs.includes("interpreter"));
const prep = lang.prepare("patient", "interpreter", { now: 100 });
ok("the phone interpreter takes a short wait to connect",
  prep.ok && prep.delayS === INTERPRETER_WAIT_S && INTERPRETER_WAIT_S === 12);
const waiting = lang.gate("patient", { text: "What happened?", now: 100 + INTERPRETER_WAIT_S - 1 });
ok("a question while the interpreter line is ringing does not get through",
  !waiting.allow && waiting.why === "interpreter-wait" && noDash(waiting.line));
const ready = lang.gate("patient", { text: "What happened?", now: 100 + INTERPRETER_WAIT_S });
ok("once connected the interpreter relays the answer", ready.allow && ready.via === "interpreter" && ready.barrier === "language");
let inexact = 0, exact = 0, noteInexact = false, notesPlain = true;
for (let seed = 1; seed <= 100; seed++) {
  const c = createCommunication({ plan: { patient: "language" }, key: `lang-${seed}`, now: () => 0 });
  c.prepare("patient", "interpreter", { now: 0 });
  const g = c.gate("patient", { text: "What happened?", now: 20 });
  const note = c.noteFor("patient", g) ?? "";
  if (!g.exact) { inexact++; if (note.includes("may not be exact")) noteInexact = true; } else exact++;
  if (!(noDash(note) && truthfulLine(note, {}).ok && noReading(note))) notesPlain = false;
}
ok("the phone interpreter is exact sometimes and not always, with a plain note when inexact",
  exact > 0 && inexact > 0 && noteInexact && notesPlain && INTERPRETER_EXACT_CHANCE > 0 && INTERPRETER_EXACT_CHANCE < 1);
const noOther = createCommunication({ plan: { patient: "language" } });
const noFamily = noOther.prepare("patient", "family", { now: 0, hasOther: false });
ok("family interpretation is refused when nobody else is present",
  !noFamily.ok && !noOther.gate("patient", { text: "What is her name?", now: 0, hasOther: false }).allow);
const family = createCommunication({ plan: { patient: "language" } });
const famPrep = family.prepare("patient", "family", { now: 0, hasOther: true, otherLabel: "daughter" });
const famGate = family.gate("patient", { text: "What is her name?", now: 0, hasOther: true });
ok("a family member who is there interprets the answer",
  famPrep.ok && famGate.allow && famGate.via === "family" && (family.noteFor("patient", famGate, { otherLabel: "daughter" }) ?? "").includes("daughter"));

// ---- confusion: first answer does not line up, then ask again or ask somebody else -------------
const conf = createCommunication({ plan: { patient: "confusion" }, key: "c" });
const c1 = conf.gate("patient", { text: "What is your name?", now: 0, hasOther: true });
ok("a confused patient's first answer does not line up and says so",
  !c1.allow && c1.why === "confusion" && c1.notLinedUp && c1.spoken && noDash(c1.line) && truthfulLine(c1.line, {}).ok);
const c2 = conf.gate("patient", { text: "What is your name?", now: 1, hasOther: true });
ok("asking the same question again gets the answer", c2.allow && c2.via === "repeat");
const c3 = conf.gate("patient", { text: "Any allergies?", now: 2, hasOther: true });
ok("a new question gets a fresh chance to line up", !c3.allow);
const c4 = conf.gate("patient", { text: "Any allergies?", now: 3, hasOther: true });
ok("asking the new question again gets it", c4.allow && c4.via === "repeat");
const c5 = conf.gate("patient", { text: "Do you take medicines?", now: 4, hasOther: true });
ok("a confused answer still does not line up before a slower second ask", !c5.allow);
conf.prepare("patient", "again", { now: 5 });
const c6 = conf.gate("patient", { text: "Do you take medicines?", now: 6, hasOther: true });
ok("the slower second ask passes", c6.allow && c6.via === "again");
const both = createCommunication({ plan: { patient: "confusion", bystander: null }, key: "c" });
const pb = both.gate("bystander", { text: "What happened?", now: 0 });
ok("asking somebody else goes to them without the patient's barrier", pb.allow === true && pb.barrier === null);
ok("communication state stores only methods, timing and attempts, never a patient fact",
  !("vitals" in conf.state) && !("findings" in conf.state) && ["patient", "bystander"].every((w) =>
    !("patient" in conf.state[w]) && !("vitals" in conf.state[w]) && !("findings" in conf.state[w])));

// ---- wired into the call, fact guard still holds, no physiology --------------------------------
const scene = read("../sim3d/call/sceneUi.js"), call3d = read("../sim3d/game/call3d.js");
const module = read("../sim3d/call/communicationBarriers.js");
ok("the barrier check runs before ED drugs, orientation and the interview",
  /const commGate = comm\.gate\(/.test(scene)
  && scene.indexOf("const commGate = comm.gate(") < scene.indexOf("if (ED_DRUG.test(q)")
  && scene.indexOf("const commGate = comm.gate(") < scene.indexOf("interview(runtime.state"));
ok("a blocked question returns before history is marked heard and records the communication result",
  /if \(!commGate\.allow\) \{[\s\S]*?note\(esc\(line\)\);[\s\S]*?record\("communication"[\s\S]*?return heard;/.test(scene));
ok("the call offers communication methods on the ring for the patient and the bystander",
  call3d.includes("sceneUi.communicationActions(to.id, { hasOther })") && scene.includes("communicationActions:")
  && call3d.includes("seed: SEED") && scene.includes("communicationPlan({ key: runtime.scenario.key, seed"));
const commBlock = scene.slice(scene.indexOf("const commGate"), scene.indexOf("if (/allerg/i"));
ok("blocked narration stays plain and does not add findings",
  !/runtime\.(vitals|pres|patient|state)\s*[.\[][^;]*=[^=]/.test(commBlock) && !/findings?\.push|vitals\.[a-z_]+\s*=/.test(commBlock));
ok("the communication module imports no physiology and writes no patient state",
  !/from\s+["'][^"']*physio/i.test(module) && !/\.(vitals|findings|patient)\s*[.\[][^)]*=[^=]/.test(module));
ok("the existing fact guard is still used by the voice path and unchanged",
  /export function truthfulLine/.test(read("../dialogue/dialogueFactGuard.js"))
  && read("../sim3d/call/talkVoice.js").includes("truthfulLine(rawText, guardCtx)"));
const features = read("../../FEATURES.md"), wishlist = read("../../WISHLIST.md");
ok("FEATURES.md records communication barriers and WISHLIST.md drops its line",
  features.includes("verifyCommunicationBarriers")
  && !wishlist.includes("Communication barriers, hearing impairment, language differences and altered mental status should affect assessments and treatment. Includes an interpreter."));

console.log(`verifyCommunicationBarriers: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
