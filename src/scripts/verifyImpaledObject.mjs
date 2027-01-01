// verifyImpaledObject.mjs: steadying an object stuck in a wound and padding around it (W251).
//   node src/scripts/verifyImpaledObject.mjs
import { readFileSync } from "node:fs";
import { isImpaledWound, createImpaledWork, IMPALED_PULL_REASON, IMPALED_PADS, IMPALED_STEADY_S, IMPALED_HOLD_R_M,
  IMPALED_PAD_REACH_M, impaledActionLabel, impaledDoneNote, impaledPullNote, impaledReviewLine, impaledPullReviewLine } from "../sim3d/trauma/impaledObject.js";

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${ok ? "" : "  " + info}`); };
const noDash = (s) => !/[\u2013\u2014]/.test(String(s ?? ""));

check("a deep puncture on a limb or neck is the existing wound state for an impaled object",
  isImpaledWound({ loc: "legR", type: "puncture" }) && isImpaledWound({ loc: "armL", type: "puncture" })
  && isImpaledWound({ loc: "neck", type: "puncture" }));
check("other wounds are not made impaled", !isImpaledWound({ loc: "torso", type: "puncture" })
  && !isImpaledWound({ loc: "legR", type: "laceration" }) && !isImpaledWound({ loc: "legR", type: "deformity" })
  && !isImpaledWound({}));

const work = createImpaledWork();
check("padding is refused until the object is steady", work.setPad(0.03) === false && work.pads === 0 && !work.done);
check("a hand off the object does not steady it", work.hold(0.5, false) === null && work.steady === 0);
let trigger = null;
for (let i = 0; i < 20 && !trigger; i++) trigger = work.hold(0.1, true);
check("steadying completes after the hold time", trigger === "steady" && work.steadyDone && work.steady >= IMPALED_STEADY_S - 1e-6);
check("steadying triggers once", work.hold(0.5, true) === null);
check("a pad on the object or too far out is refused", work.setPad(0.005) === false && work.setPad(IMPALED_PAD_REACH_M + 0.01) === false && work.pads === 0);
let placed = 0;
for (let i = 1; i < IMPALED_PADS; i++) if (work.setPad(0.03)) placed++;
check("pads go around the object one at a time", placed === IMPALED_PADS - 1 && work.pads === IMPALED_PADS - 1 && !work.done);
check("the last pad completes the work", work.setPad(0.03) && work.done && work.pads === IMPALED_PADS);
check("finished work takes no more pads", work.setPad(0.03) === false && work.pads === IMPALED_PADS);
work.reset();
check("work can start again after a reset", !work.done && !work.steadyDone && work.pads === 0);

const texts = [IMPALED_PULL_REASON, impaledActionLabel("right thigh"), impaledDoneNote("right thigh"), impaledPullNote("right thigh"),
  impaledReviewLine("right thigh"), impaledPullReviewLine("right thigh")];
check("all player text is plain and has no em dash", texts.every(noDash));
check("pulling is refused with the plain reason", /Leave the object in place/.test(IMPALED_PULL_REASON) && /heavy bleeding/.test(IMPALED_PULL_REASON));
check("the action says to steady and pad around the wound", /Steady the object and pad around the right thigh wound/.test(impaledActionLabel("right thigh")));
check("the completion keeps the object in place", /stays in place/.test(impaledDoneNote("right thigh")));

const traumaSrc = readFileSync(new URL("../sim3d/trauma/index.js", import.meta.url), "utf8");
const toolSrc = readFileSync(new URL("../sim3d/trauma/impaled.js", import.meta.url), "utf8");
const reviewSrc = readFileSync(new URL("../sim3d/call/review.js", import.meta.url), "utf8");
const closeUpSrc = readFileSync(new URL("../sim3d/trauma/closeUp.js", import.meta.url), "utf8");
check("trauma care uses the existing close-up and the impaled tool", /import \{ createImpaledTool \} from "\.\/impaled\.js"/.test(traumaSrc)
  && /import \{ isImpaledWound/.test(traumaSrc) && /kind === "impaled" \? impaledTool\(wound\)/.test(traumaSrc)
  && /createImpaledTool\(\{ scene, patient, handsOn, wound/.test(traumaSrc));
const finish = traumaSrc.slice(traumaSrc.indexOf("function finishImpaled"), traumaSrc.indexOf("function impaledPullRefused"));
check("impaled work records the procedure without writing physiology", /sceneUi\.record\("procedure", \{ id: "impaled"/.test(finish) && !/runtime\.give/.test(finish));
check("pulling is refused and logged through the call record", /sceneUi\.note\(impaledPullNote\(where\)\)/.test(traumaSrc) && /id: "impaledPull"/.test(traumaSrc));
check("the impaled wound offers steadying and padding instead of pressure or packing", /if \(isImpaledWound\(w\)\)[\s\S]*impaledActionLabel\(where\)[\s\S]*run: \(\) => open\("impaled", w\)/.test(traumaSrc)
  && /done\.has\(`impaled:\$\{w\.loc\}`\)/.test(traumaSrc));
check("the tool draws the object and padding and leaves them on the wound", /tr_object/.test(toolSrc) && /drawObject/.test(toolSrc)
  && /drawPads/.test(toolSrc) && /settle\(\)/.test(toolSrc) && /woundSite\(patient, wound\)/.test(toolSrc));
check("the tool refuses a pull and reports it once per grip", /IMPALED_PULL_M/.test(toolSrc) && /onPull\?\.\(\)/.test(toolSrc) && /pulled = false/.test(toolSrc));
check("close-up treats the tr_ prefixed object as ours", /\^\(tr\|tq\|sp\|cc\|cs\|nd\)_/.test(closeUpSrc));
check("the call review tells the steadying and the refused pull", /e\.id === "impaled"/.test(reviewSrc) && /e\.id === "impaledPull"/.test(reviewSrc));

console.log(`verifyImpaledObject: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
