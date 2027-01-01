// verifyProbation.mjs: probation skill sign-offs, blocked tasks and the career screen.
//   node src/scripts/verifyProbation.mjs
import { readFileSync } from "node:fs";
import { newLife } from "../campaign/life.js";
import { PROBATION_SKILLS, probationState, probationSkillForAction, gateProbationActions,
  probationDoneSkills, signOffProbation, probationSummaryLines, probationWitnessPresent, onProbation } from "../campaign/probation.js";

let pass = 0, fail = 0;
const check = (name, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${name}${info ? "  " + info : ""}`); };
const src = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

const base = (o = {}) => ({ life: { ...newLife(), jobs: ["ift"], certs: ["firstaid"], ...o } });
let g = base();
check("a new probationary crew member is on probation at a probationary first rank", onProbation(g, "ift") && !onProbation(g, "patrol") && !onProbation(g, "barista"));
const state = probationState(g, "ift");
check("all four probation skills start blocked", state.active && state.blocked.length === PROBATION_SKILLS.length
  && state.signed.length === 0 && state.skills.every((s) => s.blocked && !s.signed));

const tree = () => [
  { id: "cuff", label: "Blood pressure" },
  { id: "aspirin", label: "Aspirin" },
  { id: "oxygen", label: "Oxygen", children: () => [{ id: "o2nc" }] },
  { id: "adjunct", label: "Airway adjunct", children: () => [{ id: "opa" }] },
  { id: "gluc", label: "Oral glucose" },
];
check("tasks map to their probation skill", probationSkillForAction("aspirin") === "meds"
  && probationSkillForAction("narcan") === "meds" && probationSkillForAction("oxygen") === "oxygen"
  && probationSkillForAction("suction") === "airway" && probationSkillForAction("gluc") === "glucose"
  && probationSkillForAction("cuff") === null);
const blocked = gateProbationActions(tree(), state, { witness: false });
const byId = (list, id) => list.find((a) => a.id === id);
check("alone, blocked tasks are disabled with a reason and cannot open",
  ["aspirin", "oxygen", "adjunct", "gluc"].every((id) => byId(blocked, id).disabled && /probation/i.test(byId(blocked, id).reason)
    && /sign-off/i.test(byId(blocked, id).reason) && byId(blocked, id).children === undefined));
check("tasks outside probation stay available", !byId(blocked, "cuff").disabled);
const witnessed = gateProbationActions(tree(), state, { witness: true });
check("with a partner or supervisor watching, the task is allowed", ["aspirin", "oxygen", "adjunct", "gluc"].every((id) => !byId(witnessed, id).disabled)
  && typeof byId(witnessed, "oxygen").children === "function");
check("a witness means partner or supervisor, and not PATROL alone",
  probationWitnessPresent({ partner: true }) && probationWitnessPresent({ supervisor: true })
  && !probationWitnessPresent({ partner: true, patrol: true }) && !probationWitnessPresent({}));

const alone = signOffProbation(g, "ift", ["meds"], { witness: false, day: 59, hour: 8 });
check("work done without a witness is not signed off", alone.newly.length === 0 && probationState(alone.g, "ift").blocked.includes("meds"));
const signed = signOffProbation(g, "ift", ["meds", "glucose"], { witness: true, day: 59, hour: 8 });
g = signed.g;
check("work done right in front of a witness is signed off", signed.newly.length === 2
  && probationState(g, "ift").signed.includes("meds") && probationState(g, "ift").signed.includes("glucose"));
check("the log records each sign-off", g.life.log.some((l) => l.text === "Signed off: Medication administration.")
  && g.life.log.some((l) => l.text === "Signed off: Glucose administration."));
const after = gateProbationActions(tree(), probationState(g, "ift"), { witness: false });
check("the block clears for the signed tasks and stays for the rest",
  !byId(after, "aspirin").disabled && !byId(after, "gluc").disabled && byId(after, "oxygen").disabled && byId(after, "adjunct").disabled);
const lines = probationSummaryLines(probationState(g, "ift"));
check("the summary shows what is signed off and what is still blocked",
  lines.some((t) => /Probation sign-offs: Medication administration, Glucose administration\./.test(t))
  && lines.some((t) => /Still blocked on probation: Oxygen delivery, Airway adjuncts and suction\./.test(t)));

const events = [
  { kind: "dose", id: "aspirin", early: true },
  { kind: "dose", id: "nitro", part: true },
  { kind: "attach", id: "o2nc", flowLpm: 0 },
  { kind: "procedure", id: "opa", fault: "too deep" },
  { kind: "procedure", id: "gluc", error: true },
];
check("a wrong or incomplete task does not count", probationDoneSkills(events).length === 0);
const good = probationDoneSkills([
  { kind: "dose", id: "aspirin" },
  { kind: "attach", id: "o2mask", flowLpm: 6 },
  { kind: "procedure", id: "npa", seated: true, opens: true },
  { kind: "procedure", id: "gluc" },
]);
check("correct doses, oxygen, an airway adjunct and glucose each count",
  ["meds", "oxygen", "airway", "glucose"].every((id) => good.includes(id)));
check("naloxone and suction also count for their skills",
  probationDoneSkills([{ kind: "dose", id: "naloxone_in" }]).includes("meds")
  && probationDoneSkills([{ kind: "procedure", id: "suction", cleared: 0.4 }]).includes("airway"));

const promoted = { life: { ...g.life, ranks: { ift: "emt" } } };
const promotedState = probationState(promoted, "ift");
check("passing probation clears every block but keeps the sign-offs on record",
  !promotedState.active && promotedState.blocked.length === 0 && promotedState.signed.includes("meds"));
check("a promoted crew member can do every task alone", gateProbationActions(tree(), promotedState, { witness: false })
  .every((a) => !a.disabled));

const call = src("sim3d/game/call3d.js");
const world = src("sim3d/life/lifeWorld.js");
const story = src("sim3d/StoryMode3d.jsx");
check("the call gates patient actions and reports witnessed work back",
  /gated = gateProbationActions\(gated, probation, \{ witness: probationWitness\(\) \}\)/.test(call)
  && /probation: probation\?\.active \? \{ jobId: probation\.jobId, witness: probationWitness\(\), done: probationDoneSkills\(callEvents\) \}/.test(call));
check("the shift close signs off only with a witness and keeps the result",
  /signOffProbation\(n, result\.probation\.jobId, result\.probation\.done \|\| \[\], \{ witness: !!result\.probation\.witness \}\)/.test(world)
  && /result\.probation\.signed = signed\.newly/.test(world));
check("the life story passes probation into the call params",
  /probationState\(state, pending\.jobId\)/.test(story) && /probation: JSON\.stringify\(probation\)/.test(story));
const careerData = src("sim3d/menu/careerData.js");
const careerScreen = src("sim3d/menu/CareerScreen.jsx");
check("the career screen shows each probation skill as signed off or blocked",
  /probation: j\.track \? probationState\(state, j\.id\) : null/.test(careerData)
  && /blocked until signed off/.test(careerScreen) && /signed off/.test(careerScreen));
check("the shift review shows the signed and blocked lines",
  /probationSummaryLines\(probationState\(g, r\.jobId\)\)/.test(world));
check("the probation rules import no physiology and read no vitals",
  !/from\s+["'][^"']*(physio|physiology)/i.test(src("campaign/probation.js"))
  && !/vitals|threshold/i.test(src("campaign/probation.js")));

console.log(`${pass}/${pass + fail} passed`);
process.exit(fail ? 1 : 0);
