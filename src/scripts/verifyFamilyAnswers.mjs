// verifyFamilyAnswers.mjs: the caller's questions wait for an answer, and one that is left
// unanswered brings them in close. The rules (call/family.js) are driven directly, then through the
// real talk path (call/sceneUi.js ask) over a stand-in DOM, so what the player types is what counts.
//   node src/scripts/verifyFamilyAnswers.mjs
import { createFamily, answersFamily, ANSWER_WAIT_S, STAND_BACK_M, CROWD_M } from "../sim3d/call/family.js";
import { createPatientRuntime } from "../sim3d/call/patientRuntime.js";

let pass = 0, fail = 0;
const check = (name, ok, extra = "") => {
  if (ok) pass++; else fail++;
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${extra !== "" ? `  ${extra}` : ""}`);
};

// Unresponsive and not visibly struggling: worried enough to ask, not enough to crowd on its own.
const OUT = { breathing: "some", rate: "normal", cyanosis: null, awake: false, vomits: 0 };
const PR = { subj: "she", obj: "her", poss: "her" };
/** Run to the first question and hand back the clock it was asked at. */
function asked(opts = {}) {
  const f = createFamily({ label: "daughter", pr: PR });
  let t = 0, r;
  do { r = f.update(OUT, (t += 0.5), opts); } while (!r.say && t < 200);
  return { f, t, say: r.say };
}
/** Run the family on for `s` seconds, keeping what it says. */
function on(f, t, s, opts = {}, sig = OUT) {
  const said = [];
  let r;
  for (let i = 0; i < s * 2; i++) { r = f.update(sig, (t += 0.5), opts); if (r.say) said.push(r.say); }
  return { t, r, said };
}

{
  const { f, t, say } = asked();
  check("they ask the crew something", /going to be okay/.test(say ?? ""), String(say));
  const soon = on(f, t, ANSWER_WAIT_S - 1);
  check("and stand back while it waits", soon.r.wantDistance === STAND_BACK_M && f.state.ignored === 0);
  const late = on(f, soon.t, 3);
  check("left unanswered, they come in close", late.r.wantDistance === CROWD_M && late.r.interfering, `${late.r.wantDistance}`);
  check("say so once", late.said.length === 1 && /talking to you/.test(late.said[0]), late.said.join(" | "));
  check("and it is counted", f.state.ignored === 1 && f.state.answered === 0);
  check("a late answer is taken", f.answer() === true);
  const after = on(f, late.t, 2);
  check("and sends them back", after.r.wantDistance === STAND_BACK_M && f.state.answered === 1);
  check("with nothing left to answer", f.answer() === false);
}
{
  const { f, t } = asked();
  f.answer();
  const a = on(f, t, ANSWER_WAIT_S + 5);
  check("an answered question never brings them in", a.r.wantDistance === STAND_BACK_M && f.state.ignored === 0);
}
{
  const { f, t } = asked();
  const late = on(f, t, ANSWER_WAIT_S + 1);
  check("telling them to stand back moves them out again", f.standBack() === true
    && on(f, late.t, 2).r.wantDistance === STAND_BACK_M);
  const next = on(f, late.t + 1, 60);
  check("until the next one goes unanswered too", f.state.ignored === 2 && next.r.wantDistance === CROWD_M,
    `${f.state.ignored} ${next.r.wantDistance}`);
}
{
  const { say } = asked({ canHear: false });
  check("nothing is asked of a crew who cannot hear", say === null, String(say));
  const { f, t } = asked();
  const away = on(f, t, ANSWER_WAIT_S * 3, { canHear: false });
  check("and a question does not go stale out of earshot", f.state.ignored === 0 && away.r.wantDistance === STAND_BACK_M);
}
{
  const { f, t } = asked();
  const late = on(f, t, ANSWER_WAIT_S + 1);
  const woke = on(f, late.t, 2, {}, { ...OUT, awake: true });
  check("the patient waking settles the question", woke.r.wantDistance === STAND_BACK_M && !f.state.pending);
}

for (const line of ["She's in good hands.", "I don't know yet, we're working on it.", "We've got her.",
  "Okay, we're giving her oxygen.", "What we're doing is helping her breathe.", "Do not worry.",
  "We are doing everything we can, okay?"])
  check(`an answer: ${line}`, answersFamily(line));
for (const line of ["What did she take?", "Is she allergic to anything", "so how long has she been like this",
  "Tell me what happened.", "Any medical history?", "Step back for me.", "  "])
  check(`not an answer: ${JSON.stringify(line)}`, !answersFamily(line));

// ---- through the talk path -------------------------------------------------------------------------
const el = () => ({ style: {}, dataset: {}, innerHTML: "", textContent: "",
  setAttribute() {}, append() {}, remove() {}, querySelector: () => el(), addEventListener() {} });
globalThis.document = { createElement: el, body: { append() {} } };
const { createSceneUi } = await import("../sim3d/call/sceneUi.js");

{
  const rt = createPatientRuntime("od");
  const ui = createSceneUi({ runtime: rt, log: [], events: [], now: () => rt.state.t });
  const run = (s) => { for (let i = 0; i < s * 10; i++) rt.update(0.1); };
  run(60);
  check("nothing is asked on the way there", rt.family.state.askedBack === 0 && !rt.family.state.pending);
  rt.arrive();
  run(1);
  check("they ask once the crew are there", !!rt.family.state.pending);
  const q = ui.ask("What did he take?", { toBystander: true });
  check("a question back leaves theirs waiting", !!rt.family.state.pending, q.map((h) => h.say).join(" "));
  const heard = ui.ask("I don't know yet, we're working on him.", { toBystander: true });
  check("a typed answer settles it", !rt.family.state.pending && rt.family.state.answered === 1);
  check("and is taken in rather than met with a blank", /Okay/.test(heard.map((h) => h.say).join(" ")),
    heard.map((h) => h.say).join(" "));
  rt.hearingCaller(false);
  run(120);
  check("out of earshot nothing new is asked", !rt.family.state.pending && rt.family.state.ignored === 0);
}

// What they watched while the crew were not there, told once.
{
  const f = createFamily({ label: "friend", pr: { subj: "he", obj: "him", poss: "his" } });
  const awake = { breathing: "normal", rate: "normal", cyanosis: "none", awake: true, out: false, cons: "awake", vomits: 0 };
  const worse = { breathing: "none", rate: "none", cyanosis: "severe", awake: false, out: true, cons: "unresponsive", vomits: 1 };
  f.update(awake, 12, { canHear: false });
  f.update(worse, 60, { canHear: false });
  const said = f.recap();
  check("they say what they saw happen", said === `"He stopped breathing. He passed out. He threw up. His lips went gray."`, String(said));
  check("only once", f.recap() === null);
  const g = createFamily({ pr: PR });
  g.update(OUT, 12, { canHear: false });
  g.update(OUT, 90, { canHear: false });
  check("nothing changed is said as such", /Nothing's really changed/.test(g.recap() ?? ""));
  const h = createFamily({ pr: PR });
  h.update(OUT, 12, { canHear: false });
  check("nothing to tell with no wait", h.recap() === null);
  const rt = createPatientRuntime("od");
  for (let i = 0; i < 1800; i++) rt.update(0.1);
  check("silent before the crew arrive", rt.takeChanges().length === 0);
  rt.arrive();
  rt.update(0.1);
  const told = rt.takeChanges().filter((c) => c.kind === "bystanderSays");
  check("the caller tells them on arrival", told.length === 1, told.map((c) => c.say).join(" | "));
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
