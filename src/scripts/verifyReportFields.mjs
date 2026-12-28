// The report's times, crew and signatures, and the dispatch record beside them.
import { cadLines, firstContact, reviewFields, withFields, blankFields } from "../sim3d/call/reportFields.js";
import { chartScore, CHART_FAULTS } from "../sim3d/call/careReport.js";

let pass = 0, fail = 0;
const ok = (c, what) => { if (c) pass++; else { fail++; console.log("FAIL", what); } };

const cad = { times: { dispatched: 15, onScene: 200, departed: 500, arrived: 700 }, miles: { dispatched: 48210, onScene: 48211.2, departed: 48211.2, arrived: 48213.7 } };
const lines = cadLines(cad, 10.5);
ok(/Dispatched\s+10:30\s+odometer 48210\.0/.test(lines[0]), `dispatch line (${lines[0]})`);
ok(lines.some((l) => /At hospital\s+10:41/.test(l)) && lines.some((l) => /2\.5 miles/.test(l)), "arrival and transport miles");
ok(!cadLines({ times: { dispatched: 0 }, miles: {} }, 10.5).some((l) => /hospital|Transport/.test(l)), "nothing that did not happen");

const events = [{ kind: "refusal", t: 1 }, { kind: "finding", what: "scene:note", t: 2 }, { kind: "attach", id: "pulseox", t: 240 }, { kind: "finding", what: "pupils", t: 260 }];
ok(firstContact(events) === 240, "first hands on the patient");
ok(firstContact([]) === null, "none");

const truth = { contact: 240, partner: "Sam", transported: true, startHour: 10.5 };
const good = { contact: "10:34", crew: "R. Lee, Sam", signature: "R. Lee", received: true };
const clean = reviewFields(good, truth);
ok(!clean.missing.length && !clean.wrong.length, "complete fields are clean");
const what = (r) => [...r.missing, ...r.wrong].map((x) => x.what).join(",");
ok(what(reviewFields({ ...good, contact: "11:00" }, truth)) === "contact time", "wrong contact time");
ok(what(reviewFields({ ...good, contact: "" }, truth)) === "contact time", "no contact time");
ok(what(reviewFields({ ...good, crew: "R. Lee" }, truth)) === "crew", "partner left off");
ok(what(reviewFields({ ...good, signature: " " }, truth)) === "signature", "unsigned");
ok(what(reviewFields({ ...good, received: false }, truth)) === "receiving signature", "nobody received");
ok(!reviewFields({ ...good, received: false }, { ...truth, transported: false }).missing.length, "nobody to receive on scene");
ok(reviewFields(blankFields(), truth).missing.length === 4, "a blank form");

const review = withFields({ filed: true, missing: [], wrong: [], unsupported: [] }, reviewFields({ ...good, contact: "11:00", signature: "" }, truth));
ok(chartScore(review) === 100 - CHART_FAULTS.wrong - CHART_FAULTS.missing, "the chart's one score covers the fields");

console.log(`verifyReportFields: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
