// verifyHalfAsleep.mjs: late-night door answer, slower speech and sleepy greeting lines.
// Node only, no Babylon. Run: node src/scripts/verifyHalfAsleep.mjs
import { readFileSync } from "node:fs";
import { isLateNightHour, doorAnswerDelayS, nightDoorGreeting, nightTalkManner, NIGHT_GREETINGS, NIGHT_START_HOUR, NIGHT_END_HOUR }
  from "../sim3d/call/nightDoor.js";
import { createFamily } from "../sim3d/call/family.js";

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${ok ? "" : "  " + info}`); };

// ---- clock --------------------------------------------------------------------------------------
for (const h of [22, 22.5, 23, 0, 2, 5.99]) check(`${h}:00 is late night`, isLateNightHour(h) === true);
for (const h of [6, 9, 12, 18, 21.99]) check(`${h}:00 is daytime`, isLateNightHour(h) === false);
check("night hours are 22:00 through 06:00", NIGHT_START_HOUR === 22 && NIGHT_END_HOUR === 6);
check("a negative hour wraps the same way", isLateNightHour(-1) === true && isLateNightHour(-12) === false);

// ---- slower to answer ---------------------------------------------------------------------------
check("daytime answer is immediate", doorAnswerDelayS(12, () => 0.5) === 0);
check("night answer waits at least five seconds", doorAnswerDelayS(1, () => 0) === 5);
check("night answer varies but stays bounded", (() => {
  const lo = doorAnswerDelayS(1, () => 0), mid = doorAnswerDelayS(1, () => 0.5), hi = doorAnswerDelayS(1, () => 0.999);
  return lo === 5 && mid > lo && hi < 9 && hi > mid;
})());

// ---- asleep greeting ----------------------------------------------------------------------------
check("no sleepy greeting in the daytime", nightDoorGreeting(12) === null);
check("every night greeting says they were asleep", NIGHT_GREETINGS.length >= 2 && NIGHT_GREETINGS.every((l) => /asleep|sleeping|woke up/i.test(l)));
check("no night greeting uses an em dash", NIGHT_GREETINGS.every((l) => !l.includes("\u2014")));
check("night greeting is repeatable for a seed", nightDoorGreeting(1, 4) === nightDoorGreeting(1, 4));
check("different seeds can choose different lines", new Set(NIGHT_GREETINGS.map((_, i) => nightDoorGreeting(1, i))).size > 1);
check("sleepy manner is slower and drowsy", nightTalkManner(1).drowsy === true && nightTalkManner(1).slow === true && Object.keys(nightTalkManner(12)).length === 0);

// ---- sleepy greeting replaces the ordinary recap when it is time ---------------------------------
{
  const signs = { breathing: "some", rate: "normal", cyanosis: null, awake: false, vomits: 0 };
  const f = createFamily({ label: "friend", pr: { subj: "he", obj: "him", poss: "his" } });
  for (let t = 0; t <= 20; t += 1) f.update(signs, t, { canHear: false });
  const sleepy = f.recap({ greeting: nightDoorGreeting(1, 1) });
  check("the sleepy greeting is the first line even with nothing changed", /asleep|sleeping|woke up/i.test(sleepy ?? ""), String(sleepy));
  check("the greeting is spoken once", f.recap() === null);
}

// ---- wiring -------------------------------------------------------------------------------------
{
  const runtime = readFileSync(new URL("../sim3d/call/patientRuntime.js", import.meta.url), "utf8");
  const family = readFileSync(new URL("../sim3d/call/family.js", import.meta.url), "utf8");
  const talk = readFileSync(new URL("../sim3d/call/talkVoice.js", import.meta.url), "utf8");
  const speaker = readFileSync(new URL("../dialogue/voice/speaker.js", import.meta.url), "utf8");
  const call = readFileSync(new URL("../sim3d/game/call3d.js", import.meta.url), "utf8");
  check("the runtime waits at the door before answering", /const answerNow = answering && near && waited >= doorAnswerDelayS\(hour/.test(runtime) && /canHear: near && !\(late && !doorAnswered\)/.test(runtime));
  check("the runtime passes the sleepy greeting to the first recap", /family\.recap\(answering \? \{ greeting: nightDoorGreeting\(hour/.test(runtime));
  check("family recap accepts a greeting without patient state", /function recap\(\{ greeting = null \} = \{\}\)/.test(family) && /greeting \?\?/.test(family));
  check("the bystander voice uses the sleepy manner", /nightTalkManner\(hour\)/.test(talk) && /manner\.slow \? 0\.82/.test(speaker));
  check("the call passes the call hour to the runtime and voice", /createPatientRuntime\(sc, \{[^\n]*hour: CALL_HOUR/.test(call) && /createTalkVoice\(\{[^\n]*hour: CALL_HOUR/.test(call));
  check("the greeting strings have no em dash", NIGHT_GREETINGS.every((l) => !l.includes("\u2014")));
}

console.log(`\n${pass} passed, ${fail} failed.`);
process.exit(fail ? 1 : 0);
