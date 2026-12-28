// verifyShiftScore.mjs: the end-of-shift score (Medical Education Mode in 3D) and the Zero-To-Hero QA
// review (src/sim3d/shift/shiftScore.js). Pure: no browser.
//   node src/scripts/verifyShiftScore.mjs
import { rateCall, shiftScore, shiftScoreLines, qaReview, gradeOf, CHART_WEIGHT, RADIO_WEIGHT, UNWASHED_COST, UNREPORTED_COST } from "../sim3d/shift/shiftScore.js";
import { JOBS } from "../campaign/life.js";

let pass = 0, fail = 0;
const ok = (cond, msg) => { if (cond) pass++; else { fail++; console.log("FAIL", msg); } };

const stable = { hr: 88, sbp: 128, spo2: 97, rr: 16, rhythm: "sinus" };
const call = (o = {}) => ({ scen: "od", title: "Maria Lopez", complaint: "found unresponsive", kind: "ems", impression: "opioid", correct: true,
  died: false, vitals: stable, measured: ["pr", "bp", "spo2"], handoff: true, findings: 4, treatments: ["naloxone"],
  // A complete call now includes the patch to the receiving hospital, graded against a reference for
  // that call (call/radioGrade.js). A call that transported and never called ahead is not complete.
  // And the chart, audited against the record (call/careReport.js). A call whose chart does not
  // match what happened is not complete either, however well the call itself was run.
  radio: { score: 100, via: "typed" }, chart: { score: 100 }, ...o });

// A call's rating.
const best = rateCall(call());
ok(best.stab === 100 && best.practice === 100 && best.grade === "A" && best.gaps.length === 0, `a complete call with a stable patient is an A (${best.overall})`);
const died = rateCall(call({ died: true, vitals: { ...stable, hr: 0, rhythm: "asystole" } }));
ok(died.stab === 6 && died.grade === "F" && /died/.test(died.line), "a death is an F, and the line says why");
const noLook = rateCall(call({ measured: [], findings: 0 }));
ok(noLook.practice < best.practice && noLook.gaps.includes("pulse not measured") && noLook.gaps.includes("little assessment on the record"), "not looking costs care points and is named");
ok(rateCall(call({ measured: [] })).stab === best.stab, "not measuring cannot hide a patient's state: stability reads the true vitals");
const lowSat = rateCall(call({ vitals: { ...stable, spo2: 84 } }));
ok(lowSat.stab < 100 && lowSat.outOfRange.includes("oxygen saturation"), "a patient handed over hypoxic loses stability points");
const noProbe = call({ vitals: { ...stable, spo2: 84 }, measured: ["pr", "bp"] });
ok(rateCall(noProbe).stab === lowSat.stab && !rateCall(noProbe).outOfRange.includes("oxygen saturation"), "no oximeter: the saturation still counts but is not named");
const noProbeText = qaReview([noProbe], { id: "ems911", uniform: "ems911" }).paragraphs.join(" ");
ok(!/out of a safe range/.test(noProbeText) && !/handed over stable/.test(noProbeText), "no oximeter: the review neither reports the saturation nor calls the patient stable");
const arrested = rateCall(call({ vitals: { ...stable, hr: 0, rhythm: "VF" } }));
ok(arrested.stab <= 40, "a patient in arrest is never rated stable");
ok(rateCall(call({ impression: null, correct: false })).gaps[0] === "no impression declared", "no impression is the first gap");
ok(rateCall(call({ correct: true, findings: 1 })).practice < rateCall(call({ findings: 2 })).practice, "a right guess with little assessment is marked down");
const patrol = rateCall(call({ kind: "patrol", handoff: false }));
ok(!patrol.gaps.includes("no handoff report"), "a PATROL call hands over at the curb: no report is asked for");
ok(rateCall(call({ handoff: false })).gaps.includes("no handoff report"), "an ambulance call without a report is marked");
ok(gradeOf(90) === "A" && gradeOf(89) === "B" && gradeOf(59) === "F", "grade bands");

