// verifyHandoffScore.mjs: the bedside handoff scored against what mattered for that patient
// (src/sim3d/call/handoffScore.js), and what the shift score does with it.
//   node src/scripts/verifyHandoffScore.mjs
import { scoreHandoff, handoffLines, NEEDS } from "../sim3d/call/handoffScore.js";
import { STAGING } from "../sim3d/call/scenario3d.js";
import { SCEN } from "../data/scenarios.js";
import { rateCall, HANDOFF_WEIGHT } from "../sim3d/shift/shiftScore.js";
import { createTransport } from "../sim3d/call/transport.js";
import { SLICE_MAP } from "../sim3d/world/maps/sliceMap.js";

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };
const show = (r) => `${r.score}; missed: ${r.missed.join(", ")}`;

const GIVEN = [{ id: "bvm" }, { id: "naloxone_in" }];
const od = (said, o = {}) => scoreHandoff({ scen: "od", said, treatments: GIVEN, ...o });
const NALOXONE = "the naloxone you gave", BAG = "that you breathed for the patient", VITALS = "vital signs, with numbers";

console.log("== every hand-staged case has a row, and a real report can say all of it");
// One report per case, in the words a crew would use, built from the scenario's own facts.
const FULL = {
  od: "24 year old male, found unresponsive and barely breathing by his friend. Opioid overdose, pinpoint pupils, needle beside him. There were pills on the table too. HR 52, sats 78.",
  respArrest: "24 year old female, unresponsive with agonal breathing. Fever and cough for days. Crackles on the right. Allergic to Augmentin. HR 130, BP 88/50.",
  panicAttackHyperventilation: "27 year old female, breathing very fast since an argument with her ex on the phone. Hands tingling and cramping. She gets panic attacks, no heart or lung problems. Sats 99, HR 110.",
  benignFaint: "19 year old male, passed out while shouting at a video game. Came right back around, no confusion. Hasn't eaten much today. BP 112/70.",
  chronicBackPain: "58 year old male with chronic low back pain, worse today after moving boxes. No numbness or weakness in the legs. Took ibuprofen this morning. BP 138/84.",
  testicularTorsion: "16 year old male, sudden severe testicular pain, started about 45 minutes ago. Vomited once. No trauma. HR 112.",
  hyperkalemiaMissedDialysis: "58 year old male, dialysis patient who skipped his Friday session. Weak since yesterday. Peaked T waves, worried about his potassium. HR 60.",
  hypothyroidSluggish: "62 year old female, tired and sluggish for weeks, cold all the time. Heart rate is 54. No medications, has not seen a doctor in a while.",
  copdExacerbationCall: "66 year old male with COPD, short of breath, worse for three days. Thick yellow sputum. Wheezing all over. Takes albuterol, home oxygen at night. Sats 86.",
  symptomaticBradycardia: "82 year old female, dizzy and weak for two days. Pulse is 36. No beta blockers, only a baby aspirin. Pale and cool. BP 86/50.",
  pleuralEffusionCall: "68 year old female, short of breath for weeks, much worse today. Stage four lung cancer, had fluid drained once before. Absent breath sounds at the right base. Sats 87.",
  deepVeinThrombosis: "63 year old female, right calf swollen and painful for two days. Long flight last week, knee surgery a month ago. Denies chest pain or shortness of breath. HR 88.",
  bowelObstruction: "67 year old female, crampy belly pain in waves, vomiting, no bowel movement in three days. Gallbladder surgery years ago. Belly distended. BP 104/60.",
  firstDegreeAVBlock: "76 year old female, tripped on a rug and fell. Did not pass out. Hip is a little sore. Known first degree block, her medication list is here. HR 70.",
  covidPneumonia: "61 year old female, COVID positive five days ago. Sats 82 on room air, but she says she feels fine. Crackles at both bases. Takes a blood pressure pill.",
};
// A case played at a place (world/places/) without a list of its own is scored on the general one.
for (const scen of Object.keys(STAGING).filter((k) => NEEDS[k] || !STAGING[k].place)) {
  check(`${scen}: has its own row, for a case that exists`, !!SCEN[scen] && NEEDS[scen]?.length >= 3);
  const full = scoreHandoff({ scen, said: FULL[scen] });
  check(`${scen}: a full report scores 100`, full.score === 100 && full.missed.length === 0, show(full));
  const bare = scoreHandoff({ scen, said: "Here is your patient. Any questions?" });
  check(`${scen}: a report that says nothing scores 0`, bare.score === 0 && bare.said.length === 0, bare.said.join(", "));
  // Another case's report must not pass for this one's. The closest pair really does share facts:
  // two patients with a slow pulse and no medicines.
  const others = Object.entries(FULL).filter(([k]) => k !== scen).map(([k, t]) => [k, scoreHandoff({ scen, said: t }).score]);
  const worst = others.sort((a, b) => b[1] - a[1])[0];
  check(`${scen}: no other patient's report passes for it`, worst[1] <= 70, `closest ${worst[0]} at ${worst[1]}`);
}

