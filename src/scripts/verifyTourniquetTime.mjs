// verifyTourniquetTime.mjs: the marker time written on a tourniquet and the elapsed-time readout.
// Node only, no Babylon. Run: node src/scripts/verifyTourniquetTime.mjs
import { readFileSync } from "node:fs";
import { markTourniquet, tourniquetElapsedS, elapsedText, tourniquetMarkNote, tourniquetCheckNote } from "../sim3d/trauma/tqTime.js";

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${ok ? "" : "  " + info}`); };

// ---- mark and elapsed time ----------------------------------------------------------------------
const mark = markTourniquet(125, 12);
check("the marker writes the call clock time", mark.at === 125 && mark.clock === "12:02", JSON.stringify(mark));
check("a later mark writes the later time", markTourniquet(3605, 22.5).clock === "23:30");
check("elapsed time is the difference from the mark", tourniquetElapsedS(mark, 425) === 300);
check("elapsed time never goes negative", tourniquetElapsedS(mark, 100) === 0);
check("duration reads in minutes and seconds", elapsedText(300) === "5 minutes 0 seconds", elapsedText(300));
check("duration uses singular units", elapsedText(61) === "1 minute 1 second" && elapsedText(1) === "1 second", elapsedText(61));
check("duration handles under a minute", elapsedText(42) === "42 seconds");
check("the mark note includes the clock and the limb", /10:42/.test(tourniquetMarkNote("left arm", "10:42")) && /left arm/.test(tourniquetMarkNote("left arm", "10:42")) && /marker/.test(tourniquetMarkNote("left arm", "10:42")));
const checked = tourniquetCheckNote("left arm", markTourniquet(125, 12), 425);
check("the check note reports the marked time and how long it has been on", /12:02/.test(checked) && /5 minutes 0 seconds/.test(checked) && /left arm/.test(checked), checked);
check("the notes use no em dash", !tourniquetMarkNote("left arm", "10:42").includes("\u2014") && !checked.includes("\u2014"));

// ---- wiring -------------------------------------------------------------------------------------
{
  const index = readFileSync(new URL("../sim3d/trauma/index.js", import.meta.url), "utf8");
  const tool = readFileSync(new URL("../sim3d/trauma/tourniquet.js", import.meta.url), "utf8");
  const review = readFileSync(new URL("../sim3d/call/review.js", import.meta.url), "utf8");
  const transport = readFileSync(new URL("../sim3d/call/transportUi.js", import.meta.url), "utf8");
  const rules = readFileSync(new URL("../sim3d/trauma/tqTime.js", import.meta.url), "utf8");
  check("a tourniquet on the patient offers writing the time on it", /function markTq\(wound\)/.test(index) && /Write the time on the \$\{name\} tourniquet/.test(index) && /\.\.\.tqTimes\(\)/.test(index));
  check("the mark is written on the tourniquet model and kept in the record", /tools\.get\(`tq:\$\{wound\.loc\}`\)\?\.mark\?\.\(mark\.clock\)/.test(index) && /sceneUi\.record\("procedure", \{ id: "tqTime"/.test(index));
  check("the tourniquet has a readable time label", /DynamicTexture\("tq_label_tex"/.test(tool) && /function writeLabel\(text\)/.test(tool) && /mark\(clockText\)/.test(tool) && /label\.setEnabled\(on && !!labelText\)/.test(tool));
  check("the label stays on the limb after the close-up closes", /settle\(\)[\s\S]*?\[band, flat, rod, clip, tail, label\]/.test(tool));
  check("the marked time can be checked again for the elapsed time", /function checkTq\(wound\)/.test(index) && /tourniquetCheckNote\(/.test(index) && /Check the \$\{name\} tourniquet time/.test(index));
  check("the debrief and handoff read the marked time", /e\.id === "tqTime"/.test(review) && /tourniquet time written \$\{e\.clock\}/.test(transport));
  check("the rule module imports no physiology or procedure data", !/physio|physiology|data\/drugs|data\/procedures/.test(rules) && /callClock\.js/.test(rules));
}

console.log(`\n${pass} passed, ${fail} failed.`);
process.exit(fail ? 1 : 0);
