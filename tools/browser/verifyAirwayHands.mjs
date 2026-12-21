// verifyAirwayHands.mjs: gloves go on and come off by the player's own hands, and a head tilt
// or jaw thrust puts both hands on the head, moves the head, gives the engine's own procedure,
// and lets go when another job takes the hands.
//   PROXIMATE_URL=http://localhost:5395 SHOTS=/tmp/shots node tools/browser/verifyAirwayHands.mjs
import { chromium } from "playwright";

const BASE = (process.env.PROXIMATE_URL || "http://localhost:5395") + "/sim3d-pad.html?map=slice&cars=0&dispatch=0";
const SHOTS = process.env.SHOTS || "";
const browser = await chromium.launch({ headless: !process.env.HEADED, executablePath: process.env.PROXIMATE_CHROMIUM || undefined,
  args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader"] });
let failed = 0;
const check = (n, ok, extra = "") => { console.log(`${ok ? "PASS" : "FAIL"} ${n} ${extra}`); if (!ok) failed++; };

const page = await browser.newPage({ viewport: { width: 900, height: 700 } });
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
await page.goto(`${BASE}&scen=od&timescale=1`);
const wait = (fn, arg = null, ms = 90000) => page.waitForFunction(fn, arg, { timeout: ms }).then(() => true, () => false);
await wait(() => window.__proximate3d?.scenePeople?.handsOn && window.__proximate3d.call.state.phase !== "available", null, 200000);
await page.keyboard.press("KeyF");
await wait(() => window.__proximate3d.foot.active);
// Kneeling at the top of the head, looking down the face.
await page.evaluate(() => {
  const b = window.__proximate3d, pt = b.scenePeople.patient, head = pt.joints.Head.getAbsolutePosition(), sp = pt.joints.Spine.getAbsolutePosition();
  const d = head.subtract(sp); d.y = 0; d.normalize();
  const from = { x: head.x + d.x * 0.7, z: head.z + d.z * 0.7 };
  b.foot.enter(from, Math.atan2(head.x - from.x, head.z - from.z));
  b.foot.pitch = Math.atan2(head.y - 1.63, 0.7);
});
await page.waitForTimeout(600);
const shot = async (name) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/airway_${name}.png` }); };
const ui = (id) => page.evaluate((id) => window.__proximate3d.sceneUi.run(id), id);
const child = (id, kid) => page.evaluate(([id, kid]) => window.__proximate3d.sceneUi.actions().find((a) => a.id === id).children().find((c) => c.id === kid).run(), [id, kid]);
// Each hand's color (the material is named by it) and distance from the patient's head.
const hands = () => page.evaluate(() => {
  const b = window.__proximate3d, h = b.scenePeople.handsOn, head = b.scenePeople.patient.joints.Head.getAbsolutePosition();
  return Object.fromEntries(["L", "R"].map((s) => [s, { on: h.props[s].n.isEnabled(), hex: h.props[s].hex,
    head: h.props[s].at ? h.props[s].at.subtract(head).length() : 9 }]));
});
// The way the face points (the head joint's local +z, in the world).
const face = () => page.evaluate(() => {
  const H = window.__proximate3d.scenePeople.patient.joints.Head; H.computeWorldMatrix(true);
  const m = H.getWorldMatrix().m, z = [m[8], m[9], m[10]], n = Math.hypot(...z);
  return z.map((v) => v / n);
});
const angle = (a, b) => Math.acos(Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2])));
const GLOVE = "#6B54B4";

// Gloves: bare to start; the left glove goes on first, then the right.
await ui("rouse");
await page.waitForTimeout(800);
let h = await hands();
check("hands are bare before gloves", h.L.hex !== GLOVE && h.R.hex !== GLOVE, `${h.L.hex} ${h.R.hex}`);
await page.waitForTimeout(3500);
await ui("gloves");
await page.waitForTimeout(1200);
h = await hands();
await shot("gloves_mid");
check("both hands in view pulling on the first glove", h.L.on && h.R.on);
check("neither glove on yet a second in", h.L.hex !== GLOVE && h.R.hex !== GLOVE, `${h.L.hex} ${h.R.hex}`);
await page.waitForTimeout(1800);
h = await hands();
check("left glove on halfway, right still bare", h.L.hex === GLOVE && h.R.hex !== GLOVE, `${h.L.hex} ${h.R.hex}`);
await page.waitForTimeout(2600);
h = await hands();
check("both gloves on", h.L.hex === GLOVE && h.R.hex === GLOVE);
check("gloves recorded", await page.evaluate(() => window.__proximate3d.sceneUi.events.some((e) => e.kind === "ppe" && e.id === "gloves" && e.on)));

// Head tilt, chin lift.
const rest = await face();
const tiltsBefore = await page.evaluate(() => window.__proximate3d.patientRt.state.doses.filter((d) => d.id === "headTilt").length);
await child("airway", "headTilt");
await page.waitForTimeout(1600);
h = await hands();
await shot("head_tilt");
const tilted = await face();
check("head tilt: both hands on the head", h.L.head < 0.25 && h.R.head < 0.25, `${h.L.head.toFixed(2)} ${h.R.head.toFixed(2)}`);
check("head tilt: the head moves", angle(rest, tilted) > 0.2, angle(rest, tilted).toFixed(2));
check("head tilt: the engine's procedure is given", await page.evaluate((n) => window.__proximate3d.patientRt.state.doses.filter((d) => d.id === "headTilt").length === n + 1, tiltsBefore));
check("head tilt: the airway is open", await page.evaluate(() => window.__proximate3d.patientRt.patient.airway === "clear"));

// Let go: the hands leave and the head goes back to where it lay.
await child("airway", "airway_off");
await page.waitForTimeout(2200);
h = await hands();
const after = await face();
check("let go: hands off the head", !(h.L.on && h.L.head < 0.25) && !(h.R.on && h.R.head < 0.25));
check("let go: the head goes back", angle(rest, after) < 0.12, angle(rest, after).toFixed(2));

// Jaw thrust: both hands at the angles of the jaw, the head brought midline but not tipped back.
await child("airway", "jawThrust");
await page.waitForTimeout(1600);
h = await hands();
await shot("jaw_thrust");
const jaw = await face();
check("jaw thrust: both hands on the head", h.L.head < 0.2 && h.R.head < 0.2, `${h.L.head.toFixed(2)} ${h.R.head.toFixed(2)}`);
check("jaw thrust: less extension than the head tilt", angle(jaw, tilted) > 0.15, angle(jaw, tilted).toFixed(2));
check("jaw thrust given", await page.evaluate(() => window.__proximate3d.patientRt.state.doses.some((d) => d.id === "jawThrust")));

// Another job takes the hands off the head; a partner's device does not.
await page.evaluate(() => window.__proximate3d.sceneUi.deviceOn("pulseox"));
check("a partner's device leaves the hold", await page.evaluate(() => window.__proximate3d.sceneUi.hands.airway === "jawThrust"));
await ui("pupils");
check("the player's next job lets go", await page.evaluate(() => window.__proximate3d.sceneUi.hands.airway === null));

// Gloves off: the left glove peeled first.
await page.waitForTimeout(3400);
await ui("gloves");
await page.waitForTimeout(1600);
h = await hands();
check("gloves off: left bare first", h.L.hex !== GLOVE && h.R.hex === GLOVE, `${h.L.hex} ${h.R.hex}`);
await page.waitForTimeout(1800);
h = await hands();
check("gloves off: both bare", h.L.hex !== GLOVE && h.R.hex !== GLOVE);

check("no page errors", errors.length === 0, errors.slice(0, 3).join(" | "));
await browser.close();
console.log(failed ? `${failed} failed` : "all passed");
process.exit(failed ? 1 : 0);
