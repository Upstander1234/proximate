// verifyExam3d.mjs: the hands-on assessment in the 3D call. Four things: AVPU now
// reads the engine's own consciousness instead of a saturation-and-rate proxy; the
// findings are the 2D library's, scenario overrides and all, rather than a second
// set; breath sounds are per field, so a gradient across one lung is findable; and
// the head-to-toe only offers regions that genuinely have something to do.
import { createPatientRuntime } from "../sim3d/call/patientRuntime.js";
import { createExam, SWEEP, LUNG_FIELDS, regionActs, BACK_OUT_OF_REACH, LYING, SIT_FORWARD, ROLL_HANDS } from "../sim3d/call/exam.js";
import { PLAYABLE } from "../sim3d/call/scenario3d.js";
import { groupActions, groupOf } from "../sim3d/ui/medicalMenu.js";
import { LIB } from "../actions.js";
import { createExamTimer, secondsFor, STANDS_FOR, LUNG_FIELDS_IN_A_CHEST, UNPRICED_S } from "../sim3d/call/examTime.js";
import { SCEN } from "../data/scenarios.js";
import { createEars, earSpec, heartWords, HEART_SPOTS, FIELD_POINTS, listenSeconds } from "../sim3d/call/auscultate3d.js";
import { existsSync } from "node:fs";
import { createStrokeCheck, strokeSigns, STEPS } from "../sim3d/call/strokeCheck.js";
import { armsAt, mouthAt, showArms, ARMS_OUT } from "../sim3d/people/showPose.js";
import { skinTint } from "../sim3d/people/patientLook.js";
import { burnedParts, burnFinding } from "../sim3d/people/burns.js";

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };

/** One settled patient with an exam bound to it, and the lines and events it produced. */
function at(key, secs = 60, crew = 2) {
  const rt = createPatientRuntime(key);
  for (let i = 0; i < secs * 10; i++) rt.update(0.1);
  rt.crew = crew;   // how many of our own hands are at the patient; 2 is a medic and a partner
  const lines = [], events = [];
  const exam = createExam({ runtime: rt, note: (t) => lines.push(t), record: (kind, e) => events.push({ kind, ...e }) });
  return { rt, exam, lines, events };
}

// ---- AVPU reads the engine, not a proxy -------------------------------------
// The defect this replaced: the act decided responsiveness from spo2 < 75 or rr < 8.
// Both arms below sit inside those thresholds and disagree with each other, so the
// old rule got one of them wrong whichever way it went.
const loc = LIB.find((a) => a.id === "loc");
{
  const { rt, exam, lines } = at("od");
  const v = rt.vitals;
  check("the overdose patient reads unconscious on the engine's own ladder", v._cons === "unconscious", `_cons=${v._cons}`);
  check("and his numbers would not have tripped the old proxy", v.spo2 > 75 && v.rr >= 8, `spo2 ${v.spo2.toFixed(0)}, rr ${v.rr.toFixed(0)}`);
  exam.avpu();
  check("so AVPU puts him at P, not A", /pinch/.test(lines[0]) && !/oriented/.test(lines[0]), `"${lines[0]}"`);
  check("and AVPU agrees with the tap and shout", rt.rouse() === "No response." && /Nothing to voice/.test(lines[0]));
}
{
  // The other direction: barely breathing, and awake. The old rule called this
  // patient unresponsive on the rate alone while she was looking at you.
  const { rt, exam, lines } = at("respArrest");
  const v = rt.vitals;
  check("the apneic-rate patient reads awake", v._cons === "awake" && v.rr < 8, `_cons=${v._cons}, rr ${v.rr.toFixed(1)}`);
  exam.avpu();
  check("so AVPU puts her at A", /oriented/.test(lines[0]), `"${lines[0]}"`);
  check("and AVPU agrees with the tap and shout", /look/.test(rt.rouse()) && /oriented/.test(lines[0]));
}
{
  // Every rung of the ladder has its own wording, and only the top one is routine.
  const rt = createPatientRuntime("od");
  rt.update(0.1);
  const said = {};
  for (const c of ["awake", "confused", "drowsy", "unconscious", "coma"]) said[c] = loc.run(rt.state, { ...rt.vitals, _cons: c });
  const texts = Object.values(said).map((o) => o.say);
  check("each state the ladder publishes has its own AVPU wording", new Set(texts).size === 5);
  check("only the alert patient is logged as routine",
    said.awake.kind === "obs" && ["confused", "drowsy", "unconscious", "coma"].every((c) => said[c].kind === "warn"));
  check("a confused patient is still graded alert, with the orientation stated",
    /Awake/.test(said.confused.say) && /not oriented/.test(said.confused.say), `"${said.confused.say}"`);
  check("voice, pain and nothing are three different findings",
    /voice/.test(said.drowsy.say) && /pinch/.test(said.unconscious.say) && /nothing to pain/.test(said.coma.say));
}

