// verifyStairBack.mjs: the partner as the rescuer at the foot end of a stair chair, backing down a flight facing the chair, on the
// work lab (/sim3d-work.html?task=stairchair&role=foot): the real partner mover on a 14-tread flight, stepped at a fixed 1/60 s.
//   PROXIMATE_URL=http://localhost:5391 node tools/browser/verifyStairBack.mjs     (PROXIMATE_CHROMIUM for a preinstalled browser)
// Reference: docs/design/animation_reference/stair_carry.md (ceLw5yTkG8g, 178 to 192 s). The pure rules are in
// src/scripts/verifyPeoplePose.mjs; this walks the mover and the rig, so a foot that misses its tread or a body that faces the wrong way
// because of a rig difference shows up here.
import { chromium } from "playwright";

const BASE = process.env.PROXIMATE_URL || "http://localhost:5391";
const browser = await chromium.launch({ headless: !process.env.HEADED, executablePath: process.env.PROXIMATE_CHROMIUM || undefined, args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader"] });
let failed = 0;
const check = (name, ok, extra = "") => { console.log(`${ok ? "PASS" : "FAIL"} ${name} ${extra}`); if (!ok) failed++; };
const sub = (a, b) => a.map((v, i) => v - b[i]), len = (v) => Math.hypot(...v), mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;

const page = await browser.newPage({ viewport: { width: 200, height: 150 } });
const errors = []; page.on("pageerror", (e) => errors.push(String(e)));
await page.goto(`${BASE}/sim3d-work.html?task=stairchair&role=foot&view=side`, { waitUntil: "domcontentloaded", timeout: 120000 });
await page.waitForFunction(() => window.__workReady, null, { timeout: 180000 });
const settled = await page.evaluate(() => window.__work.settle());
check("the partner takes up the foot end", settled.mode === "carrying", JSON.stringify(settled));
const SECS = 8;
const rows = await page.evaluate(async (secs) => {
  const { descent, footWrist, STEP_S } = await import("/src/sim3d/people/stairCarry.js");
  const w = window.__work, c = w.chairLab, out = [];
  for (let i = 0; i < secs * 60; i++) {
    w.step(1 / 60);
    const j = w.joints(), d = descent(2 + w.t / STEP_S, c), root = [0, c.top + d.root.up, d.root.fwd], wr = footWrist();
    // The wrist in the flight's frame: the person faces up the flight, so his x and z are turned half way round.
    out.push({ j, plan: { L: [0, c.top + d.L.up + 0.085, d.L.fwd], R: [0, c.top + d.R.up + 0.085, d.R.fwd], rise: c.rise, wristL: [root[0] - wr[0], root[1] + wr[1], root[2] - wr[2]], wristR: [root[0] + wr[0], root[1] + wr[1], root[2] - wr[2]] } });
  }
  return out;
}, SECS);
const R = rows.map((r) => r.j);
let worst = 0;
for (const { j, plan } of rows) for (const s of ["L", "R"]) worst = Math.max(worst, Math.hypot(j[`P_Foot_${s}`][1] - plan[s][1], j[`P_Foot_${s}`][2] - plan[s][2]));
check("every ankle is within 3.5 cm of the tread it is meant to be over", worst < 0.035, `${(worst * 100).toFixed(1)} cm`);
let plants = 0, slide = 0;
for (const s of ["L", "R"]) {
  let run0 = null;
  for (let i = 1; i <= R.length; i++) {
    const still = i < R.length && len(sub(R[i][`P_Foot_${s}`], R[i - 1][`P_Foot_${s}`])) * 60 < 0.03;
    if (still && run0 == null) run0 = i - 1;
    if (!still && run0 != null) { if (i - 1 - run0 > 20) { plants++; slide = Math.max(slide, len(sub(R[i - 1][`P_Foot_${s}`], R[run0][`P_Foot_${s}`]))); } run0 = null; }
  }
}
check("a step about every 1.33 s (45 a minute): 5 to 7 plants in 8 s", plants >= 5 && plants <= 7, `${plants} plants`);
check("a planted foot stays within 3 cm of where it landed", slide < 0.03, `${(slide * 100).toFixed(1)} cm`);
const down = R[0].P_Hips[1] - R.at(-1).P_Hips[1], ahead = R.at(-1).P_Hips[2] - R[0].P_Hips[2], expect = rows[0].plan.rise * (SECS / (60 / 45));
check("the hips come down a riser a step", Math.abs(down - expect) < 0.03, `${down.toFixed(2)} m, expected ${expect.toFixed(2)}`);
check("and go back down the flight a tread a step", Math.abs(ahead / down - 0.25 / 0.19) < 0.08, `${(ahead / down).toFixed(2)}`);

// Facing up the flight (toward the chair) with the trunk bent: seen from the side, the shoulders are up-slope of the hips and the head
// is further up-slope still. The line from the thigh joints to the shoulders is the angle the pose model measured (23 degrees, 11 to 33).
const mid = (r, a, b) => r[a].map((v, i) => (v + r[b][i]) / 2);
const lines = R.map((r) => { const t = mid(r, "P_Thigh_L", "P_Thigh_R"), s = mid(r, "P_UpperArm_L", "P_UpperArm_R"); return Math.atan2(t[2] - s[2], s[1] - t[1]) * 180 / Math.PI; });
check("the shoulders are up the flight of the hips, 11 to 33 degrees from vertical (the measured 23)", Math.min(...lines) > 11 && Math.max(...lines) < 33 && Math.abs(mean(lines) - 23) < 3, `${Math.min(...lines).toFixed(1)} to ${Math.max(...lines).toFixed(1)}, mean ${mean(lines).toFixed(1)}`);
check("the head is further up the flight than the hips (he faces the chair, not the way he is going)", R.every((r) => r.P_Head[2] < r.P_Hips[2] - 0.05), `${(Math.min(...R.map((r) => r.P_Hips[2] - r.P_Head[2])) * 100).toFixed(0)} cm at the least`);
check("his left shoulder is on the flight's right (he is turned round)", R.every((r) => r.P_UpperArm_L[0] < r.P_UpperArm_R[0]));

// Arms: on the bar, as straight as the carrier's.
const straight = (s) => R.map((r) => len(sub(r[`P_UpperArm_${s}`], r[`P_Hand_${s}`])) / (len(sub(r[`P_UpperArm_${s}`], r[`P_LowerArm_${s}`])) + len(sub(r[`P_LowerArm_${s}`], r[`P_Hand_${s}`]))));
for (const s of ["L", "R"]) check(`the ${s} arm is as straight as the carrier's (0.90 to 0.98) the whole way`, Math.min(...straight(s)) >= 0.9 && Math.max(...straight(s)) <= 0.98, `${Math.min(...straight(s)).toFixed(3)} to ${Math.max(...straight(s)).toFixed(3)}`);
let hand = 0;
for (const { j, plan } of rows) for (const s of ["L", "R"]) hand = Math.max(hand, len(sub(j[`P_Hand_${s}`], plan[`wrist${s}`])));
check("the wrists stay on the foot bar's place (within 6 cm)", hand < 0.06, `${(hand * 100).toFixed(1)} cm`);
check("no page errors", errors.length === 0, errors.slice(0, 2).join("; "));
await page.close(); await browser.close();
console.log(failed ? `${failed} FAILED` : "all passed");
process.exit(failed ? 1 : 0);
