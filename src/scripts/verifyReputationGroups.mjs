// verifyReputationGroups.mjs: W170 player reputation per group. Keeps the run memory's per-service
// trust numbers, adds standing with five groups from what the player did, and checks each group's
// effect on the call: open patients, a backing coworker, a stricter supervisor, a warmer or colder
// ED handover and a quicker bystander. Pure Node, no browser, no physiology.
// Run: node src/scripts/verifyReputationGroups.mjs
import { readFileSync } from "node:fs";
import {
  createRunMemory, recordMemory, readRunMemory, serviceTrust, REPUTATION_GROUPS, REPUTATION_START,
  reputationOf, seedReputation, recordReputation, reputationEffects, reputationDeltaForCall,
  reputationLine, reputationSummary, greetingFor,
} from "../sim3d/people/runMemory.js";
import { createRefusal } from "../sim3d/call/refusal.js";
import { supervisorEvaluation, supervisorShiftEvaluation } from "../sim3d/call/supervisor.js";

let pass = 0, fail = 0;
const ok = (name, cond, extra = "") => { if (cond) pass++; else { fail++; console.log(`FAIL ${name}${extra ? "  " + extra : ""}`); } };
const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const noDash = (s) => !/[\u2013\u2014]/.test(String(s ?? ""));

// ---- the trust numbers per service are kept beside the new group standing ----------------------
{
  const store = createRunMemory().state;
  recordMemory(store, "caller:one", { role: "neighbor", service: "ems", outcome: "save", listened: true, at: 60 });
  recordMemory(store, "caller:one", { role: "neighbor", service: "fire", outcome: "loss", brushed: true, at: 60 });
  recordMemory(store, "caller:one", { role: "neighbor", service: "police", outcome: "rough", at: 60 });
  ok("per-service trust still moves separately",
    serviceTrust(readRunMemory(store, "caller:one"), "ems") > serviceTrust(readRunMemory(store, "caller:one"), "fire")
    && serviceTrust(readRunMemory(store, "caller:one"), "police") < 0.5, JSON.stringify(readRunMemory(store, "caller:one").services));
  ok("the new group standing starts neutral and does not disturb the trust record",
    JSON.stringify(reputationOf(store)) === JSON.stringify(Object.fromEntries(REPUTATION_GROUPS.map((g) => [g, REPUTATION_START]))));
}
ok("all five groups are present", REPUTATION_GROUPS.join(",") === "patients,coworkers,supervisors,hospitals,community");
ok("a store with no reputation starts every group at neutral",
  REPUTATION_GROUPS.every((g) => reputationOf(createRunMemory().state)[g] === REPUTATION_START)
  && reputationOf(createRunMemory({ version: 1, people: {} }).state).community === REPUTATION_START);

// ---- what a call did moves the groups ---------------------------------------------------------
const good = { correct: true, handoff: true, stuck: [], treatmentRefusals: [], died: false };
const deltaGood = reputationDeltaForCall(good, { grade: "A" });
ok("a good call raises every group", REPUTATION_GROUPS.every((g) => deltaGood[g] > 0), JSON.stringify(deltaGood));
const deltaRefusal = reputationDeltaForCall({ treatmentRefusals: ["naloxone"] });
ok("a refusal lowers patients, supervisors and the community",
  deltaRefusal.patients < 0 && deltaRefusal.supervisors < 0 && deltaRefusal.community < 0, JSON.stringify(deltaRefusal));
const deltaRough = reputationDeltaForCall({ stuck: [{ what: "cut" }] });
ok("roughness or an exposure lowers supervisors, coworkers, hospitals and the community",
  deltaRough.supervisors <= -2 && deltaRough.coworkers < 0 && deltaRough.hospitals < 0 && deltaRough.community < 0, JSON.stringify(deltaRough));
const deltaLoss = reputationDeltaForCall({ died: true });
ok("a bad outcome lowers every group", REPUTATION_GROUPS.every((g) => deltaLoss[g] < 0), JSON.stringify(deltaLoss));
const deltaLate = reputationDeltaForCall({ dispatchedAt: 0, arrivedAt: 600 });
const deltaEarly = reputationDeltaForCall({ dispatchedAt: 0, arrivedAt: 60 });
ok("being late lowers supervisors most and an early arrival costs nothing",
  deltaLate.supervisors < -1 && deltaEarly.supervisors === 0 && REPUTATION_GROUPS.every((g) => deltaLate[g] <= deltaEarly[g]), JSON.stringify(deltaLate));
