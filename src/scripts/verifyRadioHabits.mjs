// verifyRadioHabits.mjs: radio habits, scored (W313): arrival call, clear patient report, a
// resource request with a reason, a clear sign-off; faults for long, unclear, talking over
// dispatch and leaving without a sign-off. Pure rules plus source wiring.
import { readFileSync } from "node:fs";
import { HABITS, HABIT_FAULTS, HABIT_LINES, MAX_CLEAR_LENGTH, TALK_OVER_S, RADIO_HABIT_COST,
  classifyTransmission, isUnclear, hasReason, reviewHabits, createRadioHabits } from "../sim3d/call/radioHabits.js";
import { RADIO_STATUSES, RADIO_REPORTS } from "../sim3d/gear/gearKit.js";
import { rateCall, RADIO_HABIT_COST as scoreCost } from "../sim3d/shift/shiftScore.js";

let pass = 0, fail = 0;
const ok = (cond, what, detail = "") => { if (cond) pass++; else { fail++; console.log("FAIL", what, detail); } };
const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const noDash = (s) => !String(s).includes("\u2014");

// ---- the radio gear has the habits ------------------------------------------------------------
{
  ok(RADIO_STATUSES.onScene && RADIO_REPORTS.patientReport && RADIO_REPORTS.resourceRequest && RADIO_STATUSES.signOff,
    "the handheld radio offers arrival, clear report, resource request and sign-off");
  for (const e of [RADIO_STATUSES.onScene, RADIO_REPORTS.patientReport, RADIO_REPORTS.resourceRequest, RADIO_STATUSES.signOff]) {
    ok(e.label && e.sent && /Dispatch:/.test(e.outcome) && e.partner, "each habit has a plain canned line for dispatch and the partner");
    ok(noDash(e.sent) && noDash(e.outcome) && noDash(e.partner), "the canned radio lines have no em dash");
  }
  ok(RADIO_REPORTS.resourceRequest.sent.includes("lift assist") && hasReason(RADIO_REPORTS.resourceRequest.sent), "the resource request gives a reason");
  ok(Object.values(HABIT_LINES).every((l) => l.partner && l.dispatch && noDash(l.partner) && noDash(l.dispatch)), "partner and dispatch answers are short plain lines");
}

// ---- classification and rules -----------------------------------------------------------------
{
  ok(classifyTransmission({ source: "gear", kind: "status", choice: "onScene" }) === "arrival", "on scene is classified as the arrival call");
  ok(classifyTransmission({ source: "gear", kind: "report", choice: "patientReport" }) === "report", "a patient report is classified");
  ok(classifyTransmission({ source: "gear", kind: "report", choice: "resourceRequest" }) === "resource", "a resource request is classified");
  ok(classifyTransmission({ source: "gear", kind: "status", choice: "signOff" }) === "signOff", "a sign-off is classified");
  ok(classifyTransmission({ source: "dispatchRadio", kind: "send", choice: "police", text: "Request police" }) === "resource", "requesting police on dispatch is a resource request");
  ok(isUnclear("uh") && isUnclear("mm") && !isUnclear("Medic 1 is on scene."), "unclear speech is caught and a clear line passes");
  ok(!isUnclear(RADIO_STATUSES.signOff.sent.replace("{unit}", "MEDIC 1")), "a canned sign-off is clear");
  ok(hasReason("Medic 1 requests a lift assist, the patient is heavy") && !hasReason("Medic 1 requests another unit"), "a reason is recognised");
}