// The radio patch to the hospital.
ok(rateCall(call({ radio: null })).gaps.includes("no radio report to the hospital"), "transporting without calling ahead is marked");
ok(rateCall(call({ radio: null })).practice < best.practice, "and it costs care points");
const thin = rateCall(call({ radio: { score: 40, via: "typed" } }));
ok(thin.practice < best.practice && thin.gaps.includes("the radio report left the hospital short"), "a thin patch scores lower and is named");
ok(rateCall(call({ radio: { score: 85, via: "speech" } })).practice > thin.practice, "a better patch scores higher, however it was given");
ok(patrol.radio === 100 && !patrol.gaps.includes("no radio report to the hospital"), "a PATROL call has nobody to patch: it is not asked for");
ok(best.radio === 100, "the rating carries the patch's own grade for the screen to show");

// The shift.
const sh = shiftScore([call(), call({ scen: "benignFaint", measured: ["pr"], findings: 1 }), call({ scen: "respArrest", died: true })]);
ok(sh.calls.length === 3 && sh.survived === 2 && sh.correct === 3, "the shift counts survivors and correct impressions");
ok(sh.best.scen === "od" && sh.worst.scen === "respArrest", "best and worst call");
ok(sh.overall === Math.round(sh.calls.reduce((a, c) => a + c.rating.overall, 0) / 3) && sh.grade === gradeOf(sh.overall), "the shift grade is the mean of its calls");
ok(sh.workOn.length && sh.workOn[0].count >= sh.workOn.at(-1).count, "what to work on, most common first");
const lines = shiftScoreLines(sh);
ok(lines[0].startsWith(`Shift grade ${sh.grade}`) && lines.some((l) => l.startsWith("Call 3, Maria Lopez")), "the score screen lists every call");
ok(lines.every((l) => !/\u2014/.test(l)), "no em dashes on the score screen");
const empty = shiftScore([]);
ok(empty.grade === null && shiftScoreLines(empty).length === 1, "a shift with no finished call says so");

// The Zero-To-Hero review: words from a person, no numbers.
// A job's own name may hold digits ("911 EMT"); the review's own words hold none.
const digits = (rv, job = {}) => rv.paragraphs.join(" ").replaceAll(job.name ?? "\u0000", "").match(/\d/);
for (const [id, job] of Object.entries(JOBS)) {
  const rv = qaReview([call(), call({ measured: ["pr"] })], { id, name: job.name, uniform: job.uniform });
  ok(rv.paragraphs.length >= 3 && !digits(rv, job) && !/\u2014/.test(rv.paragraphs.join(" ")), `${id}: a review in words (${rv.reviewer})`);
}
const clean = qaReview([call(), call({ scen: "benignFaint" })], { id: "ems911", name: "County 911 EMT", uniform: "ems911" });
ok(clean.reviewer === "the county QA coordinator" && /Nothing to correct|Clean charts/.test(clean.paragraphs.at(-1)), "a clean shift gets a short, plain sign-off");
const bad = qaReview([call({ died: true }), call({ impression: null, correct: false, measured: [], findings: 0, handoff: false })], { id: "ems911", uniform: "ems911" });
const text = bad.paragraphs.join(" ");
ok(/did not survive/.test(text) && /sit down and walk through/.test(text), "a death is raised as a conversation, not a score");
ok(/no field impression/.test(text) && /blood pressure/.test(text) && /no handoff report/.test(text) && /thin/.test(text), "each gap is named in plain words");
ok(/Find me before your next shift/.test(bad.paragraphs.at(-1)), "after a death the reviewer asks to meet");
ok(!digits(bad), "no numbers in a hard review either");
ok(qaReview([], {}).paragraphs.length === 1, "a shift with no closed call has nothing to review");
const again = qaReview([call(), call({ scen: "x" })], { id: "ift", uniform: "ift" });
ok(JSON.stringify(again) === JSON.stringify(qaReview([call(), call({ scen: "x" })], { id: "ift", uniform: "ift" })), "the same shift reads the same way twice");


