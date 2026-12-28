// verifyOrderGates.mjs: CREW ORDER INDICATION AND PREREQUISITE GATES
//
// Covers src/orderGates.js and its wiring into src/App.jsx.
//
// WHY THIS EXISTS. A physician clickthrough of Medical Simulation found the
// crew accepting "Defibrillate" on an awake patient with no pads or monitor
// ("Clear! Shocking."), and offering Magill-forceps laryngoscopy,
// cardioversion, pacing, needle decompression, norepinephrine and sedation
// with no indication at all. The pre-arrival unit rows offered CPR and the
// LUCAS for a chest pain call, and every crew task button printed its hidden
// fumble percentage.
//
// What is checked:
//  1. Every row of the gate table, two-sided: a blocked case returns a
//     non-empty reason and an allowed case returns null.
//  2. Clinically indicated orders are never blocked: every rule in the three
//     shipped protocols that names a gated task is replayed over a grid of
//     patient states, and wherever the rule fires the gate must allow it
//     (with pads/leads on and the pressure measured), and wherever it fires
//     with no pads, padsFirst() must say "pads first" so the auto-director
//     puts pads on instead of dropping the order.
//  3. Structure: every gated id exists in TASKS, no reason has an em dash or
//     names a diagnosis, preArrivalTasks reads the dispatch text only.
//  4. App.jsx really calls the helpers on every path (panel, order(), voice,
//     auto-director, pre-assigned arrival tasks, crewFn completion), and the
//     fumble percentage is gone.
//
// Run:  node src/scripts/verifyOrderGates.mjs
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import {
  orderBlockReason, padsFirst, orderGateCtx, measuredNumber, preArrivalTasks, arrestDispatch,
  GATED_TASKS, PADS_TASKS, REASONS, AGIT_MODERATE, AGIT_SEVERE, ARREST_ORDER, NEUTRAL_ORDER, NON_ARREST_EXCLUDED,
} from "../orderGates.js";
import { TASKS } from "../gear.js";
import { LIM } from "../scope.js";
import { SCEN } from "../data/scenarios.js";
import national from "../protocols/national.js";
import laCounty from "../protocols/laCounty.js";
import sanDiegoCounty from "../protocols/sanDiegoCounty.js";
import northwood from "../protocols/northwood.js";

let pass = 0, fail = 0;
const failures = [];
const ok = (cond, label, detail = "") => {
  cond ? pass++ : fail++;
  if (!cond) failures.push(`${label}${detail ? ` -- ${detail}` : ""}`);
  console.log(`  ${cond ? "PASS" : "FAIL"}  ${label.padEnd(72)} ${detail}`);
};
const isReason = (r) => typeof r === "string" && r.trim().length > 0;
const blocks = (id, ctx, label) => { const r = orderBlockReason(id, ctx); ok(isReason(r), `blocks ${id}: ${label}`, isReason(r) ? `"${r}"` : `got ${JSON.stringify(r)}`); };
const allows = (id, ctx, label) => { const r = orderBlockReason(id, ctx); ok(r === null, `allows ${id}: ${label}`, r === null ? "" : `got "${r}"`); };

// Patients
const V = (o = {}) => ({ hr: 80, sbp: 124, dbp: 78, rr: 16, spo2: 98, rhythm: "sinus", _cons: "awake", agitation: 0, ...o });
const awakeSinus = V();
const vf = V({ hr: 0, sbp: 0, dbp: 0, rr: 0, rhythm: "VF", _cons: "coma" });
const pulselessVT = V({ hr: 0, sbp: 0, rr: 0, rhythm: "VT", _cons: "coma" });
const vtPulse = V({ hr: 180, sbp: 82, rhythm: "VT" });
const torsadesPulse = V({ hr: 220, sbp: 70, rhythm: "torsades", _cons: "confused" });
const asystole = V({ hr: 0, sbp: 0, rr: 0, rhythm: "asystole", _cons: "coma" });
const pea = V({ hr: 60, sbp: 0, rr: 0, rhythm: "PEA", _cons: "coma" });
const svt = V({ hr: 190, sbp: 100, rhythm: "svt" });
const afib = V({ hr: 150, sbp: 84, rhythm: "afib" });
const chb = V({ hr: 34, sbp: 70, rhythm: "chb" });
const brady = V({ hr: 44, sbp: 80, rhythm: "sinus" });
const unconsciousPulse = V({ _cons: "unconscious" });
const drowsy = V({ _cons: "drowsy" });
const agitModerate = V({ agitation: 0.45 });
const agitSevere = V({ agitation: 0.85 });
const agitSevereOut = V({ agitation: 0.85, _cons: "unconscious" });
const tachypneic = V({ rr: 30 });
const bradypneic = V({ rr: 6 });

