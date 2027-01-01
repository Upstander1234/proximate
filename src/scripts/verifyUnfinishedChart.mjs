// verifyUnfinishedChart.mjs: an unfinished patient care report follows the player to the next call
// (W334). Draft storage and editing are pure, then audited with the real chart and field rules.
//   node src/scripts/verifyUnfinishedChart.mjs
import { readFileSync } from "node:fs";
import { CHART_DRAFT_KEY, makeChartDraft, saveDraft, loadDrafts, dropDraft, latestDraft, draftNotice, newDraftId } from "../sim3d/call/unfinishedChart.js";
import { reviewCareReport, reviewLines } from "../sim3d/call/careReport.js";
import { reviewFields, withFields, blankFields } from "../sim3d/call/reportFields.js";

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${ok ? "" : "  " + info}`); };
const noDash = (s) => !/[\u2013\u2014]/.test(String(s ?? ""));
const mem = new Map();
const storage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => { mem.set(k, String(v)); }, removeItem: (k) => { mem.delete(k); } };

const record = { observed: { HR: { value: 88, at: 60 } }, treatments: [], findings: [], age: 54, sex: "woman", complaint: "chest pain", hospital: "Northwood General" };
const truth = { contact: 60, partner: "Sam", transported: true, startHour: 10 };
const d1 = makeChartDraft({ id: "chart-a", savedAt: 1000, scen: "chestPain", title: "Maria Lopez", narrative: "54 year old woman with chest pain. HR 88. Taken to Northwood General.",
  fields: { contact: "10:01", crew: "Sam", signature: "Sam", received: true }, record, cad: { times: { dispatched: 0 } }, startHour: 10, transported: true, truth });
check("a draft carries the typed narrative, fields and record", d1.narrative.includes("chest pain") && d1.fields.crew === "Sam" && d1.record.observed.HR.value === 88 && d1.truth.contact === 60);
check("a new draft gets its own id", !!newDraftId(5) && newDraftId(5).startsWith("chart-5-") && newDraftId(5) !== newDraftId(5));
check("saving and loading keeps the draft", saveDraft(storage, d1) && loadDrafts(storage).length === 1 && loadDrafts(storage)[0].narrative === d1.narrative);
const edited = { ...loadDrafts(storage)[0], narrative: d1.narrative + " Allergy: none.", savedAt: 2000 };
check("editing the same draft replaces it and keeps the new text", saveDraft(storage, edited) && loadDrafts(storage).length === 1 && loadDrafts(storage)[0].narrative.includes("Allergy: none."));
const d2 = makeChartDraft({ id: "chart-b", savedAt: 3000, scen: "od", title: "Daniel Reyes", narrative: "Found unresponsive.", fields: blankFields(), record: { ...record, age: 32 }, transported: false });
saveDraft(storage, d2);
check("a second unfinished chart is kept beside the first", loadDrafts(storage).length === 2 && latestDraft(storage).id === "chart-b");
check("the notice is plain, names the newest chart and says it is open", /A chart from Daniel Reyes is still open\./.test(draftNotice(loadDrafts(storage))) && /One other chart is also open\./.test(draftNotice(loadDrafts(storage))) && noDash(draftNotice(loadDrafts(storage))));
check("the single-chart notice is plain", draftNotice([d1]) === "A chart from Maria Lopez is still open." && noDash(draftNotice([d1])));
dropDraft(storage, "chart-b");
check("a finished chart is no longer open", loadDrafts(storage).length === 1 && loadDrafts(storage)[0].id === "chart-a");
dropDraft(storage, "chart-a");
check("finishing the last chart clears the saved key", loadDrafts(storage).length === 0 && !mem.has(CHART_DRAFT_KEY));

const read = reviewCareReport(d1.narrative, d1.record);
const faults = reviewFields(d1.fields, d1.truth);
const audit = withFields(read, faults);
check("the saved draft still audits as a complete chart and complete fields", read.filed && !read.missing.some((m) => m.what === "age" || m.what === "sex" || m.what === "complaint" || m.what === "HR")
  && faults.missing.length === 0 && faults.wrong.length === 0 && reviewLines(audit).length >= 1, JSON.stringify(audit));
const partial = makeChartDraft({ ...d1, id: "chart-c", narrative: "54-year-old woman" });
const partialAudit = reviewCareReport(partial.narrative, partial.record);
check("an unfinished narrative is preserved while the audit still reports what is missing", partial.narrative === "54-year-old woman"
  && partialAudit.missing.some((m) => m.what === "complaint") && partialAudit.missing.some((m) => m.what === "HR"));

const callSrc = readFileSync(new URL("../sim3d/game/call3d.js", import.meta.url), "utf8");
const transportSrc = readFileSync(new URL("../sim3d/call/transportUi.js", import.meta.url), "utf8");
const panelSrc = readFileSync(new URL("../sim3d/shift/shiftPanel.js", import.meta.url), "utf8");
const editorSrc = readFileSync(new URL("../sim3d/call/chartDraftEditor.js", import.meta.url), "utf8");
check("the report panel saves every change and drops a finished chart", /saveDraft\(draftStore, chartDraft\)/.test(transportSrc)
  && /dropDraft\(draftStore, chartDraft\.id\)/.test(transportSrc) && /entry\.addEventListener\("input", \(\) => syncChartDraft\(\)\)/.test(transportSrc)
  && /form\.node\.addEventListener\("input", \(\) => syncChartDraft\(\)\)/.test(transportSrc));
check("the report panel lets the player leave a chart open and finish an older one there", /which === "chart" \? "Leave it open" : "Close"/.test(transportSrc)
  && /screen === "chart"/.test(transportSrc) && /Finish the open chart/.test(transportSrc) && /openChartDraftEditor/.test(transportSrc));
check("the next call start shows the open-chart notice", /loadDrafts\(\)/.test(callSrc) && /sceneUi\.note\(draftNotice\(openCharts\)\)/.test(callSrc));
check("the between-call screen offers the open chart and refreshes after filing", /loadDrafts\(\)/.test(panelSrc) && /Finish the open chart/.test(panelSrc)
  && /openChartDraftEditor\(\{ draft: left\[0\], mount, onClose: refresh \}\)/.test(panelSrc));
check("the draft editor saves as typed and drops the draft on filing", /saveDraft\(storage, current\)/.test(editorSrc)
  && /dropDraft\(storage, current\.id\)/.test(editorSrc) && /reviewCareReport\(current\.narrative, current\.record/.test(editorSrc));

console.log(`verifyUnfinishedChart: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
