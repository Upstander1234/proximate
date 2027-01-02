// verifyPatientFear.mjs: a fear of needles or masks that reassurance and explanation can get past
// (call/patientFear.js), the 3D pose, the scene wiring and the care-point rule. Pure and source
// text only, no protected imports.
import { readFileSync } from "node:fs";
import { FEAR_NONE, FEAR_TENSE, FEAR_REFUSE, FEAR_KINDS, fearProfileFor, approachFear, reassureFear, createPatientFear, FEAR_ACTION, STRONG_BOND_AT, STRONG_COOPERATION_AT } from "../sim3d/call/patientFear.js";
import { patientPose } from "../sim3d/people/pose.js";
import { rateCall, PATIENT_ACTION_COST } from "../sim3d/shift/shiftScore.js";

let pass = 0, fail = 0;
const ok = (cond, what, detail = "") => { if (cond) pass++; else { fail++; console.log("FAIL", what, detail); } };
const noDash = (s) => !String(s).includes("\u2014");

// ---- the flag is deterministic and not on every patient -----------------------
const p1 = fearProfileFor({ key: "od", seed: 7 });
ok(JSON.stringify(p1) === JSON.stringify(fearProfileFor({ key: "od", seed: 7 })), "same patient, same fear");
ok(FEAR_KINDS.every((k) => [0, 1, 2].includes(p1[k])), "the flag is none, tense or refuse");
let anyFear = 0, anyNone = 0, both = 0;
for (let i = 0; i < 200; i++) {
  const f = fearProfileFor({ key: "od", seed: i });
  if (f.needle || f.mask) anyFear++;
  if (!f.needle && !f.mask) anyNone++;
  if (f.needle && f.mask) both++;
}
ok(anyFear > 20 && anyNone > 10, "across patients some fear needles or masks and some do not", `${anyFear}/${anyNone}`);
ok(both < 40, "both fears at once stay uncommon");
ok(fearProfileFor({ key: "a", seed: 1 }).needle !== fearProfileFor({ key: "b", seed: 1 }).needle || fearProfileFor({ key: "a", seed: 1 }).mask !== fearProfileFor({ key: "b", seed: 1 }).mask, "the call key changes the flag");

// ---- approaching with a needle or mask ---------------------------------------
ok(approachFear({ kind: "needle", level: 0 }).allowed && !approachFear({ kind: "mask", level: 0 }).block, "no fear means the procedure goes ahead");
const tense = approachFear({ kind: "needle", level: FEAR_TENSE });
ok(!tense.allowed && tense.block && tense.reaction === "pullAway", "fear level one pulls away and blocks");
const refuse = approachFear({ kind: "mask", level: FEAR_REFUSE });
ok(!refuse.allowed && refuse.block && refuse.reaction === "refuse", "fear level two refuses and blocks");
ok(approachFear({ kind: "needle", level: FEAR_REFUSE, awake: false }).allowed, "an unresponsive patient cannot refuse");
ok(approachFear({ kind: "other", level: 2 }).allowed, "an unknown kind is not gated");
ok(noDash(tense.action) && noDash(tense.line) && noDash(refuse.action) && noDash(refuse.line), "fear reaction text has no em dash");

