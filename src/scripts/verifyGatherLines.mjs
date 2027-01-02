// verifyGatherLines.mjs: gathering the wires, oxygen tubing and lines before a patient move so
// nothing snags (call/gatherLines.js), and its call wiring. No physiology.
// node src/scripts/verifyGatherLines.mjs
import { readFileSync } from "node:fs";
import { createGatherLines, linesOnPatient, moveFactorFor, SNARE_SLOW, SNARE_STOP } from "../sim3d/call/gatherLines.js";

let pass = 0, fail = 0;
const check = (name, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${name}${info ? "  " + info : ""}`); };
const read = (rel) => readFileSync(new URL(rel, import.meta.url), "utf8");

// ---- the list of lines on the patient ------------------------------------------------------------
{
  const none = linesOnPatient({});
  check("no oxygen, access, leads or fluid is no lines", none.length === 0);
  const some = linesOnPatient({ oxygen: true, iv: 1, io: 1, monitor: 2, fluid: true });
  check("each existing line is listed once with its own kind and a label",
    some.map((l) => l.kind).join() === "oxygen,iv,io,monitor,monitor,fluid"
    && some.every((l) => l.id && l.label) && new Set(some.map((l) => l.id)).size === some.length);
  check("oxygen tubing is labelled in plain words", some[0].label === "oxygen tubing");
  check("lines that are not on the patient are absent", linesOnPatient({ oxygen: false, iv: 0, io: 0, monitor: 0, fluid: false }).length === 0);
}

// ---- the snag rule -------------------------------------------------------------------------------
check("oxygen tubing catches and stops the move while snagged", moveFactorFor("oxygen", true) === 0 && SNARE_STOP.includes("oxygen"));
check("an IV line, IO line, lead or fluid line slows the move while snagged", ["iv", "io", "monitor", "fluid"].every((k) => moveFactorFor(k, true) === SNARE_SLOW && SNARE_SLOW > 0 && SNARE_SLOW < 1));
check("no snag is full speed for every kind", ["oxygen", "iv", "io", "monitor", "fluid"].every((k) => moveFactorFor(k, false) === 1));

// ---- the stateful rule ---------------------------------------------------------------------------
{
  const notes = [], records = [];
  let t = 3;
  const gl = createGatherLines({ now: () => t, note: (x) => notes.push(x), record: (k, x) => records.push({ t, kind: k, ...x }) });
  check("gathering with no lines on the patient is refused", gl.gather([]).ok === false && gl.gather().ok === false);
  const lines = linesOnPatient({ oxygen: true, iv: 1, monitor: 1 });
  gl.sync(lines);
  // Clean move only when nothing is on the patient: the reply names the first snag.
  const m0 = gl.beginMove();
  check("a move with ungathered oxygen tubing stops on the tubing", !m0.clean && m0.stop && m0.factor === 0
    && m0.snag.kind === "oxygen" && records.some((r) => r.action === "snag" && r.stop === true));
  check("while snagged the cot pace factor is zero", gl.moveFactor() === 0 && gl.snag.kind === "oxygen");
  checks: {
    const g = gl.gather();
    check("gathering takes every line present at once", g.ok && g.items.length === 3 && gl.present.every((l) => l.gathered));
    check("gathering again is refused when all are already gathered", gl.gather().ok === false);
    check("after gathering, the move goes clean", gl.beginMove().clean === true && gl.moveFactor() === 1 && gl.snag === null);
  }
  // A new line placed after gathering is not gathered, so the next move snags on it.
  const iv2 = { id: "iv:1", kind: "iv", label: "IV line" };
  gl.sync([...lines, iv2]);
  const m1 = gl.beginMove();
  check("a line added after gathering snags the next move and slows it", !m1.clean && !m1.stop && m1.factor === SNARE_SLOW
    && m1.snag.id === "iv:1" && gl.moveFactor() === SNARE_SLOW);
  const free = gl.freeSnag();
  check("freeing the snag clears it and sets the move back to full speed", free.ok && gl.snag === null && gl.moveFactor() === 1
    && gl.beginMove().clean === true && records.some((r) => r.action === "free" && r.line === "iv:1"));
  check("freeing with no snag is refused", gl.freeSnag().ok === false);
  // A second move with the same ungathered line does not record the snag twice.
  const before = records.filter((r) => r.action === "snag").length;
  gl.sync([...lines, { id: "io:0", kind: "io", label: "IO line" }]);
  gl.beginMove();
  check("the snag is noted and recorded once for a line", records.filter((r) => r.action === "snag").length === before + 1 && notes.some((n) => /snags and drags/.test(n)));
  check("no note has an em dash", !notes.some((n) => String(n).includes("\u2014")));
}
{
  // A move with no lines on the patient is always clean.
  const gl = createGatherLines();
  gl.sync([]);
  check("a move with no lines on the patient goes clean", gl.beginMove().clean === true && gl.moveFactor() === 1);
}

// ---- wiring --------------------------------------------------------------------------------------
{
  const callSrc = read("../sim3d/game/call3d.js");
  check("the call creates the gather-lines rule and reads the existing lines on the patient",
    callSrc.includes("createGatherLines") && callSrc.includes("linesOnPatient") && callSrc.includes("function patientLines()")
    && callSrc.includes("oxygen?.onFace") && callSrc.includes("accessTypes") && callSrc.includes("isAttached(") && callSrc.includes("fluids?.state?.attached"));
  check("the ring offers gathering before a move and freeing a snag",
    callSrc.includes("Gather the lines before moving") && callSrc.includes("Free the snagged line")
    && callSrc.includes("lineGather.gather(lines)") && callSrc.includes("lineGather.freeSnag()"));
  check("a move checks the lines and the cot pace reads the snag factor",
    callSrc.includes("moveBlockedByLines()") && callSrc.includes("lineGather.moveFactor()") && callSrc.includes("basePace.mps * lineFactor"));
  check("the call review prints the gather-lines record", /case "gatherLines":/.test(read("../sim3d/call/review.js")));
  // No physiology modules are imported by the pure rule.
  const src = read("../sim3d/call/gatherLines.js");
  check("the pure rule imports nothing at all, so nothing from the physiology engine", !/^\s*import\b/m.test(src));
}

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
