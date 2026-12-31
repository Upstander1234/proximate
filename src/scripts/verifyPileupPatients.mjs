// verifyPileupPatients.mjs: the pileup's other two patients as full patients and the second
// ambulance that takes them away (call/pileupPatients.js, wired in game/call3d.js). Pure rules:
// each has their own activation, readings and notes, moves onto a board or cot, loads only when
// the second unit is on scene, and the unit leaves after both are aboard. Wiring is checked from
// source text so the 3D call cannot silently drop it.
import { createPileupPatients, readingLine, SECOND_UNIT_ETA_S } from "../sim3d/call/pileupPatients.js";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

let pass = 0, fail = 0;
const ok = (n, cond, info = "") => { cond ? pass++ : fail++; console.log(`${cond ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };

let t = 0;
const vit = {
  yellow: { hr: 108, sbp: 96, dbp: 60, spo2: 95, rr: 24 },
  green: { hr: 84, sbp: 124, dbp: 78, spo2: 99, rr: 16 },
};
const recorded = [], said = [];
let active = null;
const p = createPileupPatients({
  names: { yellow: "the back-seat passenger", green: "the second car's driver" },
  now: () => t,
  activate: (id) => (active = id),
  readingOf: (id) => vit[id],
  record: (kind, extra) => recorded.push({ kind, ...extra }),
  note: (text) => said.push(text),
});

ok("both pileup casualties start as full scene patients", p.patients.length === 2 && p.patients.every((q) => q.status === "scene"));
ok("the second unit is dispatched and arrives after its ETA", p.dispatch(0) && p.unit.phase === "enroute");
t = SECOND_UNIT_ETA_S - 1;
ok("it is not here early", p.update(t) === "enroute");
t = SECOND_UNIT_ETA_S + 1;
ok("it arrives on scene", p.update(t) === "here" && said.some((s) => /second ambulance/i.test(s)));

// Reading and notes are each patient's own.
ok("treating switches the engine's active patient to the chosen casualty", p.activate("yellow").ok && active === "yellow");
const ry = p.read("yellow");
ok("the passenger has her own engine reading", ry.ok && ry.reading.hr === 108 && p.get("yellow").readings.length === 1 && p.get("yellow").readings[0].vitals.spo2 === 95);
ok("the second driver has a different reading of his own", p.read("green").ok && p.get("green").readings[0].vitals.hr === 84 && p.get("yellow").readings.length === 1);
ok("the reading line formats the engine's numbers", readingLine(vit.yellow) === "HR 108, BP 96/60, SpO2 95, RR 24.");
ok("each keeps their own notes", p.note("yellow", "Fender across both thighs for ten minutes.").ok && p.note("green", "Denies all complaints.").ok
  && p.get("yellow").notes.some((n) => /thigh/.test(n)) && !p.get("green").notes.some((n) => /thigh/.test(n)));
ok("a reading is recorded as a finding on the call record", recorded.some((e) => e.kind === "casualtyReading" && e.id === "yellow" && e.vitals.hr === 108));

// Movement and loading.
ok("neither can be loaded before moving onto a board or cot", !p.load("yellow").ok && /board or cot/i.test(p.load("yellow").why));
ok("the passenger can be moved onto a backboard", p.move("yellow", "board").ok && p.get("yellow").status === "board");
ok("the second driver can be moved onto a cot", p.move("green", "cot").ok && p.get("green").status === "cot");
ok("a patient on a board can move on to a cot", p.move("yellow", "cot").ok && p.get("yellow").status === "cot");
const l1 = p.load("yellow", t);
ok("the first load does not send the unit away yet", l1.ok && !l1.leaves && p.unit.phase === "here");
const l2 = p.load("green", t);
ok("loading both sends the second ambulance away with them", l2.ok && l2.leaves && p.unit.phase === "leaving" && p.allLoaded());
ok("the call says the second ambulance takes them", said.some((s) => /pulls away with both/i.test(s)));
t += 7;
ok("after it drives off the unit is gone", p.update(t) === "gone");

// Refusals stay refusals.
const q = createPileupPatients({ names: { yellow: "A", green: "B" } });
ok("a unit that has not arrived refuses loading", !q.load("yellow").ok && /not here/i.test(q.load("yellow").why));
ok("moving an already-boarded patient to a board again is refused", (() => { const r = createPileupPatients(); r.move("yellow", "board"); return !r.move("yellow", "board").ok; })());
ok("a loaded casualty cannot be moved again", (() => { const r = createPileupPatients(); r.dispatch(0); r.update(SECOND_UNIT_ETA_S + 1); r.move("yellow", "board"); r.load("yellow"); return !r.move("yellow", "cot").ok; })());

// Wiring into the 3D call and the second ambulance view.
const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const call3d = readFileSync(join(root, "src", "sim3d", "game", "call3d.js"), "utf8");
const view = readFileSync(join(root, "src", "sim3d", "people", "policeView.js"), "utf8");
ok("the call builds the pileup patient rules and draws a second ambulance", /createPileupPatients/.test(call3d) && /kind: "ambulance"/.test(call3d) && /pileupView\?\.depart\(\)/.test(call3d));
ok("both other patients can be treated, read, moved and loaded from the ring", /Treat \$\{who\.name\}/.test(call3d)
  && /Take \$\{who\.name\}'s vitals/.test(call3d) && /onto a backboard/.test(call3d) && /onto a cot/.test(call3d)
  && /Load \$\{who\.name\} into the second ambulance/.test(call3d));
ok("treatment switches the engine active patient and keeps their notes", /setActivePatient\(patientRt\.state, id\)/.test(call3d) && /pileup\.note\(who\.id, heard\.say\)/.test(call3d));
ok("the second ambulance view can drive away with them", /depart\(\)/.test(view) && /gone/.test(view));
ok("no em dashes in the new player-facing pileup text", !/[A-Z][^"\n]*\u2014/.test(call3d.split("\n").filter((l) => /pileup|second ambulance|backboard|vitals/.test(l)).join("\n")));

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
