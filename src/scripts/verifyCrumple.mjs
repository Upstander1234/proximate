// verifyCrumple.mjs: the crumple-zone rule and its limit (src/sim3d/vehicle/crumple.js).
//   node src/scripts/verifyCrumple.mjs
import { applyCrumple, crumpleResult, createCrumpleState, CRUMPLE } from "../sim3d/vehicle/crumple.js";

let pass = 0, fail = 0;
const check = (name, ok, detail = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${name}${ok ? "" : "  " + detail}`); };
const near = (name, got, want, tol) => check(name, Math.abs(got - want) <= tol, `got ${got}, want ${want} +- ${tol}`);

// A soft hit does nothing.
{
  const state = createCrumpleState();
  check("a hit below the minimum speed is ignored", applyCrumple(state, { speed: CRUMPLE.minSpeedMps - 0.1 }) === null);
  check("an ignored hit does not squash the body", state.squashM === 0 && state.hits === 0);
  check("no impact at all is ignored", applyCrumple(state, null) === null);
  check("bad speed is ignored", applyCrumple(state, { speed: "fast" }) === null);
}

// A normal front hit squashes the front and scuffs paint; a hard hit also puffs dust.
{
  const state = createCrumpleState();
  const soft = applyCrumple(state, { speed: 5 });
  check("a moderate hit crumples", soft && soft.squashM > 0 && soft.squashM < CRUMPLE.maxSquashM);
  check("a moderate hit scuffs a little paint", state.paint > 0 && state.paint < CRUMPLE.paintWear);
  check("a moderate hit leaves the rest of the body sound", state.damage > 0 && state.damage < 1);
  const hard = createCrumpleState();
  const hit = applyCrumple(hard, { speed: CRUMPLE.fullSpeedMps });
  near("a full-speed hit uses the full share", hit.share, 1, 1e-9);
  near("a full-speed hit reaches the squash limit in one go", hard.squashM, CRUMPLE.maxSquashM, 1e-9);
  check("a full-speed hit makes a dust puff", hit.dust === true);
  check("a light hit does not make a dust puff", soft.dust === false, `share=${soft.share}`);
}

// Repeated hits stop at the deformation limit and never pass it.
{
  const state = createCrumpleState();
  const before = [];
  for (let i = 0; i < 12; i++) {
    const hit = applyCrumple(state, { speed: 30 });
    before.push(state.squashM);
    if (!hit && state.squashM >= CRUMPLE.maxSquashM - 1e-9) break;
  }
  check("repeated hits stop at the squash limit", Math.abs(state.squashM - CRUMPLE.maxSquashM) < 1e-9, `squash=${state.squashM}`);
  check("the squash never passes the limit", before.every((v) => v <= CRUMPLE.maxSquashM + 1e-9));
  check("once at the limit another hit does nothing", applyCrumple(state, { speed: 30 }) === null);
  check("paint wear is capped", state.paint <= 1 + 1e-9);
  check("damage is capped at 1", state.damage <= 1 + 1e-9);
}

// The rule is tunable: a smaller limit stops sooner.
{
  const tune = { ...CRUMPLE, maxSquashM: 0.2 };
  const state = createCrumpleState();
  applyCrumple(state, { speed: 30 }, tune);
  near("a tuned limit is respected", state.squashM, 0.2, 1e-9);
  const preview = crumpleResult(createCrumpleState(), { speed: tune.fullSpeedMps }, tune);
  near("crumpleResult previews the same amount without changing state", preview.squashM, 0.2, 1e-9);
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
