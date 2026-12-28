// verifyCprBody.mjs: the partner's body during compressions, on the work lab (/sim3d-work.html): the real
// partner mover and hand places on a flat floor, stepped at a fixed 1/60 s, so the numbers repeat.
//   PROXIMATE_URL=http://localhost:5391 node tools/browser/verifyCprBody.mjs     (PROXIMATE_CHROMIUM for a preinstalled browser)
// Reference: docs/design/animation_reference/cpr.md. A second job that is not compressions must NOT rock the trunk.
import { chromium } from "playwright";

const BASE = process.env.PROXIMATE_URL || "http://localhost:5391";
const browser = await chromium.launch({ headless: !process.env.HEADED, executablePath: process.env.PROXIMATE_CHROMIUM || undefined, args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader"] });
let failed = 0;
const check = (name, ok, extra = "") => { console.log(`${ok ? "PASS" : "FAIL"} ${name} ${extra}`); if (!ok) failed++; };
const sub = (a, b) => a.map((v, i) => v - b[i]), len = (v) => Math.hypot(...v);
const range = (a) => Math.max(...a) - Math.min(...a), mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;

async function record(task, secs, player = "") {
  const page = await browser.newPage({ viewport: { width: 200, height: 150 } });
  const errors = []; page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto(`${BASE}/sim3d-work.html?task=${task}&view=side${player}`, { waitUntil: "domcontentloaded", timeout: 120000 });
  await page.waitForFunction(() => window.__workReady, null, { timeout: 180000 });
  const settled = await page.evaluate(() => window.__work.settle());
  const rows = await page.evaluate((n) => { const w = window.__work, out = []; w.step(1); for (let i = 0; i < n * 60; i++) { w.step(1 / 60); out.push(w.joints()); } return out; }, secs);
  await page.close();
  return { rows, settled, errors };
}
const col = (rows, k) => rows.map((r) => r[k]);

const cpr = await record("cpr", 6);
check("the partner kneels to the chest and works", cpr.settled.mode === "working", JSON.stringify(cpr.settled));
const r = cpr.rows, wrist = col(r, "P_Hand_L").map((p) => p[1]), shoulder = col(r, "P_UpperArm_L").map((p) => p[1]), head = col(r, "P_Head").map((p) => p[1]), spine = col(r, "P_Spine").map((p) => p[1]);
const mid = (Math.max(...wrist) + Math.min(...wrist)) / 2; let strokes = 0;
for (let i = 1; i < wrist.length; i++) if (wrist[i - 1] > mid && wrist[i] <= mid) strokes++;
check("100 to 120 compressions a minute", strokes >= 10 && strokes <= 12, `${strokes} in 6 s`);
check("the hands travel 4.5 to 6.5 cm", range(wrist) > 0.045 && range(wrist) < 0.065, `${(range(wrist) * 100).toFixed(1)} cm`);
check("the shoulders travel with the hands (at least 80 percent)", range(shoulder) >= 0.8 * range(wrist), `${(range(shoulder) * 100).toFixed(1)} of ${(range(wrist) * 100).toFixed(1)} cm`);
check("the head moves more than the shoulders (the trunk rocks)", range(head) > range(shoulder), `${(range(head) * 100).toFixed(1)} vs ${(range(shoulder) * 100).toFixed(1)} cm`);
check("the hips stay put (the spine joint does not bob)", range(spine) < 0.01, `${(range(spine) * 100).toFixed(1)} cm`);
const U = col(r, "P_UpperArm_L"), E = col(r, "P_LowerArm_L"), H = col(r, "P_Hand_L");
const straight = r.map((_, i) => len(sub(U[i], H[i])) / (len(sub(U[i], E[i])) + len(sub(E[i], H[i]))));
check("the arm is near locked (reference 0.991 to 0.994)", Math.min(...straight) >= 0.97, `min ${Math.min(...straight).toFixed(3)}`);
check("the rear knee is beside the patient, not under them", mean(col(r, "P_Shin_R").map((p) => Math.abs(p[0]))) >= 0.2, mean(col(r, "P_Shin_R").map((p) => Math.abs(p[0]))).toFixed(2));
check("the lead knee clears the patient's side", Math.min(...col(r, "P_Shin_L").map((p) => Math.abs(p[0]))) >= 0.2, Math.min(...col(r, "P_Shin_L").map((p) => Math.abs(p[0]))).toFixed(2));
check("no page errors", cpr.errors.length === 0, cpr.errors.slice(0, 2).join("; "));

// Kneeling on the other side of the patient puts the other hip on the inside; the lead knee must be no closer
// than it was before this change (0.17 m at the default kneel, 0.55 m and 0.9 rad).
const mirror = await record("cpr", 3, "&player=-1.2,0.3");
const near = Math.min(...["P_Shin_L", "P_Shin_R"].flatMap((k) => col(mirror.rows, k).map((p) => Math.abs(p[0]))));
check("the other side: both knees at least 0.15 m from the midline", near >= 0.15, near.toFixed(2));
check("the other side: the partner kneels and works", mirror.settled.mode === "working");

const other = await record("attachPulseOx", 4);
const sh2 = col(other.rows, "P_UpperArm_L").map((p) => p[1]);
check("a job that is not compressions does not rock the trunk", range(sh2) < 0.01, `${(range(sh2) * 100).toFixed(1)} cm`);

await browser.close();
console.log(failed ? `${failed} failed` : "all passed");
process.exit(failed ? 1 : 0);
