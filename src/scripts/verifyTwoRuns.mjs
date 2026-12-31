// verifyTwoRuns.mjs: comparing two runs of the same case in the call review (W386). The earlier
// run summary is stored locally in browser storage, with no server, and the compare view shows the
// grade, key times and main steps side by side with differences marked.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { compareRuns, latestRun, loadRuns, runSummary, saveRun, RUN_HISTORY_KEY } from "../sim3d/call/runHistory.js";
import { REVIEW_STYLES } from "../sim3d/call/review.js";

let pass = 0, fail = 0;
const ok = (name, cond, info = "") => { cond ? pass++ : fail++; console.log(`${cond ? "PASS" : "FAIL"} ${name}${info ? "  " + info : ""}`); };

const earlierRaw = runSummary({
  scen: "od", title: "Overdose", at: 300, grade: "C", overall: 68,
  keyTimes: [
    { id: "firstBreath", name: "First breath", time: 40, target: 45, met: true },
    { id: "sceneTime", name: "Scene time", time: 210, target: 180, met: false },
  ],
  moments: [
    { t: 10, text: "You put on the pulse oximeter." },
    { t: 20, text: "You gave naloxone." },
    { t: 50, text: "You bagged the patient." },
  ],
});
const currentRaw = runSummary({
  scen: "od", title: "Overdose", at: 500, grade: "B", overall: 84,
  keyTimes: [
    { id: "firstBreath", name: "First breath", time: 50, target: 45, met: false },
    { id: "sceneTime", name: "Scene time", time: 150, target: 180, met: true },
    { id: "twelveLead", name: "12-lead taken", time: 120, target: 240, met: true },
  ],
  moments: [
    { t: 10, text: "You put on the pulse oximeter." },
    { t: 25, text: "You gave naloxone." },
    { t: 70, text: "You gave a second dose of naloxone." },
  ],
});
ok("a run summary is plain JSON with grade, key times and main steps",
  JSON.parse(JSON.stringify(currentRaw)).grade === "B" && currentRaw.keyTimes.length === 3 && currentRaw.steps.length === 3);
ok("a summary keeps no clinical data and no server identifiers", !/vitals|patient|token|fetch/i.test(JSON.stringify(currentRaw)));

const cmp = compareRuns(currentRaw, earlierRaw);
ok("the comparison has both runs and marks the grade change", cmp.hasEarlier && cmp.grade.changed
  && cmp.grade.current === "B" && cmp.grade.earlier === "C" && cmp.grade.currentOverall === 84 && cmp.grade.earlierOverall === 68);
const breath = cmp.keyTimes.find((r) => r.id === "firstBreath");
const scene = cmp.keyTimes.find((r) => r.id === "sceneTime");
const lead = cmp.keyTimes.find((r) => r.id === "twelveLead");
ok("key times compare time and met status row by row", breath.status === "different" && scene.status === "different"
  && lead.status === "onlyCurrent" && breath.current.time === 50 && breath.earlier.time === 40);
const stepStatus = (text) => cmp.steps.find((r) => (r.current?.text ?? r.earlier?.text) === text)?.status;
ok("main steps align common steps and mark only/moved ones",
  stepStatus("You put on the pulse oximeter.") === "same"
  && stepStatus("You gave naloxone.") === "different"
  && stepStatus("You bagged the patient.") === "onlyEarlier"
  && stepStatus("You gave a second dose of naloxone.") === "onlyCurrent");
ok("the comparison reports how many rows differ", cmp.differences >= 6, String(cmp.differences));
const noEarlier = compareRuns(currentRaw, null);
ok("with no earlier run it still shows the current run rows and says there is no earlier run",
  !noEarlier.hasEarlier && noEarlier.keyTimes.every((r) => r.status === "onlyCurrent") && noEarlier.steps.length === 3);

// Local offline storage, no server.
const memory = new Map();
const storage = { getItem: (k) => memory.get(k) ?? null, setItem: (k, v) => memory.set(k, v) };
ok("history starts empty", loadRuns(storage).length === 0 && latestRun(storage, "od") === null);
ok("saving the earlier run stores it under the local key", saveRun(storage, earlierRaw) && memory.has(RUN_HISTORY_KEY));
ok("the latest earlier run of the same case is found", latestRun(storage, "od")?.grade === "C"
  && latestRun(storage, "asthma") === null);
saveRun(storage, currentRaw);
saveRun(storage, runSummary({ scen: "asthma", title: "Asthma", at: 100, grade: "A", keyTimes: [], moments: [] }));
ok("runs are kept per case, newest first for the next run",
  latestRun(storage, "od")?.grade === "B" && latestRun(storage, "asthma")?.grade === "A" && loadRuns(storage).length === 3);
ok("a corrupt or non-array save is ignored without throwing",
  loadRuns({ getItem: () => "{not json", setItem: () => {} }).length === 0
  && loadRuns({ getItem: () => "{}", setItem: () => {} }).length === 0);
ok("a blocked storage write fails quietly", saveRun({ getItem: () => null, setItem: () => { throw new Error("blocked"); } }, currentRaw) === false);

// The call review extends its existing tabs with Compare, and the call supplies the grade.
const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const read = (p) => readFileSync(join(root, p), "utf8");
const ui = read("src/sim3d/call/transportUi.js");
const call3d = read("src/sim3d/game/call3d.js");
const settings = read("src/sim3d/ui/settings.js");
ok("Compare is a review style alongside Debrief, Replay and Story",
  REVIEW_STYLES.includes("compare") && /STYLE_NAMES = \{[^}]*compare: "Compare"/.test(ui)
  && /callReview: \{[^}]*"compare"/.test(settings));
ok("the review loads the latest earlier run, saves the current one locally, and compares them",
  /latestRun\(runStore, current\.scen\)/.test(ui) && /saveRun\(runStore, current\)/.test(ui)
  && /compareRuns\(current, earlier\)/.test(ui));
ok("the compare screen sets the two runs side by side in two columns",
  /function renderCompare\(\)/.test(ui) && /grid-template-columns:minmax\(0,1fr\) minmax\(0,1fr\)/.test(ui)
  && /dataset\.reviewCompare/.test(ui) && /This run/.test(ui) && /Earlier run/.test(ui));
ok("grade, key times and main steps all appear in the compare view",
  /compareGrade/.test(ui) && /compareTime/.test(ui) && /compareStep/.test(ui)
  && /"Key times"/.test(ui) && /"Main steps"/.test(ui) && /"Grade"/.test(ui));
ok("the compare view highlights differing rows", /changed \? INK\.amber/.test(ui) && /Highlighted rows differ/.test(ui));
ok("the call passes its own grade to the review", /getGrade: \(\) => \{ const r = callResult\(\); return r \? rateCall\(r\) : null; \}/.test(call3d)
  && /getGrade = \(\) => null/.test(ui));
ok("no server call or temporary network path is used for run history", !/fetch\(|XMLHttpRequest|WebSocket|https?:\/\//.test(read("src/sim3d/call/runHistory.js")));

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
