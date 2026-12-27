// verifyRadioReport.mjs: the radio patch to the receiving hospital, typed or dictated
// (src/sim3d/call/radioReport.js, radioGrade.js, and its wiring into transport.js).
//   node src/scripts/verifyRadioReport.mjs
//
// Four things: what a patch conveys is read off the player's own words and nothing else; what the
// receiving team has in the bay, and how long they take to assemble, follows from the patch alone;
// the grade comes from the in-browser model when it answers and from the deterministic rule when it
// does not; and a dictated patch is judged more gently than a typed one.
import { parseRadioReport, hospitalPrep, prepLabels, bayDelay, reportGaps, radioReadback, BAY_DELAY_S } from "../sim3d/call/radioReport.js";
import { referenceReport, gradePrompt, parseGrade, jsonObjects, normalizeScore, ruleGrade, gradeRadioReport, judgeReportGaps, gapPrompt, SPEECH_ALLOWANCE } from "../sim3d/call/radioGrade.js";
import { createTransport } from "../sim3d/call/transport.js";
import { QUESTIONS, BAY_SILENT } from "../sim3d/call/edStaffTalk.js";
import { SLICE_MAP } from "../sim3d/world/maps/sliceMap.js";

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };

// A patch of the shape a medic actually gives on this call, and the record behind it.
const GOOD = "Valley General, medic 12 inbound with a 38 year old male, unresponsive opioid overdose, "
  + "found with paraphernalia. He was apneic, we've been bagging him and gave naloxone, he's responding now. "
  + "Sats 97, pulse 88, pressure 128 over 80. Critical. ETA 8 minutes.";
const RECORD = {
  observed: { pr: { value: 88 }, bp: { value: "128/80" }, spo2: { value: 97 } },
  treatments: [{ id: "bvm" }, { id: "naloxone" }],
  age: 38, sex: "male", complaint: "found unresponsive with slow breathing", hospital: "Valley General Hospital",
};

// 1. What a patch conveys.
{
  const p = parseRadioReport(GOOD);
  check("age, sex and ETA are read off the words", p.age === 38 && p.sex === "male" && p.eta === 8, `${p.age} ${p.sex} eta ${p.eta}`);
  check("the problem, the treatment and the severity are all heard",
    p.tags.has("unresponsive") && p.tags.has("opioid") && p.tags.has("apneic") && p.tags.has("ventilating")
    && p.tags.has("naloxoneGiven") && p.tags.has("vitals") && p.tags.has("critical"));
  const bare = parseRadioReport("Medic 12 inbound, see you in a few.");
  check("a patch that says nothing about the patient conveys nothing about the patient",
    !bare.tags.has("unresponsive") && !bare.tags.has("opioid") && bare.age === null, [...bare.tags].join(","));
  check("an empty patch is empty", parseRadioReport("   ").empty && parseRadioReport("").empty);
  // The parser is a vocabulary, not an understanding, and says so: words it does not hold do not count.
  check("something real said in words the vocabulary does not hold counts as unsaid",
    !parseRadioReport("He is circling the drain").tags.has("critical"));
}

// 2. What the bay has waiting, and how long the team takes.
{
  const full = parseRadioReport(GOOD);
  const prep = hospitalPrep(full);
  check("a full patch gets the resuscitation room, an airway kit, naloxone and a team",
    ["resus", "airway", "naloxone", "team", "monitor", "bed"].every((k) => prep.includes(k)), prepLabels(prep).join(", "));
  check("and the bay is standing by when the doors open", bayDelay(full) === BAY_DELAY_S.full);
  const none = parseRadioReport("");
  check("no patch gets nothing waiting", hospitalPrep(none).length === 0);
  check("and the team meets the patient cold", bayDelay(none) === BAY_DELAY_S.none, `${bayDelay(none)} s`);
  const partial = parseRadioReport("Inbound with an unresponsive male.");
  check("a partial patch is in between", bayDelay(partial) > BAY_DELAY_S.full && bayDelay(partial) < BAY_DELAY_S.none, `${bayDelay(partial)} s`);
  check("a patch that never mentions an opioid brings no naloxone to the bay",
    !hospitalPrep(parseRadioReport("Inbound with a 50 year old man, chest pain, stable, ETA 5")).includes("naloxone"));
}

