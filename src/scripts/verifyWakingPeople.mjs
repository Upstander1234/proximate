// verifyWakingPeople.mjs: the people half of A6 (docs/design/3d.md) — what the patient looks like,
// the family member's panic, interference and withheld history, and the refusal reaching the call's
// own record and the debrief. Plain node: the scene UI is built against a small DOM stub (below) so
// the REAL createSceneUi runs and the real record() call is what is being measured, not a copy of it.
// The patient's own physiology is in verifyWaking.mjs.
import { patientSigns, signsLine } from "../sim3d/call/patientSigns.js";
import { createFamily, reassuresFamily, tellsToStandBack, STAND_BACK_M, CROWD_M, FEARS } from "../sim3d/call/family.js";
import { reassuresPatient } from "../sim3d/call/refusal.js";
import { interview } from "../sim3d/call/interview.js";
import { loadScenario } from "../sim3d/call/scenario3d.js";
import { buildDebrief } from "../sim3d/call/transport.js";
import { patientPose } from "../sim3d/people/pose.js";
import { createPatientRuntime } from "../sim3d/call/patientRuntime.js";

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };

// ---- what the body shows ------------------------------------------------------------------------
{
  // Snoring is read off the engine's own patency now (physio/airwayPatency.js): the obstructed
  // fraction of the pharynx, not the obtundation it came from.
  const deep = patientSigns({ _cons: "unconscious", spo2: 72, rr: 6, tv: 0.2 }, { airwayFluid: 0, airwayObstruction: 0.64 });
  check("a hypoxic patient is visibly cyanosed", deep.cyanosis === "mild", deep.cyanosis);
  check("slow and shallow reads as slow and shallow", deep.rate === "slow" && deep.breathing === "shallow");
  check("a patient whose pharynx has fallen partly shut snores", deep.noise === "snore");
  const held = patientSigns({ _cons: "unconscious", spo2: 72, rr: 6, tv: 0.2 }, { airwayObstruction: 0.06 });
  check("a hand holding the airway open stops the snoring", held.noise === null);
  const shut = patientSigns({ _cons: "coma", spo2: 40, rr: 12, tv: 0 }, { airwayObstruction: 1 });
  check("an airway that is shut completely makes no sound at all, because no air is moving",
    shut.noise === null);
  const wet = patientSigns({ _cons: "unconscious", spo2: 72, rr: 6, tv: 0.2 }, { airwayFluid: 0.5, airwayObstruction: 0.64 });
  check("fluid in the airway gurgles, and gurgling is the louder of the two", wet.noise === "gurgle");
  const well = patientSigns({ _cons: "awake", spo2: 98, rr: 14, tv: 0.5 }, {});
  check("a well patient shows none of it", well.cyanosis === "none" && well.noise === null && well.rate === "normal");
  check("an unresponsive patient is flat on the floor", deep.sitUp === 0, String(deep.sitUp));
  const up = patientSigns({ _cons: "awake", spo2: 98, rr: 20, tv: 0.5, agitation: 0.8 }, { opioidWithdrawal: 0.6 });
  check("one who wakes up agitated comes up off it", up.sitUp > 0.8, up.sitUp.toFixed(2));
  const calmAwake = patientSigns({ _cons: "awake", spo2: 98, rr: 14, tv: 0.5, agitation: 0 }, {});
  check("one who wakes up calmly comes up less far", calmAwake.sitUp < up.sitUp, calmAwake.sitUp.toFixed(2));
  const sweaty = patientSigns({ _cons: "awake", spo2: 98, rr: 14, tv: 0.5 }, { opioidWithdrawal: 0.8 });
  check("withdrawal is visible on the skin", sweaty.sweat > 0.6, sweaty.sweat.toFixed(2));
  check("and is not on a patient who is not in it", well.sweat < 0.2, well.sweat.toFixed(2));
  const sick = patientSigns({ _cons: "awake", spo2: 98, rr: 14, tv: 0.5 }, { _vomitReserve: 1, withdrawalEmesis: 2 });
  check("episodes are counted from the one stomach every mechanism shares",
    sick.vomits === 2 && sick.withdrawalEmesis === 2, `${sick.vomits} seen, ${sick.withdrawalEmesis} from withdrawal`);
  check("the line a crew member would say names what is wrong", /cyanosis/i.test(signsLine(deep)) && /snor/i.test(signsLine(deep)), signsLine(deep));
  check("and says almost nothing about a well patient", signsLine(well).length < 60, signsLine(well));
}