// ---- full review -------------------------------------------------------------------------------
{
  const good = reviewHabits({ attended: true, transmissions: [
    { t: 10, source: "gear", kind: "status", choice: "onScene", text: "MEDIC 1 is on scene." },
    { t: 40, source: "gear", kind: "report", choice: "patientReport", text: RADIO_REPORTS.patientReport.sent.replace("{unit}", "MEDIC 1") },
    { t: 50, source: "gear", kind: "report", choice: "resourceRequest", text: RADIO_REPORTS.resourceRequest.sent.replace("{unit}", "MEDIC 1") },
    { t: 90, source: "gear", kind: "status", choice: "signOff", text: RADIO_STATUSES.signOff.sent.replace("{unit}", "MEDIC 1") },
  ] });
  ok(good.score === 100 && good.faults.length === 0, "a clean radio habit set scores 100 with no faults", JSON.stringify(good));
  ok(good.met.arrival && good.met.report && good.met.resource && good.met.signOff, "all four habits are met");
  ok(good.lines.some((l) => /Arrival call: done/.test(l)) && good.lines.some((l) => /Resource request with a reason: done/.test(l)), "the review lines list each habit");
}
{
  const noSign = reviewHabits({ attended: true, transmissions: [
    { t: 10, source: "gear", kind: "status", choice: "onScene", text: "MEDIC 1 is on scene." },
    { t: 40, source: "gear", kind: "report", choice: "patientReport", text: RADIO_REPORTS.patientReport.sent.replace("{unit}", "MEDIC 1") },
  ] });
  ok(noSign.faults.some((f) => f.id === "noSignOff") && noSign.gaps.includes("left the scene without a radio sign-off"), "leaving without a sign-off is a fault");
  ok(!noSign.met.signOff && noSign.score < 100, "no sign-off loses points");
}
{
  const long = reviewHabits({ attended: true, transmissions: [
    { t: 10, source: "gear", kind: "status", choice: "onScene", text: "MEDIC 1 is on scene." },
    { t: 20, source: "gear", kind: "report", choice: "stable", text: "MEDIC 1 reports the patient is stable. " + "x".repeat(MAX_CLEAR_LENGTH + 5) },
  ] });
  ok(long.faults.some((f) => f.id === "long") && long.gaps.includes("a long radio transmission"), "a long transmission is a fault");
}
{
  const unclear = reviewHabits({ attended: false, transmissions: [
    { t: 10, source: "dispatchRadio", kind: "say", text: "uh um" },
  ] });
  ok(unclear.faults.some((f) => f.id === "unclear") && unclear.gaps.includes("an unclear radio transmission"), "an unclear transmission is a fault");
}
{
  const talkOver = reviewHabits({ attended: false, transmissions: [
    { t: 10, source: "dispatch", kind: "dispatchLine", text: "Medic 1, dispatch." },
    { t: 10 + TALK_OVER_S - 1, source: "gear", kind: "status", choice: "onScene", text: "MEDIC 1 is on scene." },
  ] });
  ok(talkOver.faults.some((f) => f.id === "talkOver") && talkOver.gaps.includes("talked over dispatch on the radio"), "talking over dispatch is a fault");
  const later = reviewHabits({ attended: false, transmissions: [
    { t: 10, source: "dispatch", kind: "dispatchLine", text: "Medic 1, dispatch." },
    { t: 10 + TALK_OVER_S + 2, source: "gear", kind: "status", choice: "onScene", text: "MEDIC 1 is on scene." },
  ] });
  ok(!later.faults.some((f) => f.id === "talkOver"), "speaking after dispatch finishes is not talking over them");
}
{
  const noReason = reviewHabits({ attended: false, transmissions: [
    { t: 10, source: "dispatchRadio", kind: "say", text: "Medic 1 requests another unit." },
  ] });
  ok(noReason.faults.some((f) => f.id === "noReason") && !noReason.met.resource, "a resource request without a reason is a fault");
}
{
  let t = 5;
  const rh = createRadioHabits({ now: () => t });
  rh.record({ source: "gear", kind: "status", choice: "onScene", text: "MEDIC 1 is on scene." });
  t = 30;
  rh.record({ source: "gear", kind: "status", choice: "signOff", text: "MEDIC 1 is clear of the scene." });
  const r = rh.review({ attended: true });
  ok(rh.transmissions.length === 2 && r.met.arrival && r.met.signOff && !r.faults.some((f) => f.id === "noSignOff"), "the recorder keeps transmissions for the review");
  ok(HABITS && HABIT_FAULTS && noDash(Object.values(HABIT_FAULTS).map((f) => f.gap).join(" ")), "fault text has no em dash");
}

// ---- scoring on the existing shift score axes and wiring --------------------------------------
{
  const cost = scoreCost;
  const stable = { hr: 88, sbp: 128, spo2: 97, rr: 16, rhythm: "sinus" };
  const base = { scen: "od", kind: "ems", impression: "opioid", correct: true, died: false, vitals: stable,
    measured: ["pr", "bp", "spo2"], handoff: true, findings: 4, treatments: ["naloxone"], radio: { score: 100 }, chart: { score: 100 } };
  const clean = rateCall(base);
  const withFault = rateCall({ ...base, radioHabits: { score: 70, faults: [HABIT_FAULTS.long, HABIT_FAULTS.noSignOff] } });
  ok(withFault.practice === clean.practice - 2 * cost, "each radio habit fault costs care points");
  ok(withFault.gaps.includes("a long radio transmission") && withFault.gaps.includes("left the scene without a radio sign-off"), "each radio habit fault is named in the gaps");
  ok(withFault.stab === clean.stab, "radio habits never touch the stabilized patient score");
  ok(RADIO_HABIT_COST === cost, "the score uses the same habit fault cost");
  const callSrc = read("../sim3d/game/call3d.js");
  ok(callSrc.includes("createRadioHabits(") && callSrc.includes("radioHabits?.record(") && callSrc.includes("radioHabits.review({ attended })"), "the call records and reviews radio habits");
  ok(/radioHabits: habitReview/.test(callSrc), "the call result carries the radio habits review");
  const reviewSrc = read("../sim3d/call/review.js");
  ok(/case "radioHabits":/.test(reviewSrc), "the call review prints the radio habits record");
  const panelSrc = read("../sim3d/shift/shiftPanel.js");
  ok(panelSrc.includes("Radio habits:"), "the shift review shows the radio habits");
}

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
