// verifyRadioVolume.mjs: the radio in an earpiece or out loud, who hears it, and the call note.
//   node src/scripts/verifyRadioVolume.mjs
import { readFileSync } from "node:fs";
import { normalizeRadioMode, nextRadioMode, radioModeLabel, radioNote, radioReach, radioInRange,
  RADIO_SPEAKER_RANGE_M } from "../sim3d/call/radioMode.js";
import { createFamily } from "../sim3d/call/family.js";

let pass = 0, fail = 0;
const check = (name, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${name}${info ? "  " + info : ""}`); };
const src = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

check("the default radio is in an earpiece", normalizeRadioMode("junk") === "earpiece" && normalizeRadioMode(undefined) === "earpiece");
check("the setting flips between earpiece and out loud",
  nextRadioMode("earpiece") === "speaker" && nextRadioMode("speaker") === "earpiece");
check("the labels say which way it is", radioModeLabel("earpiece") === "Earpiece" && radioModeLabel("speaker") === "Out loud");
check("the call note records which way it was set",
  radioNote("earpiece") === "Radio: in an earpiece." && radioNote("speaker") === "Radio: out loud.");

const speaker = { x: 0, y: 0, z: 0 };
const near = { x: 2, y: 0.5, z: 1 };
const far = { x: 9, y: 0, z: 0 };
const upstairs = { x: 1, y: 3, z: 1 };
const crowd = [near, far, upstairs];
const quiet = radioReach({ mode: "earpiece", speaker, people: { patient: near, family: near, bystanders: crowd } });
check("with an earpiece nobody else hears the traffic", !quiet.patient && !quiet.family && quiet.bystanders === 0);
const loud = radioReach({ mode: "speaker", speaker, people: { patient: near, family: near, bystanders: crowd } });
check("out loud, the patient and family nearby hear it", loud.patient && loud.family);
check("out loud reaches nearby bystanders only, not far ones or another floor", loud.bystanders === 1);
check("range is the speaker's own reach",
  radioInRange(speaker, { x: RADIO_SPEAKER_RANGE_M - 0.1, y: 0, z: 0 }) && !radioInRange(speaker, { x: RADIO_SPEAKER_RANGE_M + 0.1, y: 0, z: 0 }));

const signs = { breathing: "normal", rate: "normal", awake: false, vomits: 0, cyanosis: "none", rr: 14 };
const a = createFamily({ label: "daughter", pr: { subj: "he", obj: "him", poss: "his" }, fears: ["dying"] });
const b = createFamily({ label: "daughter", pr: { subj: "he", obj: "him", poss: "his" }, fears: ["dying"] });
check("the family keeps what it heard", a.hearRadio("45F chest pressure, difficulty breathing", 2) && a.state.radio.heard === 1
  && /chest pressure/.test(a.state.radio.last) && a.state.radio.pending);
const said = a.update(signs, 3, { canHear: true });
check("hearing the radio makes them speak up", !!said.say && /radio/i.test(said.say) && !a.state.radio.pending);
for (let t = 4; t < 24; t++) { a.update(signs, t, { canHear: true }); b.update(signs, t, { canHear: true }); }
check("hearing the radio adds to their worry", a.panic > b.panic + 0.01, `${a.panic.toFixed(3)} vs ${b.panic.toFixed(3)}`);
check("silence on the radio leaves the family as they were", b.state.radio.heard === 0);

const call = src("sim3d/game/call3d.js");
check("the self ring changes the radio setting", /id: "radio_mode"/.test(call) && /toggleRadioMode\(\)/.test(call));
check("the call notes carry the radio setting and follow a change",
  /extraCallNotes\.push\(radioNote\(settings\.get\(\)\.radioMode\)\)/.test(call)
  && /extraCallNotes\[radioNoteAt\] = radioNote\(next\)/.test(call));
check("dispatch, medical control and the hospital reply reach nearby listeners", (call.match(/radioHeard\(line\)/g) ?? []).length >= 3);
check("the radio mode is kept in the 3D settings", /radioMode: \{ group: "audio"/.test(src("sim3d/ui/settings.js")));
check("the family and the patient have existing reactions to the traffic",
  /function hearRadio/.test(src("sim3d/call/family.js")) && /function hearRadio/.test(src("sim3d/call/sceneUi.js")));
check("the call review can name the radio line", /case "radioMode"/.test(src("sim3d/call/review.js")));

console.log(`${pass}/${pass + fail} passed`);
process.exit(fail ? 1 : 0);