// 3. The report against the record: said, left out, claimed with nothing behind it.
{
  const g = reportGaps(parseRadioReport(GOOD), RECORD);
  check("a full patch leaves nothing out and claims nothing unsupported",
    g.missed.length === 0 && g.unsupported.length === 0, `missed ${g.missed.join(",")} unsupported ${g.unsupported.join(",")}`);
  const quiet = reportGaps(parseRadioReport("38 year old male, unresponsive, critical, ETA 8"), RECORD);
  check("a patch that never mentions the bagging or the naloxone is marked as leaving them out",
    quiet.missed.includes("ventilating") && quiet.missed.includes("naloxoneGiven"), quiet.missed.join(","));
  const liar = reportGaps(parseRadioReport("38 year old male, unresponsive, gave naloxone, critical, ETA 8"), { ...RECORD, treatments: [] });
  check("saying naloxone was given when it was not is on the record as unsupported",
    liar.unsupported.includes("naloxoneGiven"), liar.unsupported.join(","));
}

// 4. The reference patch, built from the record and nothing else.
{
  const ref = referenceReport({ ...RECORD, etaMin: 8 });
  check("the reference names who, what, the vitals measured and what was given",
    /38 year old male/.test(ref) && /found unresponsive/.test(ref) && /spo2 97/.test(ref)
    && /naloxone/.test(ref) && /bag-mask ventilation/.test(ref), ref);
  const bareRef = referenceReport({ complaint: "found unresponsive" });
  check("with nothing measured and nothing given, the reference claims neither",
    !/Vitals/.test(bareRef) && !/Given/.test(bareRef), bareRef);
}

// 5. The grade: the rule, which stands in whenever the model cannot or will not.
{
  const good = ruleGrade(GOOD, RECORD, "typed");
  check("a full typed patch scores high", good.score >= 90, `${good.score}`);
  const bare = ruleGrade("Medic 12 inbound, see you in a few.", RECORD, "typed");
  check("a patch that says nothing scores low", bare.score <= 25, `${bare.score}`);
  check("and names what it left out", bare.missing.includes("what is wrong"), bare.missing.join(", "));
  check("an empty patch is nothing", ruleGrade("", RECORD).score === 0);
  const claimed = ruleGrade(GOOD, { ...RECORD, treatments: [] }, "typed");
  check("claiming what was never done costs more than leaving it out",
    claimed.score < good.score, `${claimed.score} against ${good.score}`);
  // A call where nothing was done loses nothing for not reporting treatment.
  const nothingDone = ruleGrade("38 year old male, unresponsive, critical, ETA 8", { age: 38, sex: "male", treatments: [], observed: {} }, "typed");
  check("a call with nothing given and nothing measured is not marked for reporting neither", nothingDone.score === 100, `${nothingDone.score}`);
}

// 6. A dictated patch is judged more gently.
{
  const words = "thirty eight year old male unresponsive opioid overdose we bagged him and gave narcan critical";
  const typed = ruleGrade(words, RECORD, "typed"), spoken = ruleGrade(words, RECORD, "speech");
  check("the same words score higher dictated than typed", spoken.score > typed.score, `${spoken.score} against ${typed.score}`);
  check("and the gap is the ETA the transcript dropped plus the allowance",
    spoken.score - typed.score >= SPEECH_ALLOWANCE, `${spoken.score - typed.score} points`);
  check("a dictated patch is not forgiven for saying nothing",
    ruleGrade("uh medic twelve inbound", RECORD, "speech").score <= 30);
}