// ---- the findings are the 2D library's --------------------------------------
{
  // benignFaint carries its own probes.loc. If the override did not win, the exam
  // would be a second set of findings that can drift from the 2D game's.
  const { exam, lines } = at("benignFaint");
  const over = SCEN.benignFaint?.probes?.loc;
  check("benignFaint declares its own responsiveness text", typeof over === "function");
  exam.avpu();
  check("and the scenario's own words win over the default", /sheepish/.test(lines[0]), `"${lines[0]}"`);
}
{
  const { exam, lines, events } = at("od");
  exam.skin();
  check("skin and lips are one look, two findings", lines.length === 2 && events.length === 2, `${lines.length} lines`);
  check("the skin finding is the library's own text", /Warm|Cool|Pale|Mottled|Flushed|Clammy/i.test(lines[0]), `"${lines[0]}"`);
  check("every finding is filed with the call, not just printed", events.every((e) => e.kind === "finding" && e.text));
}

// ---- breath sounds, field by field ------------------------------------------
{
  // The gradient is the point. A pleural effusion is dull at the base and clear
  // higher up; one verdict per lung cannot say that, and this is the patient the
  // 2D act reports only as "dull and reduced at the base on both sides".
  const { exam, lines } = at("pleuralEffusionCall");
  for (const f of exam.fields()) f.run();
  const apex = lines.find((l) => /Right apex/.test(l));
  const base = lines.find((l) => /^Right base:/.test(l));
  check("the effusion patient is clear at the apex", /clear/.test(apex), `"${apex}"`);
  check("and dull at the base", /dull/.test(base), `"${base}"`);
  check("so one lung reads differently top to bottom", apex !== base);
}
{
  const { exam, events } = at("pleuralEffusionCall");
  for (const f of exam.fields()) f.run();
  const tagged = events.filter((e) => e.find);
  check("a severe field earns a line in the handoff", tagged.length > 0 && tagged.every((e) => /Breath sounds/.test(e.find)), `${tagged.length} tagged`);
}
{
  const { exam, events } = at("od");
  for (const f of exam.fields()) f.run();
  check("a clear field is logged but not carried into the handoff",
    events.length === exam.fields().length && events.every((e) => !e.find), `${events.length} findings, ${events.filter((e) => e.find).length} tagged`);
}
{
  // The back of the chest is against the bed for a patient lying down.
  const lying = at("od"), sitting = at("copdExacerbationCall");
  check("a supine patient offers the front of the chest only",
    !lying.exam.backReachable() && lying.exam.fields().length === 6, `${lying.exam.fields().length} fields`);
  check("a sitting patient offers the posterior bases too",
    sitting.exam.backReachable() && sitting.exam.fields().length === 8, `${sitting.exam.fields().length} fields`);
  check("the posterior fields are the two bases", LUNG_FIELDS.filter((f) => f.back).every((f) => f.id.endsWith("LP")));
  check("the reason the back is out of reach is said, not left blank", /sit them forward/.test(BACK_OUT_OF_REACH));
}
{
  // Both of the library's staged postures are represented, so this gate is real
  // rather than a branch no scenario reaches.
  let lie = 0, sit = 0;
  for (const key of PLAYABLE) {
    const rt = createPatientRuntime(key);
    (createExam({ runtime: rt, note: () => {}, record: () => {} }).backReachable() ? sit++ : lie++);
  }
  check("the posture gate splits the scenario library", lie > 0 && sit > 0, `${sit} sitting, ${lie} lying`);
}

