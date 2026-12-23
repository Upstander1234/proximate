// verifyExam3d.mjs: the hands-on assessment in the 3D call. Four things: AVPU now
// reads the engine's own consciousness instead of a saturation-and-rate proxy; the
// findings are the 2D library's, scenario overrides and all, rather than a second
// set; breath sounds are per field, so a gradient across one lung is findable; and
// the head-to-toe only offers regions that genuinely have something to do.
import { createPatientRuntime } from "../sim3d/call/patientRuntime.js";
import { createExam, SWEEP, LUNG_FIELDS, regionActs, BACK_OUT_OF_REACH } from "../sim3d/call/exam.js";
import { PLAYABLE } from "../sim3d/call/scenario3d.js";
import { MEDICAL_MENU, groupOf } from "../sim3d/ui/medicalMenu.js";
import { LIB } from "../actions.js";
import { SCEN } from "../data/scenarios.js";

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };

/** One settled patient with an exam bound to it, and the lines and events it produced. */
function at(key, secs = 60) {
  const rt = createPatientRuntime(key);
  for (let i = 0; i < secs * 10; i++) rt.update(0.1);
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
  // His RATE is the half that still shows the old rule up: 17 a minute, which the proxy read as
  // responsive, in a patient who is not. The saturation clause used to be the other half and no
  // longer applies to him: since the pharynx can fall shut (physio/airwayPatency.js) an unconscious
  // overdose patient left on his back genuinely desaturates, 67% here against the 96% this arm used
  // to settle at, so the proxy would now get him right by accident. The arm below, awake at a rate
  // under 8, is what carries the saturation half of the point.
  check("and his rate alone would have read as responsive on the old proxy", v.rr >= 8,
    `spo2 ${v.spo2.toFixed(0)}, rr ${v.rr.toFixed(0)}`);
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
  check("the survey runs head to toe", regions.length > 0 && regions[0].id === "sweep_head" && regions[regions.length - 1].id.startsWith("sweep_leg"),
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
  check("AVPU and skin sit with the rest of the exam", groupOf("avpu") === "med_exam" && groupOf("skin") === "med_exam");
  check("breath sounds sit under breathing", groupOf("listen") === "med_breathing");
  check("the survey sits on the ring, after the primary survey",
    groupOf("sweep") === null && MEDICAL_MENU.some((m) => m.loose === "sweep"));
  const order = MEDICAL_MENU.map((m) => m.id ?? `loose:${m.loose}`);
  check("and after circulation, before the drugs",
    order.indexOf("loose:sweep") > order.indexOf("med_circulation") && order.indexOf("loose:sweep") < order.indexOf("med_meds"), order.join(" "));
}

console.log(`${pass} passed, ${fail} failed`);