// 7. The model's answer, and what happens when it is not one.
{
  check("a JSON grade is read", parseGrade('{"score": 82, "missing": ["the ETA"], "good": ["the airway"]}').score === 82);
  check("a grade outside the scale is clamped", parseGrade('{"score": 160}').score === 100 && parseGrade('{"score": -5}').score === 0);
  check("prose is not a grade", parseGrade("That was a pretty good report, I would say about 80.") === null);
  check("neither is nothing", parseGrade("") === null && parseGrade(null) === null);
  check("a grade with no score is not a grade", parseGrade('{"missing": ["everything"]}') === null);

  // What a real model puts around its answer. Each of these was measured against the old single
  // greedy match from the first brace to the last: the three with a stray brace or a second object
  // parsed as nothing and threw a usable grade away.
  check("a fenced block is read", parseGrade('```json\n{"score": 78, "missing": [], "good": []}\n```')?.score === 78);
  check("so is one with prose around it", parseGrade('Here is my grade.\n\n{"score": 78}\n\nLet me know.')?.score === 78);
  check("a brace in the prose before it no longer eats it",
    parseGrade('The grade {out of 100} is:\n{"score": 78}')?.score === 78);
  check("nor does one after it", parseGrade('{"score": 78}\nNote: the {ETA} was missing.')?.score === 78);
  check("a model that thinks in the open is read by its last answer",
    parseGrade('{"thinking": "they named the age"}\n{"score": 78}')?.score === 78
    && parseGrade('{"score": 10}\n{"score": 78}')?.score === 78);
  check("a trailing comma is forgiven", parseGrade('{"score": 78, "missing": [], "good": [],}')?.score === 78);
  check("a brace inside a reason does not end the object early",
    parseGrade('{"score": 78, "missing": ["the ETA {never given}"]}')?.missing[0] === "the ETA {never given}");
  check("a fraction is read as a percentage, which is the only reading it has",
    normalizeScore(0.78) === 78 && parseGrade('{"score": 0.78}')?.score === 78);
  check("and a whole 0 or 1 is left alone, because a report can be worth that",
    normalizeScore(1) === 1 && normalizeScore(0) === 0);
  check("still nothing out of prose alone, so the rule stands in",
    parseGrade("The report was good, about 78 out of 100.") === null);
  check("the scan finds each object and skips a brace in a string",
    jsonObjects('{"a": 1} and {"b": "{"} tail').length === 2
    && jsonObjects("none here").length === 0);
  check("a nested object is one candidate, not two",
    jsonObjects('{"score": 1, "by": {"model": true}}').length === 1);
  const prompt = gradePrompt(GOOD, referenceReport(RECORD), "speech");
  check("a dictated patch tells the model to judge the content and not the wording",
    /spoken and transcribed/.test(prompt) && /generous/.test(prompt));
  check("a typed one does not", !/generous/.test(gradePrompt(GOOD, "x", "typed")));
}

// 8. Grading end to end: the model when it answers, the rule when it does not.
{
  const run = async () => {
    const byModel = await gradeRadioReport({ text: GOOD, record: RECORD, judge: async () => '{"score": 71, "missing": ["the ETA"]}' });
    check("the model's grade is used when it answers", byModel.score === 71 && byModel.by === "model");
    const thrown = await gradeRadioReport({ text: GOOD, record: RECORD, judge: async () => { throw new Error("no model"); } });
    check("the rule stands in when the model cannot be reached", thrown.by === "rule" && thrown.score >= 90, `${thrown.score}`);
    const junk = await gradeRadioReport({ text: GOOD, record: RECORD, judge: async () => "I think that was fine." });
    check("and when it answers with something that is not a grade", junk.by === "rule");
    const noModel = await gradeRadioReport({ text: GOOD, record: RECORD });
    check("with no model at all the rule grades it", noModel.by === "rule" && noModel.score >= 90);
    check("every grade carries the reference it was judged against", /38 year old male/.test(noModel.reference));
    const empty = await gradeRadioReport({ text: "  ", record: RECORD, judge: async () => '{"score": 99}' });
    check("an empty patch is never handed to the model", empty.score === 0 && empty.by === "rule");
    return true;
  };
  await run();
}

