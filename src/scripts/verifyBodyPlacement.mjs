// verifyBodyPlacement.mjs: the walk-up flat and the generic call house share one body placement
// rule (sim3d/world/bodyPlacement.js), so sitting and lying heights cannot drift apart.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { walkUpPlan } from "../sim3d/world/walkUpPlan.js";
import { walkUpPosture, bodyRoot, BODY_HALF, HIP, SEAT_IN } from "../sim3d/world/walkUpPosture.js";
import { bodySize, lyingUp, sittingUp, baseStatureShift, bodyRootAt, placePosture } from "../sim3d/world/bodyPlacement.js";
import { childProfile } from "../sim3d/people/childBody.js";

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };
const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol;

const plan = walkUpPlan(5.5, 7, 3);
const piece = (id) => plan.props.find((p) => p.id === id);
const adult = bodySize("a", null), kid = bodySize("a", childProfile(6));

check("the shared body size matches the child body helpers", near(adult.hip, HIP.a) && adult.bodyHalf === BODY_HALF
  && kid.bodyHalf < BODY_HALF && kid.hip < adult.hip);
check("lying height is surface plus half the trunk depth", near(lyingUp(0.55, null), 0.55 + BODY_HALF)
  && near(lyingUp(0.55, childProfile(6)), 0.55 + kid.bodyHalf));
check("sitting height is surface plus trunk depth minus scaled hip", near(sittingUp(0.45, "a", null), 0.45 + BODY_HALF - HIP.a)
  && near(sittingUp(0.45, "a", childProfile(6)), 0.45 + kid.bodyHalf - kid.hip));
check("base stature shift uses the child profile's height scale", near(baseStatureShift(1.75, childProfile(6)), (1.75 - 1.75 * childProfile(6).heightScale) / 2));

// The walk-up's own placements now come from the shared rule.
const sofa = walkUpPosture(plan, { room: "living", posture: "sofaSit" });
const sofaPiece = piece("sofa") ?? piece("couch");
const sofaSurface = (sofaPiece ? 0.43 / 0.82 * sofaPiece.h : 0.43);
check("the walk-up sofa sitter uses the shared seat height", near(sofa.up, sittingUp(sofaSurface, "a", null)),
  `${sofa.up.toFixed(4)} vs ${sittingUp(sofaSurface, "a", null).toFixed(4)}`);
const bed = walkUpPosture(plan, { room: "bedroom", posture: "bed" });
const bedPiece = piece("mattress");
check("the walk-up bed lying body uses the shared lying height", near(bed.up, lyingUp(bedPiece.h, null)),
  `${bed.up.toFixed(4)} vs ${lyingUp(bedPiece.h, null).toFixed(4)}`);
const floor = walkUpPosture(plan, { room: "bathroom", posture: "supine" });
check("the walk-up floor body uses the shared floor height", near(floor.up, lyingUp(0, null)) && floor.up === BODY_HALF);
const floorSit = walkUpPosture(plan, { room: "living", posture: "floorSit" });
check("the walk-up floor sitter uses the shared floor sitting height", near(floorSit.up, sittingUp(0, "a", null)));
const lyingRoot = bodyRoot({ ...bed, local: { x: 1, z: 2 } }, "a", null);
const sharedRoot = bodyRootAt({ ...bed, local: { x: 1, z: 2 } }, "a", null);
check("the walk-up root and the shared root are the same", near(lyingRoot.x, sharedRoot.x) && near(lyingRoot.z, sharedRoot.z)
  && near(lyingRoot.yaw, sharedRoot.yaw));
check("the shared placePosture reproduces the walk-up result", (() => {
  const direct = placePosture({ anchor: { yaw: sofa.yaw, onEdge: false }, piece: sofaPiece, surfaceTop: sofaSurface, lying: false, onFloor: false });
  return near(direct.x, sofa.x) && near(direct.z, sofa.z) && near(direct.yaw, sofa.yaw) && near(direct.up, sofa.up);
})());

// Generic house and walk-up use the one module; neither carries the arithmetic any more.
const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const read = (p) => readFileSync(join(root, p), "utf8");
const stage = read("src/sim3d/call/callStage.js");
const posture = read("src/sim3d/world/walkUpPosture.js");
check("the generic call house imports the shared placement helpers",
  /from "\.\.\/world\/bodyPlacement\.js"/.test(stage)
  && /lyingUp\(/.test(stage) && /sittingUp\(/.test(stage) && /baseStatureShift\(/.test(stage));
check("the walk-up imports the same module and re-exports its constants",
  /from "\.\/bodyPlacement\.js"/.test(posture) && /export \{ BODY_HALF, HIP, SEAT_IN, EDGE_IN, STATURE \}/.test(posture)
  && /placePosture\(/.test(posture) && /bodyRootAt\(/.test(posture));
check("the generic house has no second copy of the placement constants",
  !/const\s+BODY_HALF\s*=/.test(stage) && !/const\s+HIP\s*=/.test(stage) && !/const\s+SEAT_IN\s*=/.test(stage));
check("the walk-up has no second copy of the placement constants",
  !/const\s+BODY_HALF\s*=/.test(posture) && !/const\s+HIP\s*=/.test(posture) && !/const\s+SEAT_IN\s*=/.test(posture));
check("neither path computes lying or sitting height itself",
  !/top \+ bodyHalf/.test(stage) && !/seatTop \+ bodyHalf - hip/.test(stage) && !/sitRootY/.test(stage)
  && !/surface \+ bh/.test(posture) && !/bh - hip/.test(posture));
check("the shared module touches no clinical or protected module",
  !/^import .*(physio|physiology|ecg|twelveLead|drugs\.js|procedures\.js)/m.test(read("src/sim3d/world/bodyPlacement.js")));

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
