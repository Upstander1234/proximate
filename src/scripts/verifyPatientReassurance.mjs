// verifyPatientReassurance.mjs: scared patient asks and reacts to the player's answer (W233).
// node src/scripts/verifyPatientReassurance.mjs
import { ASK_LINE, ANSWERS, ANSWER_CHOICES, isScared, createReassurance, FIRST_ASK_S, ASK_CHANCE }
  from "../sim3d/call/patientReassurance.js";
import { callMoments } from "../sim3d/call/review.js";
import { readFileSync } from "node:fs";

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${ok ? "" : "  " + info}`); };
const PR = { subj: "she", obj: "her", poss: "her", plural: false };

// ---- who gets asked ----------------------------------------------------------------------------
check("the question is the wishlist's own line", ASK_LINE === "Am I going to be okay?");
check("an awake calm patient is not scared", isScared({ signs: { awake: true, agitation: 0, sweat: 0, rate: "normal" }, patient: {} }) === false);
check("agitation makes a scared patient", isScared({ signs: { awake: true, agitation: 0.5, sweat: 0, rate: "normal" } }) === true);
check("sweating or fast breathing makes a scared patient", isScared({ signs: { awake: true, sweat: 0.5, rate: "normal" } }) === true
  && isScared({ signs: { awake: true, rate: "fast" } }) === true && isScared({ signs: { awake: true, breathing: "shallow" } }) === true);
check("withdrawal makes a scared patient", isScared({ signs: { awake: true, agitation: 0 }, patient: { opioidWithdrawal: 0.3 } }) === true);
check("an unconscious patient is not asked", isScared({ signs: { awake: false, agitation: 1, sweat: 1, rate: "fast" } }) === false);

// ---- timing, chance, and one question ----------------------------------------------------------
{
  const r = createReassurance({ rng: () => 0.1, firstAfterS: FIRST_ASK_S });
  const at = (now, extra = {}) => r.update({ now, atSide: true, awake: true, scared: true, quiet: true, ...extra });
  check("nothing before the wait", at(0) === null && at(FIRST_ASK_S - 0.1) === null);
  check("nothing away, asleep, calm or busy", at(1, { atSide: false }) === null && at(1, { awake: false }) === null
    && at(1, { scared: false }) === null && at(1, { quiet: false }) === null);
  check("the scared patient asks their question after the wait", at(FIRST_ASK_S) === ASK_LINE && r.asked === 1);
  check("the question is asked once, not over and over", at(FIRST_ASK_S + 100) === null && r.asked === 1);
}
{
  const r = createReassurance({ rng: () => 0.99, firstAfterS: FIRST_ASK_S, chance: ASK_CHANCE });
  r.update({ now: 0, atSide: true, awake: true, scared: true, quiet: true });
  check("a draw past the chance stays silent", r.update({ now: FIRST_ASK_S, atSide: true, awake: true, scared: true, quiet: true }) === null && r.asked === 0);
}

// ---- four short answers, each with its own reaction and manner ---------------------------------
check("there are four answers", ANSWER_CHOICES.length === 4 && ANSWER_CHOICES.map((c) => c.id).join(",") === "reassure,honest,silent,comfort");
check("each answer has a short plain label", ANSWER_CHOICES.every((c) => c.label.length > 3 && c.label.length < 24 && !c.label.includes("\u2014")));
{
  const r = createReassurance({ rng: () => 0 });
  r.update({ now: 0, atSide: true, awake: true, scared: true, quiet: true });
  r.update({ now: FIRST_ASK_S, atSide: true, awake: true, scared: true, quiet: true });
  const a = r.answer("reassure");
  check("answering returns what the player says and how the patient takes it", a.said === ANSWERS.reassure.say && a.reaction === ANSWERS.reassure.reaction && a.mannerName === "steady");
  check("the manner is kept for the rest of the call", r.manner.rate === ANSWERS.reassure.manner.rate && r.mannerName === "steady");
}
{
  const r = createReassurance();
  check("say nothing has no words to say", r.answer("silent").said === null && !!r.answer("silent").reaction);
  check("offer comfort has words and a warm slower manner", !!r.answer("comfort").said && r.answer("comfort").manner.slow === true && r.answer("comfort").manner.rate < 1);
  check("be honest is plain and not slow", r.answer("honest").manner.slow === undefined && r.answer("honest").manner.rate === 1);
  check("an unknown answer is refused", r.answer("shrug") === null);
}
{
  const all = [ASK_LINE, ...Object.values(ANSWERS).flatMap((a) => [a.label, a.say ?? "", a.reaction])];
  check("no player-facing line uses an em dash", all.every((s) => !s.includes("\u2014")));
  check("the answers are kind and short", all.every((s) => s.length < 60));
}

// ---- the review records what the player said ---------------------------------------------------
{
  const said = callMoments([{ t: 20, kind: "reassure", who: "patient", answer: "honest", said: ANSWERS.honest.say, reaction: ANSWERS.honest.reaction, manner: "level" }], { pr: PR }).map((m) => m.text);
  check("the review records the words the player said", said.some((x) => x.includes(ANSWERS.honest.say) && /asked if they would be okay/.test(x)), said.join(" | "));
  const silent = callMoments([{ t: 20, kind: "reassure", who: "patient", answer: "silent", said: null, reaction: ANSWERS.silent.reaction, manner: "quiet" }], { pr: PR }).map((m) => m.text);
  check("the review records saying nothing", silent.some((x) => /said nothing/.test(x)), silent.join(" | "));
  const old = callMoments([{ t: 20, kind: "reassure", who: "patient" }], { pr: PR }).map((m) => m.text);
  check("the earlier plain reassurance line still reads as before", old.some((x) => x === "You reassured the patient."), old.join(" | "));
}

// ---- wiring: prompt, speech manner for the rest of the call, no physiology ---------------------
{
  const src = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
  const mod = src("../sim3d/call/patientReassurance.js");
  const modCode = mod.replace(/\/\/.*$/gm, "");
  check("the rule module writes no vitals and imports no physiology", !/\.vitals\s*=|_cons\s*=/.test(modCode) && !/^\s*import\b/m.test(modCode));
  const ui = src("../sim3d/call/sceneUi.js");
  check("sceneUi asks only when the patient is awake on scene and quiet", /createReassurance/.test(ui) && /isScared\(\{ signs: runtime\.pres\?\.signs \?\? \{\}, patient: runtime\.patient \?\? \{\} \}\)/.test(ui)
    && /!runtime\.refusal\?\.refusing && !bag\.on && !talk\?\.open/.test(ui));
  check("sceneUi shows the prompt, records the answer and passes the manner on", /api\.onPatientAsk\?\.\(askedLine, ANSWER_CHOICES\)/.test(ui)
    && /record\("reassure", \{ who: "patient", answer: a\.id, said: a\.said/.test(ui) && /talk\?\.setPatientManner\?\.\(a\.manner\)/.test(ui));
  const voice = src("../sim3d/call/talkVoice.js");
  check("talkVoice keeps the patient's manner for every later line", /patientManner = null/.test(voice) && /\.\.\.\(patientManner \?\? \{\}\)/.test(voice) && /function setPatientManner/.test(voice));
  const speaker = src("../dialogue/voice/speaker.js");
  check("the speaker uses the explicit rate when a manner gives one", /manner\.rate \?\? \(manner\.slow \? 0\.82/.test(speaker));
  const call = src("../sim3d/game/call3d.js");
  check("call3d wires the answer prompt and pauses the game while it is open", /createPatientAnswerPrompt/.test(call) && /sceneUi\.answerPatient\(id\)/.test(call) && /!\!patientAnswerPrompt\?\.open/.test(call));
  const prompt = src("../sim3d/ui/patientAnswerPrompt.js");
  check("the prompt shows the patient's line and one button per answer", /patientPromptText/.test(prompt) && /dataset\.patientAnswer/.test(prompt) && /choices/.test(prompt));
  const review = src("../sim3d/call/review.js");
  check("review prints what the player said or that they said nothing", /e\.who === "patient" && e\.answer/.test(review) && /you said nothing/.test(review));
}

console.log(`\n${pass} passed, ${fail} failed.`);
process.exit(fail ? 1 : 0);