// The chart's place in the score.
{
  const noChart = rateCall(call({ chart: null }));
  ok(noChart.practice === 100 - CHART_WEIGHT && noChart.gaps.includes("no patient care report filed"),
    `a call with no chart loses exactly the chart's weight (${noChart.practice})`);
  const badChart = rateCall(call({ chart: { score: 40 } }));
  ok(badChart.practice === 100 - Math.round(CHART_WEIGHT * 0.6)
    && badChart.gaps.includes("the chart does not match the record"),
    `a chart that does not match the record costs most of it (${badChart.practice})`);
  const okChart = rateCall(call({ chart: { score: 80 } }));
  ok(okChart.practice > badChart.practice && !okChart.gaps.some((g) => /chart/.test(g)),
    `a chart with a gap in it costs a little and is not called out (${okChart.practice})`);
  ok(rateCall(call({ kind: "patrol", chart: null, radio: null, handoff: false })).gaps
    .every((g) => !/chart/.test(g)), "a patrol call files no chart and is not marked down for it");
  ok(rateCall(call()).chart === 100 && noChart.chart === null,
    "the rating carries the chart's own score, as it carries the patch's");
  // The chart is worth less than the patch, which reaches a team about to receive this patient.
  ok(CHART_WEIGHT < RADIO_WEIGHT, `the chart is worth less than the patch (${CHART_WEIGHT} to ${RADIO_WEIGHT})`);
  // The axis still adds to exactly 100, which is what makes a part's weight mean anything.
  ok(rateCall(call()).practice === 100, "and the parts of the practice axis still add to 100");
}

// Scene safety. A needlestick in the flat (sim3d/call/scenePpe.js) reaches the score as its
// own thing, because until it did the score could not see that somebody got hurt on the scene.
// Gloves are not a barrier to a needle, so the smaller penalty is the smaller exposure a needle
// carries through a glove, not a reward for being protected.
{
  const clean = rateCall(call());
  const gloveStick = rateCall(call({ stuck: [{ what: "needlestick", gloved: true }] }));
  const bareStick = rateCall(call({ stuck: [{ what: "needlestick", gloved: false }] }));
  ok(gloveStick.practice < clean.practice, "a needlestick on scene costs the call");
  ok(bareStick.practice < gloveStick.practice, "and bare-handed costs more, because more comes through");
  ok(clean.stab === bareStick.stab, "but it is the crew who got hurt, so the patient reads the same either way");
  ok(bareStick.gaps.includes("a needlestick on scene, bare-handed"), "the debrief says so plainly");
  ok(gloveStick.gaps.includes("a needlestick on scene"), "and says it for a gloved stick too");
  ok(!clean.gaps.some((g) => /needlestick/.test(g)), "a call where nobody was stuck says nothing about needles");
  ok(rateCall(call({ stuck: [{ gloved: false }, { gloved: false }] })).practice < bareStick.practice,
    "two sticks cost more than one");

  const x = (what, washed, reported) => rateCall(call({ stuck: [{ what, gloved: true, washed, reported }] }));
  const done = x("needlestick", true, true), left = x("needlestick", false, false);
  ok(done.practice === gloveStick.practice && !done.gaps.some((g) => /washed|reported/.test(g)), "a stick washed and reported costs the stick alone");
  ok(left.practice === done.practice - UNWASHED_COST - UNREPORTED_COST, `leaving it alone costs more (${left.practice})`);
  ok(left.gaps.includes("an exposure or injury was not washed") && left.gaps.includes("an exposure or injury was not reported"), "and the debrief says both");
  ok(x("needlestick", false, true).practice > x("needlestick", true, false).practice, "not reporting costs more than not washing");
  const splash = x("splash", true, true), cut = x("cut", true, true);
  ok(splash.practice > done.practice && cut.practice > done.practice, "a splash and a cut each cost less than a needlestick");
  ok(![...splash.gaps, ...cut.gaps].some((g) => /needlestick/.test(g)) && splash.gaps.some((g) => /eye protection/.test(g)), "and neither is called a needlestick");
  const qa = (reported) => qaReview([call({ stuck: [{ what: "needlestick", gloved: true, washed: true, reported }] })]).paragraphs.join(" ");
  ok(/nobody was told/.test(qa(false)) && !/nobody was told/.test(qa(true)), "the QA review raises an exposure nobody was told about, and only that");
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
