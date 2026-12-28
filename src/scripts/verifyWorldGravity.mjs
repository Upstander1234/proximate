// verifyWorldGravity.mjs: put-down things fall, land, rest, and fall again when what held them goes
// (src/sim3d/world/physics.js on Havok, src/world/gravity.js). Run: node src/scripts/verifyWorldGravity.mjs
import fs from "node:fs";
import HavokPhysics from "@babylonjs/havok";
import { NullEngine, Scene, Vector3, HavokPlugin, MeshBuilder, PhysicsAggregate, PhysicsShapeType, TransformNode, Logger } from "@babylonjs/core";
import { createWorldPhysics } from "../sim3d/world/physics.js";
import { LOOSE, KNOCKABLE, RELEASE_M, fallStep, inPath, struckVelocity } from "../world/gravity.js";

Logger.LogLevels = Logger.ErrorLogLevel;
const hk = await HavokPhysics({ wasmBinary: fs.readFileSync(new URL("../../node_modules/@babylonjs/havok/lib/esm/HavokPhysics.wasm", import.meta.url)) });
let pass = 0, fail = 0;
const ok = (name, cond, note = "") => { if (cond) pass++; else { fail++; console.log(`  FAIL ${name} ${note}`); } };
const f = (v) => v.toFixed(3);

function makeWorld() {
  const scene = new Scene(new NullEngine());
  scene.enablePhysics(new Vector3(0, -9.81, 0), new HavokPlugin(false, hk));
  const pe = scene.getPhysicsEngine();
  const fixed = (mesh) => { const a = new PhysicsAggregate(mesh, PhysicsShapeType.BOX, { mass: 0 }, scene); a.shape.filterMembershipMask = 1; return a; };
  const ground = MeshBuilder.CreateGround("ground", { width: 200, height: 200 }, scene); // as buildWorld lays it
  fixed(ground);
  const box = (name, w, h, d, x, y, z) => { const m = MeshBuilder.CreateBox(name, { width: w, height: h, depth: d }, scene); m.position.set(x, y, z); return { mesh: m, agg: fixed(m) }; };
  const physics = createWorldPhysics(scene);
  const run = (s, o) => { for (let i = 0; i < s * 60; i++) { pe._step(1 / 60); physics.step(1 / 60, o); } };
  const thing = (spec, x, y, z) => { const n = new TransformNode("thing", scene); n.position.set(x, y, z); const it = physics.item(n, spec); return { n, it }; };
  return { scene, physics, box, run, thing };
}

