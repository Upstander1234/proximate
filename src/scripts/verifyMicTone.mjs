// verifyMicTone.mjs: calm or shout on the microphone and in talk changes how the patient and
// family respond, and stays with them for the rest of the conversation (W072).
// node src/scripts/verifyMicTone.mjs
import { readFileSync } from "node:fs";
import { TONES, TONE_CHOICES, REACTIONS, toneFor, toneLabel, saidAs, createToneState } from "../sim3d/call/micTone.js";

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${ok ? "" : "  " + info}`); };
const src = (p) => readFileSync(new URL(p, import.meta.url), "utf8");

// ---- the choice ------------------------------------------------------------------------------
check("there are two ways to say it: calm and shout", TONE_CHOICES.length === 2 && TONE_CHOICES.map((c) => c.id).join(",") === "calm,shout");
check("the labels are short and plain", TONE_CHOICES.every((c) => c.label.length >= 4 && c.label.length <= 8));
check("calm and shout have different ways of speaking", TONES.calm.mannerName !== TONES.shout.mannerName
  && TONES.calm.manner.rate !== TONES.shout.manner.rate && TONES.calm.manner.rate < TONES.shout.manner.rate);
check("an unknown tone falls back to calm", toneFor("mutter") === TONES.calm && toneLabel("mutter") === "Calm");
check("the scene feed marks a shouted line and not a calm one", saidAs("shout", "Sit down.") === 'YOU (shouting): "Sit down."'
  && saidAs("calm", "Sit down.") === 'YOU: "Sit down."');

// ---- immediate reaction and manner for the rest of the conversation ---------------------------
{
  const t = createToneState();
  check("the conversation starts calm", t.tone === "calm");
  const calm = t.hear("patient");
  check("calm is spoken gently and gets no extra line", calm.tone === "calm" && calm.manner.rate < 1 && calm.reaction === null);
  check("a calm manner stays with that patient", t.manner("patient").rate === calm.manner.rate);
  check("shouting is refused as an unknown choice only when it is not calm or shout", t.choose("mutter") === false && t.tone === "calm");
  check("shout can be chosen", t.choose("shout") === true && t.tone === "shout");
  const shout = t.hear("patient");
  check("shouting gets the patient's own reaction right back", shout.tone === "shout" && shout.reaction === REACTIONS.patient.shout && !!shout.reaction);
  check("shouting gives a tenser manner and changes the patient's later lines", shout.manner.rate > calm.manner.rate
    && t.manner("patient").rate === shout.manner.rate);
  const familyShout = t.hear("bystander", "shout");
  check("the family reacts to shouting in their own words", familyShout.reaction === REACTIONS.bystander.shout && !!familyShout.reaction);
  check("the family keeps that manner too", t.manner("bystander").rate === TONES.shout.manner.rate);
  const back = t.hear("bystander", "calm");
  check("a calm line to the family changes their manner back", back.reaction === null && t.manner("bystander").rate === TONES.calm.manner.rate);
  t.reset();
  check("resetting starts a fresh conversation calm", t.tone === "calm" && Object.keys(t.manner("patient")).length === 0 && Object.keys(t.manner("bystander")).length === 0);
}
{
  const all = [...TONE_CHOICES.map((c) => c.label), saidAs("calm", "x"), saidAs("shout", "x"), ...Object.values(REACTIONS).flatMap((r) => Object.values(r).filter(Boolean))];
  check("no player-facing tone line uses an em dash", all.every((s) => !s.includes("\u2014")));
}

// ---- wiring: talk box, microphone, scene talk, patient/family voice ----------------------------
{
  const mod = src("../sim3d/call/micTone.js");
  const code = mod.replace(/\/\/.*$/gm, "");
  check("the tone rule is pure and writes no vitals", !/^\s*import\b/m.test(code) && !/\.vitals\s*=|_cons\s*=/.test(code));
  const box = src("../sim3d/ui/talkBox.js");
  check("the talk box offers the calm or shout choice", /TONE_CHOICES/.test(box) && /dataset\.tone/.test(box) && /aria-pressed/.test(box) && /onSay\(text, to, currentTone\)/.test(box));
  const ui = src("../sim3d/call/sceneUi.js");
  check("sceneUi takes the tone on both typed and spoken lines", /function ask\(text, \{ toBystander = false, tone = null \} = \{\}\)/.test(ui)
    && /toneState\.hear\(who, tone \?\? toneState\.tone\)/.test(ui));
  check("sceneUi records the tone and gives the reaction to the patient or family", /record\("tone", \{ who, tone: saidTone\.tone/.test(ui)
    && /const reaction = canReact && saidTone\.reaction/.test(ui) && /\.\.\.reaction/.test(ui));
  check("sceneUi gives the patient or family that manner for later lines", /talk\?\.setManner\?\.\(who, saidTone\.manner\)/.test(ui));
  const voice = src("../sim3d/call/talkVoice.js");
  check("talkVoice keeps a calm or shout manner per person and applies it to later replies", /toneManner = \{ patient: null, bystander: null \}/.test(voice)
    && /function setManner\(who, manner\)/.test(voice) && /\.\.\.\(tone \?\? \{\}\)/.test(voice));
  const call = src("../sim3d/game/call3d.js");
  check("the talk box passes the chosen tone to the scene", /createTalkBox\(\{ canvas, tone: micTone/.test(call)
    && /sceneUi\.ask\(text, \{ toBystander: to\.id === "bystander", tone \}\)/.test(call));
  check("the microphone has the same calm or shout choice and passes it on", /Listening - 1 calm, 2 shout/.test(call)
    && /e\.code === "Digit2"/.test(call) && /sceneUi\.ask\(text, \{ toBystander: to === "bystander", tone: micTone \}\)/.test(call));
}

console.log(`\n${pass} passed, ${fail} failed.`);
process.exit(fail ? 1 : 0);
