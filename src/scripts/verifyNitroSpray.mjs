// verifyNitroSpray.mjs: the nitroglycerin spray as a thing with a state (sim3d/interact/nitro.js):
// every press comes to what the cap, the tipping, the priming, the aim and the mouth make it, in
// whatever order they were done. Also the circles' reach (sim3d/interact/circles.js).
import { PRIME_PRESSES, OPEN_S, SPRAY_MG, createSpray, reachOf } from "../sim3d/interact/nitro.js";
import { nearest } from "../sim3d/interact/circles.js";
import { DRUGS } from "../data/drugs.js";

let pass = 0, fail = 0;
const check = (name, ok) => { if (ok) pass++; else { fail++; console.log("FAIL", name); } };
const at = (t = 0, reach = "mouth", awake = true) => ({ t, reach, awake });

const s = createSpray();
check("capped, nothing comes out", s.press(at()).what === "capped" && s.state.presses === 0);
s.uncap();
s.ask(0);
const first = s.press(at(1));
check("straight to the mouth unprimed gives part of a dose, not none", first.what === "mouth" && first.mg > 0 && first.mg < SPRAY_MG);
for (let i = 1; i < PRIME_PRESSES; i++) check("into the air", s.press(at(2, "away")).what === "air");
check("primed, a full dose", s.press(at(3)).mg === SPRAY_MG);
check("sprays stack", s.press(at(4)).mg === SPRAY_MG && s.state.doses === 3);
s.recap();
check("the cap goes back on", s.press(at(5)).what === "capped");
s.uncap();
check("a shut mouth gets none", s.press(at(2 + OPEN_S)).what === "lips");
check("a slack jaw lets it in", s.press(at(100, "mouth", false)).what === "mouth");
check("someone not awake does not answer", !s.ask(200, false));
s.ask(300);
check("beside the face", s.press(at(301, "face")).what === "face");
s.turn(180);
check("turned round it comes back", s.press(at(302)).what === "self");
s.turn(90);
check("turned aside it misses", s.press(at(303)).what === "air");
s.turn(-270);
check("turned back it works", s.press(at(304)).what === "mouth");
s.tilt(170);
const before = s.state.presses;
check("upside down draws nothing and primes nothing", s.press(at(305)).what === "dry" && s.state.presses === before);
s.tilt(-170);
for (let i = 0; i < 6; i++) s.carried(i % 2 ? 40 : -40, 0.02, 400 + i * 0.1);
check("swung to and fro it is shaken", s.state.shaken);
check("reach by distance", reachOf(0.01) === "mouth" && reachOf(0.06) === "face" && reachOf(0.3) === "away");
check("the hand takes the nearest circle in reach", nearest([{ id: "a", x: 0, y: 0 }, { id: "b", x: 20, y: 0 }], 14, 0) === "b");
check("and none out of reach", nearest([{ id: "a", x: 0, y: 0 }], 90, 0) === null);
check("the engine knows the drug", !!DRUGS.nitro && !!DRUGS.nitro.receptors);

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
