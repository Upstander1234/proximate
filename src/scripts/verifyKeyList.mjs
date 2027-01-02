// verifyKeyList.mjs: the key list the pause menu shows (src/sim3d/ui/keyList.js), as data.
//   node src/scripts/verifyKeyList.mjs
import { KEY_LIST } from "../sim3d/ui/keyList.js";

let pass = 0, fail = 0;
const check = (name, ok, detail = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${name}${ok ? "" : "  " + detail}`); };
const eq = (name, got, want) => check(name, got === want, `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);

check("the key list has sections", Array.isArray(KEY_LIST) && KEY_LIST.length >= 3);
check("the usual sections are there", ["On foot", "Driving", "Radio and talking"].every((t) => KEY_LIST.some((g) => g.title === t)));
const rows = KEY_LIST.flatMap((g) => g.rows.map((r) => ({ group: g.title, key: r[0], does: r[1], raw: r })));
check("every section has a title and rows", KEY_LIST.every((g) => typeof g.title === "string" && g.title.trim().length > 0
  && Array.isArray(g.rows) && g.rows.length > 0));
check("every row is a pair of non-empty strings", rows.every((r) => Array.isArray(r.raw) && r.raw.length === 2
  && typeof r.key === "string" && r.key.trim().length > 0 && typeof r.does === "string" && r.does.trim().length > 0));
check("no row is overly long", rows.every((r) => r.key.length <= 24 && r.does.length <= 120));
check("no row uses an em dash", rows.every((r) => !r.does.includes("\u2014") && !r.key.includes("\u2014")));
check("no section title uses an em dash", KEY_LIST.every((g) => !g.title.includes("\u2014")));
check("key rows are unique within a section", KEY_LIST.every((g) => new Set(g.rows.map((r) => r[0])).size === g.rows.length));

// The wishlist bug: the list left out P, which skips the wait for the call.
const pRow = rows.find((r) => r.key === "P");
check("the list names P", !!pRow);
check("P says it skips the wait for the call", !!pRow && /skip the wait/i.test(pRow.does) && /call/i.test(pRow.does));
check("P is listed under On foot", !!pRow && pRow.group === "On foot");

// The core controls stay listed.
for (const key of ["W A S D", "Q", "Tab", "E", "F", "C", "N", "Z", "Space", "H", "X", "V", "Enter", "Y / N", "O", "Alt / Option"]) {
  check(`the list still names ${key}`, rows.some((r) => r.key === key));
}
check("the on-foot list has no third-person view key", !rows.some((r) => r.group === "On foot" && r.key === "C"));
check("no row names a third-person or body view", !rows.some((r) => /third[- ]person|body view/i.test(r.does)));
check("the on-screen toggle is described as a toggle", rows.some((r) => r.key === "Z" && /hide or show/i.test(r.does)));
check("the mouse click to look is still explained", rows.some((r) => r.key === "Mouse" && /click the view/i.test(r.does)));

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
