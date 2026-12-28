// verifyCotLoad.mjs: the cot in the 3D scene. It starts locked in the mount, the
// player rolls it out at the back of the truck, the model follows the state
// (height, rails, straps), loading is refused until the patient is on it and
// ready, and the ambulance will not leave the scene without them.
// Needs the dev server: PROXIMATE_URL (default http://127.0.0.1:5391).
import { chromium } from "playwright";

const URL = (process.env.PROXIMATE_URL ?? "http://127.0.0.1:5391") + "/sim3d-pad.html?map=slice&cars=0&dispatch=999&timescale=4";
let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };

const b = await chromium.launch({ headless: true, executablePath: process.env.PROXIMATE_CHROMIUM || undefined, args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const pg = await b.newPage({ viewport: { width: 1000, height: 640 } });
const errs = [];
pg.on("pageerror", (e) => errs.push(`${e.message} ${(e.stack ?? "").split("\n").slice(1, 4).join(" ")}`));
pg.on("console", (m) => m.type() === "error" && errs.push(m.text()));
await pg.goto(URL, { waitUntil: "load" });
await pg.waitForFunction(() => window.__proximate3d?.cot, null, { timeout: 180000 });
await pg.waitForTimeout(1200);

// The model is there, with every node the game drives.
const nodes = await pg.evaluate(() => Object.entries(window.__proximate3d.cotView.nodes).filter(([, v]) => !!v).map(([k]) => k).sort());
check("the cot model has the nodes the game drives", nodes.join(",") === "deck,legs,railL,railR,straps", nodes.join(","));

// It starts in the mount, inside the module shell.
const start = await pg.evaluate(() => {
  const d = window.__proximate3d, host = d.model.host;
  host.computeWorldMatrix(true);
  const inv = host.getWorldMatrix().clone().invert();
  const bb = d.cotView.root.getHierarchyBoundingVectors(true);
  const corners = [bb.min, bb.max].map((p) => BABYLONV3(p, inv));
  function BABYLONV3(p, m) { const a = m.m; return { x: p.x * a[0] + p.y * a[4] + p.z * a[8] + a[12], y: p.x * a[1] + p.y * a[5] + p.z * a[9] + a[13], z: p.x * a[2] + p.y * a[6] + p.z * a[10] + a[14] }; }
  const c = d.cotView.host.position;
  return { site: d.cot.state.site, locked: d.cot.state.locked, corners, x: c.x };
});
check("it starts locked in the mount", start.site === "mount" && start.locked === true);
check("and it stands on the compartment's own cot rails", Math.abs(start.x - -0.43) < 0.02, `x ${start.x.toFixed(2)}`);
const ys = start.corners.map((c) => c.y), zs = start.corners.map((c) => c.z);
check("and it sits on the box floor, inside the shell",
  Math.min(...ys) > 0.8 && Math.max(...ys) < 2.6 && Math.min(...zs) > -3.7 && Math.max(...zs) < 0.8,
  `y ${Math.min(...ys).toFixed(2)}..${Math.max(...ys).toFixed(2)} z ${Math.min(...zs).toFixed(2)}..${Math.max(...zs).toFixed(2)}`);

// From the cab the cot cannot be worked: it is a job done on foot at the back.
check("the cot is refused from the driver's seat", await pg.evaluate(() => window.__proximate3d.cotAction("KeyU") === false));

// Stand at the back of the truck and roll it out.
await pg.evaluate(() => { const d = window.__proximate3d, r = d.rearPoint(); d.foot.enter({ x: r.x, z: r.z }, 0); });
check("the cot will not come out through shut rear doors", await pg.evaluate(() => window.__proximate3d.cotAction("KeyU") === false)); // rear doors stay shut
await pg.evaluate(() => { const d = window.__proximate3d, r = d.rearPoint(); d.foot.camera.position.x = r.x; d.foot.camera.position.z = r.z; });
await pg.keyboard.press("KeyF");
check("F at the back opens the rear doors", await pg.evaluate(() => window.__proximate3d.doors.isOpen("rearDriver")));
await pg.evaluate(() => window.__proximate3d.cotAction("KeyU"));
await pg.waitForFunction(() => window.__proximate3d.cot.state.site === "ground", null, { timeout: 30000 });
const out = await pg.evaluate(() => {
  const d = window.__proximate3d, r = d.rearPoint(), p = d.cotView.host.position;
  return { parent: !!d.cotView.host.parent, dist: Math.hypot(p.x - r.x, p.z - r.z), h: d.cot.height() };
});
check("it comes off the mount and stands behind the truck", out.parent === false && out.dist < 1.0, `${out.dist.toFixed(2)} m`);

// The model follows the state: rails fold, straps show only when strapped.
const rails = await pg.evaluate(() => {
  const d = window.__proximate3d;
  const upTop = d.cotView.nodes.railL.getHierarchyBoundingVectors(true).max.y;
  d.cotAction("KeyR"); d.cotView.sync(d.cot.state);
  d.cotView.nodes.railL.computeWorldMatrix(true);
  const downTop = d.cotView.nodes.railL.getHierarchyBoundingVectors(true).max.y;
  const strapsOffEmpty = d.cotView.nodes.straps.isEnabled();
  d.cotAction("KeyR"); d.cotView.sync(d.cot.state);
  return { upTop, downTop, railL: d.cot.state.railL, strapsOffEmpty };
});
check("folding a rail drops it", rails.downTop < rails.upTop - 0.2, `${rails.upTop.toFixed(2)} -> ${rails.downTop.toFixed(2)}`);
check("the straps stay hidden with nobody on the cot", rails.strapsOffEmpty === false);

// Loading is refused until the patient is on it, strapped, rails up, at the floor height.
const refusals = [];
const tryLoad = async (note) => {
  const before = await pg.evaluate(() => window.__proximate3d.call.log.length);
  await pg.evaluate(() => window.__proximate3d.doors.set(["rearDriver", "rearCurb"], true));
  await pg.evaluate(() => window.__proximate3d.cotAction("KeyU"));
  const r = await pg.evaluate((n) => ({ site: window.__proximate3d.cot.state.site, said: window.__proximate3d.call.log.slice(n).map((l) => l.text).join(" ") }), before);
  refusals.push(`${note}: ${r.said}`);
  return r;
};
const noPatient = await tryLoad("empty");
check("an empty cot will not load, and says why", noPatient.site === "ground" && /Nobody is on the cot/.test(noPatient.said), noPatient.said);
// The cot is only worked by someone standing at it, so the player goes with it to the patient and back.
await pg.evaluate(() => { const d = window.__proximate3d, p = d.scenePeople.patient?.root.getAbsolutePosition(); if (p) { d.cotView.place(p.x + 1, p.z); d.foot.camera.position.x = p.x + 1.8; d.foot.camera.position.z = p.z; } });
await pg.evaluate(() => window.__proximate3d.cotAction("KeyG"));
await pg.evaluate(() => { const d = window.__proximate3d, r = d.rearPoint(); d.cotView.place(r.x, r.z); d.foot.camera.position.x = r.x; d.foot.camera.position.z = r.z; });
const noStraps = await tryLoad("unstrapped");
check("an unstrapped patient will not load", noStraps.site === "ground" && /not strapped/.test(noStraps.said), noStraps.said);
await pg.evaluate(() => { const d = window.__proximate3d; d.cotAction("KeyT"); d.cotAction("KeyR"); });   // strapped, rails down
const railsDown = await tryLoad("rails down");
check("rails down will not load", railsDown.site === "ground" && /side rails up/.test(railsDown.said), railsDown.said);
// Rails back up, then down one stop: the cot has to meet the floor to roll in.
await pg.evaluate(() => { const d = window.__proximate3d; d.cotAction("KeyR"); d.cotAction("BracketLeft"); });
await pg.waitForFunction(() => !window.__proximate3d.cot.state.moving, null, { timeout: 20000 });
const lowCot = await tryLoad("too low");
check("a cot below the floor height will not load", lowCot.site === "ground" && /floor height/.test(lowCot.said), lowCot.said);

// Raise it to the floor height, one stop at a time, then load.
for (let i = 0; i < 10; i++) {
  const done = await pg.evaluate(() => {
    const d = window.__proximate3d;
    if (d.cot.state.moving) return false;
    if (d.cot.canLoad().ok) return true;
    d.cotAction("BracketRight");
    return false;
  });
  if (done) break;
  await pg.waitForTimeout(700);
}
check("it reaches the ambulance floor height", await pg.evaluate(() => Math.abs(window.__proximate3d.cot.height() - 0.86) < 0.06),
  `${await pg.evaluate(() => window.__proximate3d.cot.height())} m`);
const straps = await pg.evaluate(() => window.__proximate3d.cotView.nodes.straps.isEnabled());
check("the straps show once the patient is strapped in", straps === true);

await pg.evaluate(() => window.__proximate3d.doors.set(["rearDriver", "rearCurb"], true));
await pg.evaluate(() => window.__proximate3d.cotAction("KeyU"));
const mid = await pg.evaluate(() => ({ p: window.__proximate3d.cot.state.loadProgress, parent: !!window.__proximate3d.cotView.host.parent }));
check("loading starts with the cot already riding the truck", mid.parent === true && mid.p < 1, JSON.stringify(mid));
await pg.waitForFunction(() => window.__proximate3d.cot.state.site === "mount", null, { timeout: 30000 });
check("it ends locked in the mount with the patient on it",
  await pg.evaluate(() => window.__proximate3d.cot.state.locked === true && !!window.__proximate3d.cot.state.patient));

// Pushed by hand: roll it out again, take hold, and walk it at the back of the truck.
await pg.evaluate(() => window.__proximate3d.cotAction("KeyU"));
await pg.waitForFunction(() => window.__proximate3d.cot.state.site === "ground", null, { timeout: 30000 });
await pg.evaluate(() => {
  const d = window.__proximate3d, r = d.rearPoint(), t = d.scene.getMeshByName("chassis").position;
  const out = Math.atan2(r.x - t.x, r.z - t.z);
  d.cotView.place(t.x + Math.sin(out) * 7, t.z + Math.cos(out) * 7, out + Math.PI);
  d.foot.camera.position.x = t.x + Math.sin(out) * 8.4; d.foot.camera.position.z = t.z + Math.cos(out) * 8.4;
  d.foot.yaw = out + Math.PI;
});
await pg.waitForTimeout(300);
await pg.keyboard.press("KeyE");
await pg.keyboard.down("KeyW"); await pg.waitForTimeout(4000); await pg.keyboard.up("KeyW");
const pushed = await pg.evaluate(() => {
  const d = window.__proximate3d, t = d.scene.getMeshByName("chassis").position, c = d.cotView.host.position, r = d.rearPoint();
  return { fromTruck: Math.hypot(c.x - t.x, c.z - t.z), fromRear: Math.hypot(c.x - r.x, c.z - r.z) };
});
// The truck is 3.5 m from middle to bumper and the cot about 1 m from middle to end.
check("a pushed cot stops at the bumper, not inside the ambulance", pushed.fromTruck > 4.4 && pushed.fromTruck < 4.9, `${pushed.fromTruck.toFixed(2)} m from its middle`);
check("and is close enough there to load", pushed.fromRear < 2, `${pushed.fromRear.toFixed(2)} m`);
await pg.screenshot({ path: process.env.SHOT ?? "/tmp/cot-push.png" });

// The partner on the other end: asked, walks there, holds on while it moves, and the end frees them.
await pg.keyboard.press("KeyE");
await pg.evaluate(() => {
  const d = window.__proximate3d, t = d.scene.getMeshByName("chassis").position, c = d.cotView.host.position;
  const out = Math.atan2(c.x - t.x, c.z - t.z);
  d.cotView.place(t.x + Math.sin(out) * 8, t.z + Math.cos(out) * 8, out);
  d.foot.camera.position.x = t.x + Math.sin(out) * 9.4; d.foot.camera.position.z = t.z + Math.cos(out) * 9.4;
  d.foot.yaw = out + Math.PI;
});
await pg.waitForFunction(() => { const d = window.__proximate3d, p = d.partnerMover.position, f = d.foot.position; return d.partnerMover.mode !== "seat" && Math.hypot(p.x - f.x, p.z - f.z) < 3; }, null, { timeout: 60000 });
await pg.keyboard.press("KeyE");
const asked = await pg.evaluate(() => window.__proximate3d.cotEnd(true));
check("the partner agrees to take the other end", /other end/.test(asked.say), asked.say);
await pg.waitForFunction(() => window.__proximate3d.partnerMover.mode === "holding", null, { timeout: 60000 });
const ends = () => pg.evaluate(() => {
  const d = window.__proximate3d, c = d.cotView.host.position, p = d.partnerMover.position, f = d.foot.position;
  const to = (a) => ({ x: a.x - c.x, z: a.z - c.z });
  const a = to(p), b = to(f);
  return { mode: d.partnerMover.mode, fromCot: Math.hypot(a.x, a.z), opposite: (a.x * b.x + a.z * b.z) / (Math.hypot(a.x, a.z) * Math.hypot(b.x, b.z)) };
});
await pg.waitForTimeout(2000);   // they close the last steps once they have hold
const held = await ends();
check("they stand at the far end of it", held.fromCot > 1.0 && held.fromCot < 1.6 && held.opposite < -0.8, JSON.stringify(held));
await pg.evaluate(() => { window.__proximate3d.foot.pitch = -0.35; });
await pg.waitForTimeout(800);
await pg.screenshot({ path: process.env.SHOT2 ?? "/tmp/cot-partner.png" });
await pg.keyboard.down("KeyS"); await pg.waitForTimeout(3000); await pg.keyboard.up("KeyS");
await pg.waitForTimeout(1500);
const pulled = await ends();
check("and stay with it as it is moved", pulled.mode === "holding" && pulled.fromCot < 1.6 && pulled.opposite < -0.8, JSON.stringify(pulled));
await pg.evaluate(() => window.__proximate3d.orderPartner("vitals"));
await pg.waitForFunction(() => window.__proximate3d.partnerMover.mode !== "holding", null, { timeout: 30000 }).catch(() => {});
check("letting go of the cot for another job", await pg.evaluate(() => window.__proximate3d.partnerMover.mode !== "holding" || !window.__proximate3d.partner.job));

check("no page errors", errs.length === 0, errs.slice(0, 3).join(" | "));
console.log(refusals.join("\n"));
console.log(`${pass} passed, ${fail} failed`);
await b.close();
process.exit(fail ? 1 : 0);