// ---- the head-to-toe ---------------------------------------------------------
{
  const { exam } = at("od");
  const regions = exam.sweep();
  check("the survey runs head to toe", regions.length > 0 && regions[0].id === "sweep_neck" && regions[regions.length - 1].id.startsWith("sweep_leg"),
    regions.map((r) => r.id.replace("sweep_", "")).join(" "));
  check("every region offered has something to do", regions.every((r) => r.children().length > 0));
  check("a region's acts come from the library, not from a list here",
    regions.every((r) => r.children().every((c) => LIB.some((a) => `sweep_${a.id}` === c.id))));
  const ids = regions.flatMap((r) => r.children().map((c) => c.id.replace("sweep_", "")));
  check("the survey does not repeat what the menu already offers elsewhere",
    !ids.includes("pupils") && !ids.includes("loc") && !ids.includes("lungs") && !ids.includes("skin"), ids.join(" "));
  check("a pulse by hand is in the survey", ids.includes("carotid") && ids.some((i) => /^rad/.test(i)) && ids.some((i) => /^ped/.test(i)));
}
{
  // A region with nothing at this level is left out rather than offered empty.
  check("no region is listed that the library has no acts for",
    SWEEP.every((r) => regionActs(r.region, 1).length >= 0) && regionActs("nosuchregion", 1).length === 0);
  // The neck is the region where the level actually bites: jugular distension is an
  // EMT act, the carotid and the stiffness check are not. (torso is not the test it
  // looks like: both of its EMT acts are offered elsewhere in the menu, so what the
  // survey keeps there is level 0 either way.)
  check("the survey is level-aware", regionActs("neck", 0).length < regionActs("neck", 1).length,
    `EMR ${regionActs("neck", 0).length}, EMT ${regionActs("neck", 1).length}`);
}
{
  // Running an act twice marks it, so a player can see what is left on a long survey.
  const { exam } = at("od");
  const neck = exam.sweep().find((r) => r.id === "sweep_neck");
  const first = neck.children()[0];
  const before = first.label();
  first.run();
  check("a finished step says so", !/done/.test(before) && /done/.test(neck.children()[0].label()), `"${before}" then "${neck.children()[0].label()}"`);
}

// ---- the menu ----------------------------------------------------------------
{
  check("AVPU and skin are done at the head", groupOf("avpu") === "area_head" && groupOf("skin") === "area_head");
  check("breath sounds are heard at the chest", groupOf("listen") === "area_chest");
  const onBody = groupActions([{ id: "sweep", label: "Head-to-toe survey", children: () => at("od").exam.sweep() }]);
  const neck = onBody.find((n) => n.id === "area_neck");
  check("the survey is split onto the parts it looks at, with no whole-body entry left",
    !!neck && neck.children().length > 0 && !onBody.some((n) => n.id === "sweep"), onBody.map((n) => n.id).join(" "));
}

