// verifyKeepOut.mjs: the walker cannot go through the cot or floor kit, and is never trapped by them.
import { createKeepOut, STEP_OVER_S, WALKER_R } from "../sim3d/player/keepOut.js";

let fails = 0;
const check = (name, ok) => { console.log(`${ok ? "PASS" : "FAIL"} ${name}`); if (!ok) fails++; };

const DT = 1 / 60, V = 1.4;
/** Walk from `at` with velocity (vx, vz) for `s` seconds. */
function walk(keep, at, vx, vz, s, boxes) {
  for (let i = 0; i < Math.round(s / DT); i++) at = keep(at, { x: at.x + vx * DT, z: at.z + vz * DT }, boxes, DT);
  return at;
}
const cot = { key: "cot", x: 0, z: 0, yaw: 0, halfLen: 1.015, halfWid: 0.29 };
const bag = { key: "trauma", x: 0, z: 0, yaw: 0, halfLen: 0.15, halfWid: 0.275, step: true };

let p = walk(createKeepOut(), { x: -2, z: 0 }, V, 0, 5, [cot]);
check("walking into the side of the cot stops beside it, however long", Math.abs(p.x + cot.halfWid + WALKER_R) < 1e-6);
p = walk(createKeepOut(), { x: 0, z: -3 }, 0, V, 5, [cot]);
check("walking into the end of the cot stops at it", Math.abs(p.z + cot.halfLen + WALKER_R) < 1e-6);
p = walk(createKeepOut(), { x: -1, z: -0.5 }, V, V, 1.2, [cot]);
check("walking at it on a slant slides along it", p.x < -cot.halfWid - WALKER_R + 1e-6 && p.z > 0.8);
const turned = { ...cot, yaw: 0.7 };
p = walk(createKeepOut(), { x: -2, z: 0 }, V, 0, 2, [turned]);
check("a turned cot stops the walker too", p.x < 0);
p = walk(createKeepOut(), { x: 0.1, z: 0 }, V, 0, 1, [cot]);
check("someone already inside it walks out", p.x > 1);
p = walk(createKeepOut(), { x: 2, z: 0 }, V, 0, 1, [cot]);
check("walking away from it is not slowed", Math.abs(p.x - (2 + V)) < 1e-6);

const keep = createKeepOut();
p = walk(keep, { x: 0, z: -0.45 }, 0, V, STEP_OVER_S - 0.1, [bag]);
check("a bag stops the walker at first", Math.abs(p.z + bag.halfLen + WALKER_R) < 1e-6);
p = walk(keep, p, 0, V, 1, [bag]);
check("and is stepped over by walking on", p.z > bag.halfLen + WALKER_R);
const two = createKeepOut();
p = walk(two, { x: 0, z: -0.45 }, 0, V, 0.4, [bag]);
p = walk(two, p, 0, -V, 0.3, [bag]);
p = walk(two, p, 0, V, 0.55, [bag]);
check("backing off starts the count again", p.z < -bag.halfLen - WALKER_R + 1e-6);
p = createKeepOut()({ x: -2, z: 0 }, { x: -2, z: 0 }, [cot], 0);
check("a frame with no time changes nothing", p.x === -2 && p.z === 0);

console.log(fails ? `${fails} FAILED` : "all passed");
process.exit(fails ? 1 : 0);
