// Deterministic patient speech: question planning, compound questions, quick answers, fallback variety,
// local-model reply validation, and the app's use of all of it.
import { readFileSync } from "node:fs";
import {
  quickAnswer, planAnswer, splitQuestions, selectSentences, splitSentences,
} from "../dialogue/questionIntents.js";
import { validateReply } from "../dialogue/replyValidation.js";
import { TemplateProvider, LocalLLMProvider, WasmLLMProvider } from "../dialogue/dialogueProvider.js";
import { requestLocalUpgrade, pushDialogueMemory } from "../dialogue/dialogueManager.js";
import { rememberNpcLine } from "../dialogue/characterBrain.js";
import { answerHistory } from "../call/history.js";

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log("FAIL", m); } };
const emDash = (t) => String(t).includes("—");
const show = (q) => { const p = planAnswer(q); return [...p.quick, ...p.history.map((h) => h.vocab)].join(","); };
const SAMPLE = '"No allergies. Blood-pressure pill, a cholesterol pill, a baby aspirin. High blood pressure and cholesterol. Had breakfast. I was out shoveling when it started."';
const picked = (q, vocab = "sample", para = SAMPLE) => {
  const { parts } = splitSentences(para);
  return selectSentences(parts, q, vocab).map((i) => parts[i]).join(" | ");
};

// The problem questions plan the right thing.
for (const [q, want] of [
  ["What's your name?", "name"], ["Can you tell me your name?", "name"], ["What's your age?", "age"],
  ["Where does it hurt?", "opqrst"], ["Where exactly does it hurt?", "opqrst"], ["Where is it?", "opqrst"], ["Which part?", "opqrst"], ["Show me where", "opqrst"],
  ["Do you feel like you're going to throw up?", "nausea"], ["Are you sick to your stomach?", "nausea"],
  ["Do you smoke or use drugs?", "social"], ["Do you use drugs?", "social"],
  ["Have you ever had this before?", "prior"], ["Have you had this before?", "prior"], ["Has this happened before?", "prior"],
  ["Is aspirin okay?", "aspirin"], ["Can you take aspirin?", "aspirin"], ["Is it okay to give you aspirin?", "aspirin"],
  ["What is your pain on a scale of 0 to 10?", "opqrst"], ["How would you rate it?", "opqrst"],
  ["Any allergies?", "sample"], ["Are you allergic to anything?", "sample"], ["Are you allergic to aspirin?", "sample"],
  ["When did this come on?", "opqrst"], ["Does it move anywhere?", "opqrst"], ["What were you doing?", "sample"],
  ["What medications do you take?", "sample"], ["Any blood thinners?", "sample"], ["Blood pressure pills?", "sample"], ["Are you taking anything?", "sample"],
  ["Any heart problems?", "sample"], ["Any medical problems?", "sample"], ["Are you diabetic?", "sample"],
  ["Do you have a history of heart problems or blood thinners?", "sample"],
  ["Any medications and any allergies?", "sample"],
]) ok(show(q) === want, `${q} -> "${show(q)}", want "${want}"`);
for (const q of ["Nice weather today.", "Are you scared?", "Who is the president?", "Stay with me, okay?", ""]) ok(show(q) === "", `small talk "${q}" -> "${show(q)}"`);

// Compound questions cover both halves; single questions stay whole.
ok(splitQuestions("Any heart problems or blood thinners?").length === 2, "heart problems or blood thinners splits");
ok(splitQuestions("Any medications and any allergies?").length === 2, "medications and allergies splits");
ok(show("Where does it hurt and are you allergic to anything?") === "opqrst,sample", "across vocabularies");
ok(show("What's your name, and any allergies?") === "name,sample", "quick plus history");
ok(show("How old are you? When did it start?") === "age,opqrst", "two questions");
ok(show("Do you smoke; what medications do you take?") === "social,sample", "semicolon");
for (const q of ["Does it come and go?", "Is it better or worse?", "Any nausea and vomiting?", "When did you last eat or drink?", "Does it go to your back or your neck?"]) {
  ok(splitQuestions(q).length === 1, `not split: ${q} -> ${JSON.stringify(splitQuestions(q))}`);
}

// Sentence selection.
const both = picked("Any medications | any allergies");
ok(/No allergies/.test(both) && /Blood-pressure pill/.test(both), `both sentences: ${both}`);
ok(picked("Any allergies?") === "No allergies.", `only allergy: ${picked("Any allergies?")}`);
ok(/pill/.test(picked("Any blood thinners?")) && !/No allergies/.test(picked("Any blood thinners?")), "blood thinners gives medication sentence");

