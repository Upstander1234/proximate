// verifyConversation.mjs: what a model is given, what of its answer is let through, and what happens
// when it fails. No model, browser or network needed.
import { buildFactSheet } from "../dialogue/conversation/factSheet.js";
import { buildPrompt, parseReply, guardReply } from "../dialogue/conversation/brain.js";
import { converse, wantsModel } from "../dialogue/conversation/converse.js";
import { createAiConfig, AI_KEY } from "../dialogue/conversation/aiConfig.js";
import { pickModel } from "../dialogue/localEngine.js";
import { spokenPart, chunks, voiceFor, lineKey } from "../dialogue/voice/lines.js";
import { interview } from "../sim3d/call/interview.js";
import { loadScenario, PLAYABLE } from "../sim3d/call/scenario3d.js";

let pass = 0, fail = 0;
const ok = (name, c, extra = "") => { if (c) pass++; else { fail++; console.log(`FAIL ${name} ${extra}`); } };
const vit = { _cons: "awake", rr: 16, spo2: 98 };

for (const key of PLAYABLE) {
  const sc = loadScenario(key);
  const sheet = buildFactSheet({ probes: sc.S.probes, state: {}, vitals: vit, name: sc.name, age: sc.age, sex: sc.sex, complaint: sc.staging.complaint });
  ok(`${key} has facts`, sheet.facts.length > 1);
  const { system } = buildPrompt(sheet, "Anything else?");
  ok(`${key} prompt keeps the impression out`, !sc.S.impression || !system.includes(String(sc.S.impression).slice(0, 30)));
}

const sheet = { facts: [{ id: "s1", vocab: "sample", text: "I take lisinopril for blood pressure." }, { id: "s2", vocab: "sample", text: "I ate 2 hours ago." }],
  name: "Ana Ruiz", age: 40, sex: "female", speaker: "patient", toBystander: false, manner: {} };
const g = (reply, q = "Tell me more?", facts = []) => guardReply(parseReply(JSON.stringify({ reply, facts })), sheet, q);
ok("a grounded answer passes", g("Just the lisinopril.", "Any medicines?", ["s1"]).ok);
ok("not knowing passes", g("I'm not sure, sorry.").ok);
ok("denying what was asked passes", g("No, not diabetic.", "Are you diabetic?").ok);
ok("an unscripted symptom is not ruled out", g("No.", "Is your arm tingling?").reply === "I'm not sure.");
ok("claiming what was asked fails", !g("Yes, I have diabetes.", "Are you diabetic?").ok);
ok("an invented allergy fails", !g("I'm allergic to penicillin.").ok);
ok("an invented number fails", !g("It started 45 minutes ago.").ok);
ok("a number from the facts passes", g("About 2 hours ago.", "When did you eat?", ["s2"]).ok);
ok("agreeing with nothing behind it fails", !g("Yeah, it does.", "Does your arm tingle?").ok);
ok("breaking character fails", !g("As an AI, I cannot feel pain.").ok);
ok("stage directions are dropped", g("*winces* It's hard to say.").reply === "It's hard to say.");
ok("only a sentence that was said is charted", g("Just the lisinopril, for blood pressure.", "Medicines?", ["s1", "s2"]).factIds.join() === "s1");
ok("junk fails", !guardReply(parseReply("sure thing!"), sheet, "hm").ok);
ok("reasoning is stripped", parseReply('<think>{"reply":"no"}</think>{"reply":"Okay.","facts":[]}')?.reply === "Okay.");

const sc = loadScenario("panicAttackHyperventilation");
const odd = interview({ patientName: sc.name }, vit, "Do you have a dog?", sc);
ok("an unscripted question is marked", odd.some((h) => h.unmatched));
const known = interview({ patientName: sc.name }, vit, "Do you have any allergies?", sc);
ok("a scripted one is not", !known.some((h) => h.unmatched));
ok("off never asks a model", !wantsModel(odd, { provider: "off" }));
ok("unscripted goes to the model", wantsModel(odd, { provider: "server", scope: "unmatched" }));
ok("scripted does not", !wantsModel(known, { provider: "server", scope: "unmatched" }));
ok("unless every answer is reworded", wantsModel(known, { provider: "server", scope: "all" }));
ok("an unresponsive patient is never voiced", !wantsModel(interview({}, { _cons: "unresponsive" }, "Hello?", sc), { provider: "server", scope: "all" }));

const cfg = { provider: "server", scope: "unmatched" };
let r = await converse("Do you have a dog?", odd, { sheet, config: cfg, ask: async () => '{"reply":"I don\'t know why you ask, no.","facts":[]}' });
ok("a model answer is used", r.source === "model" && r.heard[0].say.startsWith('PATIENT: "'), r.why);
r = await converse("Any medicines?", odd, { sheet, config: cfg, ask: async () => '{"reply":"My blood pressure pill, lisinopril.","facts":["s1","zz"]}' });
ok("the chart gets the scenario's sentence", r.heard.some((h) => h.find === sheet.facts[0].text) && r.heard.filter((h) => h.find).length === 1);
r = await converse("Do you have a dog?", odd, { sheet, config: cfg, ask: async () => { throw new Error("offline"); } });
ok("a failed model leaves the script", r.source === "script" && r.heard === odd && r.why === "offline");
r = await converse("Any allergies?", known, { sheet, config: { provider: "server", scope: "all" }, ask: async () => '{"reply":"Penicillin gives me a rash.","facts":[]}' });
ok("rewording may not add a fact", r.source === "script", r.why);

const store = { m: {}, getItem(k) { return this.m[k] ?? null; }, setItem(k, v) { this.m[k] = v; } };
const a = createAiConfig({ storage: store });
ok("models are off until chosen", a.get().provider === "off");
a.set("claudeKey", "sk-test");
ok("the key is kept under its own entry", Object.keys(store.m).join() === AI_KEY);
ok("wrong types are refused", !a.set("voiceVolume", "loud") && !a.set("nope", 1));

ok("a strong card gets the strong model", pickModel({ f16: true, maxBufferBytes: 2 ** 31, memoryGb: 8 }).includes("4B"));
ok("little memory gets the light one", pickModel({ f16: true, maxBufferBytes: 2 ** 31, memoryGb: 4 }).includes("1.7B"));
ok("data saver gets the light one", pickModel({ f16: true, maxBufferBytes: 2 ** 31, saveData: true }).includes("1.7B"));
ok("no 16-bit shaders gets a model that runs without", pickModel({ f16: false, maxBufferBytes: 2 ** 31 }).includes("q4f32"));

ok("quoted speech is spoken", spokenPart('PATIENT: "My chest hurts."') === "My chest hurts.");
ok("narration is not", spokenPart("Patient is unable to respond.") === null);
ok("short of breath breaks at commas", chunks("I can't, really, breathe.", { breathless: true }).length === 3);
const v = voiceFor("od", "patient", "female");
ok("one voice per person", v.voice === voiceFor("od", "patient", "female").voice && v.voice.startsWith(v.voice[0]) && /^[ab]f_/.test(v.voice));
ok("recordings are filed by voice and words", lineKey(v, "a") !== lineKey(v, "b") && lineKey(v, "a") === lineKey(v, "a"));

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