console.log("== it does not matter whether the crew found it");
{
  const r = scoreHandoff({ scen: "respArrest", said: "24 year old female, unresponsive, fever and cough for days, HR 130." });
  check("an allergy nobody asked about is still missed", r.missed.includes("the Augmentin allergy"), show(r));
  const heavy = scoreHandoff({ scen: "od", said: FULL.od.replace("Opioid overdose, ", "") });
  const light = scoreHandoff({ scen: "od", said: FULL.od.replace(" There were pills on the table too.", "") });
  check("leaving out the bigger thing costs more", heavy.score < light.score && light.score < 100, `${heavy.score} / ${light.score}`);
}

console.log("== treatments actually given");
{
  const quiet = od(FULL.od);
  check("given and not said is missed", quiet.missed.includes(NALOXONE) && quiet.missed.includes(BAG), show(quiet));
  const told = od(`${FULL.od} We bagged him and gave 4 of Narcan.`);
  check("given and said is heard", told.score === 100, show(told));
  check("not given is not asked for", !scoreHandoff({ scen: "od", said: FULL.od }).missed.length);
  const failed = scoreHandoff({ scen: "od", said: FULL.od, treatments: [{ id: "npa", seated: false }, { id: "ppe" }] });
  check("a tube that never went in, and gloves, are not treatments", failed.score === 100, show(failed));
  check("one bag is one item, not an airway as well", quiet.missed.length === 2, show(quiet));
  const aspirin = scoreHandoff({ scen: "od", said: FULL.od, treatments: [{ id: "aspirin" }] });
  check("any other drug goes by its name", aspirin.missed.join() === "the aspirin you gave"
    && scoreHandoff({ scen: "od", said: `${FULL.od} Aspirin given.`, treatments: [{ id: "aspirin" }] }).score === 100, show(aspirin));
  const home = scoreHandoff({ scen: "copdExacerbationCall", said: FULL.copdExacerbationCall, treatments: [{ id: "o2nc" }] });
  check("home oxygen is not the oxygen the crew gave", home.missed.join() === "the oxygen you gave", show(home));
}

console.log("== saying it did not happen is not saying it did");
for (const t of ["No naloxone given.", "Naloxone was not given.", "We did not give naloxone.", "We never gave him naloxone.",
  "We didn't give him any Narcan.", "We didn\u2019t give Narcan."])
  check(`"${t}"`, od(`${FULL.od} We bagged him. ${t}`).missed.includes(NALOXONE));
for (const t of ["Not breathing, gave naloxone.", "He was not breathing and we gave naloxone.", "No IV, naloxone 4 mg in the nose.", "No response to naloxone.", "He didn't respond to the Narcan."])
  check(`but "${t}" does`, od(`${FULL.od} We bagged him. ${t}`).said.includes(NALOXONE));
check("a denied finding is not a finding", scoreHandoff({ scen: "respArrest", said: "No fever." }).missed.includes("days of fever"));
check("where the fact is a no, the no is what counts",
  scoreHandoff({ scen: "deepVeinThrombosis", said: "No chest pain." }).said.includes("no chest pain or trouble breathing"));

console.log("== vital signs need a number");
check("a number counts", od("Pulse is 48").said.includes(VITALS));
check("a word does not", od("Vitals were bad, pulse slow").missed.includes(VITALS));

console.log("== clipped radio English");
check("a counted breathing rate says how bad the breathing was", od("Resps 4 on arrival.").said.includes("unresponsive and barely breathing when found")
  && od("Resps 14 on arrival.").missed.includes("unresponsive and barely breathing when found"));

console.log("== answers to the team's questions count");
{
  const ask = (about, answer, said = FULL.od) => od(said, { asked: [{ about, answer }] });
  check("a short answer counts for what was asked", ask("naloxoneGiven", "Yes, 4 milligrams in the nose").said.includes(NALOXONE));
  check("a no does not", ask("naloxoneGiven", "No").missed.includes(NALOXONE));
  check("nor does not knowing", ask("naloxoneGiven", "I don't know").missed.includes(NALOXONE));
  check("nor silence", ask("naloxoneGiven", "").missed.includes(NALOXONE));
  check("asked if he breathed without help, no is the answer", ask("ventilating", "No, not at all").said.includes(BAG));
  check("and yes is not", ask("ventilating", "Yes").missed.includes(BAG) && ask("ventilating", "Not sure").missed.includes(BAG));
  check("an answer can carry a fact nobody asked about", ask("naloxoneGiven", "Yes. There were pills too.", "Unresponsive.").said.some((l) => /pills/.test(l)));
  check("numbers given in an answer count", ask("vitals", "48 and 88 over 50", "Unresponsive.").said.includes(VITALS)
    && ask("vitals", "Not great", "Unresponsive.").missed.includes(VITALS));
}

