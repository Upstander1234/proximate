// verifyTraumaKit3d.mjs: the trauma kit in the player's hands in a real browser
// (src/sim3d/trauma/): each item on a case that calls for it, to the point where the 2D procedure
// reaches the engine. Name the items to run, or run them all.
//   PROXIMATE_URL=http://127.0.0.1:5391 node tools/browser/verifyTraumaKit3d.mjs [item...] [--shots=folder]
import { chromium } from "playwright";

const shots = process.argv.find((a) => a.startsWith("--shots="))?.slice(8);
const only = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const BASE = (process.env.PROXIMATE_URL ?? "http://127.0.0.1:5391") + "/sim3d-pad.html?cars=0&dispatch=1&scen="; // the full map: these calls are away from the small test map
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
  async seal() {
    await onScene("openPneumothorax");
    check("a chest seal is offered", (await offered()).includes("trauma_seal"), (await offered()).join(" "));
    await run("trauma_seal");
    await pg.waitForTimeout(1500);
    // The hand starts off the hole: bring it over, with the button up.
    const center = () => pg.evaluate(() => { const t = window.__proximate3d.trauma.tool; t.moves.state.x = 0; t.moves.state.y = 0; });
    // Press and hold still, and let go with the chest falling or rising.
    const lay = async (falling) => {
      await center();
      await pg.mouse.down();
      await pg.waitForTimeout(500);
      await pg.waitForFunction((falling) => {
        const d = window.__proximate3d;
        if ((d.patientRt.pres.breathPhase >= 0.4) !== falling) return false;
        d.trauma.tool.grip(false); return true;
      }, falling, { polling: 50 });
      await pg.mouse.up();
      await pg.waitForTimeout(400);
    };
    await lay(true);
    check("laid on wet skin, it does not stay", !(await tool()).done && await given("chestSeal") === 0);
    await center();
    await pg.mouse.down(); await pg.waitForTimeout(250);
    await drag([[60, 0], [-120, 0], [120, 0], [-120, 0], [120, 0], [-120, 0], [120, 0], [-60, 0]]);
    await shot("seal-1-wiping");
    await pg.mouse.up(); await pg.waitForTimeout(400);
    let s = await tool();
    check("wiping dries the skin and lays nothing", s.wiped === 1 && !s.done, JSON.stringify(s));
    await center();
    await pg.waitForTimeout(1500);
    await shot("seal-2-in-hands");
    await lay(false);
    check("laid on a breath in, it comes away", !(await tool()).done && await given("chestSeal") === 0);
    await lay(true);
    s = await tool();
    check("laid on wiped skin as the chest falls, it stays and is given once", s.done && await given("chestSeal") === 1, JSON.stringify(s));
    await pg.waitForTimeout(1500);
    await shot("seal-3-on");
    await putDown();
    await shot("seal-4-after");
    check("it is not offered again", !(await offered()).includes("trauma_seal"));
  },
  async collar() {
    await onScene("fall");
    const list = await offered();
    check("fall: a collar and a head hold are offered", list.includes("trauma_collar") && list.includes("trauma_head_hold"), list.join(" "));
    // The partner has to be out of the ambulance and at the patient before they take the head. The
    // player was put there without driving, so the partner is too.
    await pg.evaluate(() => {
      const d = window.__proximate3d, at = d.scenePeople.patient.joints.Spine.getAbsolutePosition(), q = d.partnerPerson.root.position;
      q.x = at.x - 1.5; q.z = at.z + 0.5; q.y = d.scenePeople.patient.root.position.y;
    });
    for (let i = 0; i < 40 && !(await offered()).includes("trauma_head_release"); i++) {
      await pg.evaluate(() => window.__proximate3d.trauma.actions()[0].children().find((c) => c.id === "trauma_head_hold")?.run());
      await pg.waitForTimeout(3000);
    }
    check("the partner takes the head", (await offered()).includes("trauma_head_release"));
    // Walking over and kneeling takes frames, and a software browser draws few of them.
    await pg.waitForFunction(() => window.__proximate3d.partnerMover.mode === "working");
    await run("trauma_collar");
    await pg.waitForTimeout(1500);
    await shot("collar-1-in-hands");
    let s = await tool();
    const need = s.need;
    await click();
    s = await tool();
    check("a click puts it round the neck at the smallest size", s.wrapped && s.size === 0, JSON.stringify(s));
    const tighten = async () => { await pg.mouse.down(); await pg.waitForTimeout(250); await drag([[0, 90], [0, 70]]); await pg.mouse.up(); await pg.waitForTimeout(400); };
    if (need !== 0) {
      await tighten();
      await shot("collar-2-wrong-size");
      check("the wrong size does not count", await given("cCollar") === 0);
      await putDown();
      await run("trauma_collar");
      await pg.waitForTimeout(1500);
    } else {
      await putDown();
      await run("trauma_collar");
      await pg.waitForTimeout(1500);
    }
    // Draw the chin support out, toward the head as it lies on the screen.
    // At the smallest size there is nothing to draw, and a press that does not move is a click.
    if (need > 0) {
      await pg.mouse.down(); await pg.waitForTimeout(250);
      for (let i = 0; i < 20 && (await tool()).size < need; i++) await pg.evaluate(() => { const t = window.__proximate3d.trauma.tool; for (const [x, y] of [[30, 0], [-30, 0], [0, 30], [0, -30]]) { const before = t.state.size; t.drag(x, y); if (t.state.size < before) t.drag(-x, -y); if (t.state.size >= t.state.need) return; } });
      await pg.mouse.up(); await pg.waitForTimeout(400);
    }
    s = await tool();
    check("drawn out to the neck's size, still in the hands", s.size === need && !s.wrapped, JSON.stringify(s));
    await click();
    check("round the neck, nothing reaches the engine until it is strapped", (await tool()).wrapped && await given("cCollar") === 0);
    await tighten();
    s = await tool();
    check("snug at the right size, it holds and is given once", s.holds && s.given && await given("cCollar") === 1, JSON.stringify(s));
    await shot("collar-3-on");
    await putDown();
    await shot("collar-4-after");
    check("the head was held, so it did not roll", await pg.evaluate(() => window.__proximate3d.sceneUi && window.__proximate3d.call.log.every((l) => !l.text.startsWith("The head rolls"))));
    const after = await offered();
    check("it is not offered again, and the partner can let go", !after.includes("trauma_collar") && after.includes("trauma_head_release"), after.join(" "));
  },
};

for (const [name, fn] of Object.entries(ITEMS)) if (!only.length || only.includes(name)) await fn();
check("no page errors", errs.length === 0, errs.slice(0, 3).join(" | "));
console.log(`${pass} passed, ${fail} failed`);
await b.close();
process.exit(fail ? 1 : 0);
