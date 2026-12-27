// verifyScenarios3d.mjs: each loaded scenario stages in the call house, can be talked to by ring,
// key and typed line, and ends in a handoff with an impression the scenario judges.
//   PROXIMATE_URL=http://localhost:5395 node tools/browser/verifyScenarios3d.mjs
import { chromium } from "playwright";
import { PLAYABLE } from "../../src/sim3d/call/scenario3d.js";

const BASE = (process.env.PROXIMATE_URL || "http://localhost:5395") + "/sim3d-pad.html?map=slice&cars=0&dispatch=0&timescale=4";
const SHOTS = process.env.SHOTS || "";
const browser = await chromium.launch({ headless: !process.env.HEADED, args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader"] });
let failed = 0;
const check = (n, ok, extra = "") => { console.log(`${ok ? "PASS" : "FAIL"} ${n} ${extra}`); if (!ok) failed++; };

for (const key of (process.env.ONLY ? process.env.ONLY.split(",") : PLAYABLE)) {
  const page = await browser.newPage({ viewport: { width: 1100, height: 700 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto(`${BASE}&scen=${key}`);
  await page.waitForFunction(() => window.__proximate3d?.scenePeople?.patient && window.__proximate3d.call.state.phase !== "available", null, { timeout: 200000 });
  await page.keyboard.press("KeyF");
  await page.waitForFunction(() => window.__proximate3d.foot.active, null, { timeout: 30000 });
  // Stand a step from the patient, looking at their chest.
  const look = async (who) => {
    await page.evaluate((w) => {
      const b = window.__proximate3d, p = b.scenePeople[w], at = p.joints.Spine.getAbsolutePosition(), V = at.constructor;
      const c = b.scene.activeCamera;
      // Somewhere in the same room: a step away, with no wall between.
      let from = null;
      for (let i = 0; i < 16 && !from; i++) {
        const a = (i * Math.PI) / 8, dir = new V(Math.sin(a), 0, Math.cos(a));
        const ray = c.getForwardRay(1.45); ray.origin = new V(at.x, 0.9, at.z); ray.direction = dir;
        if (!b.scene.pickWithRay(ray, (m) => m.checkCollisions && m.isEnabled())?.hit) from = { x: at.x + dir.x * 1.15, z: at.z + dir.z * 1.15 };
      }
      b.foot.enter(from, Math.atan2(at.x - from.x, at.z - from.z));
      b.foot.pitch = Math.atan2(at.y - 1.63, Math.hypot(at.x - from.x, at.z - from.z));
    }, who);
    await page.waitForTimeout(900);
  };
  await look("patient");
  // Long enough for somebody who fainted to have come round.
  await page.waitForFunction(() => window.__proximate3d.patientRt.state.t > 30, null, { timeout: 120000 }).catch(() => {});
  await look("patient");
  check(`${key}: the patient's clock is running`, await page.evaluate(() => window.__proximate3d.patientRt.state.onSceneAt != null));
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${key}.png` });
  await page.keyboard.press("Enter");
  const box = page.locator("[data-talk-box] input");
  check(`${key}: Enter on the patient opens a line to them`, await box.isVisible());
  await box.fill("Do you have any allergies? wasd");
  const before = await page.evaluate(() => ({ x: window.__proximate3d.foot.position.x, z: window.__proximate3d.foot.position.z, n: window.__proximate3d.call.log.length }));
  await box.press("Enter");
  await box.press("KeyW");
  await box.press("Escape");
  const after = await page.evaluate(() => ({ x: window.__proximate3d.foot.position.x, z: window.__proximate3d.foot.position.z, log: window.__proximate3d.call.log.map((l) => l.text), paused: window.__proximate3d.pause.open }));
  check(`${key}: the question is answered`, after.log.length > before.n + 1, after.log.slice(-2).join(" / "));
  check(`${key}: typing neither walks nor pauses`, Math.hypot(after.x - before.x, after.z - before.z) < 0.1 && !after.paused);
  await page.evaluate(() => window.__proximate3d.sceneUi.ask("Do they have any medical history?", { toBystander: true }));
  check(`${key}: what was heard is on the record`, await page.evaluate(() => window.__proximate3d.callEvents.some((e) => /^history:/.test(e.what ?? ""))));
  // Straight to the bay: the report screen, the impression list and the scenario's debrief.
  await page.evaluate(() => { const b = window.__proximate3d; b.cot.state.patient = true; b.transport.state.phase = "atHospital"; });
  const entry = page.locator("[data-transport-entry]");
  await entry.waitFor({ state: "visible", timeout: 30000 });
  const codes = await page.$$eval("[data-transport-impression] option", (o) => o.map((x) => x.value).filter(Boolean));
  const want = await page.evaluate(() => window.__proximate3d.scenario.S.imps);
  check(`${key}: the impression list is the scenario's own`, JSON.stringify(codes) === JSON.stringify(want), codes.join(","));
  await entry.fill("Report.");
  await page.selectOption("[data-transport-impression]", codes[0]);
  await page.locator("[data-transport-action]").click();
  while (await page.evaluate(() => window.__proximate3d.transportUi.screen === "bay")) await page.locator("[data-transport-action]").click();
  const text = await page.locator("[data-transport-panel] pre").innerText();
  check(`${key}: the debrief judges it`, /Your impression: .+\(correct\)/.test(text) && /What it was:/.test(text), text.match(/Your impression.*/)?.[0] ?? "");
  check(`${key}: no page errors`, !errors.length, errors.join(" | "));
  await page.close();
}
await browser.close();
console.log(failed ? `${failed} failed` : "all passed");
process.exit(failed ? 1 : 0);
