// verifyShears3d.mjs: trauma shears in a real browser (src/sim3d/trauma/shears.js). The fall case:
// cutting is offered over the covered wounds, the blades are pushed up the line by the mouse, and
// the region counts as exposed only when the cut is finished.
//   PROXIMATE_URL=http://127.0.0.1:5391 node tools/browser/verifyShears3d.mjs [shot-folder]
import { chromium } from "playwright";

const shots = process.argv[2];
const URL = (process.env.PROXIMATE_URL ?? "http://127.0.0.1:5391") + "/sim3d-pad.html?cars=0&dispatch=1&scen=fall&timescale=4";
let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };

const b = await chromium.launch({ headless: true, executablePath: process.env.PROXIMATE_CHROMIUM || undefined, args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const pg = await b.newPage({ viewport: { width: 1000, height: 640 } });
pg.setDefaultTimeout(240000);
const errs = [];
pg.on("pageerror", (e) => errs.push(e.message));
pg.on("console", (m) => m.type() === "error" && errs.push(m.text()));
const shot = async (name) => { if (shots) await pg.screenshot({ path: `${shots}/${name}.png` }); };

await pg.goto(URL, { waitUntil: "load" });
await pg.waitForFunction(() => window.__proximate3d?.sceneUi && window.__proximate3d?.scenePeople?.patient, null, { timeout: 240000 });
await pg.keyboard.press("KeyF");
await pg.waitForFunction(() => window.__proximate3d.foot.active);
await pg.evaluate(() => {
  const d = window.__proximate3d, at = d.scenePeople.patient.joints.Spine.getAbsolutePosition();
  d.foot.enter({ x: at.x + 1.0, z: at.z }, -Math.PI / 2);
  d.kit.setDown(at.x + 0.9, at.z + 0.6, d.scenePeople.patient.root.position.y);
  d.patientRt.arrive();
});
await pg.waitForFunction(() => window.__proximate3d.trauma);
await pg.waitForTimeout(3000);

const nodes = () => pg.evaluate(() => window.__proximate3d.trauma.actions()[0].children().map((c) => c.id));
const offered = (await nodes()).filter((id) => id.startsWith("trauma_cut_"));
check("cutting is offered over the covered wounds", offered.includes("trauma_cut_torso") && offered.includes("trauma_cut_legR"), offered.join());

const state = () => pg.evaluate(() => window.__proximate3d.trauma.tool?.state);
async function cut(loc, name) {
  await pg.evaluate((id) => window.__proximate3d.trauma.actions()[0].children().find((c) => c.id === id).run(), `trauma_cut_${loc}`);
  await pg.waitForFunction(() => window.__proximate3d.trauma.tool?.state?.line);
  await pg.waitForTimeout(1500);
  await shot(`${name}-1-shears`);
  // Mouse travel reaches the tool as movement, the same as under pointer lock.
  const push = (meters) => pg.evaluate((meters) => {
    const t = window.__proximate3d.trauma.tool, [ax, ay] = t.state.line;
    t.drag(ax * meters / 0.0004, -ay * meters / 0.0004);
  }, meters);
  await push(0.05);
  check(`${loc}: moving with the button up cuts nothing`, (await state()).cut === 0);
  await push(-0.05);
  await pg.evaluate(() => window.__proximate3d.trauma.tool.grip(true));
  for (let i = 0; i < 8; i++) await push(0.012);
  await pg.waitForTimeout(1200);
  await shot(`${name}-2-half`);
  const half = await state();
  check(`${loc}: pushing the blades cuts, and half a cut exposes nothing yet`, half.cut > 0.05 && !half.done && !(await pg.evaluate((r) => window.__proximate3d.patientRt.state.exposed?.[r], loc)), JSON.stringify(half));
  for (let i = 0; i < 14; i++) await push(0.012);
  await pg.evaluate(() => window.__proximate3d.trauma.tool.grip(false));
  await pg.waitForTimeout(1500);
  await shot(`${name}-3-open`);
  check(`${loc}: the finished cut exposes the region`, (await state()).done && !!(await pg.evaluate((r) => window.__proximate3d.patientRt.state.exposed?.[r], loc)));
  await pg.evaluate(() => window.__proximate3d.trauma.close());
  await pg.waitForTimeout(800);
}
await cut("torso", "chest");
await cut("legR", "leg");
check("a wound already cut open is not offered again", !(await nodes()).some((id) => id === "trauma_cut_torso" || id === "trauma_cut_legR"));
await pg.evaluate(() => window.__proximate3d.foot.look(0, 260));
await pg.waitForTimeout(1500);
await shot("4-standing");
// Work on the same wound goes on top of the opening.
await pg.evaluate(() => window.__proximate3d.trauma.actions()[0].children().find((c) => c.id === "trauma_press_torso").run());
await pg.waitForTimeout(1500);
await shot("5-pressing");
check("no page errors", errs.length === 0, errs.slice(0, 3).join(" | "));
console.log(`${pass} passed, ${fail} failed`);
await b.close();
process.exit(fail ? 1 : 0);
