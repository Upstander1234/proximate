// verifyCareReport.mjs: the patient care report audited against the observation record
// (src/sim3d/call/careReport.js).
//   node src/scripts/verifyCareReport.mjs
//
// No browser: this is the audit, not the screen it is typed into.
import { reviewCareReport, chartScore, CHART_FAULTS, reviewCareReportJudged, reviewPrompt, parseReview, negated, outOfOrder,
  ORDER_TOL_S, claimName, reviewLines, chartedNumbers, recordNumbers, VITAL_WORDS }
  from "../sim3d/call/careReport.js";

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };
const has = (list, what) => list.some((e) => e.what === what);

// The record a real run of the first call leaves behind: an unresponsive overdose, bagged,
// given naloxone, taken to Valley General.
const RECORD = {
  age: 32, sex: "male", complaint: "found unresponsive in a bathroom",
  observed: {
    "HR": { value: "48" },
    "RR": { value: "4" },
    "SpO\u2082": { value: "71%" },
    "BP (R)": { value: "88/50" },
  },
  treatments: [{ id: "bvm" }, { id: "naloxoneIN" }, { id: "o2nrb" }],
  hospital: "Valley General Hospital",
  refusal: null, handoff: true,
};

// A chart that says everything the record holds and nothing it does not.
const GOOD = `32 year old male found unresponsive in a bathroom by his roommate.
On arrival: unresponsive, pinpoint pupils, HR 48, RR 4, SpO2 71%, BP 88/50.
Airway opened and patient bagged with a bag mask on oxygen. Naloxone 4 mg intranasal given.
Breathing improved. Transported to Valley General Hospital, report to the receiving nurse.`;

// 1. A chart that matches the record comes back clean.
{
  const r = reviewCareReport(GOOD, RECORD);
  check("a complete, true chart has nothing against it",
    r.filed && r.missing.length === 0 && r.wrong.length === 0 && r.unsupported.length === 0,
    reviewLines(r).join(" | "));
  check("and it says so", reviewLines(r)[0] === "The chart matches the record.");
  check("what it carried is listed",
    r.carried.includes("age") && r.carried.includes("sex") && r.carried.includes("complaint")
    && r.carried.includes("HR") && r.carried.includes("disposition"), r.carried.join(", "));
}

// 2. No chart at all.
{
  const r = reviewCareReport("   ", RECORD);
  check("an unwritten chart is one finding, not forty", r.filed === false && r.missing.length === 1, reviewLines(r).join(" | "));
}

// 3. A measured vital left out of the chart.
{
  const r = reviewCareReport(GOOD.replace("SpO2 71%, ", ""), RECORD);
  check("a vital that was measured and not charted is missing", has(r.missing, "SpO\u2082"),
    reviewLines(r).join(" | "));
  check("and nothing else is", r.missing.length === 1 && !r.wrong.length && !r.unsupported.length);
}

// 4. A number that does not match the record. This is the one a chart review exists for.
{
  const r = reviewCareReport(GOOD.replace("SpO2 71%", "SpO2 98%"), RECORD);
  check("a charted number that disagrees with the record is wrong, not missing",
    has(r.wrong, "SpO\u2082") && !has(r.missing, "SpO\u2082"),
    reviewLines(r).join(" | "));
  check("the finding says both numbers",
    r.wrong.find((w) => w.what === "SpO\u2082").why.includes("98") &&
    r.wrong.find((w) => w.what === "SpO\u2082").why.includes("71"),
    r.wrong.find((w) => w.what === "SpO\u2082").why);

  const bp = reviewCareReport(GOOD.replace("BP 88/50", "BP 120/80"), RECORD);
  check("a made-up blood pressure is caught too", has(bp.wrong, "BP (R)"), reviewLines(bp).join(" | "));

  const half = reviewCareReport(GOOD.replace("BP 88/50", "BP 88 systolic"), RECORD);
  check("a systolic alone is a real way to chart a pressure", !has(half.wrong, "BP (R)") && !has(half.missing, "BP (R)"),
    reviewLines(half).join(" | "));

  const series = reviewCareReport(GOOD.replace("BP 88/50", "BP 88/50 then 104/62 en route"), RECORD);
  check("a series of readings counts as long as the record's own is in it",
    !has(series.wrong, "BP (R)"), reviewLines(series).join(" | "));
}

