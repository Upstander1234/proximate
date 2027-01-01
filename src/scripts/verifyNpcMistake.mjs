// verifyNpcMistake.mjs: NPCs get things wrong from role and state, reproducibly from fixed random
// values, without inventing history or a reading. Pure rules plus source wiring.
// Run: node src/scripts/verifyNpcMistake.mjs
import { readFileSync } from "node:fs";
import {
  MISTAKE_ROLES, MISTAKE_KINDS, BASE_CHANCE, mistakeChance, mistakeKindsFor, rollMistake,
  wrongNumber, omitStep, wrongTaskFor, wrongItemFor, MAX_CHANCE,
} from "../sim3d/call/npcMistake.js";
import { truthfulLine } from "../dialogue/dialogueFactGuard.js";

let pass = 0, fail = 0;
const ok = (c, name, extra = "") => { if (c) pass++; else { fail++; console.log(`FAIL ${name}${extra ? "  " + extra : ""}`); } };
const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");

// ---- chance follows role and state -------------------------------------------------------------
const calm = mistakeChance({ role: "bystander", panic: 0, mood: "steady", near: true, hearing: 1, running: false, languageMismatch: 0 });
ok(calm === BASE_CHANCE.bystander, "calm, near bystander gets the role baseline");
ok(mistakeChance({ role: "family", panic: 0 }) !== calm || BASE_CHANCE.family !== BASE_CHANCE.bystander, "role changes the chance");
for (const [name, state] of [
  ["panic", { panic: 0.8 }], ["bad mood", { mood: "bad" }], ["not near", { near: false }],
  ["poor hearing", { hearing: 0.3 }], ["running", { running: true }], ["language mismatch", { languageMismatch: 0.7 }],
]) {
  ok(mistakeChance({ role: "bystander", ...state }) > calm, `${name} raises the chance`);
}
ok(mistakeChance({ role: "bystander", panic: 1, mood: "bad", near: false, hearing: 0, running: true, languageMismatch: 1 }) <= MAX_CHANCE,
  "the chance is capped");
ok(mistakeChance({ role: "bystander", panic: -5, hearing: 5, languageMismatch: -2 }) >= 0, "out of range state stays bounded");

// ---- fixed random values reproduce one mistake -------------------------------------------------
const input = { role: "bystander", panic: 0.5, mood: "bad", near: false, hearing: 0.5 };
const seq = (vals) => { let i = 0; return () => vals[(i++) % vals.length]; };
const a = rollMistake(input, seq([0, 0.5]));
const b = rollMistake(input, seq([0, 0.5]));
ok(a && b && a.kind === b.kind && a.role === b.role && a.chance === b.chance, "the same random values give the same mistake");
ok(rollMistake({ role: "bystander" }, seq([0.999, 0.5])) === null, "a high random value makes no mistake");
ok(rollMistake({ role: "bystander" }, seq([0.0, 0.9])).kind === "wrongItem", "a fixed second value picks the kind");

// ---- who can make which kind -------------------------------------------------------------------
const kindsByRole = {};
for (const role of MISTAKE_ROLES) {
  const seen = new Set();
  for (let i = 0; i < 80; i++) for (let j = 0; j < 8; j++) {
    const m = rollMistake({ role, panic: 1, near: false, hearing: 0, running: true, languageMismatch: 1 }, seq([0.01, (j + 0.5) / 8]));
    if (m) seen.add(m.kind);
  }
  kindsByRole[role] = [...seen];
  ok(MISTAKE_KINDS.every((k) => mistakeKindsFor(role).includes(k) === seen.has(k)), `${role} can reach every kind allowed to them`);
}
ok(kindsByRole.patient.includes("wrongNumber") && !kindsByRole.patient.includes("wrongTask"), "a patient gets numbers wrong, not tasks");
ok(kindsByRole.otherUnit.includes("omitStep") || kindsByRole.otherUnit.includes("wrongNumber"), "another unit leaves out a step or repeats a number");
ok(MISTAKE_KINDS.every((k) => Object.values(kindsByRole).some((list) => list.includes(k))), "all four kinds exist across roles");