const store = createRunMemory().state;
recordReputation(store, deltaGood);
ok("the recorded standing moves from the good call", reputationOf(store).supervisors > REPUTATION_START);
recordReputation(store, { patients: 500 });
ok("standing is clamped between 0 and 100", reputationOf(store).patients === 100);
recordReputation(store, { patients: -500 });
ok("standing cannot fall below 0", reputationOf(store).patients === 0);
seedReputation(store, { patients: 75, community: 40 });
ok("a saved profile can seed the standing", reputationOf(store).patients === 75 && reputationOf(store).community === 40);

// ---- each group changes what happens on the call ----------------------------------------------
const high = createRunMemory().state, low = createRunMemory().state;
seedReputation(high, Object.fromEntries(REPUTATION_GROUPS.map((g) => [g, 90])));
seedReputation(low, Object.fromEntries(REPUTATION_GROUPS.map((g) => [g, 10])));
const hi = reputationEffects(high), lo = reputationEffects(low);
ok("higher standing opens patients, backs up coworkers, calms bystanders and warms the ED",
  hi.patientOpen > lo.patientOpen && hi.coworkerBackup > lo.coworkerBackup && hi.edWarmth > lo.edWarmth
  && hi.bystanderSpeed > lo.bystanderSpeed && hi.supervisorStrict < lo.supervisorStrict, JSON.stringify({ hi, lo }));

// Patients are more open: the same call is refused less often when the patients' standing is good.
const v = { _cons: "awake", spo2: 98, agitation: 0 };
const pat = { sedationDepth: 0, opioidWithdrawal: 0.5 };
const openPatient = createRefusal({ openness: 1 });
const closedPatient = createRefusal({ openness: -1 });
ok("a patient with good standing stays for care where a poor standing refuses",
  openPatient.update(v, pat, 1).state === "quiet" && closedPatient.update(v, pat, 1).state === "refusing",
  `${openPatient.update(v, pat, 2).state} vs ${closedPatient.update(v, pat, 2).state}`);
ok("a default refusal track keeps its old threshold", createRefusal().update(v, pat, 1).state === "refusing");

// A coworker backs you up or not: the partner file reads the support value and declines one
// non-emergency order at the low end.
const partnerSrc = read("../call/partner.js");
ok("a low-standing partner declines one non-emergency order and still runs CPR and the bag",
  partnerSrc.includes("backup = 0.5") && partnerSrc.includes("support <= -0.5") && partnerSrc.includes("![\"cpr\", \"bvm\"].includes(id)")
  && partnerSrc.includes("c.morale") && /get backsUp/.test(partnerSrc));

// A supervisor grades harder with lower standing.
const baseCall = { scen: "od", title: "Maria Lopez", complaint: "found unresponsive", kind: "ems", impression: "opioid", correct: true,
  died: false, vitals: { hr: 88, sbp: 128, spo2: 97, rr: 16, rhythm: "sinus" }, measured: ["pr", "bp"],
  handoff: true, findings: 2, handoffScore: { score: 70 }, treatments: ["naloxone_in", "o2_cannula"], treatmentRefusals: [], bayAsked: { asked: 2, unanswered: 0 },
  stuck: [], radio: { score: 70, via: "typed" }, chart: { score: 70 } };
const lenient = supervisorEvaluation(baseCall, { strict: hi.supervisorStrict });
const strict = supervisorEvaluation(baseCall, { strict: lo.supervisorStrict });
const neutral = supervisorEvaluation(baseCall);
ok("a supervisor with poor standing grades harder, a good standing is gentler",
  strict.rating.overall < neutral.rating.overall && lenient.rating.overall > neutral.rating.overall
  && strict.grade >= neutral.grade && lenient.grade <= neutral.grade, `${lenient.rating.overall}/${lenient.grade} ${neutral.rating.overall}/${neutral.grade} ${strict.rating.overall}/${strict.grade}`);
