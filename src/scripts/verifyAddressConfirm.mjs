// verifyAddressConfirm.mjs: address read-back and the details around the address on a 911 call.
// Pure Node checks for the address check state, wrong-address detour cost, call log notes and the
// existing dispatch caller/UI wiring. No physiology is imported.
// Run: node src/scripts/verifyAddressConfirm.mjs
import { readFileSync } from "node:fs";
import { intentsOf } from "../dispatch/caller/questions.js";
import {
  ADDRESS_KINDS, ADDRESS_PROMPTS, ADDRESS_CHECK_LINES, WRONG_ADDRESS_COST_S,
  addressesMatch, addressNote, addressQuestion, createAddressCheck,
} from "../dispatch/caller/addressConfirm.js";
import { truthfulLine } from "../dialogue/dialogueFactGuard.js";

let pass = 0, fail = 0;
const ok = (name, cond, extra = "") => { if (cond) pass++; else { fail++; console.log(`FAIL ${name}${extra ? "  " + extra : ""}`); } };
const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const noDash = (s) => !/[\u2013\u2014]/.test(String(s ?? ""));

// ---- free-text questions ----------------------------------------------------------------------
for (const [q, want] of [
  ["Read the address back", "verify"],
  ["Confirm the address", "verify"],
  ["Ask for the cross street", "cross"],
  ["Ask for the unit or apartment", "unit"],
  ["Ask for the gate or lockbox code", "gate"],
  ["Ask for a landmark", "landmark"],
]) ok(`intent: ${q}`, intentsOf(q).includes(want), intentsOf(q).join(","));
ok("the gate check comes before the broader access intent", intentsOf("What is the gate code?").includes("gate")
  && !intentsOf("What is the gate code?").includes("access"));

// ---- the address check: read-back, correction, details, log and time cost ---------------------
ok("address matching ignores case, spacing and punctuation", addressesMatch("12 Oak Street.", " 12  oak street "));
const check = createAddressCheck({ record: "12 Oak Steet", truth: "12 Oak Street", now: () => 9,
  features: { cross: "Pine Street", unit: "Apartment 3B", gateCode: "4821", landmark: "the old mill" } });
for (const kind of ["cross", "unit", "gate", "landmark"]) {
  const r = check.ask(kind);
  ok(`ask ${kind} returns the caller's answer and logs it`, r.ok && !!r.value && check.log.length > 0 && check.log.at(-1).kind === kind, JSON.stringify(r));
}
const beforeConfirm = check.log.length;
const c = check.ask("confirm");
ok("reading back a wrong address lets the caller correct it", c.ok && c.corrected && c.from === "12 Oak Steet" && c.address === "12 Oak Street" && check.corrected && check.record === "12 Oak Street");
ok("the correction is logged once with the old and new address", check.log.length === beforeConfirm + 1
  && check.log.at(-1).kind === "confirm" && check.log.at(-1).corrected === true && /12 Oak Steet/.test(check.log.at(-1).line));
const again = check.ask("confirm");
ok("a clean read-back confirms and logs each confirmation", again.ok && !again.corrected && check.confirmed && check.log.length === beforeConfirm + 2
  && check.log.at(-1).corrected === false);
ok("each check kind is counted", ADDRESS_KINDS.every((k) => check.state.asked[k] === (k === "confirm" ? 2 : 1)), JSON.stringify(check.state.asked));
ok("arriving after confirmation costs no detour time", check.arrive().wrong === false && check.arrive().lostS === 0);

const slipped = createAddressCheck({ record: "12 Oak Steet", truth: "12 Oak Street" });
const wrong = slipped.arrive();
ok("arriving at the uncorrected wrong address costs time", wrong.wrong && wrong.lostS === WRONG_ADDRESS_COST_S && wrong.lostS > 0
  && /wrong address/i.test(wrong.line));

// ---- timeline notes, prompts and player-facing text -------------------------------------------
const notes = [
  addressNote({ kind: "confirm", text: "12 Oak Street", corrected: false }),
  addressNote({ kind: "confirm", text: "12 Oak Street", from: "12 Oak Steet", corrected: true }),
  addressNote({ kind: "cross", text: "Pine Street" }),
  addressNote({ kind: "unit", text: "Apartment 3B" }),
  addressNote({ kind: "gate", text: "4821" }),
  addressNote({ kind: "landmark", text: "the old mill" }),
];
ok("one plain note per confirmation or correction", notes.length === 6 && /confirmed the address/.test(notes[0])
  && /corrected the address from 12 Oak Steet to 12 Oak Street/.test(notes[1])
  && /cross street: Pine Street/.test(notes[2]) && /unit or apartment: Apartment 3B/.test(notes[3])
  && /gate or lockbox code: 4821/.test(notes[4]) && /landmark: the old mill/.test(notes[5]));
ok("prompts and notes are plain American English with no em dash", Object.values(ADDRESS_PROMPTS).every(noDash)
  && notes.every(noDash) && ADDRESS_CHECK_LINES.every((line) => noDash(line) && truthfulLine(line, {}).ok)
  && ADDRESS_KINDS.every((k) => addressQuestion(k).length > 0));

// ---- wired into the existing dispatch caller, record, UI and place data -----------------------
const caller = read("../dispatch/caller/caller.js"), index = read("../dispatch/caller/index.js");
const questions = read("../dispatch/caller/questions.js"), sources = read("../dispatch/caller/sources.js");
const truth = read("../dispatch/caller/truth.js"), panels = read("../dispatch/ui/panels.jsx"), view = read("../dispatch/ui/view.js");
ok("the caller logs a confirmation event for read-back and each detail", ["confirm", "cross", "unit", "gate", "landmark"].every((k) => caller.includes(`kind: \"${k}\"`))
  && caller.includes("addressCheck") && caller.includes("corrected: true") && caller.includes("case \"gate\""));
ok("source lines answer gate, cross, unit and landmark from the same record", sources.includes("\"gate\"") && caller.includes("intent === \"gate\"")
  && caller.includes("intent === \"cross\" || intent === \"unit\" || intent === \"landmark\""));
ok("the call log files each confirmation on the incident timeline, holding pending notes until linked", index.includes("addressNote")
  && index.includes("dispatch.note(incident, text") && index.includes("fileAddressNotes") && index.includes("dispatch.link"));
ok("the dispatch panels offer the address prompts directly", panels.includes("ADDRESS_PROMPTS") && panels.includes("Object.entries(ADDRESS_PROMPTS)")
  && view.includes("Gate or lockbox code") && view.includes("Unit or apartment"));
ok("place data carries a unit or apartment and a gate or lockbox code where one fits", truth.includes("gateCode") && truth.includes("unit") && truth.includes("floor"));
ok("the caller's own question file still uses first-match order", questions.includes("[\"gate\"") && questions.indexOf("[\"gate\"") < questions.indexOf("[\"access\""));
const features = read("../../FEATURES.md"), wishlist = read("../../WISHLIST.md");
ok("FEATURES.md records the address check and WISHLIST.md drops its line", features.includes("verifyAddressConfirm")
  && !wishlist.includes("Read the address back, ask for the cross street, apartment number and gate code, and catch mistakes."));
ok("the address module stays pure and free of physiology imports", !/physiolog|from\s+["'][^"']*physio/i.test(read("../dispatch/caller/addressConfirm.js")));

console.log(`verifyAddressConfirm: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
