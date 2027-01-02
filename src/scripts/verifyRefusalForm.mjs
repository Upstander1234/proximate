// The refusal of care form: what the pen does, and what the audit catches (call/refusalForm.js),
// and the call closing on scene (call/transport.js). Pure logic, so it runs in node.
import { orientationAsked, orientationAnswer, offerPen, canFile, blankRefusal, reviewRefusal, refusalLines, REFUSAL_FAULT_COST } from "../sim3d/call/refusalForm.js";
import { reviewCareReport } from "../sim3d/call/careReport.js";
import { createTransport } from "../sim3d/call/transport.js";
import { gameMap } from "../sim3d/world/maps/gameMap.js";
import { rateCall } from "../sim3d/shift/shiftScore.js";
import { abandonPatch, outcomeSummary, ABANDON_DISPATCH_NOTE } from "../sim3d/call/abandonCall.js";
import { outcomeOf, reputationDeltaForCall, createRunMemory, recordReputation } from "../sim3d/people/runMemory.js";

let pass = 0, fail = 0;
const ok = (c, what) => { if (c) pass++; else { fail++; console.log("FAIL", what); } };

for (const [line, id] of [["What's your name?", "person"], ["Can you tell me your name", "person"], ["Where are you right now?", "place"],
  ["Do you know where you are?", "place"], ["What day is it?", "time"], ["What's today's date?", "time"], ["Do you remember what happened?", "event"]]) {
  ok(orientationAsked(line).includes(id), `"${line}" asks ${id}`);
}
for (const line of ["Where does it hurt?", "What time did you take it?", "Are you allergic to anything?", "We are here to help you"]) {
  ok(!orientationAsked(line).length, `"${line}" is not an orientation question`);
}
ok(/Sam Reyes/.test(orientationAnswer("person", { name: "Sam Reyes" })), "name answer");
ok(/[Mm]orning/.test(orientationAnswer("time", { hour: 10 })), "morning answer");

ok(offerPen({ capacity: { has: true }, refusing: true }).signed, "a refusing patient with capacity signs");
ok(!offerPen({ capacity: { has: true }, refusing: false }).signed, "a patient who is not refusing does not");
ok(!offerPen({ capacity: { has: false }, refusing: true }).signed, "no capacity, no signature");
ok(!canFile(blankRefusal()), "a blank signature line cannot be filed");
ok(canFile({ ...blankRefusal(), wouldNotSign: true }), "would not sign can be filed");

const good = { name: "Sam Reyes", person: true, place: true, time: true, event: true, understands: true,
  risks: "You could stop breathing again when the naloxone wears off and you could die. Call 911.",
  alternatives: "Call 911 again, or a friend can drive you to the hospital.", signed: true, witness: "M. Ortiz", crew: "R. Lee" };
const record = { patientName: "Sam Reyes", asked: ["person", "place", "time", "event"], capacity: { has: true, blockers: [] }, measured: ["SpO\u2082"], naloxone: true };
const clean = reviewRefusal(good, record);
ok(clean.faults.length === 0 && clean.score === 100, `a complete form is clean (${clean.faults.join(" | ")})`);
ok(refusalLines(clean)[0].includes("100"), "lines carry the score");
const one = (form, rec, re, what) => {
  const r = reviewRefusal({ ...good, ...form }, { ...record, ...rec });
  ok(r.faults.length === 1 && re.test(r.faults[0]) && r.score === 100 - REFUSAL_FAULT_COST, `${what} (${r.faults.join(" | ")})`);
};
one({ name: "" }, {}, /name is not on/, "missing name");
one({ name: "Jo Park" }, {}, /not the patient/, "wrong name");
one({}, { asked: ["person", "time", "event"] }, /place without having asked/, "ticked but never asked");
one({ event: false }, {}, /not recorded for event/, "orientation left out");
one({}, { capacity: { has: false, blockers: ["hypoxic"] } }, /hypoxic/, "signed without capacity");
one({ understands: false }, {}, /understood/, "understanding not recorded");
one({ alternatives: " " }, {}, /alternatives to transport/, "alternatives not offered");
one({ risks: "You could die. Call 911." }, {}, /overdose coming back/, "return of the overdose missing");
ok(!reviewRefusal({ ...good, risks: "You could die. Call 911." }, { ...record, naloxone: false }).faults.length, "no naloxone, no overdose line needed");
one({ risks: "It could come back, call 911." }, {}, /dying/, "death missing");
one({ risks: "It could come back and you could die." }, {}, /911/, "call back missing");
one({}, { measured: [] }, /vital signs/, "no vitals");
one({ signed: false }, {}, /signature line/, "unsigned");
one({ witness: " " }, {}, /witness/, "no witness");
one({ crew: "" }, {}, /You did not sign/, "crew unsigned");
ok(reviewRefusal().score === 0 || reviewRefusal().score < 30, "an empty form scores badly");