console.log("[FALLING AND RESTING]");
{
  const w = makeWorld();
  for (const [name, spec] of Object.entries(LOOSE)) {
    const t = w.thing(spec, 0, 1.2, 0);
    t.it.drop(); w.run(0.2);
    ok(`${name} is falling`, t.n.position.y < 1.2 && t.n.position.y > 0.5, f(t.n.position.y));
    w.run(2.5);
    ok(`${name} lands on the ground`, Math.abs(t.n.position.y) < 0.03, f(t.n.position.y));
    ok(`${name} costs nothing at rest`, !t.it.falling && w.physics.counts().falling === 0);
    t.it.take(); t.n.position.set(50, 0, 50);
  }
}
{
  const w = makeWorld();
  const table = w.box("table", 1.2, 0.75, 0.8, 0, 0.375, 0);
  const t = w.thing(LOOSE.drugBox, 0, 0.75 + RELEASE_M, 0);
  t.it.drop(); w.run(2);
  ok("rests on a table, not the floor", Math.abs(t.n.position.y - 0.75) < 0.03, f(t.n.position.y));
  table.agg.dispose(); table.mesh.dispose();
  w.run(2);
  ok("falls when the table goes", Math.abs(t.n.position.y) < 0.03, f(t.n.position.y));
}
{
  const w = makeWorld();
  const a = w.thing(LOOSE.traumaBag, 0, RELEASE_M, 0);
  a.it.drop(); w.run(1.5);
  const b = w.thing(LOOSE.drugBox, 0, 0.6, 0);
  b.it.drop(); w.run(2);
  ok("one bag stacks on another once it has settled", b.n.position.y > 0.15 || Math.hypot(b.n.position.x, b.n.position.z) > 0.3, `${f(b.n.position.x)} ${f(b.n.position.y)} ${f(b.n.position.z)}`);
  a.it.take(); a.n.position.set(30, 0, 0);
  w.run(2.5);
  ok("the one on top falls when the one under it is picked up", b.n.position.y < 0.05, f(b.n.position.y));
}
console.log("[KNOCKS]");
{
  const truck = (speed, z = -4) => ({ x: 0, y: 1.8, z, yaw: 0, vx: 0, vz: speed, halfLen: 3.5, halfWid: 1.2, mass: 5900 });
  ok("a parked truck knocks nothing", !inPath(truck(0), 0, 0, 0.3, 0));
  ok("a driving one reaches what is just ahead", inPath(truck(8), 0, 0, 0.3, 0));
  ok("but not what is beside it", !inPath(truck(8), 3, 0, 0.3, 0));
  ok("or a floor upstairs", !inPath(truck(8), 0, 0, 0.3, 6));
  const light = struckVelocity(truck(10), LOOSE.drugBox.mass), heavy = struckVelocity(truck(10), 1500), car = struckVelocity({ ...truck(10), mass: 80 }, 60);
  ok("a truck barely notices a bag", light.z > 10, f(light.z));
  ok("a heavy thing leaves slower", heavy.z < light.z && heavy.z > 7, f(heavy.z));
  ok("something light moving passes on far less", car.z < 7, f(car.z));

  const w = makeWorld();
  for (const [kind, spec] of Object.entries(KNOCKABLE)) {
    const t = w.thing(spec, 0, 0, 0);
    t.it.drop(); w.run(1.5);
    t.it.strike(truck(6));
    w.run(5);
    ok(`${kind} is thrown ahead and comes to rest`, t.n.position.z > 1 && !t.it.falling, `z ${f(t.n.position.z)} moving ${t.it.falling}`);
    ok(`${kind} ends on the ground`, t.n.position.y > -0.1 && t.n.position.y < 0.8, f(t.n.position.y));
    t.it.dispose();
  }
  const t = w.thing(LOOSE.monitor, 0, 0, 0);
  t.it.drop(); w.run(1.5);
  w.run(1 / 60, { movers: [truck(8)] });
  ok("driving into a thing on the ground sets it moving", t.it.falling);
}

console.log("[FOLLOWERS]");
{
  const w = makeWorld();
  w.box("curb", 2, 0.15, 2, 0, 0.075, 0);
  const cot = w.physics.follower();
  w.run(0.1);
  let y = cot.step(0, [[0, 0]], 1 / 60);
  ok("rolled onto a curb it is on the curb at once", Math.abs(y - 0.15) < 0.01, f(y));
  y = cot.step(y, [[5, 0]], 1 / 60);
  ok("off the curb it does not snap down", y > 0.14, f(y));
  for (let i = 0; i < 60; i++) y = cot.step(y, [[5, 0]], 1 / 60);
  ok("and falls to the road", Math.abs(y) < 0.005, f(y));
  y = cot.step(0.15, [[1.1, 0], [0.9, 0]], 1 / 60);
  ok("one wheel on the curb holds it up", Math.abs(y - 0.15) < 0.01, f(y));
  const s = { y: 2, vy: 0 };
  let t = 0, hit = 0;
  while (!hit) { hit = fallStep(s, 0, 1 / 600); t += 1 / 600; }
  ok("a 2 m fall takes 0.64 s", Math.abs(t - Math.sqrt(4 / 9.81)) < 0.01, f(t));
}

console.log("[COST]");
{
  const w = makeWorld();
  const things = Array.from({ length: 12 }, (_, i) => w.thing(LOOSE.traumaBag, i, 1, 0));
  for (const t of things) t.it.drop();
  let start = performance.now(); w.run(0.5);
  const falling = (performance.now() - start) / 30;
  w.run(3);
  start = performance.now(); w.run(5);
  const resting = (performance.now() - start) / 300;
  console.log(`  12 things: ${falling.toFixed(3)} ms a step falling, ${resting.toFixed(3)} ms at rest (engine included)`);
  ok("12 falling things cost under 2 ms a step", falling < 2, f(falling));
  ok("12 resting things cost under 0.3 ms a step", resting < 0.3, f(resting));
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
