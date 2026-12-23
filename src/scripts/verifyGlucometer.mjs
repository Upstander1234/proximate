// verifyGlucometer.mjs: what the meter shows against what the blood holds. Measures
// call/glucometer.js on its own, then through the real engine and the real crew task.
//
// What it is for. The "Blood glucose" action printed `v.glu` straight out, so the one assessment
// tool a paramedic is taught to distrust could never be wrong, and the crew's own glucose check did
// the same. GlucometerMinigame.jsx told the player that milking the finger "reads falsely low" and
// then gave them no reading at all.
import { physio, activePatient } from "../physiology.js";
import { TASKS } from "../gear.js";
import { PARTNER_TASKS } from "../call/partner.js";
import { bagForAction } from "../call/loadCarry.js";
import { createCrewTask } from "../call/crewTask.js";
import {
  meterReading, shortfall, readingSuspect,
  MAP_NORMAL, MAP_NO_FLOW, TONE_REST, TONE_SHUT, SHORTFALL_FULL_FRAC, MIN_DROP,
} from "../call/glucometer.js";

let pass = 0, fail = 0;
const check = (label, ok, detail = "") => {
  if (ok) { pass += 1; console.log(`  PASS ${label}`); }
  else { fail += 1; console.log(`  FAIL ${label}${detail ? `: ${detail}` : ""}`); }
};
const well = (glucose) => ({ glucose, map: MAP_NORMAL, alphaTone: TONE_REST });
// Petersen et al.'s own hypotensive group: mean MAP 70.8, most on one to three vasopressors.
const studyGroup = (glucose) => ({ glucose, map: 71, alphaTone: 0.45 });
const terminal = (glucose) => ({ glucose, map: 32, alphaTone: 2.9 });

console.log("\n[HOW SHUT DOWN THE FINGERTIP IS]");
check("a well-perfused finger has no shortfall", shortfall({ map: MAP_NORMAL, alphaTone: TONE_REST }) === 0,
  String(shortfall({ map: MAP_NORMAL, alphaTone: TONE_REST })));
check("and a better-than-normal pressure does not go negative",
  shortfall({ map: 120, alphaTone: TONE_REST }) === 0);
// Either cause alone can get there, which is how the study defined its own group: MAP under 70
// OR on vasopressors.
check("low pressure alone drives it", shortfall({ map: 60, alphaTone: TONE_REST }) > 0.3,
  shortfall({ map: 60, alphaTone: TONE_REST }).toFixed(3));
check("constriction alone drives it", shortfall({ map: MAP_NORMAL, alphaTone: 0.7 }) > 0.3,
  shortfall({ map: MAP_NORMAL, alphaTone: 0.7 }).toFixed(3));
check("together they are worse than either",
  shortfall({ map: 60, alphaTone: 0.7 }) > Math.max(shortfall({ map: 60, alphaTone: TONE_REST }), shortfall({ map: MAP_NORMAL, alphaTone: 0.7 })));
check("no flow at all is a full shortfall", shortfall({ map: MAP_NO_FLOW, alphaTone: TONE_SHUT }) === 1);
check("and it cannot go past full", shortfall({ map: 10, alphaTone: 4 }) === 1);

console.log("\n[WHAT THE METER SHOWS]");
// [PIN] A normally perfused finger reads true, so every scenario calibrated against the old
// straight-through reading is unmoved.
check("a clean stick on a well-perfused patient reads true", meterReading(well(96), {}).mgdl === 96,
  String(meterReading(well(96), {}).mgdl));
check("including a hypoglycemic one", meterReading(well(42), {}).mgdl === 42,
  String(meterReading(well(42), {}).mgdl));
check("and the bias is exactly zero there", meterReading(well(96), {}).bias === 0);

const sg = meterReading(studyGroup(150), {});
// Anchor: -34.9 mg/dL hypotensive against -12.4 normotensive is -22.5 mg/dL of excess, and the
// -12.4 is deliberately not modeled (see the file's [PIN]).
check("the study's own hypotensive group reads about 22 low on a 150", sg.bias <= -15 && sg.bias >= -28,
  `${sg.bias}`);
check("the meter reads low, never high", meterReading(terminal(100), {}).bias < 0,
  String(meterReading(terminal(100), {}).bias));
check("and worse the more shut down it is", meterReading(terminal(150), {}).bias < sg.bias,
  `${meterReading(terminal(150), {}).bias} vs ${sg.bias}`);

