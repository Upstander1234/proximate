// Trauma / compressions / transport / roster rules from the physician
// clickthrough. Tests the helpers in src/traumaRules.js (and HandoffRow's and
// the crew gate's use of them), then checks the app really calls them.
import { readFileSync } from "node:fs";
import { cprBlockReason, compressionRate, depthFromHold, handoffBlockReason, chestKitOffered, keepVisibleReason,
  woundDisplay, amaAllowed, transportNeedsConfirm, obstetricTaskAllowed, isObstetricCondition,
  uniqueUnitNames } from "../traumaRules.js";
import { orderBlockReason, orderGateCtx } from "../orderGates.js";
import { cprGrade } from "../campaign/storyEvents.js";
import { genUnits } from "../fleet.js";
import { TASKS } from "../gear.js";
import { SCEN } from "../data/scenarios.js";

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log("FAIL", m); } };
const V = (o = {}) => ({ hr: 80, sbp: 124, rr: 16, spo2: 98, rhythm: "sinus", _cons: "awake", ...o });

// 1. CPR
for (const c of ["awake", "confused", "drowsy", "unconscious"])
  ok(cprBlockReason({ v: V({ _cons: c }), ageYears: 40 }), `adult with a pulse blocked (${c})`);
for (const [name, v] of [["hr 0", V({ hr: 0 })], ["no carotid", V({ sbp: 40 })], ["VF", V({ rhythm: "VF" })],
  ["asystole", V({ rhythm: "asystole" })], ["PEA", V({ rhythm: "PEA" })], ["torsades", V({ rhythm: "torsades" })]])
  ok(!cprBlockReason({ v }), `pulseless allowed: ${name}`);
ok(!cprBlockReason({ v: V({ _cons: "unconscious" }), conditionIsFbao: true }), "unconscious choking allowed");
ok(cprBlockReason({ v: V(), conditionIsFbao: true }), "awake choking blocked");
ok(!cprBlockReason({ v: V({ hr: 50, _cons: "unconscious" }), ageYears: 4 }), "child HR<60 not awake allowed");
ok(cprBlockReason({ v: V({ hr: 50 }), ageYears: 4 }), "awake child HR<60 blocked");
ok(cprBlockReason({ v: V({ hr: 90, _cons: "unconscious" }), ageYears: 4 }), "child HR 90 blocked");
ok(cprBlockReason({ v: V({ hr: 50, _cons: "unconscious" }), ageYears: 40 }), "adult HR 50 blocked");
ok(!cprBlockReason({ v: V(), ordered: true }), "ordered task allowed");
for (const id of ["cpr", "lucas"]) {
  const child = orderGateCtx({ vitals: {} }, V({ hr: 50, _cons: "unconscious" }), false, 4);
  ok(orderBlockReason(id, child) === null, `crew ${id} allows the bradycardic child`);
  ok(orderBlockReason(id, { v: V({ _cons: "drowsy" }) }), `crew ${id} blocks drowsy with a pulse`);
}

// 2. Rate and depth
const beats = (n, gap, start = 0) => Array.from({ length: n }, (_, i) => start + i * gap);
const at = (ts) => compressionRate(ts, ts[ts.length - 1]);
ok(at(beats(5, 545)) === null, "5 presses is too few");
ok(at(beats(6, 60000 / 110)) === 110, "110/min");
ok(at([...beats(8, 900), ...beats(8, 60000 / 110, 20000)]) === 110, "earlier pause not averaged");
ok(at([...beats(8, 545), ...beats(3, 545, 9000)]) === null, "too few since the pause");
ok(depthFromHold(250, 1) === 5 && depthFromHold(300, 1) === 6, "hold maps to 5 to 6 cm");
ok(depthFromHold(2000, 1) === 7 && depthFromHold(300, 0.5) === 3 && depthFromHold(60, 1) < 2, "cap, fatigue, tap");
const summary = (hold) => {
  const d = Array.from({ length: 30 }, () => depthFromHold(hold, 1));
  const good = d.filter((x) => x >= 5 && x <= 6).length / 30;
  return { count: 30, goodDepth: good, quality: good ? 0.9 : 0.2 };
};
ok(cprGrade(summary(275)) === "good" && cprGrade(summary(60)) === "rough", "good holds grade good, taps rough");

// 3. Hand off
const crew = [{ id: "a" }];
ok(/Choose/.test(handoffBlockReason("", crew)) && handoffBlockReason("gone", crew) && !handoffBlockReason("a", crew), "hand off reasons");

// 4. Chest kit
for (const actionId of ["chestSeal", "needleD"]) {
  ok(chestKitOffered({ actionId, exposed: true, woundType: "puncture", v: V() }), `${actionId}: wound`);
  ok(chestKitOffered({ actionId, exposed: true, v: V({ rr: 30 }) }), `${actionId}: tachypnea`);
  ok(chestKitOffered({ actionId, exposed: true, v: V(), measuredSpo2: 88 }), `${actionId}: measured SpO2`);
  ok(!chestKitOffered({ actionId, exposed: false, woundType: "puncture", v: V() }), `${actionId}: covered`);
  ok(!chestKitOffered({ actionId, exposed: true, v: V({ spo2: 80, ptx: "tptx" }) }), `${actionId}: nothing observable`);
}
ok(!chestKitOffered({ actionId: "cpr", exposed: true, woundType: "puncture", v: V() }), "only the chest kit");
ok(keepVisibleReason("trauma bag is in the truck", false) && keepVisibleReason(null, true) === "already done", "kept with reason");
ok(keepVisibleReason("Paramedic scope", false) === null && keepVisibleReason(null, false) === null, "scope still hides");

