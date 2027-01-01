// verifyElderlyBody.mjs: elderly body proportions and appearance in 3D calls (people/bodyProfile.js).
// The age profile shrinks stature, thins the body, rounds the upper back and greys hair and skin;
// ordinary adults have none, and the placement offsets read the profile so sitting and lying
// bodies rest on the furniture instead of passing through it. It touches no clinical data.
import { elderlyProfile, ELDERLY_FROM_AGE, greyHair, agedSkin, mixHex } from "../sim3d/people/bodyProfile.js";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

let pass = 0, fail = 0;
const ok = (n, cond, info = "") => { cond ? pass++ : fail++; console.log(`${cond ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };

ok("ordinary adults have no elderly profile", elderlyProfile(null) === null && elderlyProfile(18) === null && elderlyProfile(64) === null);
const p65 = elderlyProfile(65), p75 = elderlyProfile(75), p85 = elderlyProfile(85), p95 = elderlyProfile(95);
ok("an older patient gets a profile", !!p65 && !!p75 && !!p85 && !!p95 && ELDERLY_FROM_AGE === 65);
ok("elderly patients are shorter than adults", p95.heightScale < p85.heightScale && p85.heightScale < p75.heightScale && p75.heightScale < 1);
ok("and the very old are clearly shorter", p85.heightScale > 0.88 && p85.heightScale < 0.96, p85.heightScale.toFixed(2));
ok("thinner trunk and limbs than an adult", p95.widthScale < p65.widthScale && p65.widthScale < 1 && p95.bodyHalf < p65.bodyHalf);
ok("the upper back stoops more with age", p65.stoop > 0 && p85.stoop > p65.stoop && p95.stoop > p85.stoop && p95.stoop < 0.35);
ok("hair goes grey with age", p65.hairGrey > 0.2 && p85.hairGrey > p65.hairGrey && p95.hairGrey > 0.8);
ok("skin tone dulls with age", p85.skinGrey > p65.skinGrey && p85.skinGrey <= 0.35);
ok("hair greys toward silver", greyHair("#3A2A24", 0.8) !== "#3A2A24" && greyHair("#3A2A24", 1) === "#B8B4AE");
ok("skin tone blends toward a paler tone", agedSkin("#6A4029", 0.25) !== "#6A4029" && mixHex("#000000", "#FFFFFF", 1) === "#FFFFFF");
ok("the profile is plain and serializable", JSON.parse(JSON.stringify(p85)).heightScale === p85.heightScale);

// Wiring: the person applies the profile, stoop and grey colors, and every spawn uses the profile offsets.
const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const read = (p) => readFileSync(join(root, p), "utf8");
const person = read("src/sim3d/people/person.js");
const callStage = read("src/sim3d/call/callStage.js");
const bodyPlacement = read("src/sim3d/world/bodyPlacement.js");
const placeScene = read("src/sim3d/world/places/placeScene.js");
const casualties = read("src/sim3d/people/casualties.js");
const call3d = read("src/sim3d/game/call3d.js");
ok("the person builds an elderly profile and scales the root", /elderlyProfile\(age\)/.test(person) && /root\.scaling\.set\(elderly\.widthScale, elderly\.heightScale, elderly\.heightScale\)/.test(person));
ok("the spine carries the stoop and the colors grey", /elderly && j === "Spine" \? elderly\.stoop/.test(person) && /greyHair\(tint\.hair/.test(person) && /agedSkin\(tint\.skin/.test(person));
ok("house and place calls use the profile offsets", /sittingUp\(seatTop, build, profile\)/.test(callStage) && /baseStatureShift\(baseStature, profile\)/.test(callStage) && /profile\?\.heightScale/.test(bodyPlacement) && /statureFor\(1\.75, profile\)/.test(placeScene));
ok("multi-patient casualties and the 3D call use the profile", /person\.profile/.test(casualties) && /statureFor\(female \? 1\.65 : 1\.75, profile\)/.test(casualties) && /scenePeople\.patient\.profile/.test(call3d) && /pt\.profile/.test(call3d));

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