const P = { padsOn: true };

console.log("\n1. Gate table, two-sided");
// defibrillate
blocks("defibrillate", { v: awakeSinus }, "awake sinus patient, no pads");
blocks("defibrillate", { v: awakeSinus, ...P }, "awake sinus patient, pads on");
allows("defibrillate", { v: vf, ...P }, "VF with pads");
blocks("defibrillate", { v: vf }, "VF without pads");
ok(orderBlockReason("defibrillate", { v: vf }) === REASONS.noPads, "VF without pads gives the pads reason");
allows("defibrillate", { v: pulselessVT, ...P }, "pulseless VT with pads");
blocks("defibrillate", { v: vtPulse, ...P }, "VT with a pulse");
allows("defibrillate", { v: torsadesPulse, ...P }, "torsades (cannot be synchronized), pads on");
blocks("defibrillate", { v: asystole, ...P }, "asystole");
blocks("defibrillate", { v: pea, ...P }, "PEA");
// cardioversion
allows("cardiovertTask", { v: vtPulse, ...P }, "VT with a pulse, pads on");
blocks("cardiovertTask", { v: vtPulse }, "VT with a pulse, no pads");
allows("cardiovertTask", { v: svt, ...P }, "svt, pads on");
allows("cardiovertTask", { v: afib, ...P }, "afib, pads on");
allows("cardiovertTask", { v: V({ hr: 150, sbp: 85, rhythm: "flutter" }), ...P }, "flutter, pads on");
blocks("cardiovertTask", { v: awakeSinus, ...P }, "sinus");
blocks("cardiovertTask", { v: vf, ...P }, "VF (pulseless)");
// pacing
allows("pacingTask", { v: chb, ...P }, "complete block, pads on");
allows("pacingTask", { v: brady, ...P }, "sinus bradycardia <60, pads on");
blocks("pacingTask", { v: chb }, "complete block, no pads");
blocks("pacingTask", { v: awakeSinus, ...P }, "normal rate");
blocks("pacingTask", { v: asystole, ...P }, "pulseless");
// adenosine
allows("adenosineTask", { v: svt, leadsOn: true }, "svt, leads on");
allows("adenosineTask", { v: svt, ...P }, "svt, pads on");
allows("adenosineTask", { v: vtPulse, leadsOn: true }, "regular wide tachycardia with a pulse (LA County)");
blocks("adenosineTask", { v: svt }, "svt, nothing attached");
blocks("adenosineTask", { v: afib, leadsOn: true }, "afib");
blocks("adenosineTask", { v: awakeSinus, leadsOn: true }, "sinus");
// cpr / lucas
for (const id of ["cpr", "lucas"]) {
  blocks(id, { v: awakeSinus }, "awake with a pulse");
  blocks(id, { v: V({ _cons: "confused" }) }, "confused with a pulse");
  allows(id, { v: vf }, "pulseless");
  blocks(id, { v: unconsciousPulse }, "unconscious adult with a pulse");
  allows(id, { v: unconsciousPulse, compressing: true }, "compressions already running");
  blocks(id, { v: unconsciousPulse, compressing: false }, "compressions stopped, pulse present");
  blocks(id, { v: drowsy }, "drowsy adult with a pulse");
  allows(id, { v: unconsciousPulse, choking: true }, "unconscious and choking");
  blocks(id, { v: awakeSinus, choking: true }, "awake and choking");
  allows(id, { v: V({ hr: 50, _cons: "unconscious" }), ageYears: 4 }, "unresponsive child, HR under 60");
  blocks(id, { v: V({ hr: 90, _cons: "unconscious" }), ageYears: 4 }, "child, HR 90");
  blocks(id, { v: V({ hr: 50, _cons: "unconscious" }), ageYears: 40 }, "adult, HR 50");
  allows(id, { v: V({ hr: 0, sbp: 0, _cons: "awake" }) }, "pulseless with a stale awake label");
}
// epi arrest
allows("epiArrest", { v: asystole }, "asystole");
allows("epiArrest", { v: pea }, "PEA");
allows("epiArrest", { v: vf }, "VF");
blocks("epiArrest", { v: awakeSinus }, "perfusing patient");
blocks("epiArrest", { v: unconsciousPulse }, "unconscious with a pulse");
// amiodarone
for (const id of ["amiodarone", "amiodaroneRepeat"]) {
  allows(id, { v: vf, ...P }, "VF, pads on");
  allows(id, { v: vtPulse, ...P }, "VT, pads on");
  allows(id, { v: torsadesPulse, ...P }, "torsades, pads on");
  blocks(id, { v: vf }, "VF, no pads");
  blocks(id, { v: awakeSinus, ...P }, "sinus");
  blocks(id, { v: asystole, ...P }, "asystole");
}
// FBAO
allows("fbaoClearBls", { v: awakeSinus, choking: true }, "choking");
blocks("fbaoClearBls", { v: awakeSinus, choking: false }, "not choking");
allows("fbaoMagillClear", { v: unconsciousPulse, choking: true }, "choking and unconscious");
blocks("fbaoMagillClear", { v: awakeSinus, choking: true }, "choking but awake");
blocks("fbaoMagillClear", { v: unconsciousPulse, choking: false }, "unconscious, not choking");
// needle decompression: observable compromise only, never v.ptx
allows("needleDecompTask", { v: tachypneic }, "rr 30");
allows("needleDecompTask", { v: bradypneic }, "rr 6");
allows("needleDecompTask", { v: awakeSinus, measuredSpo2: 88 }, "measured SpO2 88");
allows("needleDecompTask", { v: awakeSinus, measuredSbp: 78 }, "measured SBP 78");
allows("needleDecompTask", { v: pea }, "pulseless");
blocks("needleDecompTask", { v: awakeSinus }, "normal breathing, nothing measured");
blocks("needleDecompTask", { v: awakeSinus, measuredSpo2: 97, measuredSbp: 128 }, "normal measured values");
blocks("needleDecompTask", { v: { ...awakeSinus, ptx: "tptx", sbp: 60, spo2: 80 } }, "hidden tension ptx and live values do not leak");
// norepinephrine
blocks("norepiTask", { v: V({ sbp: 70 }) }, "unmeasured pressure (live SBP 70 is hidden)");
ok(orderBlockReason("norepiTask", { v: V({ sbp: 70 }) }) === REASONS.noPressure, "unmeasured pressure says take a pressure first");
allows("norepiTask", { v: V({ sbp: 70 }), measuredSbp: 72 }, "measured SBP 72");
allows("norepiTask", { v: V(), measuredSbp: LIM.sbpShock - 1 }, `measured SBP ${LIM.sbpShock - 1} (LIM.sbpShock-1)`);
blocks("norepiTask", { v: V(), measuredSbp: LIM.sbpShock }, `measured SBP ${LIM.sbpShock} (LIM.sbpShock)`);
blocks("norepiTask", { v: V(), measuredSbp: 130 }, "measured SBP 130");
// sedation / agitation
allows("olanzapineOdt", { v: agitModerate }, `agitation 0.45 >= ${AGIT_MODERATE}`);
blocks("olanzapineOdt", { v: awakeSinus }, "calm");
blocks("olanzapineOdt", { v: agitSevereOut }, "unconscious");
for (const id of ["midazolamAgitation", "ketamineSedation"]) {
  allows(id, { v: agitSevere }, `agitation 0.85 >= ${AGIT_SEVERE}`);
  blocks(id, { v: agitModerate }, "agitation 0.45 (moderate)");
  blocks(id, { v: awakeSinus }, "calm");
  blocks(id, { v: agitSevereOut }, "already unconscious");
}
allows("midazolamSeizure", { v: awakeSinus, seizing: true }, "seizing");
blocks("midazolamSeizure", { v: awakeSinus, seizing: false }, "not seizing, sinus");
allows("midazolamSeizure", { v: chb, seizing: false }, "pre-pacing sedation (protocol rule)");
allows("midazolamSeizure", { v: afib, seizing: false }, "pre-cardioversion sedation (protocol rule)");
blocks("midazolamSeizure", { v: vf, seizing: false }, "pulseless, not seizing");
// ungated
for (const id of ["vitals", "iv", "o2", "applyPads", "leads", "attachBpCuff"]) allows(id, { v: awakeSinus }, "ungated id");

