// verifyInteriors.mjs: every building on the map is hollow and can be walked into,
// and the rooms inside them are built and dropped with the player (buildWorld's
// `interiors`). The call address is pinned, so the room the patient is lying in is
// never dropped out from under the call.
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

// 1. Every building the map drew has a floor plan and rooms to stand in.
const plans = await pg.evaluate(() => window.__proximate3d.world.buildings.map((x) => ({
  id: x.id, type: x.type, plan: x.plan,
  rooms: Object.entries(window.__proximate3d.world.rooms.get(x.id) ?? {}).filter(([, v]) => v && typeof v.x === "number").map(([k]) => k),
})));
check("every building has a floor plan", plans.length > 0 && plans.every((p) => !!p.plan), plans.map((p) => `${p.id}:${p.plan}`).join(" "));
check("and rooms to stand in", plans.every((p) => p.rooms.length >= 2), plans.map((p) => `${p.id}:${p.rooms.length}`).join(" "));
check("the hospital is laid out as a hospital, the station as a station",
  plans.find((p) => p.type === "hospital")?.plan === "hospital" && plans.find((p) => p.type === "emsStation")?.plan === "station");

// 2. The call address is pinned from the start; a building across the map is not
// furnished until somebody goes there.
const start = await pg.evaluate(() => ({ active: window.__proximate3d.world.interiors.active, pinned: window.__proximate3d.world.interiors.pinned }));
check("the call address is pinned", start.pinned.includes("slice-house1"));
check("and it is built from the start", start.active.includes("slice-house1"));
const far = plans.map((p) => p.id).find((id) => id !== "slice-house1" && !start.active.includes(id));
check("a building nobody is near has no rooms built yet", !!far, `active ${start.active.join(",")}`);

// 3. Going there builds it, and leaving gives it back. Counted in meshes, so a
// fit-out that is dropped really is gone from the scene.
const meshes = () => pg.evaluate(() => window.__proximate3d.scene.meshes.length);
const m0 = await meshes();
await pg.evaluate((id) => {
  const w = window.__proximate3d.world, p = w.rooms.get(id).frontDoor;
  w.interiors.streamTo(p.x, p.y);
}, far);
const nearActive = await pg.evaluate(() => window.__proximate3d.world.interiors.active);
const m1 = await meshes();
check("standing near it builds its rooms", nearActive.includes(far), `${far}: ${nearActive.join(",")}`);
check("and that put meshes in the scene", m1 > m0, `${m0} -> ${m1}`);
await pg.evaluate(() => window.__proximate3d.world.interiors.streamTo(-900, -900));
const goneActive = await pg.evaluate(() => window.__proximate3d.world.interiors.active);
const m2 = await meshes();
check("walking well away gives them back", !goneActive.includes(far), goneActive.join(","));
check("and the scene is back to where it was", m2 <= m1, `${m1} -> ${m2}`);
check("but the pinned call address is still built", goneActive.includes("slice-house1"));

// Rebuilding after a drop has to put the materials back too: a fit-out that came
// back with no material rendered as white boxes (bug 2026-12-17).
await pg.evaluate((id) => {
  const w = window.__proximate3d.world, r = w.rooms.get(id);
  w.interiors.streamTo(r.frontDoor.x, r.frontDoor.y);
}, far);
const remat = await pg.evaluate((id) => window.__proximate3d.scene.meshes
  .filter((m) => m.name.startsWith(`int_${id}_`))
  .map((m) => m.material?.getClassName?.() ?? "none"), far);
check("a rebuilt fit-out has its materials", remat.length > 0 && remat.every((c) => c === "ShaderMaterial"), remat.join(","));

// 4. On foot: the street door is a way in, and the wall beside it is not.
await pg.keyboard.press("KeyF");
await pg.waitForTimeout(400);
const walk = async (id, offZ) => {
  await pg.evaluate(([id, offZ]) => {
    const P = window.__proximate3d, r = P.world.rooms.get(id);
    P.world.doors.openBuilding(id);
    // The local +x axis in world terms, from the same mapping buildWorld uses.
    const ux = Math.cos(r.rotY), uz = -Math.sin(r.rotY);
    const door = r.frontDoor;
    // Start 2 m further out than the door anchor, offset along the wall by offZ.
    const sx = door.x + ux * 2 + Math.sin(r.rotY) * offZ, sz = door.y + uz * 2 + Math.cos(r.rotY) * offZ;
    P.foot.enter({ x: sx, z: sz }, Math.atan2(-ux, -uz));   // facing in
  }, [id, offZ]);
  await pg.waitForTimeout(300);
  await pg.keyboard.down("KeyW");
  await pg.waitForTimeout(5000);
  await pg.keyboard.up("KeyW");
  await pg.waitForTimeout(200);
  return pg.evaluate((id) => {
    const P = window.__proximate3d, b = P.world.buildings.find((x) => x.id === id), p = P.foot.position;
    const dx = p.x - b.pos.x, dz = p.z - b.pos.y, c = Math.cos(-b.rotY), s = Math.sin(-b.rotY);
    // Back into the building's own frame to ask whether the player is inside it.
    const lx = dx * c + dz * s, lz = -dx * s + dz * c;
    return { lx, lz, inside: Math.abs(lx) < b.footprint.w / 2 && Math.abs(lz) < b.footprint.d / 2 };
  }, id);
};
await pg.evaluate((id) => window.__proximate3d.world.interiors.ensure(id), far);
const shut = await pg.evaluate((id) => { const w = window.__proximate3d.world, r = w.rooms.get(id), d = w.doors.nearest(r.frontDoor.x, r.frontDoor.y, 3); return d ? !w.doors.isOpen(d.name) : null; }, far);
check("the street door starts shut", shut === true, String(shut));
const through = await walk(far, 0);
check("walking at the street door puts the player inside", through.inside, `local x ${through.lx.toFixed(1)} z ${through.lz.toFixed(1)}`);
const blocked = await walk(far, 4);
check("walking at the wall beside it does not", !blocked.inside, `local x ${blocked.lx.toFixed(1)} z ${blocked.lz.toFixed(1)}`);

check("no page errors", errs.length === 0, errs.slice(0, 2).join(" | "));
console.log(`${pass} passed, ${fail} failed`);
await b.close();
process.exit(fail ? 1 : 0);