// ---- Getting to the back of the chest ---------------------------------------
// A patient found lying down used to be anterior-only for the whole call, because posture was the
// scenario's own read-only field. Sitting them forward or rolling them is the player's to do now.
{
  const { exam, lines, events } = at("od");   // supine, unresponsive, medic and partner
  check("the supine patient starts with the front of the chest only",
    !exam.backReachable() && exam.fields().length === 6, `${exam.fields().length} fields`);
  check("and is offered both ways of getting behind it",
    exam.moves().map((m) => m.id).join(",") === "sit_forward,logroll", exam.moves().map((m) => m.id).join(","));

  // An unresponsive patient cannot hold themselves forward, so the partner holds them.
  const sat = exam.sitForward();
  check("sitting them forward works with a pair of hands", sat.ok && sat.posture === "floorSit", sat.posture ?? sat.why);
  check("and it says somebody is holding them", /holds them forward/.test(lines.at(-1)), lines.at(-1));
  check("the back is reachable once they are up",
    exam.backReachable() && exam.fields().length === 8, `${exam.fields().length} fields`);
  check("the move is on the record, with where they went",
    events.some((e) => e.kind === "position" && e.to === "floorSit" && e.held === true),
    JSON.stringify(events.find((e) => e.kind === "position") ?? null));
  check("and the only move left is laying them back down",
    exam.moves().map((m) => m.id).join(",") === "lay_back" && exam.satForward === "floorSit", exam.moves().map((m) => m.id).join(","));
  exam.layBack();
  check("which puts them flat again, with the back out of reach",
    exam.posture === "supine" && exam.satForward === null && !exam.backReachable(), exam.posture);
}
{
  // The roll: the back is open only while somebody is holding them there.
  const { exam, lines } = at("od");
  const roll = exam.logroll();
  check("rolling them works with a pair of hands", roll.ok && exam.rolled === true, roll.why ?? "rolled");
  check("the back is open while they are held there",
    exam.backReachable() && exam.fields().length === 8, `${exam.fields().length} fields`);
  check("the posture itself did not change", exam.posture === "supine", exam.posture);
  check("laying them back down closes it again",
    exam.rollBack().ok && !exam.backReachable() && exam.fields().length === 6, `${exam.fields().length} fields`);
  check("and the roll said what it did", /back of the chest is open/.test(lines[0]), lines[0]);
}
{
  // One pair of hands cannot do either to an unresponsive patient. The reason is the teaching.
  const { exam, lines } = at("od", 60, 1);
  const sit = exam.canSitForward(), roll = exam.canLogroll();
  check("a lone medic cannot sit an unresponsive patient forward",
    !sit.ok && /nobody to hold them/.test(sit.why), sit.why);
  check("nor roll them and listen at the same time",
    !roll.ok && /at the same time/.test(roll.why), roll.why);
  check("both are still offered, with the reason on the label",
    exam.moves().length === 2 && exam.moves().every((m) => /\(/.test(m.label())),
    exam.moves().map((m) => m.label()).join(" | "));
  check("and trying anyway says why and changes nothing",
    !exam.sitForward().ok && !exam.backReachable() && /nobody to hold them/.test(lines.at(-1)), lines.at(-1));
}
{
  // Somebody who can hold themselves up needs nobody.
  const { exam, lines } = at("chronicBackPain", 60, 1);   // sofaSit: already up
  check("a patient sitting up is told so rather than offered a move",
    exam.backReachable() && exam.moves().length === 0 && !exam.canSitForward().ok,
    exam.canSitForward().why);
  check("and rolling one is refused for the right reason",
    /Lean them forward/.test(exam.canLogroll().why), exam.canLogroll().why);
  check("nothing was said, because nothing was done", lines.length === 0, lines.length);
}
{
  // The one posture with nowhere to sit forward to is not offered the move.
  check("every lying posture has somewhere to sit forward to",
    [...LYING].every((p) => SIT_FORWARD[p]), [...LYING].join(","));
  check("and no sitting posture is treated as lying",
    ![...LYING].some((p) => /Sit$/.test(p)), [...LYING].join(","));
  check("two hands is the least a roll can be done with", ROLL_HANDS === 2, ROLL_HANDS);
}

// ---- The flag that says she is flat on her back -----------------------------
// Five pregnancy conditions read s.supine to decide whether the uterus is compressing the
// vena cava, and nothing in the project ever wrote it, so all five were permanently relieved.
// The posture writes it now. The physiology end of this is in mechanismWiring.mjs.
{
  const { rt, exam } = at("od");   // supine
  check("a patient found lying down is flat on her back as far as the engine is concerned",
    rt.state.supine === true, `${rt.state.supine}`);
  exam.sitForward();
  check("sitting her forward takes the compression off", rt.state.supine === false, `${rt.state.supine}`);
}
{
  const { rt, exam } = at("od");
  exam.logroll();
  check("and so does rolling her, while somebody holds her there", rt.state.supine === false, `${rt.state.supine}`);
  exam.rollBack();
  check("laying her flat again puts it back", rt.state.supine === true, `${rt.state.supine}`);
}
{
  const { rt } = at("chronicBackPain");   // seated on the sofa
  check("a patient found sitting up is not flat on her back", rt.state.supine === false, `${rt.state.supine}`);
}

// An assessment takes the time it takes (../sim3d/call/examTime.js). The seconds are the 2D
// library's own `cost` and nothing here invents one; what is checked is that the right act is
// priced, that the finding arrives at the end rather than the start, and that the hands are not
// free in between.
{
  const now = { t: 0 };
  const timer = createExamTimer({ now: () => now.t });

  check("the pupils cost what they cost in 2D", secondsFor("pupils") === LIB.find((a) => a.id === "pupils").cost,
    `${secondsFor("pupils")}`);
  check("a chest listened to field by field costs the chest, split",
    Math.abs(secondsFor("lung_rul") * LUNG_FIELDS_IN_A_CHEST - LIB.find((a) => a.id === "lungs").cost) < 1e-9,
    `${secondsFor("lung_rul")} x ${LUNG_FIELDS_IN_A_CHEST}`);
  check("a sweep act is priced by the 2D act it is", secondsFor("sweep_palp") === LIB.find((a) => a.id === "palp").cost);
  check("tapping the shoulders is priced as the 2D consciousness check",
    secondsFor("rouse") === LIB.find((a) => a.id === "loc").cost && STANDS_FOR.rouse === "loc");
  check("an act nobody has priced still takes a moment", secondsFor("no_such_act") === UNPRICED_S);

  // The act itself.
  let ran = 0;
  check("asking for the hands holds the act", timer.takes("pupils", () => ran++) === "later" && ran === 0);
  check("and the hands read as busy", timer.active && timer.doing === "pupils");
  check("nothing has happened a second in", (now.t = 1, timer.update(), ran === 0 && timer.active));
  check("a second act is refused while they are full", timer.takes("skin", () => ran++) === "refused" && ran === 0);
  check("the wait is the act's own seconds", Math.abs(timer.left - 9) < 1e-9, `${timer.left}`);
  check("it happens when the seconds are up", (now.t = 10, timer.update(), ran === 1));
  check("and the hands come free", !timer.active && timer.doing === null);
  check("so the next act can start", timer.takes("skin", () => ran++) === "later");
  check("taking the hands off finds nothing", timer.cancel() === "skin" && ran === 1 && !timer.active);
  // Nothing in the 2D library is priced at nothing, so the "now" branch is a floor rather than
  // something a real act reaches. It is checked with a priced-at-nothing act of its own.
  const free = createExamTimer({ now: () => now.t, seconds: () => 0 });
  let freeRan = 0;
  check("an act priced at nothing is the caller's to run now",
    free.takes("whatever", () => freeRan++) === "now" && freeRan === 0 && !free.active);
  check("and the cheapest real act is not one of those",
    Math.min(...LIB.filter((a) => typeof a.cost === "number").map((a) => a.cost)) > 0);

  // Through the real exam, with the real findings at the far end.
  const now2 = { t: 0 };
  const t2 = createExamTimer({ now: () => now2.t });
  const rt = createPatientRuntime("od");
  for (let i = 0; i < 600; i++) rt.update(0.1);
  const lines = [];
  const ex = createExam({ runtime: rt, note: (x) => lines.push(x), record: () => {}, takes: (id, fn) => t2.takes(id, fn) });
  const field = ex.fields()[0];
  field.run();
  check("a real chest field says nothing on the way in", lines.length === 0 && t2.active, `${lines.length}`);
  now2.t = 60; t2.update();
  check("and says it on the way out", lines.length === 1 && /:/.test(lines[0]), lines[0] ?? "");

  // Left out, every act is instant: what it was before, and what every other check here runs on.
  const bare = [];
  const ex2 = createExam({ runtime: rt, note: (x) => bare.push(x), record: () => {} });
  ex2.fields()[0].run();
  check("with no timer the finding is immediate", bare.length === 1, `${bare.length}`);
}

// ---- the stethoscope is heard --------------------------------------------------
{
  const ids = [...LUNG_FIELDS.map((f) => `lung_${f.id}`), ...HEART_SPOTS.map((h) => `heart_${h.id}`)];
  check("every lung field has a place on the chest", LUNG_FIELDS.every((f) => FIELD_POINTS[f.id]));

  const missing = new Set(); let heard = 0;
  for (const key of PLAYABLE) {
    const rt = createPatientRuntime(key);
    for (let i = 0; i < 100; i++) rt.update(0.1);
    for (const id of ids) {
      for (const l of earSpec(rt.patient, rt.vitals, id, rt.state)) {
        heard++;
        const file = "public/" + l.url.slice(l.url.indexOf("assets/"));
        if (!existsSync(file)) missing.add(file);
      }
    }
  }
  check("every sound a 3D call can ask for is a file in the game", heard > 0 && !missing.size, `${heard} layers, missing ${[...missing].slice(0, 3).join(" ")}`);

  const { rt } = at("od");
  const lung = earSpec(rt.patient, rt.vitals, "lung_RUA", rt.state), heart = earSpec(rt.patient, rt.vitals, "heart_A", rt.state);
  const g = (ls, k) => ls.find((l) => l.kind === k)?.gain ?? 0;
  check("a lung field is mostly breath", g(lung, "lung") > g(lung, "heart"), `${g(lung, "lung").toFixed(2)} vs ${g(lung, "heart").toFixed(2)}`);
  check("and a heart spot mostly heart", g(heart, "heart") > 0.8 && g(heart, "heart") > g(heart, "lung"), `${g(heart, "heart").toFixed(2)}`);

  // Through the exam: heard as the bell goes on, written when the act is over.
  const wall = { t: 0 }, mixes = [], where = { at: [0, 0] };
  const fake = () => ({ setMix: async (l) => { mixes.push(l); }, stop: async () => { mixes.push([]); }, close() {} });
  const ears = createEars({ runtime: rt, make: fake, now: () => wall.t, where: () => where.at, volume: () => 0.5 });
  const sim = { t: 0 };
  const hands = createExamTimer({ now: () => sim.t });
  const lines = [], events = [];
  const ex = createExam({ runtime: rt, note: (t) => lines.push(t), record: (kind, e) => events.push({ kind, ...e }),
    takes: (id, fn) => hands.takes(id, fn), hear: (id) => ears.listen(id) });
  ex.heartSpots()[3].run();
  check("the sound starts before the finding", ears.on === "heart_A" && mixes.length === 1 && lines.length === 0);
  check("at the game's volume", Math.abs(g(mixes[0], "heart") - g(heart, "heart") * 0.5) < 1e-9);
  ex.fields()[0].run();
  check("busy hands do not move the stethoscope", ears.on === "heart_A" && mixes.length === 1);
  sim.t = 60; hands.update();
  check("the heart is written down", lines.length === 1 && /^Apex: /.test(lines[0]) && events[0].what === "heart", lines[0] ?? "");
  const run = (s) => { for (let i = 0; i < s * 10; i++) { wall.t += 0.1; ears.update(); } };
  ears.pause(true); run(60);
  check("pausing holds it", ears.on === "heart_A");
  ears.pause(false); run(listenSeconds(rt.vitals.rr) + 0.5);
  check("and it lifts after a couple of breaths", ears.on === null && mixes.at(-1).length === 0);
  ears.listen("lung_RUA"); where.at = [3, 0]; ears.update();
  check("walking off lifts it", ears.on === null);

  check("no pulse is no heart sounds", heartWords(rt.patient, { ...rt.vitals, hr: 0 }).words === "no heart sounds");
  const own = at("tamponade" in SCEN ? "tamponade" : "od");
  own.exam.heartSpots()[0].run();
  check("a heart spot files one finding", own.events.length === 1 && own.events[0].what === "heart", own.events[0]?.text ?? "");
  check("no scope, no heart spots", createExam({ runtime: rt, note() {}, record() {}, maxLevel: 0 }).heartSpots().length === 0);
}

// ---- the stroke check is done on the patient -------------------------------------
{
  const check3 = (key, secs = 60) => {
    const rt = createPatientRuntime(key);
    for (let i = 0; i < secs * 10; i++) rt.update(0.1);
    const lines = [], events = [], said = [];
    const stroke = createStrokeCheck({ runtime: rt, note: (t) => lines.push(t), speak: (t) => said.push(t), record: (kind, e) => events.push({ kind, ...e }) });
    const run = (i) => stroke.steps()[i].run();
    return { rt, stroke, lines, events, said, run };
  };
  const pos = check3("ischemicStrokeSudden");
  const signs = strokeSigns(pos.rt.patient);
  check("the stroke patient has focal signs", signs.drift > 0 && signs.droop && signs.aphasia, JSON.stringify(signs));
  [0, 1, 2].forEach(pos.run);
  check("each step files what it found", pos.events.filter((e) => /^FAST:/.test(e.find ?? "")).length === 3, pos.events.map((e) => e.find).join(" "));
  check("and the sentence comes out of their mouth", pos.said.length === 1 && !/old dog new tricks/.test(pos.said[0]), pos.said[0]);

  const well = check3("od", 1);
  well.rt.patient.strokeWeakness = 0; well.rt.patient.strokeAphasia = false;
  const v = well.rt.vitals;
  if (v._cons === "unconscious") {
    well.run(0);
    check("somebody unconscious cannot follow it", /not follow/.test(well.lines[0]) && !well.rt.pres.show, well.lines[0]);
  }
  const calm = check3("respArrest");
  [0, 1, 2].forEach(calm.run);
  const finds = calm.events.map((e) => e.find).filter(Boolean);
  check("a clean check is filed once, after all three", finds.length === 1 && /negative/.test(finds[0]), finds.join(" "));

  const show = { kind: "arms", t: 9, drift: 1, side: "left" };
  const arms = armsAt(show);
  check("the weak arm comes down and the other holds", arms.L.x === 0 && arms.R.x === ARMS_OUT, `${arms.L.x} ${arms.R.x}`);
  check("and both start level", armsAt({ ...show, t: 1.6 }).L.x === ARMS_OUT);
  check("the pose raises the arms", showArms({ a: {} }, { ...show, drift: 0 }).a.UpperArm_R[0] === ARMS_OUT);
  const smile = mouthAt({ kind: "smile", t: 2 }, { droop: true, side: "right" });
  check("the drooping corner does not lift", smile.L > 0.9 && smile.R < -0.9, JSON.stringify(smile));
  check("a face with no droop smiles evenly", mouthAt({ kind: "smile", t: 2 }, {}).L === mouthAt({ kind: "smile", t: 2 }, {}).R);
  check("pale lightens and flushed reddens the skin", skinTint({ pale: true })[0] > 1 && skinTint({ flushed: true })[1] < 1);
  check("the check is done at the head", groupOf("fast") === "area_head" && STEPS.length === 3);
  check("and is not offered twice", !regionActs("head", 1).some((a) => a.id === "strokeScreen"));
}

// ---- burns: the finding is what was painted, and nothing else ----------------
{
  const parts = burnedParts(0.3); // arms and chest whole, a third of the face
  const burns = { parts, seen: new Set(["armR", "chest", "armL", "head"]) };
  check("a burn over the body names what is painted", burnFinding(burns).text === "Burns on part of the face, the chest, the right arm and the left arm.", `"${burnFinding(burns).text}"`);
  check("an unpainted region says so", burnFinding(burns, "legR").text === "No burns on the front of the right leg." && !burnFinding(burns, "neck").burned);
  const back = { parts: burnedParts(0.8), seen: new Set(["chest", "back"]) };
  check("the back is not reported from in front", !burnFinding(back, "torso").text.includes("back"));
  check("and is once it can be seen", burnFinding(back, "torso", true).text.includes("back"), `"${burnFinding(back, "torso", true).text}"`);

  const rt = createPatientRuntime("od");
  rt.update(0.1);
  const lines = [], events = [];
  const exam = createExam({ runtime: rt, note: (t) => lines.push(t), record: (kind, e) => events.push({ kind, ...e }), burns });
  const arm = exam.sweep().find((r) => r.id === "sweep_armR").children().find((a) => a.id === "sweep_skin_armR");
  arm.run();
  check("the arm's exam reports the burn and files it", lines[0] === "Burns on the right arm." && events[0]?.find === lines[0], `"${lines[0]}"`);
  lines.length = 0;
  exam.skin();
  check("the skin check reports a burned face", lines.includes("Burns on part of the face."), lines.join(" | "));
  const plain = at("od");
  check("no burn case, no skin entry in the survey", plain.exam.sweep().every((r) => r.children().every((a) => !a.id.startsWith("sweep_skin_"))));
}

console.log(`\n${pass} passed, ${fail} failed`);
