// verifyCompartment.mjs: the Type III patient compartment is in the scene, it sits
// inside the module shell, it rides with the body, and C reaches the attendant seat
// in the back (a view from inside the compartment, facing the rear) without the eye
// drifting under acceleration.
// Needs the dev server: PROXIMATE_URL (default http://127.0.0.1:5391).
import { chromium } from "playwright";

const URL = (process.env.PROXIMATE_URL ?? "http://127.0.0.1:5391") + "/sim3d-pad.html?map=slice&cars=0&dispatch=999";
let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };

const b = await chromium.launch({ headless: true, executablePath: process.env.PROXIMATE_CHROMIUM || undefined, args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const pg = await b.newPage({ viewport: { width: 1000, height: 640 } });
const errs = [];
pg.on("pageerror", (e) => errs.push(e.message));
await pg.goto(URL, { waitUntil: "load" });
await pg.waitForFunction(() => window.__proximate3d?.interior, null, { timeout: 120000 });
await pg.waitForTimeout(1000);

// 1. The asset spec's named nodes all arrived. A node with more than one material
// comes in as `Name_primitiveN` meshes under a `Name` node, so strip that suffix.
const names = await pg.evaluate(() => window.__proximate3d.interior.root.getDescendants(false).map((m) => m.name.replace(/_primitive\d+$/, "")));
for (const want of ["Interior", "Bench", "CotRails", "CprSeat", "CabinetsStreet", "CabinetsCurb", "GrabRail", "Dome_1", "Dome_4"]) {
  check(`compartment has ${want}`, names.includes(want), names.length + " nodes");
}

// 2. Every part is inside the module shell, measured in the host frame (ground at
// y = 0, mid-wheelbase at z = 0). The shell runs x -1.18 to 1.18, y 0.95 to 2.85
// and z -3.50 to 0.80; the floor pan (0.86) and the rear step (0.67, to z -3.60)
// hang below and behind it by design, so the bars allow for those.
const box = await pg.evaluate(() => {
  const P = window.__proximate3d, host = P.model.host;
  // No BABYLON global on this page, so the matrix math is by hand: Babylon keeps
  // the matrix in .m, row-major, with the translation in m[12..14].
  const e = host.computeWorldMatrix(true).clone().invert().m;
  const xf = (x, y, z) => [x * e[0] + y * e[4] + z * e[8] + e[12], x * e[1] + y * e[5] + z * e[9] + e[13], x * e[2] + y * e[6] + z * e[10] + e[14]];
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const m of P.interior.root.getChildMeshes()) {
    for (const p of m.getBoundingInfo().boundingBox.vectorsWorld) {
      const q = xf(p.x, p.y, p.z);
      for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], q[i]); hi[i] = Math.max(hi[i], q[i]); }
    }
  }
  return { lo, hi };
});
const r3 = (a) => a.map((v) => v.toFixed(2)).join(", ");
check("compartment stays within the shell's width", box.lo[0] > -1.19 && box.hi[0] < 1.19, `x ${r3([box.lo[0], box.hi[0]])}`);
check("compartment stays between the floor pan and the roof", box.lo[1] > 0.6 && box.hi[1] < 2.9, `y ${r3([box.lo[1], box.hi[1]])}`);
check("compartment stays between the bulkhead and the rear step", box.lo[2] > -3.7 && box.hi[2] < 0.85, `z ${r3([box.lo[2], box.hi[2]])}`);

// 3. Sitting in the back puts the eye inside the compartment, facing the rear.
await pg.keyboard.press("KeyC");
await pg.waitForTimeout(300);
check("C from the driver's seat reaches the back", (await pg.evaluate(() => window.__proximate3d.view)) === "back");
const seat = await pg.evaluate(() => {
  const P = window.__proximate3d, host = P.model.host, cam = P.scene.activeCamera;
  const e = host.computeWorldMatrix(true).clone().invert().m, v = cam.globalPosition;
  const p = { x: v.x * e[0] + v.y * e[4] + v.z * e[8] + e[12], y: v.x * e[1] + v.y * e[5] + v.z * e[9] + e[13], z: v.x * e[2] + v.y * e[6] + v.z * e[10] + e[14] };
  // Column 3 of each world matrix is that node's forward axis; compare the two.
  const cm = cam.computeWorldMatrix(true).m, vm = P.vehicle.mesh.getWorldMatrix().m;
  return { ...p, dot: cm[8] * vm[8] + cm[10] * vm[10] };
});
check("the attendant's eye is inside the compartment",
  Math.abs(seat.x) < 1.13 && seat.y > 1.4 && seat.y < 2.78 && seat.z > -3.42 && seat.z < 0.72,
  `at ${seat.x.toFixed(2)}, ${seat.y.toFixed(2)}, ${seat.z.toFixed(2)}`);
check("the attendant faces the rear", seat.dot < -0.9, `dot ${seat.dot.toFixed(2)}`);

// 4. The eye holds its seat while the truck accelerates (the same regression the
// cab camera has: a stale world matrix slid the eye back through the bulkhead).
await pg.evaluate(() => {
  const P = window.__proximate3d; window.__eye = [];
  P.scene.onAfterRenderObservable.add(() => {
    const ch = P.vehicle.mesh, cam = P.scene.activeCamera, e = ch.computeWorldMatrix(true).clone().invert().m, v = cam.position;
    window.__eye.push({ v: P.vehicle.forwardSpeed(), x: v.x * e[0] + v.y * e[4] + v.z * e[8] + e[12], y: v.x * e[1] + v.y * e[5] + v.z * e[9] + e[13], z: v.x * e[2] + v.y * e[6] + v.z * e[10] + e[14] });
  });
});
await pg.keyboard.down("KeyW"); await pg.waitForTimeout(6000); await pg.keyboard.up("KeyW");
const r = await pg.evaluate(() => {
  const a = window.__eye, f = a[0];
  let worst = 0; for (const o of a) worst = Math.max(worst, Math.hypot(o.x - f.x, o.y - f.y, o.z - f.z));
  return { worst, vmax: Math.max(...a.map((o) => o.v)) };
});
check("accelerated to over 10 m/s", r.vmax > 10, `${r.vmax.toFixed(1)} m/s`);
check("the attendant's eye stays within 1 cm of its seat", r.worst < 0.01, `worst ${(r.worst * 100).toFixed(2)} cm`);

// 5. The cycle comes back round to the driver's seat.
await pg.evaluate(() => window.__proximate3d.vehicle.input && (window.__proximate3d.vehicle.input.brake = 1));
await pg.keyboard.press("KeyC"); await pg.waitForTimeout(150);
const chase = await pg.evaluate(() => window.__proximate3d.view);
await pg.keyboard.press("KeyC"); await pg.waitForTimeout(150);
const backToCab = await pg.evaluate(() => window.__proximate3d.view);
check("C cycles back, chase, cab", chase === "chase" && backToCab === "cab", `${chase} then ${backToCab}`);
check("no page errors", errs.length === 0, errs.slice(0, 3).join(" | "));
console.log(`${pass} passed, ${fail} failed`);
await b.close();
process.exit(fail ? 1 : 0);
