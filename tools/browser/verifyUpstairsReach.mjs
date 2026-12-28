// verifyUpstairsReach.mjs: on scene in the upstairs flat, the patient is within reach of the ring.
// Needs the dev server (PROXIMATE_URL).
import { chromium } from "playwright";

const URL = process.env.PROXIMATE_URL ?? "http://127.0.0.1:5391";
const b = await chromium.launch({ headless: true, executablePath: process.env.PROXIMATE_CHROMIUM || undefined,
  args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--no-sandbox"] });
const pg = await b.newPage({ viewport: { width: 800, height: 500 } });
await pg.goto(`${URL}/sim3d-pad.html?onscene=od&cars=0&peds=0`, { waitUntil: "load" });
await pg.waitForFunction(() => !!window.__proximate3d?.foot?.active, null, { timeout: 420000 });
await pg.waitForTimeout(5000);
const r = await pg.evaluate(() => {
  const h = window.__proximate3d, p = h.scenePeople.patient.joints.Spine.getAbsolutePosition(), f = h.foot.position;
  // Shoulder height as call3d.js takes it (1.4 m above the floor the player stands on), from a
  // normal kneeling distance of 1 m.
  return { rise: Math.abs(p.y - (f.y - 1.63 + 1.4)), riseBefore: Math.abs(p.y - 1.4), reach: h.sceneUi.reach };
});
console.log(JSON.stringify(r));
const ok = Math.hypot(1, r.rise) <= r.reach;
console.log(ok ? "PASS the patient upstairs is in reach" : "FAIL the patient is out of reach");
await b.close();
process.exit(ok ? 0 : 1);
