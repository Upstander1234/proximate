// Career exams run as real calls, the service commitment has a visible effect,
// and the funding cut has real Chapter 2 and Chapter 3 versions.
import { readFileSync } from "node:fs";
import { EXAM_CALL_PHASES, examCallScen, examFieldFromCall, examWrittenFromCall, examFallbackResult, examCallResultPatch } from "../campaign/examCalls.js";
import { FUNDING_CUT_CASES, fundingCutCase } from "../campaign/chapter4.js";
import { serviceCommitmentStatus, serveCommitmentMonth, settleServiceCommitment } from "../campaign/serviceCommitment.js";

let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log(`${c ? "PASS" : "FAIL"} ${m}`); };
const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");

// Exam calls are mapped from the exam phases, and every pool names real 3D scenarios.
ok(Object.keys(EXAM_CALL_PHASES).length >= 6, "all career exam phases are mapped to calls");
const app = read("../App.jsx");
const story = read("../sim3d/StoryMode3d.jsx");
ok(!/rollExamFieldScore\s*\(/.test(app) && !/rollWrittenQuiz\s*\(/.test(app), "career exams no longer roll the field score or written quiz");
ok(/embed\?\.storyCall/.test(app) && /embed\.storyCall\(g\)/.test(app) && /EXAM_CALL_PHASES/.test(app) && /embed\.callResult/.test(app), "the exam prep screens hand off to a real 3D call and consume its result");
ok(/examCallScen\(/.test(story) && /examCallAttempts\(/.test(story) && /PLAYABLE/.test(story), "the 3D story picks an exam call from the playable pool");
for (const [phase, def] of Object.entries(EXAM_CALL_PHASES)) {
  const scen = examCallScen(phase, 0, def.pool);
  ok(!!scen && def.pool.includes(scen), `${phase} selects a scenario from its pool`);
}

// A strong call scores higher than a weak one, and a death caps the field score.
const strong = { overall: 95, correct: true, impression: true, findings: 4, died: false };
const weak = { overall: 42, correct: false, impression: false, findings: 0, died: false };
ok(examFieldFromCall(strong, "emt") > examFieldFromCall(weak, "emt"), "field score follows how the call went");
ok(examFieldFromCall({ overall: 95, died: true }, "emt") <= 35, "a patient death caps the field score");
const w1 = examWrittenFromCall(strong, "emt", 12), w2 = examWrittenFromCall(weak, "emt", 12);
ok(w1.correct > w2.correct && w1.total === 5, "written score follows call evidence and knowledge");
ok(JSON.stringify(examFallbackResult(12, 12)) === JSON.stringify(examFallbackResult(12, 12)), "the no-3D fallback is deterministic, not a dice roll");
const patch = examCallResultPatch("campaignCh4ExamPrep", { knowledge: 10 }, strong);
ok(patch.field === examFieldFromCall(strong, "emt") && patch.combined >= 70, "the EMT exam result is built from the call");

// Funding cuts exist for Chapters 2 and 3 with their own costs and copy.
ok(FUNDING_CUT_CASES.ch2 && FUNDING_CUT_CASES.ch3 && FUNDING_CUT_CASES.ch4, "funding cut cases exist for Chapters 2, 3 and 4");
ok(new Set(["ch2", "ch3", "ch4"].map((c) => FUNDING_CUT_CASES[c].amount)).size === 3, "each chapter has its own funding cut amount");
ok(fundingCutCase("ch2").intro !== fundingCutCase("ch4").intro && /EMR/.test(fundingCutCase("ch2").title), "Chapter 2 has its own funding cut letter");
ok(/PATROL/.test(fundingCutCase("ch3", "patrol").intro) && /fire/.test(fundingCutCase("ch3", "fire").intro), "Chapter 3 funding cut follows the chosen path");
ok(/fundingCutChapter\s*=\s*"ch2"|fundingCutChapter:"ch2"/.test(app) && /fundingCutChapter:"ch3"/.test(app) && /fundingCutCase\(/.test(app), "App records the chapter and selects its own funding cut case");
ok(/cut\.amount/.test(app) && /cut\.partTime/.test(app) && /cut\.intro/.test(app), "funding cut actions use the chapter's own amount and text");

// Service commitment: status is visible, a month of work counts, leaving early costs money.
const employer = Object.keys(FUNDING_CUT_CASES).length ? "county911" : "county911";
const base = { jobs: [employer], debt: 0, t: 0, serviceCommitment: { employer, monthsRemaining: 12, totalMonths: 12, tuitionCovered: 600 } };
const s0 = serviceCommitmentStatus(base);
ok(s0 && s0.monthsServed === 0 && s0.monthsRemaining === 12 && /0 of 12/.test(s0.line), "the service commitment status shows months served");
const s1 = serveCommitmentMonth(base, 3);
ok(s1.serviceCommitment.monthsRemaining === 9 && serviceCommitmentStatus(s1).earned > s0.earned, "serving months reduces what remains and raises what is earned");
const stayed = settleServiceCommitment({ ...base, jobs: [employer] });
ok(stayed.changed && stayed.state.serviceCommitment.monthsRemaining === 11 && /1 of 12/.test(stayed.line), "a shift with the sponsor serves one month and reports it");
const left = settleServiceCommitment({ ...base, jobs: ["ift"] });
ok(left.changed && left.state.serviceCommitment === null && left.state.debt > 0 && /debt/.test(left.line), "leaving the sponsor early moves the unserved share to debt and says so");
const done = serviceCommitmentStatus({ ...base, serviceCommitment: { ...base.serviceCommitment, monthsRemaining: 0 } });
ok(done.done && /complete/i.test(done.line), "a finished commitment reports completion");
ok(/serviceCommitmentStatus\(/.test(app) && /settleServiceCommitment\(/.test(app), "App displays the commitment and settles it after a shift");

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
