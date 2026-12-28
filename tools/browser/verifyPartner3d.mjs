// verifyPartner3d.mjs: the 3D partner gets out with the player, follows, refuses what they cannot
// do, walks to the patient and does ordered tasks with the same crew rules as the 2D game.
//   PROXIMATE_URL=http://localhost:5395 node tools/browser/verifyPartner3d.mjs
import { chromium } from "playwright";

const URL_ = (process.env.PROXIMATE_URL || "http://localhost:5395") + "/sim3d-pad.html?map=slice&cars=0&dispatch=0&timescale=4";
const browser = await chromium.launch({ headless: !process.env.HEADED, executablePath: process.env.PROXIMATE_CHROMIUM || undefined,
  args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader"] });
const page = await browser.newPage({ viewport: { width: 1100, height: 700 } });
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
let failed = 0;
const check = (name, ok, extra = "") => { console.log(`${ok ? "PASS" : "FAIL"} ${name} ${extra}`); if (!ok) failed++; };
const wait = (fn, ms = 120000) => page.waitForFunction(fn, null, { timeout: ms }).then(() => true, () => false);

await page.goto(URL_);
await wait(() => window.__proximate3d?.partnerMover && window.__proximate3d.call?.state.phase !== "available");
const P = () => window.__proximate3d;
check("partner starts in the cab", await page.evaluate(() => window.__proximate3d.partnerMover.mode === "seat"));
const seatRefusal = await page.evaluate(() => { const b = window.__proximate3d; return b.partner.refusal("vitals"); });
check("no order is in flight", await page.evaluate(() => !window.__proximate3d.partner.job), String(seatRefusal ?? ""));

await page.keyboard.press("KeyF");
await wait(() => window.__proximate3d.foot.active && window.__proximate3d.partnerMover.mode !== "seat");
check("partner gets out with the player", await page.evaluate(() => window.__proximate3d.partnerMover.mode !== "seat"));

// Stand the player beside the patient with the bag, and let the partner catch up.
await page.evaluate(() => {
  const b = window.__proximate3d, pt = b.scenePeople.patient, at = pt.joints.Spine.getAbsolutePosition();
  b.foot.enter({ x: at.x + 1.0, z: at.z }, -Math.PI / 2);
  // The truck is streets away on this map, so the partner and the monitor are put here too.
  b.partnerMover.place(at.x + 1.8, at.z, -Math.PI / 2);
  b.bagsDown(at.x + 0.9, at.z + 0.6, pt.root.position.y);
  b.monitor.setDown(at.x - 0.9, at.z + 0.6, pt.root.position.y, at);
});
await wait(() => {
  const b = window.__proximate3d, at = b.scenePeople.patient.joints.Spine.getAbsolutePosition(), p = b.partnerMover.position;
  return Math.hypot(p.x - at.x, p.z - at.z) < 4;
});
const order = (id) => page.evaluate((i) => window.__proximate3d.orderPartner(i).say, id);
const done = () => wait(() => !window.__proximate3d.partner.job);

console.log(await order("assessPupils"));
check("partner kneels to the work", await wait(() => window.__proximate3d.partnerMover.mode === "working"));
check("a second order is refused while busy", /busy/i.test(await order("vitals")));
await done();
console.log(await order("attachPulseOx"));
await done();
const ox = await page.evaluate(() => ({ dev: !!window.__proximate3d.patientRt.state.devices.pulseox }));
const oxShown = await wait(() => window.__proximate3d.sceneUi.observed().spo2 != null, 60000);
check("the partner's pulse ox reads on the player's monitor", ox.dev && oxShown);
console.log(await order("vitals"));
await done();
check("called-out vitals reach the handoff record", await page.evaluate(() => window.__proximate3d.sceneUi.observed().rr != null));
console.log(await order("bvm"));
await done();
check("bagging is a dose in the engine", await page.evaluate(() => window.__proximate3d.patientRt.state.doses.some((d) => d.id === "bvm")));
check("a second bagger is refused", /already/i.test(await order("bvm")));
console.log(await page.evaluate(() => window.__proximate3d.call.log.slice(-10).map((l) => l.text).join("\n")));
// Face each wall of the room from 0.3 m and put the bag down: it must stay out of the wall.
const inWall = await page.evaluate(() => {
  const b = window.__proximate3d, at = b.scenePeople.patient.joints.Spine.getAbsolutePosition(), V = at.constructor;
  const cast = (o, d, len) => { const r = b.scene.activeCamera.getForwardRay(len); r.origin = o; r.direction = d; return b.scene.pickWithRay(r, (m) => m.checkCollisions && m.isEnabled()); };
  const bad = []; let walls = 0;
  for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const hit = cast(new V(at.x, 0.9, at.z), new V(dx, 0, dz), 4);
    if (!hit?.hit) continue;
    walls++;
    b.foot.enter({ x: at.x + dx * (hit.distance - 0.3), z: at.z + dz * (hit.distance - 0.3) }, Math.atan2(dx, dz));
    if (b.kit.where !== "carried") b.kit.carry();
    b.kitAction();
    const p = b.kit.position();
    for (const [ex, ez] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const h = cast(new V(p.x, p.y + 0.15, p.z), new V(ex, 0, ez), 0.27);
      if (h?.hit) bad.push(`wall ${dx},${dz}: ${h.distance.toFixed(2)} m`);
    }
  }
  return { walls, bad };
});
check("the bag never comes to rest inside a wall", inWall.walls > 1 && !inWall.bad.length, JSON.stringify(inWall));
check("no page errors", !errors.length, errors.join(" | "));
await browser.close();
console.log(failed ? `${failed} failed` : "all passed");
process.exit(failed ? 1 : 0);