// Aspirin, social and prior answers with and without supporting text.
ok(quickAnswer("aspirin", { sample: SAMPLE }).includes("baby aspirin"), "aspirin sentence");
ok(quickAnswer("aspirin", { sample: '"No allergies. No meds."' }) === '"I\'m not allergic to anything, so I think so."', "aspirin NKDA");
ok(quickAnswer("aspirin", { sample: '"Peanuts. Allergic."' }) === '"I\'m not sure."', "aspirin unknown");
ok(quickAnswer("social", { sample: '"No allergies. I smoke a pack a day."' }) === '"I smoke a pack a day."', "social sentence");
ok(quickAnswer("social", { sample: SAMPLE }) === '"Nothing to add on that."', "social invents nothing");
ok(quickAnswer("prior", { sample: SAMPLE, opqrst: '"It hit me. Never had this before."' }) === '"Never had this before."', "prior from opqrst");
ok(quickAnswer("prior", { sample: SAMPLE, opqrst: '"It hit me while shoveling."' }) === '"Not that I can remember."', "prior unknown");

// Fallback variety with memory fed back the way the app does it.
const tp = new TemplateProvider();
const BUCKETS = {
  player_question: ["calm", "anxious", "irritable", "in pain", "frightened", "confused", "exhausted"],
  pain_unprompted: ["calm", "anxious", "irritable", "in pain", "exhausted"],
  anxious_unprompted: ["calm", "anxious", "irritable", "frightened"],
  deterioration_unprompted: ["calm", "anxious", "irritable", "frightened", "agitated", "confused"],
};
for (const [type, buckets] of Object.entries(BUCKETS)) for (const bucket of buckets) {
  let memory = [], brains = {}, last = null, repeats = 0;
  const seen = new Set();
  for (let i = 0; i < 40; i++) {
    const line = tp.generate({ type, speaker: "patient", bucket }, { patient: { sex: "male" }, recentEvents: memory.slice(-4), npcBrains: brains });
    if (line.text === last) repeats++;
    last = line.text; seen.add(last);
    memory = pushDialogueMemory(memory, last);
    brains = rememberNpcLine(brains, "patient", "patient", null, last);
  }
  ok(repeats === 0, `${type}/${bucket} repeated back to back ${repeats}`);
  ok(seen.size >= 5, `${type}/${bucket} only ${seen.size} distinct lines`);
  ok(![...seen].some(emDash), `${type}/${bucket} has an em dash`);
}
// Every line already used: still not the last one.
{
  const ev = { type: "crew_seizure_reaction", speaker: "crew", bucket: "calm" };
  const all = ["He's seizing!", "Whoa, he's seizing, hang on.", "Full body, right now. Watch the airway."];
  let bad = 0;
  for (let i = 0; i < 100; i++) {
    const last = all[i % 3];
    const mem = [...all.filter((x) => x !== last), last];
    if (tp.generate(ev, { patient: { sex: "male" }, recentEvents: mem, npcBrains: {} }).text === last) bad++;
  }
  ok(bad === 0, `exhausted bucket repeated the last line ${bad} times`);
}

// Reply validation.
const male = { sex: "male", eventType: "player_question", speaker: "patient" };
for (const t of [
  "Faintly I can barely hear one breath from my poor heart,' she whispered ... rushed into his room",
  "No thank-you!", "In Pain.", "What's up? I need an actual pill today!",
  "I'm fine with that; thanks! I'll keep working around the clock until my last breath.",
  "*clutches chest* It hurts.", 'I said "help me" to him.', "It hurts \"bad.", "I'm pregnant.", "I'm a woman.", "The patient is in pain.",
  "As an AI I cannot feel pain.", "It hurts. It really hurts. I hate it. Make it stop.",
]) ok(!validateReply(t, male).ok, `accepted bad reply: ${t}`);
for (const t of ["It's my chest, right here.", "I don't know, I can't think.", "My wife drove me.", "My husband says I'm stubborn.", "She drove me here."]) {
  ok(validateReply(t, male).ok, `rejected good reply: ${t} (${validateReply(t, male).reason})`);
}
ok(!validateReply("I'm a man.", { ...male, sex: "female" }).ok, "female saying man");
ok(validateReply("I'm pregnant.", { ...male, sex: "female" }).ok, "female may be pregnant");
const crew = { sex: "male", eventType: "crew_seizure_reaction", speaker: "crew" };
ok(validateReply("He's seizing!", crew).ok, "crew line");
ok(!validateReply("She's seizing!", crew).ok, "crew wrong sex");
ok(!validateReply('He said "go".', crew).ok, "crew narration");