// ---- the family member --------------------------------------------------------------------------
const signsOf = (o) => patientSigns(o.v ?? {}, o.pat ?? {});
{
  const fam = createFamily({ label: "friend", pr: { subj: "he", obj: "him", poss: "his" } });
  const dying = signsOf({ v: { _cons: "unconscious", spo2: 70, rr: 4, tv: 0.15 }, pat: {} });
  for (let t = 0; t < 30; t += 0.5) fam.update(dying, t);
  check("watching his friend not breathe, he panics", fam.panic > 0.85, fam.panic.toFixed(2));
  check("and crowds in rather than standing back", fam.update(dying, 30).wantDistance === CROWD_M);
  check("so the scene can see he is in the way", fam.update(dying, 30.5).interfering === true);
  check("telling him to stand back works", fam.standBack() === true);
  check("and he goes back", fam.update(dying, 31).wantDistance === STAND_BACK_M);
  const awake = signsOf({ v: { _cons: "awake", spo2: 98, rr: 14, tv: 0.5 }, pat: {} });
  let said = null;
  for (let t = 31; t < 70; t += 0.5) { const r = fam.update(awake, t); if (r.say && !said) said = r.say; }
  check("when his friend comes round he says so", said && /awake/i.test(said), said ?? "nothing");
  check("and the panic goes out of him", fam.panic < 0.3, fam.panic.toFixed(2));
}
{
  const fam = createFamily({ label: "friend", pr: { subj: "he", obj: "him", poss: "his" } });
  const out = signsOf({ v: { _cons: "unconscious", spo2: 93, rr: 11, tv: 0.42 }, pat: {} });
  const lines = [];
  for (let t = 0; t < 300; t += 0.5) { const r = fam.update(out, t); if (r.say) lines.push([t, r.say]); }
  check("over five minutes he asks a handful of times, not every few seconds",
    lines.length >= 2 && lines.length <= 5, `${lines.length} lines`);
  check("nothing he says states a fact about the patient or the treatment",
    lines.every(([, l]) => !/\b(took|used|heroin|fentanyl|pills|naloxone|narcan|overdose)\b/i.test(l)),
    lines.map(([t, l]) => `${t}s ${l}`).join(" | "));
  const calm = createFamily({ label: "friend", pr: { subj: "he", obj: "him", poss: "his" } });
  calm.reassure(FEARS);
  let calmLines = 0;
  for (let t = 0; t < 300; t += 0.5) if (calm.update(out, t).say) calmLines++;
  check("somebody who has been talked to interrupts less", calmLines < lines.length, `${calmLines} vs ${lines.length}`);
}
check("the words that settle a frightened friend are recognized",
  ["Nobody is calling the police.", "You did the right thing calling us.", "We've got him.", "We're going to help him."]
    .every((l) => reassuresFamily(l).length > 0));
check("and ordinary questions are not",
  !reassuresFamily("What did he take?").length && !reassuresFamily("How old is he?").length);