// 5. A vital named with no reading next to it.
{
  const r = reviewCareReport(GOOD.replace("SpO2 71%", "SpO2 low"), RECORD);
  check("a vital named with no number is missing its reading", has(r.missing, "SpO\u2082"),
    r.missing.find((m) => m.what === "SpO\u2082")?.why);
}

// 6. A treatment claimed that nobody gave, and one given that nobody charted.
{
  const claimed = reviewCareReport(GOOD + "\nIV established in the left AC, 18 gauge.", RECORD);
  check("a line the record has no record of is not supported", has(claimed.unsupported, "access"),
    reviewLines(claimed).join(" | "));

  const dropped = reviewCareReport(GOOD.replace("Naloxone 4 mg intranasal given.", ""), RECORD);
  check("naloxone given and not charted is missing", has(dropped.missing, "naloxoneGiven"),
    reviewLines(dropped).join(" | "));

  check("the two are told apart",
    claimed.unsupported.length === 1 && claimed.missing.length === 0
    && dropped.missing.length >= 1 && dropped.unsupported.length === 0);
}

// 7. Who the patient was, and where they went.
{
  const noAge = reviewCareReport(GOOD.replace("32 year old male", "patient"), RECORD);
  check("age and sex left out are both missing", has(noAge.missing, "age") && has(noAge.missing, "sex"),
    reviewLines(noAge).join(" | "));
  const wrongAge = reviewCareReport(GOOD.replace("32 year old", "52 year old"), RECORD);
  check("the wrong age is wrong, not missing", has(wrongAge.wrong, "age") && !has(wrongAge.missing, "age"),
    wrongAge.wrong.find((w) => w.what === "age")?.why);
  const noDest = reviewCareReport(GOOD.replace("Valley General Hospital", "the hospital"), RECORD);
  check("a chart with no destination is incomplete", has(noDest.missing, "disposition"),
    reviewLines(noDest).join(" | "));
  // The chart has to miss the complaint's own words everywhere, not just in its first line:
  // a chart that charts "unresponsive" further down has still said what was wrong.
  const noComplaint = reviewCareReport(
    "32 year old male. HR 48, RR 4, SpO2 71%, BP 88/50. Bagged on oxygen, naloxone given. To Valley General Hospital.",
    RECORD);
  check("a chart that never says why we were called is incomplete",
    has(noComplaint.missing, "complaint"), reviewLines(noComplaint).join(" | "));
}

// 8. A refusal has to carry the capacity assessment.
{
  const rec = { ...RECORD, refusal: { capacity: true }, hospital: null, treatments: [] };
  const bare = reviewCareReport("32 year old male found unresponsive in a bathroom. HR 48, RR 4, SpO2 71%, BP 88/50. He woke up and would not come with us.", rec);
  check("a refusal with no capacity assessment is missing it", has(bare.missing, "capacity"),
    reviewLines(bare).join(" | "));
  const full = reviewCareReport("32 year old male found unresponsive in a bathroom. HR 48, RR 4, SpO2 71%, BP 88/50. Alert and oriented, declined transport against medical advice.", rec);
  check("one that carries it does not", !has(full.missing, "capacity") && full.carried.includes("capacity"),
    reviewLines(full).join(" | "));
}

// 9. A chart with nothing measured is not asked for numbers it cannot have.
{
  const rec = { age: 32, sex: "male", complaint: "chest pain", observed: {}, treatments: [], hospital: "Valley General Hospital" };
  const r = reviewCareReport("32 year old male with chest pain, no vitals obtained, transported to Valley General Hospital.", rec);
  check("no readings taken, none demanded", r.missing.length === 0 && r.wrong.length === 0, reviewLines(r).join(" | "));
}