const watched = [{ ...baseCall, supervisor: neutral, reputation: { effects: { supervisorStrict: 0.9 } } },
  { ...baseCall, supervisor: neutral, reputation: { effects: { supervisorStrict: 0.9 } } }];
const watchedLenient = watched.map((r) => ({ ...r, reputation: { effects: { supervisorStrict: 0.1 } } }));
ok("the end-of-shift supervisor also reads the saved standing",
  supervisorShiftEvaluation(watched).score.overall < supervisorShiftEvaluation(watchedLenient).score.overall);

// An ED handover is smoother or colder from the same per-person record.
const edRecord = readRunMemory(createRunMemory().state, "ed:hospital");
const warmGreeting = greetingFor(edRecord, { role: "ed", warmth: hi.edWarmth });
const coldGreeting = greetingFor(edRecord, { role: "ed", warmth: lo.edWarmth });
ok("the ED handoff tone is warmer with good standing and colder with poor standing",
  warmGreeting && coldGreeting && warmGreeting !== coldGreeting && /ready for your handoff/i.test(warmGreeting)
  && /hand over/i.test(coldGreeting) && noDash(warmGreeting) && noDash(coldGreeting), `${warmGreeting} | ${coldGreeting}`);

// A bystander is quicker to help: the call wiring turns the standing into the job delay and will.
const call3d = read("../sim3d/game/call3d.js");
ok("bystander willingness and delay read the community standing",
  call3d.includes("const repSpeed") && call3d.includes("repSpeed >= 0.65") && call3d.includes("(0.5 - repSpeed) * 3"));

// ---- one player-facing line, and the wiring that shows it --------------------------------------
const line = reputationLine(high);
ok("the reputation line names every group, has no em dash and passes cleanly",
  REPUTATION_GROUPS.every((g) => line.toLowerCase().includes(g)) && noDash(line) && /^Reputation: /.test(line), line);
ok("the summary carries groups, effects and the line",
  reputationSummary(high).line === line && reputationSummary(high).groups.patients === 90 && typeof reputationSummary(high).effects.patientOpen === "number");

const transportUi = read("../sim3d/call/transportUi.js"), shiftPanel = read("../sim3d/shift/shiftPanel.js");
const patientRuntime = read("../sim3d/call/patientRuntime.js"), refusalSrc = read("../sim3d/call/refusal.js");
const runMemory = read("../sim3d/people/runMemory.js");
ok("the call result moves standing once and carries it on the result",
  call3d.includes("reputationEffects(runMemory.state)") && call3d.includes("reputationDeltaForCall(result, rateCall(result))")
  && call3d.includes("recordReputation(runMemory.state") && call3d.includes("result.reputation = reputationSummary(runMemory.state)")
  && call3d.includes("patientRt.state[RUN_MEMORY_FIELD] = runMemory.state") && call3d.includes("proximate.reputation.v1"));
ok("the standing changes the patient, partner, ED and supervisor on the existing call path",
  call3d.includes("reputation: repStart") && call3d.includes("backup: 0.5 + 0.5 * repStart.coworkerBackup")
  && call3d.includes("warmth: repStart.edWarmth") && call3d.includes("result.supervisorStrict = repStart.supervisorStrict")
  && call3d.includes("if (supervisorGuest) result.supervisor = supervisorEvaluation(result);"));
ok("the patient runtime reads openness and the refusal track moves its threshold",
  patientRuntime.includes("reputation = null") && patientRuntime.includes("reputation?.patientOpen") && patientRuntime.includes("createRefusal({ openness: patientOpen })")
  && refusalSrc.includes("createRefusal({ openness = 0 }") && refusalSrc.includes("const refuseAt"));
ok("the call review and the shift debrief show the reputation line",
  transportUi.includes("reputation = () => null") && transportUi.includes("const rep = reputation?.();") && transportUi.includes("if (rep?.line) sections.push(rep.line);")
  && call3d.includes("reputation: () => callResult()?.reputation ?? null")
  && shiftPanel.includes("result.reputation?.line") && shiftPanel.includes("lastRep.reputation.line"));
ok("run memory itself stays plain state with no browser store",
  !/localStorage|fetch\(|XMLHttpRequest/.test(runMemory) && runMemory.includes("export function reputationEffects"));

console.log(`verifyReputationGroups: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
