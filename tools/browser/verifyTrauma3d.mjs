// verifyTrauma3d.mjs: hands-on bleeding control in a real browser (src/sim3d/trauma/). The fall
// case: the trauma group is on the patient's ring, pressing, packing and the tourniquet happen in
// the player's hands, and the engine's own bleed rate falls only when the work is done.
//   PROXIMATE_URL=http://127.0.0.1:5391 node tools/browser/verifyTrauma3d.mjs [shot-folder]
import { chromium } from "playwright";

const shots = process.argv[2];
const URL = (process.env.PROXIMATE_URL ?? "http://127.0.0.1:5391") + "/sim3d-pad.html?cars=0&dispatch=1&scen=fall&timescale=4"; // the full map: fall is a roadside call. It draws slowly, so the clock runs faster for the timed holds
let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };

const b = await chromium.launch({ headless: true, executablePath: process.env.PROXIMATE_CHROMIUM || undefined, args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const pg = await b.newPage({ viewport: { width: 1000, height: 640 } });
pg.setDefaultTimeout(240000);
const errs = [];
pg.on("pageerror", (e) => errs.push(e.message));
pg.on("console", (m) => m.type() === "error" && errs.push(m.text()));
async function onScene() {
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
  await pg.evaluate(() => window.__proximate3d.foot.look(0, 260));
  await pg.waitForTimeout(1500);
  await shot("1-scene");
}
const shot = async (name) => { if (shots) await pg.screenshot({ path: `${shots}/${name}.png` }); };
const feed = () => pg.evaluate(() => window.__proximate3d.call.log.slice(-3).map((l) => l.text).join(" | "));
await onScene();
const labels = await pg.evaluate(() => {
  const t = window.__proximate3d.trauma.actions();
  return t.length ? t[0].children().map((c) => `${c.id}:${c.disabled ? "off" : "on"}`) : [];
});
check("the fall offers pressure on its wounds and packing on the thigh", ["trauma_press_legR:on", "trauma_pack_legR:on", "trauma_press_torso:on"].every((l) => labels.includes(l)) && !labels.some((l) => l.startsWith("trauma_pack_torso")), labels.join(" "));

// Bleeding control only: the leg can still be splinted once its wound has stopped.
const bleedingThigh = (id) => /^trauma_(press|pack|tq)_legR$/.test(id);
const run = (id) => pg.evaluate((id) => window.__proximate3d.trauma.actions()[0].children().find((c) => c.id === id).run(), id);
const bleed = () => pg.evaluate(() => window.__proximate3d.patientRt.patient.activeBleedRate);
const state = () => pg.evaluate(() => window.__proximate3d.trauma.tool?.state);
const slide = (x, y) => pg.evaluate(([x, y]) => { const s = window.__proximate3d.trauma.tool.moves.state; s.x = x; s.y = y; }, [x, y]);

await run("trauma_pack_legR");
await pg.waitForTimeout(1500);
await shot("2-gauze-in-hand");
const before = await bleed();
await slide(0, 0);
for (let i = 0; i < 4; i++) { await pg.mouse.down(); await pg.waitForTimeout(300); await pg.mouse.up(); await pg.waitForTimeout(300); }
await shot("3-half-packed");
for (let i = 0; i < 6; i++) { await pg.mouse.down(); await pg.waitForTimeout(150); await pg.mouse.up(); await pg.waitForTimeout(150); }
let s = await state();
check("clicks fill the wound", s.fill > 0.95, `fill ${s.fill}`);
check("nothing has reached the engine yet", await bleed() >= before - 1e-6, `${before}`);
await pg.mouse.down();
await pg.waitForTimeout(3000);
await shot("4-pressing");
await pg.waitForFunction(() => window.__proximate3d.trauma.tool.state.done, null, { timeout: 240000 });
await pg.mouse.up();
await pg.waitForTimeout(1500);
check("held on the packed wound, the bleeding stops", await bleed() < 0.005, `${await bleed()} | ${await feed()}`);
await pg.keyboard.press("Escape");
await pg.waitForTimeout(800);
check("Escape gives the camera back", await pg.evaluate(() => !window.__proximate3d.trauma.active && window.__proximate3d.scene.activeCamera?.name !== "traumaClose"));
await shot("5-after");
const after = await pg.evaluate(() => window.__proximate3d.trauma.actions()[0]?.children().map((c) => c.id) ?? []);
check("the packed wound is off the list, the others stay", !after.some(bleedingThigh) && after.includes("trauma_press_torso"), after.join(" "));

await run("trauma_press_torso");
await slide(0.1, 0.05);
await pg.mouse.down();
await pg.waitForTimeout(4000);
s = await state();
check("pressing beside the wound counts for nothing", s.held === 0, JSON.stringify(s));
await slide(0, 0);
await pg.waitForTimeout(3000);
await shot("6-pressing-chest");
s = await state();
check("pressing on it does", s.held > 0, JSON.stringify(s));
await pg.mouse.up();
await pg.keyboard.press("Escape");
// The tourniquet, on a fresh call: wrapped above the thigh wound, pulled, wound and clipped.
await onScene();
const tq = () => pg.evaluate(() => window.__proximate3d.trauma.tool?.state);
const whole = await bleed();
await run("trauma_tq_legR");
await pg.waitForTimeout(1500);
const place = async (d) => pg.evaluate((d) => { const t = window.__proximate3d.trauma.tool, p = t.reach(d, 0); t.aim(p.x, p.y); }, d);
const drag = (moves) => pg.evaluate((moves) => { for (const [x, y] of moves) window.__proximate3d.trauma.tool.drag(x, y); }, moves);
await place(0.12);
await pg.waitForTimeout(800);
await shot("7-band-in-hand");
await pg.mouse.down(); await pg.mouse.up();
let t = await tq();
check("a click wraps it above the wound", t.wrapped && t.placed, JSON.stringify(t));
await place(0.05);
await pg.waitForTimeout(500);
await pg.evaluate(() => { const t = window.__proximate3d.trauma.tool, p = t.reach(0.02); t.aim(p.x, p.y - 0.08); });
await pg.mouse.down();
await drag([[0, 150], [0, 150]]);
await pg.mouse.up();
t = await tq();
check("pulling the strap takes the slack out", t.tight === 1, JSON.stringify(t));
await pg.evaluate(() => { const t = window.__proximate3d.trauma.tool, p = t.reach(t.state.at); t.aim(p.x, p.y); });
await pg.mouse.down();
const ring = [];
for (let a = 0; a <= 3 * Math.PI + 1e-9; a += Math.PI / 16) ring.push([10 * Math.cos(a), 10 * Math.sin(a)]);
await drag(ring);
await pg.waitForTimeout(1500);
await shot("8-winding");
t = await tq();
check("circles wind the rod until the artery is closed", t.holding === "rod" && t.occluding, JSON.stringify(t));
check("nothing reaches the engine before it is clipped", await bleed() >= whole - 1e-6);
await pg.mouse.up();
await pg.waitForTimeout(3000);
t = await tq();
check("let go in the clip, that limb stops bleeding", t.locked && await bleed() < whole - 0.05, `${whole} to ${await bleed()} | ${await feed()}`);
await pg.keyboard.press("Escape");
await pg.waitForTimeout(1000);
await run("trauma_press_head");
await pg.keyboard.press("Escape");
await run("trauma_press_torso");
await pg.waitForTimeout(500);
await pg.keyboard.press("Escape");
await pg.waitForTimeout(1000);
const left = await pg.evaluate(() => window.__proximate3d.trauma.actions()[0]?.children().map((c) => c.id) ?? []);
check("nothing more is offered for that thigh", !left.some(bleedingThigh), left.join(" "));
await pg.evaluate(() => window.__proximate3d.trauma.open("press", window.__proximate3d.trauma.wounds.find((w) => w.loc === "legR")));
await pg.waitForTimeout(1500);
await shot("9-clipped");
await pg.keyboard.press("Escape");
check("no page errors", errs.length === 0, errs.slice(0, 3).join(" | "));
console.log(`${pass} passed, ${fail} failed`);
await b.close();
process.exit(fail ? 1 : 0);
