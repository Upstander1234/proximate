// verifyAspirin.mjs: the drug box's tablets by hand (sim3d/interact/aspirin.js): the cap, the pour,
// what a handful comes to and which of the engine's drugs it is.
import { BOTTLES, POUR_DEG, RUSH_TABLETS, createBottle, tally, engineDoses } from "../sim3d/interact/aspirin.js";
import { DRUGS } from "../data/drugs.js";

let pass = 0, fail = 0;
const check = (name, ok) => { if (ok) pass++; else { fail++; console.log("FAIL", name); } };
const run = (b, seconds, held = true) => { let n = 0; for (let t = 0; t < seconds; t += 0.02) n += b.tick(0.02, held); return n; };

check("one bottle is chewable 81 mg aspirin", BOTTLES.filter((b) => b.drug === "aspirin" && b.mg === 81 && !b.coated).length === 1);

const b = createBottle("asa81");
b.tip(400, 1);
check("a closed bottle pours nothing", run(b, 3) === 0);
run(b, 1, false);
check("let go, it stands up", b.state.tilt === 0);
check("a small twist does not open it", !b.twist(40) && b.state.capped);
check("twisted through, it opens", b.twist(-400) && !b.state.capped);

b.tip((POUR_DEG - 10) / 0.4, 1);
check("short of the lip nothing comes out", run(b, 3) === 0);
b.tip(30 / 0.4, 1);
const slow = run(b, 4.4);
check(`tipped a little past, about one a second (${slow} in 4.4 s)`, slow >= 3 && slow <= 5);

const j = createBottle("asa81");
j.twist(400);
check("jerked over, a rush comes out", j.tip(200, 0.05) === RUSH_TABLETS);
check("one jerk is one rush", j.tip(60, 0.02) === 0);

const four = tally(["asa81", "asa81", "asa81", "asa81"]);
check("four low dose tablets are 324 mg", four.mg.aspirin === 324 && !four.coated);
check("324 mg is the engine's aspirin", engineDoses(four).join() === "aspirin");
check("one tablet is under the loading dose", engineDoses(tally(["asa81"])).length === 0);
check("an enteric tablet is marked coated", tally(["asa325ec"]).coated);
check("the other bottles are a pain reliever", engineDoses(tally(["apap325", "ibu200"])).join() === "otcAnalgesic");
check("the engine knows both drugs", !!DRUGS.aspirin && !!DRUGS.otcAnalgesic);

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