console.log("\n2. padsFirst: blocked only for pads");
ok(padsFirst("defibrillate", { v: vf }) === true, "VF with no pads: pads first");
ok(padsFirst("defibrillate", { v: awakeSinus }) === false, "awake sinus with no pads: not pads first (no indication)");
ok(padsFirst("defibrillate", { v: vf, padsOn: true }) === false, "pads already on: not pads first");
ok(padsFirst("cardiovertTask", { v: afib }) === true, "unstable afib with no pads: pads first");
ok(padsFirst("epiArrest", { v: vf }) === false, "non-electrical task: never pads first");

console.log("\n3. orderGateCtx reads measured records, not live values");
const sNone = { vitals: {}, devices: {}, patient: { seizing: false } };
const ctxNone = orderGateCtx(sNone, V({ sbp: 60 }), false);
ok(ctxNone.measuredSbp === null && ctxNone.measuredSpo2 === null, "nothing charted: measured values null");
const sBp = { vitals: { "BP (R)": { value: "80/50", at: 10 }, "BP (L)": { value: "96/60", at: 30 }, "SpO₂": { value: "91%", at: 20 } },
  devices: { pads: { at: 1 } }, patient: { seizing: true }, cleared: 0 };
const ctxBp = orderGateCtx(sBp, V(), true);
ok(ctxBp.measuredSbp === 96, "most recent arm wins", `got ${ctxBp.measuredSbp}`);
ok(ctxBp.measuredSpo2 === 91, "SpO2 parsed", `got ${ctxBp.measuredSpo2}`);
ok(ctxBp.padsOn === true && ctxBp.seizing === true && ctxBp.choking === true, "pads, seizing, choking from state");
ok(orderGateCtx({ ...sBp, cleared: 1 }, V(), true).choking === false, "cleared FBAO is not choking");
ok(orderGateCtx(sBp, V(), false).choking === false, "no FBAO condition is not choking");
ok(orderGateCtx({ padsOn: 1 }, V(), false).padsOn === true, "s.padsOn counts as pads (player path flag)");
ok(measuredNumber(null) === null && measuredNumber({ value: "palp" }) === null, "unparseable record is null");

