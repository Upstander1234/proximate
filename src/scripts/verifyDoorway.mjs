// verifyDoorway.mjs: a door is not shut on whoever is standing in it (src/sim3d/world/doorway.js),
// and is shut as usual from either side of it. Pure.
//
//   node src/scripts/verifyDoorway.mjs
import { inDoorway } from "../sim3d/world/doorway.js";

let pass = 0, fail = 0;
const check = (name, ok) => { if (ok) pass++; else { fail++; console.log("FAIL", name); } };

// A leaf 1 m wide in a wall that runs along x at z = 0, its top at about 2 m.
const box = { x: 0, y: 1.04, z: 0, w: 1, d: 0.08, rotY: 0 };
const at = (x, z, y = 1.63) => ({ x, y, z });
check("standing in the doorway", inDoorway(box, at(0, 0)));
check("a shoulder still in it", inDoorway(box, at(0.3, 0.2)));
check("in front of it", !inDoorway(box, at(0, 0.5)));
check("behind it", !inDoorway(box, at(0, -0.5)));
check("beside it", !inDoorway(box, at(0.9, 0)));
check("the storey above", !inDoorway(box, at(0, 0, 4.7)));
check("nobody on foot", !inDoorway(box, null));
// The same door turned a quarter turn: the wall now runs along z.
const turned = { ...box, rotY: Math.PI / 2 };
check("turned: in it", inDoorway(turned, at(0.2, 0.3)));
check("turned: in front", !inDoorway(turned, at(0.5, 0)));

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
