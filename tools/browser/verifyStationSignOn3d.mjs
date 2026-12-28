// verifyStationSignOn3d.mjs: signing on for a shift in EMS Station 1, in a real browser
// (src/sim3d/shift/stationSignOn.js). The lockers offer the certification, the ambulance the unit,
// the shelves the bags' stock.
//   PROXIMATE_URL=http://127.0.0.1:5391 node tools/browser/verifyStationSignOn3d.mjs [shot-folder]
import { chromium } from "playwright";

const shots = process.argv[2];
const URL = (process.env.PROXIMATE_URL ?? "http://127.0.0.1:5391") + "/sim3d-pad.html?setup=1&start=station&cars=0&dispatch=600";
let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };

const b = await chromium.launch({ headless: true, executablePath: process.env.PROXIMATE_CHROMIUM || undefined, args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const pg = await b.newPage({ viewport: { width: 1000, height: 640 } });
pg.setDefaultTimeout(240000);
const errs = [];
pg.on("pageerror", (e) => errs.push(e.message));
await pg.goto(URL, { waitUntil: "load" });
await pg.waitForFunction(() => window.__proximate3d?.signOn && window.__proximate3d.foot.active, null, { timeout: 240000 });
await pg.waitForTimeout(3000);
const shot = async (name) => { if (shots) await pg.screenshot({ path: `${shots}/${name}.png` }); };

// Stand in the bay, 1.4 m out from the +z row of lockers, facing it (station plan coordinates).
const stand = (lx, lz, faceX, faceZ) => pg.evaluate(([lx, lz, faceX, faceZ]) => {
  const d = window.__proximate3d, h = d.world.rooms.get(d.homeStation);
  const p = h.toW(lx, lz), t = h.toW(faceX, faceZ);
  d.foot.enter({ x: p.x, z: p.y }, Math.atan2(t.x - p.x, t.y - p.y));
}, [lx, lz, faceX, faceZ]);
const ring = () => pg.evaluate(() => { const d = window.__proximate3d; d.menu.close(); d.openInteraction(false, {}); return d.menu.labels(); });
const local = await pg.evaluate(() => { const d = window.__proximate3d; return d.world.rooms.get(d.homeStation).local; });
const lockerX = -local.X + 1.6 + 0.65 * 4;

await stand(lockerX, local.Z - 2.0, lockerX, local.Z);
await pg.waitForTimeout(1500);
let labels = await ring();
await shot("1-lockers");
check("looking at a locker offers the certification", labels.some((l) => l.startsWith("Certification:")), labels.join(" | "));

const pick = (ids) => pg.evaluate((ids) => {
  const d = window.__proximate3d;
  let nodes = d.signOn.actions({ self: false, onFoot: true, mesh: null, distance: Infinity });
  let node;
  for (const id of ids) { node = nodes.find((n) => n.id === id); if (!node) return false; nodes = node.children?.() ?? []; }
  node.run(); return true;
}, ids);
check("signing on as EMT", await pick(["signon_level", "signon_level_emt"]));
let now = await pg.evaluate(() => window.__proximate3d.shift.get());
check("an EMT is on the BLS ambulance", now.level === "emt" && now.rig === "ambBLS", JSON.stringify(now));
check("it is stored", await pg.evaluate(() => JSON.parse(localStorage.getItem("proximate.shiftSetup")).level === "emt"));

await stand(lockerX, 0, lockerX, local.Z);
await pg.waitForTimeout(800);
labels = await ring();
check("lockers out of reach offer nothing", !labels.some((l) => l.startsWith("Certification:")), labels.join(" | "));
await stand(local.X - 4, local.Z / 2, local.X - 4, local.Z);
await pg.waitForTimeout(800);
labels = await ring();
check("nothing through the day room wall", !labels.some((l) => l.startsWith("Certification:")), labels.join(" | "));

// Beside the ambulance, looking at it.
await pg.evaluate(() => {
  const d = window.__proximate3d, m = d.scene.getMeshByName("chassis");
  const w = m.getWorldMatrix().m, rx = w[0], rz = w[2];
  const p = { x: m.position.x + rx * 2.6, z: m.position.z + rz * 2.6 };
  d.foot.enter(p, Math.atan2(-rx, -rz));
});
await pg.waitForTimeout(1500);
labels = await ring();
await shot("2-truck");
check("looking at the ambulance offers the unit", labels.some((l) => l.startsWith("Unit:")), labels.join(" | "));

// The shelves, by the day room wall: stand in the bay facing them.
const shelfZ = -local.Z + 3;
await stand(local.X - 8 - 2.0, shelfZ, local.X - 8, shelfZ);
await pg.waitForTimeout(1000);
labels = await ring();
check("looking at the shelves offers to stock the bags", labels.some((l) => l.startsWith("Stock your bags")), labels.join(" | "));
await pg.evaluate(() => { const d = window.__proximate3d; d.menu.close(); d.signOn.actions({ self: false, onFoot: true, mesh: null, distance: Infinity })[0].run(); });
const panel = pg.locator("[data-shelf-panel]");
check("the shelf panel opens", await panel.isVisible());
await pg.click('[data-shelf="limited"]');
await pg.click('[data-shelf="bags-naloxone_in-less"]');
await shot("3-shelves");
now = await pg.evaluate(() => window.__proximate3d.shift.get());
check("limited supplies and the count are stored", now.limited === true && Number.isInteger(now.loadout?.bags?.naloxone_in), JSON.stringify(now));
await pg.keyboard.press("Escape");
await pg.waitForTimeout(500);
check("Escape closes the shelves and not the game", !(await panel.isVisible()) && await pg.evaluate(() => !window.__proximate3d.pause.open));

check("no page errors", !errs.length, errs.join(" | "));
console.log(`${pass}/${pass + fail} passed`);
await b.close();
process.exit(fail ? 1 : 0);