const chart = (text) => reviewCareReport(text, { disposition: "refused", hospital: "Valley General", observed: {}, treatments: [] });
ok(chart("Patient refused transport, oriented.").carried.includes("disposition"), "a chart that records the refusal");
ok(chart("Patient seen.").missing.some((m) => m.what === "disposition" && /refused/.test(m.why)), "a chart that does not");

// The call hands the chart "man"/"woman" (game/call3d.js); "male" in the chart must match it.
for (const [sex, word] of [["man", "male"], ["woman", "female"]]) {
  const r = reviewCareReport(`24 year old ${word}.`, { age: 24, sex, observed: {}, treatments: [] });
  ok(r.carried.includes("sex") && !r.wrong.length, `${word} matches ${sex}`);
}
ok(reviewCareReport("24 year old female.", { age: 24, sex: "man", observed: {}, treatments: [] }).wrong.some((w) => w.what === "sex"), "the wrong sex is still wrong");

const map = gameMap("city");
const tr = createTransport({ map, hospitalId: map.hospitalId });
ok(tr.closeOnScene(10, "refused") && tr.state.phase === "cleared" && tr.state.disposition === "refused", "closes on scene");
const tr2 = createTransport({ map, hospitalId: map.hospitalId });
tr2.loadPatient(1); tr2.depart(2);
ok(!tr2.closeOnScene(10, "refused") && tr2.state.phase === "transporting", "not once the wheels roll");

const call = { kind: "ems", vitals: {}, measured: [], findings: 2, impression: "x", correct: true, chart: { score: 100 } };
const refused = rateCall({ ...call, disposition: "refused", sceneForm: { score: 100 } });
const sloppy = rateCall({ ...call, disposition: "refused", sceneForm: { score: 16 } });
const carried = rateCall({ ...call, handoff: true, radio: { score: 100 } });
ok(refused.practice === carried.practice, `a clean refusal is worth a clean patch and handoff (${refused.practice} vs ${carried.practice})`);
ok(sloppy.practice < refused.practice, "a sloppy form is worth less");
ok(!refused.gaps.some((g) => /handoff|radio|refusal/.test(g)), "no hospital gaps on a clean refusal");
ok(sloppy.gaps.some((g) => /refusal/.test(g)), "a sloppy form is a gap");

// W115: abandoning a call has an explicit record, dispatch note, score and relationship effect.
const ab = abandonPatch({ scen: "od", vitals: {}, measured: [], findings: 1, kind: "ems" }, { at: 42, phase: "onScene" });
ok(ab.abandoned && ab.outcome === "abandoned" && ab.dispatchNote === ABANDON_DISPATCH_NOTE, "abandon patch records the outcome and dispatch note");
ok(/abandon/i.test(outcomeSummary(ab)) && ab.dispatchNote.includes("not transported"), "abandon outcome text says what happened");
ok(outcomeOf({ abandoned: true }) === "abandoned" && outcomeOf({ refused: false, refusal: true }) === "refusal", "abandon and refusal are distinct memory outcomes");
const abRating = rateCall({ ...ab, chart: { score: 100 }, radio: { score: 100 } });
ok(abRating.practice === 0 && abRating.gaps.some((g) => /before the call was closed/.test(g)), "abandoned call scores as unfinished");
const rep0 = createRunMemory(); recordReputation(rep0.state, reputationDeltaForCall(ab, abRating));
const repDel = reputationDeltaForCall(ab, abRating);
ok(repDel.supervisors < 0 && repDel.patients < 0 && rep0.state.reputation.patients < 50, "abandon has a relationship effect");
ok(/refused transport/.test(outcomeSummary({ disposition: "refused" })), "refusal outcome text says what happened");

console.log(`verifyRefusalForm: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
