// A caller guessing at the patient's medical history (src/dispatch/caller/guess.js): who knows,
// who says so, and how often a friend who is only guessing says "none" when there is some.
// Pure: no dispatch, no engine, no patient.
// Run: node src/scripts/verifyCallerGuess.mjs
import { guessMedical, WRONG_NONE_RATE } from "../dispatch/caller/guess.js";

let pass = 0, fail = 0;
const ok = (name, cond, detail = "") => {
  if (cond) { pass++; return; }
  fail++;
  console.log(`FAIL ${name}${detail ? ` (${detail})` : ""}`);
};
const noRng = () => { throw new Error("rng must not be called"); };
function mulberry32(a) {
  return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// --- The rate is a setting, not a measurement -------------------------------------------------------
ok("wrong none rate is 0.3", WRONG_NONE_RATE === 0.3);
ok("wrong none rate is a real chance", WRONG_NONE_RATE > 0 && WRONG_NONE_RATE < 1);

// --- A stranger never knows -------------------------------------------------------------------------
for (const has of [true, false]) {
  for (const v of [0, 0.5, 0.99]) ok(`stranger with has=${has} says unknown (rng ${v})`, guessMedical({ knows: "stranger", has, rng: () => v }) === "unknown");
  ok(`stranger with has=${has} does not use the rng`, guessMedical({ knows: "stranger", has, rng: noRng }) === "unknown");
}

// --- Family knows, and never guesses -----------------------------------------------------------------
ok("family with history has it", guessMedical({ knows: "family", has: true, rng: noRng }) === "has");
ok("family with nothing has none", guessMedical({ knows: "family", has: false, rng: noRng }) === "none");
ok("family does not use the rng", guessMedical({ knows: "family", has: true, rng: noRng }) === "has");

// --- A friend can only be wrong about something that is there ----------------------------------------
ok("friend with nothing says none and cannot be wrong", guessMedical({ knows: "friend", has: false, rng: () => 0 }) === "none");
ok("friend with nothing does not use the rng", guessMedical({ knows: "friend", has: false, rng: noRng }) === "none");
ok("friend below the rate says none", guessMedical({ knows: "friend", has: true, rng: () => WRONG_NONE_RATE - 1e-9 }) === "wrongNone");
ok("friend at zero says none", guessMedical({ knows: "friend", has: true, rng: () => 0 }) === "wrongNone");
ok("friend at the rate tells it", guessMedical({ knows: "friend", has: true, rng: () => WRONG_NONE_RATE }) === "has");
ok("friend above the rate tells it", guessMedical({ knows: "friend", has: true, rng: () => 0.99 }) === "has");
ok("a friend with history never says unknown", [0, 0.2, 0.4, 0.6, 0.8, 0.99].every((v) => ["wrongNone", "has"].includes(guessMedical({ knows: "friend", has: true, rng: () => v }))));
ok("a caller with no stated relation is treated as knowing", guessMedical({ has: true, rng: noRng }) === "has" && guessMedical({ has: false, rng: noRng }) === "none");

// --- Over many friends, about three in ten get it wrong ------------------------------------------
{
  const rng = mulberry32(20261230);
  const n = 4000;
  let wrong = 0, has = 0;
  for (let i = 0; i < n; i++) {
    const g = guessMedical({ knows: "friend", has: true, rng });
    if (g === "wrongNone") wrong++;
    else if (g === "has") has++;
  }
  const got = wrong / n;
  ok("about three in ten friends say none wrongly", Math.abs(got - WRONG_NONE_RATE) < 0.03, got.toFixed(3));
  ok("the rest tell it", wrong + has === n && Math.abs(has / n - (1 - WRONG_NONE_RATE)) < 0.03, (has / n).toFixed(3));
  ok("different seeds land in the same place", (() => {
    const r2 = mulberry32(7); let w = 0;
    for (let i = 0; i < 4000; i++) if (guessMedical({ knows: "friend", has: true, rng: r2 }) === "wrongNone") w++;
    return Math.abs(w / 4000 - WRONG_NONE_RATE) < 0.03;
  })());
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
