// verifyChildBodiesEverywhere.mjs: child bodies are used for child patients everywhere the 3D
// call places one: cot, stair chair, ground and furniture, hands-on sites and the by-hand carry
// grip. Uses the scenario data's own ages; no clinical values are read or changed.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { SCEN } from "../data/scenarios.js";
import { childProfile, bodyMetrics, hipHeightFor, seatedRootY, statureFor, ADULT_BODY_HALF } from "../sim3d/people/childBody.js";
import { walkUpPlan } from "../sim3d/world/walkUpPlan.js";
import { walkUpPosture, bodyRoot, HIP, STATURE } from "../sim3d/world/walkUpPosture.js";
import { createApartmentSearch } from "../sim3d/life/apartmentSearch.js";
import { STAGING } from "../sim3d/call/scenario3d.js";

let pass = 0, fail = 0;
const ok = (name, cond, info = "") => { cond ? pass++ : fail++; console.log(`${cond ? "PASS" : "FAIL"} ${name}${info ? "  " + info : ""}`); };
const near = (a, b, tol = 1e-6) => Math.abs(a - b) <= tol;

// Scenario data already says which patients are children (age under 18).
const childCases = Object.entries(SCEN).filter(([, sc]) => Number(sc.patient?.age) < 18);
const childKeys = childCases.map(([k]) => k);
ok("scenario data has the child cases", ["drowning", "testicularTorsion", "prankCall"].every((k) => childKeys.includes(k))
  && childCases.length >= 3, `${childKeys.length} child cases`);
ok("every child scenario gets a child body profile", childCases.every(([, sc]) => !!childProfile(sc.patient?.age)));
const p3 = childProfile(3), p6 = childProfile(6), p16 = childProfile(16);
ok("the profile says the child is smaller in height, girth and trunk depth", p3.heightScale < 0.6 && p3.widthScale < 1 && p3.bodyHalf < ADULT_BODY_HALF);
ok("a 16-year-old is close to but below adult size", p16.heightScale > 0.95 && p16.heightScale < 1);

// Sizes used by placements.
const m6 = bodyMetrics(p6);
ok("bodyMetrics defaults to adult size and follows a child profile", bodyMetrics(null).heightScale === 1
  && bodyMetrics(null).bodyHalf === ADULT_BODY_HALF && near(m6.heightScale, p6.heightScale) && near(m6.bodyHalf, p6.bodyHalf));
ok("hip height scales with the profile", near(hipHeightFor(0.9, null), 0.9) && near(hipHeightFor(0.9, p6), 0.9 * p6.heightScale));
const adultSeat = seatedRootY(0.48, 0.9, null), childSeat = seatedRootY(0.48, 0.9, p6);
const adultHipWorld = adultSeat + 0.9, childHipWorld = childSeat + 0.9 * p6.heightScale;
ok("adult stair-chair seat height is unchanged", near(adultSeat, 0.48 - 0.9, 1e-12), `${adultSeat.toFixed(3)}`);
ok("a child's hips sit on the same chair seat with a narrower trunk adjustment",
  near(childHipWorld, 0.48 + (p6.bodyHalf - ADULT_BODY_HALF)) && childSeat > adultSeat,
  `root ${childSeat.toFixed(3)}, hip ${childHipWorld.toFixed(3)}`);
ok("child stature is scaled for cot and ground length", near(statureFor(1.75, p6), 1.75 * p6.heightScale)
  && near(statureFor(1.75, null), 1.75));

// Ground and furniture placement in the walk-up flat.
const plan = walkUpPlan(5.5, 7, 3);
const st = STAGING.testicularTorsion;
const adult = walkUpPosture(plan, st, "a", null), kid = walkUpPosture(plan, st, "a", p6);
ok("a child staged on the bed is half its own trunk depth above the mattress",
  kid.lying && near(kid.up, kid.up) && kid.up < adult.up && near(adult.up - kid.up, ADULT_BODY_HALF - p6.bodyHalf),
  `up ${kid.up.toFixed(3)} vs adult ${adult.up.toFixed(3)}`);
const adultRoot = bodyRoot({ ...adult, local: { x: 0, z: 0 } }, "a", null);
const kidRoot = bodyRoot({ ...kid, local: { x: 0, z: 0 } }, "a", p6);
const adultBack = Math.hypot(adultRoot.x, adultRoot.z), kidBack = Math.hypot(kidRoot.x, kidRoot.z);
ok("the lying root is half the child's own length back from the body middle",
  near(adultBack, STATURE.a / 2) && near(kidBack, statureFor(STATURE.a, p6) / 2) && kidBack < adultBack,
  `child ${kidBack.toFixed(3)} vs adult ${adultBack.toFixed(3)}`);
const seatStage = { room: "living", posture: "sofaSit" };
const kidSit = walkUpPosture(plan, seatStage, "a", p6), adultSit = walkUpPosture(plan, seatStage, "a", null);
ok("a child sitting on a piece uses child hip height and trunk depth", kidSit.up > adultSit.up
  && near(kidSit.up - adultSit.up, (1 - p6.heightScale) * HIP.a - (ADULT_BODY_HALF - p6.bodyHalf)));