// Proportional, because dilution and stagnation act on what is there. An absolute -22 would read a
// true 40 as 18, which the paper cannot support: only 7 of its 186 values were below 75.
const lowTrue = meterReading(terminal(40), {});
check("the error shrinks with the true value", Math.abs(lowTrue.bias) < Math.abs(meterReading(terminal(150), {}).bias),
  `${lowTrue.bias} vs ${meterReading(terminal(150), {}).bias}`);
check("so a true 40 does not read absurdly low", lowTrue.mgdl >= 25, String(lowTrue.mgdl));

console.log("\n[WHAT THE HANDS DID]");
check("milking the finger reads low", meterReading(well(96), { milked: true }).bias < 0,
  String(meterReading(well(96), { milked: true }).bias));
check("a site still wet with alcohol reads low", meterReading(well(96), { wet: true }).bias < 0,
  String(meterReading(well(96), { wet: true }).bias));
check("both at once is worse than either",
  meterReading(well(96), { milked: true, wet: true }).bias < Math.min(
    meterReading(well(96), { milked: true }).bias, meterReading(well(96), { wet: true }).bias));
// Bad hands must not matter more than a capillary bed with nothing in it.
check("but bad hands matter less than no flow",
  Math.abs(meterReading(well(150), { milked: true, wet: true }).bias) < Math.abs(meterReading(terminal(150), {}).bias),
  `${meterReading(well(150), { milked: true, wet: true }).bias} vs ${meterReading(terminal(150), {}).bias}`);
check("too little blood errors instead of reading", meterReading(well(96), { drop: MIN_DROP - 0.05 }).error === "insufficient sample",
  String(meterReading(well(96), { drop: MIN_DROP - 0.05 }).error));
check("and an error carries no number", meterReading(well(96), { drop: 0 }).mgdl === null);
check("a good drop reads", meterReading(well(96), { drop: 1 }).mgdl === 96);
check("no glucose at all gives no reading", meterReading({ glucose: null }, {}).mgdl === null);
// Everything stacked still leaves a reading, because a fingerstick that is wrong is a fingerstick.
const worst = meterReading(terminal(150), { milked: true, wet: true });
check("everything at once still reads something", worst.mgdl > 0, String(worst.mgdl));
check("and is capped short of a blank", worst.mgdl >= 150 * 0.4, String(worst.mgdl));

console.log("\n[PSEUDOHYPOGLYCEMIA]");
// The reason this mechanism exists: a shocked patient can read hypoglycemic when they are not, and
// a crew who trusts the meter gives dextrose for nothing.
const pseudo = meterReading({ glucose: 80, map: 65, alphaTone: 0.8 }, {});
check("a true 80 in shock can read under 70", pseudo.mgdl < 70, String(pseudo.mgdl));
check("and the same 80 well perfused does not", meterReading(well(80), {}).mgdl >= 70,
  String(meterReading(well(80), {}).mgdl));
check("a crew member holding that hand would doubt it", readingSuspect({ map: 65, alphaTone: 0.8 }) === true);
check("and would not doubt a warm one", readingSuspect({ map: MAP_NORMAL, alphaTone: TONE_REST }) === false);

console.log("\n[THROUGH THE REAL ENGINE]");
const S = (scen) => ({ scen, t: 0, log: [], given: {}, done: {}, vitals: {}, crew: [], roster: [], bags: [] });
const settle = (scen, secs) => { const s = S(scen); physio(s);
  for (let t = 0; t < secs; t += 1) { s.t = t; physio(s); } return s; };

// THE WELL-PERFUSED ARM IS NO LONGER THE OVERDOSE PATIENT, and that is the collapse reaching the
// fingertip. It used to be `od`, measured at a shortfall of 0.015 with a MAP of 90 and alphaTone at
// 0.26. Since the pharynx can fall shut (physio/airwayPatency.js) the same patient, untreated at
// five minutes, is at 69% saturation with a hypoxic pressor response behind it: MAP 107, alphaTone
// 0.366, shortfall 0.154. A hypoxic patient shuts his fingers down, and a fingerstick taken from
// one reads low, which is the whole of what this module is for. So the warm arm is now a patient
// who is genuinely warm, and the overdose patient is checked for the opposite below.
const wellState = settle("chronicBackPain", 300);
const wellPat = activePatient(wellState);
const odRead = meterReading(wellPat, {});
check("a well-perfused patient's fingertip has full flow", shortfall({ map: wellPat.map, alphaTone: wellPat.alphaTone }) < 0.02,
  shortfall({ map: wellPat.map, alphaTone: wellPat.alphaTone }).toFixed(3));
