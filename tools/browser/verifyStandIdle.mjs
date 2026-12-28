// verifyStandIdle.mjs: the partner standing by the player with no job, on the work lab (/sim3d-work.html?task=idle): the real
// partner mover and rig, stepped at a fixed 1/60 s, so the numbers repeat.
//   PROXIMATE_URL=http://localhost:5391 node tools/browser/verifyStandIdle.mjs     (PROXIMATE_CHROMIUM for a preinstalled browser)
// Reference: docs/design/animation_reference/stand_idle.md. The pure rules are in src/scripts/verifyPeoplePose.mjs.
import { chromium } from "playwright";

const BASE = process.env.PROXIMATE_URL || "http://localhost:5391";
const browser = await chromium.launch({ headless: !process.env.HEADED, executablePath: process.env.PROXIMATE_CHROMIUM || undefined, args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader"] });
let failed = 0;
const check = (name, ok, extra = "") => { console.log(`${ok ? "PASS" : "FAIL"} ${name} ${extra}`); if (!ok) failed++; };
const sub = (a, b) => a.map((v, i) => v - b[i]), len = (v) => Math.hypot(...v), mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;
const pct = (a, p) => [...a].sort((x, y) => x - y)[Math.floor((a.length - 1) * p)];

const page = await browser.newPage({ viewport: { width: 200, height: 150 } });
const errors = []; page.on("pageerror", (e) => errors.push(String(e)));
await page.goto(`${BASE}/sim3d-work.html?task=idle&view=player`, { waitUntil: "domcontentloaded", timeout: 120000 });
await page.waitForFunction(() => window.__workReady, null, { timeout: 180000 });
const settled = await page.evaluate(() => window.__work.settle());
check("the partner is standing by", settled.mode === "out", JSON.stringify(settled));
await page.evaluate(() => window.__work.step(6));   // time to turn to the player and settle
const SECS = 30;
const rows = await page.evaluate((secs) => {
  const w = window.__work, out = [];
  for (let i = 0; i < secs * 60; i++) { w.step(1 / 60); const j = w.joints(); const r = {}; for (const k of ["P_Foot_L", "P_Foot_R", "P_Hips", "P_UpperArm_L", "P_Hand_L", "P_Hand_R", "P_Thigh_L"]) r[k] = j[k]; out.push(r); }
  return out;
}, SECS);
// Planted feet and the stance: the ankles move less than 1.5 cm over 30 s and sit about 0.31 m apart.
for (const f of ["P_Foot_L", "P_Foot_R"]) { const x = rows.map((r) => r[f]); const c = [0, 1, 2].map((i) => mean(x.map((p) => p[i]))); check(`the ${f.slice(7)} foot stays put (within 1.5 cm over ${SECS} s)`, Math.max(...x.map((p) => len(sub(p, c)))) < 0.015, `${(Math.max(...x.map((p) => len(sub(p, c)))) * 100).toFixed(1)} cm`); }
const gap = rows.map((r) => len(sub(r.P_Foot_L, r.P_Foot_R)));
check("the ankles are about 0.31 m apart (0.26 to 0.36)", mean(gap) > 0.26 && mean(gap) < 0.36, mean(gap).toFixed(3));
// The weight shift: the hips travel about 5.7 cm and are still most of the time. Along the line between the ankles.
const side = sub(rows[0].P_Foot_L, rows[0].P_Foot_R), n = len(side), u = side.map((v) => v / n);
const hip = rows.map((r) => r.P_Hips[0] * u[0] + r.P_Hips[2] * u[2]);
const travel = pct(hip, 0.97) - pct(hip, 0.03);
check("the hips go over by 4 to 7 cm (measured 5.7)", travel > 0.04 && travel < 0.07, `${(travel * 100).toFixed(1)} cm`);
const lo = Math.min(...hip), hi = Math.max(...hip), still = hip.filter((x) => x < lo + 0.1 * (hi - lo) || x > hi - 0.1 * (hi - lo)).length / hip.length;
check("and they are still most of the time", still > 0.55, still.toFixed(2));
// Breath: the shoulder rises and falls about 1.5 cm at 19 a minute (9 or 10 breaths in 30 s).
const sh = rows.map((r) => r.P_UpperArm_L[1]), smooth = sh.map((_, i) => mean(sh.slice(Math.max(0, i - 90), i + 91)));
const br = sh.map((v, i) => v - smooth[i]); let peaks = 0; for (let i = 2; i < br.length - 2; i++) if (br[i] > br[i - 1] && br[i] >= br[i + 1] && br[i] > 0.003) peaks++;
check("breathes 19 a minute (8 to 11 breaths in 30 s)", peaks >= 8 && peaks <= 11, `${peaks}`);
check("the shoulder rises 1 to 2.2 cm a breath", pct(br, 0.97) - pct(br, 0.03) > 0.008 && pct(br, 0.97) - pct(br, 0.03) < 0.022, `${((pct(br, 0.97) - pct(br, 0.03)) * 100).toFixed(1)} cm`);
// Hands clasped low in front.
const up = mean(rows.map((r) => r.P_Hand_L[1] - r.P_Thigh_L[1])), hg = mean(rows.map((r) => len(sub(r.P_Hand_L, r.P_Hand_R))));
check("the hands are low in front, a hand's breadth above the hip joints (0.03 to 0.18 m)", up > 0.03 && up < 0.18, `${(up * 100).toFixed(0)} cm`);
check("and close together (under 0.3 m apart)", hg < 0.3, hg.toFixed(2));
// They turn to whoever they are with: the player moves a quarter turn round them and the partner follows, slowly (not a snap).
const turn = await page.evaluate(() => {
  const w = window.__work, p = w.partner.root.position, y0 = w.partner.root.rotation.y, ang = y0 + Math.PI / 2;
  w.setPlayer(p.x + Math.sin(ang) * 1.3, p.z + Math.cos(ang) * 1.3); w.step(0.2);
  const early = w.partner.root.rotation.y; w.step(6);
  return { y0, early, end: w.partner.root.rotation.y, want: ang };
});
const off = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
check("they turn to face the player when the player moves round them", off(turn.end, turn.want) < 0.2, `${off(turn.end, turn.want).toFixed(2)} rad off`);
check("and not in a snap (a fifth of a second in, less than half the turn done)", off(turn.early, turn.y0) < 0.5 * off(turn.want, turn.y0), `${off(turn.early, turn.y0).toFixed(2)} of ${off(turn.want, turn.y0).toFixed(2)} rad`);
// Speaking: a hand comes out.
await page.evaluate(() => window.__work.setSpeaking(true));
const talk = await page.evaluate(() => { const w = window.__work; w.step(3); const out = []; for (let i = 0; i < 120; i++) { w.step(1 / 60); const j = w.joints(); out.push([j.P_Hand_L, j.P_Hand_R]); } return out; });
const apart = mean(talk.map(([a, b]) => len(sub(a, b))));
check("speaking brings a hand out (the hands go more than 0.3 m apart)", apart > 0.3, apart.toFixed(2));
check("no page errors", errors.length === 0, errors.slice(0, 2).join("; "));
await browser.close();
console.log(failed ? `${failed} failed` : "all passed");
process.exit(failed ? 1 : 0);
