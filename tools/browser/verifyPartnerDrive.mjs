// verifyPartnerDrive.mjs: the partner drives the real ambulance (Havok, the real
// tires and brakes) along the road route from the scene to the hospital bay, and
// the transport phases follow it. Runs the dev page at ?timescale=8.
// Needs the dev server: PROXIMATE_URL (default http://127.0.0.1:5391).
import { chromium } from "playwright";

const URL = (process.env.PROXIMATE_URL ?? "http://127.0.0.1:5391") + "/sim3d-pad.html?map=slice&cars=0&dispatch=999&timescale=8";
let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };

const b = await chromium.launch({ headless: true, executablePath: process.env.PROXIMATE_CHROMIUM || undefined, args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const pg = await b.newPage({ viewport: { width: 1000, height: 640 } });
const errs = [];
pg.on("pageerror", (e) => errs.push(e.message));
pg.on("console", (m) => m.type() === "error" && errs.push(m.text()));
await pg.goto(URL, { waitUntil: "load" });
await pg.waitForFunction(() => window.__proximate3d, null, { timeout: 180000 });
await pg.waitForTimeout(1500);

const where = () => pg.evaluate(() => {
  const P = window.__proximate3d, c = P.vehicle.mesh.position, h = P.transport.hospital.bay;
  return { x: c.x, z: c.z, d: Math.hypot(c.x - h.x, c.z - h.y), speed: P.vehicle.forwardSpeed(),
    phase: P.transport.state.phase, s: P.partnerDriver?.state.s ?? null, cross: P.partnerDriver?.state.crossTrack ?? null,
    done: P.partnerDriver?.isDone() ?? null, contacts: P.vehicle.state.contacts,
    routeLen: P.partnerDriver ? P.partnerDriver.state.s + P.partnerDriver.state.remaining : null };
});

// The truck does not leave a scene with the patient still on it, so put them on
// the cot and load them first. The cot's own steps are checked in verifyCotLoad.
const start = await where();
check("the wheel is refused while the patient is still on the ground", await pg.evaluate(async () => {
  const d = window.__proximate3d;
  const took = d.togglePartnerDriving();
  return took === false && d.partnerDriver === null;
}));
await pg.evaluate(() => window.__proximate3d.doors.set(["rearDriver", "rearCurb"], true));
await pg.evaluate(() => { const d = window.__proximate3d, r = d.rearPoint(); d.foot.enter({ x: r.x, z: r.z }, 0); d.cotAction("KeyU"); });
await pg.waitForFunction(() => window.__proximate3d.cot.state.site === "ground", null, { timeout: 30000 });
await pg.evaluate(() => { const d = window.__proximate3d, p = d.scenePeople.patient?.root.getAbsolutePosition(); if (p) d.cotView.place(p.x + 1, p.z); });
await pg.evaluate(() => { const d = window.__proximate3d; d.cotAction("KeyG"); d.cotAction("KeyT"); });
await pg.evaluate(() => { const d = window.__proximate3d, r = d.rearPoint(); d.cotView.place(r.x, r.z); });
for (let i = 0; i < 12; i++) {
  const ready = await pg.evaluate(() => {
    const d = window.__proximate3d;
    if (d.cot.state.moving) return false;
    if (d.cot.canLoad().ok) return true;
    d.cotAction("BracketRight");
    return false;
  });
  if (ready) break;
  await pg.waitForTimeout(400);
}
await pg.evaluate(() => window.__proximate3d.doors.set(["rearDriver", "rearCurb"], true));
await pg.evaluate(() => window.__proximate3d.cotAction("KeyU"));
await pg.waitForFunction(() => window.__proximate3d.cot.state.site === "mount", null, { timeout: 30000 });
await pg.evaluate(() => window.__proximate3d.foot.exit());
await pg.keyboard.press("KeyO");
await pg.waitForTimeout(300);
const handed = await where();
check("the partner takes the wheel", handed.s !== null && handed.phase === "transporting", `phase ${handed.phase}`);

// Drive, watching how far it ever strays from its own route.
// Two bars: on the road it tracks its lane; on the apron at the end it swings, the
// way a truck has to when the turn into a bay is tighter than its turning circle.
let worstCross = 0, worstApron = 0, maxSpeed = 0, arrived = null;
const APRON_M = 35;
for (let i = 0; i < 80; i++) {
  await pg.waitForTimeout(500);
  const w = await where();
  const onApron = w.s !== null && w.routeLen !== null && w.routeLen - w.s < APRON_M;
  if (onApron) worstApron = Math.max(worstApron, Math.abs(w.cross ?? 0));
  else worstCross = Math.max(worstCross, Math.abs(w.cross ?? 0));
  maxSpeed = Math.max(maxSpeed, w.speed);
  if (w.phase === "atHospital") { arrived = w; break; }
}
const end = arrived ?? await where();
check("it drives itself to the hospital", end.phase === "atHospital",
  `${start.d.toFixed(0)} m from the bay at the start, ${end.d.toFixed(0)} m at the end, phase ${end.phase}`);
check("it holds its lane on the road", worstCross < 2.5, `worst offset ${worstCross.toFixed(2)} m`);
check("it swings into the bay without leaving the block", worstApron < 9, `worst offset on the apron ${worstApron.toFixed(2)} m`);
check("it drove at a real road speed", maxSpeed > 8, `${maxSpeed.toFixed(1)} m/s`);
check("it is stopped at the bay", end.speed < 0.6, `${end.speed.toFixed(2)} m/s`);
check("it kept its wheels on the road", end.contacts === 4, `${end.contacts} wheels in contact`);

// Handing the wheel back leaves the vehicle where it is, under the player again.
await pg.keyboard.press("KeyO");
await pg.waitForTimeout(400);
check("the player can take the wheel back", await pg.evaluate(() => window.__proximate3d.partnerDriver === null));

const t = await pg.evaluate(() => window.__proximate3d.transport.times());
check("the transport time was recorded", typeof t.transport === "number" && t.transport > 0, JSON.stringify(t));
check("no page errors", errs.length === 0, errs.slice(0, 3).join(" | "));

console.log(`${pass} passed, ${fail} failed`);
await b.close();
process.exit(fail ? 1 : 0);
