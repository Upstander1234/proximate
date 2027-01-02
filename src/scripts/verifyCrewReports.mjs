// verifyCrewReports.mjs: separate short reports for a vehicle bump, lost or broken equipment and a
// complaint (src/sim3d/call/crewReports.js), filed apart from the patient care report and shown in
// the crew review (W333).
//   node src/scripts/verifyCrewReports.mjs
import { readFileSync } from "node:fs";
import {
  CREW_REPORT_KINDS, CREW_REPORT_TITLES, crewReportForm, blankCrewReport, crewReportFields,
  validateCrewReport, buildCrewReport, crewReportReviewLines, crewReportsText,
} from "../sim3d/call/crewReports.js";

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };
const src = (p) => readFileSync(new URL("../" + p.replace(/^src\//, ""), import.meta.url), "utf8");

check("there are three separate report kinds", CREW_REPORT_KINDS.join(",") === "bump,equipment,complaint");
check("each report kind has its own title and short form", CREW_REPORT_TITLES.bump === "Vehicle bump report"
  && CREW_REPORT_TITLES.equipment === "Lost or broken equipment report" && CREW_REPORT_TITLES.complaint === "Complaint"
  && CREW_REPORT_KINDS.every((k) => crewReportForm(k)?.fields?.length >= 4 && crewReportForm(k).fields.length <= 6));
check("each blank form starts empty with its own fields",
  CREW_REPORT_KINDS.every((k) => { const b = blankCrewReport(k); return Object.keys(b).length === crewReportForm(k).fields.length && Object.values(b).every((v) => v === ""); }));
check("the field list feeds the existing report screen field builder",
  CREW_REPORT_KINDS.every((k) => crewReportFields(k, blankCrewReport(k)).every((f) => f.id && f.label && f.value === "" && ["text", "area"].includes(f.type))));
check("the three forms ask for different things", crewReportForm("bump").fields.some((f) => f.id === "what" && /vehicle hit/i.test(f.label))
  && crewReportForm("equipment").fields.some((f) => f.id === "what" && /lost or broken/i.test(f.label))
  && crewReportForm("complaint").fields.some((f) => f.id === "about") && crewReportForm("complaint").fields.some((f) => f.id === "what"));

// ---- filling and filing ----------------------------------------------------------------------
{
  const blankCheck = validateCrewReport("bump", {});
  check("an empty report lists what is still needed", !blankCheck.ok && blankCheck.missing.length >= 4
    && /Still needed/.test(blankCheck.why) && validateCrewReport("nope", {})?.ok === false);
  const bump = { when: "14:20", where: "Maple Street driveway", what: "a parked hatchback", damage: "scuffed bumper", witness: "Sam", signature: "A. Morgan" };
  const okBump = validateCrewReport("bump", bump);
  check("a filled bump report passes validation", okBump.ok && okBump.missing.length === 0);
  const built = buildCrewReport("bump", bump, { id: "cr-1-bump", at: 1200, callTitle: "Chest pain", crew: ["you", "Sam"] });
  check("a filed bump report keeps its own kind, fields and summary", built.ok && built.report.kind === "bump"
    && built.report.id === "cr-1-bump" && built.report.at === 1200 && built.report.fields.what === "a parked hatchback"
    && /Vehicle bump: a parked hatchback at Maple Street driveway\./.test(built.report.summary));
  check("the report says it is filed separately from the patient care report",
    built.report.lines.some((l) => /Filed separately from the patient care report/.test(l))
    && built.report.text.includes("Signed: A. Morgan") && built.report.text.includes("Chest pain"));
  check("an unfiled report is refused with its missing labels", !buildCrewReport("bump", { ...bump, signature: "  " }).ok);
  const equipment = buildCrewReport("equipment", { when: "11:05", what: "the 12-lead cable", how: "the cot rolled over it", signature: "A. Morgan" });
  check("the equipment report is its own separate form", equipment.ok && equipment.report.kind === "equipment"
    && /Lost or broken equipment: the 12-lead cable/.test(equipment.report.summary));
  const complaint = buildCrewReport("complaint", { when: "15:40", about: "the receiving nurse", what: "shouted at the crew", signature: "A. Morgan" });
  check("the complaint is its own separate form", complaint.ok && complaint.report.kind === "complaint"
    && /Complaint about the receiving nurse: shouted at the crew\./.test(complaint.report.summary));
  check("review lines and text keep each report named and separate", crewReportReviewLines([built.report, equipment.report]).length === 4
    && crewReportsText([built.report, complaint.report]).includes("Vehicle bump report") && crewReportsText([built.report, complaint.report]).includes("Complaint\n"));
}

// ---- wiring: report screen style, filed apart, visible in the crew review --------------------
{
  const ui = src("src/sim3d/call/transportUi.js");
  const call = src("src/sim3d/game/call3d.js");
  const panel = src("src/sim3d/shift/shiftPanel.js");
  const review = src("src/sim3d/call/review.js");
  check("the report UI opens each kind with the existing form field builder",
    /createFormFields\(\[\s*\.\.\.crewReportFields\(kind, crewReportDraft\)/.test(ui) && /function openCrewReport\(kind\)/.test(ui)
    && /show\("crewReport", def\.title/.test(ui));
  check("filing keeps the reports in their own list and apart from the chart",
    /let crewReports = \[\]/.test(ui) && /crewReports\.push\(report\)/.test(ui) && /get crewReports\(\) \{ return crewReports\.slice\(\); \}/.test(ui)
    && /get chart\(\)/.test(ui) && !/chart = report/.test(ui) && /events\.push\(\{ t: now\(\), kind: "crewReport"/.test(ui));
  check("the crew review shows the separate reports, not the patient care report narrative only",
    /Crew reports \(filed separately from the patient care report\)/.test(ui) && /crewReportsText\(crewReports\)/.test(ui)
    && /case "crewReport"/.test(review));
  check("the ring offers the three reports on your own equipment ring",
    /crew_reports/.test(call) && /CREW_REPORT_KINDS\.map/.test(call) && /transportUi\.openCrewReport\(k\)/.test(call));
  check("the call result carries the crew reports into the shift and crew review",
    /crewReports: transportUi\?\.crewReports \?\? \[\]/.test(call) && /result\.crewReports\?\.length/.test(panel)
    && /crewReportReviewLines\(result\.crewReports\)/.test(panel) && /allCrew/.test(panel));
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