// Both providers, and the background upgrade, through stubbed engines.
let reply = "";
LocalLLMProvider.prototype.isAvailable = () => true;
LocalLLMProvider.prototype._ensureEngine = async () => ({ chat: { completions: { create: async () => ({ choices: [{ message: { content: reply } }] }) } } });
WasmLLMProvider.prototype.isAvailable = () => true;
WasmLLMProvider.prototype._ensurePipeline = async () => async () => [{ generated_text: reply }];
const ctx = { patient: { sex: "male", personality: {}, consciousness: "awake", painLevel: 5 }, situation: {}, crew: [], recentEvents: [], bystander: { present: false }, npcBrains: {} };
const ev = { type: "player_question", speaker: "patient", text: "Where does it hurt?" };
for (const P of [LocalLLMProvider, WasmLLMProvider]) {
  reply = "No thank-you!";
  let err = null;
  try { await new P().generate(ev, ctx); } catch (e) { err = e; }
  ok(/reply rejected/.test(err?.message), `${P.name} rejects: ${err?.message}`);
  reply = "It's my chest, right here.";
  const r = await new P().generate(ev, ctx).catch((e) => ({ text: e.message }));
  ok(r.text === reply, `${P.name} returns good reply: ${r.text}`);
}
for (const [text, want] of [["No thank-you!", 0], ["It's my chest, right here.", 1]]) {
  reply = text;
  let calls = 0;
  await requestLocalUpgrade(ev, { patient: { sex: "male" }, localAiEnabled: true, t: 0, crew: [] }, { _cons: "awake", pain: 5 }, () => calls++);
  ok(calls === want, `upgrade of "${text}" resolved ${calls} times`);
}

// The app's own askPatientFreeText, run from its source with stubbed surroundings.
const app = readFileSync(new URL("../App.jsx", import.meta.url), "utf8");
ok(/import \{ answerHistory \} from "\.\/call\/history\.js"/.test(app), "App takes histories by the shared rule");
ok(!/const (SAMPLE_KEYWORDS|OPQRST_KEYWORDS|HISTORY_TOPICS|splitSentences)\b/.test(app), "App keeps no private copy");
const src = app.slice(app.indexOf("  const SEVERE_PAIN="), app.indexOf("  // F15: shared by every one"));
const ask = (text, probes, state = {}) => {
  let g = { patient: {}, patientName: "Ana", t: 0, log: [], ...state };
  const upgrades = [];
  const deps = {
    setG: (f) => { g = f(g); },
    physio: () => ({ _cons: "awake", pain: 8 }),
    apply: (s, r) => { s.log = [...s.log, { kind: r.kind, text: r.say }]; Object.assign(s, r.set); },
    scenOf: () => ({ patient: { age: 54 }, probes }),
    quickAnswer, planAnswer, selectSentences, splitSentences, answerHistory,
    requestLocalUpgrade: (evt) => { upgrades.push(evt); },
    generateDialogueSync: () => ({ speaker: "patient", text: "FALLBACK" }),
    dialogueLineFor: (_s, t) => ({ kind: "pt", text: t }),
    pushDialogueMemory, rememberNpcLine, npcId: () => "patient",
  };
  new Function(...Object.keys(deps), `${src}\nreturn askPatientFreeText;`)(...Object.values(deps))(text);
  return { said: g.log.slice(1).map((e) => e.text), g, upgrades };
};
const probes = {
  sample: () => ({ say: SAMPLE, kind: "pt" }),
  opqrst: () => ({ say: '"It started while shoveling. My chest hurts, right in the middle."', kind: "pt" }),
};
let r = ask("What's your name, and any allergies?", probes);
ok(r.said.length === 2 && /Ana/.test(r.said[0]) && r.said[1] === '"No allergies."', `name plus allergies: ${JSON.stringify(r.said)}`);
ok(r.g.idKnown === 1 && r.upgrades.length === 1, "name charted, one upgrade");
r = ask("Where does it hurt and are you allergic to anything?", probes);
ok(r.said.length === 2 && /chest hurts/.test(r.said[0]) && /No allergies/.test(r.said[1]), `two vocabularies: ${JSON.stringify(r.said)}`);
ok(r.upgrades.length === 0 && r.g.opqrstAsked && r.g.sampleAsked, "no upgrade for two vocabularies; both asked");
r = ask("Any nausea?", { ...probes, opqrst: () => ({ say: '"My chest hurts. I feel sick too."', kind: "pt" }) });
ok(r.said.length === 1 && /sick/.test(r.said[0]), `scripted nausea: ${JSON.stringify(r.said)}`);
r = ask("Nice weather today.", probes);
ok(r.said.join() === "FALLBACK" && r.upgrades.length === 1 && r.upgrades[0].type === "player_question", `fallback: ${JSON.stringify(r.said)}`);
r = ask("Any allergies?", probes, { askPending: true });
ok(r.g.log.length === 0, "askPending blocks");

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