const kidSearch = createApartmentSearch({ plan, staging: st, profile: p6, crew: () => 2 });
ok("the search layer places the child patient at the child offset", near(kidSearch.patient.up, kid.up));
const kidFloor = createApartmentSearch({ plan, staging: { room: "bathroom", posture: "supine" }, profile: p6, crew: () => 2 });
kidFloor.sitUp("floorSit");
ok("a child sitting up on the floor uses the child hip and trunk depth",
  near(kidFloor.patient.up, p6.bodyHalf - hipHeightFor(HIP.a, p6))
  && near(kidFloor.patient.up + hipHeightFor(HIP.a, p6), p6.bodyHalf));
const kidWork = kidFloor.workSpotsIn ? kidFloor.workSpotsIn() : kidFloor.workSpots();
ok("a child's smaller footprint has work spots on the floor", Array.isArray(kidWork) && kidWork.length > 0, `${kidWork?.length ?? 0} spots`);

// Wiring in the 3D call, hands-on sites and carry grip.
const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const read = (p) => readFileSync(join(root, p), "utf8");
const call3d = read("src/sim3d/game/call3d.js");
const callStage = read("src/sim3d/call/callStage.js");
const placement = read("src/sim3d/world/bodyPlacement.js");
const placeScene = read("src/sim3d/world/places/placeScene.js");
const casualties = read("src/sim3d/people/casualties.js");
const handsOn = read("src/sim3d/people/handsOn.js");
const walkUp = read("src/sim3d/life/apartmentSearch.js");
const posture = read("src/sim3d/world/walkUpPosture.js");
ok("house lying placements center the child body and use its base stature",
  /baseStature - baseStature \* heightScale/.test(placement) && /bz \+ 0\.35 \+ shift/.test(callStage)
  && /-X \+ 1\.98 \+ shift/.test(callStage) && /hipHeightFor\(HIP\[build\] \?\? HIP\.a, profile\)/.test(placement));
ok("place calls use the rig's own adult stature and child hip, shoulder width", /female \? statureFor\(1\.65, profile\) : statureFor\(1\.75, profile\)/.test(placeScene)
  && /hipHeightFor\(HIP\[build\], profile\)/.test(placeScene)
  && /\(SIDE_HALF - BODY_HALF\) \* \(profile\?\.widthScale \?\? 1\)/.test(placeScene));
ok("casualties size their collider from their own age profile", /statureFor\(female \? 1\.65 : 1\.75, profile\)/.test(casualties)
  && /Math\.abs\(fz\) \* stat \+ Math\.abs\(fx\) \* wide/.test(casualties) && /h: stat/.test(casualties));
ok("walk-up placement and search take the profile through", /walkUpPosture\(plan, staging, build, profile\)/.test(walkUp)
  && /bodyMetrics\(profile\)/.test(walkUp) && /hipHeightFor\(HIP\[build\] \?\? HIP\.a, profile\)/.test(walkUp)
  && /walkUpPosture\(plan, \{ room, posture, seat \}, build = "a", profile = null\)/.test(posture)
  && /bodyRoot\(\{ local, yaw, lying, onFloor \}, build = "a", profile = null\)/.test(posture));
ok("the 3D call passes the patient profile to the flat and roots the child body with it",
  /profile: scenePeople\.patient\?\.profile \?\? null/.test(call3d) && /bodyRoot\(q, build, profile\)/.test(call3d));
const seatUses = (call3d.match(/seatedRootY\(0\.48, 0\.9, pt\.profile\)/g) ?? []).length;
ok("the stair chair seats and restores a child with the shared seat helper", seatUses >= 2, `${seatUses} uses`);
ok("the cot uses the child's trunk depth and own stature", /const ch = pt\.profile \?\? pt\.child, bh = ch\?\.bodyHalf \?\? BODY_HALF/.test(call3d)
  && /statureFor\(STATURE\[sc\.sex === "female" \? "b" : "a"\], ch\)/.test(call3d));
ok("the hands-on sites scale their offsets with the patient's body", /patient\.profile\?\.heightScale \?\? patient\.child\?\.heightScale \?\? 1/.test(handsOn)
  && /const k = s\.scale \?\? 1/.test(handsOn) && /near = \(v, x, y, z\) => v\.add\(V\(x \* k, y \* k, z \* k\)\)/.test(handsOn)
  && /scaling\.setAll\(k\)/.test(handsOn));
ok("the carry grip comes from the patient's own underarm and knee sites", /export function carryGripSites/.test(handsOn)
  && /carryGripSites\(s, ctx\.carryGrip\.two\)/.test(handsOn) && /carryGrip: apartment\?\.dragging/.test(call3d));
ok("child body code imports no clinical module", !/^import .*(physio|physiology|twelveLead)/m.test(read("src/sim3d/people/childBody.js")));

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