console.log("\n4. Clinically indicated orders are never blocked (protocol replay)");
const RHYTHMS = ["sinus", "flutter", "VT", "afib", "svt", "asystole", "wideQRS", "peakedT", "chb", "PEA", "torsades", "VF"];
const HRS = [0, 35, 50, 80, 140, 190];
const SBPS = [0, 70, 120];
const CONS = ["awake", "confused", "drowsy", "unconscious", "coma"];
const AGIT = [0, 0.4, 0.8];
const DOSESETS = [[], ["atropine", "atropine", "atropine", "midazolam", "adenosine", "defib", "defib", "defib", "defib", "defib",
  "amiodarone", "epiIV", "magnesium", "saline"].map((id) => ({ id, at: 0 }))];
const PROTOS = { northwood, national, laCounty, sanDiegoCounty };
const SKIP = new Set(["needleDecompTask"]);   // reads hidden v.ptx; covered by the explicit rows above
let fired = 0, blockedIndicated = [], padsStranded = [], pulselessFired = 0, pulselessRefused = 0;
const WITH_PULSE_ONLY = ["pacingTask", "cardiovertTask", "adenosineTask"];
for (const [pname, proto] of Object.entries(PROTOS)) {
  const rules = (proto.rules || []).filter((r) => GATED_TASKS.includes(r.task) && !SKIP.has(r.task));
  for (const rhythm of RHYTHMS) for (const hr of HRS) for (const sbp of SBPS) for (const cons of CONS)
    for (const agitation of AGIT) for (const seizing of [false, true]) for (const doses of DOSESETS) {
      // Engine invariant (neuro.js): agitation is forced to 0 when unconscious/coma.
      if (agitation > 0 && (cons === "unconscious" || cons === "coma")) continue;
      // Rate and rhythm agree: no rate only in an arrest-capable rhythm, and
      // VF/asystole never carry a perfusing rate.
      if (hr === 0 && !["VF", "asystole", "PEA", "VT", "torsades"].includes(rhythm)) continue;
      if (hr > 0 && (rhythm === "VF" || rhythm === "asystole")) continue;
      // A rate with no pressure is pulseless electrical activity, which the
      // engine labels "PEA" (a zero-pressure "svt" is not a perfusing svt).
      if (hr > 0 && sbp === 0 && rhythm !== "PEA") continue;
      if (rhythm === "PEA" && sbp > 0) continue;
      // A pulseless patient is not awake. (A lagging "awake" label on a
      // pulseless VT would let LA County's wctAdenosine fire; adenosine is
      // never indicated without a pulse, so the gate refusing it is right.)
      if ((hr === 0 || sbp === 0) && (cons === "awake" || cons === "confused")) continue;
      const v = { hr, sbp: hr === 0 ? 0 : sbp, dbp: Math.round(sbp * 0.6), rr: hr === 0 ? 0 : 16, spo2: 95, rhythm, _cons: cons,
        agitation, _lactate: 6, temp: 37, pain: 0, ptx: null };
      const s = { t: 1000, doses, ivSites: ["armL"], done: {}, devices: { pads: { at: 0 }, leads: { at: 0 } },
        vitals: { HR: { value: `${v.hr}`, at: 999 }, "BP (R)": { value: `${v.sbp}/${v.dbp}`, at: 999 } },
        patient: { seizing, ageProfile: { age: 50, weight: 80 } } };
      const pctx = { v, s };
      for (const r of rules) {
        let fire = false; try { fire = !!r.when(pctx); } catch { fire = false; }
        if (!fire) continue;
        fired++;
        const gctx = { v, padsOn: true, leadsOn: true, seizing, choking: false, measuredSbp: v.sbp, measuredSpo2: v.spo2 };
        const why = orderBlockReason(r.task, gctx);
        // The protocols' own pulseless() is hr===0 only, so a PEA with an
        // electrical rate still fires LA County's bradyPacing. Pacing,
        // cardioversion and adenosine are never indicated without a pulse
        // (AHA: pacing is not recommended in PEA/asystole); the gate refusing
        // them there is the correct side, asserted rather than excused.
        if (WITH_PULSE_ONLY.includes(r.task) && (v.sbp === 0 || v.rhythm === "PEA")) {
          pulselessRefused += why ? 1 : 0; pulselessFired++; continue;
        }
        if (why) blockedIndicated.push(`${pname}.${r.id} ${rhythm} hr${hr} sbp${v.sbp} ${cons} agit${agitation} seiz${seizing}: "${why}"`);
        if (PADS_TASKS.includes(r.task) && !why) {
          const noPads = { ...gctx, padsOn: false };
          if (orderBlockReason(r.task, noPads) && !padsFirst(r.task, noPads)) padsStranded.push(`${pname}.${r.id} ${rhythm} hr${hr}`);
        }
      }
    }
}
ok(fired > 1000, "the replay grid actually fires the protocol rules", `${fired} firings`);
ok(blockedIndicated.length === 0, "no protocol-indicated gated order is blocked", blockedIndicated.slice(0, 5).join(" | "));
ok(pulselessFired === 0 || pulselessRefused === pulselessFired, "a with-pulse-only therapy a protocol fires in PEA is refused", `${pulselessRefused}/${pulselessFired}`);
ok(padsStranded.length === 0, "an indicated electrical therapy without pads always resolves to pads first", padsStranded.slice(0, 5).join(" | "));
// Every gated rule is exercised at least once, so the replay is not vacuous.
for (const [pname, proto] of Object.entries(PROTOS)) {
  const rules = (proto.rules || []).filter((r) => GATED_TASKS.includes(r.task) && !SKIP.has(r.task));
  ok(rules.length > 0, `${pname}: has gated rules to replay`, `${rules.length}`);
}

