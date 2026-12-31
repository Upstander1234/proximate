// verifyInjuryRepeat.mjs: an awake patient with a head injury asks their own question again.
// node src/scripts/verifyInjuryRepeat.mjs
import { createInjuryRepeat, hasHeadInjury, REPEAT_LINE, FIRST_ASK_S, ASK_EVERY_S, MAX_ASKS }
  from "../sim3d/call/injuryRepeat.js";
import { readFileSync } from "node:fs";

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${ok ? "" : "  " + info}`); };

const injured = { brainInjury: 0.4 };
const at = (r, now, extra = {}) => r.update({ now, atSide: true, awake: true, patient: injured, quiet: true, ...extra });

// ---- state gate ---------------------------------------------------------------------------------
const r = createInjuryRepeat();
check("nothing is said before the first wait", at(r, 0) === null && at(r, FIRST_ASK_S - 0.1) === null);
const normal = createInjuryRepeat();
normal.update({ now: 0, atSide: true, awake: true, patient: { brainInjury: 0 }, quiet: true });
check("a normal patient asks nothing", hasHeadInjury({ brainInjury: 0 }) === false && normal.update({ now: FIRST_ASK_S, atSide: true, awake: true, patient: { brainInjury: 0 }, quiet: true }) === null);
check("the head-injured patient asks their own line", at(r, FIRST_ASK_S) === REPEAT_LINE && r.asked === 1);
check("the next ask waits", at(r, FIRST_ASK_S + 1) === null && at(r, FIRST_ASK_S + ASK_EVERY_S - 0.1) === null);
check("then asks the same question again", at(r, FIRST_ASK_S + ASK_EVERY_S) === REPEAT_LINE && r.asked === 2);
check("asks are capped", (() => { const x = createInjuryRepeat({ maxAsks: 2 }); x.update({ now: 0, atSide: true, awake: true, patient: injured, quiet: true });
  const first = x.update({ now: FIRST_ASK_S, atSide: true, awake: true, patient: injured, quiet: true });
  const second = x.update({ now: FIRST_ASK_S + ASK_EVERY_S, atSide: true, awake: true, patient: injured, quiet: true });
  const third = x.update({ now: FIRST_ASK_S + 2 * ASK_EVERY_S, atSide: true, awake: true, patient: injured, quiet: true });
  return first === REPEAT_LINE && second === REPEAT_LINE && third === null && x.asked === 2; })());

const asleep = createInjuryRepeat();
check("a drowsy or unconscious patient does not ask", (() => { asleep.update({ now: 0, atSide: true, awake: false, patient: injured, quiet: true });
  return asleep.update({ now: FIRST_ASK_S + ASK_EVERY_S, atSide: true, awake: false, patient: injured, quiet: true }) === null; })());
const away = createInjuryRepeat();
check("nothing is asked away from the patient side", at(away, 0, { atSide: false }) === null && at(away, 100, { atSide: false }) === null);
const busy = createInjuryRepeat();
check("nothing is asked while the patient is busy or not quiet", at(busy, 0, { quiet: false }) === null && at(busy, 100, { quiet: false }) === null);
const quiet = createInjuryRepeat();
quiet.update({ now: 0, atSide: true, awake: true, patient: injured, quiet: true });
check("refusing or masking stops the repeat", quiet.update({ now: 100, atSide: true, awake: true, patient: injured, quiet: false }) === null && quiet.asked === 0);
check("the line has no em dash", !REPEAT_LINE.includes("\u2014"));
check("it repeats the patient's own question, not the caller's dispatch lines", /what happened\? where am i\?/i.test(REPEAT_LINE) && !/\b(caller|dispatch|911)\b/i.test(REPEAT_LINE));

// ---- nothing clinical is touched ----------------------------------------------------------------
{
  const src = readFileSync(new URL("../sim3d/call/injuryRepeat.js", import.meta.url), "utf8").replace(/\/\/.*$/gm, "");
  check("the rule reads brainInjury and writes no vitals", /patient\?\.brainInjury/.test(src) && !/\.vitals\s*=|_cons\s*=/.test(src));
  const ui = readFileSync(new URL("../sim3d/call/sceneUi.js", import.meta.url), "utf8");
  check("sceneUi asks only when the patient is awake and at the side", /runtime\.vitals\._cons === "awake"/.test(ui) && /runtime\.state\.onSceneAt != null/.test(ui));
  check("sceneUi speaks it as the patient's line", /if \(repeated\) speak\(`PATIENT: "\$\{repeated\}"`\)/.test(ui));
  check("the patient stays quiet while refusing, bagging or talking", /!runtime\.refusal\?\.refusing && !bag\.on && !talk\?\.open/.test(ui));
  // No physiology file is opened or edited by this check.
  check("no physiology source is imported by the new module", !/physio|physiology|ecg|drugs|procedures/i.test(src));
}

console.log(`\n${pass} passed, ${fail} failed.`);
process.exit(fail ? 1 : 0);
