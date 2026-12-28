// verifyVascular3d.mjs: an IV and an IO put in by hand in the 3D call, through the same mouse moves
// and keys a player makes, and the line they leave on the patient's record. Needs the dev server:
// PROXIMATE_URL (default http://127.0.0.1:5391). SHOTS=dir keeps screenshots.
import { chromium } from "playwright";

const URL = (process.env.PROXIMATE_URL ?? "http://127.0.0.1:5391") + "/sim3d-pad.html?map=slice&cars=0&onscene";
const SHOTS = process.env.SHOTS;
let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };

const b = await chromium.launch({ headless: true, executablePath: process.env.PROXIMATE_CHROMIUM || undefined, args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const pg = await b.newPage({ viewport: { width: 800, height: 520 } });
// Low graphics: a software renderer draws a few frames a second at best.
await pg.addInitScript(() => localStorage.setItem("proximate3d.settings", JSON.stringify({ graphicsQuality: "low" })));
const errs = [];
pg.on("pageerror", (e) => errs.push(e.message));
await pg.goto(URL, { waitUntil: "load" });
const LONG = { timeout: 600000, polling: 200 };
await pg.waitForFunction(() => window.__proximate3d?.sceneUi?.vascular3d && window.__proximate3d.scenePeople.patient, null, LONG);
await pg.waitForTimeout(2000);
// A software renderer manages well under a frame a second at full size, so the picture is drawn
// coarse except while a screenshot is taken.
const coarse = (k) => pg.evaluate((k) => window.__proximate3d.scene.getEngine().setHardwareScalingLevel(k), k);
await coarse(4);
const shot = async (name) => {
  if (!SHOTS) return;
  await coarse(1); await pg.waitForTimeout(3000);
  await pg.screenshot({ path: `${SHOTS}/${name}.png`, timeout: 600000 });
  await coarse(4);
};
const run = (path) => pg.evaluate((path) => {
  const ui = window.__proximate3d.sceneUi;
  let list = ui.actions(), node = null;
  for (const id of path) { node = list.find((a) => a.id === id); if (!node) return false; if (node.children) list = node.children(); }
  node.run(); return true;
}, path);
const probe = () => pg.evaluate(() => window.__proximate3d.sceneUi.vascular3d.iv.probe);
const frames = (ms = 600) => pg.waitForTimeout(ms);

check("the menu has the two entries", await pg.evaluate(() => ["iv", "io"].every((id) => window.__proximate3d.sceneUi.actions().some((a) => a.id === id))));
check("an 18 g in the right arm opens the close-up", await run(["iv", "iv_armR", "iv_armR_18"]));
await frames();
check("the close-up has the hands", await pg.evaluate(() => window.__proximate3d.sceneUi.vascular3d.active));
// The browser takes the pointer on a later frame; a grip started before it does is dropped.
const settle = () => pg.evaluate(async () => { for (let i = 0; i < 4; i++) await new Promise((r) => requestAnimationFrame(r)); });
await settle();
await shot("iv-start");
// Tie the band above the forearm, then stick it, all with the hand's own moves.
await pg.evaluate(() => {
  const iv = window.__proximate3d.sceneUi.vascular3d.iv, len = iv.probe.len, h = iv.hand;
  h.key("Digit1"); h.at(len * 0.78, 0); h.down(); h.up();
  h.key("Digit3"); h.at(len * 0.5, 0.012); h.setAngle(22);
});
await shot("iv-band");
await settle();
check("the band is on", (await probe()).band != null);
// Mouse forward with the button held, a little at a time, until blood comes back and a hair more.
await pg.evaluate(async () => {
  const iv = window.__proximate3d.sceneUi.vascular3d.iv, h = iv.hand;
  const wait = () => new Promise((r) => requestAnimationFrame(r));
  h.down();
  let after = 0;
  for (let i = 0; i < 80; i++) {
    h.move(0, -2);
    await wait();
    const s = iv.probe.stick;
    if (s?.flash && ++after > 3) break;
    if (s?.latched) break;
  }
  h.up();
});
let p = await probe();
check("blood in the chamber", p.stick?.flash === "vein", JSON.stringify(p.stick && { d: p.stick.depth, l: p.stick.latched }));
await shot("iv-flash");
await pg.keyboard.down("Space");
await pg.waitForFunction(() => window.__proximate3d.sceneUi.vascular3d.iv.probe.stick?.thread >= 1, null, { timeout: 120000 }).catch(() => {});
await pg.keyboard.up("Space");
check("the catheter seats", (await probe()).stick?.thread >= 1, String((await probe()).stick?.verdict));
await pg.evaluate(() => { const h = window.__proximate3d.sceneUi.vascular3d.iv.hand; h.down(); h.move(0, 20); h.up(); });
check("the needle comes out", (await probe()).needleOut);
// Release the band, then push the flush.
await pg.evaluate(() => { const iv = window.__proximate3d.sceneUi.vascular3d.iv, h = iv.hand; h.key("Digit1"); h.at(iv.probe.band, 0); h.down(); h.up(); h.key("Digit4"); h.down(); });
await shot("iv-flush");
await pg.waitForFunction(() => window.__proximate3d.sceneUi.vascular3d.iv.probe.flush >= 1, null, { timeout: 120000 }).catch(() => {});
await pg.evaluate(() => window.__proximate3d.sceneUi.vascular3d.iv.hand.up());
await pg.keyboard.press("Escape");
await frames();
const after = await pg.evaluate(() => { const d = window.__proximate3d, s = d.patientRt.state;
  return { sites: s.ivSites, types: s.accessTypes, gauge: s.ivGauge, dose: s.doses.some((x) => x.id === "iv"), rec: d.callEvents.filter((e) => e.id === "iv").map((e) => e.kind), active: d.sceneUi.vascular3d.active }; });
check("the line is on the patient and the record", after.sites?.includes("armR") && after.types?.armR?.includes("IV") && after.gauge?.armR === 18 && after.dose && after.rec.includes("procedure"), JSON.stringify(after));
check("Escape gives the view back", !after.active);
await shot("iv-after");

// IO, right shin.
check("the shin opens the IO close-up", await run(["io", "io_tibiaR"]));
await frames(); await settle();
await pg.evaluate(() => { const io = window.__proximate3d.sceneUi.vascular3d.io, h = io.hand; h.key("Digit2"); h.at(io.probe.land.u, io.probe.land.v); h.down(); });
await shot("io-onbone");
// The trigger is let go on the very frame the bone gives: a few slow frames more would go through.
await pg.evaluate(async () => {
  const io = window.__proximate3d.sceneUi.vascular3d.io;
  const key = (type) => dispatchEvent(new KeyboardEvent(type, { code: "Space", bubbles: true }));
  key("keydown");
  for (let i = 0; i < 200 && !io.probe.drive?.gave; i++) await new Promise((r) => requestAnimationFrame(r));
  key("keyup");
});
check("the cortex gives", await pg.evaluate(() => !!window.__proximate3d.sceneUi.vascular3d.io.probe.drive?.gave));
await pg.evaluate(() => { const h = window.__proximate3d.sceneUi.vascular3d.io.hand; h.move(0, 120); h.up(); });
check("the driver comes off", await pg.evaluate(() => window.__proximate3d.sceneUi.vascular3d.io.probe.standing));
await shot("io-standing");
await pg.evaluate(() => window.__proximate3d.sceneUi.vascular3d.io.hand.down());
await pg.waitForFunction(() => window.__proximate3d.sceneUi.vascular3d.io.probe.flush >= 1, null, { timeout: 120000 }).catch(() => {});
await pg.evaluate(() => window.__proximate3d.sceneUi.vascular3d.io.hand.up());
const io = await pg.evaluate(() => ({ t: window.__proximate3d.patientRt.state.accessTypes, rec: window.__proximate3d.callEvents.filter((e) => e.id === "io") }));
check("the IO is on the patient", io.t?.legR?.includes("IO"), JSON.stringify(io.rec));
await pg.keyboard.press("Escape");
for (const [site, name] of [["io_sternum", "io-sternum"], ["io_humerusL", "io-shoulder"]]) {
  await run(["io", site]); await frames(); await shot(name); await pg.keyboard.press("Escape"); await frames(300);
}
check("no page errors", !errs.length, errs.slice(0, 3).join(" | "));
console.log(`\n${pass} passed, ${fail} failed`);
await b.close();
process.exit(fail ? 1 : 0);
