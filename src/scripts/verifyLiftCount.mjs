// verifyLiftCount.mjs: W315. A spoken count before every lift and move, a partner who waits for
// it, and a wobble (not a fail) when the load moves without one. Pure rules plus source wiring.
import { createLiftCount, PHRASES, WINDOW_S } from "../sim3d/call/liftCount.js";
import { readFileSync } from "node:fs";

let pass = 0, fail = 0;
const check = (name, ok, detail = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? "  " + detail : ""}`); };
const callSrc = readFileSync(new URL("../sim3d/game/call3d.js", import.meta.url), "utf8");

{
  const notes = [], events = [];
  let t = 100;
  const lc = createLiftCount({ now: () => t, note: (x) => notes.push(x), record: (k, x) => events.push({ k, ...x }), partnerName: "Sam" });
  check("the two spoken counts exist", PHRASES.lift.label === "Ready, set, lift" && /On three/.test(PHRASES.three.label));
  check("an action asks for the count and the partner waits", lc.request("cot") && !lc.isArmed("cot") && notes.some((n) => /Waiting on your count/.test(n)));
  const r = lc.speak("lift", "cot");
  check("saying ready, set, lift arms the move", r.ok && r.phrase === "Ready, set, lift" && lc.isArmed("cot"));
  check("the count is shown in the call log", notes.some((n) => /You say: "Ready, set, liftProtocol/.test(n)) || notes.some((n) => /Ready, set, lift/.test(n)));
  check("and recorded", events.some((e) => e.k === "liftCount" && e.state === "spoken" && e.id === "cot"));
  t += WINDOW_S + 1;
  check("the count does not last forever", !lc.isArmed("cot"));
  const before = lc.wobbles;
  const line = lc.wobble("cot");
  check("moving without a count wobbles, not fails", /wobbles/.test(line) && lc.wobbles === before + 1 && !lc.isArmed("cot"));
  check("the wobble asks for the count again", lc.pending === "cot" && notes.some((n) => /Waiting on your count/.test(n))
    && events.some((e) => e.k === "liftCount" && e.state === "wobble"));
  const onThree = lc.speak("three", "chair");
  check("on three is the other count", onThree.ok && /On three/.test(onThree.phrase) && lc.consume("chair"));
  check("a lift hands over only once", !lc.consume("chair"));
  lc.speak("lift", "lift");
  check("the lift count arms lift specifically", lc.isArmed("lift") && !lc.isArmed("cot"));
}
{
  check("the stair chair carry is gated by the spoken count", /function beginChairCarry\(\)[\s\S]*?isArmed\("chair"/.test(callSrc) && /beginChairCarry/.test(callSrc));
  check("the cot roll and patient lift are gated too", /isArmed\("cot"/.test(callSrc) && /consume\("lift"/.test(callSrc)
    && /liftCount\.wobble\("cot"/.test(callSrc) && /liftCount\.wobble\("chair"/.test(callSrc));
  check("the partner waits for the count before taking the other end", /W315: the partner waits/.test(callSrc)
    && /!liftCount\.isArmed\("cot"[\s\S]{0,80}return null/.test(callSrc) && /Waiting on your count/.test(callSrc));
  const lcSrc = readFileSync(new URL("../sim3d/call/liftCount.js", import.meta.url), "utf8");
  check("the count is on the self ring and in the call log", /lift_count_lift/.test(callSrc) && /lift_count_three/.test(callSrc)
    && /createLiftCount/.test(callSrc) && /kind: "liftCount"|record\("liftCount"/.test(lcSrc) && /callEvents\.push/.test(callSrc));
  check("no em dashes in the new count lines", !Object.values(PHRASES).some((p) => p.label.includes("\u2014")));
}
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