console.log("\n5. Structure");
const taskIds = new Set(TASKS.map((t) => t.id));
for (const id of GATED_TASKS) ok(taskIds.has(id), `gated id exists in TASKS: ${id}`);
for (const id of PADS_TASKS) ok(taskIds.has(id), `pads id exists in TASKS: ${id}`);
const srcGates = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "../orderGates.js"), "utf8");
const namedIds = [...GATED_TASKS, ...PADS_TASKS, ...ARREST_ORDER, ...NEUTRAL_ORDER, ...NON_ARREST_EXCLUDED];
const unknown = [...new Set(namedIds)].filter((x) => !taskIds.has(x));
ok(unknown.length === 0, "every task id named in orderGates.js exists in TASKS", unknown.join(", "));
for (const [k, r] of Object.entries(REASONS)) {
  ok(!r.includes("—"), `reason has no em dash: ${k}`);
  ok(!/pneumothorax|tension|fibrillation|tachycardia|block|torsades|svt|overdose|seizure disorder/i.test(r), `reason names no diagnosis: ${k}`, r);
  ok(!/\b(he|she|him|her|his)\b/i.test(r), `reason has no hardcoded pronoun: ${k}`, r);
}
const gatesCode = srcGates.replace(/\/\/.*$/gm, "");
ok(!/\.condition\b|\.ptx\b/.test(gatesCode), "orderGates.js code never reads .condition or .ptx");

