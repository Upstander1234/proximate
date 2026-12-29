// verifyCompressionsScene3d.mjs: in a 3D call, a patient in arrest, your own compressions from the
// ring with the Space key, then the partner on the chest through "Clear!". Needs the dev server:
// PROXIMATE_URL (default http://127.0.0.1:5391). SHOTS=dir keeps screenshots.
import { chromium } from "playwright";

const URL = (process.env.PROXIMATE_URL ?? "http://127.0.0.1:5391") + "/sim3d-pad.html?map=slice&cars=0&onscene=respArrest";
const SHOTS = process.env.SHOTS;
let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };

const b = await chromium.launch({ headless: true, executablePath: process.env.PROXIMATE_CHROMIUM || undefined, args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const pg = await b.newPage({ viewport: { width: 800, height: 520 } });
await pg.addInitScript(() => localStorage.setItem("proximate3d.settings", JSON.stringify({ graphicsQuality: "low" })));
const errs = [];
pg.on("pageerror", (e) => errs.push(e.message));
await pg.goto(URL, { waitUntil: "load" });
const LONG = { timeout: 600000, polling: 200 };
await pg.waitForFunction(() => window.__proximate3d?.sceneUi?.cpr && window.__proximate3d.scenePeople.patient && window.__proximate3d.partner, null, LONG);
await pg.waitForTimeout(2000);
const coarse = (k) => pg.evaluate((k) => window.__proximate3d.scene.getEngine().setHardwareScalingLevel(k), k);
await coarse(4);
const shot = async (name) => {
  if (!SHOTS) return;
  await coarse(1); await pg.waitForTimeout(4000);
  await pg.screenshot({ path: `${SHOTS}/${name}.png`, timeout: 600000 });
  await coarse(4);
};

// Untreated, a respiratory arrest ends in cardiac arrest: run the patient on until it has.
const rhythm = await pg.evaluate(() => {
  const rt = window.__proximate3d.patientRt;
  for (let i = 0; i < 1500 && !["VF", "asystole", "PEA"].includes(rt.vitals.rhythm); i++) rt.update(1);
  return rt.vitals.rhythm;
});
check("the patient has arrested", ["VF", "asystole", "PEA"].includes(rhythm), rhythm);
// Kneeling distance, looking down at the chest.
await pg.evaluate(() => {
  const p = window.__proximate3d, at = p.scenePeople.patient.joints.Spine.getAbsolutePosition();
  const x = at.x + 0.75, z = at.z + 0.1;
  p.foot.enter({ x, y: p.partnerMover.position.y, z }, Math.atan2(at.x - x, at.z - z));
  p.foot.pitch = -0.95;
});
await pg.waitForTimeout(1500);
check("the ring offers compressions", await pg.evaluate(() => window.__proximate3d.sceneUi.actions().some((a) => a.id === "cpr")));
await pg.evaluate(() => window.__proximate3d.sceneUi.run("cpr"));
check("your hands go on the chest", await pg.evaluate(() => window.__proximate3d.sceneUi.cpr.on));
await pg.waitForFunction(() => window.__proximate3d.foot.kneeling, null, { timeout: 60000 }).catch(() => {});
check("you kneel to it", await pg.evaluate(() => window.__proximate3d.foot.kneeling));
for (let i = 0; i < 20; i++) { await pg.keyboard.down("Space"); await pg.waitForTimeout(300); await pg.keyboard.up("Space"); await pg.waitForTimeout(250); }
const mine = await pg.evaluate(() => ({ on: window.__proximate3d.sceneUi.cpr.on, stamina: window.__proximate3d.sceneUi.cpr.stamina, dose: window.__proximate3d.patientRt.state.doses.some((d) => d.id === "cpr"), active: window.__proximate3d.patientRt.patient.cprActive }));
check("Space pushes, and the engine gets compressions", mine.on && mine.dose && mine.stamina < 100 && mine.active > 0, JSON.stringify(mine));
await pg.keyboard.down("Space"); await pg.waitForTimeout(600);
await pg.evaluate(() => { document.querySelector("[data-scene-feed]").style.display = "none"; });
await shot("cpr-yours");
await pg.keyboard.up("Space");

await pg.evaluate(() => window.__proximate3d.orderPartner("cpr"));
await pg.waitForFunction(() => window.__proximate3d.partner.compressing, null, LONG).catch(() => {});
const theirs = await pg.evaluate(() => ({ compressing: window.__proximate3d.partner.compressing, mine: window.__proximate3d.sceneUi.cpr.on }));
check("the partner takes over and your hands come off", theirs.compressing && !theirs.mine, JSON.stringify(theirs));
await pg.waitForFunction(() => !window.__proximate3d.foot.kneeling, null, { timeout: 60000 }).catch(() => {});
check("and you are back on your feet", await pg.evaluate(() => !window.__proximate3d.foot.kneeling && window.__proximate3d.foot.position.y - window.__proximate3d.partnerMover.position.y > 1.4));
await pg.waitForTimeout(4000);
await shot("cpr-partner");
await pg.waitForTimeout(20000);
check("still compressing after the old one-round job would have ended", await pg.evaluate(() => window.__proximate3d.partner.compressing));
check("no page errors", !errs.length, errs.join(" | "));
console.log(`${pass} passed, ${fail} failed`);
await b.close();
process.exit(fail ? 1 : 0);
