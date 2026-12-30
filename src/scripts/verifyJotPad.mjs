// verifyJotPad.mjs: how the call's jot pad stamps and reads its lines (src/sim3d/ui/jotPad.js).
//   node src/scripts/verifyJotPad.mjs
import { withNewLine, written } from "../sim3d/ui/jotPad.js";

let pass = 0, fail = 0;
const check = (n, got, want) => { const ok = got === want; ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${ok ? "" : "  " + JSON.stringify(got)}`); };

check("a blank pad starts with the time", withNewLine("", "10:30"), "10:30 ");
check("opening again with nothing written keeps one line", withNewLine("10:30 ", "10:32"), "10:32 ");
check("a written line is kept", withNewLine("10:30 door unlocked", "10:32"), "10:30 door unlocked\n10:32 ");
check("an unused last line is replaced", withNewLine("10:30 door unlocked\n10:32 ", "10:40"), "10:30 door unlocked\n10:40 ");
check("bare times are not notes", written("10:30 door unlocked\n10:32 \n\nhistory from sister\n10:40"), "10:30 door unlocked\nhistory from sister");

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