console.log("\n6. Pre-arrival unit tasks read the dispatch only");
const chestPain = { title: "Male, 58. Crushing chest pain while shoveling snow.", dispatch: ["58M. Chest pain, onset with exertion."], update: ["Wife says the pain hasn't let up at all."], condition: "cardiacArrest" };
const notBreathing = { title: "Child, 3. Pulled from a pool. Not breathing.", dispatch: ["3-year-old, pulled from a backyard pool.", "Not breathing, per caller."], update: [], condition: "baseline" };
const rosc = { title: "Male, 52. Resuscitated from cardiac arrest, remains unresponsive.", dispatch: ["52M, ROSC after witnessed arrest and AED use."], update: [] };
ok(arrestDispatch(chestPain) === false, "chest pain dispatch is not an arrest (condition ignored)");
ok(arrestDispatch(notBreathing) === true, "not-breathing dispatch is an arrest (condition ignored)");
ok(arrestDispatch(rosc) === false, "resuscitated-from-arrest dispatch is not an arrest");
ok(arrestDispatch({ title: "x", dispatch: ["Caller says no pulse."], update: [] }) === true, "\"no pulse\" in dispatch is an arrest");
ok(arrestDispatch({ title: "x", dispatch: ["x"], update: ["Unresponsive and not breathing now."] }) === true, "update text counts");
for (const lvl of [0, 1, 2, 4, 5]) {
  const cp = preArrivalTasks(TASKS, chestPain, lvl).map((t) => t.id);
  ok(!cp.includes("cpr") && !cp.includes("lucas"), `chest pain, unit level ${lvl}: no cpr/lucas`, cp.join(","));
  ok(!cp.some((id) => GATED_TASKS.includes(id) || ["bvm", "mouthMask", "applyPads", "defibrillate"].includes(id)), `chest pain, unit level ${lvl}: no arrest or finding-dependent tasks`);
  ok(cp.length > 0 && cp.length <= 7, `chest pain, unit level ${lvl}: 1 to 7 tasks offered`, `${cp.length}`);
  ok(preArrivalTasks(TASKS, chestPain, lvl).every((t) => t.lvl <= lvl), `chest pain, unit level ${lvl}: all within the unit's level`);
  const nb = preArrivalTasks(TASKS, notBreathing, lvl).map((t) => t.id);
  ok(nb[0] === "cpr", `not breathing, unit level ${lvl}: cpr offered first`, nb.join(","));
  ok(nb.length <= 7, `not breathing, unit level ${lvl}: at most 7 tasks`);
}
const realChest = SCEN.ami || Object.values(SCEN).find((s) => /chest pain/i.test(s.title));
ok(!preArrivalTasks(TASKS, realChest, 4).some((t) => t.id === "cpr"), "real chest pain scenario: no cpr", realChest?.title);
ok(preArrivalTasks(TASKS, SCEN.drowning, 2).some((t) => t.id === "cpr"), "real drowning scenario (not breathing): cpr offered");

