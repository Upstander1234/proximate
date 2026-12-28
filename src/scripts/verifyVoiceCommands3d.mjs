// verifyVoiceCommands3d.mjs: the 3D call's voice commands (sim3d/call/voiceCommands.js). Who a line
// is for, which job it names, and that your own command waits for "confirm" and obeys the ring.
// Run: node src/scripts/verifyVoiceCommands3d.mjs
import { createVoiceCommands, toPartner, isSelfCommand, answerTo, PENDING_S } from "../sim3d/call/voiceCommands.js";

let pass = 0, fail = 0;
const check = (name, ok) => { if (ok) pass++; else { fail++; console.log("FAIL", name); } };

check("name first", toPartner("Sam, check a sugar", "Sam") === "check a sugar");
check("name last", toPartner("get a pressure, Sam.", "Sam") === "get a pressure");
check("partner as a word", toPartner("Partner, cuff please", "Ama") === "cuff please");
check("name inside a word", toPartner("Samantha, can you hear me", "Sam") === null);
check("name in the middle", toPartner("do you have a partner at home", "Sam") === null);
check("a self command", isSelfCommand("give naloxone") && isSelfCommand("Okay, push narcan"));
check("talk to the patient", !isSelfCommand("do you have trouble breathing") && !isSelfCommand("give me your arm") && !isSelfCommand("what did you take"));
check("yes and no", answerTo("Confirm.") === "yes" && answerTo("no") === "no" && answerTo("no, tell me where it hurts") === null);

const notes = [], heard = [], ordered = [], ran = [];
let blocked = null, offering = false, bagging = false;
const actions = () => [
  { id: "med_meds", label: "Medications", children: () => [{ id: "narcan", label: "Naloxone 4 mg intranasal", run: () => ran.push("narcan") }] },
  { id: "med_breathing", label: "Breathing", children: () => [
    { id: "oxygen", label: "Oxygen", children: () => [{ id: "o2_nrb", label: "Non-rebreather mask", run: () => ran.push("nrb") }] },
    { id: "bvm", label: "Bag-valve-mask on her face", disabled: true, reason: "That is in the airway bag.", run: () => ran.push("bvm") },
  ] },
];
const v = createVoiceCommands({
  mount: null, note: (t) => notes.push(t), actions, blocked: () => blocked,
  partner: () => ({ name: "Sam", orderable: true, offering, hear: (t) => heard.push(t), order: (id) => ordered.push(id),
    say: (t) => heard.push(`say:${t}`), stopBagging: () => bagging }),
});
const order = (line) => { ordered.length = 0; heard.length = 0; v.heard(line); return ordered[0] ?? `hear:${heard[0]}`; };

check("cpr, which the talk rules lack", order("Sam, start compressions") === "cpr" && order("Sam, CPR") === "cpr");
check("the talk rules keep theirs", order("Sam, put the pulse ox on") === "hear:put the pulse ox on");
check("small talk is not a job", order("Sam, stay with him") === "hear:stay with him" && order("Sam, check on the neighbor") === "hear:check on the neighbor");
check("negated is not a job", order("Sam, don't start compressions") === "hear:don't start compressions");
check("questions are not jobs", order("Sam, are you doing compressions?") === "hear:are you doing compressions?");
bagging = true; check("stop bagging", order("Sam, stop bagging") === "hear:undefined");
bagging = false; check("stop with no bag", order("Sam, stop bagging") === "hear:stop bagging");

check("waits for confirm", v.heard("give naloxone") && ran.length === 0 && v.pending?.id === "narcan");
v.heard("confirm"); check("confirm runs it", ran[0] === "narcan" && !v.pending);
ran.length = 0; v.heard("give narcan"); v.heard("deny"); check("deny drops it", ran.length === 0 && !v.pending);
v.heard("give narcan"); v.tick(PENDING_S / 2); check("still waiting", v.pending?.id === "narcan"); v.tick(PENDING_S); v.heard("confirm"); check("lapses", ran.length === 0 && !v.pending);
v.heard("give narcan"); blocked = "Your hands are busy."; v.heard("yes"); check("busy at confirm", ran.length === 0 && !v.pending);
v.heard("give narcan"); check("busy when asked", !v.pending && notes.at(-1) === "Your hands are busy."); blocked = null;
v.heard("start a non-rebreather"); v.heard("yes"); check("a nested entry", ran[0] === "nrb");
notes.length = 0; check("a group asks which", v.heard("start oxygen") && !v.pending && notes[0] === "Oxygen: say which one.");
notes.length = 0; v.heard("start the bag valve mask on her face"); check("a greyed entry gives its reason", !v.pending && notes[0] === "That is in the airway bag.");

check("ordinary talk passes through", v.heard("what did you take tonight") === false);
check("push to talk leaves a bare yes alone", (offering = true, v.heard("yes") === false));
check("hands-free answers the partner's offer", v.heard("yes", { handsFree: true }) === true);
offering = false;

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
