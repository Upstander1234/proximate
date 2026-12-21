// verifyStairs.mjs: a building of more than one floor has a stair the player can walk up,
// and the floor at the top holds them. Real input (the held W key) on the 3D pad page.
// Needs the dev server: PROXIMATE_URL (default http://127.0.0.1:5391).
import { chromium } from "playwright";

const URL = (process.env.PROXIMATE_URL ?? "http://127.0.0.1:5391") + "/sim3d-pad.html?map=slice&cars=0&dispatch=999";
let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };

const b = await chromium.launch({ headless: true, executablePath: process.env.PROXIMATE_CHROMIUM || undefined, args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const pg = await b.newPage({ viewport: { width: 900, height: 560 } });
const errs = [];
pg.on("pageerror", (e) => errs.push(e.message));
pg.on("console", (m) => m.type() === "error" && errs.push(m.text()));
await pg.goto(URL, { waitUntil: "load" });
await pg.waitForFunction(() => window.__proximate3d?.world, null, { timeout: 180000 });
await pg.waitForTimeout(1200);

const info = await pg.evaluate(() => window.__proximate3d.world.buildings.map((x) => ({ id: x.id, type: x.type, floors: x.floors, stair: !!x.stair })));
const tall = info.filter((x) => x.floors > 1);
check("the map has a building of more than one floor", tall.length > 0, info.map((x) => `${x.id}:${x.floors}${x.stair ? "s" : ""}`).join(" "));
check("every building of more than one floor has a stair", tall.every((x) => x.stair), tall.filter((x) => !x.stair).map((x) => x.id).join(","));
const target = tall.find((x) => x.stair);

// Stand at the foot of the flight, facing up it, and walk.
const setup = (id, u, side = 0) => pg.evaluate(([id, u, side]) => {
  const P = window.__proximate3d, bld = P.world.buildings.find((x) => x.id === id), st = bld.stair, r = bld.rotY;
  P.world.interiors.pin(id);
  const lx = (st.x0 + st.x1) / 2 + side, lz = st.zFoot + st.dir * u;
  const wx = bld.pos.x + lx * Math.cos(r) + lz * Math.sin(r), wz = bld.pos.y - lx * Math.sin(r) + lz * Math.cos(r);
  // Facing = local direction of climb (0, dir) rotated into the world.
  const fx = st.dir * Math.sin(r), fz = st.dir * Math.cos(r);
  P.foot.enter({ x: wx, z: wz }, Math.atan2(fx, fz));
  return { x: wx, z: wz };
}, [id, u, side]);
const feetY = () => pg.evaluate(() => window.__proximate3d.foot.position.y - 1.63);
const hold = async (code, ms) => { await pg.evaluate((c) => window.__proximate3d.foot.pressKey(c, true), code); await pg.waitForTimeout(ms); await pg.evaluate((c) => window.__proximate3d.foot.pressKey(c, false), code); };

await pg.keyboard.press("KeyF");
await pg.waitForTimeout(400);
await setup(target.id, -1.5);
await pg.waitForTimeout(600);
const y0 = await feetY();
check("on the ground floor before the stair", Math.abs(y0) < 0.2, `feet ${y0.toFixed(2)}`);
await hold("KeyW", 11000);
const y1 = await feetY();
const along = await pg.evaluate((id) => {
  const P = window.__proximate3d, bld = P.world.buildings.find((x) => x.id === id), st = bld.stair, r = bld.rotY;
  const p = P.foot.position, dx = p.x - bld.pos.x, dz = p.z - bld.pos.y;
  return ((dx * Math.sin(r) + dz * Math.cos(r)) - st.zFoot) * st.dir;
}, target.id);
check("walking forward climbs a full floor", y1 > 3.0 && y1 < 3.5, `feet ${y1.toFixed(2)}`);
check("and steps off the top onto the landing", along > 5.2, `${along.toFixed(2)} m along a 5.02 m flight`);
await pg.waitForTimeout(800);
const y2 = await feetY();
check("and the floor at the top holds them", Math.abs(y2 - y1) < 0.1, `feet ${y1.toFixed(2)} -> ${y2.toFixed(2)}`);

// Two-sided: the same walk with the stair out of the way (beside it) does not climb.
await setup(target.id, -1.5, 3);
await pg.waitForTimeout(500);
await hold("KeyW", 4000);
const y3 = await feetY();
check("walking the same way beside the flight stays on the ground", y3 < 0.3, `feet ${y3.toFixed(2)}`);

// From the side, a flight is a wall: nobody walks through the steps.
await setup(target.id, 3.5, 2);
await pg.waitForTimeout(500);
const before = await pg.evaluate((id) => {
  const P = window.__proximate3d, bld = P.world.buildings.find((x) => x.id === id), st = bld.stair, r = bld.rotY;
  const p = P.foot.position, dx = p.x - bld.pos.x, dz = p.z - bld.pos.y;
  return { lx: dx * Math.cos(r) - dz * Math.sin(r), x0: st.x0, x1: st.x1 };
}, target.id);
await pg.evaluate((id) => { const P = window.__proximate3d, bld = P.world.buildings.find((x) => x.id === id), r = bld.rotY; P.foot.yaw = Math.atan2(-Math.cos(r), Math.sin(r)); }, target.id);
await hold("KeyW", 3500);
const after = await pg.evaluate((id) => {
  const P = window.__proximate3d, bld = P.world.buildings.find((x) => x.id === id), r = bld.rotY;
  const p = P.foot.position, dx = p.x - bld.pos.x, dz = p.z - bld.pos.y;
  return { lx: dx * Math.cos(r) - dz * Math.sin(r) };
}, target.id);
check("walking into the side of a high flight stops at it", before.lx > before.x1 && after.lx > before.x1 && after.lx < before.lx - 0.3, `lx ${before.lx.toFixed(2)} -> ${after.lx.toFixed(2)} (stair ${before.x0.toFixed(2)}..${before.x1.toFixed(2)})`);

check("no console errors", errs.length === 0, errs.slice(0, 2).join(" | "));
console.log(`${pass} passed, ${fail} failed`);
await b.close();
process.exit(fail ? 1 : 0);