// 9. The wiring: when a patch may be given, and what it does to the bay.
{
  const tr = createTransport({ map: SLICE_MAP });
  check("no patch before the truck is rolling", tr.radioIn(10, GOOD) === false && tr.radio === null);
  tr.loadPatient(20);
  check("nor while loading", tr.radioIn(25, GOOD) === false);
  tr.depart(30);
  check("keying the mic and saying nothing is not a patch", tr.radioIn(35, "   ") === false && tr.radio === null);
  check("a patch goes through once rolling", tr.radioIn(40, "Inbound with an unresponsive male.") === true);
  check("and a second patch replaces the first", tr.radioIn(60, GOOD) === true && tr.radio.eta === 8);
  // Arrival: the bay reflects what was called in.
  const bay = tr.hospital.bay;
  tr.update(0.1, 200, { x: bay.x, y: bay.y, vx: 0, vy: 0 });
  check("the team is standing by after a full patch", tr.state.teamReadyAt === 200, `${tr.state.teamReadyAt}`);
  check("and the bay has what the patch called for", tr.state.prep.includes("naloxone") && tr.state.prep.includes("resus"), tr.state.prep.join(", "));
  check("the wait is on the record", tr.times()["team waiting"] === 0);

  const coldLog = [];
  const cold = createTransport({ map: SLICE_MAP, log: coldLog });
  cold.loadPatient(20); cold.depart(30);
  cold.update(0.1, 200, { x: bay.x, y: bay.y, vx: 0, vy: 0 });
  check("with no patch at all nobody is expecting them", cold.state.prep.length === 0);
  check("and the patient waits on the team", cold.times()["team waiting"] === BAY_DELAY_S.none, `${cold.times()["team waiting"]} s`);
  check("the player is told nobody is expecting them", coldLog.some((l) => /Nobody is expecting you/.test(l.text)), coldLog.map((l) => l.text).join(" | "));
  // Handing over is never blocked: the player can always talk, and the record says who was there.
  cold.giveHandoff(210, "38 year old male, opioid overdose.");
  check("the handoff still happens before the team is assembled", cold.state.phase === "handoff");
  check("and the record says the team was still arriving", coldLog.some((l) => /one nurse/.test(l.text)), coldLog.at(-1)?.text);
}

// --- A model reads the gaps, where a gap is about to be said out loud ---------------------------
// The keyword table cannot carry every way a medic words a thing. Where a gap only costs points
// that is tolerable; where the receiving team is about to ask about it, it means asking about what
// the crew plainly said. judgeReportGaps clears those and nothing else.
{
  const REC = {
    observed: { HR: { value: "48" } },
    treatments: [{ id: "bvm" }, { id: "naloxoneIN" }, { id: "iv" }],
    age: 32, sex: "male",
  };
  const gapsFor = (t) => reportGaps(parseRadioReport(t), REC);
  const yes = (nums) => async () => JSON.stringify({ said: nums });

  // Measured: the table has "bagging" and "bag mask", so this real wording misses the ventilation,
  // and "pulse 48" misses the vitals because the table carries "pulse of".
  const plain = "32 year old male, out cold from an overdose, we have been breathing for him the whole way, pulse 48, gave him Narcan, five out.";
  const raw = gapsFor(plain);
  check("the keyword reading misses a plainly worded breath",
    raw.missed.includes("ventilating") && raw.missed.includes("vitals"), raw.missed.join(","));

  const read = await judgeReportGaps({ said: plain, gaps: raw, judge: yes([1, 4]) });
  check("a model clears the ones it finds in the words",
    !read.missed.includes("ventilating") && !read.missed.includes("vitals"), read.missed.join(","));
  check("and leaves the rest alone", read.missed.includes("airway") && read.missed.includes("access"),
    read.missed.join(","));
  check("what it cleared moves to what was said",
    (read.said ?? []).includes("ventilating") && read.by === "model", (read.said ?? []).join(","));

  const prompt = gapPrompt(plain, raw.missed);
  check("the prompt numbers the gaps and asks for numbers back",
    /1\. that the patient was being ventilated/.test(prompt) && /"said":\[numbers\]/.test(prompt));

  // A claim the record does not hold is never put to it: that is a fact about the record.
  // The record holds no line here, so the claim is genuinely unsupported and there is something to
  // leave alone: with the iv in the record it would pass on an empty list, for the wrong reason.
  const liarRec = { ...REC, treatments: [{ id: "bvm" }, { id: "naloxoneIN" }] };
  const liarText = "32 year old male, unresponsive, HR 48, we got a line in, five out.";
  const liar = reportGaps(parseRadioReport(liarText), liarRec);
  check("a claim the record does not hold is on the unsupported list",
    liar.unsupported.includes("access"), liar.unsupported.join(","));
  const afterLiar = await judgeReportGaps({ said: liarText, gaps: liar, judge: yes([1, 2, 3, 4, 5]) });
  check("the unsupported list is untouched whatever it answers",
    afterLiar.unsupported.join(",") === liar.unsupported.join(","), afterLiar.unsupported.join(","));

  // With no model, or a model that says nothing usable, the keyword reading stands exactly as it was.
  const none = await judgeReportGaps({ said: plain, gaps: raw, judge: null });
  check("no model leaves the gaps as they were",
    none.missed.join(",") === raw.missed.join(",") && none.by === undefined, none.missed.join(","));
  for (const [what, answer] of [
    ["prose with no JSON", async () => "The medic did mention the breathing."],
    ["a number out of range", async () => '{"said":[9]}'],
    ["an answer that is not a list", async () => '{"said":"the first one"}'],
    ["a judge that throws", async () => { throw new Error("no model"); }],
  ]) {
    const back = await judgeReportGaps({ said: plain, gaps: raw, judge: answer });
    check(`${what} leaves the gaps as they were`, back.missed.join(",") === raw.missed.join(","), back.missed.join(","));
  }
  const empty = await judgeReportGaps({ said: plain, gaps: raw, judge: yes([]) });
  check("an empty answer leaves the gaps as they were", empty.missed.join(",") === raw.missed.join(","));

  const blank = await judgeReportGaps({ said: "   ", gaps: raw, judge: yes([1]) });
  check("a blank report is not put to a model", blank.missed.join(",") === raw.missed.join(","));
}


