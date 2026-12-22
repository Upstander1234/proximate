// verifyBpScene.mjs: a manual blood pressure in the 3D scene with real input. Picks a cuff and puts
// the stethoscope on from the interaction ring, pumps with H, releases with V, notes the first and
// last sounds with M as a listener would, and compares the reading with the engine.
// Needs the dev server: PROXIMATE_URL (default http://127.0.0.1:5391).
import { chromium } from "playwright";
import { groupOf } from "../../src/sim3d/ui/medicalMenu.js";

const URL = (process.env.PROXIMATE_URL ?? "http://127.0.0.1:5391") + "/sim3d-pad.html?map=slice&cars=0&dispatch=0.5&timescale=4";
let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };

const b = await chromium.launch({ headless: true, executablePath: process.env.PROXIMATE_CHROMIUM || undefined, args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const pg = await b.newPage({ viewport: { width: 1000, height: 640 } });
const errs = [];
pg.on("pageerror", (e) => errs.push(e.message));
pg.on("console", (m) => m.type() === "error" && errs.push(m.text()));
await pg.goto(URL, { waitUntil: "load" });
await pg.waitForFunction(() => window.__proximate3d, null, { timeout: 120000 });
await pg.waitForTimeout(1000);
await pg.keyboard.press("KeyF");
await pg.waitForTimeout(300);
await pg.evaluate(() => {
  const P = window.__proximate3d, f = P.foot, pt = P.scenePeople.patient;
  const bb = pt.root.getHierarchyBoundingVectors(true), mid = bb.min.add(bb.max).scale(0.5);
  P.kit.setDown(mid.x - 0.9, mid.z + 0.6);
  f.position.set(mid.x + 0.9, 1.7, mid.z + 0.2); f.yaw = -Math.PI / 2; f.pitch = -1.15;
});
await pg.waitForTimeout(600);
const center = async (id) => { const bx = await pg.locator(`button[data-interact="${id}"]`).boundingBox({ timeout: 5000 }); await pg.mouse.move(bx.x + bx.width / 2, bx.y + bx.height / 2, { steps: 4 }); await pg.waitForTimeout(120); };
// The patient's actions sit in groups (src/sim3d/ui/medicalMenu.js): slide through the group first, and
// start each hold from a closed menu, since it comes back on its own after an action.
const act = async (...path) => {
  if (await pg.evaluate(() => window.__proximate3d.menu?.isOpen)) { await pg.keyboard.press("Escape"); await pg.waitForTimeout(100); }
  await pg.keyboard.down("Meta");
  await pg.waitForTimeout(150);
  for (const id of [groupOf(path[0]), ...path].filter(Boolean)) await center(id);
  await pg.keyboard.up("Meta");
  await pg.waitForTimeout(200);
};
const bp = () => pg.evaluate(() => window.__proximate3d.sceneUi.bp);
const vit = () => pg.evaluate(() => { const v = window.__proximate3d.patientRt.vitals; return { sbp: v.sbp, dbp: v.dbp, hr: v.hr }; });

await act("cuff", "cuff_adult");
check("the gauge appears with the cuff on", (await bp())?.pressure === 0 && await pg.locator("[data-bp-gauge]").isVisible());
await act("steth");
const truth = await vit();
await pg.keyboard.down("KeyH");
await pg.waitForFunction((t) => window.__proximate3d.sceneUi.bp.pressure > t, truth.sbp + 30, { timeout: 30000 });
await pg.keyboard.up("KeyH");
const top = (await bp()).pressure;
check("holding H inflates the cuff above systolic and it holds", top > truth.sbp && Math.abs((await pg.waitForTimeout(400), (await bp()).pressure) - top) < 0.5, `${top.toFixed(0)}`);
await pg.keyboard.down("KeyV");
const n0 = (await bp()).beats;
await pg.waitForFunction((n) => window.__proximate3d.sceneUi.bp.beats > n, n0, { timeout: 60000, polling: 20 });
await pg.keyboard.press("KeyM");
// The listener's diastolic: the needle once the sounds have stopped for three beats.
let last = await bp(), lastAt = last.pressure, quiet = await pg.evaluate(() => window.__proximate3d.patientRt.state.t);
for (;;) {
  await pg.waitForTimeout(100);
  const s = await bp(), t = await pg.evaluate(() => window.__proximate3d.patientRt.state.t);
  if (s.beats > last.beats) { last = s; lastAt = s.pressure; quiet = t; }
  if (t - quiet > 4 || s.pressure <= 1) break;
}
await pg.keyboard.up("KeyV");
// Pump back to where the last sound was, to note it under the needle.
await pg.keyboard.down("KeyH");
await pg.waitForFunction((p) => window.__proximate3d.sceneUi.bp.pressure >= p, lastAt, { timeout: 20000, polling: 20 });
await pg.keyboard.up("KeyH");
await pg.keyboard.press("KeyM");
const rec = await pg.evaluate(() => window.__proximate3d.sceneUi.observed().bp?.value ?? null);
const [s, d] = (rec ?? "0/0").split("/").map(Number);
check("the reading on the record is the player's two marks", rec != null, rec ?? "none");
check("it matches the engine within what listening allows", Math.abs(s - truth.sbp) <= 10 && Math.abs(d - truth.dbp) <= 14, `${rec} against ${truth.sbp}/${truth.dbp} at HR ${truth.hr}`);
await pg.keyboard.down("ShiftLeft"); await pg.keyboard.down("KeyV");
await pg.waitForFunction(() => window.__proximate3d.sceneUi.bp.pressure === 0, null, { timeout: 30000 });
await pg.keyboard.up("KeyV"); await pg.keyboard.up("ShiftLeft");
check("Shift+V dumps the cuff", true);
await act("cuff", "cuff_off");
check("taking the cuff off removes the gauge", (await bp()) === null && !(await pg.locator("[data-bp-gauge]").isVisible()));
check("no page errors", errs.length === 0, errs.join(" | "));
await b.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
