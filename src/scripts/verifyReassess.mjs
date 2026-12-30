// verifyReassess.mjs: repeating a check and filing the change (src/sim3d/call/reassess.js).
//   node src/scripts/verifyReassess.mjs
//
// Four layers, all under plain node: the ledger by itself; the exam on a real patient before and
// after naloxone, with the same record wiring sceneUi uses; the call review reading the line; and
// the patient's own menu (sceneUi.js) over a stub DOM, with the Reassess entry appearing only once
// a check has been made and its leaf producing the reassessment record.
import {
  CHECK_LABELS, checkFor, repeatLine, createReassessment, fileFinding, recheckList,
} from "../sim3d/call/reassess.js";
import { createPatientRuntime } from "../sim3d/call/patientRuntime.js";
import { createExam } from "../sim3d/call/exam.js";
import { callMoments } from "../sim3d/call/review.js";

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };

// ---- the ledger --------------------------------------------------------------
{
  const l = createReassessment();
  check("the first check has nothing to compare with", l.note("loc", "Nothing to voice. Withdraws from a pinch.", 10, "AVPU") === null);
  const same = l.note("loc", "Nothing to voice.  Withdraws from a pinch.", 40, "AVPU");
  check("the same words again are no change, whitespace aside",
    same.changed === false && same.line === "Rechecked AVPU. No change." && same.since === 30, same.line);
  const diff = l.note("loc", "Responds to voice. Eyes open, then drift shut.", 130, "AVPU");
  check("different words are a change", diff.changed === true);
  check("and the line gives both results", diff.line === "Rechecked AVPU. Before: Nothing to voice. Withdraws from a pinch. Now: Responds to voice. Eyes open, then drift shut.",
    diff.line);
  check("it remembers when the last result was and how long ago", diff.priorAt === 40 && diff.since === 90, `${diff.priorAt} ${diff.since}`);
  check("the new result stands as the next comparison", l.get("loc").text === "Responds to voice. Eyes open, then drift shut." && l.size() === 1);
  check("another check is its own chain", l.note("skin", "Warm, dry.", 5, "skin") === null && l.keys().join(",") === "loc,skin");
  check("the repeat line is the only wording, plain", repeatLine("pupils", "Pupils pinpoint.", "Pupils midsize.") === "Rechecked pupils. Before: Pupils pinpoint. Now: Pupils midsize.");
}

// ---- which findings are checks -------------------------------------------------
{
  check("AVPU is tracked under the scene UI's own key", JSON.stringify(checkFor({ what: "loc" })) === JSON.stringify({ key: "loc", label: "AVPU" }));
  check("tapping the shoulders is responsiveness", checkFor({ what: "response", key: "rouse" }).label === CHECK_LABELS.rouse);
  check("skin, lips, breathing and the pulse are tracked", ["skin", "cyan", "appearance", "pulse"].every((w) => checkFor({ what: w })));
  check("a breath field brings its own key and label",
    JSON.stringify(checkFor({ what: "breath sounds", key: "lung:RLP", label: "breath sounds at the right base, posterior" }))
    === JSON.stringify({ key: "lung:RLP", label: "breath sounds at the right base, posterior" }));
  check("a heart spot too", checkFor({ what: "heart", key: "heart:A", label: "heart sounds at the apex" }).key === "heart:A");
  check("events and untracked exams are left alone",
    ["response", "vomit", "burns", "strokeScreen", "history:Pollen", "ecg12"].every((w) => checkFor({ what: w }) === null));
  check("a finding with no text is not compared", fileFinding(createReassessment(), { what: "loc" }, 0).length === 1);
}

// ---- one finding in, one or two records out -------------------------------------
{
  const l = createReassessment();
  const first = fileFinding(l, { what: "pupils", text: "Pupils pinpoint, equal, brisk to light.", find: "Pinpoint pupils." }, 12);
  check("the first finding is filed alone", first.length === 1 && first[0].kind === "finding" && !first[0].reassess);
  const again = fileFinding(l, { what: "pupils", text: "Pupils midsize, equal, brisk to light." }, 95);
  check("a repeat files the finding and its reassessment", again.length === 2 && again[0].kind === "finding" && again[1].kind === "reassess");
  check("the finding keeps what it was before",
    again[0].reassess.changed === true && again[0].reassess.prior === "Pupils pinpoint, equal, brisk to light." && again[0].reassess.since === 83);
  check("the reassessment record carries the line and both results",
    again[1].what === "pupils" && again[1].prior.startsWith("Pupils pinpoint") && again[1].after.startsWith("Pupils midsize")
    && again[1].text === "Rechecked pupils. Before: Pupils pinpoint, equal, brisk to light. Now: Pupils midsize, equal, brisk to light.", again[1].text);
  const unchanged = fileFinding(l, { what: "pupils", text: "Pupils midsize, equal, brisk to light.", find: "Pinpoint pupils." }, 100);
  check("an unchanged repeat says no change and keeps the original finding fields",
    unchanged.length === 2 && unchanged[1].changed === false && unchanged[1].text === "Rechecked pupils. No change."
    && unchanged[0].find === "Pinpoint pupils.", unchanged[1].text);
  const heat = fileFinding(l, { what: "vomit", text: "Vomited." }, 101);
  check("a non-check finding never makes a reassessment", heat.length === 1 && l.size() === 1);
}

