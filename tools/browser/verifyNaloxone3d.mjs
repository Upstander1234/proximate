// Naloxone by hand in the scene: the circles, worked with mouse events and keys. Needs a dev server
// (PROXIMATE_URL). PROXIMATE_CHROMIUM runs it in that browser on the software renderer.
import { chromium } from "playwright";
const BASE = process.env.PROXIMATE_URL ?? "http://localhost:5395";
const SHOTS = process.env.SHOTS, EXE = process.env.PROXIMATE_CHROMIUM;
let failed = 0;
const check = (n, ok, d = "") => { console.log(ok ? "PASS" : "FAIL", n, d); if (!ok) failed++; };
const b = await chromium.launch(EXE ? { executablePath: EXE, args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--no-sandbox"] }
  : { channel: "chromium", args: ["--enable-gpu", "--use-angle=metal"] });
const p = await b.newPage({ viewport: { width: 960, height: 600 } });
await p.addInitScript(() => { localStorage.setItem("proximate_disclaimer_seen", "1"); if (!localStorage.getItem("proximate3d.settings")) localStorage.setItem("proximate3d.settings", JSON.stringify({ graphicsQuality: "low" })); });
p.on("pageerror", (e) => { console.log(String(e)); failed++; });
await p.goto(`${BASE}/sim3d-pad.html?map=slice&cars=0&onscene&scen=od`);
await p.waitForFunction(() => window.__proximate3d?.sceneUi?.hands3d && window.__proximate3d.scenePeople.patient, null, { timeout: 600000, polling: 500 });
await p.waitForTimeout(3000);

const state = () => p.evaluate(() => {
  const d = window.__proximate3d, c = d.sceneUi.hands3d.carton;
  return { flap: c.state.flap, units: c.state.units, doses: d.patientRt.state.doses.filter((x) => /naloxone/.test(x.id)).length,
    wasted: d.sceneUi.events.filter((e) => e.kind === "wasted").map((e) => e.how) };
});
const where = () => p.evaluate(() => window.__proximate3d.sceneUi.hands3d.where());
// The events a mouse makes, dispatched: under pointer lock a headless browser reports nonsense movement.
const mouse = (type, opts) => p.evaluate(([type, opts]) => dispatchEvent(new MouseEvent(type, { bubbles: true, ...opts })), [type, opts]);
const move = async (dx, dy, n = 6) => { for (let i = 0; i < n; i++) await mouse("mousemove", { movementX: dx / n, movementY: dy / n }); };
/** Move the hand onto a circle and take hold of it. */
const grab = async (id) => {
  const d = await p.evaluate((id) => { const r = window.__proximate3d.sceneUi.hands3d.circles; const c = r.points().find((q) => q.id === id), h = r.hand; return c ? [c.x - h.x, c.y - h.y] : null; }, id);
  if (!d) throw new Error(`no circle ${id}`);
  await move(d[0], d[1]); await mouse("mousedown", { button: 0 });
};
const drop = async () => { await mouse("mouseup", { button: 0 }); await p.waitForTimeout(200); };
/** With something held, move the hand so that view point `from` would land on `to` (meters). */
const haul = async (from, to) => { const k = (await where()).perPixel; await move((to.x - from.x) / k, -(to.y - from.y) / k); };
const shot = async (n) => { if (SHOTS) await p.screenshot({ path: `${SHOTS}/nasal_${n}.png`, timeout: 600000 }); };

await p.evaluate(() => window.__proximate3d.sceneUi.run("narcan"));
await p.waitForTimeout(1000);
check("choosing naloxone gives nothing by itself", (await state()).doses === 0);
await shot("0_carton");
await grab("flap"); await move(0, -90); await drop();
check("pulling the flap up opens the carton", (await state()).flap === 1);
await grab("inbox0"); await haul((await where()).cards[0], { x: 0, y: -0.12 }); await drop();
check("a card comes out", (await state()).units[0].where === "card");
await grab("blister0"); await move(0, -30); await drop();
check("sealed, the sprayer stays in its card", (await state()).units[0].where === "card");
await grab("tab0"); await move(150, 165, 12); await drop();
check("dragging the tab peels the foil", (await state()).units[0].peel === 1);
await shot("1_peeled");
await grab("blister0"); await move(0, -40);
check("peeled, the sprayer comes out", (await state()).units[0].where === "free");
for (let i = 0; i < 3; i++) { const w = await where(); await haul(w.tips[0], w.nostrils[1]); }
await drop();
check("the nozzle goes into the nostril it is brought to", (await state()).units[0].in === "left", JSON.stringify((await state()).units[0]));
await shot("2_in");
await grab("plunger0"); await drop();
await p.waitForTimeout(500);
check("pressed in the nostril, the dose reaches the engine", (await state()).doses === 1);
await shot("3_pressed");
await grab("sprayer0"); await move(-100, 340); await drop();
check("a fired sprayer let go low is set aside", (await state()).units[0].where === "gone");
await grab("inbox1"); await haul((await where()).cards[1], { x: 0.09, y: -0.12 }); await drop();
await grab("tab1"); await move(150, 165, 12); await drop();
await grab("blister1"); await move(0, -40); await drop();
await p.keyboard.press("Space"); await p.waitForTimeout(500);
let s = await state();
check("fired away from the face it is wasted", s.doses === 1 && s.wasted.includes("air"), JSON.stringify(s.wasted));
await p.keyboard.press("Escape"); await p.waitForTimeout(500);
check("Escape puts it down and the view returns", await p.evaluate(() => !window.__proximate3d.sceneUi.hands3d.active && window.__proximate3d.scene.activeCamera.name !== "kneel"));
await b.close();
console.log(failed ? `${failed} FAILED` : "all passed");
process.exit(failed ? 1 : 0);
