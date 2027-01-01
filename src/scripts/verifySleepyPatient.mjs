// verifySleepyPatient.mjs: sleepy patients wake by name or touch, fade again, can lose part of
// an answer and recover it, and the notes show the waking. Pure Node checks plus source wiring.
// Run: node src/scripts/verifySleepyPatient.mjs
import { readFileSync } from "node:fs";
import {
  WAKE_S, LOSS_CHANCE, WAKE_TEXT, FADE_TEXT, LOST_TEXT, RECOVERED_TEXT,
  isDrowsy, partialOf, createSleepyPatient,
} from "../sim3d/call/sleepyPatient.js";

let pass = 0, fail = 0;
const ok = (name, cond, extra = "") => { if (cond) pass++; else { fail++; console.log(`FAIL ${name}${extra ? "  " + extra : ""}`); } };
const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");

ok("only the existing drowsy state is sleepy", isDrowsy({ _cons: "drowsy" }) && !isDrowsy({ _cons: "awake" })
  && !isDrowsy({ _cons: "confused" }) && !isDrowsy({}));
ok("the drowsy patient cannot answer before being woken", createSleepyPatient().answer(1, 'PATIENT: "I feel dizzy."').status === "needWake");
{
  const s = createSleepyPatient({ rng: () => 0.9 });
  ok("waking by name opens a window and says so", s.wake(10, "name")?.note === WAKE_TEXT.name && s.awake(10) && s.awake(10 + WAKE_S - 0.01));
  ok("the window closes and they fade", s.fade(10 + WAKE_S + 0.1)?.note === FADE_TEXT && !s.awake(10 + WAKE_S + 0.2) && s.fadeCount === 1);
  ok("waking again works again", s.wake(30, "touch")?.note === WAKE_TEXT.touch && s.wakeCount === 2 && s.wokeBy === "touch");
  ok("an unknown wake kind is refused", s.wake(30, "shake") === null);
}
{
  let draw = 0;
  const s = createSleepyPatient({ rng: () => (draw++ === 0 ? 0 : 0.99), lossChance: LOSS_CHANCE });
  s.wake(0, "touch");
  const full = 'PATIENT: "It started after breakfast and got worse when I stood up."';
  const lost = s.answer(1, full);
  ok("an answer can be lost part way through", lost.status === "lost" && lost.note === LOST_TEXT && lost.partial.endsWith("...") && s.pending);
  ok("the lost answer is kept in full", s.pending.fullSay === full && s.lossCount === 1 && s.fadeCount === 0 && !s.awake(2));
  s.wake(12, "name");
  const back = s.answer(13, 'PATIENT: "Something else."');
  ok("waking again recovers the lost answer", back.status === "recovered" && back.say === full && back.note === RECOVERED_TEXT
    && s.recoverCount === 1 && s.pending === null);
  ok("a full answer comes through when not lost", s.answer(14, full).status === "answered");
  ok("partialOf keeps a short spoken start", partialOf(full) === "It started after..." && /^PATIENT: "Yes\."$/.test('PATIENT: "Yes."') && partialOf('PATIENT: "Yes."') === "Yes.");
}
{
  const ui = read("../sim3d/call/sceneUi.js");
  ok("sceneUi wakes by name and by touch, records it and shows it in notes",
    /id: "wake_name"/.test(ui) && /id: "wake_touch"/.test(ui) && /key: `wake_\$\{how\}`/.test(ui)
    && /record\("finding", \{ what: "response"/.test(ui) && /wakePatient\("name"\)/.test(ui) && /wakePatient\("touch"\)/.test(ui));
  ok("sceneUi gates a drowsy patient's question until woken and recovers a lost answer",
    /!toBystander && isDrowsy\(runtime\.vitals\)/.test(ui) && /sleepy\.answer\(/.test(ui)
    && /status === "lost"/.test(ui) && /status === "recovered"/.test(ui) && /sleepy\.fade\(/.test(ui));
  ok("the wake window is passed to the existing eye presentation, not physiology",
    /runtime\.rouse\?\.\(WAKE_S\)/.test(ui) && /function rouse\(holdS = 2\.5\)/.test(read("../sim3d/call/patientRuntime.js")));
  const code = read("../sim3d/call/sleepyPatient.js").replace(/\/\/.*$/gm, "");
  ok("sleepyPatient imports no physiology and writes no patient state",
    !/physiolog|from\s+["'][^"']*physio/i.test(code) && !/\._cons\s*=(?!=)/.test(code));
}
ok("all player text has no em dash", [WAKE_TEXT.name, WAKE_TEXT.touch, FADE_TEXT, LOST_TEXT, RECOVERED_TEXT].every((x) => !/[\u2013\u2014]/.test(x)));

console.log(`verifySleepyPatient: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
