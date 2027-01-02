// verifyMonitorSelfTest.mjs: the monitor power-on self-test timeline, result and skip.
import { createMonitorSelfTest, SELF_TEST_S, SELF_TEST_STATES, SWEEP_END_S, TONES_END_S, RESULT_LABELS, TONE_CUES } from "../sim3d/equipment/monitorSelfTest.js";

let pass = 0, fail = 0;
const check = (name, ok, detail = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? "  " + detail : ""}`); };

{
  const test = createMonitorSelfTest({ fail: false });
  check("states run in order", SELF_TEST_STATES.join(",") === "idle,sweep,tones,result,done");
  check("the test is about five seconds", SELF_TEST_S === 5);
  const start = test.start(10);
  check("starts in the sweep state", start.active && start.phase === "sweep" && start.sweep === 0);
  const sweepHalf = test.update(10 + SWEEP_END_S / 2);
  check("the screen sweep advances", sweepHalf.phase === "sweep" && sweepHalf.sweep > 0.4 && sweepHalf.sweep < 0.6);
  const tones = test.update(10 + SWEEP_END_S + 0.1);
  check("tones follow the sweep", tones.phase === "tones" && tones.tone === 0 && TONE_CUES.length === 4);
  const toneMid = test.update(10 + SWEEP_END_S + (TONES_END_S - SWEEP_END_S) * 0.6);
  check("the tone cues step through", toneMid.phase === "tones" && toneMid.tone > 0);
  const result = test.update(10 + TONES_END_S + 0.1);
  check("the pass result line appears", result.phase === "result" && result.passed === true && result.label === RESULT_LABELS.pass);
  const done = test.update(10 + SELF_TEST_S);
  check("the test finishes at five seconds", !done.active && done.phase === "done" && done.elapsed === SELF_TEST_S && !done.skipped);
}

{
  const test = createMonitorSelfTest({ fail: true });
  test.start(0);
  const result = test.update(TONES_END_S + 0.1);
  check("a forced failure shows the fail line", result.passed === false && result.result === "fail" && result.label === RESULT_LABELS.fail);
  const done = test.update(SELF_TEST_S);
  check("a failed self-test still finishes", !done.active && done.phase === "done" && done.label === RESULT_LABELS.fail);
  check("no em dashes in result labels", !Object.values(RESULT_LABELS).some((x) => x.includes("\u2014")));
}

{
  const test = createMonitorSelfTest({ rng: () => 0.99, failChance: 0.02 });
  test.start(0);
  const result = test.update(TONES_END_S + 0.1);
  check("a good roll passes", result.passed === true && result.label === RESULT_LABELS.pass);
}

{
  const test = createMonitorSelfTest({ fail: true });
  test.start(20);
  const during = test.update(20 + SWEEP_END_S / 2);
  check("skip is offered while the test runs", during.active && during.phase === "sweep");
  const skipped = test.skip(20 + SWEEP_END_S / 2);
  check("skip ends the test early", !skipped.active && skipped.phase === "done" && skipped.skipped && skipped.elapsed === SWEEP_END_S / 2);
  const after = test.update(30);
  check("a skipped test stays done", after.phase === "done" && after.skipped && after.elapsed === SWEEP_END_S / 2);
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