// ---- the menu's list of repeats -------------------------------------------------
{
  const l = createReassessment();
  l.note("loc", "Nothing to voice.", 10, "AVPU");
  l.note("skin", "Warm, dry.", 11, "skin");
  l.note("cyan", "No cyanosis.", 11, "lips");
  l.note("lung:RLA", "Right base: clear.", 20, "breath sounds at the right base");
  l.note("heart:A", "Apex: no murmur.", 30, "heart sounds at the apex");
  const actions = new Map([["loc", "avpu"], ["skin", "skin"], ["cyan", "skin"], ["lung:RLA", "lung_RLA"]]);
  let ran = 0;
  const hits = [];
  const list = recheckList(l, (key) => {
    hits.push(key);
    if (key === "heart:A") return null;                     // no longer offered (back out of reach, say)
    const id = actions.get(key);
    return id ? { id, run: () => { ran++; const r = l.note(key, "Still the same.", 40); return r; } } : null;
  });
  check("every check done so far that can be run again is listed, in the order done",
    list.map((n) => n.id).join(",") === "recheck_avpu,recheck_skin,recheck_lung_RLA", list.map((n) => n.id).join(","));
  check("skin and lips share one leaf instead of two", hits.filter((k) => k === "skin" || k === "cyan").length === 2 && hits.includes("cyan")
    && list.filter((n) => n.id === "recheck_skin").length === 1);
  check("a leaf names what is rechecked", list[0].label() === "Recheck AVPU" && list[1].label() === "Recheck skin"
    && list[2].label() === "Recheck breath sounds at the right base", list.map((n) => n.label()).join(" | "));
  check("a check that cannot be run now is left out", !list.some((n) => n.id === "recheck_heart_A"));
  const out = list[0].run();
  check("running a leaf is the act itself and files the comparison", ran === 1 && out && out.changed === true && out.prior === "Nothing to voice.", out?.line);
}

// ---- a real patient, before and after naloxone -----------------------------------
function rig(key = "od", secs = 60) {
  const rt = createPatientRuntime(key);
  for (let i = 0; i < secs * 10; i++) rt.update(0.1);
  const ledger = createReassessment(), events = [], lines = [];
  let clock = secs;
  const note = (t) => lines.push(t);
  const record = (kind, extra) => {
    if (kind === "finding") {
      const filed = fileFinding(ledger, extra, clock);
      for (const e of filed) events.push({ t: clock, ...e });
      if (filed.length > 1) note(filed[1].text);
      return;
    }
    events.push({ t: clock, kind, ...extra });
  };
  const exam = createExam({ runtime: rt, note, record });
  return {
    rt, exam, ledger, events, lines,
    tick(s) { clock += s; for (let i = 0; i < s * 10; i++) rt.update(0.1); },
    clear() { lines.length = 0; events.length = 0; },
  };
}
{
  const r = rig("od", 60);
  r.exam.avpu(); r.exam.skin(); r.exam.fields()[0].run();
  const firstText = r.lines[0], firstField = r.exam.fields()[0];
  check("first checks are four findings and no reassessment",
    r.events.length === 4 && r.events.every((e) => e.kind === "finding" && !e.reassess) && r.lines.length === 4, `${r.events.length}`);
  check("the ledger holds the checks made", r.ledger.keys().join(",") === "loc,skin,cyan,lung:RUA", r.ledger.keys().join(","));
  check("the breath finding still keeps its handoff name", r.events[3].what === "breath sounds" && r.events[3].key === "lung:RUA");

  // Treat and wait: the engine brings him from unresponsive to responding to voice.
  r.rt.give("naloxone_in", 4);
  r.tick(120);
  r.clear();
  r.exam.avpu();
  check("the repeat prints the new finding, then what changed", r.lines.length === 2 && r.lines[0] !== firstText
    && /^Rechecked AVPU\. Before: Nothing to voice\./.test(r.lines[1]) && /Now: Responds to voice\./.test(r.lines[1]), r.lines[1]);
  const re = r.events.find((e) => e.kind === "reassess" && e.what === "loc");
  const f = r.events.find((e) => e.kind === "finding" && e.what === "loc");
  check("the finding carries what it was before, that it changed, and how long after",
    f.reassess?.changed === true && f.reassess.prior.startsWith("Nothing to voice.") && f.reassess.since === 120, JSON.stringify(f.reassess));
  check("and a reassessment record is filed with both results",
    !!re && re.changed === true && re.prior.startsWith("Nothing to voice.") && re.after.startsWith("Responds to voice.") && re.t === 180,
    `${re?.t} ${re?.text}`);

  r.clear();
  r.exam.skin();
  check("a check that did not change says so for skin and lips",
    r.lines[0] === "Warm, dry." && r.lines[1] === "Rechecked skin. No change." && r.lines[2] === "No cyanosis." && r.lines[3] === "Rechecked lips. No change.",
    r.lines.join(" | "));
  check("and the records say unchanged", r.events.filter((e) => e.kind === "reassess").every((e) => e.changed === false)
    && r.events.filter((e) => e.kind === "finding").every((e) => e.reassess && e.reassess.changed === false));

  r.clear();
  firstField.run();
  check("a breath field rechecked names the field and reads unchanged",
    r.events.some((e) => e.kind === "reassess" && e.what === "lung:RUA" && e.changed === false
      && e.text === "Rechecked breath sounds at the right apex. No change."), r.events.find((e) => e.kind === "reassess")?.text);
  r.clear();
  r.exam.fields()[0].run();
  const third = r.events.find((e) => e.kind === "reassess");
  check("a third check compares with the latest result, not the first", third && third.prior === "Right apex: clear." && third.changed === false);

  r.clear();
  r.exam.heartSpots()[3].run();
  check("a first heart spot is only a finding", r.events.length === 1 && r.events[0].reassess === undefined && r.events[0].key === "heart:A");
  r.clear();
  r.exam.heartSpots()[3].run();
  const heart = r.events.find((e) => e.kind === "reassess");
  check("and a second names the spot", heart?.what === "heart:A" && /^Rechecked heart sounds at the apex\. /.test(heart.text), heart?.text);

  r.clear();
  r.exam.lookAtSkin();
  r.exam.lookAtSkin();
  check("unrelated findings through the same record make no reassessment", r.events.every((e) => e.kind === "finding") && r.events.length === 0);
}