// 10. The helpers themselves.
{
  check("a pressure gives both its numbers", JSON.stringify(recordNumbers("88/50")) === "[88,50]");
  check("a percentage gives one", JSON.stringify(recordNumbers("71%")) === "[71]");
  check("a temperature keeps its decimal", JSON.stringify(recordNumbers("36.8\u00b0C")) === "[36.8]");
  check("numbers are read from after the name, not before",
    JSON.stringify(chartedNumbers("pulse 48", VITAL_WORDS["HR"])) === "[48]",
    JSON.stringify(chartedNumbers("pulse 48", VITAL_WORDS["HR"])));
  check("every mention of a vital is read, not only the first",
    chartedNumbers("BP 88/50 at 0412, BP 104/62 at 0425", VITAL_WORDS["BP (R)"]).join(",") === "88,50,104,62");
  check("a far-off number is not claimed as the reading",
    chartedNumbers("pulse was hard to find. Forty minutes later the hospital read 48", VITAL_WORDS["HR"]).includes(48) === false);
  // HR and PR share their words: a chart giving one rate must not read as missing the other.
  const r = reviewCareReport("32 year old male, chest pain, HR 48, transported to Valley General Hospital.",
    { age: 32, sex: "male", complaint: "chest pain", observed: { "HR": { value: "48" }, "PR": { value: "48" } },
      treatments: [], hospital: "Valley General Hospital" });
  check("one charted rate covers the monitor and the oximeter",
    !has(r.missing, "HR") && !has(r.missing, "PR"), reviewLines(r).join(" | "));
}

console.log("== the order the chart puts things in");
{
  // The same record with the times the events actually carry. Ventilation first, naloxone four
  // minutes later, which is the order of the call.
  const TIMED = { ...RECORD, treatments: [{ id: "bvm", t: 300 }, { id: "naloxoneIN", t: 540 }, { id: "o2nrb", t: 290 }] };
  const asItHappened = GOOD;
  const backToFront = `32 year old male found unresponsive in a bathroom by his roommate.
On arrival: unresponsive, pinpoint pupils, HR 48, RR 4, SpO2 71%, BP 88/50.
Naloxone 4 mg intranasal given. Airway opened and patient bagged with a bag mask on oxygen.
Breathing improved. Transported to Valley General Hospital, report to the receiving nurse.`;

  const right = reviewCareReport(asItHappened, TIMED);
  check("a chart written in the order it happened has nothing against it",
    right.wrong.length === 0, reviewLines(right).join(" | "));

  const back = reviewCareReport(backToFront, TIMED);
  const order = back.wrong.find((w) => /order/.test(w.what));
  check("a chart that puts the naloxone before the ventilation is told so", !!order, reviewLines(back).join(" | "));
  // It names the earliest thing the misplaced sentence jumped, which here is the airway, opened
  // before the bag went on. Either way the sentence has to say which came first and by how long.
  check("and it says which came first and by how long",
    /came first, by 4 minutes/.test(order?.why ?? "") && /puts naloxone before/.test(order?.why ?? ""), order?.why);
  check("one misplaced sentence is one complaint, not one per thing it jumped",
    back.wrong.filter((w) => /order/.test(w.what)).length === 1,
    `${back.wrong.filter((w) => /order/.test(w.what)).length} of them`);
  check("the sentence calls the drug by its name, not by the vocabulary's key",
    !/naloxoneGiven/.test(order?.why ?? "") && /naloxone/.test(order?.why ?? ""), order?.why);

  // A record with no times says nothing about order, which is the right default: the audit holds
  // the chart to what the record knows and no further.
  check("a record with no times makes no claim about order",
    reviewCareReport(backToFront, RECORD).wrong.length === 0,
    reviewLines(reviewCareReport(backToFront, RECORD)).join(" | "));

  check("two things done together can be charted in either order",
    outOfOrder([{ tag: "a", pos: 0, t: 100 }, { tag: "b", pos: 9, t: 100 - ORDER_TOL_S + 1 }]).length === 0
    && outOfOrder([{ tag: "a", pos: 0, t: 100 }, { tag: "b", pos: 9, t: 100 - ORDER_TOL_S - 1 }]).length === 1,
    `tolerance ${ORDER_TOL_S} s`);
  check("one thing in the wrong place is reported once, not against everything it passed",
    outOfOrder([{ tag: "late", pos: 0, t: 900 }, { tag: "a", pos: 10, t: 100 }, { tag: "b", pos: 20, t: 200 }])
      .length === 1, "one entry");
  check("and a treatment the chart never names cannot be out of order in it",
    reviewCareReport(GOOD.replace("Naloxone 4 mg intranasal given.", ""), TIMED).wrong.length === 0);
  check("the readable name covers every tag the sentences use",
    claimName("naloxoneGiven") === "naloxone" && claimName("ventilating") === "ventilating");
}

