// verifyKeepSceneExit.mjs: W295. Where the player stands on a tense or crowded call, and backing
// out to wait. Pure rules (sim3d/call/sceneExit.js) plus source wiring.
import { createSceneExit, spotPosition, BACK_OUT_LABEL } from "../sim3d/call/sceneExit.js";
import { reactionWeights } from "../sim3d/call/civilianReactions.js";
import { readFileSync } from "node:fs";

let pass = 0, fail = 0;
const check = (name, ok, detail = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? "  " + detail : ""}`); };
const callSrc = readFileSync(new URL("../sim3d/game/call3d.js", import.meta.url), "utf8");
const reactSrc = readFileSync(new URL("../sim3d/call/civilianReactions.js", import.meta.url), "utf8");
const famSrc = readFileSync(new URL("../sim3d/call/family.js", import.meta.url), "utf8");
const polSrc = readFileSync(new URL("../sim3d/call/police.js", import.meta.url), "utf8");

const patient = { x: 0, z: 0 }, exit = { x: 4, z: 0 }, crowd = { x: -3, z: 0 };
{
  const door = spotPosition({ player: { x: 2, z: 0 }, patient, exit, crowd, hostile: true, crowded: false });
  const open = spotPosition({ player: { x: 0, z: 2 }, patient, exit, crowd, hostile: true, crowded: false });
  check("door side is between the patient and the way out", door.doorSide && !door.shielded);
  check("standing door side slows a hostile scene", door.hazardRate < open.hazardRate && door.hazardRate < 1);
  check("standing in the open speeds it up", open.hazardRate > 1);
  const shield = spotPosition({ player: { x: -1.5, z: 0 }, patient, exit, crowd, hostile: false, crowded: true });
  const exposed = spotPosition({ player: { x: 0, z: 2 }, patient, exit, crowd, hostile: false, crowded: true });
  check("between patient and crowd shields the patient", shield.shielded && shield.crowdRate < exposed.crowdRate);
}
{
  const notes = [], events = [];
  const sx = createSceneExit({ now: () => 10, note: (t) => notes.push(t), record: (k, x) => events.push({ k, ...x }) });
  sx.update({ player: { x: 2, z: 0 }, patient, exit, crowd, hostile: true, crowded: true, partnerPresent: true, dt: 1 });
  check("the way out is offered while the scene is tense", sx.shouldOffer() && sx.stance === "door");
  const r = sx.backOut({ partnerName: "Sam", partnerPresent: true });
  check("backing out works and the partner says it was the right call", r.ok && /right call/.test(r.partnerLine) && r.verdict === "right");
  check("the tense person calms when the partner stays", r.tense === "calms" && /eases|little/.test(r.sceneLine));
  check("the action is on the call record", events.some((e) => e.k === "sceneExit" && e.id === "backout"));
  check("the label is clear", /wait outside/i.test(BACK_OUT_LABEL));
  check("the partner line is spoken and the scene reacts", notes.some((n) => /SAM:/.test(n)) && notes.some((n) => /eases|little/.test(n)));
  sx.update({ player: { x: 2, z: 0 }, patient, exit, crowd, hostile: true, crowded: true, dt: 1 });
  check("pressure does not build while waiting outside", sx.pressure <= 0.02 && !sx.shouldOffer());
  check("walking back in ends the wait", sx.returnToScene() && !sx.backedOut);
}
{
  const notes = [];
  const sx = createSceneExit({ note: (t) => notes.push(t) });
  sx.update({ player: { x: 2, z: 0 }, patient, exit, hostile: true, partnerPresent: false, dt: 1 });
  const r = sx.backOut({ partnerName: "Sam", partnerPresent: false });
  check("with nobody left with the patient, the tense person follows", r.ok && r.tense === "follows" && /follows/.test(r.sceneLine));
  const calmNotes = [];
  const calmer = createSceneExit({ note: (t) => calmNotes.push(t) });
  calmer.update({ player: { x: -1.5, z: 0 }, patient, exit, crowd, crowded: true, partnerPresent: true, dt: 1 });
  const low = calmer.backOut({ partnerName: "Sam", partnerPresent: true });
  check("a calm call still gives a partner verdict", low.ok && /safe/.test(low.partnerLine) && low.verdict === "safe");
}
{
  const base = { people: 3, safe: false, arrest: true, panic: 0.8 };
  const exposed = reactionWeights({ ...base, shielded: false });
  const shielded = reactionWeights({ ...base, shielded: true });
  const out = reactionWeights({ ...base, backedOut: true });
  check("shielding cuts interference and adds help", shielded.interfere < exposed.interfere && shielded.help > exposed.help);
  check("backing out lets the room settle", out.interfere < exposed.interfere && out.panic < exposed.panic);
  check("the family and bystander rules read the new state", /shielded/.test(famSrc) && /backedOut/.test(famSrc) && /shielded/.test(reactSrc) && /backedOut/.test(reactSrc));
  check("police hazard timing follows the player's spot and backing out", /guard/.test(polSrc) && /hazardRate/.test(polSrc) && /backedOut/.test(polSrc));
  check("call3d wires the stance, the back-out action and the scene context", /createSceneExit/.test(callSrc) && /BACK_OUT_LABEL/.test(callSrc)
    && /stepSceneExit/.test(callSrc) && /setSceneContext\(\{ shielded/.test(callSrc) && /scene_back_out/.test(callSrc));
  check("no em dashes in the new player-facing text", ![BACK_OUT_LABEL, ...famSrc.match(/W295[^\n]*/g) ?? []].some((x) => String(x).includes("\u2014")));
}
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