// ---- the call review reads the line ---------------------------------------------
{
  const line = "Rechecked AVPU. Before: Nothing to voice. Withdraws from a pinch. Now: Responds to voice. Eyes open, then drift shut.";
  const m = callMoments([{ t: 200, kind: "finding", what: "loc", text: "Responds to voice." }, { t: 200, kind: "reassess", what: "loc", text: line }]);
  check("the debrief and replay show the reassessment sentence", m.length === 2 && m[1].text === line && m[1].t === 200, m.map((x) => x.text).join(" | "));
}

// ---- through the patient's own menu, over a stub DOM ------------------------------
{
  const el = (tag = "div") => {
    const o = { tag, style: {}, dataset: {}, children: [], textContent: "", innerHTML: "", className: "", disabled: false, hidden: false,
      append(...k) { o.children.push(...k); }, appendChild(k) { o.children.push(k); }, replaceChildren(...k) { o.children = [...k]; },
      addEventListener() {}, remove() {}, focus() {}, blur() {}, setAttribute() {}, setRangeText() {},
      querySelector: () => ({ setAttribute() {} }), getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 600 }) };
    return o;
  };
  globalThis.document = { createElement: (tag) => el(tag), body: el(), head: el(), documentElement: el(), querySelector: () => null,
    addEventListener() {}, pointerLockElement: null, exitPointerLock() {} };
  const { createSceneUi } = await import("../sim3d/call/sceneUi.js");
  const rt = createPatientRuntime("od");
  for (let i = 0; i < 600; i++) rt.update(0.1);
  let clock = 60;
  const events = [], log = [];
  const ui = createSceneUi({ runtime: rt, log, now: () => clock, events, seesColor: () => true });
  const reassessNode = () => ui.actions().find((a) => a.id === "reassess");
  check("before any check there is no Reassess entry", reassessNode() === undefined);

  ui.run("avpu");
  check("a check files its finding and the entry appears", events.length === 1 && events[0].kind === "finding"
    && reassessNode()?.children().map((c) => c.id).join(",") === "recheck_avpu", reassessNode()?.children().map((c) => c.id).join(","));
  check("its leaf says what it rechecks", reassessNode().children()[0].label() === "Recheck AVPU", reassessNode().children()[0].label());

  rt.give("naloxone_in", 4);
  clock += 120;
  for (let i = 0; i < 1200; i++) rt.update(0.1);
  events.length = 0; log.length = 0;
  reassessNode().children()[0].run();
  const re = events.find((e) => e.kind === "reassess");
  const reFinding = events.find((e) => e.kind === "finding" && e.what === "loc");
  check("running the leaf repeats the check and files the change", !!re && re.what === "loc" && re.changed === true && reFinding?.reassess?.since === 120, re?.text);
  check("the feed shows the comparison beside the new finding", log.length === 2 && log[1].text === re.text, log.map((l) => l.text).join(" | "));
  check("the finding itself is on the record too", events.some((e) => e.kind === "finding" && e.what === "loc" && e.reassess?.changed === true));

  events.length = 0; log.length = 0;
  ui.run("skin");
  check("a second kind of check adds its leaf, lips folded into skin",
    reassessNode().children().map((c) => c.id).join(",") === "recheck_avpu,recheck_skin", reassessNode().children().map((c) => c.id).join(","));
  reassessNode().children()[1].run();
  const skinRe = events.find((e) => e.kind === "reassess" && e.what === "skin");
  check("rechecking the skin through the menu reads no change", !!skinRe && skinRe.changed === false && skinRe.text === "Rechecked skin. No change.", skinRe?.text);
  ui.dispose();
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