// 5. Wound label
const punct = { type: "puncture", severity: "minor" };
for (const p of ["ptx", "tptx"]) {
  const d = woundDisplay(punct, "torso", p);
  ok(d && !/minor|pneumo/i.test(d.label + d.severity + d.desc) && d.color === "red", `serious label with ${p}`);
}
ok(!woundDisplay(punct, "torso", null) && !woundDisplay(punct, "torso", "hemo") && !woundDisplay(punct, "legL", "ptx")
  && !woundDisplay({ type: "laceration", severity: "minor" }, "torso", "ptx"), "other wounds unchanged");
ok(punct.severity === "minor", "severity not mutated");

// 6. AMA
for (const c of ["awake", "confused"]) ok(amaAllowed(c), `AMA offered ${c}`);
for (const c of ["drowsy", "unconscious", "coma"]) ok(!amaAllowed(c), `AMA hidden ${c}`);

// 7. Transport
ok(transportNeedsConfirm({ v: V({ sbp: 70 }) }) && transportNeedsConfirm({ v: V({ rr: 32 }) })
  && transportNeedsConfirm({ v: V(), sao2: 82 }) && transportNeedsConfirm({ v: V({ _cons: "drowsy" }) }), "unstable unassessed confirms");
ok(!transportNeedsConfirm({ v: V() }), "stable goes");
ok(!transportNeedsConfirm({ v: V({ sbp: 70 }), vitalsRecorded: 1 }) && !transportNeedsConfirm({ v: V({ sbp: 70 }), assessmentsDone: 1 }), "assessed goes");

// 8. Obstetric rows
const rows = TASKS.filter((t) => t.neoAction || t.id === "leftTilt" || t.id === "fundalMassage");
ok(rows.length === 7, `seven obstetric/newborn rows (${rows.length})`);
ok(rows.every((t) => !obstetricTaskAllowed(t, { sex: "male", ageYears: 40 })), "adult male hidden");
ok(rows.every((t) => obstetricTaskAllowed(t, { sex: "female", ageYears: 30, pregnancy: true })), "pregnant female kept");
ok(rows.every((t) => obstetricTaskAllowed(t, { sex: "male", ageYears: 0 }) && obstetricTaskAllowed(t, { sex: "male" })), "newborn/unknown kept");
ok(obstetricTaskAllowed(TASKS.find((t) => t.id === "cpr"), { sex: "male", ageYears: 40 }), "other tasks untouched");
ok(isObstetricCondition(SCEN.childbirth.condition) && !isObstetricCondition(SCEN.ami.condition), "obstetric condition");

// 9. Duplicate unit names. Root cause: a severity 3 call draws two squads.
const names = (u) => u.map((x) => x.name);
const two = uniqueUnitNames([{ id: "squad_1", name: "Squad 3" }, { id: "squad_4", name: "Squad 3" }]);
ok(two.length === 2 && two[0].name === "Squad 3" && two[1].name === "Squad 4", "later duplicate renamed, none dropped");
ok(uniqueUnitNames([{ name: "Medic 2" }], ["Medic 2"])[0].name === "Medic 3", "taken names respected");
let raw = 0, fixed = 0;
for (let i = 0; i < 2000; i++) {
  const u = genUnits("suburban", { severity: 3 });
  if (new Set(names(u)).size < u.length) raw++;
  if (new Set(names(uniqueUnitNames(u))).size < u.length) fixed++;
}
ok(raw > 0 && fixed === 0, `duplicates reproduced (${raw}) and removed (${fixed})`);

// The app calls the helpers
const read = (f) => readFileSync(new URL(f, import.meta.url), "utf8");
const app = read("../App.jsx"), mg = read("../components/CprMinigame.jsx"), row = read("../components/HandoffRow.jsx");
const calls = (src, fn, n = 1) => ok(new RegExp(`import \\{[^}]*\\b${fn}\\b[^}]*\\} from "\\.\\.?/traumaRules\\.js"`).test(src)
  && (src.match(new RegExp(`\\b${fn}\\(`, "g")) || []).length >= n, `calls ${fn} x${n}`);
["cprBlockReason", "chestKitOffered", "keepVisibleReason", "woundDisplay", "transportNeedsConfirm",
  ].forEach((f) => calls(app, f));
// The obstetric filter itself moved to src/call/crewAutonomy.js with the auto-director (shared with 3D).
const auto = read("../call/crewAutonomy.js");
["isObstetricCondition", "obstetricTaskAllowed"].forEach((f) => calls(auto, f));
calls(app, "amaAllowed", 2);
calls(app, "uniqueUnitNames", 5);
ok((app.match(/\bobstetricOk\(/g) || []).length >= 3 && /import \{[^}]*\bobstetricOk\b[^}]*\} from "\.\/call\/crewAutonomy\.js"/.test(app)
  && (auto.match(/\bobstetricOk\(/g) || []).length >= 1, "list, order, pre-arrival (App.jsx) and director (crewAutonomy.js) filtered");
ok((app.match(/\bwoundShown\(/g) || []).length >= 3, "reveal, overview, done panel");
calls(mg, "compressionRate"); calls(mg, "depthFromHold"); calls(row, "handoffBlockReason");
ok(!/type="range"|5 to 6|100 to 120|110 per|Good depth|Too shallow/.test(mg.replace(/^\s*\/\/.*$/gm, "")), "no slider or target");

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