console.log("== a chart that says a thing did not happen");
{
  // A careful chart names what it did not do. Reading that as a claim the record cannot support is
  // the audit calling a good chart a false one, and it is the most expensive kind of false positive
  // once a score hangs off the audit.
  const denied = reviewCareReport(`${GOOD}\nWe had no IV access.`, RECORD);
  check("a denial is not a claim", !denied.unsupported.some((u) => u.what === "access"),
    denied.unsupported.map((u) => u.what).join(",") || "nothing unsupported");
  const tried = reviewCareReport(`${GOOD}\nUnable to establish IV access en route.`, RECORD);
  check("nor is a thing that was tried and failed", !tried.unsupported.some((u) => u.what === "access"));
  const claimed = reviewCareReport(`${GOOD}\nIV access established in the left AC.`, RECORD);
  check("and a thing the chart does claim is still unsupported",
    claimed.unsupported.some((u) => u.what === "access"), claimed.unsupported.map((u) => u.what).join(","));

  // The window is short on purpose: a "no" a sentence away is about something else.
  // Both of these take the index the audit itself would take, the position of the match.
  const near = "we had no IV access";
  check("a no a few words back negates", negated(near, near.search(/\bIV\b/)), `at ${near.search(/\bIV\b/)}`);
  const far = "No obvious injuries. IV access established in the left AC.";
  check("a no a sentence back does not", !negated(far, far.search(/\bIV\b/)), `at ${far.search(/\bIV\b/)}`);
  check("and a denial on its own does not invent a claim",
    reviewCareReport(`${GOOD}\nNo IV access, no CPR, no shocks.`, RECORD).unsupported.length === 0);

  // What it must not do: hide a thing the record holds and the chart only denies.
  const bothWays = reviewCareReport(GOOD.replace("Naloxone 4 mg intranasal given.", "No naloxone given."), RECORD);
  check("a chart that denies something that did happen still reads as leaving it out",
    bothWays.missing.some((m2) => /naloxone/i.test(m2.what)), bothWays.missing.map((m2) => m2.what).join(","));
}

console.log("== a model reading of the chart, which can only be generous");
{
  // The same call, charted in words rather than numbers. The audit alone calls the vitals left out
  // because there is no number beside a name, which is the limitation this asks a model about.
  const PROSE = `32 year old male found unresponsive in a bathroom by his roommate.
Pupils pinpoint. Pulse slow, breathing barely there, saturations very low, pressure soft.
Airway opened and patient bagged with a bag mask on oxygen. Naloxone 4 mg intranasal given.
Breathing improved. Transported to Valley General Hospital, report to the receiving nurse.`;

  const plain = reviewCareReport(PROSE, RECORD);
  check("the word audit calls a chart written in prose incomplete", plain.missing.length > 0,
    `${plain.missing.length} left out: ${plain.missing.map((m) => m.what).join(", ")}`);

  // A model that reads the chart and says it does say those things. It is handed the real prompt
  // and answers in the real shape; nothing here mocks the audit itself.
  let sawPrompt = "";
  const generous = async (prompt) => {
    sawPrompt = prompt;
    const n = (prompt.match(/^\d+\. /gm) ?? []).length;
    return `Looking at it: {"answered": [${Array.from({ length: n }, (_, i) => i + 1).join(", ")}]}`;
  };
  const read = await reviewCareReportJudged({ text: PROSE, record: RECORD, judge: generous });
  check("a model that reads the prose clears them", read.missing.length === 0 && read.by === "model",
    reviewLines(read).join(" | "));
  check("and what it cleared is carried, marked as said in words",
    read.carried.some((c) => /\(in words\)$/.test(c)), read.carried.join(", "));
  check("the prompt it was given holds the chart and the numbered list",
    sawPrompt.includes(PROSE.split("\n")[1]) && /^1\. /m.test(sawPrompt), `${sawPrompt.length} characters`);

  // Everything about what happened stays the audit's. A model is never shown these and cannot
  // clear them, which is the whole reason it is safe to ask one.
  const lying = reviewCareReport(GOOD.replace("SpO2 71%", "SpO2 98%") + "\nIV established, 18 gauge.", RECORD);
  const stillLying = await reviewCareReportJudged({
    text: GOOD.replace("SpO2 71%", "SpO2 98%") + "\nIV established, 18 gauge.", record: RECORD,
    judge: async () => '{"answered": [1, 2, 3, 4, 5, 6, 7, 8]}',
  });
  check("a wrong number stays wrong however generous the model is",
    stillLying.wrong.length === lying.wrong.length && stillLying.wrong.length > 0,
    reviewLines(stillLying).join(" | "));
  check("and a claim the record does not hold stays unsupported",
    stillLying.unsupported.length === lying.unsupported.length && stillLying.unsupported.length > 0);
  check("the prompt never shows the model either of them",
    !reviewPrompt(PROSE, plain).includes("Not supported") && !/\bdisagree/i.test(reviewPrompt(PROSE, plain)));

  // Every way a model can fail to answer leaves the audit as it read the chart.
  const same = (r) => r.missing.length === plain.missing.length && r.wrong.length === plain.wrong.length;
  check("no model at all leaves the audit alone", same(await reviewCareReportJudged({ text: PROSE, record: RECORD })));
  check("a model that throws leaves it alone",
    same(await reviewCareReportJudged({ text: PROSE, record: RECORD, judge: async () => { throw new Error("offline"); } })));
  check("prose with no answer in it leaves it alone",
    same(await reviewCareReportJudged({ text: PROSE, record: RECORD, judge: async () => "Yes, all of them look fine." })));
  check("an empty answer leaves it alone",
    same(await reviewCareReportJudged({ text: PROSE, record: RECORD, judge: async () => '{"answered": []}' })));

  check("a number that names no item is not an answer about one",
    parseReview('{"answered": [1, 9, 0, -2, 2]}', 3) instanceof Set
    && [...parseReview('{"answered": [1, 9, 0, -2, 2]}', 3)].join(",") === "0,1");
  check("and a repeated number is counted once",
    [...parseReview('{"answered": [2, 2, 2]}', 3)].join(",") === "1");
  check("no answered list is no answer", parseReview('{"score": 80}', 3) === null);

  // Only some of them, which is what a model reading a half-written chart should say.
  const half = await reviewCareReportJudged({ text: PROSE, record: RECORD, judge: async () => '{"answered": [1]}' });
  check("a model that clears one clears one", half.missing.length === plain.missing.length - 1,
    `${half.missing.length} of ${plain.missing.length} left`);
}

