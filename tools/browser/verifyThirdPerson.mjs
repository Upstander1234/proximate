// verifyThirdPerson.mjs: C on foot shows the player's own body from behind (player/thirdPerson.js), in
// the chosen build and the EMS uniform; it walks when the player walks, and C again, or getting back in,
// returns to the first-person or cab view.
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
  await page.keyboard.press("KeyC");
  check(`${body}: C in the cab does not switch to the body view`, !(await page.evaluate(() => window.__proximate3d.third.active)));
  await page.keyboard.press("KeyF");
  await wait(() => window.__proximate3d.foot.active);
  const door = await page.evaluate(() => { const p = window.__proximate3d.foot.position; return { x: p.x, z: p.z, yaw: window.__proximate3d.foot.yaw }; });
  await page.keyboard.press("KeyC");
  const shown = await wait(() => {
    const b = window.__proximate3d, s = b.scene;
    return b.third.active && s.activeCamera === b.third.camera && s.meshes.some((m) => m.name.startsWith("self_") && m.isEnabled() && m.getTotalVertices() > 0);
  }, null, 60000);
  check(`${body}: C on foot shows the body from behind`, shown);
  const look = await page.evaluate(() => {
    const s = window.__proximate3d.scene, on = (re) => s.meshes.filter((m) => re.test(m.name) && m.isEnabled()).map((m) => m.name);
    const b = window.__proximate3d, cam = b.third.camera.position, eye = b.foot.position;
    const root = s.transformNodes.concat(s.meshes).find((n) => n.name === "self");
    return { outfits: [...new Set(on(/self_.*G_[a-z]+/).map((n) => /G_([a-z]+)/.exec(n)[1]))], hair: [...new Set(on(/self_.*H_[a-z]+/).map((n) => /H_([a-z]+)/.exec(n)[1]))],
      back: Math.hypot(cam.x - eye.x, cam.z - eye.z), above: cam.y - eye.y, scale: root ? Math.abs(root.scaling.x) : 0 };
  });
  check(`${body}: wears the uniform only`, look.outfits.length === 1 && look.outfits[0] === "emsuniform", JSON.stringify(look.outfits));
  check(`${body}: the chosen hair only`, look.hair.length === 1 && look.hair[0] === "ponytail", JSON.stringify(look.hair));
  check(`${body}: the chosen height`, Math.abs(look.scale - 1.04) < 1e-6, String(look.scale));
  check(`${body}: the camera sits behind and above the head`, look.back > 0.3 && look.back < 2.6 && look.above > 0, JSON.stringify(look));
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/third_${body}_stand.png` });
  // Standing still the body is alive (people/standIdle.js): the weight goes over to one foot within a 14 s cycle, they breathe,
  // and the feet stay where they are.
  const at = () => page.evaluate(() => { const s = window.__proximate3d.scene, n = (k) => s.transformNodes.find((x) => x.name === k).getAbsolutePosition(); const h = n("self_Hips"), f = n("self_Foot_L"), g = n("self_Foot_R"), u = n("self_UpperArm_L"); return { h: [h.x, h.y, h.z], f: [f.x, f.y, f.z], g: [g.x, g.y, g.z], u: [u.x, u.y, u.z] }; });
  const still = [];
  for (let i = 0; i < 64; i++) { still.push(await at()); await page.waitForTimeout(250); }
  const span = (pick) => Math.max(...still.map(pick)) - Math.min(...still.map(pick));
  check(`${body}: standing still, the hips go over to one foot (3 to 9 cm)`, span((r) => Math.hypot(r.h[0] - still[0].h[0], r.h[2] - still[0].h[2])) > 0.03 && span((r) => Math.hypot(r.h[0] - still[0].h[0], r.h[2] - still[0].h[2])) < 0.09, `${(span((r) => Math.hypot(r.h[0] - still[0].h[0], r.h[2] - still[0].h[2])) * 100).toFixed(1)} cm`);
  check(`${body}: and the feet stay where they are (under 2 cm)`, Math.max(...["f", "g"].map((k) => Math.max(...still.map((r) => Math.hypot(r[k][0] - still[0][k][0], r[k][2] - still[0][k][2]))))) < 0.02, `${(Math.max(...["f", "g"].map((k) => Math.max(...still.map((r) => Math.hypot(r[k][0] - still[0][k][0], r[k][2] - still[0][k][2])))))*100).toFixed(1)} cm`);
  check(`${body}: the shoulders rise and fall with the breath (0.7 to 2.5 cm)`, span((r) => r.u[1] - r.h[1]) > 0.007 && span((r) => r.u[1] - r.h[1]) < 0.025, `${(span((r) => r.u[1] - r.h[1]) * 100).toFixed(1)} cm`);
  // Walk forward a second: the legs move.
  const legs = () => page.evaluate(() => { const q = window.__proximate3d.scene.transformNodes.find((n) => n.name === "self_Thigh_L")?.rotationQuaternion; return q ? [q.x, q.y, q.z, q.w] : null; });
  const before = await legs();
  await page.keyboard.down("KeyW");
  await page.waitForTimeout(1200);
  const during = await legs();
  await page.keyboard.up("KeyW");
  check(`${body}: the legs move when walking`, before && during && before.some((v, i) => Math.abs(v - during[i]) > 0.02), JSON.stringify({ before, during }));
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/third_${body}_walk.png` });
  await page.keyboard.press("KeyC");
  check(`${body}: C again goes back to first person`, await wait(() => { const b = window.__proximate3d; return !b.third.active && b.scene.activeCamera === b.foot.camera; }, null, 5000));
  await page.keyboard.press("KeyC");
  await wait(() => window.__proximate3d.third.active, null, 5000);
  // Back at the door (placing the player, as a door or the stairs do, keeps the body view), then in.
  await page.evaluate((d) => window.__proximate3d.foot.enter(d, d.yaw), door);
  check(`${body}: being placed keeps the body view`, await wait(() => { const b = window.__proximate3d; return b.third.active && b.scene.activeCamera === b.third.camera; }, null, 5000));
  await page.evaluate(() => window.__proximate3d.toggleFoot());
  check(`${body}: getting back in leaves the body view`, await wait(() => { const b = window.__proximate3d; return !b.foot.active && !b.third.active && b.scene.activeCamera !== b.third.camera; }, null, 15000));
  check(`${body}: no page errors`, errors.length === 0, errors.slice(0, 3).join(" | "));
  await page.close();
}
await browser.close();
console.log(failed ? `${failed} FAILED` : "all passed");
process.exit(failed ? 1 : 0);
