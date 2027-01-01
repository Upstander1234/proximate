// verifyThirdPartyHistory.mjs: a neighbour, coworker or carer on scene who adds history the
// family did not say. Pure Node checks for the role accounts, the conflict beside the family's
// account, the player's choice, willingness from W140 personality and trust, the W073 fact guard
// and the existing 3D call wiring. No physiology is imported.
// Run: node src/scripts/verifyThirdPartyHistory.mjs
import { readFileSync } from "node:fs";
import {
  THIRD_PARTY_ROLES, THIRD_PARTY_DETAILS, THIRD_PARTY_CONFLICTS, THIRD_PARTY_LINES,
  TALK_MIN_WILLINGNESS, thirdPartyPlan, detailsFor, detailLine, willingnessFor,
  createThirdPartyHistory,
} from "../sim3d/call/thirdPartyHistory.js";
import { truthfulLine } from "../dialogue/dialogueFactGuard.js";

let pass = 0, fail = 0;
const ok = (name, cond, extra = "") => { if (cond) pass++; else { fail++; console.log(`FAIL ${name}${extra ? "  " + extra : ""}`); } };
const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const noDash = (s) => !/[\u2013\u2014]/.test(String(s ?? ""));
const noReading = (s) => !/\b\d+\b|mmhg|spo2|\bbp\b|history of|diagnos|finding/i.test(String(s ?? ""));

// ---- roles and accounts -----------------------------------------------------------------------
ok("the three roles are neighbour, coworker and carer", Object.keys(THIRD_PARTY_ROLES).sort().join(",") === "carer,coworker,neighbor");
ok("all four kinds of detail exist and each role has its own set",
  ["forgetful", "falls", "stoppedMeds", "drinking"].every((id) => THIRD_PARTY_DETAILS.some((d) => d.id === id))
  && ["neighbor", "coworker", "carer"].every((role) => detailsFor({ role, callKey: "od", seed: 7 }).length === 2));
const pr = { subj: "she", obj: "her", poss: "her", plural: false };
const lines = THIRD_PARTY_DETAILS.map((d) => detailLine(d.id, pr));
ok("the accounts are the four the family may not have heard", /forgetful for weeks/.test(lines[0]) && /fallen twice/.test(lines[1])
  && /stopped taking her water pill/.test(lines[2]) && /drinking again/.test(lines[3]));
ok("no account invents a finding or a measurement", lines.every(noReading)
  && Object.values(THIRD_PARTY_CONFLICTS).every(noReading)
  && THIRD_PARTY_LINES.every((line) => noReading(line) && noDash(line) && truthfulLine(line, {}).ok));

// ---- willingness uses the W140 personality and service trust ----------------------------------
const guarded = { trust: { ems: 0.25, fire: 0.25, police: 0.25 }, obey: 0.35, panic: 0.5, familiar: false };
const kind = { trust: { ems: 0.7, fire: 0.7, police: 0.7 }, obey: 0.85, panic: 0.4, familiar: true };
const wGuarded = willingnessFor(guarded, "neighbor"), wKind = willingnessFor(kind, "neighbor");
ok("willingness rises with trust, obedience and familiarity", wGuarded < TALK_MIN_WILLINGNESS && wKind > TALK_MIN_WILLINGNESS && wKind > wGuarded);
ok("a carer has a small willingness lift over a neighbour", willingnessFor(guarded, "carer") > willingnessFor(guarded, "neighbor"));
const shy = createThirdPartyHistory({ role: "neighbor", traits: guarded, callKey: "od", seed: 7, pr });
const refusal = shy.ask();
ok("a guarded low-trust person first declines to talk", !refusal.ok && refusal.why === "willingness" && shy.refused
  && /should say anything/i.test(refusal.line) && noDash(refusal.line) && truthfulLine(refusal.line, {}).ok);
ok("asking gently softens them, and then they tell what they know", shy.soften().ok && shy.ask().ok && shy.told.length === 1);

// ---- their own account, conflicts and the player's choice -------------------------------------
const tp = createThirdPartyHistory({ role: "neighbor", traits: kind, callKey: "od", seed: 7, pr,
  now: () => 33 });
const first = tp.ask();
ok("a willing person gives their own account in the patient's pronouns", first.ok && first.role === "neighbor"
  && first.detail?.id && /she|her/i.test(first.line) && noDash(first.line) && truthfulLine(first.line, {}).ok);