// ---- wrong number, omitted step, wrong task and wrong item stay inside the given facts ---------
ok(wrongNumber(67) === 76 && wrongNumber(67) !== 67, "a held two digit age can be repeated wrongly");
ok(wrongNumber("67") === "76", "a held number in text changes digits only");
ok(wrongNumber(40) === 14 && String(wrongNumber(40)).length === 2, "a repeated number stays a two digit number");
ok(String(wrongNumber(101)).length === 3 && wrongNumber(101) !== 101, "a three digit number stays three digits");
const steps = ["45 year old male", "awake", "respirations 14", "complains of back pain"];
const omitted = omitStep(steps, () => 0);
ok(omitted.kept.length === steps.length - 1 && steps.includes(omitted.omitted), "one step is left out and it is a step that was given");
ok(!omitted.kept.includes(omitted.omitted), "the omitted step is gone from the kept report");
ok(omitStep(["only step"], () => 0).omitted === null, "a one step report is not emptied");
ok(wrongTaskFor("light", ["light", "fluidBag", "gatherMeds"], () => 0) === "fluidBag", "a wrong task is never the asked task");
ok(wrongTaskFor("light", ["light"], () => 0) === null, "no alternative task means no wrong task");
ok(wrongItemFor("fluidBag", ["light", "fluidBag"], () => 0) === "light", "a wrong item is never the asked item");
ok(wrongItemFor("light", ["light"], () => 0) === null, "no alternative item means no wrong item");

// ---- never an invented history or reading; W073 still holds ------------------------------------
const sampleLines = [
  "I picked up the fluid bag instead.", "I... I thought you meant gather the patient's medicines.",
  "I started to put the pulse ox on instead. Did I hear you right?",
  "She is 76.", "Correction, 45 year old male.",
];
for (const line of sampleLines) {
  const g = truthfulLine(line, {});
  ok(g.ok, `W073 allows a plain mistake line: ${line}`, JSON.stringify(g.violations));
}
const srcMod = read("../sim3d/call/npcMistake.js");
ok(!/physio|patientRuntime|vitals|data\/drugs|data\/procedures/.test(srcMod), "the mistake rules import no physiology or patient");
ok(!/history of|past medical|diagnos/i.test(srcMod.replace(/\/\/[^\n]*/g, "")), "mistake helpers do not name diagnoses or history");

// ---- wiring ------------------------------------------------------------------------------------
const jobs = read("../sim3d/call/bystanderJobs.js");
ok(/wrongTaskFor/.test(jobs) && /wrongItemFor/.test(jobs) && /mistake\(jobId, state\)/.test(jobs) && /offers?\s*the wrong|wrong task|wrong item/i.test(jobs) || /wrongItem/.test(jobs), "bystander jobs can do the wrong task or pick the wrong item");
const sceneUi = read("../sim3d/call/sceneUi.js");
ok(/rollMistake/.test(sceneUi) && /wrongNumber\(age\)/.test(sceneUi) && /Sorry, I misspoke/.test(sceneUi), "scene answers can repeat the age wrongly and correct on asking again");
const call3d = read("../sim3d/game/call3d.js");
ok(/rollMistake/.test(call3d) && /partnerWrongTask/.test(call3d) && /Did I hear you right/.test(call3d), "the partner says what wrong task they did and can be asked again");
ok(/kind: "npcMistake"/.test(call3d) && /partnerPeeve/.test(call3d), "bystander mistakes are visible on the call record");
const radio = read("../dispatch/radio/index.js");
ok(/rollMistake/.test(radio) && /omitStep/.test(radio) && /Correction,/.test(radio) && /repeat: true/.test(radio), "another unit can omit a report step and correct it when asked again");
const guard = read("../dialogue/dialogueFactGuard.js");
ok(/truthfulLine/.test(guard) && /HISTORY/.test(guard) && /MEASURE_NUMBER/.test(guard), "the W073 fact guard is unchanged and still used");

console.log(`\n${pass} passed, ${fail} failed.`);
process.exit(fail ? 1 : 0);