// ---- which fear a sentence actually answers --------------------------------------------------
// The two are not interchangeable: a man who thinks the police are coming is not settled by hearing
// that the resuscitation is going well, and a man watching his friend go gray is not settled by
// hearing that he is not under arrest.
{
  check("a sentence about the police answers the legal fear and only that",
    reassuresFamily("Nobody is calling the police.").join(",") === "legal");
  check("a sentence about the crew having him answers the fear that he is dying and only that",
    reassuresFamily("We've got him.").join(",") === "dying");
  check("telling him he did the right thing by calling answers both",
    FEARS.every((f) => reassuresFamily("You did the right thing calling us.").includes(f)));

  const mk = () => createFamily({ label: "friend", pr: { subj: "he", obj: "him", poss: "his" },
    fears: ["dying", "legal"] });
  const legalFirst = mk();
  legalFirst.reassure(reassuresFamily("Nobody is calling the police."));
  check("answering one of his two fears settles him part of the way, not all of it",
    legalFirst.reassured === 0.5, String(legalFirst.reassured));
  legalFirst.reassure(reassuresFamily("We've got him, we're going to help him."));
  check("and answering the other one finishes it", legalFirst.reassured === 1);

  const dyingFirst = mk();
  dyingFirst.reassure(reassuresFamily("We've got him."));
  dyingFirst.reassure(reassuresFamily("You are not in trouble."));
  check("the order the two are answered in does not matter", dyingFirst.reassured === 1);

  const saidTwice = mk();
  saidTwice.reassure(reassuresFamily("Nobody is calling the police."));
  check("saying the same one again changes nothing",
    saidTwice.reassure(reassuresFamily("Nobody is calling the police.")) === false);

  // A daughter watching her father fight for breath has no reason to expect the police, so the one
  // fear she has is the whole of it and one sentence settles her.
  const daughter = createFamily({ label: "daughter", pr: { subj: "he", obj: "him", poss: "his" } });
  daughter.reassure(reassuresFamily("We've got him."));
  check("somebody with only one fear is settled by the sentence that answers it",
    daughter.reassured === 1, String(daughter.reassured));
  check("and a sentence about the police does nothing for her, because it answers a fear she has not got",
    createFamily({ label: "daughter", pr: { subj: "he", obj: "him", poss: "his" } })
      .reassure(reassuresFamily("Nobody is calling the police.")) === false);
}
check("telling them to stand back is recognized",
  ["Step back for me.", "Give us some room.", "I need you to move."].every(tellsToStandBack));
check("the words that settle the patient are recognized",
  ["You overdosed. We gave you naloxone.", "Nobody has called the police.", "We are not going to make you go anywhere."]
    .every(reassuresPatient));
check("and ordinary questions are not", !reassuresPatient("What is your name?") && !reassuresPatient("Does your chest hurt?"));

