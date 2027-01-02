// verifyThirdPerson.mjs: the on-foot third-person view is gone and first person stays. C on foot no
// longer switches camera or shows a body from behind; the first-person body (player/thirdPerson.js)
// is still drawn in the chosen build and EMS uniform. KeyC still cycles the vehicle views inside the cab.
//   PROXIMATE_URL=http://localhost:5395 SHOTS=/tmp/shots node tools/browser/verifyThirdPerson.mjs
import { chromium } from "playwright";

const BASE = (process.env.PROXIMATE_URL || "http://localhost:5395") + "/sim3d-pad.html?map=slice&cars=0&dispatch=0&scen=benignFaint";
const SHOTS = process.env.SHOTS || "";
const browser = await chromium.launch({ headless: !process.env.HEADED, executablePath: process.env.PROXIMATE_CHROMIUM || undefined,
  args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader"] });
let failed = 0;
const check = (n, ok, extra = "") => { console.log(`${ok ? "PASS" : "FAIL"} ${n} ${extra}`); if (!ok) failed++; };

for (const body of ["f", "m"]) {
  const page = await browser.newPage({ viewport: { width: 900, height: 700 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.addInitScript((b) => localStorage.setItem("proximate.avatar3d", JSON.stringify({ body: b, hair: "ponytail", outfit: "breton", height: 1.04, shapes: { build: 0.5 } })), body);
  await page.goto(BASE);
  const wait = (fn, arg = null, ms = 90000) => page.waitForFunction(fn, arg, { timeout: ms }).then(() => true, () => false);
  await wait(() => window.__proximate3d?.third && window.__proximate3d.call.state.phase !== "available", null, 200000);
  const thirdShape = await page.evaluate(() => {
    const t = window.__proximate3d.third;
    return { active: "active" in t, camera: "camera" in t };
  });
  check(`${body}: the player body has no third-person camera or active mode`, !thirdShape.active && !thirdShape.camera, JSON.stringify(thirdShape));
  await page.keyboard.press("KeyC");
  check(`${body}: C in the cab does not show a body view`, await page.evaluate(() => !("active" in window.__proximate3d.third)));
  await page.keyboard.press("KeyF");
  check(`${body}: gets out on foot`, await wait(() => window.__proximate3d.foot.active));
  const footCam = await page.evaluate(() => {
    const b = window.__proximate3d;
    return b.foot.camera === b.scene.activeCamera;
  });
  check(`${body}: first person is the on-foot camera`, footCam);
  await page.keyboard.press("KeyC");
  await page.waitForTimeout(200);
  const afterC = await page.evaluate(() => {
    const b = window.__proximate3d, s = b.scene;
    return { camera: s.activeCamera === b.foot.camera, active: "active" in b.third,
      body: s.meshes.some((m) => m.name.startsWith("self_") && m.isEnabled() && m.getTotalVertices() > 0) };
  });
  check(`${body}: C on foot does not switch to a body camera`, afterC.camera && !afterC.active, JSON.stringify(afterC));
  check(`${body}: the first-person body is still drawn`, afterC.body);
  const look = await page.evaluate(() => {
    const s = window.__proximate3d.scene, on = (re) => s.meshes.filter((m) => re.test(m.name) && m.isEnabled()).map((m) => m.name);
    return { outfits: [...new Set(on(/self_.*G_[a-z]+/).map((n) => /G_([a-z]+)/.exec(n)[1]))], hair: [...new Set(on(/self_.*H_[a-z]+/).map((n) => /H_([a-z]+)/.exec(n)[1]))] };
  });
  check(`${body}: wears the uniform only`, look.outfits.length === 1 && look.outfits[0] === "emsuniform", JSON.stringify(look.outfits));
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/third_${body}_stand.png` });
  await page.keyboard.press("KeyC");
  await page.keyboard.press("KeyC");
  await page.waitForTimeout(200);
  check(`${body}: repeated C on foot leaves first person unchanged`, await page.evaluate(() => window.__proximate3d.scene.activeCamera === window.__proximate3d.foot.camera));
  await page.evaluate(() => window.__proximate3d.toggleFoot());
  check(`${body}: getting back in leaves the foot camera`, await wait(() => { const b = window.__proximate3d; return !b.foot.active && b.scene.activeCamera !== b.foot.camera; }, null, 15000));
  check(`${body}: no page errors`, errors.length === 0, errors.slice(0, 3).join(" | "));
  await page.close();
}
await browser.close();
console.log(failed ? `${failed} FAILED` : "all passed");
process.exit(failed ? 1 : 0);
