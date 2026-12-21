// verifyMonitor3d.mjs: the 3D monitor/defibrillator. Stowed in the truck, brought in by the partner,
// set down at the patient's side; its screen shows only the sensors put on; its ring offers its keys.
// Screenshots land in tools/browser/shots/monitor3d_*.png for a look at the model.
//   PROXIMATE_URL=http://localhost:5396 node tools/browser/verifyMonitor3d.mjs
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";

const URL_ = (process.env.PROXIMATE_URL || "http://localhost:5396") + "/sim3d-pad.html?map=slice&cars=0&dispatch=0&timescale=4";
const OUT = new URL("./shots/", import.meta.url).pathname; mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ headless: !process.env.HEADED, executablePath: process.env.PROXIMATE_CHROMIUM || undefined,
  args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader"] });
const page = await browser.newPage({ viewport: { width: 1100, height: 700 } });
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
page.on("framenavigated", (f) => { if (f === page.mainFrame()) console.log("navigated:", f.url()); });
process.on("exit", () => { if (errors.length) console.log("page errors:", errors.join(" | ")); });
let failed = 0;
const check = (name, ok, extra = "") => { console.log(`${ok ? "PASS" : "FAIL"} ${name} ${extra}`); if (!ok) failed++; };
const wait = (fn, ms = 120000) => page.waitForFunction(fn, null, { timeout: ms }).then(() => true, () => false);

await page.goto(URL_);
await wait(() => window.__proximate3d?.partnerMover && window.__proximate3d.call?.state.phase !== "available");
check("monitor starts stowed", await page.evaluate(() => window.__proximate3d.monitor?.where === "stowed"));