// ---------------------------------------------------------------------------
// What the crew found on scene, and whether leaving it out is noticed. Until this was wired the
// record the patch is graded against held no findings at all, so a player who searched the
// apartment and found the bottle got nothing for saying so and nothing for keeping it quiet.
{
  const BOTTLE = [{ what: "scene:medications", text: "A pharmacy bottle in his name: oxycodone 5 mg." }];
  const base = { ...RECORD, findings: BOTTLE };
  const quiet = reportGaps(parseRadioReport(GOOD), base);
  check("found the bottle and never said what he took", quiet.missed.includes("what they took"),
    quiet.missed.join(","));
  const named = reportGaps(parseRadioReport(GOOD + " There was an oxycodone bottle in the cabinet."), base);
  check("naming the drug closes it", !named.missed.includes("what they took"));
  // Specificity: a crew who searched nothing is not asked about what they did not find.
  const nothing = reportGaps(parseRadioReport(GOOD), { ...RECORD, findings: [] });
  check("nothing found, nothing asked", !nothing.missed.includes("what they took"));
  // A bottle of tea is not a clue. The table records those with what: null, so no scene finding.
  const dull = reportGaps(parseRadioReport(GOOD), { ...RECORD, findings: [{ what: "scene:lastSeen",
    text: "A delivery receipt printed at 6:48 PM." }] });
  check("the receipt asks about the time, not the drug", !dull.missed.includes("what they took")
    && dull.missed.includes("when they were last seen"), dull.missed.join(","));
  const timed = reportGaps(parseRadioReport(GOOD + " Last seen about seven."), { ...RECORD,
    findings: [{ what: "scene:lastSeen", text: "A receipt printed at 6:48 PM." }] });
  check("saying when he was last seen closes it", !timed.missed.includes("when they were last seen"));

  // The concentrator beside the chair and the dialysis card are the other thing the team cannot
  // work out from the patient: what is already running at home.
  const HOME = [{ what: "scene:treatment", text: "An oxygen concentrator, the dial set at two liters." }];
  const mute = reportGaps(parseRadioReport(GOOD), { ...RECORD, findings: HOME });
  check("found the concentrator and never said so", mute.missed.includes("their treatment at home"),
    mute.missed.join(","));
  const told = reportGaps(parseRadioReport(GOOD + " He has a concentrator at home."), { ...RECORD, findings: HOME });
  check("saying what is running at home closes it", !told.missed.includes("their treatment at home"));
  // And saying it that way is not read as a claim that the crew put him on oxygen.
  check("a concentrator at home is not a claim that oxygen was given",
    !told.unsupported.includes("oxygen"), told.unsupported.join(","));

  // Pupils are two-sided, because the only way to know them is to have looked.
  const looked = [{ what: "pupils", text: "Pinpoint, barely reactive." }];
  const unsaid = reportGaps(parseRadioReport(GOOD), { ...RECORD, findings: looked });
  check("checked his pupils and never passed them on", unsaid.missed.includes("pupils"));
  const said = reportGaps(parseRadioReport(GOOD + " Pupils are pinpoint."), { ...RECORD, findings: looked });
  check("saying the pupils closes it", !said.missed.includes("pupils") && !said.unsupported.includes("pupils"));
  const claimed = reportGaps(parseRadioReport(GOOD + " Pupils are pinpoint."), { ...RECORD, findings: [] });
  check("claiming pupils nobody checked is challenged", claimed.unsupported.includes("pupils"));
  // One-directional on purpose: the family can say what he took, and nothing writes that down.
  check("naming a drug with no bottle found is not called a claim out of nothing",
    !reportGaps(parseRadioReport(GOOD + " The daughter says oxycodone."), { ...RECORD, findings: [] })
      .unsupported.includes("what they took"));

  // The reference the model grades against has to describe the same scene, or a medic who found
  // the bottle and correctly said so is marked against a patient who had no apartment around him.
  const ref = referenceReport({ ...RECORD, findings: [...BOTTLE, ...looked] });
  check("the reference describes what was found", ref.includes("oxycodone"), ref.slice(-90));
  check("and what was examined", ref.includes("Pinpoint"), ref.slice(-90));
  check("a scene nobody searched leaves the reference as it was",
    !referenceReport({ ...RECORD, findings: [] }).includes("On scene"));

  // Every gap the reader can raise has to have words in the bay, or it is computed and never
  // spoken. This is the check that would have caught the new labels being dropped there.
  const raised = new Set();
  for (const f of [BOTTLE, looked, [{ what: "scene:lastSeen", text: "x" }], []])
    for (const m of reportGaps(parseRadioReport("Medic 12 inbound."), { ...RECORD, findings: f }).missed)
      raised.add(m);
  const noWords = [...raised].filter((m) => !BAY_SILENT.has(m) && !QUESTIONS[m]);
  check("the bay has words for every gap it raises", noWords.length === 0, noWords.join(","));
  // What the bay keeps quiet about is a decision, not a gap in the table: the ETA is answered by
  // the crew standing there, and the age and the sex are on the trolley in front of them.
  check("what the bay can see or has been told, it does not ask",
    ["eta", "age", "sex"].every((t) => BAY_SILENT.has(t) && !QUESTIONS[t]));
}