ok("the account is flagged as a conflict beside the family's and carries a plain family line",
  !!first.conflict && !!first.conflictLine && THIRD_PARTY_CONFLICTS[first.conflict] === first.conflictLine
  && tp.pendingConflict === first.detail.id && tp.told.length === 1);
const familyLine = first.conflictLine;
const familyTold = { memory: "She has been sharp.", falls: "There were no falls.", medicines: "She takes all her medicines.", alcohol: "She does not drink." }[first.conflict];
const kept = tp.believe("family");
ok("the player can keep the family's account without changing the third party's account",
  kept.ok && tp.belief?.side === "family" && tp.told.length === 1 && tp.pendingConflict === null
  && first.line !== familyTold && familyLine !== familyTold);
const second = tp.ask();
ok("asking again adds the next detail, separate from the family's account",
  second.ok && tp.told.length === 2 && tp.pendingConflict === second.detail.id);
const chose = tp.believe("thirdParty", second.detail.id);
ok("the player can take the third party's account for that detail", chose.ok && tp.belief?.side === "thirdParty"
  && tp.belief.detailId === second.detail.id && tp.pendingConflict === null);
ok("asking after all details gives a plain end line", !tp.ask().ok && /all I know/.test(tp.ask().line));
ok("the state only stores accounts, beliefs and log entries, never patient facts", !("patient" in tp.state)
  && !("vitals" in tp.state) && !("findings" in tp.state) && tp.state.log.every((e) => ["account", "refused", "belief", "soften", "done"].includes(e.kind)));
const noSide = createThirdPartyHistory({ role: "neighbor", traits: kind, pr });
noSide.ask();
ok("an unknown side is not accepted as a belief", !noSide.believe("nobody").ok && noSide.belief === null);

// ---- presence plan is deterministic and fits the place ----------------------------------------
const planA = thirdPartyPlan({ key: "od", place: "home", seed: 7 });
const planB = thirdPartyPlan({ key: "od", place: "home", seed: 7 });
ok("a third party is planned deterministically, and the overdose call has a neighbor",
  planA?.role === "neighbor" && JSON.stringify(planA) === JSON.stringify(planB));
for (const [place, role] of [["clinic", "carer"], ["store", "coworker"], ["home", "neighbor"]]) {
  let plan = null;
  for (let seed = 1; seed < 50 && !plan; seed++) plan = thirdPartyPlan({ key: "k", place, seed });
  ok(`a ${place} call plans a ${role} when someone is present`, plan?.role === role);
}
ok("willingness is a plain number and the helper stays pure", Number.isFinite(wGuarded) && Number.isFinite(wKind)
  && !/physiolog|from\s+["'][^"']*physio/i.test(read("../sim3d/call/thirdPartyHistory.js")));

// ---- wired into the existing 3D call and W140 lives model -------------------------------------
const call3d = read("../sim3d/game/call3d.js"), module = read("../sim3d/call/thirdPartyHistory.js");
ok("the call plans and creates the third party from W140 lives traits",
  call3d.includes("thirdPartyPlan") && call3d.includes("createThirdPartyHistory")
  && call3d.includes("traitsFor(life, readRunMemory(runMemory.state, id))") && call3d.includes("createLife({ id, role: thirdPlan.role"));
ok("the third party is a person on scene with their own ring actions, and the player decides belief",
  call3d.includes("scenePeople.thirdParty") && call3d.includes("Ask the ${label} about the patient")
  && call3d.includes("Take the ${label}'s account") && call3d.includes("Keep the family's account")
  && call3d.includes("thirdPartyHistory") && call3d.includes("accountChoice"));
ok("the third-party account is recorded beside the family's, not as a finding or measurement",
  call3d.includes("kind: \"thirdParty\"") && !/thirdParty\.state\.(vitals|findings|patient)/.test(call3d)
  && module.includes("willingnessFor") && read("../sim3d/people/npcLives.js").includes("export function traitsFor"));
ok("the W073 fact guard still exists and is used by this check", /export function truthfulLine/.test(read("../dialogue/dialogueFactGuard.js")));
const features = read("../../FEATURES.md"), wishlist = read("../../WISHLIST.md");
ok("FEATURES.md records third-party history and WISHLIST.md drops its line", features.includes("verifyThirdPartyHistory")
  && !wishlist.includes("Neighbors and coworkers who add history the family did not know."));

console.log(`verifyThirdPartyHistory: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