const shot = async (name, place, arg) => {
  await page.evaluate(place, arg);
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${OUT}monitor3d_${name}.png` });
};
await page.evaluate(() => { window.__freezeCam = false; });
await page.keyboard.press("KeyF");
await wait(() => window.__proximate3d.foot.active && window.__proximate3d.partnerMover.mode !== "seat");
// Walk the player in (the partner follows the path), set the bag down by the patient.
await page.evaluate(() => {
  const b = window.__proximate3d, pt = b.scenePeople.patient, at = pt.joints.Spine.getAbsolutePosition();
  b.foot.enter({ x: at.x + 1.0, z: at.z }, -Math.PI / 2);
  b.kit.setDown(at.x + 0.9, at.z + 0.6, pt.root.position.y);
});
await wait(() => { const b = window.__proximate3d, at = b.scenePeople.patient.joints.Spine.getAbsolutePosition(), p = b.partnerMover.position; return Math.hypot(p.x - at.x, p.z - at.z) < 4; });
// Sensor entries are not offered while the monitor is still in the truck.
const before = await page.evaluate(() => { const b = window.__proximate3d; b.menu.open({ onFoot: true, mesh: b.scenePeople.patient.root.getChildMeshes()[0], distance: 1 }); const l = b.menu.labels(); b.menu.close(); return l; });
check("no monitor branch before it is here", !before.some((l) => /^Monitor/.test(l)), before.join(", "));
check("sensors refused from the truck", await page.evaluate(() => window.__proximate3d.sensorToggle("spo2") === false));
const said = await page.evaluate(() => window.__proximate3d.orderPartner("fetchMonitor").say);
console.log(said);
check("partner sets off", /monitor/i.test(said));
check("partner brings it in", await wait(() => window.__proximate3d.monitor.where === "down" && !window.__proximate3d.partner.job, 240000));
const near = await page.evaluate(() => { const b = window.__proximate3d, a = b.monitor.position(), p = b.scenePeople.patient.root.getAbsolutePosition(); return Math.hypot(a.x - p.x, a.z - p.z); });
check("it is down at the patient's side", near < 2.5, near.toFixed(2) + " m");
console.log(await page.evaluate(() => { const b = window.__proximate3d, f = (v) => `${v.x.toFixed(1)},${v.y.toFixed(1)},${v.z.toFixed(1)}`;
  return `monitor ${f(b.monitor.position())} root ${f(b.scenePeople.patient.root.getAbsolutePosition())} spine ${f(b.scenePeople.patient.joints.Spine.getAbsolutePosition())} partner ${f(b.partnerMover.position)} player ${f(b.foot.position)}`; }));
console.log(await page.evaluate(() => window.__proximate3d.call.log.slice(-4).map((l) => l.text).join("\n")));

// The monitor's own ring.
const ring = await page.evaluate(() => { const b = window.__proximate3d; const p = b.monitor.position(); b.foot.enter({ x: p.x + 0.9, z: p.z }, -Math.PI / 2);
  b.menu.open({ onFoot: true, mesh: b.monitor.root.getChildMeshes()[0], distance: 1 }); const l = b.menu.labels(); b.menu.close(); return l; });
check("monitor ring offers its keys", ring.some((l) => /power key/.test(l)) && ring.some((l) => /silence/.test(l)), ring.join(", "));
// Dark until powered: attach first, nothing drawn.
await page.evaluate(() => { const b = window.__proximate3d, at = b.scenePeople.patient.joints.Spine.getAbsolutePosition(); b.foot.enter({ x: at.x + 1.0, z: at.z }, -Math.PI / 2); });
const ptRing = await page.evaluate(() => { const b = window.__proximate3d; b.menu.open({ onFoot: true, mesh: b.scenePeople.patient.root.getChildMeshes()[0], distance: 1 }); const l = b.menu.labels(); b.menu.close(); return l; });
check("patient ring has the monitor branch", ptRing.some((l) => /^Monitor/.test(l)), ptRing.join(", "));
await page.evaluate(() => window.__proximate3d.sensorToggle("spo2"));
await page.waitForTimeout(2000);
check("off: dark screen", await page.evaluate(() => window.__proximate3d.lastMonitorFrame.screen.on === false));
await page.evaluate(() => window.__proximate3d.monitorPress("power"));
await page.waitForTimeout(500);
check("on with probe only: no ECG, no cuff", await page.evaluate(() => { const s = window.__proximate3d.lastMonitorFrame.screen; return s.on && s.spo2 && !s.ecg && !s.nibp; }));
check("SpO2 acquires", await wait(() => window.__proximate3d.lastMonitorFrame.screen.spo2?.spo2 != null, 60000));
await page.evaluate(() => { const b = window.__proximate3d; b.sensorToggle("ecg"); b.sensorToggle("nibp"); b.monitorPress("nibp"); });
check("ECG rate appears", await wait(() => window.__proximate3d.lastMonitorFrame.screen.ecg?.hr != null, 60000));
check("cuff lands a pressure", await wait(() => window.__proximate3d.lastMonitorFrame.screen.nibp?.reading?.sys != null, 90000));
check("readings reach the handoff record", await wait(() => window.__proximate3d.sceneUi.observed().bp != null, 30000));
check("ECG electrodes mark the leads device", await page.evaluate(() => !!window.__proximate3d.patientRt.state.devices.leads));
const cables = await page.evaluate(() => ["ecg", "spo2", "nibp"].map((id) => window.__proximate3d.scene.getMeshByName(`mon_cable_${id}`)?.isEnabled() ?? false));
check("three cables trail to the patient", cables.every(Boolean), JSON.stringify(cables));
await page.waitForTimeout(3000);
const frame = await page.evaluate(() => JSON.stringify(window.__proximate3d.lastMonitorFrame.screen));
console.log(frame);
check("screen names no rhythm", !/sinus|fibril|tachy|brady|asystole|VF|VT/i.test(frame));

// Close-ups: the player stands back from the case and looks down at it, the lens zoomed in.
const look = ([dirLocal, dist, fov]) => {
  const b = window.__proximate3d, p = b.monitor.position(), V = p.constructor, cam = b.scene.activeCamera;
  const out = V.TransformNormal(new V(...dirLocal), b.monitor.root.getWorldMatrix()); out.y = 0; out.normalize();
  const eye = p.add(out.scale(dist));
  b.foot.enter({ x: eye.x, z: eye.z }, Math.atan2(p.x - eye.x, p.z - eye.z));
  b.foot.pitch = -Math.atan2(1.63 - 0.15, dist);
  cam.fov = fov; cam.minZ = 0.05;
};
await shot("front", look, [[0, 0, 1], 1.2, 0.3]);
await shot("side", look, [[-0.7, 0, 0.7], 1.2, 0.35]);
await shot("scene", look, [[0.2, 0, 1], 2.2, 0.9]);
check("no page errors", !errors.length, errors.join(" | "));
await browser.close();
console.log(failed ? `${failed} failed` : "all passed");
process.exit(failed ? 1 : 0);
