// verifyRadioClaims.mjs: crew radio claims are read from the words, then grounded in the scene
// state through the W073 fact guard. No keyword tag path, no network model.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { readRadioClaims, isGroundedClaim } from "../dispatch/radio/claimCheck.js";
import { radioScene } from "../sim3d/call/radioScene.js";

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };

const words = (text) => readRadioClaims(text);

// Phrasings the plain keyword tables did not recognize.
check("'I've got a pulse here' is a pulse claim", words("I've got a pulse here").pulse === "yes");
check("'no pulse' is the opposite claim", words("no pulse").pulse === "no");
check("'he's awake and talking' is an awake claim", words("he's awake and talking").conscious === "yes");
check("'he won't wake up' is an unresponsive claim", words("he won't wake up").conscious === "no");
check("'breathing slowly' is abnormal breathing", words("breathing slowly").breathing === "abnormal");
check("'agonal respirations' is abnormal breathing, not none", words("agonal respirations").breathing === "abnormal");
check("'he's not breathing' is no breathing", words("he's not breathing").breathing === "none");
check("'breathing normally' is normal breathing", words("breathing normally").breathing === "normal");
check("'no pulse and not breathing' carries both claims", (() => {
  const c = words("no pulse and not breathing");
  return c.pulse === "no" && c.breathing === "none";
})());
check("age and sex still read from the crew's words", (() => {
  const c = words("24 year old male, unresponsive, breathing slowly, agonal respirations.");
  return c.age === 24 && c.sex === "male" && c.conscious === "no" && c.breathing === "abnormal";
})());

// Scene state supports or rejects each claim.
check("a pulse claim counts when the crew can feel one", isGroundedClaim("I've got a pulse here", { pulse: true }, "pulse"));
check("the same words are not a claim when there is no pulse", !isGroundedClaim("I've got a pulse here", { pulse: false }, "pulse"));
check("'no pulse' counts when the scene has no pulse", isGroundedClaim("no pulse", { pulse: false }, "pulse"));
check("'no pulse' does not count when the scene has a pulse", !isGroundedClaim("no pulse", { pulse: true }, "pulse"));
check("a pulse claim needs evidence in the scene", !isGroundedClaim("I've got a pulse here", {}, "pulse"));
check("breathing claims must match the scene", (() => {
  return isGroundedClaim("he's not breathing", { breathing: "none" }, "breathing")
    && !isGroundedClaim("he's not breathing", { breathing: "normal" }, "breathing")
    && isGroundedClaim("breathing slowly", { breathing: "abnormal" }, "breathing")
    && !isGroundedClaim("breathing normally", { breathing: "abnormal" }, "breathing")
    && isGroundedClaim("breathing normally", { breathing: "normal" }, "breathing");
})());
check("consciousness claims must match the scene", (() => {
  return isGroundedClaim("he's awake and talking", { conscious: "yes" }, "conscious")
    && !isGroundedClaim("he's awake and talking", { conscious: "no" }, "conscious")
    && isGroundedClaim("he won't wake up", { conscious: "no" }, "conscious")
    && !isGroundedClaim("he won't wake up", { conscious: "yes" }, "conscious");
})());
check("bleeding claims must match the scene", (() => {
  return isGroundedClaim("he's bleeding heavily", { bleeding: true }, "bleeding")
    && !isGroundedClaim("he's bleeding heavily", { bleeding: false }, "bleeding")
    && isGroundedClaim("no bleeding", { bleeding: false }, "bleeding")
    && !isGroundedClaim("no bleeding", { bleeding: true }, "bleeding");
})());

// The W073 fact guard still rules out invented readings and findings.
const seen = { conscious: "yes", breathing: "normal", pulse: true, vitals: { pr: 88, rr: 16, _cons: "awake" }, observed: { pr: { value: 88 } } };
check("an invented pulse number does not count", readRadioClaims("pulse is 180", seen).pulse == null);
check("a measured pulse number the scene holds still counts", readRadioClaims("pulse is 88", seen).pulse === "yes");
check("an invented finding does not count", readRadioClaims("he's bleeding heavily", { ...seen, bleeding: false }).bleeding == null);

// The 3D call builds scene evidence from existing state, and the radio uses it.
const events = [
  { kind: "finding", what: "pulse", present: false, text: "You feel no carotid pulse." },
  { kind: "finding", what: "bleeding", present: false, text: "No bleeding." },
];
const scene = radioScene({ events, vitals: { _cons: "unconscious", rr: 0, hr: 0 }, signs: { breathing: "none", awake: false }, observed: {}, pulse: false });
check("radioScene reads pulse, breathing and consciousness from scene state",
  scene.pulse === false && scene.breathing === "none" && scene.conscious === "no" && scene.bleeding === false);
check("radioScene grounds the matching claim and rejects the opposite",
  isGroundedClaim("no pulse", scene, "pulse") && !isGroundedClaim("I've got a pulse here", scene, "pulse")
  && isGroundedClaim("he's not breathing", scene, "breathing") && !isGroundedClaim("breathing normally", scene, "breathing"));

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const read = (p) => readFileSync(join(root, p), "utf8");
const callRadio = read("src/dispatch/radio/callRadio.js");
const call3d = read("src/sim3d/game/call3d.js");
const claim = read("src/dispatch/radio/claimCheck.js");
check("the plain keyword path is out of the radio decision", !/parseRadioReport/.test(callRadio)
  && !/tags\.has/.test(callRadio) && /import \{ readRadioClaims \}/.test(callRadio)
  && /reportedIn\(words, scene\?\.\(\) \?\? null\)/.test(callRadio));
check("the claim check uses the W073 fact guard", /import \{ truthfulLine \}/.test(claim) && /truthfulLine\(words, guardScene\)/.test(claim));
check("the 3D call hands the radio its held scene state", /import \{ radioScene \}/.test(call3d)
  && /scene: \(\) => radioScene\(\{/.test(call3d) && /pulse: patientRt \? hasPulse\(patientRt\.vitals\) : null/.test(call3d));

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
