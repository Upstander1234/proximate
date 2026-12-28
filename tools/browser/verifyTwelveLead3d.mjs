// verifyTwelveLead3d.mjs: the hands-on 12-lead in the 3D call. The monitor is set beside the
// patient, the ten electrodes are clicked onto the drawn body with the mouse, one is peeled and
// moved, and the printout comes up and goes away. Screenshots land in tools/browser/shots/ecg12_*.png.
//   PROXIMATE_URL=http://localhost:5396 node tools/browser/verifyTwelveLead3d.mjs
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";
import { V_SITES, STANDARD_LIMBS } from "../../src/twelveLeadElectrodes.js";

const URL_ = (process.env.PROXIMATE_URL || "http://localhost:5396") + "/sim3d-pad.html?map=slice&cars=0&dispatch=0&timescale=4";
const OUT = new URL("./shots/", import.meta.url).pathname; mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ headless: !process.env.HEADED, executablePath: process.env.PROXIMATE_CHROMIUM || undefined,
  args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--no-sandbox"] });
const page = await browser.newPage({ viewport: { width: 1200, height: 760 } });
page.setDefaultTimeout(180000);
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
let failed = 0;
const check = (name, ok, extra = "") => { console.log(`${ok ? "PASS" : "FAIL"} ${name} ${extra}`); if (!ok) failed++; };
const wait = (fn, ms = 180000) => page.waitForFunction(fn, null, { timeout: ms }).then(() => true, () => false);
const shot = async (name) => { await page.waitForTimeout(1500); await page.screenshot({ path: `${OUT}ecg12_${name}.png` }); };

await page.goto(URL_);
await wait(() => window.__proximate3d?.ecg12 && window.__proximate3d.call?.state.phase !== "available");
await page.keyboard.press("KeyF");
await wait(() => window.__proximate3d.foot.active);
await page.evaluate(() => {
  const b = window.__proximate3d, pt = b.scenePeople.patient, at = pt.joints.Spine.getAbsolutePosition();
  b.foot.enter({ x: at.x + 1.0, z: at.z }, -Math.PI / 2);
  b.monitor.setDown(at.x + 0.8, at.z + 0.3, pt.root.position.y, at);
});
const ring = await page.evaluate(() => { const b = window.__proximate3d; b.menu.open({ onFoot: true, mesh: b.monitor.root.getChildMeshes()[0], distance: 1 }); const l = b.menu.labels(); b.menu.close(); return l; });
check("monitor ring offers the printout key", ring.includes("Print a 12-lead"), ring.join(", "));
await page.evaluate(() => window.__proximate3d.monitorPress("power"));
check("printing with nothing on is refused", await page.evaluate(() => { const b = window.__proximate3d; return b.ecg12.print() === false && !b.ecg12.acquiring; }));
check("placing starts", await page.evaluate(() => window.__proximate3d.ecg12.place() && window.__proximate3d.ecg12.hands.active));
await shot("start");

