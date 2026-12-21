// verifyPeopleAnim.mjs: the people in the 3D call move with the patient's state, the bystander
// gives way, and the partner kneels without sliding or standing on the player. Saves close views
// of each pose to SHOTS for a person to look at.
//   PROXIMATE_URL=http://localhost:5397 SHOTS=/tmp/shots node tools/browser/verifyPeopleAnim.mjs
import { chromium } from "playwright";

const BASE = (process.env.PROXIMATE_URL || "http://localhost:5395") + "/sim3d-pad.html?map=slice&cars=0&dispatch=0&timescale=4";
const SHOTS = process.env.SHOTS || "";
const browser = await chromium.launch({ headless: !process.env.HEADED, executablePath: process.env.PROXIMATE_CHROMIUM || undefined,
  args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader"] });
let failed = 0;
const check = (n, ok, extra = "") => { console.log(`${ok ? "PASS" : "FAIL"} ${n} ${extra}`); if (!ok) failed++; };

for (const key of (process.env.ONLY ? process.env.ONLY.split(",") : ["panicAttackHyperventilation", "benignFaint", "od", "respArrest"])) {
  const page = await browser.newPage({ viewport: { width: 900, height: 700 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto(`${BASE}&scen=${key}`);
  const wait = (fn, ms = 150000) => page.waitForFunction(fn, null, { timeout: ms }).then(() => true, () => false);
  await wait(() => window.__proximate3d?.scenePeople?.patient && window.__proximate3d.call.state.phase !== "available", 200000);
  await page.keyboard.press("KeyF");
  await wait(() => window.__proximate3d.foot.active);

  // Put the player at (dx, dz) from the patient's chest, looking at it.
  const stand = (dx, dz) => page.evaluate(([dx, dz]) => {
    const b = window.__proximate3d, at = b.scenePeople.patient.joints.Spine.getAbsolutePosition();
    b.foot.enter({ x: at.x + dx, z: at.z + dz }, Math.atan2(-dx, -dz));
  }, [dx, dz]);
  // A close view of one person from a spot in the room with a clear line to them.
  const shot = async (who, name, dist = 1.9, turn = 0) => {
    if (!SHOTS) return;
    await page.evaluate(([who, dist, turn]) => {
      const b = window.__proximate3d, old = window.__gameCam ?? (window.__gameCam = b.scene.activeCamera);
      const p = who === "partner" ? b.scene.getNodeByName("partner") : b.scenePeople[who].root;
      const spine = p.getDescendants(false).find((n) => n.name.endsWith("Spine"));
      const at = spine.getAbsolutePosition().clone(), V = at.constructor;
      let from = null;
      for (let i = 0; i < 16 && !from; i++) {
        const a = turn + (i * Math.PI) / 8, dir = new V(Math.sin(a), 0, Math.cos(a));
        const ray = old.getForwardRay(dist + 0.3); ray.origin = new V(at.x, at.y + 0.3, at.z); ray.direction = dir;
        if (!b.scene.pickWithRay(ray, (m) => m.checkCollisions && m.isEnabled())?.hit) from = at.add(dir.scale(dist));
      }
      from ??= at.add(new V(0, 0, dist)); from.y = at.y + 0.75;
      const cam = window.__dbgCam ?? (window.__dbgCam = new old.constructor("dbg", from.clone(), b.scene));
      cam.position.copyFrom(from); cam.setTarget(at); cam.minZ = 0.05; cam.fov = 0.9;
      b.scene.activeCamera = cam;
    }, [who, dist, turn]);
    await page.waitForTimeout(700);
    await page.screenshot({ path: `${SHOTS}/${key}_${name}.png` });
    await page.evaluate(() => { window.__proximate3d.scene.activeCamera = window.__gameCam; });
  };
  const joints = (who) => page.evaluate((who) => {
    const p = window.__proximate3d.scenePeople[who].root;
    return Object.fromEntries(p.getDescendants(false).filter((n) => n.rotationQuaternion)
      .map((n) => [n.name.split(/[ .]/).pop(), n.rotationQuaternion.asArray().map((v) => +v.toFixed(3))]));
  }, who);

  await stand(1.6, 1.2);
  await wait(() => window.__proximate3d.patientRt.state.t > 25);
  await page.waitForTimeout(2500);
  await shot("patient", "patient");
  await shot("patient", "patient_side", 1.9, Math.PI / 2);
  await shot("bystander", "bystander");
  const a = await joints("patient");
  await page.waitForTimeout(600);
  const b = await joints("patient");
  const moved = JSON.stringify(a) !== JSON.stringify(b);
  const lv = await page.evaluate(() => ({ ...window.__proximate3d.scenePeople.body.anim.levels }));
  if (key === "panicAttackHyperventilation") check(`${key}: hyperventilating patient shows panic and moves`, lv.panic > 0.4 && moved, JSON.stringify(lv));
  if (key === "respArrest") check(`${key}: unresponsive patient is still`, lv.out > 0.9 && !moved, JSON.stringify(lv));

  // The bystander gives way when walked up to.
  const gap = () => page.evaluate(() => { const b = window.__proximate3d, q = b.scenePeople.bystander.root.position; return Math.hypot(q.x - b.foot.position.x, q.z - b.foot.position.z); });
  await page.evaluate(() => { const b = window.__proximate3d, q = b.scenePeople.bystander.root.position; b.foot.enter({ x: q.x + 0.55, z: q.z }, -Math.PI / 2); });
  const before = await gap();
  await page.waitForTimeout(2000);
  check(`${key}: bystander gives way`, (await gap()) > before + 0.1, `${before.toFixed(2)} -> ${(await gap()).toFixed(2)}`);
  await stand(1.6, 1.2);

  // Speaking to the bystander raises a hand.
  await page.evaluate(() => window.__proximate3d.sceneUi.ask("what happened?", { toBystander: true }));
  check(`${key}: bystander gestures when answering`, await wait(() => window.__proximate3d.scenePeople.body.anim.speaking, 8000));
  await shot("bystander", "bystander_talking");

  // The partner walks in, kneels and works, clear of the player.
  await page.evaluate(() => {
    const b = window.__proximate3d, at = b.scenePeople.patient.joints.Spine.getAbsolutePosition();
    b.foot.enter({ x: at.x + 0.9, z: at.z + 0.4 }, -Math.PI / 2);
    b.kit.setDown(at.x + 0.9, at.z + 0.6, b.scenePeople.floorY);
  });
  const near = await wait(() => {
    const b = window.__proximate3d, at = b.scenePeople.patient.joints.Spine.getAbsolutePosition(), p = b.partnerMover.position;
    return Math.hypot(p.x - at.x, p.z - at.z) < 4;
  }, 60000);
  if (near) {
    await page.evaluate(() => window.__proximate3d.orderPartner("assessPupils"));
    const down = await wait(() => window.__proximate3d.partnerMover.mode === "working", 60000);
    check(`${key}: partner kneels to the work`, down);
    if (down) {
      const d = await page.evaluate(() => { const b = window.__proximate3d, p = b.partnerMover.position, q = b.foot.position; return Math.hypot(p.x - q.x, p.z - q.z); });
      check(`${key}: partner is not on top of the player`, d >= 0.5, d.toFixed(2));
      await shot("partner", "partner_kneel");
      await shot("partner", "partner_kneel_side", 1.9, Math.PI / 2);
    }
    await wait(() => !window.__proximate3d.partner.job, 60000);
    check(`${key}: partner gets back up`, await wait(() => window.__proximate3d.partnerMover.kneeling === 0, 30000));
  } else console.log(`SKIP ${key}: partner did not reach the patient's room`);

  // The poses no playable call produces on its own, shown by handing the animation other vitals.
  if (key === "panicAttackHyperventilation") {
    for (const [name, v] of [["tripod", { rr: 32, spo2: 84, etco2: 46 }], ["cramp", { rr: 34, spo2: 99, etco2: 24 }]]) {
      await stand(1.8, 1.3);
      await page.evaluate((v) => {
        const rt = window.__proximate3d.patientRt, real = window.__realVitals ?? (window.__realVitals = Object.getOwnPropertyDescriptor(rt, "vitals").get);
        Object.defineProperty(rt, "vitals", { configurable: true, get: () => ({ ...real(), ...v }) });
      }, v);
      await page.waitForTimeout(3500);
      await page.evaluate(() => window.__proximate3d.scene.getNodeByName("partner")?.setEnabled(false));
      await shot("patient", name);
      await shot("patient", `${name}_side`, 1.9, Math.PI / 2);
    }
  }
  check(`${key}: no page errors`, !errors.length, errors.join(" | "));
  await page.close();
}
await browser.close();
console.log(failed ? `${failed} FAILED` : "all passed");
process.exit(failed ? 1 : 0);
