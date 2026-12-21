// verifyCallWorld.mjs: the things the player handles around a call: the kit bag, pushing the
// cot, street doors, parking, and rooms with furniture and people in them.
//   PROXIMATE_URL=http://127.0.0.1:5391 node tools/browser/verifyCallWorld.mjs
import { chromium } from "playwright";

const URL = (process.env.PROXIMATE_URL ?? "http://127.0.0.1:5391") + "/sim3d-pad.html?dispatch=999&cars=0";
let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };
const b = await chromium.launch({ headless: true, executablePath: process.env.PROXIMATE_CHROMIUM || undefined, args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const pg = await b.newPage({ viewport: { width: 1000, height: 640 } });
const errs = [];
pg.on("pageerror", (e) => errs.push(e.message));
await pg.goto(URL, { waitUntil: "load" });
await pg.waitForFunction(() => window.__proximate3d?.kit && window.__proximate3d?.cot, null, { timeout: 300000 });
await pg.waitForTimeout(1500);

await pg.keyboard.press("KeyF");
await pg.waitForFunction(() => window.__proximate3d.foot.active, null, { timeout: 30000 });
const stand = () => pg.evaluate(() => { const d = window.__proximate3d, p = d.kit.position(), f = d.foot.position; f.x = p.x + 1.6; f.z = p.z; });
await stand();
await pg.evaluate(() => window.__proximate3d.doors.set(["side", "rearDriver", "rearCurb"], false));
check("the stowed bag is out of reach behind shut doors", await pg.evaluate(() => window.__proximate3d.kitAction() === false));
await pg.evaluate(() => window.__proximate3d.doors.set("side", true));
await pg.keyboard.press("KeyJ");
check("J picks the bag up through the open side door", await pg.evaluate(() => window.__proximate3d.kit.where === "carried"));
await pg.keyboard.press("KeyJ");
check("and sets it down", await pg.evaluate(() => window.__proximate3d.kit.where === "down"));

// The cot: out of the truck, taken hold of, walked.
await pg.evaluate(() => { const d = window.__proximate3d, r = d.rearPoint(); d.doors.set(["rearDriver", "rearCurb"], true); d.foot.position.x = r.x; d.foot.position.z = r.z; d.cotAction("KeyU"); });
await pg.waitForFunction(() => window.__proximate3d.cot.state.site === "ground", null, { timeout: 60000 });
const at = () => pg.evaluate(() => { const p = window.__proximate3d.cotView.host.position; return { x: p.x, z: p.z }; });
await pg.evaluate(() => { const d = window.__proximate3d, c = d.cotView.host.position, f = d.foot.position; f.x = c.x + 1.2; f.z = c.z; d.foot.yaw = Math.PI / 2; });
await pg.keyboard.press("KeyE");
const c0 = await at();
await pg.evaluate(() => window.__proximate3d.foot.pressKey("KeyW", true));
await pg.waitForTimeout(3000);
await pg.evaluate(() => window.__proximate3d.foot.pressKey("KeyW", false));
const c1 = await at();
check("the cot goes where the player walks", Math.hypot(c1.x - c0.x, c1.z - c0.z) > 1, `${Math.hypot(c1.x - c0.x, c1.z - c0.z).toFixed(1)} m`);
await pg.keyboard.press("KeyE");
check("letting go sets the brake", await pg.evaluate(() => window.__proximate3d.cot.state.brake === true));

// A shop: its door, its shelves, somebody inside, parking out front.
const shop = await pg.evaluate(async () => {
  const { gameMap } = await import("/src/sim3d/world/maps/gameMap.js");
  const d = window.__proximate3d, s = gameMap().buildings.find((x) => x.type === "business" && x.pos && x.footprint.d > 10);
  const r = d.world.rooms.get(s.id), f = r.frontDoor;
  d.foot.position.x = f.x; d.foot.position.z = f.y;
  return { id: s.id, x: f.x, y: f.y };
});
await pg.waitForTimeout(2000);
await pg.keyboard.press("KeyF");
check("F opens the street door", await pg.evaluate((s) => { const w = window.__proximate3d.world, d = w.doors.nearest(s.x, s.y, 3); return !!d && w.doors.isOpen(d.name); }, shop));
check("the shop is furnished", await pg.evaluate((id) => window.__proximate3d.scene.meshes.some((m) => m.name.startsWith(`int_${id}_furn`)), shop.id));
await pg.waitForFunction(() => [...window.__proximate3d.residents.values()].some((l) => l?.length), null, { timeout: 60000 }).catch(() => {});
check("somebody is inside", await pg.evaluate(() => [...window.__proximate3d.residents.values()].some((l) => l?.length)));
check("shops have parking out front", await pg.evaluate(() => window.__proximate3d.scene.meshes.some((m) => /apron/.test(m.name))));
check("no page errors", errs.length === 0, errs.slice(0, 2).join(" | "));
console.log(`${pass} passed, ${fail} failed`);
await b.close();
process.exit(fail ? 1 : 0);
