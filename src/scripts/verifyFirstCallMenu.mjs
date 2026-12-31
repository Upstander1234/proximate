// verifyFirstCallMenu.mjs: the start menu's direct first-call button and WIP labels (W001).
// Pure Node, reads the menu source. Run: node src/scripts/verifyFirstCallMenu.mjs
import { readFileSync } from "node:fs";
import { FIRST_CALL_LABEL, FIRST_CALL_BADGE, WIP_LABEL } from "../sim3d/menu/firstCall.js";

let pass = 0, fail = 0;
const ok = (c, name) => { if (c) pass++; else { fail++; console.log("FAIL", name); } };
const read = (f) => readFileSync(new URL(f, import.meta.url), "utf8");
const menu = read("../sim3d/StartMenu3d.jsx");
const css = read("../index.css");

ok(FIRST_CALL_LABEL === "Play the first call" && FIRST_CALL_BADGE === "Nearly ready" && WIP_LABEL === "Work in progress", "the menu labels say what the button and the other modes are");
ok(![FIRST_CALL_LABEL, FIRST_CALL_BADGE, WIP_LABEL].some((s) => s.includes("\u2014")), "the new labels have no em dash");
ok(menu.includes("from \"./menu/firstCall.js\""), "the start menu uses the shared labels");
ok(menu.includes("const firstCall = () =>") && menu.includes("onClick={firstCall}"), "the start menu has a direct first-call action");
const firstCall = menu.slice(menu.indexOf("const firstCall = () =>"), menu.indexOf("const pickLevel"));
ok(firstCall.includes("setLevel(readSetup().level)") && firstCall.includes("setScen(null)") && firstCall.includes("setScreen(\"shift\")"), "the first-call button starts the 3D shift the same way as Go on shift");
ok(menu.includes("FIRST_CALL_LABEL") && menu.includes("FIRST_CALL_BADGE"), "the first button shows its label and Nearly ready badge");
ok((menu.match(/\{WIP_LABEL\}/g) || []).length === 4, "the four existing mode buttons each show a Work in progress label");
for (const entry of [
  ["onClick={meded}>Medical Education Mode", "Medical Education Mode"],
  ["onClick={() => setScreen(\"storyPick\")}>Story Mode: Zero-To-Hero", "Story Mode"],
  ["onClick={() => setScreen(\"dispatch\")}>Dispatch Center", "Dispatch Center"],
  ["onClick={() => setScreen(\"coop\")}>Co-op: two players", "Co-op"],
]) {
  ok(menu.includes(entry[0]), `${entry[1]} keeps its existing button and action`);
}
ok(menu.indexOf("onClick={firstCall}") < menu.indexOf("onClick={meded}"), "the first-call button comes first");
ok(css.includes(".px-cta-badge") && css.includes("flex-wrap: wrap"), "the start buttons can wrap on a narrow screen");
ok(!menu.includes("\u2014"), "the start menu has no em dash");

console.log(`${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
