// verifyRoughRide.mjs: when driving with a patient aboard counts as rough (src/sim3d/call/roughRide.js).
//   node src/scripts/verifyRoughRide.mjs
import { createRideWatch } from "../sim3d/call/roughRide.js";

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };

/** Drive along +z at 15 m/s and hold one acceleration (in g) for s seconds. */
function run(watch, gx, gz, s) {
  let growls = 0; const hard = [];
  for (let t = 0; t < s - 1e-9; t += 1 / 60) {
    const r = watch.step(1 / 60, { x: gx * 9.81, z: gz * 9.81 }, { x: 0, z: 15 });
    if (r.growl) growls++;
    if (r.hard) hard.push(r.hard);
  }
  return { growls, hard };
}

const gentle = run(createRideWatch(), 0.1, -0.2, 5);
check("gentle driving is quiet", gentle.growls === 0 && !gentle.hard.length);
const tap = run(createRideWatch(), 0, -0.65, 0.3);
check("a tap of the brake growls but is not counted", tap.growls > 0 && !tap.hard.length, JSON.stringify(tap));
const stop = run(createRideWatch(), 0, -0.65, 3);
check("a long hard stop is one hard moment", stop.hard.join() === "brake", stop.hard.join());
const bend = run(createRideWatch(), 0.55, 0, 2);
check("a hard corner says corner", bend.hard.join() === "corner", bend.hard.join());
const wall = run(createRideWatch(), 0, -12, 1 / 60);
check("running into something counts at once", wall.hard.join() === "hit", wall.hard.join());
const w = createRideWatch();
const twice = [...run(w, 0, -0.65, 2).hard, ...run(w, 0, 0, 2).hard, ...run(w, 0.55, 0, 2).hard];
check("a second one counts after a calm spell", twice.join() === "brake,corner", twice.join());

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
