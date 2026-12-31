// verifyCallLoadStages.mjs: the 3D call loading stages and their bar (src/sim3d/ui/loadStages.js).
//   node src/scripts/verifyCallLoadStages.mjs
import { CALL_LOAD_STAGES, CALL_LOAD_LABELS, callLoadStatus, createCallLoadProgress } from "../sim3d/ui/loadStages.js";

let pass = 0, fail = 0;
const check = (name, ok, detail = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${name}${ok ? "" : "  " + detail}`); };
const eq = (name, got, want) => check(name, got === want, `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);
const near = (name, got, want, tol = 1e-9) => check(name, Math.abs(got - want) <= tol, `got ${got}, want ${want} +- ${tol}`);

// The stage order names the work in plain words.
check("the stages are city, models, props, lights and first draw", CALL_LOAD_STAGES.join(",") === "city,models,props,lights,first draw");
check("every stage has a label", CALL_LOAD_STAGES.every((s) => typeof CALL_LOAD_LABELS[s] === "string" && CALL_LOAD_LABELS[s].length > 0));
check("labels have no em dash", Object.values(CALL_LOAD_LABELS).every((l) => !l.includes("\u2014")));
check("labels keep the call wording", Object.values(CALL_LOAD_LABELS).every((l) => l.startsWith("Building the call:")));
check("labels do not repeat the old all-at-once wording", Object.values(CALL_LOAD_LABELS).every((l) => !l.includes("the city, the models and the lights")));

// Each stage ends at its own share of the bar.
for (let i = 0; i < CALL_LOAD_STAGES.length; i++) {
  const s = callLoadStatus(CALL_LOAD_STAGES[i], 0);
  near(`${CALL_LOAD_STAGES[i]} starts at its stage share`, s.fraction, i / CALL_LOAD_STAGES.length);
  eq(`${CALL_LOAD_STAGES[i]} names its stage`, s.stage, CALL_LOAD_STAGES[i]);
  eq(`${CALL_LOAD_STAGES[i]} shows its label`, s.label, CALL_LOAD_LABELS[CALL_LOAD_STAGES[i]]);
}
near("the last stage at the end is finished", callLoadStatus("first draw", 1).fraction, 1);
check("the percent never claims 100 before the loaded screen", callLoadStatus("first draw", 1).percent <= 99);
eq("a bad stage falls back to the city", callLoadStatus("nope").stage, "city");
eq("a negative share is clamped to zero", callLoadStatus("models", -2).fraction, callLoadStatus("models", 0).fraction);
eq("a share above one is clamped to one", callLoadStatus("models", 9).fraction, callLoadStatus("models", 1).fraction);

// The chunk queue moves inside the city stage, and stage ends move to the next stage.
{
  const seen = [];
  const p = createCallLoadProgress((s) => seen.push(s));
  p.begin("city");
  p.part(0.25);
  p.part(1);
  p.finish("city");
  p.begin("models");
  p.finish("models");
  check("the reporter reports each chunk share", seen[1].fraction > seen[0].fraction && seen[1].fraction < seen[3].fraction);
  eq("the reporter names the stage on the chunk share", seen[1].stage, "city");
  near("the city stage ends one fifth of the way", seen[3].fraction, 0.2);
  near("the models stage ends two fifths of the way", seen[5].fraction, 0.4);
  eq("the reporter moves to models", seen[4].stage, "models");
  check("the bar only moves forward", seen.every((s, i) => i === 0 || s.fraction >= seen[i - 1].fraction));
  check("the bar stays readable as whole percent", seen.every((s) => Number.isInteger(s.percent)));
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