console.log("\n7. App.jsx wiring (the app really calls the helpers)");
const app = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "../App.jsx"), "utf8");
// The shared crew rules live in src/call/crewTask.js (the 2D game and the 3D call both use them).
const crewSrc = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "../call/crewTask.js"), "utf8");
const seg = (start, end) => { const a = app.indexOf(start); if (a < 0) return ""; const b = app.indexOf(end, a + start.length); return b < 0 ? "" : app.slice(a, b); };
// padsFirst moved with the auto-director and unit arrivals into src/call/ (shared with the 3D call).
const arrSrc = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "../call/unitArrivals.js"), "utf8");
const segA = (start, end) => { const a = arrSrc.indexOf(start); if (a < 0) return ""; const b = arrSrc.indexOf(end, a + start.length); return b < 0 ? "" : arrSrc.slice(a, b); };
ok(/import \{[^}]*preArrivalTasks[^}]*\} from "\.\/orderGates\.js"/.test(app) && /import \{[^}]*\bpadsFirst\b[^}]*\} from "\.\.\/orderGates\.js"/.test(arrSrc) && /import \{[^}]*\bcrewGateReason\b[^}]*\} from "\.\/call\/crewTask\.js"/.test(app), "App.jsx imports the gate helpers");
ok(/const crewGateCtx=\(s,v\)=>orderGateCtx\(s,v,conditionHas\(scenOf\(s\)\?\.condition,"fbao"\),patientAge\(s\)\)/.test(crewSrc), "crewGateCtx builds the ctx with the FBAO condition");
ok(/const crewGateReason=\(s,v,taskId\)=>orderBlockReason\(taskId,crewGateCtx\(s,v\)\)/.test(crewSrc), "crewGateReason calls orderBlockReason");
// order(): clicks and voice
const orderFn = seg("const order=(c,t,target)=>setG(s=>{", "const stopMonitor=");
const gi = orderFn.indexOf("crewGateReason(s,physio(s),t.id)"), ri = orderFn.indexOf("t.readback");
ok(gi > 0 && ri > gi, "order() checks the gate before the readback");
ok(/if\(gateWhy\) return \{\.\.\.s,log:\[\.\.\.s\.log,\{t:s\.t,kind:"warn",text:`\$\{c\.name\.toUpperCase\(\)\}: "\$\{gateWhy\}"`\}\]\};/.test(orderFn), "order() refuses with a warn log line NAME: \"reason\"");
const orderable = seg("const orderableTasksFor=(c)=>", "const canDeclareDeath");
ok(orderable.length > 0 && !orderable.includes("orderBlockReason") && !orderable.includes("crewGateReason"), "orderableTasksFor keeps gated tasks listed, so voice reaches order()'s spoken refusal");
ok(/visibleTasksFor:orderableTasksFor, onOrder:order,/.test(app), "voice commands route through order()");
// crew panel. The per-person drawer moved the task rows out of App.jsx into
// src/components/CrewDrawer.jsx; App.jsx keeps the open-card slice that builds
// the task list and the gate ctx. The panel checked below is both parts; each
// part must exist, so an empty slice cannot pass.
const panelApp = seg("{openCrewId===c.id&&(()=>{const visible=orderableTasksFor(c);", "})()}");
const panelDrawer = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "../components/CrewDrawer.jsx"), "utf8");
ok(panelApp.length > 0 && panelApp.includes("<CrewDrawer") && panelDrawer.length > 0, "crew panel: App.jsx open-card slice renders CrewDrawer");
const panel = panelApp + "\n" + panelDrawer;
ok(panel.includes("const gctx=crewGateCtx(g,V);") && panel.includes("orderBlockReason(t.id,gctx)"), "crew panel computes the gate per task");
ok(panel.includes("disabled={!!gateWhy}") && /\{gateWhy&&<div[^>]*>\{gateWhy\}<\/div>\}/.test(panel), "crew panel disables a blocked task and shows the reason as text");
ok(!panel.includes("fumble") && !panel.includes("risky"), "crew panel shows no fumble number or risk coloring");
ok(panel.includes("failChance") === false && app.includes("failChance(effectiveCrewMorale(c,s.morale),t.lvl)"), "failChance roll kept in order(), not shown in the panel");
// auto-director: moved out of App.jsx's tick into src/call/crewAutonomy.js (shared with the 3D call)
const autoSrc = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "../call/crewAutonomy.js"), "utf8");
const director = autoSrc.slice(autoSrc.indexOf("const claimedThisCycle=new Set();"), autoSrc.indexOf("if(assigned) n.lastProtocol=n.t;"));
ok(app.includes("crewAutonomyTick(n,physio,{crewFn,getProtocol})"), "App.jsx's tick runs the shared auto-director");
ok(director.includes("const gctx=crewGateCtx(n,protoV);"), "auto-director builds the gate ctx");
const bi = director.indexOf("if(orderBlockReason(t.id,gctx)) continue;"), hi = director.indexOf("let hand=pickHand(t);"), ui = director.indexOf("if(!hand&&urgent)");
ok(bi > 0 && hi > bi && ui > bi, "auto-director skips blocked tasks before picking or preempting a hand");
ok(/if\(padsFirst\(t\.id,gctx\)\)\{[\s\S]*?t=TASKS\.find\(x=>x\.id==="applyPads"\)/.test(director), "auto-director puts pads on when only pads are missing");
// pre-assigned arrival tasks
const pre = segA("const pt=n.planned[u.id];", "// command hierarchy");
ok(app.includes("unitArrivalsTick(n,physio,{crewFn})"), "App.jsx's tick runs the shared unit arrivals");
ok(pre.includes("crewGateCtx(n,physioFn(n))") && pre.includes("orderBlockReason(t.id,gctx)") && pre.includes("padsFirst(t.id,gctx)"), "pre-assigned arrival task is gated");
ok(/if\(hand&&why\)\{n\.log=\[\.\.\.n\.log,\{t:n\.t,kind:"warn"/.test(pre), "a blocked pre-assigned task is refused out loud, not started");
// crewFn completion re-check
const crewFnSrc = crewSrc.slice(crewSrc.indexOf("return (c,t,target)=>(m,v)=>{"), crewSrc.indexOf("if(t.vitals){"));
ok(/if\(t\.dose\)\{const why=crewGateReason\(m,v,t\.id\);\s*if\(why\) return/.test(crewFnSrc), "crewFn re-checks dose tasks at completion before anything applies");
// fumble percentage
ok(!app.includes("% fumble"), "App.jsx no longer contains \"% fumble\"");
ok(!/fail\.toFixed\(2\)/.test(app), "hire screen no longer prints a fumble percentage");
// pre-arrival rows
ok(app.includes("avail=preArrivalTasks(TASKS.filter(t=>obstetricOk(g,t)),SC,tl)") && !app.includes("avail.slice(0,7)") && !app.includes("avail=TASKS.filter(t=>t.lvl<=tl)"), "pre-arrival rows use preArrivalTasks");
// unit arrival: modal only when outranked
const arrival = segA("const unitNotice=", "n.newUnit={unit:u,crew:newCrew};") + "n.newUnit={unit:u,crew:newCrew};";
ok(/if\(keeps\) n\.log=\[\.\.\.n\.log,\{t:n\.t,kind:"disp"/.test(arrival) && /else if\(firstOrder\) n\.newUnit=\{unit:u,crew:newCrew\};/.test(arrival), "a unit arrival is a log line when the player keeps command, the screen otherwise");
ok((app.match(/n\.newUnit=\{unit:u,crew:newCrew\}/g) || []).length === 0 && (arrSrc.match(/n\.newUnit=\{unit:u,crew:newCrew\}/g) || []).length === 1, "newUnit is set in exactly one place");
// kit screen
ok(/const ready=missing\.length===0;/.test(app) && /disabled=\{!ready\}/.test(app) && /missing\.map\(m=><div key=\{m\}>\{m\}<\/div>\)/.test(app), "kit Roll button derives from one missing list and shows it");

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) { console.log("\nFailures:"); failures.forEach((f) => console.log("  - " + f)); process.exit(1); }