// ---- reassurance drops the fear a level --------------------------------------
const one = reassureFear({ kind: "needle", level: FEAR_TENSE, relationship: 0, cooperation: 0.5 });
ok(one.level === 0 && one.drop === 1 && one.allowed, "one reassurance gets past a tense patient");
const twoWeak = reassureFear({ kind: "needle", level: FEAR_REFUSE, relationship: 0, cooperation: 0.5 });
ok(twoWeak.level === 1 && twoWeak.drop === 1 && !twoWeak.allowed, "one reassurance drops a refusing patient one level, not enough yet");
const twoStrong = reassureFear({ kind: "needle", level: FEAR_REFUSE, relationship: STRONG_BOND_AT, cooperation: STRONG_COOPERATION_AT });
ok(twoStrong.level === 0 && twoStrong.drop === 2 && twoStrong.allowed, "a strong relationship and high cooperation make one reassurance worth two levels");
ok(reassureFear({ kind: "mask", level: FEAR_TENSE, relationship: 0.1, cooperation: 0.4 }).level === 0, "a weak bond still gets the one-level drop");
ok(reassureFear({ kind: "needle", level: 0 }).drop === 0, "reassuring a calm patient changes nothing");
ok(noDash(one.action) && noDash(one.line) && noDash(twoWeak.line), "reassurance text has no em dash");
for (const kind of FEAR_KINDS) {
  const a = FEAR_ACTION[kind];
  ok([a.tense, a.refuse, a.explain, a.explainShort, a.ready, a.stillWaiting, a.line].every(noDash), `${kind}: all lines and actions have no em dash`);
}

// ---- running record and care points ------------------------------------------
{
  const f = createPatientFear({ profile: { needle: FEAR_TENSE, mask: 0 } });
  ok(f.summary.unresolved === 0, "a fear flag alone is not an unresolved refusal");
  const blocked = f.attempt("needle", { awake: true });
  ok(!blocked.allowed && f.pending.length === 1 && f.pending[0].kind === "needle", "a blocked needle is pending on the record");
  ok(f.summary.unresolved === 1, "an ignored refusal stays unresolved");
  const r1 = f.reassure("needle", { relationship: 0, cooperation: 0.5 });
  ok(r1.allowed && f.pending.length === 0 && f.summary.unresolved === 0 && f.summary.reassured === 1, "reassuring clears the unresolved refusal");
  ok(f.attempt("needle", { awake: true }).allowed, "the procedure is allowed after reassurance");
}
{
  const f = createPatientFear({ profile: { needle: FEAR_REFUSE, mask: 0 } });
  f.attempt("needle", { awake: true });
  const first = f.reassure("needle", { relationship: 0, cooperation: 0.5 });
  ok(first.level === 1 && !first.allowed && f.summary.unresolved === 1 && f.pending.length === 1, "a refusing patient stays blocked after one drop");
  const second = f.reassure("needle", { relationship: 0, cooperation: 0.5 });
  ok(second.allowed && f.summary.unresolved === 0, "a second reassurance gets past it");
}
{
  const f = createPatientFear({ profile: { needle: 0, mask: FEAR_TENSE } });
  ok(f.attempt("needle", { awake: true }).allowed && f.summary.unresolved === 0, "a patient without needle fear is not gated");
  ok(f.summary.attempts === 1, "attempts are counted");
}
{
  const base = { hr: 88, sbp: 128, spo2: 97, rr: 16, rhythm: "sinus" };
  const call = (o = {}) => ({ scen: "x", title: "x", complaint: "x", kind: "ems", impression: "x", correct: true, died: false,
    vitals: base, measured: ["pr", "bp", "spo2"], handoff: true, findings: 4, radio: { score: 100 }, chart: { score: 100 }, ...o });
  const clean = rateCall(call());
  const ignored = rateCall(call({ patientFear: { unresolved: 1 } }));
  ok(ignored.practice === clean.practice - PATIENT_ACTION_COST, "an ignored fear refusal costs the existing care points");
  ok(ignored.gaps.includes("a fear of the needle or mask was left unanswered"), "the debrief names the unanswered fear");
  ok(rateCall(call({ patientFear: { unresolved: 0 } })).practice === clean.practice, "a resolved fear costs nothing");
  const both = rateCall(call({ patientFear: { unresolved: 1 }, patientBehavior: { unresolved: 1 } }));
  ok(both.practice === clean.practice - 2 * PATIENT_ACTION_COST, "each unanswered patient signal costs the same under one rule");
}