// ---------------------------------------------------------------------------
// The wiring itself, through the real transport panel rather than the reading underneath it: the
// record the panel builds is a closure, so the only honest way to see what is in it is to send a
// patch and read what the grader was handed. A small DOM stands in for the browser, the same way
// five other checks in this directory do it; nothing here answers a question the panel decides.
{
  const el = (tag = "div") => { const o = { tag, style: {}, dataset: {}, classList: { add() {}, remove() {}, toggle() {} },
    children: [], textContent: "", value: "", disabled: false, hidden: false, className: "",
    append(...k) { o.children.push(...k); }, appendChild(k) { o.children.push(k); },
    addEventListener() {}, remove() {}, focus() {}, setAttribute() {}, querySelector: () => null };
    return o; };
  globalThis.document = { createElement: (tag) => el(tag), body: el(), head: el(), documentElement: el(),
    querySelector: () => null };
  const deep = (node, tag) => node?.tag === tag ? node
    : (node?.children ?? []).reduce((hit, k) => hit ?? deep(k, tag), null);
  globalThis.window ??= { addEventListener() {}, matchMedia: () => ({ matches: false, addEventListener() {} }) };
  const { createTransportUi } = await import("../sim3d/call/transportUi.js");

  const events = [
    { t: 10, kind: "finding", what: "scene:medications", text: "A pharmacy bottle: oxycodone 5 mg." },
    { t: 20, kind: "finding", what: "pupils", text: "Pinpoint, barely reactive." },
  ];
  let handed = null;
  const mount = el();
  const t = createTransport({ map: SLICE_MAP, now: () => 0 });
  const ui = createTransportUi({ transport: t, observed: () => ({}), events, now: () => 300, mount,
    patient: { age: 38, sex: "male", chiefComplaint: "unresponsive" }, conclude: () => {},
    judge: async (prompt) => { handed = prompt; return '{"score":70}'; } });
  t.loadPatient(10); t.depart(20);
  check("the panel opens the patch on the way in", ui.openRadio() !== false, t.state.phase);
  const box = deep(mount, "textarea");
  check("the panel has a box to type the patch into", !!box);
  if (box) box.value = "Valley General, medic 12 inbound with a 38 year old male, unresponsive. ETA 8.";
  ui.sendRadio();
  await new Promise((r) => setTimeout(r, 0));
  check("the grader is handed the scene the crew searched", !!handed && handed.includes("oxycodone"),
    handed ? "prompt built" : "nothing handed to the judge");
  check("and the exam they did", !!handed && handed.includes("Pinpoint"));
}

