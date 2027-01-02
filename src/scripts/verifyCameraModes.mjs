// verifyCameraModes.mjs: the third-person player view is gone and first person stays.
// The check reads the source files as text because thirdPerson.js imports Babylon and cannot load in Node.
// Run: node src/scripts/verifyCameraModes.mjs
import { readFileSync } from "node:fs";

const read = (rel) => readFileSync(new URL(rel, import.meta.url), "utf8");
const body = read("../sim3d/player/thirdPerson.js");
const call = read("../sim3d/game/call3d.js");
const life = read("../sim3d/game/life3d.js");
const keys = read("../sim3d/ui/keyList.js");
const touch = read("../sim3d/ui/touchMap.js");
const fitness = read("../sim3d/fitness/PhysicalAbility3d.jsx");

let pass = 0, fail = 0;
const check = (name, ok, detail = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${name}${ok ? "" : "  " + detail}`); };

check("the player body module has no third-person camera", !/thirdCam|new FreeCamera|pickWithRay|setTarget\(/.test(body));
check("the player body module has no C view binding", !/KeyC/.test(body));
check("the player body module does not report an active third-person mode", !/get active\(\)|on \? cam|mode === "third"/.test(body));
check("the player body module still builds the first-person body", /firstPersonBody && foot\.active/.test(body) && /setChestView/.test(body) && /setHandsShown/.test(body));
check("the player body module still draws the body behind the eye", /FP_BACK/.test(body) && /r\.position\.set\(eye\.x - Math\.sin\(yaw\) \* back/.test(body));

check("call3d does not reference a third-person camera or active flag", !/third\.active|third\.camera/.test(call));
check("call3d does not add the removed camera to view settings", !/\[third\.camera/.test(call));
check("call3d keeps the first-person foot camera", /\[foot\.camera, 1\.05\]/.test(call));
check("life3d does not reference a third-person camera or active flag", !/third\.active|third\.camera/.test(life));
check("life3d keeps the first-person foot camera", /\[foot\.camera, 1\.05\]/.test(life));
check("the physical ability test does not advertise a body view key", !/C body view/.test(fitness));
check("the physical ability test still uses the player body", /createThirdPerson/.test(fitness) && /outfit/.test(fitness) && !/third\.camera/.test(fitness));
check("the on-foot key list has no view key", !/On foot[\s\S]*?\["C", "Change view"\]/.test(keys.slice(0, keys.indexOf("Driving"))));
check("the touch layout has no View button on foot", /ctx\.onFoot \? \[\] : \[tap\("view"/.test(touch));
check("no help text names a third-person or body view", !/third[- ]person|body view/i.test(keys + fitness));

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
