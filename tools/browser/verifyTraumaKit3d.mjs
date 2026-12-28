// verifyTraumaKit3d.mjs: the trauma kit in the player's hands in a real browser
// (src/sim3d/trauma/): each item on a case that calls for it, to the point where the 2D procedure
// reaches the engine. Name the items to run, or run them all.
//   PROXIMATE_URL=http://127.0.0.1:5391 node tools/browser/verifyTraumaKit3d.mjs [item...] [--shots=folder]
import { chromium } from "playwright";

const shots = process.argv.find((a) => a.startsWith("--shots="))?.slice(8);
const only = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const BASE = (process.env.PROXIMATE_URL ?? "http://127.0.0.1:5391") + "/sim3d-pad.html?map=slice&cars=0&dispatch=1&scen=";
let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };

const b = await chromium.launch({ headless: true, executablePath: process.env.PROXIMATE_CHROMIUM || undefined, args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const errs = [];
let pg;
async function onScene(scen) {
  await pg?.close();
  pg = await b.newPage({ viewport: { width: 1000, height: 640 } });
  pg.setDefaultTimeout(240000);
  pg.on("pageerror", (e) => errs.push(e.message));
  pg.on("console", (m) => m.type() === "error" && errs.push(m.text()));
  await pg.goto(BASE + scen, { waitUntil: "load" });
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
}
const shot = async (name) => { if (shots) await pg.screenshot({ path: `${shots}/${name}.png` }); };
const offered = () => pg.evaluate(() => window.__proximate3d.trauma.actions()[0]?.children().map((c) => `${c.id}${c.disabled ? ":off" : ""}`) ?? []);
const run = (id) => pg.evaluate((id) => window.__proximate3d.trauma.actions()[0].children().find((c) => c.id === id).run(), id);
const tool = () => pg.evaluate(() => window.__proximate3d.trauma.tool?.state);
const drag = (moves) => pg.evaluate((moves) => { for (const [x, y] of moves) window.__proximate3d.trauma.tool.drag(x, y); }, moves);
const given = (id) => pg.evaluate((id) => window.__proximate3d.patientRt.state.doses.filter((d) => d.id === id).length, id);
const click = async () => { await pg.mouse.down(); await pg.waitForTimeout(250); await pg.mouse.up(); await pg.waitForTimeout(250); };
const putDown = async () => { await pg.keyboard.press("Escape"); await pg.waitForTimeout(800); };

const ITEMS = {
  async splint() {
    for (const [scen, loc] of [["minorSprain", "ankleR"], ["fall", "legR"]]) {
      await onScene(scen);
      const list = await offered();
      check(`${scen}: a splint is offered`, list.includes(`trauma_splint_${loc}`), list.join(" "));
      await run(`trauma_splint_${loc}`);
      await pg.waitForTimeout(1500);
      const aim = (d) => pg.evaluate((d) => { const t = window.__proximate3d.trauma.tool, p = t.reach(d); t.aim(p.x, p.y); }, d);
      await aim(0);
      await click();
      let s = await tool();
      check(`${scen}: a click lays it over the injury`, s.covers, JSON.stringify(s));
      for (const d of [0.14, -0.14]) {
        await aim(d);
        await pg.mouse.down(); await pg.waitForTimeout(250);
        if (d < 0) check(`${scen}: nothing reaches the engine with one tie`, await given("splint") === 0);
        await drag([[0, 80], [0, 80]]);
        await pg.mouse.up(); await pg.waitForTimeout(250);
      }
      s = await tool();
      check(`${scen}: tied above and below, the splint holds and is given once`, s.holds && s.given && await given("splint") === 1, JSON.stringify(s));
      await aim(0.45);
      await pg.waitForTimeout(1500);
      await shot(`splint-${loc}`);
      await putDown();
      await shot(`splint-${loc}-after`);
      check(`${scen}: it is not offered again`, !(await offered()).includes(`trauma_splint_${loc}`));
    }
  },
};

for (const [name, fn] of Object.entries(ITEMS)) if (!only.length || only.includes(name)) await fn();
check("no page errors", errs.length === 0, errs.slice(0, 3).join(" | "));
console.log(`${pass} passed, ${fail} failed`);
await b.close();
process.exit(fail ? 1 : 0);