// --- The hospital reads the patch back ----------------------------------------------------------
{
  const say = (text) => radioReadback(parseRadioReport(text));
  const full = say(GOOD);
  check("a full patch is read back with who, what, treatment, numbers, severity and ETA",
    ["38-year-old male", "nresponsive", "overdose", "apneic", "ssisted ventilation", "naloxone given",
      "Sats 97", "pulse 88", "BP 128 over 80", "Critical", "ETA 8 minutes"].every((k) => full.includes(k)), full);
  check("nothing that was not said is read back",
    say("Inbound with a 50 year old man, chest pain.") === "Copy. 50-year-old male. Chest pain.", say("Inbound with a 50 year old man, chest pain."));
  const denied = say("50 year old female, no chest pain, denies trauma, no narcan given, unable to get an IV.");
  check("what was denied or failed is not read back as present", denied === "Copy. 50-year-old female.", denied);
  const home = say("On home oxygen, history of seizures, IV drug use.");
  check("home treatment and history are not read back as ours", home === "Copy. History of seizures.", home);
  check("a number is only read back beside its own name",
    say("Sats 82, respirations of 4.") === "Copy. Sats 82, respirations 4.", say("Sats 82, respirations of 4."));
  check("naloxone that was only mentioned is not read back as given", say("Drawing up narcan.") === "Copy. Naloxone.", say("Drawing up narcan."));
  check("a change the medic reported is not read back as the old state",
    say("No longer apneic, not responding to naloxone.") === "Copy, you're inbound.", say("No longer apneic, not responding to naloxone."));
  check("a patch with nothing about the patient gets a bare copy", say("Medic 12 coming to you.") === "Copy, you're inbound.", say("Medic 12 coming to you."));
  check("an empty patch gets no readback", say("  ") === "");

  const log = [];
  const tr = createTransport({ map: SLICE_MAP, log });
  tr.loadPatient(20); tr.depart(30);
  tr.radioIn(40, "Inbound with an unresponsive male.");
  check("the readback reaches the run log under the hospital's name",
    log.at(-1)?.text === `${tr.hospital.name}: "${tr.state.readback}"` && /nresponsive/.test(tr.state.readback), log.at(-1)?.text);
  tr.radioIn(60, "Patient has <b>chest pain</b> & is stable.");
  check("no markup from the player reaches the log", !/[<&]/.test(tr.state.readback), tr.state.readback);
}

console.log(`${pass} passed, ${fail} failed`);
