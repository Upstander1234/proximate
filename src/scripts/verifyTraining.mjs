// verifyTraining.mjs: guided training cases with tutorial prompts and a self-check
// (scenarios/training.js) and the education tab that shows them (education/TrainingTab.jsx).
// Pure node: imports only data/scenarios.js (pure), scenarios/* and node built-ins.
//   node src/scripts/verifyTraining.mjs
import { readFileSync } from "node:fs";
import { SCEN } from "../data/scenarios.js";
import { objectivesFor } from "../scenarios/objectives.js";
import { TRAINING_CASES, TRAINING_NOTE, scoreTraining, trainingCase } from "../scenarios/training.js";

let pass = 0, fail = 0;
const check = (name, ok, extra = "") => {
  if (ok) pass++;
  else { fail++; console.log(`FAIL ${name}${extra !== "" ? `  ${extra}` : ""}`); }
};
const EM_DASH = /\u2014/;

// -- Training cases (scenarios/training.js) ------------------------------------------------
{
  check("training note carries no em dash", !EM_DASH.test(TRAINING_NOTE) && /not a certification course/.test(TRAINING_NOTE));
  check("there are training cases and their ids are unique", TRAINING_CASES.length >= 3 && new Set(TRAINING_CASES.map((c) => c.id)).size === TRAINING_CASES.length);
  for (const c of TRAINING_CASES) {
    const tag = c.id;
    check(`${tag}: the case names a written scenario`, !!SCEN[c.scen]);
    check(`${tag}: has prompt, check and headline text without em dashes`,
      c.title?.trim() && c.summary?.trim() && !EM_DASH.test(c.title + c.summary) && c.minutes > 0 && c.level);
    check(`${tag}: objectives resolve to live definitions and include scenario-specific ones`,
      c.objectives.length >= 4 && c.objectives.every((o) => o.id && o.title && o.learning)
      && c.objectives.some((o) => o.id.startsWith(c.scen)), c.objectives.map((o) => o.id).join(","));
    check(`${tag}: every objective belongs to this case's scenario`, new Set(c.objectives.map((o) => o.id)).size === c.objectives.length
      && c.objectives.every((o) => objectivesFor(c.scen).some((x) => x.id === o.id)));
    check(`${tag}: at least four tutorial prompts, each with its reason`, c.prompts.length >= 4
      && c.prompts.every((p) => p.id && p.title?.trim() && p.prompt?.trim() && p.why?.trim() && !EM_DASH.test(p.title + p.prompt + p.why)));
    check(`${tag}: prompt ids are unique`, new Set(c.prompts.map((p) => p.id)).size === c.prompts.length);
    check(`${tag}: self-check questions are well formed and point back at a prompt`, c.check.length >= 3 && c.check.every((q) =>
      q.id && q.q?.trim() && q.why?.trim() && !EM_DASH.test(q.q + q.why + q.choices.join(" "))
      && q.choices.length >= 3 && new Set(q.choices).size === q.choices.length
      && Number.isInteger(q.answer) && q.answer >= 0 && q.answer < q.choices.length && /\(Prompt: .+\)/.test(q.why)));
    check(`${tag}: question ids are unique`, new Set(c.check.map((q) => q.id)).size === c.check.length);
  }
  check("an unknown case id is null", trainingCase("nope") === null);
  let threw = false;
  try { scoreTraining("nope", []); } catch { threw = true; }
  check("scoring an unknown case throws", threw);

  const perfect = scoreTraining("od-first-call", [0, 0, 0]);
  check("all right: full score and nothing to reread", perfect.correct === 3 && perfect.total === 3 && perfect.review.length === 0);
  const mixed = scoreTraining("od-first-call", [1, 0, -1]);
  check("a wrong and a skipped answer are both counted wrong", mixed.correct === 1 && mixed.review.length === 2);
  check("the review names the right answer for each miss", mixed.review[0].answer === "Roll him, suction, place an adjunct, then ventilate"
    && mixed.review[1].answer === "His breathing");
  const blank = scoreTraining("fbao-restaurant", []);
  check("no answers at all scores zero without throwing", blank.correct === 0 && blank.results.length === 3);
  const outOfRange = scoreTraining("anaph-party", [9, -3, 7]);
  check("out-of-range picks are treated as skipped", outOfRange.results.every((r) => r.picked === -1) && outOfRange.correct === 0);

  const app = readFileSync(new URL("../education/EducationApp.jsx", import.meta.url), "utf8");
  check("the education app mounts the training tab", app.includes("import TrainingTab from \"./TrainingTab.jsx\"")
    && app.includes("key: \"training\", label: \"Training Cases\"") && app.includes("<TrainingTab />"));
  const tab = readFileSync(new URL("../education/TrainingTab.jsx", import.meta.url), "utf8");
  check("the training tab draws prompts, objectives and the self-check from the data module",
    tab.includes("TRAINING_CASES") && tab.includes("scoreTraining") && tab.includes("prompt.why") && tab.includes("o.learning"));
  check("training tab UI text has no em dash", !EM_DASH.test(tab));
}

console.log(`${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
