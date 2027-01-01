// verifyChildBody.mjs: child body size and proportions in 3D calls (people/childBody.js).
// The body profile shrinks stature with age, keeps the head proportionately larger after the
// shortening, and is null for adults so adult calls are unchanged. It touches no clinical data.
import { childProfile, CHILD_MAX_AGE, ADULT_BODY_HALF } from "../sim3d/people/childBody.js";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

let pass = 0, fail = 0;
const ok = (n, cond, info = "") => { cond ? pass++ : fail++; console.log(`${cond ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };

ok("adults have no child profile", childProfile(null) === null && childProfile(18) === null && childProfile(40) === null);
const p1 = childProfile(1), p6 = childProfile(6), p10 = childProfile(10), p16 = childProfile(16);
ok("a child gets a profile", !!p1 && !!p6 && !!p10 && !!p16);
ok("toddlers are about half adult height", p1.heightScale > 0.4 && p1.heightScale < 0.5, `${p1.heightScale.toFixed(2)}`);
ok("school-age children are clearly smaller than adults", p6.heightScale > 0.66 && p6.heightScale < 0.74, `${p6.heightScale.toFixed(2)}`);
ok("height grows with age up to adulthood", p1.heightScale < p6.heightScale && p6.heightScale < p10.heightScale && p10.heightScale < p16.heightScale && p16.heightScale < 1);
ok("the head is proportionately larger than an adult's scaled down", p1.headScale > p6.headScale && p6.headScale > p10.headScale && p10.headScale > p16.headScale);
ok("and a toddler's head is proportionately much larger than an adult's", p6.headScale > 1.15 && p1.headScale > 1.3, p6.headScale.toFixed(2));
ok("the torso is a little narrower than a uniformly shrunk adult", p6.widthScale < 1 && p6.widthScale > 0.9 && p6.bodyHalf < ADULT_BODY_HALF);
ok("a child's profile is plain and serializable", JSON.parse(JSON.stringify(p6)).heightScale === p6.heightScale);

// Wiring: every 3D patient spawn carries the scenario age, and the person applies the profile.
const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const read = (p) => readFileSync(join(root, p), "utf8");
const person = read("src/sim3d/people/person.js");
const callStage = read("src/sim3d/call/callStage.js");
const bodyPlacement = read("src/sim3d/world/bodyPlacement.js");
const placeScene = read("src/sim3d/world/places/placeScene.js");
const casualties = read("src/sim3d/people/casualties.js");
const roadside = read("src/sim3d/world/places/roadside.js");
ok("the person applies the child profile to the root and head", /childProfile\(age\)/.test(person)
  && /root\.scaling\.set\(child\.widthScale, child\.heightScale, child\.heightScale\)/.test(person)
  && /joints\.Head\.scaling\.set\(child\.headScale/.test(person));
ok("indoor house calls and place calls pass the scenario age", /age: sc\.age/.test(callStage) && /age: sc\.age/.test(placeScene));
ok("multi-patient casualties pass their own age", /age: o\.age/.test(casualties) && /age: 45/.test(roadside) && /age: 26/.test(roadside));
ok("child body offsets are used for lying and sitting placements", /bodyMetrics\(profile\)\.bodyHalf/.test(bodyPlacement) && /sittingUp\(seatTop, build, profile\)/.test(callStage) && /halfStat/.test(placeScene));

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