// ---- the 3D pose -------------------------------------------------------------
{
  const lvl = { out: 0, drowsy: 0, up: 0, retch: 0 };
  const rest = patientPose({ posture: "bedSit", levels: lvl });
  const needle = patientPose({ posture: "bedSit", levels: lvl, fear: { kind: "needle", k: 1 } });
  const mask = patientPose({ posture: "bedSit", levels: lvl, fear: { kind: "mask", k: 1 } });
  ok(JSON.stringify(needle) !== JSON.stringify(rest) && JSON.stringify(mask) !== JSON.stringify(rest), "fear of the needle and mask are real poses");
  ok(mask.a.Head[1] > (rest.a.Head?.[1] ?? 0) + 0.2, "a feared mask turns the head away");
  ok(needle.a.Spine[0] < (rest.a.Spine?.[0] ?? 0) - 0.05, "a feared needle leans the body away");
  ok(JSON.stringify(patientPose({ posture: "bedSit", levels: lvl, fear: { kind: "mask", k: 1 } })) === JSON.stringify(mask), "pose is deterministic");
}

// ---- wiring -------------------------------------------------------------------
const sceneUi = readFileSync(new URL("../sim3d/call/sceneUi.js", import.meta.url), "utf8");
const call3d = readFileSync(new URL("../sim3d/game/call3d.js", import.meta.url), "utf8");
const peopleAnim = readFileSync(new URL("../sim3d/people/peopleAnim.js", import.meta.url), "utf8");
const runtimeSrc = readFileSync(new URL("../sim3d/call/patientRuntime.js", import.meta.url), "utf8");
ok(/createPatientFear\(\{ profile: fearProfileFor/.test(sceneUi) && /runtime\.pres\.fear = 1; runtime\.pres\.fearKind = kind/.test(sceneUi), "sceneUi seeds the flag and drives the fear pose");
ok(/record\("patientFear", \{ kind, reaction: r\.reaction/.test(sceneUi) && /record\("reassure", \{ who: "patient", what: "fear", kind \}/.test(sceneUi), "the refusal and the reassurance go on the call record");
ok(/if \(!fearGate\("mask"\)\) return;/.test(sceneUi) && /fearGate\("mask"\)\) return;[\s\S]{0,80}api\.neb3d/.test(sceneUi), "mask procedures are gated by the mask fear");
ok(/fearGate\("needle"\)\) return;[\s\S]{0,120}api\.epi3d/.test(sceneUi)
  && /fearGate\("needle"\)\) return;[\s\S]{0,60}flinchAllows\("legR"\)/.test(sceneUi)
  && /if \(\/\^\(\?:iv\|io\)_\/\.test\(id\) && !fearGate\("needle"\)\) return;/.test(sceneUi), "needle procedures are gated by the needle fear");
ok(/fearPending: \(\) => fear\.pending/.test(sceneUi) && /reassureFear: reassureFearAction/.test(sceneUi) && /fearSummary: \(\) => fear\.summary/.test(sceneUi), "sceneUi exposes the pending fear, reassurance action and summary");
ok(/sceneUi\?\.fearPending\?\.\(\)/.test(call3d) && /Reassure them about the needle/.test(call3d) && /Explain the mask/.test(call3d) && /sceneUi\.reassureFear\(f\.kind\)/.test(call3d), "ring offers the reassurance action for the needle or the mask");
ok(/patientFear: sceneUi\?\.fearSummary\?\.\(\)/.test(call3d), "the call result carries the fear summary");
ok(/pres\.fear = Math\.max\(0, \(pres\.fear \?\? 0\) - dt \* 0\.9\)/.test(runtimeSrc), "the fear pose settles over a few seconds");
ok(/pres\.fear > 0\.001/.test(peopleAnim), "peopleAnim passes the fear to the pose");
ok(/fear && fear\.k > 0\.001/.test(readFileSync(new URL("../sim3d/people/pose.js", import.meta.url), "utf8")), "pose implements the fear layer");

console.log(`verifyPatientFear: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
