// verifyShadowCull.mjs: which casters a shadow cascade keeps (src/sim3d/render/shadowCull.js).
import { Frustum, Matrix, Vector3 } from "@babylonjs/core";
import { castsInto } from "../sim3d/render/shadowCull.js";

let pass = 0, fail = 0;
const check = (name, ok) => { if (ok) pass++; else fail++; console.log(`${ok ? "ok  " : "FAIL"} ${name}`); };

// A cascade 20 m wide and tall looking straight down on the origin.
const view = Matrix.LookAtLH(new Vector3(0, 50, 0), Vector3.Zero(), new Vector3(0, 0, 1));
const planes = Frustum.GetPlanes(view.multiply(Matrix.OrthoOffCenterLH(-10, 10, -10, 10, 0, 100)));
const at = (x, y, z) => new Vector3(x, y, z);

check("inside is drawn", castsInto(planes, at(0, 1, 0), 1));
check("straddling an edge is drawn", castsInto(planes, at(10.5, 1, 0), 1));
check("past a side is skipped", !castsInto(planes, at(12, 1, 0), 1));
check("past the other side is skipped", !castsInto(planes, at(0, 1, -12), 1));
check("nearer the sun than the box is still drawn", castsInto(planes, at(0, 300, 0), 1));
check("too small for the map's texels is skipped", !castsInto(planes, at(0, 1, 0), 0.01, 0.02));

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
