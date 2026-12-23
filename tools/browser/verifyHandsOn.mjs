// verifyHandsOn.mjs: every hands-on action of the 3D call shows hands, the partner's and the
// player's, on the right part of the patient, following the action's own state.
//   PROXIMATE_URL=http://localhost:5397 SHOTS=/tmp/shots node tools/browser/verifyHandsOn.mjs
import { chromium } from "playwright";

const BASE = (process.env.PROXIMATE_URL || "http://localhost:5395") + "/sim3d-pad.html?map=slice&cars=0&dispatch=0";
const SHOTS = process.env.SHOTS || "";
const browser = await chromium.launch({ headless: !process.env.HEADED, executablePath: process.env.PROXIMATE_CHROMIUM || undefined,
  args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader"] });
let failed = 0;
const check = (n, ok, extra = "") => { console.log(`${ok ? "PASS" : "FAIL"} ${n} ${extra}`); if (!ok) failed++; };

// The player's hands at real speed (the one-off actions last a second or two); the partner's
// work in a second, faster run, since they have the walk in from the truck first.
for (const [who, key] of ["you", "partner"].flatMap((w) => (process.env.ONLY ? process.env.ONLY.split(",") : ["benignFaint", "respArrest", "od"]).map((k) => [w, k]))) {
  const page = await browser.newPage({ viewport: { width: 900, height: 700 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto(`${BASE}&scen=${key}&timescale=${who === "you" ? 1 : 6}`);
  const wait = (fn, arg = null, ms = 90000) => page.waitForFunction(fn, arg, { timeout: ms }).then(() => true, () => false);
  await wait(() => window.__proximate3d?.scenePeople?.handsOn && window.__proximate3d.call.state.phase !== "available", null, 200000);
  await page.keyboard.press("KeyF");
  await wait(() => window.__proximate3d.foot.active);
  // Beside the patient, the bag set down, the partner caught up.
  await page.evaluate(() => {
    const b = window.__proximate3d, at = b.scenePeople.patient.joints.Spine.getAbsolutePosition();
    b.foot.enter({ x: at.x + 0.9, z: at.z + 0.4 }, -Math.PI / 2);
    b.bagsDown(at.x + 0.9, at.z + 0.6, b.scenePeople.floorY); // each action's gear is in its own bag
  });
  const near = who === "partner" && await wait(() => {
    const b = window.__proximate3d, at = b.scenePeople.patient.joints.Spine.getAbsolutePosition(), p = b.partnerMover.position;
    return b.partnerMover.mode !== "seat" && Math.hypot(p.x - at.x, p.z - at.z) < 4;
  });

  // Player's eye: stand on the clear side nearest a part of the patient and look at it.
  const look = (joint) => page.evaluate((joint) => {
    const b = window.__proximate3d, pt = b.scenePeople.patient, at = pt.joints[joint].getAbsolutePosition(), V = at.constructor;
    const c = b.scene.activeCamera, p = b.partnerMover.position;
    let best = null;
    for (let i = 0; i < 16; i++) {
      const a = (i * Math.PI) / 8, dir = new V(Math.sin(a), 0, Math.cos(a));
      const ray = c.getForwardRay(1.1); ray.origin = new V(at.x, 0.95, at.z); ray.direction = dir;
      if (b.scene.pickWithRay(ray, (m) => m.checkCollisions && m.isEnabled())?.hit) continue;
      const from = { x: at.x + dir.x * 0.75, z: at.z + dir.z * 0.75 };
      const gap = Math.hypot(from.x - p.x, from.z - p.z);
      if (!best || gap > best.gap) best = { ...from, gap };
    }
    best ??= { x: at.x + 0.75, z: at.z };
    b.foot.enter(best, Math.atan2(at.x - best.x, at.z - best.z));
    b.foot.pitch = Math.atan2(at.y - 1.63, Math.hypot(at.x - best.x, at.z - best.z));
  }, joint);
  const shot = async (name) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${key}_${name}.png` }); };
  // How far the nearest of the player's hands is from where it is meant to be on the patient.
  const player = () => page.evaluate(() => {
    const b = window.__proximate3d, h = b.scenePeople.handsOn, pt = b.scenePeople.patient;
    return ["L", "R"].map((s) => h.props[s].n.isEnabled() && h.props[s].at
      ? Object.fromEntries(["Head", "UpperArm_L", "LowerArm_L", "Hand_R", "Spine"].map((j) => [j, h.props[s].at.subtract(pt.joints[j].getAbsolutePosition()).length()])) : null);
  });
  const nearest = (hands, joint) => Math.min(9, ...hands.filter(Boolean).map((d) => d[joint]));
  const act = async (name, run, joint, within, hold = 900) => {
    await look(joint);
    await page.waitForTimeout(300);
    await run();
    await page.waitForTimeout(hold / 3);
    const d = nearest(await player(), joint);
    await shot(`you_${name}`);
    check(`${key}: your hands are on the patient for ${name}`, d < within, d.toFixed(2));
  };
  const ui = (id) => () => page.evaluate((id) => window.__proximate3d.sceneUi.run(id), id);

  if (who === "you") {
  await act("rouse", ui("rouse"), "Spine", 0.5);
  await page.waitForTimeout(600);
  await act("pupils", ui("pupils"), "Head", 0.35);
  await page.waitForTimeout(800);
  await act("ox", ui("ox"), "Hand_R", 0.2, 600);
  await page.waitForTimeout(400);
  await act("cuff", () => page.evaluate(() => { const c = window.__proximate3d.sceneUi.actions().find((a) => a.id === "cuff").children; (typeof c === "function" ? c() : c).find((x) => x.id === "cuff_adult").run(); }), "UpperArm_L", 0.3);
  await page.waitForTimeout(800);
  await ui("steth")();
  await act("pump", () => page.keyboard.down("KeyH"), "LowerArm_L", 0.25);
  await page.keyboard.up("KeyH");
  await ui("steth")();
  if (key !== "benignFaint") {
    await ui("bvm")();
    if (await page.evaluate(() => window.__proximate3d.sceneUi.bagging)) {
      await act("bvm", async () => {}, "Head", 0.35);
      await page.keyboard.down("KeyB");
      await page.waitForTimeout(250);
      const k = await page.evaluate(() => window.__proximate3d.scenePeople.handsOn.props.balloon.scaling.x);
      await shot("you_bvm_squeeze");
      await page.keyboard.up("KeyB");
      check(`${key}: the bag gives while you squeeze`, k < 0.95, k.toFixed(2));
      await ui("bvm")();
    } else console.log(`SKIP ${key}: bagging not allowed here`);
  }

  }

  // The partner, task by task: the distance from their nearer palm to the part.
  if (who === "you") { /* the next run */ }
  else if (!near) console.log(`SKIP ${key}: partner did not reach the patient's room`);
  else for (const [task, joint, within] of [["assessPupils", "Head", 0.35], ["attachPulseOx", "Hand_R", 0.25], ["attachBpCuff", "UpperArm_L", 0.35], ["bvm", "Head", 0.4]]) {
    // Stand back at the feet so as not to be in their way.
    await page.evaluate(() => {
      const b = window.__proximate3d, at = b.scenePeople.patient.joints.Spine.getAbsolutePosition();
      b.foot.enter({ x: at.x + 1.1, z: at.z + 0.6 }, -Math.PI / 2);
    });
    const why = await page.evaluate((t) => { const r = window.__proximate3d.orderPartner(t); return r.kind === "warn" ? r.say : ""; }, task);
    if (why) { console.log(`SKIP ${key} partner ${task}: ${why}`); continue; }
    const down = await wait(() => window.__proximate3d.partnerMover.kneeling === 1, null, 40000);
    await page.waitForTimeout(250);
    const d = await page.evaluate((joint) => {
      const b = window.__proximate3d, at = b.scenePeople.patient.joints[joint].getAbsolutePosition();
      return Math.min(...b.scene.getNodeByName("partner").getDescendants(false).filter((n) => /Hand_[LR]$/.test(n.name)).map((n) => {
        n.computeWorldMatrix(true);
        const V = at.constructor;
        return V.TransformCoordinates(new V(0, -0.06, 0), n.getWorldMatrix()).subtract(at).length();
      }));
    }, joint);
    check(`${key}: partner's hand is on the ${joint} for ${task}`, down && d < within, d.toFixed(2));
    await page.evaluate((joint) => {
      const b = window.__proximate3d, old = b.scene.activeCamera, at = b.scenePeople.patient.joints[joint].getAbsolutePosition().clone(), V = at.constructor;
      const p = b.partnerMover.position, side = Math.atan2(at.x - p.x, at.z - p.z);
      let from = null;
      for (const off of [1.6, -1.6, 0.8, -0.8, 2.4, -2.4, 0]) {
        const a = side + off, dir = new V(Math.sin(a), 0, Math.cos(a));
        const ray = old.getForwardRay(1.3); ray.origin = new V(at.x, 1.0, at.z); ray.direction = dir;
        if (!b.scene.pickWithRay(ray, (m) => m.checkCollisions && m.isEnabled())?.hit) { from = at.add(dir.scale(1.25)); break; }
      }
      from ??= at.add(new V(0.1, 0, 0.1)); from.y = at.y + 0.85;
      window.__gameCam = old;
      const cam = window.__dbgCam ?? (window.__dbgCam = new old.constructor("dbg", from.clone(), b.scene));
      cam.position.copyFrom(from); cam.setTarget(at); cam.minZ = 0.05; cam.fov = 0.9;
      b.scene.activeCamera = cam;
    }, joint);
    await page.waitForTimeout(150);
    await shot(`partner_${task}`);
    await page.evaluate(() => { window.__proximate3d.scene.activeCamera = window.__gameCam; });
    await wait(() => !window.__proximate3d.partner.job, null, 60000);
  }
  check(`${key}: no page errors`, !errors.length, errors.join(" | "));
  await page.close();
}
if (!process.env.ONLY) { // the cot and the kit bag
  const page = await browser.newPage({ viewport: { width: 900, height: 700 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto(`${BASE}&scen=od`);
  await page.waitForFunction(() => window.__proximate3d?.scenePeople?.handsOn && window.__proximate3d.cot, null, { timeout: 200000 });
  await page.keyboard.press("KeyF");
  await page.waitForFunction(() => window.__proximate3d.foot.active);
  const hands = () => page.evaluate(() => ["L", "R"].filter((s) => window.__proximate3d.scenePeople.handsOn.props[s].n.isEnabled()).length);
  const shot = async (n) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${n}.png` }); };
  await page.evaluate(() => { const d = window.__proximate3d, r = d.rearPoint(); d.foot.enter({ x: r.x, z: r.z }, 0); d.foot.pitch = 0.6; });
  await page.waitForTimeout(500);
  await page.evaluate(() => { const b = window.__proximate3d, p = b.foot.position; b.kit.setDown(p.x + 0.1, p.z + 0.7, p.y - 1.63); });
  await page.waitForTimeout(500);
  await shot("kit");
  check("kit: hands reach to the bag", (await hands()) === 2);
  await page.waitForTimeout(1500);
  check("kit: hands put away afterward", (await hands()) === 0);
  await page.evaluate(() => { const d = window.__proximate3d, r = d.rearPoint(); d.foot.camera.position.x = r.x; d.foot.camera.position.z = r.z; });
  await page.keyboard.press("KeyF");
  await page.evaluate(() => window.__proximate3d.cotAction("KeyU"));
  await page.waitForFunction(() => window.__proximate3d.cot.state.site === "ground", null, { timeout: 30000 }).catch(() => {});
  await page.waitForTimeout(1500);
  await page.evaluate(() => { const d = window.__proximate3d, c = d.cotView.host.position, p = d.foot.position, dx = p.x - c.x, dz = p.z - c.z, n = Math.hypot(dx, dz) || 1;
    d.foot.enter({ x: c.x + (dx / n) * 1.3, z: c.z + (dz / n) * 1.3 }, Math.atan2(-dx, -dz)); d.foot.pitch = 0.6; d.holdCot(); });
  await page.waitForTimeout(900);
  await shot("cot_hold");
  check("cot: both hands on it while you hold it", (await hands()) === 2);
  check("cot and kit: no page errors", !errors.length, errors.join(" | "));
  await page.close();
}
await browser.close();
console.log(failed ? `${failed} FAILED` : "all passed");
process.exit(failed ? 1 : 0);
