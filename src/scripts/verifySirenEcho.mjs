// verifySirenEcho.mjs: the siren echo rule (src/sim3d/audio/sirenEcho.js).
//   node src/scripts/verifySirenEcho.mjs
import { sirenEchoPlan, SIREN_ECHO } from "../sim3d/audio/sirenEcho.js";

let pass = 0, fail = 0;
const check = (name, ok, detail = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${name}${ok ? "" : "  " + detail}`); };

const at = { x: 0, z: 0 };
const nearTall = { x: 10, z: 0, height: 28 };
const nearLow = { x: 8, z: 0, height: 4 };
const farTall = { x: 90, z: 0, height: 40 };

// No buildings near: silent, no taps, dry siren not doubled.
{
  const plan = sirenEchoPlan(at, []);
  check("no buildings means no echo taps", plan.taps.length === 0, JSON.stringify(plan));
  check("no buildings means no echo gain", plan.wet === 0, `wet=${plan.wet}`);
  const far = sirenEchoPlan(at, [farTall]);
  check("a distant tall building means no echo", far.taps.length === 0 && far.wet === 0);
  const low = sirenEchoPlan(at, [nearLow]);
  check("a low nearby building means no echo", low.taps.length === 0 && low.wet === 0);
  check("a short building does not count as tall", SIREN_ECHO.minHeightM >= 6);
}

// A tall close building makes one delayed, quieter, filtered copy.
{
  const plan = sirenEchoPlan(at, [nearTall]);
  check("a tall close building makes one echo tap", plan.taps.length === 1, JSON.stringify(plan));
  const tap = plan.taps[0];
  check("the echo is delayed", tap.delay >= 0.1 && tap.delay <= 0.5, `delay=${tap.delay}`);
  check("the echo is quieter than the dry siren", tap.gain > 0 && tap.gain < 1, `gain=${tap.gain}`);
  check("the echo is low-passed", tap.cutoff > 200 && tap.cutoff < 2000, `cutoff=${tap.cutoff}`);
  check("the echo never doubles the dry siren", plan.wet < 1, `wet=${plan.wet}`);
}

// Tall and close gives more echo than short or far.
{
  const close = sirenEchoPlan(at, [{ x: 6, z: 0, height: 35 }]);
  const far = sirenEchoPlan(at, [{ x: 30, z: 0, height: 35 }]);
  const low = sirenEchoPlan(at, [{ x: 6, z: 0, height: 12 }]);
  check("taller and closer makes a stronger echo", close.score > far.score && close.score > low.score);
  check("taller and closer makes a longer echo", close.taps[0].delay > far.taps[0].delay && close.taps[0].delay > low.taps[0].delay);
  check("taller and closer makes a louder echo", close.taps[0].gain > far.taps[0].gain && close.taps[0].gain > low.taps[0].gain);
  check("taller and closer makes a darker echo", close.taps[0].cutoff < far.taps[0].cutoff);
}

// Very tall and very close gives two copies, the second quieter and later.
{
  const plan = sirenEchoPlan(at, [{ x: 2, z: 0, height: 45 }]);
  check("very tall and close makes two echo taps", plan.taps.length === 2, JSON.stringify(plan));
  const [a, b] = plan.taps;
  check("the second echo is later", b.delay > a.delay);
  check("the second echo is quieter", b.gain < a.gain && b.gain > 0);
  check("the second echo is darker", b.cutoff < a.cutoff);
}

// World building records (pos {x, y}, height, footprint) work as input too.
{
  const rec = { pos: { x: 5, y: 0 }, height: 34, footprint: { w: 12, d: 12 } };
  const plan = sirenEchoPlan(at, [rec]);
  check("a world building record makes an echo", plan.taps.length >= 1 && plan.wet > 0);
  check("a world building record makes a strong echo", plan.score > 0.3, `score=${plan.score}`);
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
