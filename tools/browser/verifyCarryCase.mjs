// verifyCarryCase.mjs: the partner walking with the monitor by its handle in their right hand, on the work lab
// (/sim3d-work.html?task=gear): the real partner mover, stepped at a fixed 1/60 s so the numbers repeat.
//   PROXIMATE_URL=http://localhost:5391 node tools/browser/verifyCarryCase.mjs     (PROXIMATE_CHROMIUM for a preinstalled browser)
// The pure grip numbers are in src/scripts/verifyPeoplePose.mjs ("carry case"); this walks the rig, so a hand that is off the handle,
// or an arm that swings through the case because of a rig difference, shows up here.
import { chromium } from "playwright";

const BASE = process.env.PROXIMATE_URL || "http://localhost:5391";
const browser = await chromium.launch({ headless: !process.env.HEADED, executablePath: process.env.PROXIMATE_CHROMIUM || undefined, args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader"] });
let failed = 0;
const check = (name, ok, extra = "") => { console.log(`${ok ? "PASS" : "FAIL"} ${name} ${extra}`); if (!ok) failed++; };
const range = (a) => Math.max(...a) - Math.min(...a);

async function run(query) {
  const page = await browser.newPage({ viewport: { width: 200, height: 150 } });
  const errors = []; page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto(`${BASE}/sim3d-work.html?task=gear${query}`, { waitUntil: "domcontentloaded", timeout: 120000 });
  await page.waitForFunction(() => window.__workReady, null, { timeout: 180000 });
  const settled = await page.evaluate(() => window.__work.settle());
  const rows = await page.evaluate(async () => {
    const { CARRIED, CASE_BACK } = await import("/src/sim3d/people/holdCase.js");
    const w = window.__work, Vector3 = w.partner.root.position.constructor, out = [];
    w.step(1);   // out of the seat and into the walk
    for (let i = 0; i < 12 * 60; i++) {
      w.step(1 / 60);
      const j = w.joints(), handle = w.monitor.handlePoint(), into = w.partner.root.getWorldMatrix().clone().invert();
      const local = (p) => { const v = Vector3.TransformCoordinates(new Vector3(...p), into); return [v.x, v.y, v.z]; };
      out.push({ j, handle: [handle.x, handle.y, handle.z], hip: local(j.P_Hips), hand: local(j.P_Hand_L), other: local(j.P_Hand_R), thigh: local(j.P_Thigh_L), knee: local(j.P_Shin_L), inner: CARRIED.x - CASE_BACK });
    }
    return out;
  });
  return { page, errors, settled, rows };
}

const { page, errors, settled, rows } = await run("");
check("the partner is walking", settled.mode === "going", JSON.stringify(settled));
const d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
// The right hand (rig L) on the handle, the whole walk: the palm is what the arm solver aims at the handle's middle.
const palm = (r) => { const e = r.j.P_LowerArm_L, h = r.j.P_Hand_L, n = d(h, e); return h.map((v, i) => v + ((v - e[i]) / n) * 0.05); };   // the palm is 5 cm past the wrist joint (the solver's forearm is 0.3 with the palm, the rig's 0.25 joint to joint)
const off = rows.map((r) => d(palm(r), r.handle));
check("the right palm stays on the handle (within 2.5 cm) through twelve seconds of walking", Math.max(...off) < 0.025, `${(Math.max(...off) * 100).toFixed(1)} cm at the worst`);
// It does not swing with the stride: relative to the hips the hand moves only as the trunk does; the free hand swings.
const rel = (k) => rows.map((r) => r[k][2] - r.hip[2]);
check("the carrying hand does not swing with the stride (under 8 cm fore and aft of the hips)", range(rel("hand")) < 0.08, `${(range(rel("hand")) * 100).toFixed(1)} cm`);
check("and the free hand does (over 15 cm), so the check is two-sided", range(rel("other")) > 0.15, `${(range(rel("other")) * 100).toFixed(1)} cm`);
// The case clears the leg: the inner face against the thigh joint line and the knee, in the walker's own frame.
const clear = Math.min(...rows.flatMap((r) => [r.inner - (r.thigh[0] + 0.085), r.inner - (r.knee[0] + 0.07)]));
console.log("  thigh min", (Math.min(...rows.map((r) => r.inner - (r.thigh[0] + 0.085))) * 100).toFixed(1), "knee min", (Math.min(...rows.map((r) => r.inner - (r.knee[0] + 0.07))) * 100).toFixed(1), "cm");
check("the case's inner face never goes into the leg (thigh radius 0.085, knee 0.07)", clear > 0, `${(clear * 100).toFixed(1)} cm at the least`);
check("the case hangs level and clear of the floor (the handle 0.8 to 0.95 m up)", rows.every((r) => r.handle[1] > 0.8 && r.handle[1] < 0.95), `${(Math.min(...rows.map((r) => r.handle[1]))).toFixed(2)} to ${(Math.max(...rows.map((r) => r.handle[1]))).toFixed(2)} m`);
check("no page errors", errors.length === 0, errors.slice(0, 2).join("; "));
await page.close(); await browser.close();
console.log(failed ? `${failed} FAILED` : "all passed");
process.exit(failed ? 1 : 0);
