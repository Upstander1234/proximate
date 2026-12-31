// verifyMciBoard.mjs: the pure mass casualty resource board, objectives and after-action report.
// Pure node: no browser, no engine.
//   node src/scripts/verifyMciBoard.mjs
import { resourceBoard, boardLines } from "../mci/board.js";
import { evaluateObjectives, priorityViolations, DEFAULT_TARGETS } from "../mci/objectives.js";
import { afterActionReport } from "../mci/afterAction.js";

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };
const noDash = (s) => !/[\u2013\u2014]/.test(String(s));

// ================= 3. Pure boards, objectives and after-action =================
{
  const hospitals = [{ id: "h1", name: "One", capabilities: ["trauma"] }, { id: "h2", name: "Two", capabilities: [] },
    { id: "psych", name: "Psych", capabilities: ["psychiatric"], designations: { psychiatric: true } }];
  const board = resourceBoard({
    incidentId: "NW-0001", now: 500,
    casualty: { byId: {
      a: { id: "a", incident: "NW-0001", tag: "immediate", taggedAt: 100, placement: "collection", triageHistory: [{ from: null, to: "immediate", at: 100 }, { from: "delayed", to: "immediate", at: 200 }] },
      b: { id: "b", incident: "NW-0001", tag: "minor", taggedAt: 120, placement: "scene", unit: null },
      c: { id: "c", incident: "NW-0002", tag: "immediate", taggedAt: 50 },
    } },
    mci: { byIncident: { "NW-0001": { id: "NW-0001", declaredAt: 90, command: "single", agencies: [], roles: {}, areas: { collection: { x: 1, y: 2, label: "Lot", at: 110 }, treatment: null, transport: null, staging: null }, missing: {}, reunions: {} } } },
    hospitals,
  });
  check("the board counts only this incident's casualties by tag", board.counts.total === 2 && board.counts.byTag.immediate === 1 && board.counts.byTag.minor === 1 && board.counts.untriaged === 0);
  check("the board counts where casualties are", board.counts.byLocation.collection === 1 && board.counts.byLocation.scene === 1);
  check("a retag is counted from the tag history", board.rows.find((r) => r.id === "a").retags === 1 && board.rows.find((r) => r.id === "b").retags === 0);
  check("the board never carries the truth behind a call", !JSON.stringify(board).includes('"scen"') && !JSON.stringify(board).includes('"truth"'));
  const obj = Object.fromEntries(board.objectives.map((o) => [o.id, o]));
  check("collection point set, triage done, spread not applicable with two casualties",
    obj.collection.status === "met" && obj.triage.status === "met" && obj.spread.status === "na" && obj.priority.status === "open" && obj.accounted.status === "open");
  check("board text lines are clean and name the next casualty", boardLines(board).every(noDash) && boardLines(board).some((l) => l.includes("Next to load: a")));

  // A live time limit on the collection point [G].
  const late = resourceBoard({
    incidentId: "X", now: DEFAULT_TARGETS.collectionS + 200,
    casualty: { byId: {} }, mci: { byIncident: { X: { id: "X", declaredAt: 100, command: "single", agencies: [], roles: {}, areas: { collection: null, treatment: null, transport: null, staging: null }, missing: {}, reunions: {} } } },
    hospitals,
  });
  check("a collection point not set within its time limit is missed", late.objectives.find((o) => o.id === "collection").status === "missed");
  const early = evaluateObjectives({ now: 300, patients: [], plan: { declaredAt: 100, areas: {} }, hospitals });
  check("the same objective is still open before the limit", early.find((o) => o.id === "collection").status === "open");

  // Loading out of order is caught and described.
  const bad = priorityViolations([
    { id: "minor1", tag: "minor", aboardAt: 10 }, { id: "imm1", tag: "immediate", aboardAt: 20 }, { id: "del1", tag: "delayed", aboardAt: 30 },
  ]);
  check("a minor casualty loaded before an immediate one is a violation", bad.violations.length === 2 && bad.violations[0].earlier === "minor1" && bad.violations[0].later === "imm1"
    && bad.loaded.map((c) => c.id).join() === "minor1,imm1,del1");
  const badObj = evaluateObjectives({ now: 100, patients: [{ id: "minor1", incident: "X", tag: "minor", aboardAt: 10 }, { id: "imm1", incident: "X", tag: "immediate", aboardAt: 20 }],
    plan: { declaredAt: 0, areas: {}, roles: {}, command: "single" }, hospitals }).find((o) => o.id === "priority");
  check("the priority objective reads missed and names the pair", badObj.status === "missed" && /minor1 \(Minor\) before imm1 \(Immediate\)/.test(badObj.detail), badObj.detail);

  // An untagged casualty loaded is also out of order, and accounted stays missed at demob.
  const half = evaluateObjectives({ now: 500, patients: [
    { id: "u1", incident: "X", tag: null, unit: "medic1", aboardAt: 10 }, { id: "x1", incident: "X", tag: "expectant" },
  ], plan: { declaredAt: 0, areas: {}, roles: {}, command: "single", demobilizedAt: 400 }, hospitals });
  const halfObj = Object.fromEntries(half.map((o) => [o.id, o]));
  check("loaded untagged casualty breaks triage order; untagged casualty is not accounted for at demob",
    halfObj.priority.status === "missed" && /u1 was loaded before being tagged/.test(halfObj.priority.detail) && halfObj.triage.status === "missed" && halfObj.accounted.status === "missed" && halfObj.command.status === "missed");

  // Report text from a plain slice.
  const report = afterActionReport({
    incidentId: "X", now: 1000, startHour: 8, casualty: { byId: {
      a: { id: "a", incident: "X", label: "Driver", tag: "immediate", taggedAt: 10, unit: "medic1", aboardAt: 100, boundAt: 100, deliveredAt: 700, hospital: "h1", delivered: true,
        triageHistory: [{ from: null, to: "immediate", at: 10 }] },
      b: { id: "b", incident: "X", label: "Passenger", tag: "immediate", taggedAt: 60, triageHistory: [{ from: null, to: "delayed", at: 15 }, { from: "delayed", to: "immediate", at: 60 }] },
    } },
    mci: { byIncident: { X: { id: "X", declaredAt: 0, command: "single", agencies: [], roles: { incidentCommander: { unit: "medic1", name: "Medic 1", agency: "ems" } }, areas: { collection: { x: 0, y: 0, label: "Lot", at: 30 }, treatment: null, transport: null, staging: null }, missing: {}, reunions: {}, demobilizedAt: 900 } } },
    units: [], hospitals: [{ id: "h1", name: "General" }],
  });
  check("after-action report names the incident, times, counts and retag",
    report.lines[0] === "After-action report: incident X" && report.lines[1].startsWith("Declared: 08:00:00.") && report.lines[1].includes("Demobilized: 08:15:00")
    && report.lines[2] === "Casualties: 2. Tagged: 2 (Immediate 2, Delayed 0, Minor 0, Expectant 0). Not tagged: 0."
    && report.lines[3] === "Retagged: b from Delayed to Immediate at 08:01:00.", report.lines.slice(0, 4).join(" | "));
  check("after-action report lists the load, the hospital and the objectives", report.text.includes("1. a (Driver), Immediate, loaded 08:01:40 on medic1 to General, delivered 08:11:40.")
    && report.text.includes("Hospitals: General 1 (0 inbound, 1 delivered).") && report.text.includes("[Met] Set a casualty collection point")
    && report.text.includes("[Missed] Account for every casualty: 1 of 2 not accounted for.") && report.text.includes("[Missed] Set up command") && report.objectives.every((o) => o.status !== "open"));
  check("after-action report text carries no long dashes", noDash(report.text));
}

console.log(`${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
