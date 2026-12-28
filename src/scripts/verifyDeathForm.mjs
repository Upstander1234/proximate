// Pronouncing death: when the record is offered, what the audit catches, the clock it is timed by.
import { deathIndicated, canPronounce, reviewDeath, blankDeath, deathLines, DEATH_FAULT_COST } from "../sim3d/call/deathForm.js";
import { clockHM, clockMinutes, parseHM, minutesApart } from "../sim3d/call/callClock.js";
import { reviewCareReport } from "../sim3d/call/careReport.js";
import { rateCall } from "../sim3d/shift/shiftScore.js";
import { groupOf } from "../sim3d/ui/medicalMenu.js";

let pass = 0, fail = 0;
const ok = (c, what) => { if (c) pass++; else { fail++; console.log("FAIL", what); } };

ok(clockHM(10.5, 0) === "10:30" && clockHM(10.5, 125) === "10:32", "the clock counts from the call hour");
ok(clockHM(23.9, 3600) === "00:54", "and goes over midnight");
ok(parseHM("10:32") === 632 && parseHM("1032") === 632 && parseHM("9:05") === 545, "times read");
ok(parseHM("25:00") === null && parseHM("soon") === null && parseHM("") === null, "and nonsense does not");
ok(minutesApart(1439, 1) === 2, "either side of midnight");

const pulse = (present) => ({ kind: "finding", what: "pulse", present });
ok(deathIndicated([pulse(false)], "coma"), "no pulse, unresponsive");
ok(!deathIndicated([], "coma"), "not without a pulse check");
ok(!deathIndicated([pulse(true)], "coma"), "not with a pulse");
ok(!deathIndicated([pulse(false), pulse(true)], "coma"), "the newest check stands");
ok(!deathIndicated([pulse(false)], "awake"), "never on somebody awake");
ok(groupOf("carotid") === "med_circulation", "the pulse check sits under circulation");

const events = [pulse(false), { kind: "finding", what: "appearance" }, { kind: "finding", what: "pupils" }];
const good = { time: "10:32", noPulse: true, noBreathing: true, pupilsFixed: true, crew: "R. Lee" };
const record = { events, at: clockMinutes(10.5, 125), pulse: false, breathing: false, reactive: false };
const clean = reviewDeath(good, record);
ok(clean.score === 100 && !clean.faults.length, `a complete record is clean (${clean.faults.join(" | ")})`);
ok(deathLines(clean)[0].includes("100"), "lines carry the score");
const one = (form, rec, re, what) => {
  const r = reviewDeath({ ...good, ...form }, { ...record, ...rec });
  ok(r.faults.length === 1 && re.test(r.faults[0]) && r.score === 100 - DEATH_FAULT_COST, `${what} (${r.faults.join(" | ")})`);
};
one({ time: "11:15" }, {}, /clock/, "wrong time");
one({}, { events: events.slice(0, 2) }, /pupil check/, "marked without looking");
one({}, { breathing: true }, /was breathing/, "they were breathing");
one({}, { reactive: true }, /still reacted/, "pupils reacted");
one({ pupilsFixed: false }, {}, /Not recorded/, "a sign left out");
one({ crew: "" }, {}, /sign the form/, "unsigned");
const alive = reviewDeath(good, { ...record, pulse: true });
ok(alive.alive && alive.score === 0 && /alive/.test(alive.faults[0]), "pronouncing the living scores nothing");
ok(canPronounce(good) && !canPronounce(blankDeath()), "a time is needed to file");

const chart = (text) => reviewCareReport(text, { disposition: "deceased", hospital: "Valley General", observed: {}, treatments: [] });
ok(chart("Pronounced dead on scene 10:32.").carried.includes("disposition"), "a chart that records the death");
ok(chart("Patient seen.").missing.some((m) => /death/.test(m.why)), "a chart that does not");

const call = { kind: "ems", vitals: { hr: 0 }, measured: [], findings: 3, impression: "x", correct: true, chart: { score: 100 }, died: true, disposition: "deceased" };
const right = rateCall({ ...call, sceneForm: { score: 100, alive: false } });
const wrong = rateCall({ ...call, sceneForm: { score: 0, alive: true } });
ok(!right.gaps.some((g) => /measured|handoff|radio|alive|documented/.test(g)), `no hospital or vital gaps (${right.gaps.join(", ")})`);
ok(wrong.gaps.some((g) => /alive/.test(g)) && wrong.practice < right.practice - 30, "pronouncing the living costs dearly");

console.log(`verifyDeathForm: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
