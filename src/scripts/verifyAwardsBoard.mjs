// The station's awards board: what it says for none, some and many achievements.
// Pure Node. Run: node src/scripts/verifyAwardsBoard.mjs
import { boardText, PLATES } from "../sim3d/shift/awardsBoard.js";
import { achievementRows } from "../sim3d/shift/achievements3d.js";

let pass = 0, fail = 0;
const ok = (c, name) => { if (c) pass++; else { fail++; console.log("FAIL", name); } };

const none = boardText(achievementRows(new Set()));
ok(none.plates.length === 0 && /^0 of \d+ earned$/.test(none.count) && !!none.empty, "nothing earned: no plates, and how to get one");
const one = boardText(achievementRows(new Set(["first_save"])));
ok(one.plates.join() === "First Save" && one.count.startsWith("1 of ") && one.empty === null, "one earned: its plate");
const all = achievementRows(new Set(achievementRows(new Set()).map((r) => r.id)));
const full = boardText(all);
ok(full.plates.length === PLATES && full.plates[PLATES - 1] === `and ${all.length - PLATES + 1} more`, "more than fit: the last plate counts the rest");
ok(boardText(all.slice(0, PLATES)).plates.length === PLATES && !boardText(all.slice(0, PLATES)).plates.at(-1).startsWith("and "), "exactly full: all named");

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