// ---- withheld history ------------------------------------------------------------------------------
{
  const sc = loadScenario("od");
  const v = { _cons: "unconscious" };
  const held = { patientName: "Daniel" };
  const a = interview(held, v, "Does he have any allergies? What does he take?", sc, { toBystander: true, reassured: 0 });
  check("a frightened friend does not give the history he has",
    a.length === 1 && a[0].withheld === "sample" && /don'?t know/i.test(a[0].say), a[0]?.say);
  check("and nothing goes on the record while he is holding it", a.every((h) => !h.find));
  check("nothing is marked as heard either, so it is not lost", !held.sampleAsked && !held.sampleHeard);
  const half = interview(held, v, "Does he have any allergies? What does he take?", sc, { toBystander: true, reassured: 0.5 });
  check("and half-settled is still holding it, because one fear answered is not both",
    half.length === 1 && half[0].withheld === "sample", half[0]?.say);
  const b = interview(held, v, "What happened?", sc, { toBystander: true, reassured: 0 });
  check("what he is not holding back he still gives", b.some((h) => /found him like this/i.test(h.say)), b[0]?.say);
  const c = interview(held, v, "Does he have any allergies? What does he take?", sc, { toBystander: true, reassured: 1 });
  check("once he has been talked to, the same question gets the scenario's own words",
    c.some((h) => /no allergies/i.test(h.say)), c.map((h) => h.say).join(" "));
  // The part he was holding back comes out too, on a second, general ask: history.js hands over
  // whatever of the paragraph has not been said yet, which is its own rule, unchanged.
  const open2 = { patientName: "Daniel" };
  const d = [];
  for (const q of ["Does he have any medical history?", "Anything else about his history?"]) {
    d.push(...interview(open2, v, q, sc, { toBystander: true, reassured: 1 }));
  }
  check("including the part he was holding back",
    d.some((h) => /he uses/i.test(h.say)), d.map((h) => h.say).join(" "));
  // Nothing invented: every sentence of every answer has to be in the scenario's own probe text.
  const norm = (t) => String(t).toLowerCase().replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
  const probeText = norm([sc.S.probes.sample({}, v).say, sc.S.probes.opqrst({}, v).say].join(" "));
  // Only the lines that carry a chart entry: those are the scenario's own history. history.js's own
  // "repeats themselves, nothing new to add" is its stock line, not content, and carries none.
  const answers = [...c, ...d].filter((h) => h.find).map((h) => h.say.replace(/^[A-Z]+:\s*/, ""));
  check("and every answered sentence is in the scenario's own history, word for word",
    answers.length > 1 && answers.every((t) => t.split(/(?<=[.!?])\s+/).map(norm).every((sent) => !sent || probeText.includes(sent))),
    `${answers.length} answers checked`);
  // A scenario that withholds nothing is unaffected.
  const open = loadScenario("respArrest");
  const e = interview({ patientName: "Ann" }, v, "Any allergies?", open, { toBystander: true, reassured: 0 });
  check("a scenario whose staging withholds nothing answers straight away",
    !e.some((h) => h.withheld), e.map((h) => h.say).join(" "));
}

// ---- the refusal reaching the record and the debrief --------------------------------------------
// A DOM stub, because createSceneUi builds its own feed and gauge. It is deliberately the real UI
// being driven: the record() calls under test are the ones the game makes.
{
  const el = () => ({ style: {}, dataset: {}, innerHTML: "", textContent: "",
    setAttribute() {}, append() {}, remove() {}, querySelector: () => el(), addEventListener() {} });
  globalThis.document = { createElement: el, body: { append() {} } };
  const { createSceneUi } = await import("../sim3d/call/sceneUi.js");
  const rt = createPatientRuntime("od");
  rt.arrive();
  const events = [], log = [];
  const ui = createSceneUi({ runtime: rt, log, now: () => rt.state.t, events });
  let given = false;
  for (let i = 0; i < 9000; i++) {
    rt.update(0.1);
    if (!given && rt.state.t >= 120) { given = true; rt.give("naloxone_in", 4); }
    ui.update();
  }
  const refusals = events.filter((e) => e.kind === "refusal");
  check("the refusal reaches the call's own record", refusals.length === 1 && refusals[0].id === "patient refuses care",
    JSON.stringify(refusals));
  check("with the capacity assessment that stood at the time", refusals[0]?.capacity === true);
  check("the vomiting reaches it too as a finding",
    events.some((e) => e.kind === "finding" && e.what === "vomit"));
  check("and so does waking", events.some((e) => e.kind === "finding" && /woke/i.test(e.text ?? "")));
  check("the player can read it all in the feed", log.length > 4, `${log.length} lines`);
  const d = buildDebrief({ events, times: {}, handoff: null });
  check("and the debrief recounts the refusal, not just lists it",
    /Refusal: patient refuses care/.test(d.text) && /Capacity: awake/.test(d.text),
    d.lines.filter((l) => /Refusal|Capacity/.test(l)).join(" / "));
  check("the debrief counts refusals alongside the other kinds", d.counts.refusal === 1);

  // Typed words are what settle either of them, and they go on the record as having been said.
  const rt2 = createPatientRuntime("od");
  rt2.arrive();
  const events2 = [];
  const ui2 = createSceneUi({ runtime: rt2, log: [], now: () => rt2.state.t, events: events2 });
  ui2.ask("Nobody has called the police. You did the right thing.", { toBystander: true });
  check("reassuring the friend is recorded", events2.some((e) => e.kind === "reassure" && e.who === "bystander"));
  check("the record says which of his fears it answered",
    events2.some((e) => e.kind === "reassure" && /legal/.test(e.eased ?? "")),
    JSON.stringify(events2.filter((e) => e.kind === "reassure")));
  check("and it opens the history he was holding", rt2.family.reassured === 1);

  // The same sentence typed for real, but only the half of it that answers the wrong fear.
  const rt3 = createPatientRuntime("od");
  rt3.arrive();
  const events3 = [];
  const ui3 = createSceneUi({ runtime: rt3, log: [], now: () => rt3.state.t, events: events3 });
  ui3.ask("We've got him. We're going to help him.", { toBystander: true });
  check("telling him only that the crew have his friend leaves him half-settled",
    rt3.family.reassured === 0.5, String(rt3.family.reassured));
  const stillHeld = ui3.ask("Does he have any allergies? What does he take?", { toBystander: true });
  check("so he is still holding the one paragraph that matters",
    !events3.some((e) => e.kind === "finding" && /allerg/i.test(e.text ?? "")),
    JSON.stringify(stillHeld ?? ""));
  ui3.dispose();
  ui2.ask("You overdosed and we gave you naloxone. Nobody is arresting you.");
  check("reassuring the patient is recorded", events2.some((e) => e.kind === "reassure" && e.who === "patient"));
  ui2.ask("Step back and give us some room.", { toBystander: true });
  check("so is telling the friend to stand back", events2.some((e) => e.kind === "direct" && e.what === "stand back"));
  ui.dispose(); ui2.dispose();
  delete globalThis.document;
}

// ---- the body comes up off the floor ----------------------------------------------------------------
{
  const flat = patientPose({ posture: "supine", levels: { out: 1, drowsy: 0, up: 0, retch: 0 } });
  const sat = patientPose({ posture: "supine", levels: { out: 0, drowsy: 0, up: 1, retch: 0 } });
  check("sitting up folds the trunk", (sat.a.Spine?.[0] ?? 0) > (flat.a.Spine?.[0] ?? 0) + 0.5,
    `${(flat.a.Spine?.[0] ?? 0).toFixed(2)} -> ${(sat.a.Spine?.[0] ?? 0).toFixed(2)}`);
  check("and draws the legs up under it", (sat.a.Thigh_L?.[0] ?? 0) > 0.3 && (sat.a.Shin_L?.[0] ?? 0) > 0.3);
  check("and puts a hand back to prop on", (sat.a.UpperArm_R?.[0] ?? 0) !== (flat.a.UpperArm_R?.[0] ?? 0));
  const retching = patientPose({ posture: "supine", levels: { out: 0, drowsy: 0, up: 1, retch: 1 } });
  check("retching turns the head to one side", Math.abs(retching.a.Head?.[1] ?? 0) > Math.abs(sat.a.Head?.[1] ?? 0) + 0.5,
    `${(sat.a.Head?.[1] ?? 0).toFixed(2)} -> ${(retching.a.Head?.[1] ?? 0).toFixed(2)}`);
  const sittingAlready = patientPose({ posture: "bedSit", levels: { out: 0, drowsy: 0, up: 1, retch: 0 } });
  const sittingFlat = patientPose({ posture: "bedSit", levels: { out: 0, drowsy: 0, up: 0, retch: 0 } });
  check("somebody already sitting on a bed has nowhere to come up from",
    (sittingAlready.a.Spine?.[0] ?? 0) === (sittingFlat.a.Spine?.[0] ?? 0));
  const none = patientPose({ posture: "supine", levels: { out: 1, drowsy: 0 } });
  check("a pose asked for with no A6 levels at all is unchanged", JSON.stringify(none) === JSON.stringify(flat));
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
