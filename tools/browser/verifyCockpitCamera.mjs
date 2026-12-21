// verifyCockpitCamera.mjs: the first-person eye stays fixed in the cab while the
// ambulance accelerates, and the parked ambulance does not creep. Regression for
// scene.render() running an extra Havok step after the camera was placed (the eye
// trailed the cab by one frame, 0.27 m at 16 m/s, and slid into the bulkhead).
// Needs the dev server: PROXIMATE_URL (default http://127.0.0.1:5391).
import { chromium } from "playwright";

const URL = (process.env.PROXIMATE_URL ?? "http://127.0.0.1:5391") + "/sim3d-pad.html?map=slice&cars=0&dispatch=999";
let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };

const b = await chromium.launch({ headless: true, executablePath: process.env.PROXIMATE_CHROMIUM || undefined, args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const pg = await b.newPage({ viewport: { width: 1000, height: 640 } });
const errs = [];
pg.on("pageerror", (e) => errs.push(e.message));
await pg.goto(URL, { waitUntil: "load" });
await pg.waitForFunction(() => window.__proximate3d, null, { timeout: 120000 });
await pg.waitForTimeout(1000);
// Record, after each render, the camera's position in the chassis frame as drawn.
await pg.evaluate(() => {
  const P = window.__proximate3d; window.__eye = [];
  P.scene.onAfterRenderObservable.add(() => {
    const ch = P.vehicle.mesh, cam = P.scene.activeCamera, e = ch.computeWorldMatrix(true).clone().invert().m, v = cam.position;
    window.__eye.push({ v: P.vehicle.forwardSpeed(), x: v.x * e[0] + v.y * e[4] + v.z * e[8] + e[12], y: v.x * e[1] + v.y * e[5] + v.z * e[9] + e[13], z: v.x * e[2] + v.y * e[6] + v.z * e[10] + e[14], px: ch.position.x, pz: ch.position.z });
  });
});
await pg.waitForTimeout(3000);
const parked = await pg.evaluate(() => { const a = window.__eye, f = a[0], l = a[a.length - 1]; return Math.hypot(l.px - f.px, l.pz - f.pz); });
check("parked ambulance holds still over 3 s", parked < 0.02, `moved ${parked.toFixed(3)} m`);
await pg.evaluate(() => { window.__eye.length = 0; });
await pg.keyboard.down("KeyW"); await pg.waitForTimeout(6000); await pg.keyboard.up("KeyW");
const r = await pg.evaluate(() => {
  const a = window.__eye, f = a[0];
  let worst = 0; for (const o of a) worst = Math.max(worst, Math.hypot(o.x - f.x, o.y - f.y, o.z - f.z));
  return { worst, vmax: Math.max(...a.map((o) => o.v)) };
});
check("accelerated to over 10 m/s", r.vmax > 10, `${r.vmax.toFixed(1)} m/s`);
check("eye stays within 1 cm of its seat while accelerating", r.worst < 0.01, `worst ${(r.worst * 100).toFixed(2)} cm`);
check("no page errors", errs.length === 0, errs.slice(0, 3).join(" | "));
console.log(`${pass} passed, ${fail} failed`);
await b.close();
process.exit(fail ? 1 : 0);
