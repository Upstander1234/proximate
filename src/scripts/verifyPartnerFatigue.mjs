// verifyPartnerFatigue.mjs: the partner tires on compressions on the call's own compression clock,
// asks to swap at about two minutes, and quality falls over each 30 seconds they stay on the chest.
// Pure rules plus source wiring. Run: node src/scripts/verifyPartnerFatigue.mjs
import { readFileSync } from "node:fs";
import {
  SWAP_ASK_S, SWAP_AGAIN_S, WEAR_STEP_S, SWAP_WINDOW_S,
  wearStep, partnerQualityAt, partnerDepthAt, partnerRateAt, createPartnerFatigue, SWAP_LINES,
} from "../call/partnerFatigue.js";

let pass = 0, fail = 0;
const ok = (c, name, extra = "") => { if (c) pass++; else { fail++; console.log(`FAIL ${name}${extra ? "  " + extra : ""}`); } };
const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");

ok(SWAP_ASK_S === 120 && SWAP_AGAIN_S === 120 && WEAR_STEP_S === 30 && SWAP_WINDOW_S > 0,
  "two minute ask, another two minutes before asking again, 30 second wear steps");

// ---- timing and quality drop on the clock -------------------------------------------------------
ok(wearStep(0) === 0 && wearStep(119) === 0 && wearStep(120) === 0, "no wear before the two minute ask");
ok(wearStep(149) === 0 && wearStep(150) === 1, "wear begins after the first 30 seconds past the ask");
ok(partnerDepthAt(120) === 5.5 && partnerDepthAt(150) < 5.5 && partnerDepthAt(180) < partnerDepthAt(150),
  "depth falls over each 30 seconds", `${partnerDepthAt(120)} ${partnerDepthAt(150)} ${partnerDepthAt(180)}`);
ok(partnerRateAt(120) === 110 && partnerRateAt(150) !== partnerRateAt(120) && partnerRateAt(180) !== partnerRateAt(150),
  "rate drifts over each 30 seconds", `${partnerRateAt(120)} ${partnerRateAt(150)} ${partnerRateAt(180)}`);
ok(partnerQualityAt(150) < partnerQualityAt(120) && partnerQualityAt(180) < partnerQualityAt(150),
  "quality drops over each 30 seconds", `${partnerQualityAt(120)} ${partnerQualityAt(150)} ${partnerQualityAt(180)}`);
ok(partnerDepthAt(900) >= 2.5 && partnerQualityAt(900) >= 0.35, "wear floors instead of going negative");

// ---- the partner asks once, again only after another two minutes, while still on the chest ------
{
  const f = createPartnerFatigue();
  f.begin(10);
  ok(f.notice(10 + 119) === null, "quiet before two minutes");
  ok(f.notice(10 + 120) === "ask", "asks to swap at two minutes");
  ok(f.elapsed(10 + 120) === 120 && f.quality(10 + 120) === 1, "the ask itself does not stop the stretch");
  ok(f.notice(10 + 130) === null, "does not ask again right away");
  ok(f.notice(10 + 150) === "wear", "says the hands are getting worse when ignored");
  ok(!["ask", "again"].includes(f.notice(10 + 239)), "still no second ask before another two minutes");
  ok(f.notice(10 + 240) === "again", "asks again only after another two minutes ignored");
  ok(SWAP_LINES.ask && SWAP_LINES.again && SWAP_LINES.wear, "the ask is in their own words");
  ok(!/swap/i.test(SWAP_LINES.ask) || /swap me out/i.test(SWAP_LINES.ask), "short line asks for a swap");
}
// ---- a swap inside the short window resets wear ------------------------------------------------
{
  const f = createPartnerFatigue();
  f.begin(0);
  ok(f.notice(120) === "ask", "ask opens the swap window");
  ok(f.quality(180) < 1, "wear is real without a swap");
  ok(f.swap(130) === true, "a swap inside the window resets quality");
  f.begin(130);
  ok(f.quality(130) === 1 && f.depth(130) === 5.5 && f.rate(130) === 110, "the next stretch starts fresh");
  const g = createPartnerFatigue();
  g.begin(0); g.notice(120);
  ok(g.swap(120 + SWAP_WINDOW_S + 1) === false && g.quality(180) < 1, "a late swap does not reset");
}
// ---- held clear time does not count as time on the chest ---------------------------------------
{
  const f = createPartnerFatigue();
  f.begin(0);
  f.hold(20);
  ok(f.elapsed(20) === 0 && f.notice(120) === null, "standing clear does not use up the two minutes");
  ok(f.notice(140) === "ask", "the ask comes after two minutes actually on the chest");
}

// ---- wiring through the real call clock --------------------------------------------------------
const src = read("../call/partner.js");
ok(/createPartnerFatigue/.test(src) && /fatigue\.notice\(state\.t\)/.test(src) && /fatigue\.quality\(state\.t\)/.test(src),
  "partner.js reads the fatigue from the call's own state.t clock, not a new timer");
ok(/job\.liftUntil = state\.t \+ 1\.0/.test(src) && /swapAsk/.test(src) && /compress\(dt\)/.test(src),
  "the ask is a line while compress keeps running, with the hands lifting a little");
ok(/swapOut\(/.test(src) && /fatigue\.swap\(t\)/.test(src), "taking the chest over inside the window resets the wear");
ok(!/setInterval|setTimeout/.test(src), "no new timer is created in partner.js");
const feedback = read("../sim3d/call/cprFeedback.js");
const cardiac = read("../sim3d/call/cardiac.js");
const call3d = read("../sim3d/game/call3d.js");
ok(/partnerDepthCm/.test(feedback) && /partnerRateMin/.test(feedback), "the monitor readout takes the partner's depth and rate");
ok(/partner\?\.cprDepth/.test(cardiac) && /partner\?\.cprRate/.test(cardiac), "cardiac feeds the worn depth and rate to the monitor");
ok(/partner\.swapOut\?\.\(\)/.test(call3d), "the player taking over calls swapOut");
ok(/partner\.lifting/.test(read("../sim3d/people/handsOn.js")), "hands lift a little for the ask, never instead of it");

console.log(`\n${pass} passed, ${fail} failed.`);
process.exit(fail ? 1 : 0);
