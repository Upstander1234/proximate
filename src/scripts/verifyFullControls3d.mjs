// verifyFullControls3d.mjs: picked Medical Education cases run in 3D with no iframe, except the
// named legacy switch for cases that genuinely cannot finish in 3D yet.
//   node src/scripts/verifyFullControls3d.mjs
import { readFileSync } from "node:fs";
import { LEGACY_2D_FULL_CONTROLS, usesLegacy2dFullControls } from "../sim3d/overlay/fullControls.js";
import { CASES } from "../sim3d/call/scenario3d.js";

let pass = 0, fail = 0;
const ok = (name, cond, info = "") => { if (cond) pass++; else { fail++; console.log(`FAIL ${name}${info ? ` (${info})` : ""}`); } };
const src = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");

ok("the legacy switch holds only the two choking calls", LEGACY_2D_FULL_CONTROLS.size === 2
  && LEGACY_2D_FULL_CONTROLS.has("fbao") && LEGACY_2D_FULL_CONTROLS.has("choking40"), [...LEGACY_2D_FULL_CONTROLS].join(","));
ok("every other written case runs in 3D", CASES.filter((k) => usesLegacy2dFullControls(k)).length === 2
  && CASES.filter((k) => !usesLegacy2dFullControls(k)).length === CASES.length - 2);

const sim = src("sim3d/Sim3dMode.jsx");
ok("Sim3dMode calls openSharedCall only behind the legacy switch", sim.includes("usesLegacy2dFullControls(scen) ? null : openSharedCall")
  && sim.split("openSharedCall(").length - 1 === 1);
ok("a picked case returns to the case list", sim.includes("Back to the case list") && sim.includes("picked && !board"));
ok("the 3D patient still follows the 2D host when the switch is used", sim.includes("patientHost: c?.bridge ?? null"));
const panel = src("sim3d/shift/shiftPanel.js");
ok("the result panel takes a back label", panel.includes('backLabel = "Back to the menu"') && panel.includes("[[backLabel, onDone, true, \"done\"]]"));

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
