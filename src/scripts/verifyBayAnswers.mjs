// verifyBayAnswers.mjs: answering what the receiving team asks after the handoff. Drives the real
// transport panel (call/transportUi.js) over the small stand-in DOM the other transport checks use,
// so what is checked is the screen flow itself and not only the rules under it.
//   node src/scripts/verifyBayAnswers.mjs
import { createTransport } from "../sim3d/call/transport.js";
import { bayQuestions, answerable, bayVoiceLines } from "../sim3d/call/edStaffTalk.js";
import { rateCall, qaReview, UNANSWERED_COST } from "../sim3d/shift/shiftScore.js";
import { pron } from "../pronouns.js";
import { SLICE_MAP } from "../sim3d/world/maps/sliceMap.js";

let pass = 0, fail = 0;
const check = (name, ok, extra = "") => {
  if (ok) pass++; else fail++;
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${extra !== "" ? `  ${extra}` : ""}`);
};

const el = (tag = "div") => { const o = { tag, style: {}, dataset: {}, classList: { add() {}, remove() {}, toggle() {} },
  children: [], textContent: "", value: "", disabled: false, hidden: false, className: "",
  append(...k) { o.children.push(...k); }, appendChild(k) { o.children.push(k); },
  addEventListener() {}, remove() {}, focus() {}, setAttribute() {}, querySelector: () => null };
  return o; };
globalThis.document = { createElement: (tag) => el(tag), body: el(), head: el(), documentElement: el(),
  querySelector: () => null };
globalThis.window ??= { addEventListener() {}, matchMedia: () => ({ matches: false, addEventListener() {} }) };
const { createTransportUi, BAY_WAIT_MS } = await import("../sim3d/call/transportUi.js");

const find = (node, ok) => ok(node) ? node : (node?.children ?? []).reduce((hit, k) => hit ?? find(k, ok), null);
const tick = () => new Promise((r) => setTimeout(r, 0));

// A patient who was bagged and given naloxone, with a pulse on the record.
const BARE = "32 year old female, unresponsive, five minutes out.";
const FULL = "32 year old female, unresponsive opioid overdose, HR 48, bagged and given 4 of naloxone, five minutes out.";
function atBay({ judge = null, pr = pron({ pronouns: "she" }) } = {}) {
  const log = [];
  const t = createTransport({ map: SLICE_MAP, log, now: () => 300 });
  const mount = el();
  const events = [{ t: 5, kind: "attach", id: "bvm" }, { t: 9, kind: "dose", id: "naloxoneIN" }];
  const ui = createTransportUi({ transport: t, observed: () => ({ pr: { value: 48, at: 8 } }), events, now: () => 300, mount, judge,
    patient: { age: 32, sex: "woman", pr, chiefComplaint: "unresponsive" }, conclude: () => null });
  t.loadPatient(10); t.depart(20);
  t.update(1, 300, { x: t.hospital.bay.x, y: t.hospital.bay.y, vx: 0, vy: 0 });
  ui.update();
  const entry = find(mount, (n) => n.tag === "textarea");
  const act = find(mount, (n) => n.tag === "button" && "transportAction" in n.dataset);
  const body = find(mount, (n) => n.tag === "pre");
  const say = (text) => { entry.value = text; act.onclick(); };
  return { t, ui, log, entry, act, body, say };
}

{
  const c = atBay();
  c.say(BARE);
  check("a thin handoff is asked about before the debrief", c.ui.screen === "bay", c.ui.screen);
  check("the first question is on the screen", /^Nurse: Did she get any naloxone\?/.test(c.body.textContent), c.body.textContent);
  check("and the box is empty for the answer", c.entry.value === "");
  c.say("4 milligrams, <two> minutes ago");
  check("the second question follows", c.ui.screen === "bay" && !/naloxone/.test(c.body.textContent), c.body.textContent);
  c.say("");
  check("then the debrief", c.ui.screen === "debrief", c.ui.screen);
  check("one of two went unanswered", c.ui.bayAsked.asked === 2 && c.ui.bayAsked.unanswered === 1, JSON.stringify(c.ui.bayAsked));
  check("the debrief keeps the report as it was given", c.body.textContent.startsWith(`Your report:\n${BARE}`), c.body.textContent.slice(0, 80));
  check("the debrief shows the answer in the player's words", c.body.textContent.includes("You: 4 milligrams, <two> minutes ago"));
  check("and the question that got none", c.body.textContent.includes("(no answer)"));
  check("the run log escapes what the player typed", c.log.some((l) => l.text === 'YOU: "4 milligrams, &lt;two> minutes ago"'),
    c.log.map((l) => l.text).join(" | "));
  check("and notes the silence", c.log.some((l) => l.text === "No answer."));
}

{
  const c = atBay();
  c.say(FULL);
  check("a complete handoff goes straight to the debrief", c.ui.screen === "debrief", c.ui.screen);
  check("with nothing asked", c.ui.bayAsked.asked === 0 && !c.body.textContent.includes("Asked at the bay"));
}

{
  // A model that says everything listed was in fact said: the team asks nothing.
  let answer;
  const c = atBay({ judge: () => new Promise((r) => { answer = r; }) });
  c.say(BARE);
  check("with a model the screen waits, with nothing to answer yet", c.ui.screen === "bay" && c.act.disabled && c.body.textContent === "",
    `${c.ui.screen} ${c.act.disabled}`);
  answer('{"said":[1,2,3,4,5]}');
  await tick();
  check("a model can take the questions away", c.ui.screen === "debrief" && c.ui.bayAsked.asked === 0,
    `${c.ui.screen} ${JSON.stringify(c.ui.bayAsked)}`);
}

{
  const c = atBay({ judge: async () => { throw new Error("no model"); } });
  c.say(BARE);
  await tick();
  check("a model that fails leaves the word reading", c.ui.screen === "bay" && !c.act.disabled && /naloxone/.test(c.body.textContent), c.body.textContent);
}

{
  const real = globalThis.setTimeout;
  let fire = null;
  globalThis.setTimeout = (fn, ms, ...a) => (ms === BAY_WAIT_MS ? (fire = fn, 0) : real(fn, ms, ...a));
  const c = atBay({ judge: () => new Promise(() => {}) });
  c.say(BARE);
  globalThis.setTimeout = real;
  check("a model that never answers has a time limit", typeof fire === "function");
  fire?.();
  check("after which the team asks anyway", c.ui.screen === "bay" && !c.act.disabled && /naloxone/.test(c.body.textContent), c.body.textContent);
}

{
  const gaps = { missed: ["naloxoneGiven", "airway"], unsupported: [] };
  const line = (pronouns) => bayVoiceLines(bayQuestions({ gaps, pr: pron({ pronouns }) })).join(" / ");
  check("the questions use the patient's pronouns", /did she/i.test(line("she")) && /her airway/.test(line("she")), line("she"));
  check("singular they reads correctly", /Did they get/.test(line("they")) && /their airway/.test(line("they")), line("they"));
  const claim = bayVoiceLines(bayQuestions({ gaps: { unsupported: ["ventilating", "airway"] }, pr: pron({ pronouns: "they" }) })).join(" / ");
  check("and so do the corrections", /they have been breathing/.test(claim) && /Their mouth/.test(claim), claim);
  check("no braces reach the screen", !/[{}]/.test(line("she") + line("they") + claim));
  const moved = bayQuestions({ gaps: {}, ease: 0.5 });
  check("the remark about the move asks for no answer", moved.length === 1 && answerable(moved).length === 0);
}

{
  const base = { kind: "ems", vitals: { hr: 80, sbp: 120, spo2: 97, rr: 14 }, measured: ["pr", "bp", "spo2"],
    impression: "x", correct: true, findings: 2, handoff: true };
  const all = rateCall({ ...base, bayAsked: { asked: 2, unanswered: 0 } });
  const none = rateCall({ ...base, bayAsked: { asked: 2, unanswered: 2 } });
  check("answering everything costs nothing", all.practice === rateCall(base).practice);
  check("silence costs points", all.practice - none.practice === 2 * UNANSWERED_COST, `${all.practice} ${none.practice}`);
  check("and still beats no handoff", none.practice > rateCall({ ...base, handoff: false }).practice);
  check("the score names it", none.gaps.includes("a question from the receiving team went unanswered")
    && !all.gaps.includes("a question from the receiving team went unanswered"));
  const review = (bayAsked) => qaReview([{ ...base, scen: "od", bayAsked }], {}).paragraphs.join(" ");
  check("the written review raises it", /got no answer/.test(review({ asked: 1, unanswered: 1 })));
  check("and only then", !/got no answer/.test(review({ asked: 1, unanswered: 0 })));
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