console.log("== what a chart is worth");
{
  check("a true, complete chart is a hundred", chartScore(reviewCareReport(GOOD, RECORD)) === 100);
  check("nothing filed is nothing, not a chart at a discount",
    chartScore(reviewCareReport("   ", RECORD)) === 0 && chartScore(null) === 0);
  const gap = chartScore(reviewCareReport(GOOD.replace("SpO2 71%, ", ""), RECORD));
  const liar = chartScore(reviewCareReport(GOOD.replace("SpO2 71%", "SpO2 98%"), RECORD));
  const claim = chartScore(reviewCareReport(GOOD + "\nIV established in the left AC, 18 gauge.", RECORD));
  check("a gap costs least, a wrong number more, a claim nothing supports most",
    gap > liar && liar > claim, `${gap} / ${liar} / ${claim}`);
  check("and each costs what it says it does",
    gap === 100 - CHART_FAULTS.missing && liar === 100 - CHART_FAULTS.wrong && claim === 100 - CHART_FAULTS.unsupported);
  const bare = chartScore(reviewCareReport("32 year old male, overdose, taken to Valley General Hospital.", RECORD));
  check("a bare chart is a long way down without being a zero", bare > 0 && bare < 50, `${bare}`);
  check("faults do not take a chart below nothing",
    chartScore({ filed: true, missing: new Array(40).fill({ what: "x", why: "y" }), wrong: [], unsupported: [] }) === 0);
  // The model reading above is what keeps a chart written in prose from being scored as a bad one.
  const prose = `32 year old male found unresponsive in a bathroom by his roommate.
Pupils pinpoint. Pulse slow, breathing barely there, saturations very low, pressure soft.
Airway opened and patient bagged with a bag mask on oxygen. Naloxone 4 mg intranasal given.
Breathing improved. Transported to Valley General Hospital, report to the receiving nurse.`;
  const read = await reviewCareReportJudged({ text: prose, record: RECORD,
    judge: async (p2) => `{"answered": [${(p2.match(/^\d+\. /gm) ?? []).map((_, i) => i + 1).join(", ")}]}` });
  check("a chart written in prose scores as itself once a model has read it",
    chartScore(reviewCareReport(prose, RECORD)) < 80 && chartScore(read) === 100,
    `${chartScore(reviewCareReport(prose, RECORD))} by words, ${chartScore(read)} once read`);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