console.log("== a case with no row");
{
  const g = (said, o = {}) => scoreHandoff({ scen: "noSuchCase", complaint: "crushing chest pain", said, ...o });
  check("gets what was wrong, the exam and the vitals", g("").missed.length === 3 && g("").score === 0, show(g("")));
  const full = g("Chest pain for an hour, skin pale, BP 150/90.");
  check("and can be answered in full", full.score === 100, show(full));
  check("with treatments on top", g("Chest pain, pale, BP 150/90.", { treatments: [{ id: "o2nrb" }] }).missed.join() === "the oxygen you gave");
  check("a name off the object's prototype is not a row", scoreHandoff({ scen: "constructor", said: "" }).score === 0);
  check("called with nothing it still answers", scoreHandoff().score === 0);
}

console.log("== the player's lines");
{
  const labels = [...Object.values(NEEDS).flat().map((n) => n.label), ...handoffLines(od("pulse 48")), ...od("").missed];
  check("no em dashes", labels.every((l) => !/\u2014/.test(l)));
  check("a perfect handoff lists nothing missed", handoffLines({ score: 100, said: ["x"], missed: [] }).length === 2);
}

console.log("== the shift score");
{
  const base = { kind: "ems", vitals: { hr: 80, sbp: 120, spo2: 98, rr: 14 }, measured: ["pr", "bp", "spo2"], impression: "x", correct: true,
    findings: 2, handoff: true, radio: { score: 100 }, chart: { score: 100 } };
  const at = (score, o = {}) => rateCall({ ...base, handoffScore: { score }, ...o });
  const old = rateCall(base), none = rateCall({ ...base, handoff: false });
  const GAP = /the handoff left out what mattered/;
  check("a full handoff is worth what it was", at(100).practice === old.practice && old.practice - none.practice === HANDOFF_WEIGHT);
  check("a result with no score keeps its points and has no gap", old.practice === 100 && !old.gaps.some((g) => GAP.test(g)));
  check("half of what mattered is worth about half", at(50).practice === old.practice - 3, `${at(50).practice}`);
  check("a poor one is named, a fair one is not", at(59).gaps.some((g) => GAP.test(g)) && !at(60).gaps.some((g) => GAP.test(g)));
  const silent = { bayAsked: { asked: 2, unanswered: 2 } };
  check("an empty one, met with silence, still beats none", at(0, silent).practice > none.practice, `${at(0, silent).practice} / ${none.practice}`);
  check("and silence still costs a full one its 6", at(100, silent).practice === old.practice - 6);
  check("no handoff at all has its own gap only", !none.gaps.some((g) => GAP.test(g)));
  check("a patrol call is not scored on one", !rateCall({ ...base, kind: "patrol", handoffScore: { score: 0 } }).gaps.some((g) => GAP.test(g)));
}

console.log("== on the screen, and only after the report is filed");
{
  const el = (tag = "div") => { const o = { tag, style: {}, dataset: {}, classList: { add() {}, remove() {}, toggle() {} },
    children: [], textContent: "", value: "", append(...k) { o.children.push(...k); }, appendChild(k) { o.children.push(k); },
    addEventListener() {}, remove() {}, setAttribute() {}, querySelector: () => null }; return o; };
  globalThis.document = { createElement: (tag) => el(tag), body: el(), head: el(), documentElement: el(), querySelector: () => null };
  globalThis.window ??= { addEventListener() {}, matchMedia: () => ({ matches: false, addEventListener() {} }) };
  const { createTransportUi } = await import("../sim3d/call/transportUi.js");
  const find = (node, ok) => ok(node) ? node : (node?.children ?? []).reduce((hit, k) => hit ?? find(k, ok), null);
  const t = createTransport({ map: SLICE_MAP, log: [], now: () => 300 });
  const mount = el();
  const ui = createTransportUi({ transport: t, observed: () => ({}), now: () => 300, mount, conclude: () => null,
    events: [{ t: 9, kind: "dose", id: "naloxone_in" }], patient: { scen: "od", age: 24, sex: "man", chiefComplaint: "unresponsive" } });
  const entry = find(mount, (n) => n.tag === "textarea"), body = find(mount, (n) => n.tag === "pre");
  const act = find(mount, (n) => n.tag === "button" && "transportAction" in n.dataset);
  t.loadPatient(10); t.depart(20);
  t.update(1, 300, { x: t.hospital.bay.x, y: t.hospital.bay.y, vx: 0, vy: 0 });
  ui.update();
  check("nothing before the report", ui.handoffScore === null && !/what mattered/.test(body.textContent));
  entry.value = "24 year old, unresponsive."; act.onclick();
  check("nor while the team is asking", ui.screen === "bay" && ui.handoffScore === null && !/what mattered/.test(body.textContent), ui.screen);
  while (ui.screen === "bay") { entry.value = /naloxone/.test(body.textContent) ? "Yes, 4 milligrams" : ""; act.onclick(); }
  check("then it is on the debrief", ui.screen === "debrief" && body.textContent.includes(`Your handoff: ${ui.handoffScore.score} of 100`)
    && /They never heard: .*pinpoint pupils/.test(body.textContent), handoffLines(ui.handoffScore).join(" | "));
  check("with the answer counted", ui.handoffScore.said.includes(NALOXONE));
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
