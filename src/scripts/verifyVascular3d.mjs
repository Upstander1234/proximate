// verifyVascular3d.mjs: the hands-on IV and IO rules (sim3d/interact/iv.js, io.js) and the shared
// stick judging (access.js) they stand on. Pure logic: node src/scripts/verifyVascular3d.mjs
import { createStick, LATERAL_M, VEIN_OFF } from "../sim3d/interact/iv.js";
import { createDrive, SKIN_DEPTH } from "../sim3d/interact/io.js";
import { ivTarget, judgeIvStick, IV_ARM_SUBSITES } from "../access.js";

let pass = 0, fail = 0;
const check = (name, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${name}${info ? "  " + info : ""}`); };

const well = { ageProfile: { age: 30, weight: 75, height: 176 }, sbp: 120, totalBloodVol: 5, bodyScaleBaselineL: 5, alphaTone: 0.22 };
const flat = { ...well, sbp: 70, totalBloodVol: 3.6 };
const forearm = IV_ARM_SUBSITES[1];
const stick = (over = {}) => createStick({ limb: "armR", gauge: 18, pat: well, x: 0.5, off: VEIN_OFF.forearm, angle: 22, banded: true, ...over });
/** Push the needle to `depth` at `speed` depth per second. */
function push(s, depth, speed = 0.8) {
  while (s.state.depth < depth - 1e-9) { const d = Math.min(0.01, depth - s.state.depth); s.tick(d / speed); s.move(d); }
}
function thread(s) { for (let i = 0; i < 40; i++) s.thread(0.05); }

const t = ivTarget(well, 18, forearm);
const middle = (t.veinTop + t.veinBottom) / 2;

let s = stick(); push(s, middle);
check("a good stick fills the chamber", s.state.flash === "vein");
thread(s);
check("and the catheter feeds, seats and flushes clean", s.seated && s.flush() === "clean", `${s.state.verdict}`);
check("and leaves no hole", s.marked === null);

s = stick({ angle: 40 }); push(s, middle);
check("too steep: no flash short of the back wall", s.state.flash !== "vein");

s = stick({ off: VEIN_OFF.forearm + 1.5 * LATERAL_M }); push(s, middle); thread(s);
check("beside the vein: no flash and the catheter catches", s.state.flash === null && !s.seated && s.state.verdict === "noFlash");

s = stick(); push(s, 0.9);
check("driven on through: blown, with a hole left", s.state.latched === "blown" && !!s.marked);
thread(s);
check("and a blown vein takes no catheter", !s.seated);

s = stick({ x: 0.86, off: VEIN_OFF.ac, angle: 40 }); push(s, 0.9);
const ac = stick({ x: 0.86, off: VEIN_OFF.ac });
push(ac, ac.target.veinBottom + 0.1);
check("deep at the antecubital fossa finds the artery", ac.state.flash === "artery", String(ac.state.latched));
thread(ac);
check("and a flush down it says so", ac.seated && ac.flush() === "arterial");

s = stick({ pat: flat, banded: false }); push(s, 0.8, 0.2);
check("a slow needle rolls a fragile vein", s.state.latched === "rolled" && !s.state.flash);

s = stick({ gauge: 14, x: 0.12, off: VEIN_OFF.hand });
push(s, (s.target.veinTop + s.target.veinBottom) / 2 - 0.02); thread(s);
check("a 14 g in a hand vein blows it", !s.seated && s.state.latched === "blown", String(s.state.verdict));

// The same numbers the 2D minigame judges with.
check("shared judge: solid in the middle of the band",
  judgeIvStick({ angle: 22, lateral: 0, depth: middle, velocity: 0.8 }, t, forearm, 18) === "solid");
check("shared judge: shallow short of it", judgeIvStick({ angle: 22, lateral: 0, depth: t.veinTop - 0.05, velocity: 0.8 }, t, forearm, 18) === "shallow");

// IO
const drill = (distance, seconds, pat = well) => {
  const d = createDrive({ pat, distance });
  for (let i = 0; i < 20; i++) d.press(0.05);
  let gave = false;
  for (let e = 0; e < seconds; e += 0.05) gave = d.drill(0.05) || gave;
  return { d, gave };
};
let r = drill(0, 30);
check("held on the trigger it goes out the far side", r.gave && r.d.verdict === "through");
const probe = createDrive({ pat: well, distance: 0 });
for (let i = 0; i < 20; i++) probe.press(0.05);
let n = 0; while (!probe.drill(0.05) && n++ < 500);
check("stopping at the give is a good needle", probe.verdict === "success", probe.verdict);
r = drill(0, 0.3);
check("stopped short is not in the marrow", !r.gave && r.d.verdict === "shallow");
r = drill(0.04, 3);
check("off the landmark the tip skates and never bites", r.d.skating && r.d.state.depth === SKIN_DEPTH && !r.gave);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