const odState = settle("od", 300);
const od = activePatient(odState);
check("and an untreated overdose patient's does not, because he is hypoxic and shut down",
  shortfall({ map: od.map, alphaTone: od.alphaTone }) > 0.1,
  `shortfall ${shortfall({ map: od.map, alphaTone: od.alphaTone }).toFixed(3)} at ${(od.alphaTone ?? 0).toFixed(3)} of tone`);
// Within the meter's own precision, not to the digit. The od patient's MAP sits around 89 but
// moves run to run, and a dip to the mid-80s is a shortfall of a few percent, which rounds the
// reading down by 1 mg/dL. That is the model working: it is continuous. ISO 15197, the standard
// this module's own anchor study scores against, allows a real meter +/-15 mg/dL below 100, so an
// exact-equality check was asserting more precision than either the model or a real meter claims,
// and it failed about one run in three.
const CLOSE_MGDL = 2;
check("so his meter reads his real sugar", Math.abs(odRead.mgdl - Math.round(wellPat.glucose)) <= CLOSE_MGDL,
  `${odRead.mgdl} vs ${Math.round(wellPat.glucose)}`);

// A patient still alive but shut down: respArrest passes through it on the way down.
const shockState = settle("respArrest", 95);
const shocked = activePatient(shockState);
const shockRead = meterReading(shocked, {});
check("a collapsing patient is measurably shut down", shortfall({ map: shocked.map, alphaTone: shocked.alphaTone }) > 0.5,
  shortfall({ map: shocked.map, alphaTone: shocked.alphaTone }).toFixed(3));
check("and his meter reads low", shockRead.mgdl < Math.round(shocked.glucose),
  `${shockRead.mgdl} vs ${Math.round(shocked.glucose)}`);

console.log("\n[THE CREW'S OWN CHECK]");
const GLU_TASK = TASKS.find((t) => t.glucoseCheck);
check("gear.js has a glucose task", !!GLU_TASK, "none");
check("at the level that may use a glucometer", GLU_TASK?.lvl === 2, String(GLU_TASK?.lvl));
check("and the 3D partner can be ordered to do it",
  PARTNER_TASKS.some((t) => t.id === "glucoseCheck"),
  PARTNER_TASKS.map((t) => t.id).join(","));
check("the glucometer needs no bag, it is on you", bagForAction("glucoseCheck") === null && bagForAction("gluc") === null);

// The crew used to say the engine's own number out loud. Drive the real task and read the real
// line and the real charted vital, rather than measuring around it.
const runGlucoseTask = (state) => {
  const m = { ...state, scen: state.scen, vitals: {}, done: {}, crew: [], roster: [] };
  const v = activePatient(m).vitals();
  const c = { id: "p1", name: "Sam", level: "emt" };
  const out = createCrewTask()(c, GLU_TASK, null)(m, v);
  return { say: out?.say ?? "", kind: out?.kind, charted: m.vitals.Glu?.value ?? null, trueGlu: v.glu };
};

const odCrew = runGlucoseTask(wellState);
check("the crew charts a number for a well-perfused patient", !!odCrew.charted, String(odCrew.charted));
check("and it is his real sugar", Math.abs(parseInt(odCrew.charted, 10) - odCrew.trueGlu) <= CLOSE_MGDL,
  `${odCrew.charted} vs ${odCrew.trueGlu} mg/dL`);
check("with nothing said about doubting it", !/would not trust/.test(odCrew.say), odCrew.say);

const shockCrew = runGlucoseTask(shockState);
check("a shut-down patient's charted number is the meter's, not the engine's",
  shockCrew.charted !== `${shockCrew.trueGlu} mg/dL`,
  `${shockCrew.charted} vs ${shockCrew.trueGlu} mg/dL`);
check("and it is lower", parseInt(shockCrew.charted, 10) < shockCrew.trueGlu,
  `${shockCrew.charted} vs ${shockCrew.trueGlu}`);
check("and the partner says out loud that they do not trust it", /would not trust/.test(shockCrew.say),
  shockCrew.say);
check("which reads as a warning, not a clean report", shockCrew.kind === "warn", String(shockCrew.kind));

console.log(`\n${pass} passed, ${fail} failed.`);
process.exit(fail ? 1 : 0);
