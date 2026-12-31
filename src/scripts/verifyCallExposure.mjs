// verifyCallExposure.mjs: taking off shoes and cutting or removing clothes in the 3D call (W065).
// Run: node src/scripts/verifyCallExposure.mjs
import { readFileSync } from "node:fs";
import {
  CLOTH_REGIONS, SHOE_REGIONS, CLOTH_NAME, regionSite, regionExposed, shoeOff,
  woundLocsInRegion, cutRefusal, markExposed, markShoeOff,
} from "../sim3d/trauma/exposure.js";
import { REGION_LABEL, initialExposure, initialShoes } from "../clothing.js";

let pass = 0, fail = 0;
const failures = [];
const ok = (cond, name, detail = "") => {
  cond ? pass++ : fail++;
  if (!cond) { failures.push(`${name}${detail ? ` -- ${detail}` : ""}`); console.log(`  FAIL ${name} ${detail}`); }
  else console.log(`  PASS ${name}`);
};
const read = (f) => readFileSync(new URL(f, import.meta.url), "utf8");

console.log("[REGIONS AND STATE]");
ok(CLOTH_REGIONS.join() === "torso,armR,armL,legR,legL", "all five clothing regions are covered");
ok(SHOE_REGIONS.join() === "legR,legL", "both shoes can come off");
ok(CLOTH_REGIONS.every((r) => REGION_LABEL[r] && CLOTH_NAME[r]), "every region has the 2D game's label and a garment name");
ok(regionSite("torso").loc === "torso" && regionSite("legR").loc === "legR" && regionSite("legR").side === "right" && regionSite("armL").side === "left",
  "clothing regions map to body sites for the visual opening");
const state = { exposed: {}, shoesOff: {}, done: {} };
ok(!regionExposed(state, "torso") && !shoeOff(state, "legR"), "a new call starts with clothes and shoes on");
markExposed(state, "torso", 12);
markShoeOff(state, "legR", 14);
ok(regionExposed(state, "torso") && state.done["expose@torso"]?.at === 12, "exposing writes the 2D-compatible exposed and done state");
ok(shoeOff(state, "legR") && !shoeOff(state, "legL") && state.done["shoe@legR"]?.at === 14, "taking off one shoe writes that shoe only");
const initial = initialExposure({ top: "long", bottom: "pants", shoes: true });
ok(initial.torso === 0 && initial.legR === 0 && initialExposure({ top: "short", bottom: "pants", shoes: true }).armR === 1,
  "the existing 2D clothing rules are unchanged");
ok(initialShoes({ shoes: true }).legR === 0 && initialShoes({ shoes: false }).legR === 1, "the existing shoe rules are unchanged");

console.log("\n[CUT REFUSAL OVER A TREATED WOUND]");
const wounds = [{ loc: "torso" }, { loc: "legR" }];
ok(woundLocsInRegion("torso", wounds).join() === "torso" && woundLocsInRegion("legR", wounds).join() === "legR", "wounds are found in their clothing region");
ok(cutRefusal({ region: "torso", wounds, treated: ["torso"] }) !== null, "cutting over a chest wound already being treated is refused");
ok(cutRefusal({ region: "torso", wounds, treated: [] }) === null, "cutting over an untreated wound is allowed");
ok(cutRefusal({ region: "legR", wounds, treated: ["torso"] }) === null, "a treated wound elsewhere does not block another region");
ok(cutRefusal({ region: "armR", wounds, treated: ["torso"] }) === null, "clothes can be cut where there is no wound");
ok(cutRefusal({ region: "torso", wounds: [{ loc: "abdo" }], treated: ["abdo"] }) !== null, "an abdominal wound under the shirt blocks the shirt cut too");

console.log("\n[WIRING IN THE 3D CALL]");
const indexSrc = read("../sim3d/trauma/index.js");
const viewSrc = read("../sim3d/trauma/exposureView.js");
const shearsSrc = read("../sim3d/trauma/shears.js");
ok(indexSrc.includes("createShearsTool") && indexSrc.includes("regionCuts") && indexSrc.includes("regionSite(region)"),
  "clothing cuts use the trauma shears tool on a clothing region");
ok(indexSrc.includes("function removeClothing") && indexSrc.includes("trauma_remove_${region}") && indexSrc.includes("createClothingOpening"),
  "hands can remove clothing and leave a visible skin opening");
ok(indexSrc.includes("function removeShoe") && indexSrc.includes("trauma_shoe_${region}") && indexSrc.includes("shoesView.apply"),
  "hands can take off each shoe and update the shoe view");
ok(indexSrc.includes("cutRefusal({ region, wounds, treated") && indexSrc.includes("if (cutRefused(region)) return { ok: false }"),
  "the cut actions check the treated-wound refusal both for display and on run");
ok(indexSrc.includes("disabled: true, reason: why") && indexSrc.includes("treatedLocs()") && indexSrc.includes("closeUp.tool"),
  "a wound with pressure, packing, tourniquet, seal or open tool is treated");
ok(indexSrc.includes("markExposed(runtime.state, region, runtime.state.t)") && indexSrc.includes("markShoeOff(runtime.state, region, runtime.state.t)"),
  "the 3D call writes the same exposed and shoesOff state as the 2D game");
ok(indexSrc.includes("for (const o of openings.values()) o.update()"), "a removed opening follows the patient each frame");
ok(viewSrc.includes("createClothingOpening") && viewSrc.includes("const patch = mesh(") && viewSrc.includes("const edges = mesh("),
  "removing clothes shows skin and turned-back cloth edges in the worked region");
ok(viewSrc.includes("createShoeView") && viewSrc.includes("m.setIndices(keep") && viewSrc.includes("m.setEnabled(false)"),
  "the removed shoe's triangles are taken out and both shoes off hides the shoe mesh");
ok(shearsSrc.includes("createShearsTool") && shearsSrc.includes("onCut?.()"), "the existing shears cut flow is preserved");
ok(read("../sim3d/call/privacySheet.js").includes("createPrivacySheet"), "the existing privacy sheet module stays separate and unchanged");

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) { console.log(failures.map((f) => `  - ${f}`).join("\n")); process.exit(1); }
