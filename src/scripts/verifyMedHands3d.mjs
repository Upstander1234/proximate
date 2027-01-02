// verifyMedHands3d.mjs: intramuscular injection angle and nebulizer flow are real hands-on steps
// in the 3D call, not slider controls. The pure rules keep the 2D minigame's own tolerances and
// messages; the sessions read the real needle angle and the real dialed flow.
//   node src/scripts/verifyMedHands3d.mjs
import { readFileSync } from "node:fs";
import { angleFromNeedle, checkImEntry, checkImPush, imAngleTolerance } from "../sim3d/interact/im.js";
import { NEB_FLOW_STEPS, checkNebFlow, nebFlowAt, nebFlowRange, turnNebFlow } from "../sim3d/interact/neb.js";

let pass = 0, fail = 0;
const ok = (name, cond, info = "") => { if (cond) pass++; else { fail++; console.log(`FAIL ${name}${info ? ` (${info})` : ""}`); } };
const src = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");

// ---- intramuscular rules ---------------------------------------------------
ok("upright needle on flat skin is 90 degrees", Math.abs(angleFromNeedle({ x: 0, y: 1, z: 0 }, { x: 0, y: 1, z: 0 }) - 90) < 1e-6);
ok("a needle lying along the skin is 0 degrees", Math.abs(angleFromNeedle({ x: 1, y: 0, z: 0 }, { x: 0, y: 1, z: 0 })) < 1e-6);
ok("a 30 degree lean reads as 60 degrees to the skin", Math.abs(angleFromNeedle({ x: Math.sin(Math.PI / 6), y: Math.cos(Math.PI / 6), z: 0 }, { x: 0, y: 1, z: 0 }) - 60) < 1e-6);
ok("loose skin fails with the existing message", (() => { const r = checkImEntry({ taut: false, angle: 90 }); return !r.ok && r.why === "Nothing held the site. The skin slid and the needle went in shallow."; })());
ok("a slant outside 15 degrees fails with the existing message", (() => { const r = checkImEntry({ taut: true, angle: 60 }); return !r.ok && r.why === "The needle went in at a slant and tracked under the skin."; })());
ok("a needle just inside the band passes", checkImEntry({ taut: true, angle: 104.9 }).ok && checkImEntry({ taut: true, angle: 90 }).ok);
ok("the band edge is strict, as in the 2D rule", !checkImEntry({ taut: true, angle: 105.1 }).ok);
ok("assisted widens the angle band and advanced narrows it", imAngleTolerance("assisted") > 15 && imAngleTolerance("advanced") < 15
  && checkImEntry({ taut: true, angle: 110, assist: "assisted" }).ok && !checkImEntry({ taut: true, angle: 110, assist: "standard" }).ok);
ok("fast push fails with the existing message and steady passes", (() => { const r = checkImPush({ fast: true }); const s = checkImPush({ fast: false }); return !r.ok && r.why === "Injected too fast. It hurt and the site will bruise." && s.ok && s.why === "Injected, needle out, site pressed."; })());

// ---- nebulizer rules -------------------------------------------------------
ok("flow steps are the regulator's detents", NEB_FLOW_STEPS.includes(6) && NEB_FLOW_STEPS.includes(8) && NEB_FLOW_STEPS.includes(10) && NEB_FLOW_STEPS.includes(15) && nebFlowAt(0) === 0);
ok("the dial steps through detents and clamps", turnNebFlow(2, 1).flowLpm === 3 && turnNebFlow(NEB_FLOW_STEPS.length - 1, 1).step === NEB_FLOW_STEPS.length - 1 && turnNebFlow(0, -1).step === 0);
ok("standard accepts 6 to 10 L/min", checkNebFlow(6).ok && checkNebFlow(10).ok && nebFlowRange("standard").min === 4 && nebFlowRange("standard").max === 12);
ok("low flow fails with the existing message", (() => { const r = checkNebFlow(3); return !r.ok && r.why === "Barely any mist comes out of the mouthpiece."; })());
ok("high flow fails with the existing message", (() => { const r = checkNebFlow(13); return !r.ok && r.why === "The mist blows out of the mouthpiece in a stream and the cup is running dry."; })());
ok("assisted accepts lower and higher flow, advanced is tighter", checkNebFlow(3, "assisted").ok && !checkNebFlow(3, "standard").ok && !checkNebFlow(11.5, "advanced").ok && checkNebFlow(5, "advanced").ok);

// ---- the sessions and wiring ----------------------------------------------
const im = src("sim3d/interact/imSession.js");
const neb = src("sim3d/interact/nebSession.js");
const ui = src("sim3d/call/sceneUi.js");
const game = src("sim3d/game/call3d.js");
const menu = src("sim3d/ui/medicalMenu.js");
const scope = src("sim3d/shift/scopeGate.js");
const carry = src("call/loadCarry.js");
ok("IM session reads the rendered needle angle, holds the skin with Space and pushes steadily", /syringe\.getWorldMatrix\(\)/.test(im)
  && /angleFromNeedle\(/.test(im) && /checkImEntry\(/.test(im) && /code === "Space"/.test(im) && /checkImPush\(/.test(im) && /onMove:/.test(im));
ok("IM session has no slider or range input", !/type="range"|type='range'|SyringeDrag|input type/.test(im));
ok("NEB session dials flow on the device with Q/E and a dragged dial, and mist follows the flow", /turnNebFlow\(/.test(neb)
  && /code === "KeyQ"/.test(neb) && /code === "KeyE"/.test(neb) && /id: "dial"/.test(neb) && /Math\.round\(fSup \* 1\.1\)/.test(neb)
  && /checkNebFlow\(/.test(neb) && /NEB_FLOW_STEPS/.test(neb));
ok("NEB session has no slider or range input", !/type="range"|type='range'|SyringeDrag|input type/.test(neb));
ok("3D menu offers IM and nebulized drugs through the hands-on sessions", ["epiIM", "glucagonIM", "albuterolNeb", "nebEpiTask", "ipratropiumNeb"].every((id) => new RegExp(`id: "${id}"`).test(ui))
  && /api\.im3d\?\.start/.test(ui) && /api\.neb3d\?\.start/.test(ui) && /imResult/.test(ui) && /nebResult/.test(ui));
ok("call3d creates and steps both sessions and gives them to sceneUi", /createImSession/.test(game) && /createNebSession/.test(game)
  && /sceneUi\.im3d = im/.test(game) && /sceneUi\.neb3d = neb/.test(game) && /im\?\.update\(dt\)/.test(game) && /neb\?\.update\(dt\)/.test(game));
ok("medical menu puts IM drugs on the right leg and nebulizers on the airway", /legR: \["epiAuto", "epiIM", "glucagonIM"\]/.test(menu)
  && /airway: \[[^\]]*"albuterolNeb", "nebEpiTask", "ipratropiumNeb"/.test(menu));
ok("scope and bag gates know the new actions", /epiIM/.test(scope) && /glucagonIM/.test(scope) && /albuterolNeb/.test(scope)
  && /epiIM: "drug"/.test(carry) && /albuterolNeb: "drug"/.test(carry));
const protectedRe = /from\s+["'][^"']*(physio\/|physiology|ecg\.js|twelveLead|data\/drugs|data\/procedures)/;
ok("new medication rules and sessions import no protected physiology", ["sim3d/interact/im.js", "sim3d/interact/neb.js", "sim3d/interact/imSession.js", "sim3d/interact/nebSession.js"].every((f) => !protectedRe.test(src(f))));

console.log(`verifyMedHands3d: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
