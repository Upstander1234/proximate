// verifyPatientFaces.mjs: pain, fear, confusion and relief on the existing patient face, and
// eyes that follow the responder. Pure Node checks plus source wiring.
// Run: node src/scripts/verifyPatientFaces.mjs
import { readFileSync } from "node:fs";
import {
  EXPRESSIONS, FACE_HOLD_S, expressionFrom, createPatientFace, eyeGaze,
} from "../sim3d/people/patientFace.js";
import { mouthAt } from "../sim3d/people/showPose.js";

let pass = 0, fail = 0;
const ok = (name, cond, extra = "") => { if (cond) pass++; else { fail++; console.log(`FAIL ${name}${extra ? "  " + extra : ""}`); } };
const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");

ok("there are five expression targets", EXPRESSIONS.join(",") === "neutral,pain,fear,confusion,relief");
ok("a calm awake patient has a neutral face", expressionFrom({ cons: "awake", vitals: {}, signs: {} }) === "neutral");
ok("a hurt touch or high existing pain shows pain", expressionFrom({ hurt: true }) === "pain"
  && expressionFrom({ vitals: { pain: 7 } }) === "pain" && expressionFrom({ vitals: { pain: 2 } }) === "neutral");
ok("a mask or sudden move shows fear", expressionFrom({ fear: true }) === "fear");
ok("being unable to follow shows confusion", expressionFrom({ cons: "confused" }) === "confusion"
  && expressionFrom({ signs: { altered: true } }) === "confusion");
ok("something that helps shows relief", expressionFrom({ relief: true }) === "relief");
ok("an unresponsive patient shows nothing", expressionFrom({ cons: "unconscious", hurt: true, fear: true }) === "neutral");
{
  const f = createPatientFace();
  f.trigger("pain", 10);
  ok("pain lasts for its hold", f.at({ now: 10.1 }) === "pain" && f.at({ now: 10 + FACE_HOLD_S.pain + 0.1 }) === "neutral");
  f.trigger("fear", 20);
  ok("fear shows while it is held", f.at({ now: 20.1, cons: "awake" }) === "fear");
  f.trigger("relief", 30);
  ok("relief shows while it is held", f.at({ now: 30.1, cons: "awake" }) === "relief");
  ok("an unknown expression is ignored", f.trigger("rage", 30) === false);
  f.trigger("confusion", 40);
  ok("confusion shows while it is held", f.at({ now: 40.1, cons: "awake" }) === "confusion");
}
{
  const flat = mouthAt(null, null);
  ok("a neutral mouth is unchanged", flat.L === 0 && flat.R === 0);
  ok("pain is a grimace with corners down", mouthAt(null, null, "pain").L <= -0.8 && mouthAt(null, null, "pain").R <= -0.8);
  ok("fear is distinct from pain and confusion", mouthAt(null, null, "fear").L !== mouthAt(null, null, "pain").L
    && mouthAt(null, null, "fear").L !== mouthAt(null, null, "confusion").L);
  ok("confusion is crooked", mouthAt(null, null, "confusion").L !== mouthAt(null, null, "confusion").R);
  ok("relief lifts both corners softly", mouthAt(null, null, "relief").L > 0.3 && mouthAt(null, null, "relief").R > 0.3);
  ok("a stroke droop still wins on the weak side", mouthAt(null, { side: "left", droop: true }, "pain").L < 0);
}
{
  const g = eyeGaze({ x: 0, y: 0, z: 1 }, true);
  ok("eyes center on a responder straight ahead", g.visible && g.x === 0 && g.y === 0);
  const side = eyeGaze({ x: 1, y: 0.4, z: 1 }, true);
  ok("eyes turn toward a responder to the side and above", side.visible && side.x > 0 && side.y > 0);
  ok("eyes do not track when the responder is not visible", !eyeGaze({ x: 1, y: 0, z: 1 }, false).visible
    && !eyeGaze({ x: 1, y: 0, z: -1 }, true).visible && !eyeGaze(null, true).visible);
}
{
  const ui = read("../sim3d/call/sceneUi.js");
  const anim = read("../sim3d/people/peopleAnim.js");
  const body = read("../sim3d/people/patientBody.js");
  const look = read("../sim3d/people/patientLook.js");
  const stage = read("../sim3d/call/callStage.js");
  const place = read("../sim3d/world/places/placeScene.js");
  const call = read("../sim3d/game/call3d.js");
  ok("sceneUi drives expressions from existing state and events", /createPatientFace/.test(ui)
    && /runtime\.pres\.expression = face\.at\(/.test(ui) && /face\.trigger\("pain"/.test(ui)
    && /face\.trigger\("fear"/.test(ui) && /face\.trigger\("relief"/.test(ui) && /faceEvent/.test(ui));
  ok("a hurt part, mask or sudden move, and helping hand reach the face", /face\.trigger\("pain"/.test(ui)
    && /face\.trigger\("fear"/.test(ui) && /face\.trigger\("relief"/.test(ui) && /sceneUi\?\.faceEvent\?\.\("pain"\)/.test(call));
  ok("eyes track the responder and the face shape is applied to the existing meshes", /pres\.gaze = eyeGaze/.test(anim)
    && /gaze/.test(body) && /presutation|pres\.expression/.test(look) && /pres\.expression|mouthAt\(pres\.show, pres\.stroke, pres\.expression\)/.test(look));
  ok("the body updates gaze before the face and no new mesh is built", /anim\.update\(pres, dt, ctx\); face\.update/.test(stage)
    && /anim\.update\(pres, dt, ctx\); face\.update/.test(place) && !/MeshBuilder\.Create/.test(read("../sim3d/people/patientFace.js")));
}
ok("no em dash in any face text", !objectText().includes("\u2014") && !objectText().includes("\u2013"));
function objectText() { return JSON.stringify({ EXPRESSIONS, FACE_HOLD_S }); }

console.log(`verifyPatientFaces: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