const click = async (e) => {
  const p = await page.evaluate((at) => window.__proximate3d.ecg12.hands.screenPoint(at), e);
  await page.mouse.move(p.x, p.y);
  await page.mouse.down(); await page.mouse.up();
};
const stick = async (id, e) => { await page.click(`[data-electrode="${id}"]`); await click(e); };
const placed = () => page.evaluate(() => window.__proximate3d.ecg12.hands.electrodes());
for (const id of ["RA", "LA", "RL", "LL"]) await stick(id, STANDARD_LIMBS[id]);
let now = await placed();
check("four limb electrodes go on by hand", ["RA", "LA", "RL", "LL"].every((id) => now[id]?.part === STANDARD_LIMBS[id].part), JSON.stringify(now));
check("the monitor has its ECG once they are on", await page.evaluate(() => window.__proximate3d.monitor.logic.isAttached("ecg") && !!window.__proximate3d.patientRt.state.devices.leads));
await page.click("text=Lean in");
await page.waitForTimeout(1500);
for (const [id, s] of Object.entries(V_SITES)) await stick(id, { part: "torso", ...s });
now = await placed();
const off = Object.entries(V_SITES).map(([id, s]) => (now[id] ? Math.hypot(now[id].s - s.s, now[id].y - s.y) : 1));
check("six chest electrodes land where they were clicked", off.every((d) => d < 0.006), off.map((d) => d.toFixed(4)).join(" "));
await shot("chest");
// A fingertip over a rib and over a space.
const feel = async (s, y) => { const p = await page.evaluate((at) => window.__proximate3d.ecg12.hands.screenPoint(at), { part: "torso", s, y }); await page.mouse.move(p.x, p.y); return page.evaluate(() => document.querySelector("[data-twelve-lead] div").textContent); };
check("the fingers feel a rib", (await feel(-0.06, -0.122)) === "A rib", await feel(-0.06, -0.122));
// Peel V4 and put it too high.
await click({ part: "torso", ...V_SITES.V4 });
check("a stuck one peels off into the fingers", await page.evaluate(() => window.__proximate3d.ecg12.hands.held === "V4" && !window.__proximate3d.ecg12.hands.electrodes().V4));
await click({ part: "torso", s: 0.095, y: -0.15 });
check("and goes back on somewhere else", Math.abs((await placed()).V4.y + 0.15) < 0.006);
// A controller: the next wire with a shoulder button (a key), its stick moves a pointer, its grip sticks.
await page.evaluate((at) => {
  const h = window.__proximate3d.ecg12.hands, to = h.screenPoint(at), r = document.querySelector("canvas").getBoundingClientRect();
  h.peel("V6");
  const mouse = (type, extra = {}) => { const e = new MouseEvent(type, { bubbles: true, cancelable: true, button: 0 }); for (const [k, v] of Object.entries(extra)) Object.defineProperty(e, k, { value: v }); document.body.dispatchEvent(e); };
  dispatchEvent(new KeyboardEvent("keydown", { code: "KeyE" }));
  mouse("mousemove", { movementX: to.x - (r.left + r.width / 2), movementY: to.y - (r.top + r.height * 0.4) });
  mouse("mousedown");
}, { part: "torso", ...V_SITES.V6 });
check("a controller sticks the next wire where its pointer is", Math.abs(((await placed()).V6?.s ?? 0) - V_SITES.V6.s) < 0.01);
await page.click("text=Sit back");
await shot("all");
await page.click('[data-electrode="V6"]');
await page.keyboard.press("Escape");
check("Escape first drops what is held", await page.evaluate(() => window.__proximate3d.ecg12.hands.active && !window.__proximate3d.ecg12.hands.held && !window.__proximate3d.pause.open));
await page.keyboard.press("Escape");
check("Escape again ends, without pausing", await page.evaluate(() => !window.__proximate3d.ecg12.hands.active && !window.__proximate3d.pause.open));
check("the player's view is back", await page.evaluate(() => window.__proximate3d.scene.activeCamera.name !== "ecg12Cam"));
// V6 was peeled by taking it from the strip: its lead prints flat.
check("printing starts", await page.evaluate(() => window.__proximate3d.ecg12.print() === true));
check("the paper comes up", await wait(() => window.__proximate3d.ecg12.paperOpen && document.querySelector("[data-twelve-lead-paper] svg")));
await shot("paper");
check("the call record has it", await page.evaluate(() => window.__proximate3d.callEvents.some((e) => e.what === "ecg12")));
await page.keyboard.press("Escape");
check("Escape puts the paper down, without pausing", await wait(() => !window.__proximate3d.ecg12.paperOpen && !document.querySelector("[data-twelve-lead-paper]") && !window.__proximate3d.pause.open, 20000));
await page.evaluate(() => window.__proximate3d.monitorAction());
now = await page.evaluate(() => window.__proximate3d.ecg12.hands.electrodes());
check("picking the monitor up takes the electrodes off", Object.keys(now).length === 0 && await page.evaluate(() => !window.__proximate3d.monitor.logic.isAttached("ecg")), JSON.stringify(now));
check("no page errors", errors.length === 0, errors.join(" | "));
await browser.close();
console.log(failed ? `${failed} FAILED` : "all passed");
process.exit(failed ? 1 : 0);
